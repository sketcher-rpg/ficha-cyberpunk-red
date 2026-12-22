import test from 'node:test';
import assert from 'node:assert/strict';
import { conferirAcesso, lerChatAntigo } from '../src/firestore.js';
import { fetchFalso } from './apoio.mjs';
import { donoDoToken } from '../src/token.js';

const base = (extra = {}, sess = {}) => ({
  'sessoes/s1': { gm: 'gm' },
  'mestres/gm/sessoes/s1': { gm: 'gm', nome: 'Mesa', aprovacao: 'manual', codigo: 'AAAA-1111', codigosAceitos: ['AAAA-1111'], ...sess },
  'chaves/gm': { ok: true },
  ...extra,
});
const ac = (uid, docs, sid = 's1') => conferirAcesso('ficha-cpr', 'tk', sid, uid, fetchFalso({ docs }));

test('mestre dono entra; com a chave de mestre ele é mestre', async () => {
  assert.deepEqual(await ac('gm', base()), { ok: true, mestre: true, gm: 'gm' });
  const sem = base(); delete sem['chaves/gm'];
  assert.deepEqual(await ac('gm', sem), { ok: true, mestre: false, gm: 'gm' });
});

test('player aprovado entra; removido, recusado e quem não pediu não', async () => {
  assert.deepEqual(await ac('p1', base({ 'mestres/gm/sessoes/s1/membros/p1': { estado: 'aprovado' } })), { ok: true, mestre: false, gm: 'gm' });
  assert.equal((await ac('p1', base({ 'mestres/gm/sessoes/s1/membros/p1': { estado: 'removido' } }))).ok, false);
  assert.equal((await ac('p1', base({ 'mestres/gm/sessoes/s1/membros/p1': { estado: 'recusado' } }))).ok, false);
  assert.equal((await ac('p1', base())).ok, false);
});

test('entrada direta: pedido com o código de agora', async () => {
  const auto = (pedido) => base({ 'mestres/gm/sessoes/s1/pedidos/p1': pedido }, { aprovacao: 'automatica' });
  assert.equal((await ac('p1', auto({ codigo: 'AAAA-1111' }))).ok, true);
  assert.equal((await ac('p1', auto({ codigo: 'BBBB-2222' }))).ok, false);
  assert.equal((await ac('p1', auto({ codigo: 'AAAA-1111', cancelado: true }))).ok, false);
  assert.equal((await ac('p1', base({ 'mestres/gm/sessoes/s1/pedidos/p1': { codigo: 'AAAA-1111' } }))).ok, false);
});

test('entrada direta: código trocado ou vencido não abre a mesa; quem entrou antes continua', async () => {
  const ped = 'mestres/gm/sessoes/s1/pedidos/p1', velho = { codigo: 'AAAA-1111', ts: 1 };
  const entra = (sess, pedido, hora) => conferirAcesso('ficha-cpr', 'tk', 's1', 'p1', fetchFalso({ docs: base({ [ped]: pedido }, { aprovacao: 'automatica', ...sess }), horas: { [ped]: hora } }));
  // o mestre renovou: o código velho não vale, mesmo na lista antiga de aceitos
  const trocado = { codigo: 'BBBB-2222', codigosAceitos: ['AAAA-1111', 'BBBB-2222'] };
  assert.equal((await entra(trocado, velho)).ok, false);
  assert.equal((await entra(trocado, { codigo: 'BBBB-2222' })).ok, true);
  // registrado como membro antes da troca: continua dentro
  assert.equal((await ac('p1', base({ [ped]: velho, 'mestres/gm/sessoes/s1/membros/p1': { estado: 'aprovado' } }, { aprovacao: 'automatica', ...trocado }))).ok, true);
  // vencido: vale a hora em que o Google gravou o pedido, não a que o navegador diz (ts)
  const expira = { codigoExpira: 1000000 };
  assert.equal((await entra(expira, velho, 999999)).ok, true);
  assert.equal((await entra(expira, velho, 1000001)).ok, false);
  assert.equal((await entra({ codigoExpira: null }, velho, 1000001)).ok, true);
  // formato novo: a sessão e o pedido levam o número do convite, sem o código
  const semCodigo = { codigo: null, codigosAceitos: null, codigoId: 'n2' };
  assert.equal((await entra(semCodigo, { codigoId: 'n2' })).ok, true);
  assert.equal((await entra(semCodigo, { codigoId: 'n1' })).ok, false);
  assert.equal((await entra(semCodigo, velho)).ok, false);
  assert.equal((await entra({ ...semCodigo, codigoExpira: 1000000 }, { codigoId: 'n2' }, 1000001)).ok, false);
  assert.equal((await entra({ codigo: null }, { codigo: null })).ok, false);
  assert.equal((await entra({ codigo: null, codigoId: '' }, { codigoId: '' })).ok, false);
  // sessão sem código e pedido sem código não combinam
  assert.equal((await entra({ codigo: '' }, { codigo: '' })).ok, false);
});

