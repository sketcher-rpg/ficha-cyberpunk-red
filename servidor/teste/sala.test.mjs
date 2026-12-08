import test from 'node:test';
import assert from 'node:assert/strict';
import { SalaLogica, bancoNaMemoria, CHAT_MAX, CHAT_MOSTRA, CHAT_GUARDA } from '../src/sala.js';

const nova = () => { let t = 1000, n = 0; return new SalaLogica({ banco: bancoNaMemoria(), agora: () => t++, gerarId: () => 'm' + String(n++).padStart(5, '0') }); };
const gm = { uid: 'gm', mestre: true }, p1 = { uid: 'p1', mestre: false }, p2 = { uid: 'p2', mestre: false };

test('quem entra recebe o chat; mensagem vai pra todos e confirma pra quem mandou', () => {
  const s = nova();
  assert.deepEqual(s.entrar(p1), { t: 'ok', uid: 'p1', mestre: false, chat: [] });
  const r = s.mensagem(p1, { t: 'chat', texto: '  oi mesa  ', ref: 'a1' });
  assert.equal(r.todos.length, 1);
  assert.equal(r.todos[0].t, 'chat');
  assert.deepEqual({ ...r.todos[0].msg, id: undefined }, { id: undefined, autor: 'p1', texto: 'oi mesa', ts: 1000 });
  assert.deepEqual(r.este, [{ t: 'feito', ref: 'a1', id: r.todos[0].msg.id }]);
  assert.equal(s.entrar(gm).chat.length, 1);
});

test('texto vazio é recusado e texto grande é cortado', () => {
  const s = nova();
  assert.deepEqual(s.mensagem(p1, { t: 'chat', texto: '   ', ref: 'x' }).este, [{ t: 'erro', codigo: 'vazio', ref: 'x' }]);
  assert.deepEqual(s.mensagem(p1, { t: 'chat', texto: 42 }).este, [{ t: 'erro', codigo: 'vazio', ref: undefined }]);
  const r = s.mensagem(p1, { t: 'chat', texto: 'a'.repeat(CHAT_MAX + 50) });
  assert.equal(r.todos[0].msg.texto.length, CHAT_MAX);
});

test('cada um apaga a sua; o mestre apaga qualquer uma', () => {
  const s = nova();
  const id1 = s.mensagem(p1, { t: 'chat', texto: 'um' }).todos[0].msg.id;
  const id2 = s.mensagem(p2, { t: 'chat', texto: 'dois' }).todos[0].msg.id;
  assert.deepEqual(s.mensagem(p2, { t: 'chat-', id: id1, ref: 'r' }), { este: [{ t: 'erro', codigo: 'sem-permissao', ref: 'r' }], todos: [] });
  assert.deepEqual(s.mensagem(p1, { t: 'chat-', id: id1, ref: 'r' }), { este: [{ t: 'feito', ref: 'r' }], todos: [{ t: 'chat-', id: id1 }] });
  assert.deepEqual(s.mensagem(gm, { t: 'chat-', id: id2 }).todos, [{ t: 'chat-', id: id2 }]);
  assert.deepEqual(s.mensagem(gm, { t: 'chat-', id: 'nao-existe', ref: 'z' }), { este: [{ t: 'feito', ref: 'z' }], todos: [] });
  assert.equal(s.entrar(p1).chat.length, 0);
});

test('mensagens desconhecidas, sem formato e ping', () => {
  const s = nova();
  assert.deepEqual(s.mensagem(p1, null).este, [{ t: 'erro', codigo: 'formato', ref: undefined }]);
  assert.deepEqual(s.mensagem(p1, { t: 'quadro+', ref: 'q' }).este, [{ t: 'erro', codigo: 'desconhecido', ref: 'q' }]);
  assert.deepEqual(s.mensagem(p1, { t: 'ping' }).este, [{ t: 'pong' }]);
});

test('importa o chat antigo uma vez só e ignora o que não tem formato', () => {
  const s = nova();
  const n = s.importar([{ id: 'a', autor: 'gm', texto: 'antiga', ts: 5 }, { id: 'b', autor: 'p1', texto: '', ts: 6 }, { id: 'c', texto: 'sem autor', ts: 7 }, { id: 'd', autor: 'p1', texto: 'ok', ts: 8 }]);
  assert.equal(n, 2);
  assert.equal(s.importar([{ id: 'e', autor: 'p1', texto: 'de novo', ts: 9 }]), 0);
  assert.deepEqual(s.entrar(p1).chat.map((m) => m.id), ['a', 'd']);
});

test('quem entra recebe só as últimas; a sala guarda um máximo', () => {
  const s = nova();
  s.importar(Array.from({ length: CHAT_GUARDA }, (_, i) => ({ id: 'v' + String(i).padStart(5, '0'), autor: 'p1', texto: 't' + i, ts: i - 100000 })));
  const ch = s.entrar(p1).chat;
  assert.equal(ch.length, CHAT_MOSTRA);
  assert.equal(ch[ch.length - 1].texto, 't' + (CHAT_GUARDA - 1));
  for (let i = 0; i < 50; i++) s.mensagem(p1, { t: 'chat', texto: 'n' + i });
  assert.equal(s.banco.chatContar(), CHAT_GUARDA);
  assert.equal(s.entrar(p1).chat.at(-1).texto, 'n49');
});

test('excluir conta tira tudo o que a pessoa escreveu', () => {
  const s = nova();
  s.mensagem(p1, { t: 'chat', texto: 'a' }); s.mensagem(p2, { t: 'chat', texto: 'b' }); s.mensagem(p1, { t: 'chat', texto: 'c' });
  const saem = s.apagarDe('p1');
  assert.equal(saem.length, 2);
  assert.ok(saem.every((x) => x.t === 'chat-'));
  assert.deepEqual(s.entrar(p2).chat.map((m) => m.texto), ['b']);
});
