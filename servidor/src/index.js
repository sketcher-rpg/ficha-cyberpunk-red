// Sketcher — servidor da sala ao vivo (Cloudflare Worker + Durable Objects, plano grátis).
//
// Uma sala (Durable Object `Sala`) por sessão, com o banco SQLite dela. O site conecta por WebSocket em /sala/<sessão>
// já com o login (podeAbrir: sem ele o Worker recusa e a sala nem acorda), manda { t:'oi', token } com o token do login do Firebase e o servidor confere: token válido (token.js) e pessoa
// liberada na mesa (firestore.js, a mesma conta das regras do Firestore). Daí em diante a sala troca mensagens com
// todo mundo que está nela (sala.js). Sala sem ninguém dorme (hibernação) e não gasta.
// Os arquivos (PDFs dos livros da mesa e imagens) ficam em 16 Durable Objects `Arquivos`, pelo começo do id
// (arquivos.js); o Worker confere quem pode antes de passar o pedido adiante.
//
//   GET    /                                  → texto curto (pra ver se está no ar)
//   WS     /sala/<sid>                        → a sala ao vivo
//   POST   /sala/<sid>/apagar-meus            → apaga o que a pessoa escreveu nesta sala (excluir conta)
//   POST   /sala/<sid>/apagar-sala            → o mestre dono apaga a sala inteira (excluir conta de mestre)
//   POST   /arquivo/<id>/inicio?sala=&livro=  → começa um envio ({hashes, tamanho, tipo}): devolve o que falta
//   POST   /arquivo/<id>/<i>                  → um pedaço (1 MB) do arquivo
//   GET    /arquivo/<id>/bloco/<b>?sala=<sid> → 8 MB do livro, pra quem é da mesa que tem o livro
//   DELETE /arquivo/<id>?sala=<sid>&livro=<l> → o mestre tira o livro da sessão (o arquivo sai se ninguém mais usa)
//   GET    /img/<id> · /img/legado/<id>       → uma imagem (as antigas vêm do Firestore uma vez e ficam aqui)
//   GET    /espaco-livros                     → quanto os livros da pessoa (mestre) ocupam e o limite
//   POST   /apagar-arquivos                   → excluir conta: tudo o que a pessoa enviou

import { DurableObject } from 'cloudflare:workers';
import { SalaLogica } from './sala.js';
import { verificarToken } from './token.js';
import { credencial, conferirAcesso, lerChatAntigo, lerQuadroAntigo, lerDocsAntigos, lerFichaAntiga, lerLivrosAntigos, lerImagemAntiga, lerConteudoAntigo, lerNpcsAntigos } from './firestore.js';
import { ArquivosLogica, parteDe, tipoDe, iniciarLivro, espacoDosLivros, PEDACO, FORA_DA_MESA, LIVROS_POR_MESTRE } from './arquivos.js';

const ACESSO_VALE = 15 * 60e3; // a conferência de acesso vale isso (depois confere de novo no Firestore)
const ACESSO_NEGADO_VALE = 60e3; // recusa guardada por pouco tempo: o mestre pode aprovar já já
const ACESSO_RESERVA = 7 * 24 * 3600e3; // se o Firestore falhar, vale a última conferência boa até isso
const RENOVAR = 55 * 60e3; // o token do Firebase dura 1 hora: o site manda outro antes disso
// conexão que passou disso sem renovar (o site renova a cada 40 min) para de receber a sala e é fechada: quem foi
// tirado da mesa e não renova (o site mexido, a aba largada) não fica ouvindo pra sempre. Ao voltar, confere de novo
const CONEXAO_VELHA = 65 * 60e3;
const RAJADA_N = 80, RAJADA_MS = 10e3; // até 80 mensagens a cada 10 segundos por conexão (limpar ataques resolvidos manda vários)
const LASER_N = 70; // o laser tem conta própria (até 70 a cada 10 segundos; passou disso, o traço é jogado fora sem aviso)
const MAX_BYTES = 2000000; // a ficha com retrato passa de 600 mil; um traço comprido do quadro tem uns 20 mil
const MAX_CONEXOES = 300; // conexões de quem já se identificou
// quem conecta e não manda o "oi" com o login em 30 segundos cai (o site manda assim que a conexão abre). Enquanto
// isso não ocupa lugar na sala: cabem até 50 esperando, e a que espera há mais tempo dá lugar pra nova
const SEM_OI = 30e3;
const MAX_ESPERANDO = 50;

