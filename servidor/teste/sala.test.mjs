import test from 'node:test';
import assert from 'node:assert/strict';
import { SalaLogica, bancoNaMemoria, CHAT_MAX, CHAT_MOSTRA, CHAT_GUARDA, QUADRO_MAX } from '../src/sala.js';

const ok = (s, q) => s.entrar(q)[0];
const nova = () => { let t = 1000, n = 0; return new SalaLogica({ banco: bancoNaMemoria(), agora: () => t++, gerarId: () => 'm' + String(n++).padStart(5, '0') }); };
const gm = { uid: 'gm', mestre: true }, p1 = { uid: 'p1', mestre: false }, p2 = { uid: 'p2', mestre: false };

test('quem entra recebe o chat; mensagem vai pra todos e confirma pra quem mandou', () => {
  const s = nova();
  assert.deepEqual(s.entrar(p1), [{ t: 'ok', uid: 'p1', mestre: false, chat: [], quadroConf: null, importados: { chat: false, quadro: false, docs: false, conteudo: false } }, { t: 'quadro', itens: [], fim: true }, { t: 'docs', itens: [], fim: true }]);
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
  assert.deepEqual(s.mensagem(p2, { t: 'chat-', id: id1, ref: 'r' }), { este: [{ t: 'erro', codigo: 'sem-permissao', ref: 'r' }], todos: [], alguns: [] });
  assert.deepEqual(s.mensagem(p1, { t: 'chat-', id: id1, ref: 'r' }), { este: [{ t: 'feito', ref: 'r' }], todos: [{ t: 'chat-', id: id1 }], alguns: [] });
  assert.deepEqual(s.mensagem(gm, { t: 'chat-', id: id2 }).todos, [{ t: 'chat-', id: id2 }]);
  assert.deepEqual(s.mensagem(gm, { t: 'chat-', id: 'nao-existe', ref: 'z' }), { este: [{ t: 'feito', ref: 'z' }], todos: [], alguns: [] });
  assert.equal(ok(s, p1).chat.length, 0);
});

test('reações: uma por pessoa; a mesma de novo tira, outra troca; vai pra todos e fica na mensagem', () => {
  const s = nova();
  const id = s.mensagem(p1, { t: 'chat', texto: 'oi' }).todos[0].msg.id;
  assert.deepEqual(s.mensagem(p2, { t: 'reagir', id, r: 'fogo', ref: 'a' }), { este: [{ t: 'feito', ref: 'a' }], todos: [{ t: 'chat~', id, reac: { p2: 'fogo' } }], alguns: [] });
  assert.deepEqual(s.mensagem(gm, { t: 'reagir', id, r: 'risada' }).todos, [{ t: 'chat~', id, reac: { p2: 'fogo', gm: 'risada' } }]);
  assert.deepEqual(s.mensagem(p2, { t: 'reagir', id, r: 'caveira' }).todos[0].reac, { p2: 'caveira', gm: 'risada' });
  assert.deepEqual(s.mensagem(p2, { t: 'reagir', id, r: 'caveira' }).todos[0].reac, { gm: 'risada' });
  assert.deepEqual(ok(s, p1).chat[0].reac, { gm: 'risada' });
  assert.deepEqual(s.mensagem(gm, { t: 'reagir', id, r: null }).todos[0].reac, {});
  assert.equal(ok(s, p1).chat[0].reac, undefined);
  assert.deepEqual(s.mensagem(p1, { t: 'reagir', id, r: 'beijo', ref: 'b' }).este, [{ t: 'erro', codigo: 'formato', ref: 'b' }]);
  assert.deepEqual(s.mensagem(p1, { t: 'reagir', id: 'nada', r: 'fogo', ref: 'c' }), { este: [{ t: 'erro', codigo: 'nao-existe', ref: 'c' }], todos: [], alguns: [] });
  // a cópia que sai não mexe no que está guardado
  s.mensagem(p1, { t: 'reagir', id, r: 'curtir' });
  ok(s, p2).chat[0].reac.p1 = 'fogo';
  assert.deepEqual(ok(s, p2).chat[0].reac, { p1: 'curtir' });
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
  const idB = ok(s, p2).chat[1].id;
  s.mensagem(p1, { t: 'reagir', id: idB, r: 'fogo' }); s.mensagem(gm, { t: 'reagir', id: idB, r: 'curtir' });
  const saem = s.apagarDe('p1').todos;
  assert.equal(saem.length, 3);
  assert.deepEqual(saem.map((x) => x.t), ['chat-', 'chat-', 'chat~']);
  assert.deepEqual(saem[2], { t: 'chat~', id: idB, reac: { gm: 'curtir' } });
  assert.deepEqual(ok(s, p2).chat.map((m) => [m.texto, m.reac]), [['b', { gm: 'curtir' }]]);
});

