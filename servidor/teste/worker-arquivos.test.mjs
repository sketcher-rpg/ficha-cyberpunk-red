// O Worker com os arquivos (livros e imagens) de ponta a ponta: Durable Objects Sala e Arquivos com SQLite de verdade,
// token assinado, Firestore de mentira
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { gerarChaves, token, fetchFalso } from './apoio.mjs';

register('./cf-ganchos.mjs', import.meta.url);
const { ctxFalso } = await import('./cf-workers.mjs');
const { Sala, Arquivos, default: worker } = await import('../src/index.js');
const { PEDACO, sha256, idDeHashes, COTA_DIA, FORA_DA_MESA } = await import('../src/arquivos.js');

const k = await gerarChaves('ka');
const docs = {
  'sessoes/s1': { gm: 'gm' },
  'mestres/gm/sessoes/s1': { gm: 'gm', aprovacao: 'manual' },
  'chaves/gm': {},
  'mestres/gm/sessoes/s1/membros/p1': { estado: 'aprovado' },
  'mestres/gm/sessoes/s1/membros/p9': { estado: 'removido' },
  'assets/AntigaFoto1': { dono: 'p1', url: 'data:image/png;base64,AQID', ts: 1 },
};

function ambiente() {
  globalThis.fetch = fetchFalso({ jwks: [k.jwk], docs });
  const env = { PROJETO: 'ficha-cpr', ORIGENS: 'https://sketcher-rpg.github.io' };
  const salas = {}, arqs = {};
  env.SALA = { idFromName: (n) => n, get: (n) => (salas[n] ||= new Sala(ctxFalso(), env)) };
  env.ARQUIVOS = { idFromName: (n) => n, get: (n) => (arqs[n] ||= new Arquivos(ctxFalso(), env)) };
  return { env, salas, arqs };
}
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
async function arquivo(tamanho, semente = 1, cabeca = []) {
  const bytes = new Uint8Array(tamanho);
  for (let i = 0; i < tamanho; i++) bytes[i] = (i * 13 + semente) & 255;
  bytes.set(cabeca.slice(0, tamanho));
  const pedacos = []; for (let i = 0; i < tamanho; i += PEDACO) pedacos.push(bytes.slice(i, i + PEDACO));
  const hashes = await Promise.all(pedacos.map((p) => sha256(p)));
  return { bytes, pedacos, hashes, id: await idDeHashes(hashes) };
}