const sidOk = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(s);
const origens = (env) => String(env.ORIGENS || '').split(',').map((x) => x.trim()).filter(Boolean);
// fora do navegador não tem Origin (o token continua obrigatório); no navegador, só o site
const origemOk = (req, env) => { const o = req.headers.get('Origin'); return !o || origens(env).includes(o); };
function cabecalhos(req, env) {
  const o = req.headers.get('Origin');
  const h = { 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Firebase-AppCheck',
    'Access-Control-Expose-Headers': 'X-Blocos, X-Tamanho', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
  if (o && origens(env).includes(o)) h['Access-Control-Allow-Origin'] = o;
  return h;
}
const resposta = (obj, status, h) => new Response(JSON.stringify(obj), { status, headers: { ...h, 'Content-Type': 'application/json; charset=utf-8' } });
const salaDe = (env, sid) => env.SALA.get(env.SALA.idFromName(sid));
const arquivosDe = (env, id) => env.ARQUIVOS.get(env.ARQUIVOS.idFromName('arquivos-' + parteDe(id)));
// a cota de imagens de cada conta fica num Arquivos à parte (só a tabela das contas), pelo começo do uid
const contasDe = (env, uid) => env.ARQUIVOS.get(env.ARQUIVOS.idFromName('contas-' + uid[0]));
const PARTES = '0123456789abcdef';
const todosArquivos = (env) => [...PARTES].map((p) => env.ARQUIVOS.get(env.ARQUIVOS.idFromName('arquivos-' + p)));

// ---------- a porta da sala: quem não fez login não chega a acordar o Durable Object ----------
// O navegador não deixa pôr cabeçalho numa conexão WebSocket: o token vem na lista de "protocolos" dela
// (Sec-WebSocket-Protocol: sketcher, login.<token>), e a sala responde que escolheu "sketcher".
const PROTOCOLO = 'sketcher';
const protocolosDe = (req) => (req.headers.get('Sec-WebSocket-Protocol') || '').split(',').map((x) => x.trim());
// o endereço de internet de quem pediu; em IPv6 cada casa tem uma faixa /64 inteira, então conta a faixa
function enderecoDe(req) {
  const ip = req.headers.get('CF-Connecting-IP') || '';
  if (!ip.includes(':')) return ip;
  const [a, b] = ip.toLowerCase().split('::'), ini = a ? a.split(':') : [], fim = b ? b.split(':') : [];
  const g = b === undefined ? ini : [...ini, ...Array(Math.max(0, 8 - ini.length - fim.length)).fill('0'), ...fim];
  return g.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}
// os limites por minuto (wrangler.toml, [[ratelimits]]); sem eles (testes) ou se falharem, deixa passar
async function cabeNoLimite(limite, key, delta = 1) {
  if (!limite || !key) return true;
  try { return (await limite.limit({ key, delta })).success; } catch (e) { console.warn('limite', e && e.message); return true; }
}
// null = pode abrir; senão, a resposta com a recusa
async function podeAbrir(req, env) {
  const nao = (status, texto) => new Response(texto, { status });
  if (!origens(env).includes(req.headers.get('Origin'))) return nao(403, 'Origem não permitida.'); // o navegador sempre diz a origem
  const p = protocolosDe(req).find((x) => x.startsWith('login.')), token = p && p.slice(6);
  // página aberta antes desta versão conecta sem o login e só o manda no "oi": vale até ENTRADA_ANTIGA_ATE, e cada
  // conexão assim pesa 3 no limite do endereço. Passou da data, precisa recarregar o site
  if (!(await cabeNoLimite(env.LIMITE_ENDERECO, enderecoDe(req), token ? 1 : 3))) return nao(429, 'Muitas conexões. Espere um pouco.');
  if (!token) return Date.now() < Date.parse(env.ENTRADA_ANTIGA_ATE || '') ? null : nao(401, 'Entre na conta.');
  let uid;
  try { uid = await verificarToken(token, env.PROJETO); } catch { return nao(401, 'Entre na conta.'); }
  return (await cabeNoLimite(env.LIMITE_CONTA, uid)) ? null : nao(429, 'Muitas conexões. Espere um pouco.');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/') return new Response('Sketcher · sala ao vivo', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    const h = cabecalhos(req, env);
    if (!origemOk(req, env)) return new Response('Origem não permitida.', { status: 403 });
    const m = /^\/sala\/([^/]+)(\/apagar-meus|\/apagar-sala)?$/.exec(url.pathname);
    if (m && sidOk(m[1]) && !m[2]) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Só WebSocket.', { status: 426 });
      return (await podeAbrir(req, env)) || salaDe(env, m[1]).fetch(req);
    }
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    // daqui pra baixo, tudo com o token do login
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    // o que vai pro Firestore em nome da pessoa: o token e o sinal do App Check (firestore.js)
    const cred = credencial(token, req.headers.get('X-Firebase-AppCheck'));
    let uid = null;
    const entrar = async () => { try { uid = await verificarToken(token, env.PROJETO); return true; } catch { return false; } };
    if (m && sidOk(m[1])) {
      if (req.method !== 'POST') return resposta({ erro: 'metodo' }, 405, h);
      if (!(await entrar())) return resposta({ erro: 'token' }, 401, h);
      const sid = m[1], sala = salaDe(env, sid);
      if (m[2] === '/apagar-meus') return resposta({ ok: true, apagadas: await sala.apagarDe(uid) }, 200, h);
      // a sala inteira: só o mestre dono, conferido no Firestore antes de a sessão sumir de lá
      const a = await conferirAcesso(env.PROJETO, cred, sid, uid).catch(() => ({ ok: false }));
      if (!a.ok || a.gm !== uid) return resposta({ erro: 'sem-permissao' }, 403, h);
      await sala.apagarTudo();
      return resposta({ ok: true }, 200, h);
    }
    const ma = /^\/arquivo\/([0-9a-f]{64})(?:\/(inicio|\d+|bloco\/\d+))?$/.exec(url.pathname);
    const mi = /^\/img\/(?:([0-9a-f]{64})|legado\/([A-Za-z0-9_-]{1,64}))$/.exec(url.pathname);
    if (!ma && !mi && url.pathname !== '/apagar-arquivos' && url.pathname !== '/espaco-livros') return new Response('Não achei.', { status: 404, headers: h });
    if (!(await entrar())) return resposta({ erro: 'token' }, 401, h);
    const sid = url.searchParams.get('sala'), livro = url.searchParams.get('livro');
    if ((sid !== null && !sidOk(sid)) || (livro !== null && !sidOk(livro))) return resposta({ erro: 'formato' }, 400, h);
    try {
      if (url.pathname === '/apagar-arquivos' && req.method === 'POST') {
        let n = 0;
        for (const p of todosArquivos(env)) n += await p.apagarDono(uid);
        await contasDe(env, uid).apagarConta(uid);
        return resposta({ ok: true, apagados: n }, 200, h);
      }
      if (url.pathname === '/espaco-livros' && req.method === 'GET') return resposta({ usado: await espacoDosLivros(todosArquivos(env), uid), limite: LIVROS_POR_MESTRE }, 200, h);
      if (mi) {
        if (req.method !== 'GET') return resposta({ erro: 'metodo' }, 405, h);
        const id = mi[1] || 'legado-' + mi[2], arq = arquivosDe(env, id);
        const r = mi[1] ? await arq.ler(id, null) : await arq.legado(mi[2], cred, env.PROJETO);
        if (!r || tipoDe(r.tipo) !== 'imagem') return resposta({ erro: 'nao-existe' }, 404, h);
        return new Response(r.bytes, { headers: { ...h, 'Content-Type': r.tipo, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=31536000, immutable' } });
      }
      const id = ma[1], arq = arquivosDe(env, id), qual = ma[2] || '';
      if (qual === 'inicio' && req.method === 'POST') {
        const d = await req.json().catch(() => null);
        if (!d) return resposta({ erro: 'formato' }, 400, h);
        const classe = tipoDe(d.tipo);
        // imagem: dentro da sala, só quem é da mesa; fora (a foto do perfil), só pequena, e a conta guarda as últimas.
        // Imagem nova gasta a cota do dia da conta
        const fora = classe === 'imagem' && !sid;
        if (classe === 'imagem') {
          if (sid && !(await salaDe(env, sid).daMesa(sid, uid, cred))) return resposta({ erro: 'sem-permissao' }, 403, h);
          if (!Number.isInteger(d.tamanho) || d.tamanho < 1) return resposta({ erro: 'formato' }, 400, h);
          if (fora && d.tamanho > FORA_DA_MESA.max) return resposta({ erro: 'grande' }, 413, h);
          if (await arq.gastaCota(id, fora ? uid + ':perfil' : uid) && !(await contasDe(env, uid).gastar(uid, d.tamanho))) return resposta({ erro: 'cota' }, 429, h);
        }
        // livro: só o mestre da sessão; o dono é "mestre:sessão:livro" (o mesmo PDF em dois livros da mesa são dois
        // donos). Imagem: qualquer um que entrou, dono é ele
        if (classe === 'livro' && (!sid || !livro || !(await salaDe(env, sid).ehMestre(sid, uid, cred)))) return resposta({ erro: 'sem-permissao' }, 403, h);
        const envio = { id, hashes: d.hashes, tamanho: d.tamanho, tipo: d.tipo };
        if (classe === 'livro') { // cabe no limite do mestre?
          const r = await iniciarLivro({ arq, partes: todosArquivos(env), uid, dono: `${uid}:${sid}:${livro}`, envio });
          return resposta(r, r.erro === 'espaco' ? 507 : r.erro ? 400 : 200, h);
        }
        const r = await arq.inicio({ ...envio, dono: fora ? uid + ':perfil' : uid });
        if (fora && !r.erro) for (const velha of await contasDe(env, uid).foraDaMesa(uid, id)) await arquivosDe(env, velha).soltar(velha, uid + ':perfil');
        return resposta(r, r.erro ? 400 : 200, h);
      }
      if (/^\d+$/.test(qual) && req.method === 'POST') {
        const corpo = await req.arrayBuffer();
        if (corpo.byteLength > PEDACO) return resposta({ erro: 'grande' }, 413, h);
        const r = await arq.pedaco(id, Number(qual), corpo, uid);
        return resposta(r, r.erro ? (r.erro === 'sem-permissao' ? 403 : r.erro === 'tipo' ? 415 : 400) : 200, h);
      }
      if (qual.startsWith('bloco/') && req.method === 'GET') {
        if (!sid || !(await salaDe(env, sid).podeBaixar(sid, uid, cred, id))) return resposta({ erro: 'sem-permissao' }, 403, h);
        const r = await arq.ler(id, Number(qual.slice(6)));
        if (!r) return resposta({ erro: 'nao-existe' }, 404, h);
        return new Response(r.bytes, { headers: { ...h, 'Content-Type': r.tipo, 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Blocos': String(r.blocos), 'X-Tamanho': String(r.tamanho) } });
      }
      if (!qual && req.method === 'DELETE') {
        if (!sid || !livro) return resposta({ erro: 'formato' }, 400, h);
        return resposta({ ok: true, apagado: await arq.soltar(id, `${uid}:${sid}:${livro}`) }, 200, h);
      }
      return resposta({ erro: 'metodo' }, 405, h);
    } catch (e) {
      console.warn('arquivo', e && e.message);
      return resposta({ erro: 'falhou' }, 500, h);
    }
  },
};

// o banco da sala no SQLite do Durable Object, com a mesma interface do bancoNaMemoria (sala.js)
function bancoSql(sql) {
  const um = (c) => c.toArray()[0] || null;
  // uma linha do chat: as reações ficam em JSON na coluna reac (sem reação, a mensagem não leva o campo)
  const msgDe = (r) => {
    if (!r) return null;
    const m = { id: r.id, autor: r.autor, texto: r.texto, ts: r.ts };
    if (r.reac) try { m.reac = JSON.parse(r.reac); } catch { /* fica sem */ }
    return m;
  };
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
    chatPegar(id) { return msgDe(um(sql.exec('SELECT id, autor, texto, ts, reac FROM chat WHERE id = ?', id))); },
    chatApagar(id) { sql.exec('DELETE FROM chat WHERE id = ?', id); },
    chatUltimas(n) { return sql.exec('SELECT id, autor, texto, ts, reac FROM chat ORDER BY ts DESC, id DESC LIMIT ?', n).toArray().reverse().map(msgDe); },
    chatReagir(id, reac) { sql.exec('UPDATE chat SET reac = ? WHERE id = ?', Object.keys(reac).length ? JSON.stringify(reac) : null, id); },
    chatComReacaoDe(uid) { return sql.exec('SELECT id, autor, texto, ts, reac FROM chat WHERE reac LIKE ?', '%' + JSON.stringify(uid) + '%').toArray().map(msgDe).filter((m) => m.reac && m.reac[uid]); },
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
    this.rajadas = new Map(); this.rajadasLaser = new Map();
    this.entrando = new Set(); // conexões com o "oi" sendo conferido agora (o Firestore pode demorar)
    this.expulsos = new Map(); // uid → quando o mestre tirou da mesa (uma conferência que já estava em andamento não vale)
    // o "ping" de manter a conexão viva é respondido sem acordar a sala
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }

  criarTabelas() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS chat (id TEXT PRIMARY KEY, autor TEXT NOT NULL, texto TEXT NOT NULL, ts INTEGER NOT NULL)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS chat_ts ON chat (ts, id)');
    // as reações (JSON { uid: ícone }) vieram depois: a coluna entra nas salas que já existiam
    try { this.sql.exec('ALTER TABLE chat ADD COLUMN reac TEXT'); } catch { /* já tem */ }
    this.sql.exec('CREATE TABLE IF NOT EXISTS quadro (id TEXT PRIMARY KEY, autor TEXT NOT NULL, ts INTEGER NOT NULL, dados TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS docs (col TEXT NOT NULL, id TEXT NOT NULL, dados TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (col, id))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS acesso (uid TEXT PRIMARY KEY, ok INTEGER NOT NULL, mestre INTEGER NOT NULL, ate INTEGER NOT NULL)');
  }

  async fetch(req) {
    const sid = new URL(req.url).pathname.split('/')[2];
    const { dentro, esperando } = this.faxina();
    if (dentro >= MAX_CONEXOES) return new Response('Sala cheia.', { status: 503 });
    esperando.sort((a, b) => a.desde - b.desde);
    while (esperando.length >= MAX_ESPERANDO) this.fechar(esperando.shift().ws, 4001, 'sem-oi');
    const par = new WebSocketPair();
    const [cliente, servidor] = [par[0], par[1]];
    this.ctx.acceptWebSocket(servidor);
    servidor.serializeAttachment({ sid, uid: null, mestre: false, conf: 0, desde: Date.now() });
    await this.marcarFaxina();
    // o navegador derruba a conexão se pediu um protocolo e o servidor não diz qual escolheu
    const headers = protocolosDe(req).includes(PROTOCOLO) ? { 'Sec-WebSocket-Protocol': PROTOCOLO } : {};
    return new Response(null, { status: 101, webSocket: cliente, headers });
  }

  // fecha quem não se identificou a tempo e quem passou de CONEXAO_VELHA sem renovar; conta o resto
  faxina() {
    const agora = Date.now(), esperando = [];
    let dentro = 0;
    for (const ws of this.ctx.getWebSockets()) {
      const at = ws.deserializeAttachment() || {};
      if (at.fim) continue; // já mandamos fechar: só falta o outro lado responder
      if (this.entrando.has(ws)) dentro++;
      else if (at.uid) {
        if (agora - (at.conf || 0) <= CONEXAO_VELHA) dentro++;
        else { this.mandar(ws, { t: 'erro', codigo: 'renovar' }); this.fechar(ws, 4001, 'renovar'); }
      } else if (agora - (at.desde || 0) > SEM_OI) this.fechar(ws, 4001, 'sem-oi');
      else esperando.push({ ws, desde: at.desde });
    }
    return { dentro, esperando };
  }
  // o alarme do Durable Object acorda a sala pra faxina (um temporizador comum não deixaria ela dormir)
  async marcarFaxina() {
    try { if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + SEM_OI + 1000); } catch (e) { console.warn('alarme', e && e.message); }
  }
  async alarm() { if (this.faxina().esperando.length) await this.marcarFaxina(); }

  mandar(ws, obj) { try { ws.send(JSON.stringify(obj)); } catch { /* já fechou */ } }
  fechar(ws, codigo, motivo) {
    try { ws.serializeAttachment({ ...ws.deserializeAttachment(), fim: true }); } catch { /* já fechou */ }
    try { ws.close(codigo, motivo); } catch { /* já fechou */ }
  }
  // pra todo mundo que já entrou; com pode(quem), só pra quem pode ler (a ficha do player, os ataques dele…).
  // Conexão sem renovar há mais de CONEXAO_VELHA não recebe: fecha (o site reconecta e o acesso é conferido de novo)
  espalhar(obj, pode) {
    const txt = JSON.stringify(obj), agora = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const at = ws.deserializeAttachment();
      if (!at || !at.uid || at.fim) continue;
      if (agora - (at.conf || 0) > CONEXAO_VELHA) { this.mandar(ws, { t: 'erro', codigo: 'renovar' }); this.fechar(ws, 4001, 'renovar'); continue; }
      if (pode && !pode({ uid: at.uid, mestre: !!at.mestre })) continue;
      try { ws.send(txt); } catch { /* já fechou */ }
    }
  }

  // o mestre tirou alguém da mesa (removido ou recusado, já gravado no Firestore): a conferência guardada sai e as
  // conexões dessa pessoa fecham na hora. Se ela voltar, o acesso é conferido de novo no Firestore (e recusado)
  expulsar(ws, at, d) {
    const ref = typeof d.ref === 'string' ? d.ref.slice(0, 40) : undefined;
    if (!at.mestre) return this.mandar(ws, { t: 'erro', codigo: 'sem-permissao', ref });
    if (!sidOk(d.uid)) return this.mandar(ws, { t: 'erro', codigo: 'formato', ref });
    if (d.uid === at.uid || d.uid === this.logica.banco.metaPegar('gm')) return this.mandar(ws, { t: 'erro', codigo: 'sem-permissao', ref });
    this.sql.exec('DELETE FROM acesso WHERE uid = ?', d.uid);
    this.expulsos.set(d.uid, Date.now());
    let n = 0;
    for (const o of this.ctx.getWebSockets()) {
      const a = o.deserializeAttachment();
      if (!a || a.uid !== d.uid) continue;
      this.mandar(o, { t: 'erro', codigo: 'sem-acesso' }); this.fechar(o, 4003, 'removido'); n++;
    }
    this.mandar(ws, { t: 'feito', ref, fechadas: n });
  }
  excedeu(ws, mapa = this.rajadas, max = RAJADA_N) {
    const agora = Date.now(), l = (mapa.get(ws) || []).filter((t) => agora - t < RAJADA_MS);
    l.push(agora); mapa.set(ws, l);
    return l.length > max;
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
        const [f, livros] = await Promise.all([lerFichaAntiga(this.env.PROJETO, token, sid, uid), gm ? lerLivrosAntigos(this.env.PROJETO, token, sid, gm).catch(() => []) : []]);
        this.logica.importarDocs({ fichas: f ? [f] : [], livros }, { marcar: false });
        b.metaPor('ficha:' + uid, '1');
      } catch (e) { console.warn('importar ficha', e && e.message); }
    }
    if (gm && !this.logica.conteudoImportado()) {
      try {
        this.logica.importarDocs(await lerConteudoAntigo(this.env.PROJETO, token, sid, gm), { marcar: false });
        b.metaPor('npcsFaltam', '1'); this.logica.marcarConteudo();
      } catch (e) { console.warn('importar conteudo', e && e.message); }
    }
    // os NPCs só com o token do mestre (tem os ocultos no meio); quem já estava na sala recebe os visíveis na hora
    if (gm && uid === gm && b.metaPegar('npcsFaltam') === '1') {
      try {
        const antigos = await lerNpcsAntigos(this.env.PROJETO, token, sid, gm);
        const novos = antigos.filter((x) => !b.docPegar('npcs', x.id));
        this.logica.importarDocs({ npcs: novos }, { marcar: false }); b.metaPor('npcsFaltam', '0');
        for (const x of novos) { const d = b.docPegar('npcs', x.id); if (d) for (const m of this.logica.mudancaDoc('npcs', x.id, d)) this.espalhar(m.msg, m.pode); }
      } catch (e) { console.warn('importar npcs', e && e.message); }
    }
    if (!this.logica.importado()) {
      try { this.logica.importar(await lerChatAntigo(this.env.PROJETO, token, sid)); } catch (e) { console.warn('importar chat', e && e.message); }
    }
    if (!this.logica.quadroImportado() && gm) {
      try { this.logica.importarQuadro(await lerQuadroAntigo(this.env.PROJETO, token, sid, gm)); } catch (e) { console.warn('importar quadro', e && e.message); }
    }
  }

  async oi(ws, at, d) {
    this.entrando.add(ws);
    try { await this.conferirOi(ws, at, d); } finally { this.entrando.delete(ws); }
  }
  async conferirOi(ws, at, d) {
    let uid;
    try { uid = await verificarToken(d.token, this.env.PROJETO); } catch {
      this.mandar(ws, { t: 'erro', codigo: 'token' }); return this.fechar(ws, 4001, 'token');
    }
    if (at.uid && at.uid !== uid) return this.fechar(ws, 4001, 'outra-conta');
    const cred = credencial(d.token, d.ac);
    const inicio = Date.now();
    const a = await this.acesso(at.sid, uid, cred);
    // o mestre tirou a pessoa enquanto o Firestore era lido: vale a remoção
    if (a.ok && (this.expulsos.get(uid) || -1) >= inicio) { this.sql.exec('DELETE FROM acesso WHERE uid = ?', uid); a.ok = false; }
    if (!a.ok) {
      // falha do Firestore: o site tenta de novo depois; sem acesso: o site para de tentar
      this.mandar(ws, { t: 'erro', codigo: a.falhou ? 'tente-depois' : 'sem-acesso' });
      return this.fechar(ws, a.falhou ? 4503 : 4003, a.falhou ? 'tente-depois' : 'sem-acesso');
    }
    await this.importar(at.sid, this.logica.banco.metaPegar('gm'), cred, uid);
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
    if (at.fim) return; // já mandamos fechar
    if (d.t === 'laser') { if (this.excedeu(ws, this.rajadasLaser, LASER_N)) return; }
    else if (this.excedeu(ws)) return this.mandar(ws, { t: 'erro', codigo: 'devagar', ref: d.ref });
    if (d.t === 'oi') return this.oi(ws, at, d);
    if (!at.uid) return this.fechar(ws, 4001, 'sem-oi');
    if (Date.now() - at.conf > RENOVAR) return this.mandar(ws, { t: 'erro', codigo: 'renovar', ref: d.ref });
    if (d.t === 'expulsar') return this.expulsar(ws, at, d);
    const r = this.logica.mensagem({ uid: at.uid, mestre: at.mestre }, d);
    for (const x of r.este) this.mandar(ws, x);
    for (const x of r.todos) this.espalhar(x);
    for (const x of r.alguns || []) this.espalhar(x.msg, x.pode);
  }

  async webSocketClose(ws) { this.rajadas.delete(ws); this.rajadasLaser.delete(ws); this.fechar(ws, 1000, 'tchau'); }
  async webSocketError(ws) { this.rajadas.delete(ws); this.rajadasLaser.delete(ws); }

  // pros arquivos: quem é o mestre (pode enviar livro pra mesa) e quem pode baixar um livro (é da mesa e o livro está
  // na lista da sessão)
  async ehMestre(sid, uid, token) { const a = await this.acesso(sid, uid, token); return !!(a.ok && a.mestre); }
  async daMesa(sid, uid, token) { return !!(await this.acesso(sid, uid, token)).ok; }
  async podeBaixar(sid, uid, token, arquivo) {
    const a = await this.acesso(sid, uid, token);
    return !!a.ok && this.logica.banco.docsDe('livros').some((x) => x.d && x.d.arquivo === arquivo);
  }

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