// ---------- quadro da História ----------
const quadro = (s, q = p1) => s.entrar(q).filter((x) => x.t === 'quadro').flatMap((x) => x.itens);
const traco = (n = 6) => Array.from({ length: n }, (_, i) => i * 10);

test('quadro: cada tipo entra limpo, com o autor e o ts do servidor', () => {
  const s = nova();
  const r = s.mensagem(gm, { t: 'quadro+', item: { id: 'cliente01', tipo: 'texto', texto: ' oi ', x: 10.4, y: 20, w: 300, cor: 'auto', tam: 42, autor: 'p1', lixo: 1 }, ref: 'a' });
  assert.deepEqual(r.este, [{ t: 'feito', ref: 'a', ids: ['cliente01'] }]);
  assert.deepEqual(r.todos, [{ t: 'quadro+', item: { id: 'cliente01', tipo: 'texto', autor: 'gm', ts: 1000, texto: 'oi', x: 10, y: 20, w: 300, cor: 'auto', tam: 42 } }]);
  s.mensagem(gm, { t: 'quadro+', item: { tipo: 'imagem', img: 'd047cb35c00e6aebc7ce5a6dd96966ae', x: 0, y: 0, w: 3200, h: 2000 } });
  s.mensagem(gm, { t: 'quadro+', item: { tipo: 'traco', pts: traco(7), cor: '#cf2b21', esp: 9 } });
  s.mensagem(p2, { t: 'quadro+', item: { tipo: 'marca', x: 40.6, y: 50, cor: '#05d9e8', w: 9 } });
  const q = quadro(s);
  assert.deepEqual(q.map((x) => x.tipo), ['texto', 'imagem', 'traco', 'marca']);
  assert.equal(q[2].pts.length, 6); // número ímpar de pontos: o último sai
  assert.deepEqual([q[3].autor, q[3].x, q[3].cor, q[3].w], ['p2', 41, '#05d9e8', undefined]);
});

test('quadro: o player só marca (texto, imagem e desenho são do mestre)', () => {
  const s = nova();
  const er = (d) => s.mensagem(p1, { t: 'quadro+', item: d, ref: 'r' }).este[0].codigo;
  assert.equal(er({ tipo: 'texto', texto: 'oi', x: 0, y: 0 }), 'sem-permissao');
  assert.equal(er({ tipo: 'imagem', img: 'abc', x: 0, y: 0 }), 'sem-permissao');
  assert.equal(er({ tipo: 'traco', pts: traco(6) }), 'sem-permissao');
  assert.equal(s.mensagem(p1, { t: 'quadro+', itens: [{ tipo: 'marca', x: 1, y: 1 }, { tipo: 'texto', texto: 'x', x: 0, y: 0 }], ref: 'r' }).este[0].codigo, 'sem-permissao');
  assert.equal(s.banco.quadroContar(), 0, 'o lote inteiro é recusado');
  assert.equal(er({ tipo: 'marca', x: 5, y: 6 }), undefined);
  assert.equal(er({ tipo: 'marca', x: 5 }), 'formato');
});

