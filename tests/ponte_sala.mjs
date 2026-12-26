// Ponte dos testes: o servidor da sala (a mesma lógica de servidor/src/sala.js) rodando em memória, falando por
// linhas JSON na entrada/saída padrão com o teste em Python, que liga as conexões WebSocket do navegador aqui.
// Token "fake:<uid>" (o do Firebase falso); quem estiver em "bloquear" fica sem acesso.
//   entra: {op:'abrir',c,sid} {op:'msg',c,dado} {op:'fechar',c} {op:'importar',sid,chat,quadro,docs}
//          {op:'quem',c,mestre} (o teste diz se quem vai entrar é o mestre da sessão) {op:'bloquear',uid}
//          {op:'http',n,metodo,caminho,auth,corpo(base64),legado:{tipo,b64}} (os pedidos HTTP: arquivos e excluir conta)
//   sai:   {c,envia} {c,fecha,motivo} {n,status,tipo,corpo(base64),cab}
import { createInterface } from 'node:readline';
import { SalaLogica } from '../servidor/src/sala.js';
import { ArquivosLogica, tipoDe, iniciarLivro, espacoDosLivros, PEDACO, FORA_DA_MESA, LIVROS_POR_MESTRE } from '../servidor/src/arquivos.js';

const salas = new Map(), conexoes = new Map(), bloqueados = new Set(), mestres = new Map();
const arquivos = new ArquivosLogica();
const sala = (sid) => { if (!salas.has(sid)) salas.set(sid, new SalaLogica()); return salas.get(sid); };
const sai = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const envia = (c, obj) => sai({ c, envia: JSON.stringify(obj) });

createInterface({ input: process.stdin }).on('line', (linha) => {
  let e; try { e = JSON.parse(linha); } catch { return; }
  if (e.op === 'abrir') conexoes.set(e.c, { sid: e.sid, uid: null, mestre: false });
  else if (e.op === 'fechar') conexoes.delete(e.c);
  else if (e.op === 'bloquear') bloqueados.add(e.uid);
  else if (e.op === 'importar') {
    const s = sala(e.sid);
    s.importar(e.chat); s.importarQuadro(e.quadro || {});
    if (e.docs && !s.docsImportados()) s.importarDocs(e.docs);
    if (e.conteudo && !s.conteudoImportado()) { s.importarDocs(e.conteudo, { marcar: false }); s.marcarConteudo(); }
  } else if (e.op === 'quem') { const cx = conexoes.get(e.c); if (cx) cx.ehMestre = !!e.mestre; }
  else if (e.op === 'http') http(e).catch((x) => sai({ n: e.n, status: 500, corpo: Buffer.from(String(x)).toString('base64') }));
  else if (e.op === 'msg') {
    const cx = conexoes.get(e.c); if (!cx) return;
    if (e.dado === '{"t":"ping"}') return sai({ c: e.c, envia: '{"t":"pong"}' });
    let d; try { d = JSON.parse(e.dado); } catch { return envia(e.c, { t: 'erro', codigo: 'formato' }); }
    const s = sala(cx.sid);
    if (d.t === 'oi') {
      const uid = typeof d.token === 'string' && d.token.startsWith('fake:') ? d.token.slice(5) : null;
      if (!uid) return sai({ c: e.c, fecha: 4001, motivo: 'token' });
      if (bloqueados.has(uid)) { envia(e.c, { t: 'erro', codigo: 'sem-acesso' }); return sai({ c: e.c, fecha: 4003, motivo: 'sem-acesso' }); }
      const novo = !cx.uid;
      cx.uid = uid; cx.mestre = cx.ehMestre !== undefined ? cx.ehMestre : uid === 'gm';
      if (cx.mestre) mestres.set(cx.sid, uid);
      if (!novo) return envia(e.c, { t: 'renovado' });
      for (const x of s.entrar(cx)) envia(e.c, x);
      return;
    }
    if (!cx.uid) return sai({ c: e.c, fecha: 4001, motivo: 'sem-oi' });
    // o mestre tirou alguém da mesa: as conexões dessa pessoa fecham (igual ao Durable Object, servidor/src/index.js)
    if (d.t === 'expulsar') {
      const ref = typeof d.ref === 'string' ? d.ref.slice(0, 40) : undefined;
      if (!cx.mestre || typeof d.uid !== 'string' || d.uid === cx.uid) return envia(e.c, { t: 'erro', codigo: 'sem-permissao', ref });
      let n = 0;
      for (const [c, o] of [...conexoes]) {
        if (o.sid !== cx.sid || o.uid !== d.uid) continue;
        envia(c, { t: 'erro', codigo: 'sem-acesso' }); sai({ c, fecha: 4003, motivo: 'removido' }); conexoes.delete(c); n++;
      }
      return envia(e.c, { t: 'feito', ref, fechadas: n });
    }
    const r = s.mensagem(cx, d);
    r.este.forEach((x) => envia(e.c, x));
    for (const [c, o] of conexoes) {
      if (o.sid !== cx.sid || !o.uid) continue;
      r.todos.forEach((x) => envia(c, x));
      (r.alguns || []).forEach((x) => { if (x.pode(o)) envia(c, x.msg); });
    }
  }
});