// ---------- arquivos: 16 Durable Objects (pelo começo do id), cada um com o seu SQLite ----------
function bancoArquivosSql(sql) {
  const um = (c) => c.toArray()[0] || null;
  const buf = (b) => (b instanceof ArrayBuffer ? b : b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const linha = (r) => (r ? { id: r.id, tipo: r.tipo, tamanho: r.tamanho, n: r.n, hashes: JSON.parse(r.hashes), completo: !!r.completo, ts: r.ts } : null);
  return {
    arqPegar(id) { return linha(um(sql.exec('SELECT * FROM arquivos WHERE id = ?', id))); },
    arqPor(a) { sql.exec('INSERT OR REPLACE INTO arquivos (id, tipo, tamanho, n, hashes, completo, ts) VALUES (?, ?, ?, ?, ?, ?, ?)', a.id, a.tipo, a.tamanho, a.n, JSON.stringify(a.hashes), a.completo ? 1 : 0, a.ts); },
    arqApagar(id) { for (const t of ['pedacos', 'donos', 'arquivos']) sql.exec(`DELETE FROM ${t} WHERE id = ?`, id); },
    pedacoPor(id, i, b) { sql.exec('INSERT OR REPLACE INTO pedacos (id, i, dados) VALUES (?, ?, ?)', id, i, buf(b)); },
    pedacoLer(id, i) { const r = um(sql.exec('SELECT dados FROM pedacos WHERE id = ? AND i = ?', id, i)); return r ? new Uint8Array(r.dados) : null; },
    pedacosTem(id) { return sql.exec('SELECT i FROM pedacos WHERE id = ?', id).toArray().map((r) => r.i); },
    donoPor(id, d) { sql.exec('INSERT OR IGNORE INTO donos (id, dono) VALUES (?, ?)', id, d); },
    donoTirar(id, d) { sql.exec('DELETE FROM donos WHERE id = ? AND dono = ?', id, d); },
    donosDe(id) { return sql.exec('SELECT dono FROM donos WHERE id = ?', id).toArray().map((r) => r.dono); },
    donosComeco(uid) { return sql.exec('SELECT id, dono FROM donos WHERE dono = ? OR substr(dono, 1, ?) = ?', uid, uid.length + 1, uid + ':').toArray().map((r) => ({ id: r.id, dono: r.dono })); },
    // pelo índice donos_dono (';' é o caractere depois de ':'): só lê as linhas deste mestre
    livrosDe(uid) { return sql.exec("SELECT DISTINCT a.id, a.tamanho FROM donos d JOIN arquivos a ON a.id = d.id WHERE d.dono >= ? AND d.dono < ? AND a.tipo = 'application/pdf'", uid + ':', uid + ';').toArray().map((r) => r.tamanho); },
    contaPegar(uid) { const r = um(sql.exec('SELECT * FROM contas WHERE uid = ?', uid)); return r ? { dia: r.dia, n: r.n, bytes: r.bytes, fotos: JSON.parse(r.fotos) } : null; },
    contaPor(uid, c) { sql.exec('INSERT OR REPLACE INTO contas (uid, dia, n, bytes, fotos) VALUES (?, ?, ?, ?, ?)', uid, c.dia, c.n, c.bytes, JSON.stringify(c.fotos)); },
    contaApagar(uid) { sql.exec('DELETE FROM contas WHERE uid = ?', uid); },
    incompletosAntes(ts) { return sql.exec('SELECT id FROM arquivos WHERE completo = 0 AND ts < ?', ts).toArray().map((r) => r.id); },
  };
}

export class Arquivos extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS arquivos (id TEXT PRIMARY KEY, tipo TEXT NOT NULL, tamanho INTEGER NOT NULL, n INTEGER NOT NULL, hashes TEXT NOT NULL, completo INTEGER NOT NULL, ts INTEGER NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS pedacos (id TEXT NOT NULL, i INTEGER NOT NULL, dados BLOB NOT NULL, PRIMARY KEY (id, i))');
    sql.exec('CREATE TABLE IF NOT EXISTS donos (id TEXT NOT NULL, dono TEXT NOT NULL, PRIMARY KEY (id, dono))');
    sql.exec('CREATE INDEX IF NOT EXISTS donos_dono ON donos (dono)');
    sql.exec('CREATE TABLE IF NOT EXISTS contas (uid TEXT PRIMARY KEY, dia INTEGER NOT NULL, n INTEGER NOT NULL, bytes INTEGER NOT NULL, fotos TEXT NOT NULL)');
    this.logica = new ArquivosLogica({ banco: bancoArquivosSql(sql) });
  }
  inicio(d) { return this.logica.inicio(d); }
  gastaCota(id, dono) { return this.logica.gastaCota(id, dono); }
  livrosDe(uid) { return this.logica.livrosDe(uid); }
  livroAntes(id, uid, dono) { return this.logica.livroAntes(id, uid, dono); }
  gastar(uid, bytes) { return this.logica.gastar(uid, bytes); }
  foraDaMesa(uid, id) { return this.logica.foraDaMesa(uid, id); }
  apagarConta(uid) { return this.logica.apagarConta(uid); }
  // só quem começou o envio (é dono) manda os pedaços
  async pedaco(id, i, bytes, uid) {
    if (!this.logica.banco.donosDe(id).some((d) => d === uid || d.startsWith(uid + ':'))) return { erro: 'sem-permissao' };
    return this.logica.pedaco(id, i, bytes);
  }
  ler(id, bloco) { return this.logica.ler(id, bloco); }
  soltar(id, dono) { return this.logica.soltar(id, dono); }
  apagarDono(uid) { return this.logica.apagarDono(uid); }
  // imagem antiga: na primeira vez vem do Firestore (com o token de quem pediu: a regra "assets" vale) e fica aqui
  async legado(fid, token, projeto) {
    const id = 'legado-' + fid, ja = this.logica.ler(id, null);
    if (ja) return ja;
    const img = await lerImagemAntiga(projeto, token, fid);
    if (!img || !this.logica.guardarLegado(fid, img.tipo, img.bytes)) return null;
    return this.logica.ler(id, null);
  }
}