test('laser: passa pra mesa na hora e não fica guardado', () => {
  const s = nova();
  const r = s.mensagem(p1, { t: 'laser', k: 'l1', pts: [1.4, 2, 30, 40], fim: false });
  assert.deepEqual(r.todos, [{ t: 'laser', uid: 'p1', k: 'l1', pts: [1, 2, 30, 40], fim: false }]);
  assert.deepEqual(r.este, []);
  assert.equal(s.banco.quadroContar(), 0);
  assert.deepEqual(s.mensagem(gm, { t: 'laser', k: 'l2', pts: [], fim: true }).todos, [{ t: 'laser', uid: 'gm', k: 'l2', pts: [], fim: true }]);
  assert.equal(s.mensagem(p1, { t: 'laser', k: 'l1', pts: [1, 2, 3], ref: 'r' }).este[0].codigo, 'formato');
  assert.equal(s.mensagem(p1, { t: 'laser', k: 'a b', pts: [1, 2], ref: 'r' }).este[0].codigo, 'formato');
  assert.equal(s.mensagem(p1, { t: 'laser', k: 'l3', pts: [1, 'x'], ref: 'r' }).este[0].codigo, 'formato');
});

test('quadro: formato errado, id repetido e imagem perigosa são recusados', () => {
  const s = nova();
  const er = (d) => s.mensagem(gm, { t: 'quadro+', item: d, ref: 'r' }).este[0].codigo;
  assert.equal(er({ tipo: 'video', x: 1, y: 1 }), 'formato');
  assert.equal(er({ tipo: 'texto', x: 1, y: 1 }), 'formato'); // sem texto
  assert.equal(er({ tipo: 'traco', pts: [1, 2] }), 'formato');
  assert.equal(er({ tipo: 'traco', pts: traco(4002) }), 'formato');
  assert.equal(er({ tipo: 'imagem', img: 'data:image/png;base64,AAAA', x: 0, y: 0 }), 'formato');
  assert.equal(er({ tipo: 'imagem', img: 'javascript:alert(1)', x: 0, y: 0 }), 'formato');
  assert.equal(er({ tipo: 'texto', texto: 'a', x: 0, y: 0, cor: 'red;background:url(x)' }), undefined); // cor ruim só some
  assert.equal(quadro(s).at(-1).cor, undefined);
  s.mensagem(gm, { t: 'quadro+', item: { id: 'repetido1', tipo: 'texto', texto: 'a', x: 0, y: 0 } });
  assert.equal(er({ id: 'repetido1', tipo: 'texto', texto: 'b', x: 0, y: 0 }), 'existe');
});

test('quadro: cada um mexe no que é seu; o mestre mexe em tudo', () => {
  const s = nova();
  s.mensagem(p1, { t: 'quadro+', item: { id: 'dop1aaaa', tipo: 'marca', x: 0, y: 0 } });
  s.mensagem(gm, { t: 'quadro+', item: { id: 'dogmaaaa', tipo: 'imagem', img: 'abc', x: 0, y: 0, w: 100, h: 50 } });
  assert.equal(s.mensagem(p2, { t: 'quadro~', id: 'dop1aaaa', campos: { x: 5 }, ref: 'r' }).este[0].codigo, 'sem-permissao');
  assert.equal(s.mensagem(p1, { t: 'quadro-', id: 'dogmaaaa', ref: 'r' }).este[0].codigo, 'sem-permissao');
  assert.deepEqual(s.mensagem(p1, { t: 'quadro~', id: 'dop1aaaa', campos: { x: 50, y: 60, autor: 'gm', tipo: 'imagem' } }).todos, [{ t: 'quadro~', id: 'dop1aaaa', campos: { x: 50, y: 60 } }]);
  assert.deepEqual(s.mensagem(gm, { t: 'quadro~', id: 'dop1aaaa', campos: { cor: '#ffffff' } }).todos[0].campos, { cor: '#ffffff' });
  assert.equal(s.mensagem(gm, { t: 'quadro~', id: 'dogmaaaa', campos: { texto: 'imagem não tem texto' }, ref: 'r' }).este[0].codigo, 'formato');
  const it = quadro(s).find((x) => x.id === 'dop1aaaa');
  assert.deepEqual([it.x, it.y, it.cor, it.autor, it.tipo], [50, 60, '#ffffff', 'p1', 'marca']);
  assert.deepEqual(s.mensagem(gm, { t: 'quadro-', ids: ['dop1aaaa', 'dogmaaaa', 'naoexiste'], ref: 'r' }).todos, [{ t: 'quadro-', id: 'dop1aaaa' }, { t: 'quadro-', id: 'dogmaaaa' }]);
  assert.equal(quadro(s).length, 0);
});

