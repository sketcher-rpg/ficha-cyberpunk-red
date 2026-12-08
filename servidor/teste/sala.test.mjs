import test from 'node:test';
import assert from 'node:assert/strict';
import { SalaLogica, bancoNaMemoria, CHAT_MAX, CHAT_MOSTRA, CHAT_GUARDA, QUADRO_MAX } from '../src/sala.js';

const ok = (s, q) => s.entrar(q)[0];
const nova = () => { let t = 1000, n = 0; return new SalaLogica({ banco: bancoNaMemoria(), agora: () => t++, gerarId: () => 'm' + String(n++).padStart(5, '0') }); };
const gm = { uid: 'gm', mestre: true }, p1 = { uid: 'p1', mestre: false }, p2 = { uid: 'p2', mestre: false };

test('quem entra recebe o chat; mensagem vai pra todos e confirma pra quem mandou', () => {
  const s = nova();
  assert.deepEqual(s.entrar(p1), [{ t: 'ok', uid: 'p1', mestre: false, chat: [], quadroConf: null }, { t: 'quadro', itens: [], fim: true }]);
  const r = s.mensagem(p1, { t: 'chat', texto: '  oi mesa  ', ref: 'a1' });
  assert.equal(r.todos.length, 1);
  assert.equal(r.todos[0].t, 'chat');
  assert.deepEqual({ ...r.todos[0].msg, id: undefined }, { id: undefined, autor: 'p1', texto: 'oi mesa', ts: 1000 });
  assert.deepEqual(r.este, [{ t: 'feito', ref: 'a1', id: r.todos[0].msg.id }]);
  assert.equal(ok(s, gm).chat.length, 1);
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
  assert.equal(ok(s, p1).chat.length, 0);
});

test('mensagens desconhecidas, sem formato e ping', () => {
  const s = nova();
  assert.deepEqual(s.mensagem(p1, null).este, [{ t: 'erro', codigo: 'formato', ref: undefined }]);
  assert.deepEqual(s.mensagem(p1, { t: 'xyz', ref: 'q' }).este, [{ t: 'erro', codigo: 'desconhecido', ref: 'q' }]);
  assert.deepEqual(s.mensagem(p1, { t: 'ping' }).este, [{ t: 'pong' }]);
});

test('importa o chat antigo uma vez só e ignora o que não tem formato', () => {
  const s = nova();
  const n = s.importar([{ id: 'a', autor: 'gm', texto: 'antiga', ts: 5 }, { id: 'b', autor: 'p1', texto: '', ts: 6 }, { id: 'c', texto: 'sem autor', ts: 7 }, { id: 'd', autor: 'p1', texto: 'ok', ts: 8 }]);
  assert.equal(n, 2);
  assert.equal(s.importar([{ id: 'e', autor: 'p1', texto: 'de novo', ts: 9 }]), 0);
  assert.deepEqual(ok(s, p1).chat.map((m) => m.id), ['a', 'd']);
});

test('quem entra recebe só as últimas; a sala guarda um máximo', () => {
  const s = nova();
  s.importar(Array.from({ length: CHAT_GUARDA }, (_, i) => ({ id: 'v' + String(i).padStart(5, '0'), autor: 'p1', texto: 't' + i, ts: i - 100000 })));
  const ch = ok(s, p1).chat;
  assert.equal(ch.length, CHAT_MOSTRA);
  assert.equal(ch[ch.length - 1].texto, 't' + (CHAT_GUARDA - 1));
  for (let i = 0; i < 50; i++) s.mensagem(p1, { t: 'chat', texto: 'n' + i });
  assert.equal(s.banco.chatContar(), CHAT_GUARDA);
  assert.equal(ok(s, p1).chat.at(-1).texto, 'n49');
});

test('excluir conta tira tudo o que a pessoa escreveu', () => {
  const s = nova();
  s.mensagem(p1, { t: 'chat', texto: 'a' }); s.mensagem(p2, { t: 'chat', texto: 'b' }); s.mensagem(p1, { t: 'chat', texto: 'c' });
  const saem = s.apagarDe('p1');
  assert.equal(saem.length, 2);
  assert.ok(saem.every((x) => x.t === 'chat-'));
  assert.deepEqual(ok(s, p2).chat.map((m) => m.texto), ['b']);
});

// ---------- quadro da História ----------
const quadro = (s, q = p1) => s.entrar(q).filter((x) => x.t === 'quadro').flatMap((x) => x.itens);
const traco = (n = 6) => Array.from({ length: n }, (_, i) => i * 10);

