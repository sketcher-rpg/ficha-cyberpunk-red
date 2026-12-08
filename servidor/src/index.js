// Sketcher — servidor da sala ao vivo (Cloudflare Worker + Durable Object, plano grátis).
//
// Uma sala (Durable Object) por sessão, com o banco SQLite dela. O site conecta por WebSocket em /sala/<sessão>,
// manda { t:'oi', token } com o token do login do Firebase e o servidor confere: token válido (token.js) e pessoa
// liberada na mesa (firestore.js, a mesma conta das regras do Firestore). Daí em diante a sala troca mensagens com
// todo mundo que está nela (sala.js). Sala sem ninguém dorme (hibernação) e não gasta.
//
//   GET  /                         → texto curto (pra ver se está no ar)
//   WS   /sala/<sid>               → a sala ao vivo
//   POST /sala/<sid>/apagar-meus   → apaga o que a pessoa escreveu nesta sala: chat e quadro (excluir conta)
//   POST /sala/<sid>/apagar-sala   → o mestre dono apaga a sala inteira (excluir conta de mestre)

import { DurableObject } from 'cloudflare:workers';
import { SalaLogica } from './sala.js';
import { verificarToken } from './token.js';
import { conferirAcesso, lerChatAntigo, lerQuadroAntigo, lerDocsAntigos, lerFichaAntiga } from './firestore.js';

const ACESSO_VALE = 15 * 60e3; // a conferência de acesso vale isso (depois confere de novo no Firestore)
const ACESSO_NEGADO_VALE = 60e3; // recusa guardada por pouco tempo: o mestre pode aprovar já já
const ACESSO_RESERVA = 7 * 24 * 3600e3; // se o Firestore falhar, vale a última conferência boa até isso
const RENOVAR = 55 * 60e3; // o token do Firebase dura 1 hora: o site manda outro antes disso
const RAJADA_N = 80, RAJADA_MS = 10e3; // até 80 mensagens a cada 10 segundos por conexão (limpar ataques resolvidos manda vários)
const MAX_BYTES = 2000000; // a ficha com retrato passa de 600 mil; um traço comprido do quadro tem uns 20 mil
const MAX_CONEXOES = 300;

const sidOk = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(s);
const origens = (env) => String(env.ORIGENS || '').split(',').map((x) => x.trim()).filter(Boolean);
// fora do navegador não tem Origin (o token continua obrigatório); no navegador, só o site
const origemOk = (req, env) => { const o = req.headers.get('Origin'); return !o || origens(env).includes(o); };
function cabecalhos(req, env) {
  const o = req.headers.get('Origin');
  const h = { 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
  if (o && origens(env).includes(o)) h['Access-Control-Allow-Origin'] = o;
  return h;
}
const resposta = (obj, status, h) => new Response(JSON.stringify(obj), { status, headers: { ...h, 'Content-Type': 'application/json; charset=utf-8' } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/') return new Response('Sketcher · sala ao vivo', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    const m = /^\/sala\/([^/]+)(\/apagar-meus|\/apagar-sala)?$/.exec(url.pathname);
    if (!m || !sidOk(m[1])) return new Response('Não achei.', { status: 404 });
    const h = cabecalhos(req, env);
    if (!origemOk(req, env)) return new Response('Origem não permitida.', { status: 403 });
    const sid = m[1], sala = env.SALA.get(env.SALA.idFromName(sid));
    if (!m[2]) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Só WebSocket.', { status: 426 });
      return sala.fetch(req);
    }
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (req.method !== 'POST') return resposta({ erro: 'metodo' }, 405, h);
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    let uid;
    try { uid = await verificarToken(token, env.PROJETO); } catch { return resposta({ erro: 'token' }, 401, h); }
    if (m[2] === '/apagar-meus') return resposta({ ok: true, apagadas: await sala.apagarDe(uid) }, 200, h);
    // a sala inteira: só o mestre dono, conferido no Firestore antes de a sessão sumir de lá
    const a = await conferirAcesso(env.PROJETO, token, sid, uid).catch(() => ({ ok: false }));
    if (!a.ok || a.gm !== uid) return resposta({ erro: 'sem-permissao' }, 403, h);
    await sala.apagarTudo();
    return resposta({ ok: true }, 200, h);
  },
};