test('quadro: vários de uma vez, com o ts antigo (recados do mural), e o limite', () => {
  const s = nova();
  const r = s.mensagem(gm, { t: 'quadro+', itens: [{ tipo: 'texto', texto: 'velho', x: 0, y: 0, ts: 500 }, { tipo: 'texto', texto: 'futuro', x: 0, y: 0, ts: 9e15 }], ref: 'l' });
  assert.equal(r.este[0].ids.length, 2);
  assert.deepEqual(r.todos.map((x) => x.item.ts), [500, 1000]);
  const muitos = Array.from({ length: 100 }, (_, i) => ({ tipo: 'marca', x: i, y: 0 }));
  for (let i = 0; i < 9; i++) s.mensagem(p1, { t: 'quadro+', itens: muitos });
  assert.equal(s.banco.quadroContar(), 902);
  assert.equal(s.mensagem(p1, { t: 'quadro+', itens: muitos, ref: 'c' }).este[0].codigo, 'cheio');
  assert.equal(s.banco.quadroContar(), 902);
  assert.ok(s.banco.quadroContar() <= QUADRO_MAX);
});

test('quadro: nota, número da marca, ligação e traço com cortes (as ferramentas do Quadro da ficha)', () => {
  const s = nova();
  s.mensagem(gm, { t: 'quadro+', itens: [
    { id: 'nota0001', tipo: 'texto', texto: 'segredo', x: 0, y: 0, nota: true, liga: ['marca001', 'marca001'] },
    { id: 'traco001', tipo: 'traco', pts: traco(12), cortes: [4, 8], esp: 32 }] });
  s.mensagem(p1, { t: 'quadro+', item: { id: 'marca001', tipo: 'marca', x: 1, y: 2, n: 3, liga: ['nota0001'] } });
  const de = (id) => quadro(s).find((x) => x.id === id);
  assert.deepEqual([de('nota0001').nota, de('nota0001').liga], [true, ['marca001']]);
  assert.deepEqual(de('traco001').cortes, [4, 8]);
  assert.deepEqual([de('marca001').n, de('marca001').liga], [3, undefined], 'o player não liga coisas');
  assert.equal(s.mensagem(p1, { t: 'quadro~', id: 'marca001', campos: { liga: ['nota0001'] }, ref: 'r' }).este[0].codigo, 'formato');
  // a borracha manda os pontos e os cortes juntos; corte sem os pontos dele não vale
  assert.deepEqual(s.mensagem(gm, { t: 'quadro~', id: 'traco001', campos: { pts: traco(8), cortes: [4] } }).todos, [{ t: 'quadro~', id: 'traco001', campos: { pts: traco(8), cortes: [4] } }]);
  assert.equal(s.mensagem(gm, { t: 'quadro~', id: 'traco001', campos: { cortes: [2] }, ref: 'r' }).este[0].codigo, 'formato');
  for (const ruim of [[3], ['a'], 'x', [-2]]) assert.deepEqual(s.mensagem(gm, { t: 'quadro~', id: 'traco001', campos: { pts: traco(8), cortes: ruim } }).todos[0].campos.cortes, undefined);
  assert.equal(s.mensagem(gm, { t: 'quadro+', item: { id: 'ruim0001', tipo: 'texto', texto: 'x', x: 0, y: 0, liga: ['<b>'] } }).todos[0].item.liga, undefined);
});