test('quadro: cada tipo entra limpo, com o autor e o ts do servidor', () => {
  const s = nova();
  const r = s.mensagem(p1, { t: 'quadro+', item: { id: 'cliente01', tipo: 'texto', texto: ' oi ', x: 10.4, y: 20, w: 300, cor: 'auto', tam: 42, autor: 'gm', lixo: 1 }, ref: 'a' });
  assert.deepEqual(r.este, [{ t: 'feito', ref: 'a', ids: ['cliente01'] }]);
  assert.deepEqual(r.todos, [{ t: 'quadro+', item: { id: 'cliente01', tipo: 'texto', autor: 'p1', ts: 1000, texto: 'oi', x: 10, y: 20, w: 300, cor: 'auto', tam: 42 } }]);
  s.mensagem(p2, { t: 'quadro+', item: { tipo: 'imagem', img: 'd047cb35c00e6aebc7ce5a6dd96966ae', x: 0, y: 0, w: 3200, h: 2000 } });
  s.mensagem(p2, { t: 'quadro+', item: { tipo: 'traco', pts: traco(7), cor: '#cf2b21', esp: 9 } });
  const q = quadro(s);
  assert.deepEqual(q.map((x) => x.tipo), ['texto', 'imagem', 'traco']);
  assert.equal(q[2].pts.length, 6); // número ímpar de pontos: o último sai
  assert.equal(q[1].autor, 'p2');
});

test('quadro: formato errado, id repetido e imagem perigosa são recusados', () => {
  const s = nova();
  const er = (d) => s.mensagem(p1, { t: 'quadro+', item: d, ref: 'r' }).este[0].codigo;
  assert.equal(er({ tipo: 'video', x: 1, y: 1 }), 'formato');
  assert.equal(er({ tipo: 'texto', x: 1, y: 1 }), 'formato'); // sem texto
  assert.equal(er({ tipo: 'traco', pts: [1, 2] }), 'formato');
  assert.equal(er({ tipo: 'traco', pts: traco(4002) }), 'formato');
  assert.equal(er({ tipo: 'imagem', img: 'data:image/png;base64,AAAA', x: 0, y: 0 }), 'formato');
  assert.equal(er({ tipo: 'imagem', img: 'javascript:alert(1)', x: 0, y: 0 }), 'formato');
  assert.equal(er({ tipo: 'texto', texto: 'a', x: 0, y: 0, cor: 'red;background:url(x)' }), undefined); // cor ruim só some
  assert.equal(quadro(s).at(-1).cor, undefined);
  s.mensagem(p1, { t: 'quadro+', item: { id: 'repetido1', tipo: 'texto', texto: 'a', x: 0, y: 0 } });
  assert.equal(er({ id: 'repetido1', tipo: 'texto', texto: 'b', x: 0, y: 0 }), 'existe');
});

test('quadro: cada um mexe no que é seu; o mestre mexe em tudo', () => {
  const s = nova();
  s.mensagem(p1, { t: 'quadro+', item: { id: 'dop1aaaa', tipo: 'texto', texto: 'do p1', x: 0, y: 0 } });
  s.mensagem(gm, { t: 'quadro+', item: { id: 'dogmaaaa', tipo: 'imagem', img: 'abc', x: 0, y: 0, w: 100, h: 50 } });
  assert.equal(s.mensagem(p2, { t: 'quadro~', id: 'dop1aaaa', campos: { x: 5 }, ref: 'r' }).este[0].codigo, 'sem-permissao');
  assert.equal(s.mensagem(p1, { t: 'quadro-', id: 'dogmaaaa', ref: 'r' }).este[0].codigo, 'sem-permissao');
  assert.deepEqual(s.mensagem(p1, { t: 'quadro~', id: 'dop1aaaa', campos: { x: 50, y: 60, autor: 'gm', tipo: 'imagem' } }).todos, [{ t: 'quadro~', id: 'dop1aaaa', campos: { x: 50, y: 60 } }]);
  assert.deepEqual(s.mensagem(gm, { t: 'quadro~', id: 'dop1aaaa', campos: { texto: 'editado pelo mestre' } }).todos[0].campos, { texto: 'editado pelo mestre' });
  assert.equal(s.mensagem(gm, { t: 'quadro~', id: 'dogmaaaa', campos: { texto: 'imagem não tem texto' }, ref: 'r' }).este[0].codigo, 'formato');
  const it = quadro(s).find((x) => x.id === 'dop1aaaa');
  assert.deepEqual([it.x, it.y, it.texto, it.autor, it.tipo], [50, 60, 'editado pelo mestre', 'p1', 'texto']);
  assert.deepEqual(s.mensagem(gm, { t: 'quadro-', ids: ['dop1aaaa', 'dogmaaaa', 'naoexiste'], ref: 'r' }).todos, [{ t: 'quadro-', id: 'dop1aaaa' }, { t: 'quadro-', id: 'dogmaaaa' }]);
  assert.equal(quadro(s).length, 0);
});