test('livro da mesa: o mestre envia, quem é da mesa baixa, quem não é não; o mestre tira', async () => {
  const { env, salas } = ambiente();
  const tk = { gm: await token(k, { sub: 'gm' }), p1: await token(k, { sub: 'p1' }), p9: await token(k, { sub: 'p9' }), x: await token(k, { sub: 'estranho' }) };
  const pedir = (caminho, quem, op = {}) => worker.fetch(new Request('https://sala.x' + caminho, { ...op, headers: { Authorization: 'Bearer ' + tk[quem], ...(op.headers || {}) } }), env);
  const a = await arquivo(PEDACO * 9 + 77);
  const ini = (quem, sala = 's1') => pedir(`/arquivo/${a.id}/inicio${sala ? '?sala=' + sala + '&livro=red' : ''}`, quem, { method: 'POST', body: JSON.stringify({ hashes: a.hashes, tamanho: a.bytes.length, tipo: 'application/pdf' }) });
  assert.equal((await ini('p1')).status, 403, 'player não envia livro pra mesa');
  assert.equal((await ini('gm', null)).status, 403, 'livro sem sessão');
  const r = await ini('gm');
  assert.deepEqual(await r.json(), { falta: [...Array(10).keys()] });
  assert.equal((await pedir(`/arquivo/${a.id}/0`, 'p1', { method: 'POST', body: a.pedacos[0] })).status, 403, 'só quem começou manda pedaço');
  for (let i = 0; i < 10; i++) assert.equal((await pedir(`/arquivo/${a.id}/${i}`, 'gm', { method: 'POST', body: a.pedacos[i] })).status, 200);
  // ainda não está na lista da sessão: ninguém baixa
  assert.equal((await pedir(`/arquivo/${a.id}/bloco/0?sala=s1`, 'p1')).status, 403);
  // o mestre põe na lista (pelo servidor da sala, como o site faz)
  const sala = salas.s1;
  const gmWs = await conectar(sala, tk.gm);
  await sala.webSocketMessage(gmWs, JSON.stringify({ t: 'doc', op: 'set', c: 'livros', id: 'red', d: { nome: 'Livro Básico', arquivo: a.id, tamanho: a.bytes.length }, ref: 'x' }));
  const b0 = await pedir(`/arquivo/${a.id}/bloco/0?sala=s1`, 'p1');
  assert.equal(b0.status, 200);
  assert.equal(b0.headers.get('X-Blocos'), '2');
  const b1 = await pedir(`/arquivo/${a.id}/bloco/1?sala=s1`, 'p1');
  assert.deepEqual(Buffer.concat([Buffer.from(await b0.arrayBuffer()), Buffer.from(await b1.arrayBuffer())]), Buffer.from(a.bytes));
  assert.equal((await pedir(`/arquivo/${a.id}/bloco/0?sala=s1`, 'p9')).status, 403, 'removido não baixa');
  assert.equal((await pedir(`/arquivo/${a.id}/bloco/0?sala=s1`, 'x')).status, 403, 'quem não é da mesa não baixa');
  assert.equal((await pedir(`/arquivo/${a.id}/bloco/0`, 'p1')).status, 403, 'sem sessão não baixa');
  assert.equal((await pedir(`/img/${a.id}`, 'p1')).status, 404, 'PDF não sai como imagem');
  // o mestre tira da sessão: o arquivo sai (ninguém mais usa)
  assert.equal((await pedir(`/arquivo/${a.id}?sala=s1`, 'gm', { method: 'DELETE' })).status, 400, 'sem dizer qual livro');
  assert.deepEqual(await (await pedir(`/arquivo/${a.id}?sala=s1&livro=red`, 'gm', { method: 'DELETE' })).json(), { ok: true, apagado: true });
  assert.equal((await pedir(`/arquivo/${a.id}/bloco/0?sala=s1`, 'p1')).status, 404);
});