test('quadro: mudar várias coisas de uma vez (mover o que o laço pegou)', () => {
  const s = nova();
  s.mensagem(gm, { t: 'quadro+', itens: ['aaaaaa', 'bbbbbb'].map((id) => ({ id, tipo: 'texto', texto: id, x: 0, y: 0 })) });
  const r = s.mensagem(gm, { t: 'quadro~', itens: [{ id: 'aaaaaa', campos: { x: 5 } }, { id: 'sumiu1', campos: { x: 5 } }, { id: 'bbbbbb', campos: { y: 7 } }], ref: 'l' });
  assert.deepEqual(r.todos, [{ t: 'quadro~', id: 'aaaaaa', campos: { x: 5 } }, { t: 'quadro~', id: 'bbbbbb', campos: { y: 7 } }]);
  assert.deepEqual(r.este, [{ t: 'feito', ref: 'l' }]);
  assert.equal(s.mensagem(gm, { t: 'quadro~', itens: [{ id: 'sumiu1', campos: { x: 5 } }], ref: 'r' }).este[0].codigo, 'nao-existe');
  assert.equal(s.mensagem(p1, { t: 'quadro~', itens: [{ id: 'aaaaaa', campos: { x: 9 } }], ref: 'r' }).este[0].codigo, 'sem-permissao');
  assert.equal(s.mensagem(gm, { t: 'quadro~', itens: [{ id: 'aaaaaa', campos: { x: 9 } }, { id: 'bbbbbb', campos: {} }], ref: 'r' }).este[0].codigo, 'formato');
  assert.equal(quadro(s).find((x) => x.id === 'aaaaaa').x, 5, 'o lote com erro não muda nada');
});

test('quadro: o desenho do fundo', () => {
  const s = nova();
  assert.deepEqual(s.mensagem(gm, { t: 'quadro-conf', conf: { fundo: '#0f2238', grade: 'tema', des: 'hex' } }).todos[0].conf, { fundo: '#0f2238', grade: 'tema', des: 'hex' });
  assert.deepEqual(s.mensagem(gm, { t: 'quadro-conf', conf: { fundo: '#0f2238', des: 'url(x)' } }).todos[0].conf, { fundo: '#0f2238' });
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
  s.mensagem(gm, { t: 'quadro+', itens: grande });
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
  const saem = s.apagarDe('p1').todos;
  assert.deepEqual(saem.map((x) => x.t).sort(), ['chat-', 'quadro-']);
  assert.deepEqual(quadro(s).map((x) => x.id), ['ex-mapa']);
});

// ---------- documentos da mesa (fichas, alertas, ataques, estado do mestre, ao vivo) ----------
const doc = (s, q, op, c, id, d, extra = {}) => s.mensagem(q, { t: 'doc', op, c, id, d, ref: 'r', ...extra });
const docsDe = (s, q) => s.entrar(q).filter((x) => x.t === 'docs').flatMap((x) => x.itens);
const para = (r, q) => r.alguns.filter((x) => x.pode(q)).map((x) => x.msg);

test('fichas: o player grava a dele; só ele e o mestre veem; o "por" é de quem gravou', () => {
  const s = nova();
  const r = doc(s, p1, 'set', 'fichas', 'p1', { dados: { NOME: 'Kira' }, ts: 1, por: 'gm' });
  assert.deepEqual(r.este, [{ t: 'feito', ref: 'r' }]);
  assert.equal(para(r, gm).length, 1);
  assert.equal(para(r, p1)[0].d.por, 'p1');
  assert.equal(para(r, p2).length, 0, 'outro player não vê');
  assert.equal(doc(s, p2, 'set', 'fichas', 'p1', { dados: {} }).este[0].codigo, 'sem-permissao');
  // o mestre mexe na ficha do player: o player recebe, com por = mestre
  const r2 = doc(s, gm, 'set', 'fichas', 'p1', { dados: { NOME: 'Kira', PV: '20' } });
  assert.equal(para(r2, p1)[0].d.por, 'gm');
  assert.deepEqual(docsDe(s, p2), []);
  assert.deepEqual(docsDe(s, p1).map((x) => x.c + '/' + x.id), ['fichas/p1']);
});