// o banco da sala no SQLite do Durable Object, com a mesma interface do bancoNaMemoria (sala.js)
function bancoSql(sql) {
  const um = (c) => c.toArray()[0] || null;
  // o quadro fica também na memória enquanto a sala está acordada: quem entra não relê a tabela toda
  let qMem = null;
  const quadro = () => {
    if (!qMem) qMem = new Map(sql.exec('SELECT id, dados FROM quadro ORDER BY ts, id').toArray().map((r) => [r.id, JSON.parse(r.dados)]));
    return qMem;
  };
  const copia = (x) => (x ? JSON.parse(JSON.stringify(x)) : null);
  // os documentos (fichas, alertas…) também ficam na memória enquanto a sala está acordada
  let dMem = null;
  const docs = () => {
    if (!dMem) dMem = new Map(sql.exec('SELECT col, id, dados, ts FROM docs').toArray().map((r) => [r.col + '/' + r.id, { c: r.col, id: r.id, d: JSON.parse(r.dados), ts: r.ts }]));
    return dMem;
  };
  return {
    docsTodos() { return [...docs().values()].map(copia); },
    docPegar(c, id) { const x = docs().get(c + '/' + id); return x ? copia(x.d) : null; },
    docPor(c, id, d, ts) { sql.exec('INSERT OR REPLACE INTO docs (col, id, dados, ts) VALUES (?, ?, ?, ?)', c, id, JSON.stringify(d), ts); docs().set(c + '/' + id, copia({ c, id, d, ts })); },
    docApagar(c, id) { sql.exec('DELETE FROM docs WHERE col = ? AND id = ?', c, id); docs().delete(c + '/' + id); },
    docContar(c) { let n = 0; for (const x of docs().values()) if (x.c === c) n++; return n; },
    docsDe(c) { return [...docs().values()].filter((x) => x.c === c).map(copia); },
    quadroTodos() { return [...quadro().values()].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1)).map(copia); },
    quadroPegar(id) { return copia(quadro().get(id)); },
    quadroPor(it) { sql.exec('INSERT OR REPLACE INTO quadro (id, autor, ts, dados) VALUES (?, ?, ?, ?)', it.id, it.autor, it.ts, JSON.stringify(it)); quadro().set(it.id, copia(it)); },
    quadroApagar(id) { sql.exec('DELETE FROM quadro WHERE id = ?', id); quadro().delete(id); },
    quadroContar() { return quadro().size; },
    quadroIdsDe(uid) { return [...quadro().values()].filter((x) => x.autor === uid).map((x) => x.id); },
    chatInserir(m) { sql.exec('INSERT OR IGNORE INTO chat (id, autor, texto, ts) VALUES (?, ?, ?, ?)', m.id, m.autor, m.texto, m.ts); },
    chatPegar(id) { return um(sql.exec('SELECT id, autor, texto, ts FROM chat WHERE id = ?', id)); },
    chatApagar(id) { sql.exec('DELETE FROM chat WHERE id = ?', id); },
    chatUltimas(n) { return sql.exec('SELECT id, autor, texto, ts FROM chat ORDER BY ts DESC, id DESC LIMIT ?', n).toArray().reverse(); },
    chatContar() { return um(sql.exec('SELECT COUNT(*) AS n FROM chat')).n; },
    chatAparar(max) { sql.exec('DELETE FROM chat WHERE id IN (SELECT id FROM chat ORDER BY ts DESC, id DESC LIMIT -1 OFFSET ?)', max); },
    chatIdsDe(uid) { return sql.exec('SELECT id FROM chat WHERE autor = ?', uid).toArray().map((r) => r.id); },
    metaPegar(k) { const r = um(sql.exec('SELECT v FROM meta WHERE k = ?', k)); return r ? r.v : null; },
    metaPor(k, v) { sql.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', k, String(v)); },
    tudoApagar() { for (const t of ['chat', 'quadro', 'docs', 'meta', 'acesso']) sql.exec('DELETE FROM ' + t); qMem = null; dMem = null; },
  };
}

