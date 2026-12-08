import test from 'node:test';
import assert from 'node:assert/strict';
import { conferirAcesso, lerChatAntigo } from '../src/firestore.js';
import { fetchFalso } from './apoio.mjs';

const base = (extra = {}, sess = {}) => ({
  'sessoes/s1': { gm: 'gm' },
  'mestres/gm/sessoes/s1': { gm: 'gm', nome: 'Mesa', aprovacao: 'manual', codigosAceitos: ['AAAA-1111'], ...sess },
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

test('entrada direta: pedido com código aceito', async () => {
  const auto = (pedido) => base({ 'mestres/gm/sessoes/s1/pedidos/p1': pedido }, { aprovacao: 'automatica' });
  assert.equal((await ac('p1', auto({ codigo: 'AAAA-1111' }))).ok, true);
  assert.equal((await ac('p1', auto({ codigo: 'BBBB-2222' }))).ok, false);
  assert.equal((await ac('p1', auto({ codigo: 'AAAA-1111', cancelado: true }))).ok, false);
  assert.equal((await ac('p1', base({ 'mestres/gm/sessoes/s1/pedidos/p1': { codigo: 'AAAA-1111' } }))).ok, false);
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