test('fichas e estado do mestre: só o mestre', () => {
  const s = nova();
  assert.equal(doc(s, p1, 'set', 'fichasMestre', 'npc1', { tipo: 'npc', dados: {} }).este[0].codigo, 'sem-permissao');
  assert.equal(doc(s, gm, 'set', 'fichasMestre', 'npc1', { tipo: 'npc', dados: {} }, { novo: true }).este[0].t, 'feito');
  assert.equal(doc(s, gm, 'set', 'fichasMestre', 'npc1', { tipo: 'npc' }, { novo: true }).este[0].codigo, 'existe');
  assert.equal(para(doc(s, gm, 'set', 'mestreEstado', 'ordem', { lista: ['a'], vez: 0 }), p1).length, 0);
  assert.deepEqual(docsDe(s, gm).map((x) => x.c).sort(), ['fichasMestre', 'mestreEstado']);
  assert.deepEqual(docsDe(s, p1), []);
  assert.equal(doc(s, gm, 'delete', 'mestreEstado', 'ordem').este[0].t, 'feito');
  assert.equal(doc(s, gm, 'update', 'mestreEstado', 'ordem', { vez: 1 }).este[0].codigo, 'nao-existe');
});

test('alertas: só o mestre manda, todos veem, guarda os 20 últimos', () => {
  const s = nova();
  assert.equal(doc(s, p1, 'set', 'alertas', 'a1', { texto: 'oi', ts: 1 }).este[0].codigo, 'sem-permissao');
  const r = doc(s, gm, 'set', 'alertas', 'a1', { texto: 'Rolem iniciativa', ts: 1 });
  assert.equal(para(r, p2)[0].d.autor, 'gm');
  for (let i = 2; i <= 25; i++) doc(s, gm, 'set', 'alertas', 'a' + i, { texto: 't' + i, ts: i });
  const l = docsDe(s, p1).filter((x) => x.c === 'alertas');
  assert.equal(l.length, 20);
  assert.ok(!l.some((x) => x.id === 'a1'), 'o mais velho saiu');
  assert.equal(doc(s, gm, 'update', 'alertas', 'a25', { texto: 'mudado' }).este[0].codigo, 'sem-permissao');
});

test('ataques: o mestre cria; o atacado só aceita ou contesta o que está pendente', () => {
  const s = nova();
  assert.equal(doc(s, p1, 'set', 'ataques', 'at1', { alvo: 'p1', estado: 'pendente', dano: 5 }).este[0].codigo, 'sem-permissao');
  const r = doc(s, gm, 'set', 'ataques', 'at1', { alvo: 'p1', de: 'Gangue', estado: 'pendente', dano: 5 });
  assert.equal(para(r, p1).length, 1); assert.equal(para(r, p2).length, 0);
  assert.equal(doc(s, p2, 'update', 'ataques', 'at1', { estado: 'aceito' }).este[0].codigo, 'sem-permissao');
  assert.equal(doc(s, p1, 'update', 'ataques', 'at1', { estado: 'aceito', dano: 0 }).este[0].codigo, 'sem-permissao');
  assert.equal(doc(s, p1, 'update', 'ataques', 'at1', { estado: 'falhou' }).este[0].codigo, 'sem-permissao');
  assert.equal(doc(s, p1, 'update', 'ataques', 'at1', { estado: 'contestado', respTs: 9 }).este[0].t, 'feito');
  assert.equal(doc(s, p1, 'update', 'ataques', 'at1', { estado: 'aceito' }).este[0].codigo, 'sem-permissao', 'já não está pendente');
  assert.equal(doc(s, gm, 'update', 'ataques', 'at1', { estado: 'defendeu', danoFinal: 0 }).este[0].t, 'feito');
  const sai = doc(s, gm, 'delete', 'ataques', 'at1');
  assert.deepEqual(para(sai, p1), [{ t: 'doc', c: 'ataques', id: 'at1', d: null }], 'o atacado fica sabendo que sumiu');
  assert.equal(para(sai, p2).length, 0);
});