export class Sala extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.criarTabelas();
    this.logica = new SalaLogica({ banco: bancoSql(this.sql) });
    this.rajadas = new Map();
    // o "ping" de manter a conexão viva é respondido sem acordar a sala
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }

  criarTabelas() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS chat (id TEXT PRIMARY KEY, autor TEXT NOT NULL, texto TEXT NOT NULL, ts INTEGER NOT NULL)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS chat_ts ON chat (ts, id)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS quadro (id TEXT PRIMARY KEY, autor TEXT NOT NULL, ts INTEGER NOT NULL, dados TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS docs (col TEXT NOT NULL, id TEXT NOT NULL, dados TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (col, id))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS acesso (uid TEXT PRIMARY KEY, ok INTEGER NOT NULL, mestre INTEGER NOT NULL, ate INTEGER NOT NULL)');
  }

  async fetch(req) {
    const sid = new URL(req.url).pathname.split('/')[2];
    if (this.ctx.getWebSockets().length >= MAX_CONEXOES) return new Response('Sala cheia.', { status: 503 });
    const par = new WebSocketPair();
    const [cliente, servidor] = [par[0], par[1]];
    this.ctx.acceptWebSocket(servidor);
    servidor.serializeAttachment({ sid, uid: null, mestre: false, conf: 0 });
    return new Response(null, { status: 101, webSocket: cliente });
  }

  mandar(ws, obj) { try { ws.send(JSON.stringify(obj)); } catch { /* já fechou */ } }
  fechar(ws, codigo, motivo) { try { ws.close(codigo, motivo); } catch { /* já fechou */ } }
  // pra todo mundo que já entrou; com pode(quem), só pra quem pode ler (a ficha do player, os ataques dele…)
  espalhar(obj, pode) {
    const txt = JSON.stringify(obj);
    for (const ws of this.ctx.getWebSockets()) {
      const at = ws.deserializeAttachment();
      if (!at || !at.uid || (pode && !pode({ uid: at.uid, mestre: !!at.mestre }))) continue;
      try { ws.send(txt); } catch { /* já fechou */ }
    }
  }
  excedeu(ws) {
    const agora = Date.now(), l = (this.rajadas.get(ws) || []).filter((t) => agora - t < RAJADA_MS);
    l.push(agora); this.rajadas.set(ws, l);
    return l.length > RAJADA_N;
  }

  async acesso(sid, uid, token) {
    const agora = Date.now();
    const c = this.sql.exec('SELECT ok, mestre, ate FROM acesso WHERE uid = ?', uid).toArray()[0];
    if (c && c.ate > agora) return { ok: !!c.ok, mestre: !!c.mestre };
    let a;
    try { a = await conferirAcesso(this.env.PROJETO, token, sid, uid); } catch (e) {
      console.warn('acesso', e && e.message);
      if (c && c.ok && c.ate + ACESSO_RESERVA - ACESSO_VALE > agora) return { ok: true, mestre: !!c.mestre };
      return { ok: false, falhou: true };
    }
    this.sql.exec('INSERT OR REPLACE INTO acesso (uid, ok, mestre, ate) VALUES (?, ?, ?, ?)', uid, a.ok ? 1 : 0, a.mestre ? 1 : 0, agora + (a.ok ? ACESSO_VALE : ACESSO_NEGADO_VALE));
    if (a.ok && a.gm && this.logica.banco.metaPegar('gm') !== a.gm) this.logica.banco.metaPor('gm', a.gm); // o mestre da sessão (pra ler o fundo do quadro)
    return { ok: !!a.ok, mestre: !!a.mestre };
  }

  // o que ainda estava no Firestore vem uma vez só, com o token de quem entrou (as regras do banco valem). Os
  // documentos da mesa, com o do mestre (o player só lê a própria ficha: essa vem quando ele entra)
  async importar(sid, gm, token, uid) {
    const b = this.logica.banco;
    if (gm && uid === gm && !this.logica.docsImportados()) {
      try { this.logica.importarDocs(await lerDocsAntigos(this.env.PROJETO, token, sid, gm)); } catch (e) { console.warn('importar docs', e && e.message); }
    } else if (uid && uid !== gm && !this.logica.docsImportados() && b.metaPegar('ficha:' + uid) !== '1') {
      try {
        const f = await lerFichaAntiga(this.env.PROJETO, token, sid, uid);
        this.logica.importarDocs({ fichas: f ? [f] : [] }, { marcar: false });
        b.metaPor('ficha:' + uid, '1');
      } catch (e) { console.warn('importar ficha', e && e.message); }
    }
    if (!this.logica.importado()) {
      try { this.logica.importar(await lerChatAntigo(this.env.PROJETO, token, sid)); } catch (e) { console.warn('importar chat', e && e.message); }
    }
    if (!this.logica.quadroImportado() && gm) {
      try { this.logica.importarQuadro(await lerQuadroAntigo(this.env.PROJETO, token, sid, gm)); } catch (e) { console.warn('importar quadro', e && e.message); }
    }
  }

  async oi(ws, at, d) {
    let uid;
    try { uid = await verificarToken(d.token, this.env.PROJETO); } catch {
      this.mandar(ws, { t: 'erro', codigo: 'token' }); return this.fechar(ws, 4001, 'token');
    }
    if (at.uid && at.uid !== uid) return this.fechar(ws, 4001, 'outra-conta');
    const a = await this.acesso(at.sid, uid, d.token);
    if (!a.ok) {
      // falha do Firestore: o site tenta de novo depois; sem acesso: o site para de tentar
      this.mandar(ws, { t: 'erro', codigo: a.falhou ? 'tente-depois' : 'sem-acesso' });
      return this.fechar(ws, a.falhou ? 4503 : 4003, a.falhou ? 'tente-depois' : 'sem-acesso');
    }
    await this.importar(at.sid, this.logica.banco.metaPegar('gm'), d.token, uid);
    ws.serializeAttachment({ ...at, uid, mestre: !!a.mestre, conf: Date.now() });
    if (at.uid) this.mandar(ws, { t: 'renovado', ref: d.ref });
    else for (const x of this.logica.entrar({ uid, mestre: a.mestre })) this.mandar(ws, x);
  }

  async webSocketMessage(ws, bruto) {
    if (typeof bruto !== 'string' || bruto.length > MAX_BYTES) return this.fechar(ws, 1009, 'grande');
    let d;
    try { d = JSON.parse(bruto); } catch { return this.mandar(ws, { t: 'erro', codigo: 'formato' }); }
    if (!d || typeof d !== 'object') return this.mandar(ws, { t: 'erro', codigo: 'formato' });
    const at = ws.deserializeAttachment() || {};
    if (this.excedeu(ws)) return this.mandar(ws, { t: 'erro', codigo: 'devagar', ref: d.ref });
    if (d.t === 'oi') return this.oi(ws, at, d);
    if (!at.uid) return this.fechar(ws, 4001, 'sem-oi');
    if (Date.now() - at.conf > RENOVAR) return this.mandar(ws, { t: 'erro', codigo: 'renovar', ref: d.ref });
    const r = this.logica.mensagem({ uid: at.uid, mestre: at.mestre }, d);
    for (const x of r.este) this.mandar(ws, x);
    for (const x of r.todos) this.espalhar(x);
    for (const x of r.alguns || []) this.espalhar(x.msg, x.pode);
  }

  async webSocketClose(ws) { this.rajadas.delete(ws); this.fechar(ws, 1000, 'tchau'); }
  async webSocketError(ws) { this.rajadas.delete(ws); }

  // excluir conta: o que a pessoa escreveu aqui some pra todo mundo na hora
  async apagarDe(uid) {
    const { todos, alguns } = this.logica.apagarDe(uid);
    for (const x of todos) this.espalhar(x);
    for (const x of alguns) this.espalhar(x.msg, x.pode);
    this.sql.exec('DELETE FROM acesso WHERE uid = ?', uid);
    return todos.length + alguns.length;
  }

  // o mestre excluiu a conta (e as sessões dele): fecha as conexões e apaga tudo
  async apagarTudo() {
    for (const ws of this.ctx.getWebSockets()) { this.mandar(ws, { t: 'sala-apagada' }); this.fechar(ws, 4004, 'sala-apagada'); }
    await this.ctx.storage.deleteAll();
    this.criarTabelas(); // a mesma instância pode receber outra conexão (que vai ser recusada: a sessão sumiu)
    this.logica = new SalaLogica({ banco: bancoSql(this.sql) });
  }
}