// ---------- o mesmo que o Worker faz com os arquivos (servidor/src/index.js), com o token "fake:<uid>" ----------
const espalhar = (sid, todos, alguns) => {
  for (const [c, o] of conexoes) {
    if (o.sid !== sid || !o.uid) continue;
    todos.forEach((x) => envia(c, x));
    alguns.forEach((x) => { if (x.pode(o)) envia(c, x.msg); });
  }
};
async function http(e) {
  const json = (status, obj) => sai({ n: e.n, status, tipo: 'application/json', corpo: Buffer.from(JSON.stringify(obj)).toString('base64') });
  const bytes = (b, tipo, cab = {}) => sai({ n: e.n, status: 200, tipo, corpo: Buffer.from(b).toString('base64'), cab });
  const uid = (e.auth || '').startsWith('Bearer fake:') ? e.auth.slice(12) : null;
  if (!uid) return json(401, { erro: 'token' });
  const url = new URL('https://x' + e.caminho), sid = url.searchParams.get('sala'), livro = url.searchParams.get('livro'), p = url.pathname;
  const corpo = e.corpo ? Buffer.from(e.corpo, 'base64') : Buffer.alloc(0);
  let m;
  if ((m = /^\/sala\/([^/]+)\/apagar-meus$/.exec(p))) { const r = sala(m[1]).apagarDe(uid); espalhar(m[1], r.todos, r.alguns); return json(200, { ok: true }); }
  if (/^\/sala\/[^/]+\/apagar-sala$/.test(p)) return json(200, { ok: true });
  if (p === '/espaco-livros') return json(200, { usado: await espacoDosLivros([arquivos], uid), limite: LIVROS_POR_MESTRE });
  if (p === '/apagar-arquivos') return json(200, { ok: true, apagados: arquivos.apagarDono(uid) });
  if ((m = /^\/img\/(?:([0-9a-f]{64})|legado\/([A-Za-z0-9_-]{1,64}))$/.exec(p))) {
    const id = m[1] || 'legado-' + m[2];
    let r = arquivos.ler(id, null);
    if (!r && m[2] && e.legado) { arquivos.guardarLegado(m[2], e.legado.tipo, Buffer.from(e.legado.b64, 'base64')); r = arquivos.ler(id, null); }
    if (!r || tipoDe(r.tipo) !== 'imagem') return json(404, { erro: 'nao-existe' });
    return bytes(r.bytes, r.tipo);
  }
  if (!(m = /^\/arquivo\/([0-9a-f]{64})(?:\/(inicio|\d+|bloco\/\d+))?$/.exec(p))) return json(404, { erro: 'nao-achei' });
  const id = m[1], qual = m[2] || '';
  if (qual === 'inicio') {
    const d = JSON.parse(corpo.toString() || 'null'), classe = tipoDe(d && d.tipo);
    if (classe === 'livro' && (!sid || !livro || mestres.get(sid) !== uid)) return json(403, { erro: 'sem-permissao' });
    // imagem: na sala, quem é da mesa; fora (foto do perfil), até FORA_DA_MESA.max; nova gasta a cota (como no Worker)
    const fora = classe === 'imagem' && !sid, dono = classe === 'livro' ? `${uid}:${sid}:${livro}` : fora ? uid + ':perfil' : uid;
    if (classe === 'imagem') {
      if (sid && bloqueados.has(uid)) return json(403, { erro: 'sem-permissao' });
      if (fora && d.tamanho > FORA_DA_MESA.max) return json(413, { erro: 'grande' });
      if (arquivos.gastaCota(id, dono) && !arquivos.gastar(uid, d.tamanho)) return json(429, { erro: 'cota' });
    }
    const envio = { id, hashes: d.hashes, tamanho: d.tamanho, tipo: d.tipo };
    const r = classe === 'livro' ? await iniciarLivro({ arq: arquivos, partes: [arquivos], uid, dono, envio }) : await arquivos.inicio({ ...envio, dono });
    if (r.erro === 'espaco') return json(507, r);
    if (fora && !r.erro) for (const velha of arquivos.foraDaMesa(uid, id)) arquivos.soltar(velha, uid + ':perfil');
    return json(r.erro ? 400 : 200, r);
  }
  if (/^\d+$/.test(qual)) {
    if (corpo.length > PEDACO) return json(413, { erro: 'grande' });
    if (!arquivos.banco.donosDe(id).some((x) => x === uid || x.startsWith(uid + ':'))) return json(403, { erro: 'sem-permissao' });
    const r = await arquivos.pedaco(id, Number(qual), new Uint8Array(corpo));
    return json(r.erro ? (r.erro === 'tipo' ? 415 : 400) : 200, r);
  }
  if (qual.startsWith('bloco/')) {
    const pode = sid && !bloqueados.has(uid) && sala(sid).banco.docsDe('livros').some((x) => x.d && x.d.arquivo === id);
    if (!pode) return json(403, { erro: 'sem-permissao' });
    const r = arquivos.ler(id, Number(qual.slice(6)));
    if (!r) return json(404, { erro: 'nao-existe' });
    return bytes(r.bytes, r.tipo, { 'X-Blocos': String(r.blocos), 'X-Tamanho': String(r.tamanho) });
  }
  if (e.metodo === 'DELETE' && sid && livro) return json(200, { ok: true, apagado: arquivos.soltar(id, `${uid}:${sid}:${livro}`) });
  return json(405, { erro: 'metodo' });
}