test('ao vivo: o mestre junta campos (merge) e todos veem', () => {
  const s = nova();
  assert.equal(doc(s, p1, 'merge', 'vivo', 'sessao', { vendo: 'p1' }).este[0].codigo, 'sem-permissao');
  doc(s, gm, 'merge', 'vivo', 'sessao', { vendo: 'p1', vendoTs: 5 });
  const r = doc(s, gm, 'merge', 'vivo', 'sessao', { ajuda: { uid: 'p1', campo: 'NOME' } });
  assert.deepEqual(para(r, p2)[0].d, { vendo: 'p1', vendoTs: 5, ajuda: { uid: 'p1', campo: 'NOME' } });
});

test('documentos: formato, tamanho e o que não existe', () => {
  const s = nova();
  assert.equal(doc(s, gm, 'set', 'nada', 'x', {}).este[0].codigo, 'formato');
  assert.equal(doc(s, gm, 'set', 'fichas', '../x', {}).este[0].codigo, 'formato');
  assert.equal(doc(s, gm, 'set', 'fichas', 'p1', 'texto').este[0].codigo, 'formato');
  assert.equal(doc(s, gm, 'set', 'fichas', 'p1', [1]).este[0].codigo, 'formato');
  assert.equal(doc(s, gm, 'apagar', 'fichas', 'p1').este[0].codigo, 'formato');
  assert.equal(doc(s, gm, 'set', 'fichas', 'p1', { dados: { __img: 'x'.repeat(1600000) } }).este[0].codigo, 'grande');
  assert.equal(doc(s, gm, 'set', 'fichas', 'p1', { dados: { __img: 'x'.repeat(600000) } }).este[0].t, 'feito', 'retrato de 600 KB cabe');
  assert.deepEqual(doc(s, gm, 'delete', 'fichas', 'naoexiste'), { este: [{ t: 'feito', ref: 'r' }], todos: [], alguns: [] });
});

test('documentos: importa uma vez sem passar por cima do que já chegou; excluir conta tira a ficha', () => {
  const s = nova();
  doc(s, p1, 'set', 'fichas', 'p1', { dados: { NOME: 'Nova' } });
  const n = s.importarDocs({ fichas: [{ id: 'p1', dados: { NOME: 'Velha' }, por: 'p1' }, { id: 'p2', dados: { NOME: 'Beto' }, por: 'p2' }], alertas: [{ id: 'al', texto: 'x', ts: 3 }], nada: [{ id: 'z' }], fichasMestre: [{ id: '../x' }] });
  assert.equal(n, 2);
  assert.ok(s.docsImportados());
  assert.equal(docsDe(s, gm).find((x) => x.id === 'p1').d.dados.NOME, 'Nova');
  const r = s.apagarDe('p2');
  assert.deepEqual(r.alguns.filter((x) => x.pode(gm)).map((x) => x.msg), [{ t: 'doc', c: 'fichas', id: 'p2', d: null }]);
  assert.equal(r.alguns.filter((x) => x.pode(p1)).length, 0);
});