test('imagens: a foto do perfil (fora da mesa) envia e todos veem; a antiga do Firestore vem uma vez; excluir conta apaga', async () => {
  const { env } = ambiente();
  const tk = { p1: await token(k, { sub: 'p1' }), p2: await token(k, { sub: 'p2' }) };
  const pedir = (caminho, quem, op = {}) => worker.fetch(new Request('https://sala.x' + caminho, { ...op, headers: quem ? { Authorization: 'Bearer ' + tk[quem] } : {} }), env);
  const img = await arquivo(3000, 9, JPEG);
  const r = await pedir(`/arquivo/${img.id}/inicio`, 'p1', { method: 'POST', body: JSON.stringify({ hashes: img.hashes, tamanho: 3000, tipo: 'image/jpeg' }) });
  assert.deepEqual(await r.json(), { falta: [0] });
  await pedir(`/arquivo/${img.id}/0`, 'p1', { method: 'POST', body: img.pedacos[0] });
  const v = await pedir(`/img/${img.id}`, 'p2');
  assert.equal(v.status, 200); assert.equal(v.headers.get('Content-Type'), 'image/jpeg'); assert.equal(v.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.match(v.headers.get('Cache-Control'), /immutable/);
  assert.deepEqual(Buffer.from(await v.arrayBuffer()), Buffer.from(img.bytes));
  assert.equal((await pedir(`/img/${img.id}`, null)).status, 401, 'sem login não vê');
  // a antiga: na primeira vez lê do Firestore; na segunda, já está guardada
  const f = globalThis.fetch;
  const l1 = await pedir('/img/legado/AntigaFoto1', 'p2');
  assert.deepEqual([...new Uint8Array(await l1.arrayBuffer())], [1, 2, 3]);
  assert.equal(f.pedidos.filter((x) => x.url.includes('assets/AntigaFoto1')).length, 1);
  await pedir('/img/legado/AntigaFoto1', 'p1');
  assert.equal(f.pedidos.filter((x) => x.url.includes('assets/AntigaFoto1')).length, 1, 'a segunda não vai no Firestore');
  assert.equal((await pedir('/img/legado/NaoExiste', 'p1')).status, 404);
  // excluir conta: a imagem que o p1 enviou sai
  assert.deepEqual(await (await pedir('/apagar-arquivos', 'p1', { method: 'POST' })).json(), { ok: true, apagados: 1 });
  assert.equal((await pedir(`/img/${img.id}`, 'p2')).status, 404);
  // CORS do site
  const pre = await worker.fetch(new Request('https://sala.x/img/' + img.id, { method: 'OPTIONS', headers: { Origin: 'https://sketcher-rpg.github.io' } }), env);
  assert.equal(pre.status, 204); assert.match(pre.headers.get('Access-Control-Allow-Methods'), /DELETE/);
});

test('imagens na sala: só quem é da mesa envia; tipo conferido; cota do dia; fora da mesa só pequena e as últimas', async () => {
  const { env, arqs } = ambiente();
  const tk = { gm: await token(k, { sub: 'gm' }), p1: await token(k, { sub: 'p1' }), p9: await token(k, { sub: 'p9' }), x: await token(k, { sub: 'x' }) };
  const pedir = (caminho, quem, op = {}) => worker.fetch(new Request('https://sala.x' + caminho, { ...op, headers: { Authorization: 'Bearer ' + tk[quem] } }), env);
  const inicio = (img, quem, sala) => pedir(`/arquivo/${img.id}/inicio${sala ? '?sala=' + sala : ''}`, quem, { method: 'POST', body: JSON.stringify({ hashes: img.hashes, tamanho: img.bytes.length, tipo: 'image/jpeg' }) });
  const enviar = async (img, quem, sala) => { const r = await inicio(img, quem, sala); if (r.status !== 200) return r.status; return (await pedir(`/arquivo/${img.id}/0`, quem, { method: 'POST', body: img.pedacos[0] })).status; };
  const ver = async (img) => (await pedir(`/img/${img.id}`, 'gm')).status;
  // na sala: player aprovado e o mestre, sim; removido e quem não é da mesa, não
  assert.equal(await enviar(await arquivo(2000, 1, JPEG), 'p1', 's1'), 200);
  assert.equal(await enviar(await arquivo(2000, 2, JPEG), 'gm', 's1'), 200);
  assert.equal(await enviar(await arquivo(2000, 3, JPEG), 'p9', 's1'), 403, 'removido não envia');
  assert.equal(await enviar(await arquivo(2000, 4, JPEG), 'x', 's1'), 403, 'quem não é da mesa não envia');
  assert.equal(await enviar(await arquivo(2000, 5, JPEG), 'x', 's2'), 403, 'sessão que não existe');
  // na sala, até 4 MB; fora, só a foto pequena
  assert.equal(await enviar(await arquivo(PEDACO * 2, 6, JPEG), 'p1', 's1'), 200);
  assert.equal((await inicio(await arquivo(FORA_DA_MESA.max + 1, 7, JPEG), 'x')).status, 413, 'fora da mesa, imagem grande não');
  // não é imagem: recusado no primeiro pedaço
  const html = await arquivo(800, 8, [...Buffer.from('<html><script>alert(1)</script>')]);
  assert.equal(await enviar(html, 'p1', 's1'), 415);
  assert.equal(await ver(html), 404);
  // fora da mesa: ficam só as últimas fotos da conta
  const fotos = [];
  for (let i = 0; i <= FORA_DA_MESA.guarda; i++) { fotos.push(await arquivo(1500, 20 + i, JPEG)); assert.equal(await enviar(fotos[i], 'x'), 200); }
  assert.equal(await ver(fotos[0]), 404, 'a mais antiga saiu');
  for (const f of fotos.slice(1)) assert.equal(await ver(f), 200);
  // a mesma imagem que já está lá não gasta a cota; nova, com a cota do dia cheia, não entra
  const p1cota = arqs['contas-p'];
  assert.ok(await p1cota.gastar('p1', COTA_DIA.bytes - p1cota.logica.conta('p1').bytes - 10), 'enche a cota do p1 quase toda');
  assert.equal((await inicio(await arquivo(2000, 1, JPEG), 'p1', 's1')).status, 200, 'já existe: não conta');
  assert.equal((await inicio(await arquivo(2000, 40, JPEG), 'p1', 's1')).status, 429, 'cota do dia cheia');
  assert.equal(await enviar(await arquivo(2000, 40, JPEG), 'gm', 's1'), 200, 'a cota é de cada conta');
  // excluir conta: as fotos de fora da mesa saem e a linha da conta também
  await pedir('/apagar-arquivos', 'x', { method: 'POST' });
  for (const f of fotos) assert.equal(await ver(f), 404);
  assert.equal(arqs['contas-x'].logica.banco.contaPegar('x'), null);
});

test('limite de 1 GB de livros por mestre: 507 no que não cabe, e o /espaco-livros', async () => {
  const { env } = ambiente();
  const tk = { gm: await token(k, { sub: 'gm' }), p1: await token(k, { sub: 'p1' }) };
  const pedir = (caminho, quem, op = {}) => worker.fetch(new Request('https://sala.x' + caminho, { ...op, headers: quem ? { Authorization: 'Bearer ' + tk[quem] } : {} }), env);
  const espaco = async (quem) => (await pedir('/espaco-livros', quem)).json();
  const reservar = async (mb, nome) => { // só os hashes: o envio que começou já conta
    const hashes = await Promise.all(Array.from({ length: mb }, (_, i) => sha256(nome + i))), id = await idDeHashes(hashes);
    return { id, r: await pedir(`/arquivo/${id}/inicio?sala=s1&livro=${nome}`, 'gm', { method: 'POST', body: JSON.stringify({ hashes, tamanho: mb * PEDACO, tipo: 'application/pdf' }) }) };
  };
  const GB = 1024 * PEDACO;
  assert.deepEqual(await espaco('gm'), { usado: 0, limite: GB });
  const l = []; for (const n of ['a', 'b', 'c']) { l.push(await reservar(300, n)); assert.equal(l.at(-1).r.status, 200); }
  const nao = await reservar(125, 'd');
  assert.equal(nao.r.status, 507); assert.deepEqual(await nao.r.json(), { erro: 'espaco', usado: 900 * PEDACO, limite: GB });
  assert.deepEqual(await espaco('gm'), { usado: 900 * PEDACO, limite: GB });
  assert.deepEqual(await espaco('p1'), { usado: 0, limite: GB }, 'cada um vê o seu');
  assert.equal((await pedir('/espaco-livros', null)).status, 401);
  assert.equal((await pedir(`/arquivo/${l[0].id}?sala=s1&livro=a`, 'gm', { method: 'DELETE' })).status, 200);
  assert.equal((await reservar(125, 'd')).r.status, 200, 'tirou um, coube');
});

async function conectar(sala, tk) {
  await sala.fetch(new Request('https://x/sala/s1', { headers: { Upgrade: 'websocket' } }));
  const ws = [...sala.ctx.sockets].at(-1);
  await sala.webSocketMessage(ws, JSON.stringify({ t: 'oi', token: tk }));
  return ws;
}