test('sessão encerrada só pro mestre; sessão que não existe pra ninguém', async () => {
  const enc = base({ 'mestres/gm/sessoes/s1/membros/p1': { estado: 'aprovado' } }, { encerrada: true });
  assert.equal((await ac('p1', enc)).ok, false);
  assert.equal((await ac('gm', enc)).ok, true);
  assert.equal((await ac('gm', base(), 'nao-existe')).ok, false);
  assert.equal((await ac('gm', base(), '../x')).ok, false);
});

test('Firestore fora do ar: o erro sobe (a sala decide o que fazer)', async () => {
  await assert.rejects(conferirAcesso('ficha-cpr', 'tk', 's1', 'p1', fetchFalso({ falhar: true })), /firestore 500/);
});

test('chat antigo vem em ordem, do mais velho pro mais novo', async () => {
  const f = fetchFalso({ chat: { s1: [{ id: 'b', autor: 'p1', texto: 'dois', ts: 20 }, { id: 'a', autor: 'gm', texto: 'um', ts: 10 }] } });
  assert.deepEqual(await lerChatAntigo('ficha-cpr', 'tk', 's1', f), [{ id: 'a', autor: 'gm', texto: 'um', ts: 10 }, { id: 'b', autor: 'p1', texto: 'dois', ts: 20 }]);
  assert.equal(f.pedidos[0].op.method, 'POST');
  assert.equal(f.pedidos[0].op.headers.Authorization, 'Bearer tk');
});

// token só com o corpo (a assinatura já foi conferida antes em verificarToken)
const tk = (dados) => 'x.' + Buffer.from(JSON.stringify(dados)).toString('base64url') + '.y';
test('a conta do responsável é mestre mesmo sem chaves/{uid}', async () => {
  const docs = base({}, {}); delete docs['chaves/gm'];
  assert.deepEqual(await ac('gm', docs), { ok: true, mestre: false, gm: 'gm' });
  const dono = tk({ sub: 'gm', email: 'Matheus95533@gmail.com', email_verified: true });
  assert.deepEqual(await conferirAcesso('ficha-cpr', dono, 's1', 'gm', fetchFalso({ docs })), { ok: true, mestre: true, gm: 'gm' });
  assert.equal(donoDoToken(tk({ email: 'matheus95533@gmail.com', email_verified: false })), false);
  assert.equal(donoDoToken(tk({ email: 'outro@gmail.com', email_verified: true })), false);
  assert.equal(donoDoToken('lixo'), false);
});

test('App Check: o sinal do site vai junto pro Firestore; sem ele, só o token', async () => {
  const { credencial } = await import('../src/firestore.js');
  const vistos = [];
  const espia = (buscar) => (url, op) => { vistos.push(op.headers); return buscar(url, op); };
  const docs = base({ 'mestres/gm/sessoes/s1/membros/p1': { estado: 'aprovado' } });
  assert.equal((await conferirAcesso('ficha-cpr', credencial('tk', 'sinal.ac-1'), 's1', 'p1', espia(fetchFalso({ docs })))).ok, true);
  assert.ok(vistos.length && vistos.every((h) => h.Authorization === 'Bearer tk' && h['X-Firebase-AppCheck'] === 'sinal.ac-1'));
  vistos.length = 0;
  assert.equal((await conferirAcesso('ficha-cpr', credencial('tk', null), 's1', 'p1', espia(fetchFalso({ docs })))).ok, true);
  assert.ok(vistos.length && vistos.every((h) => h.Authorization === 'Bearer tk' && !('X-Firebase-AppCheck' in h)));
  // sinal com caractere estranho (cabeçalho quebrado) é ignorado
  assert.equal(credencial('tk', 'a\r\nb'), 'tk');
});