test('quadro: vários de uma vez, com o ts antigo (recados do mural), e o limite', () => {
  const s = nova();
  const r = s.mensagem(gm, { t: 'quadro+', itens: [{ tipo: 'texto', texto: 'velho', x: 0, y: 0, ts: 500 }, { tipo: 'texto', texto: 'futuro', x: 0, y: 0, ts: 9e15 }], ref: 'l' });
  assert.equal(r.este[0].ids.length, 2);
  assert.deepEqual(r.todos.map((x) => x.item.ts), [500, 1000]);
  const muitos = Array.from({ length: 100 }, (_, i) => ({ tipo: 'texto', texto: 't' + i, x: 0, y: 0 }));
  for (let i = 0; i < 9; i++) s.mensagem(p1, { t: 'quadro+', itens: muitos });
  assert.equal(s.banco.quadroContar(), 902);
  assert.equal(s.mensagem(p1, { t: 'quadro+', itens: muitos, ref: 'c' }).este[0].codigo, 'cheio');
  assert.equal(s.banco.quadroContar(), 902);
  assert.ok(s.banco.quadroContar() <= QUADRO_MAX);
});

test('quadro: o fundo só o mestre muda', () => {
  const s = nova();
  assert.equal(s.mensagem(p1, { t: 'quadro-conf', conf: { fundo: '#000000' }, ref: 'r' }).este[0].codigo, 'sem-permissao');
  assert.deepEqual(s.mensagem(gm, { t: 'quadro-conf', conf: { fundo: '#0f2238', grade: '#2d5a86', x: 1 } }).todos, [{ t: 'quadro-conf', conf: { fundo: '#0f2238', grade: '#2d5a86' } }]);
  assert.deepEqual(ok(s, p1).quadroConf, { fundo: '#0f2238', grade: '#2d5a86' });
  assert.equal(s.mensagem(gm, { t: 'quadro-conf', conf: { fundo: 'url(x)' }, ref: 'r' }).este[0].codigo, 'formato');
});

test('quadro: quem entra recebe em pedaços, o último marcado', () => {
  const s = nova();
  const grande = Array.from({ length: 100 }, () => ({ tipo: 'traco', pts: traco(3000), cor: 'auto', esp: 4 }));
  s.mensagem(p1, { t: 'quadro+', itens: grande });
  const msgs = s.entrar(p1);
  const pedacos = msgs.filter((x) => x.t === 'quadro');
  assert.ok(pedacos.length > 1, 'mais de um pedaço');
  assert.ok(pedacos.every((x) => JSON.stringify(x).length < 500000));
  assert.deepEqual(pedacos.map((x) => !!x.fim), [...Array(pedacos.length - 1).fill(false), true]);
  assert.equal(pedacos.flatMap((x) => x.itens).length, 100);
});

test('quadro: importa do Firestore uma vez (coisas e fundo) e excluir conta tira o que é da pessoa', () => {
  const s = nova();
  const n = s.importarQuadro({ itens: [{ id: 'ex-mapa', tipo: 'imagem', img: 'd047cb35c00e6aebc7ce5a6dd96966ae', x: 0, y: 0, w: 3200, h: 2000, autor: 'gm', ts: 5 }, { id: 'AbC123xyz', tipo: 'traco', pts: [1, 2, 3, 4], autor: 'p1', ts: 7 }, { id: 'ruim', tipo: 'texto', autor: 'p1', ts: 8 }], conf: { fundo: '#15161a', grade: 'tema', autor: 'gm', ts: 1 } });
  assert.equal(n, 2);
  assert.equal(s.importarQuadro({ itens: [{ id: 'outro123', tipo: 'texto', texto: 'x', x: 0, y: 0, autor: 'p1', ts: 1 }] }), 0);
  assert.deepEqual(quadro(s).map((x) => x.id), ['ex-mapa', 'AbC123xyz']);
  assert.deepEqual(ok(s, p1).quadroConf, { fundo: '#15161a', grade: 'tema' });
  s.mensagem(p1, { t: 'chat', texto: 'oi' });
  const saem = s.apagarDe('p1');
  assert.deepEqual(saem.map((x) => x.t).sort(), ['chat-', 'quadro-']);
  assert.deepEqual(quadro(s).map((x) => x.id), ['ex-mapa']);
});