test('NPC oculto: só o mestre recebe; ocultar tira da tela de quem via, mostrar manda de novo', () => {
  const s = nova();
  const npcs = (q) => docsDe(s, q).filter((x) => x.c === 'npcs').map((x) => x.id);
  // nasce oculto: nada vai pro player, nem ao vivo nem ao entrar
  let r = doc(s, gm, 'set', 'npcs', 'n1', { nome: 'Informante', bio: 'segredo: é da Arasaka', oculto: true });
  assert.equal(para(r, p1).length, 0);
  assert.equal(para(r, gm).length, 1);
  assert.deepEqual(npcs(p1), []);
  assert.deepEqual(npcs(gm), ['n1']);
  r = doc(s, gm, 'update', 'npcs', 'n1', { bio: 'outro segredo' });
  assert.equal(para(r, p1).length, 0, 'editar um oculto também não avisa');
  // o mestre mostra: chega inteiro
  r = doc(s, gm, 'update', 'npcs', 'n1', { oculto: false });
  assert.deepEqual(para(r, p1).map((m) => m.d && m.d.nome), ['Informante']);
  assert.deepEqual(npcs(p1), ['n1']);
  // oculta de novo, mudando a biografia junto: o player recebe só "apagado"; o mestre, o documento
  r = doc(s, gm, 'update', 'npcs', 'n1', { oculto: true, bio: 'terceiro segredo' });
  assert.deepEqual(para(r, p1), [{ t: 'doc', c: 'npcs', id: 'n1', d: null }]);
  assert.deepEqual(para(r, gm).map((m) => m.d.bio), ['terceiro segredo']);
  assert.deepEqual(npcs(p1), []);
  // apagar um oculto não conta pro player que ele existia
  r = doc(s, gm, 'delete', 'npcs', 'n1');
  assert.equal(para(r, p1).length, 0);
  assert.equal(para(r, gm).length, 1);
});

test('ataque que muda de alvo some de quem era o alvo', () => {
  const s = nova();
  doc(s, gm, 'set', 'ataques', 'a1', { alvo: 'p1', de: 'Gangue', estado: 'pendente' });
  const r = doc(s, gm, 'update', 'ataques', 'a1', { alvo: 'p2' });
  assert.deepEqual(para(r, p1), [{ t: 'doc', c: 'ataques', id: 'a1', d: null }]);
  assert.deepEqual(para(r, p2).map((m) => m.d.alvo), ['p2']);
});

test('conteúdo do mestre: a mesa lê, só o mestre grava; a missão aceita é do player', () => {
  const s = nova();
  for (const c of ['conteudo', 'locais', 'npcs', 'missoes', 'reputacao']) {
    assert.equal(doc(s, p1, 'set', c, 'x1', { nome: 'a' }).este[0].codigo, 'sem-permissao', c);
    const r = doc(s, gm, 'set', c, 'x1', { nome: 'a' });
    assert.equal(para(r, p2).length, 1, c + ' chega pra mesa');
  }
  // aceite: id "<missão>_<uid>" e autor = quem aceitou
  assert.equal(doc(s, p1, 'set', 'aceites', 'm1_p1', { missao: 'm1', autor: 'p1', estado: 'aceita' }).este[0].t, 'feito');
  assert.equal(doc(s, p1, 'set', 'aceites', 'm1_p2', { missao: 'm1', autor: 'p1' }).este[0].codigo, 'sem-permissao', 'id de outro');
  assert.equal(doc(s, p1, 'set', 'aceites', 'm2_p1', { missao: 'm2', autor: 'p2' }).este[0].codigo, 'sem-permissao', 'autor de outro');
  assert.equal(doc(s, p2, 'update', 'aceites', 'm1_p1', { estado: 'entregue' }).este[0].codigo, 'sem-permissao');
  assert.equal(doc(s, p1, 'update', 'aceites', 'm1_p1', { estado: 'entregue' }).este[0].t, 'feito');
  assert.equal(doc(s, p2, 'delete', 'aceites', 'm1_p1').este[0].codigo, 'sem-permissao');
  assert.equal(doc(s, gm, 'delete', 'aceites', 'm1_p1').este[0].t, 'feito');
  // excluir conta tira as missões aceitas da pessoa
  doc(s, p1, 'set', 'aceites', 'm3_p1', { missao: 'm3', autor: 'p1' });
  const r = s.apagarDe('p1');
  assert.ok(r.alguns.some((x) => x.msg.c === 'aceites' && x.msg.id === 'm3_p1' && x.msg.d === null));
  assert.deepEqual(s.importados(), { chat: false, quadro: false, docs: false, conteudo: false });
});
