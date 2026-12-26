// O Durable Object da sala de ponta a ponta (SQLite de verdade, token assinado, Firestore de mentira)
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { gerarChaves, token, fetchFalso } from './apoio.mjs';

register('./cf-ganchos.mjs', import.meta.url);
const { ctxFalso } = await import('./cf-workers.mjs');
const { Sala, default: worker } = await import('../src/index.js');

const k = await gerarChaves('kx');
const docs = {
  'sessoes/s1': { gm: 'gm' },
  'mestres/gm/sessoes/s1': { gm: 'gm', aprovacao: 'manual' },
  'chaves/gm': {},
  'mestres/gm/sessoes/s1/membros/p1': { estado: 'aprovado' },
  'mestres/gm/sessoes/s1/membros/p2': { estado: 'aprovado' },
  'mestres/gm/sessoes/s1/membros/p9': { estado: 'removido' },
};
const env = { PROJETO: 'ficha-cpr', ORIGENS: 'https://sketcher-rpg.github.io' };
const antigo = [{ id: 'old1', autor: 'gm', texto: 'mensagem antiga', ts: 10 }];
const quadroAntigo = [
  { id: 'ex-mapa', tipo: 'imagem', img: 'd047cb35c00e6aebc7ce5a6dd96966ae', x: 0, y: 0, w: 3200, h: 2000, autor: 'gm', ts: 3 },
  { id: 'trAntigo1', tipo: 'traco', pts: [1, 2, 30, 40, 50.5, 60], cor: 'auto', esp: 9, autor: 'p1', ts: 4 },
];
docs['mestres/gm/sessoes/s1/conteudo/quadro'] = { fundo: '#15161a', grade: '#3a3d46', autor: 'gm', ts: 2 };

async function montar(op = {}) {
  globalThis.fetch = fetchFalso({ jwks: [k.jwk], docs: op.docs || docs, chat: { s1: antigo }, quadro: { s1: quadroAntigo }, colecoes: op.colecoes || {}, falhar: op.falhar });
  const ctx = ctxFalso();
  const sala = new Sala(ctx, env);
  const conectar = async (uid) => {
    const r = await sala.fetch(new Request('https://x/sala/s1', { headers: { Upgrade: 'websocket' } }));
    assert.equal(r.status, 101);
    const ws = [...ctx.sockets].at(-1);
    if (uid) await sala.webSocketMessage(ws, JSON.stringify({ t: 'oi', token: await token(k, { sub: uid }) }));
    return ws;
  };
  return { ctx, sala, conectar, falar: (ws, d) => sala.webSocketMessage(ws, JSON.stringify(d)) };
}

test('entra, importa o chat antigo e conversa com a mesa', async () => {
  const { conectar, falar, ctx } = await montar();
  assert.equal(ctx.auto.req, '{"t":"ping"}');
  const gm = await conectar('gm'), p1 = await conectar('p1');
  assert.deepEqual(gm.recebidas[0], { t: 'ok', uid: 'gm', mestre: true, chat: [{ id: 'old1', autor: 'gm', texto: 'mensagem antiga', ts: 10 }], quadroConf: { fundo: '#15161a', grade: '#3a3d46' }, importados: { chat: true, quadro: true, docs: true, conteudo: true } });
  assert.equal(p1.recebidas[0].mestre, false);
  await falar(p1, { t: 'chat', texto: 'oi', ref: 'r1' });
  const msg = gm.ultima();
  assert.equal(msg.t, 'chat'); assert.equal(msg.msg.texto, 'oi'); assert.equal(msg.msg.autor, 'p1');
  assert.deepEqual(p1.recebidas.slice(-2).map((x) => x.t).sort(), ['chat', 'feito']);
  // mestre apaga a mensagem do player; o player não apaga a do mestre
  await falar(p1, { t: 'chat-', id: 'old1', ref: 'r2' });
  assert.deepEqual(p1.ultima(), { t: 'erro', codigo: 'sem-permissao', ref: 'r2' });
  await falar(gm, { t: 'chat-', id: msg.msg.id });
  assert.deepEqual(p1.ultima(), { t: 'chat-', id: msg.msg.id });
  // quem entra depois vê o que ficou
  const p2 = await conectar('p2');
  assert.deepEqual(p2.recebidas[0].chat.map((m) => m.id), ['old1']);
});

test('reações do chat ficam no SQLite, e a sala que já existia ganha a coluna', async () => {
  globalThis.fetch = fetchFalso({ jwks: [k.jwk], docs, chat: { s1: antigo }, quadro: { s1: quadroAntigo }, colecoes: {} });
  const ctx = ctxFalso();
  // a tabela como era antes das reações
  ctx.storage.sql.exec('CREATE TABLE chat (id TEXT PRIMARY KEY, autor TEXT NOT NULL, texto TEXT NOT NULL, ts INTEGER NOT NULL)');
  ctx.storage.sql.exec("INSERT INTO chat (id, autor, texto, ts) VALUES ('velha', 'gm', 'antes das reações', 5)");
  const sala = new Sala(ctx, env);
  const conectar = async (uid) => {
    await sala.fetch(new Request('https://x/sala/s1', { headers: { Upgrade: 'websocket' } }));
    const ws = [...ctx.sockets].at(-1);
    await sala.webSocketMessage(ws, JSON.stringify({ t: 'oi', token: await token(k, { sub: uid }) }));
    return ws;
  };
  const p1 = await conectar('p1');
  assert.deepEqual(p1.recebidas[0].chat.find((m) => m.id === 'velha'), { id: 'velha', autor: 'gm', texto: 'antes das reações', ts: 5 });
  await sala.webSocketMessage(p1, JSON.stringify({ t: 'reagir', id: 'velha', r: 'fogo', ref: 'r' }));
  assert.deepEqual(p1.recebidas.slice(-2), [{ t: 'feito', ref: 'r' }, { t: 'chat~', id: 'velha', reac: { p1: 'fogo' } }]);
  // a sala dorme e acorda: a reação continua lá
  const sala2 = new Sala(ctx, env);
  await sala2.fetch(new Request('https://x/sala/s1', { headers: { Upgrade: 'websocket' } }));
  const ws = [...ctx.sockets].at(-1);
  await sala2.webSocketMessage(ws, JSON.stringify({ t: 'oi', token: await token(k, { sub: 'p2' }) }));
  assert.deepEqual(ws.recebidas[0].chat.find((m) => m.id === 'velha').reac, { p1: 'fogo' });
  await sala2.webSocketMessage(ws, JSON.stringify({ t: 'reagir', id: 'velha', r: 'fogo' }));
  await sala2.webSocketMessage(ws, JSON.stringify({ t: 'reagir', id: 'velha', r: 'fogo' }));
  assert.deepEqual(ws.ultima(), { t: 'chat~', id: 'velha', reac: { p1: 'fogo' } });
});

test('sem token, token ruim, fora da mesa e removido ficam de fora', async () => {
  const { conectar, falar } = await montar();
  const a = await conectar();
  await falar(a, { t: 'chat', texto: 'sem entrar' });
  assert.equal(a.fechou.codigo, 4001);
  const b = await conectar();
  await falar(b, { t: 'oi', token: 'fake:gm' });
  assert.equal(b.fechou.codigo, 4001);
  const c = await conectar('estranho');
  assert.deepEqual(c.recebidas, [{ t: 'erro', codigo: 'sem-acesso' }]);
  assert.equal(c.fechou.codigo, 4003);
  const d = await conectar('p9');
  assert.equal(d.fechou.codigo, 4003);
});

test('Firestore fora do ar: quem já foi conferido continua entrando; quem não foi tenta depois', async () => {
  const { sala, conectar } = await montar();
  await conectar('p1');
  globalThis.fetch = fetchFalso({ jwks: [k.jwk], falhar: true });
  sala.sql.exec('UPDATE acesso SET ate = ?', Date.now() - 1000); // a conferência venceu
  const p1 = await conectar('p1');
  assert.equal(p1.recebidas[0].t, 'ok');
  const p2 = await conectar('p2');
  assert.deepEqual(p2.recebidas, [{ t: 'erro', codigo: 'tente-depois' }]);
  assert.equal(p2.fechou.codigo, 4503);
});

test('o mestre tira um player da mesa: as conexões dele fecham na hora e ele não volta', async () => {
  const fsDocs = { ...docs };
  const { sala, conectar, falar } = await montar({ docs: fsDocs });
  const gm = await conectar('gm'), p1 = await conectar('p1'), p1b = await conectar('p1'), p2 = await conectar('p2');
  // só o mestre tira; ninguém tira o mestre nem a si mesmo
  await falar(p2, { t: 'expulsar', uid: 'p1', ref: 'x1' });
  assert.deepEqual(p2.ultima(), { t: 'erro', codigo: 'sem-permissao', ref: 'x1' });
  assert.equal(p1.fechou, null);
  await falar(gm, { t: 'expulsar', uid: 'gm', ref: 'x2' });
  assert.deepEqual(gm.ultima(), { t: 'erro', codigo: 'sem-permissao', ref: 'x2' });
  await falar(gm, { t: 'expulsar', uid: '../p1', ref: 'x3' });
  assert.deepEqual(gm.ultima(), { t: 'erro', codigo: 'formato', ref: 'x3' });
  // o mestre removeu no Firestore e avisa a sala
  fsDocs['mestres/gm/sessoes/s1/membros/p1'] = { estado: 'removido' };
  await falar(gm, { t: 'expulsar', uid: 'p1', ref: 'x4' });
  assert.deepEqual(gm.ultima(), { t: 'feito', ref: 'x4', fechadas: 2 });
  for (const w of [p1, p1b]) {
    assert.deepEqual(w.ultima(), { t: 'erro', codigo: 'sem-acesso' });
    assert.equal(w.fechou.codigo, 4003);
  }
  assert.equal(p2.fechou, null);
  assert.equal(sala.sql.exec("SELECT uid FROM acesso WHERE uid = 'p1'").toArray().length, 0); // a conferência guardada saiu
  // o que a mesa fala depois não chega nele
  const antes = p1.recebidas.length;
  await falar(gm, { t: 'chat', texto: 'depois da remoção' });
  assert.equal(p1.recebidas.length, antes);
  assert.equal(p2.ultima().msg.texto, 'depois da remoção');
  // tentando voltar, o Firestore diz que não
  const volta = await conectar('p1');
  assert.equal(volta.fechou.codigo, 4003);
});

test('removido com o Firestore fora do ar: a reserva de 7 dias não vale pra ele', async () => {
  const { conectar, falar } = await montar();
  const gm = await conectar('gm');
  await conectar('p1');
  await falar(gm, { t: 'expulsar', uid: 'p1' });
  globalThis.fetch = fetchFalso({ jwks: [k.jwk], falhar: true });
  const volta = await conectar('p1');
  assert.deepEqual(volta.recebidas, [{ t: 'erro', codigo: 'tente-depois' }]);
  assert.equal(volta.fechou.codigo, 4503);
});

test('conexão que não renova o login para de receber a sala e é fechada', async () => {
  const { conectar, falar } = await montar();
  const gm = await conectar('gm'), p1 = await conectar('p1'), p2 = await conectar('p2');
  // p1 não manda token novo há 66 minutos (o site renova a cada 40)
  const at = JSON.parse(p1.att); at.conf = Date.now() - 66 * 60e3; p1.att = JSON.stringify(at);
  const antes = p1.recebidas.length;
  await falar(gm, { t: 'chat', texto: 'só pra quem renovou' });
  assert.deepEqual(p1.recebidas.slice(antes), [{ t: 'erro', codigo: 'renovar' }]);
  assert.equal(p1.fechou.codigo, 4001);
  assert.equal(p2.ultima().msg.texto, 'só pra quem renovou');
  // com o token renovado a tempo, segue recebendo
  const at2 = JSON.parse(p2.att); at2.conf = Date.now() - 50 * 60e3; p2.att = JSON.stringify(at2);
  await falar(p2, { t: 'oi', token: await token(k, { sub: 'p2' }) });
  assert.equal(p2.ultima().t, 'renovado');
  await falar(gm, { t: 'chat', texto: 'de novo' });
  assert.equal(p2.ultima().msg.texto, 'de novo');
  assert.equal(p2.fechou, null);
});

test('rajada de mensagens é freada', async () => {
  const { conectar, falar } = await montar();
  const p1 = await conectar('p1');
  for (let i = 0; i < 85; i++) await falar(p1, { t: 'chat', texto: 'spam ' + i, ref: 'r' + i });
  assert.ok(p1.recebidas.some((x) => x.t === 'erro' && x.codigo === 'devagar'));
});

test('excluir conta apaga as mensagens da pessoa; o mestre apaga a sala inteira', async () => {
  const { sala, conectar, falar } = await montar();
  const gm = await conectar('gm'), p1 = await conectar('p1');
  await falar(p1, { t: 'chat', texto: 'minha' }); await falar(gm, { t: 'chat', texto: 'do mestre' });
  assert.equal(await sala.apagarDe('p1'), 2); // a mensagem e o traço antigo dele no quadro
  assert.deepEqual(gm.recebidas.slice(-2).map((x) => x.t).sort(), ['chat-', 'quadro-']);
  await sala.apagarTudo();
  assert.equal(gm.fechou.codigo, 4004);
  const de = await conectar('gm');
  assert.deepEqual(de.recebidas[0].chat.map((m) => m.texto), ['mensagem antiga']); // a sala começa de novo do zero
});

test('o Worker: rotas, origem e as chamadas de apagar', async () => {
  globalThis.fetch = fetchFalso({ jwks: [k.jwk], docs });
  const chamadas = [];
  const stub = { fetch: async () => new Response('ws'), apagarDe: async (u) => { chamadas.push(['apagarDe', u]); return 3; }, apagarTudo: async () => { chamadas.push(['apagarTudo']); } };
  const e = { ...env, SALA: { idFromName: (n) => n, get: () => stub } };
  const pedir = (caminho, op = {}) => worker.fetch(new Request('https://sala.x' + caminho, op), e);
  assert.equal((await pedir('/')).status, 200);
  assert.equal((await pedir('/nada')).status, 404);
  assert.equal((await pedir('/sala/s1')).status, 426);
  assert.equal((await pedir('/sala/s1', { headers: { Upgrade: 'websocket', Origin: 'https://malvado.example' } })).status, 403);
  const site = { Upgrade: 'websocket', Origin: 'https://sketcher-rpg.github.io' }, comLogin = async (d) => ({ ...site, 'Sec-WebSocket-Protocol': 'sketcher, login.' + await token(k, d) });
  assert.equal(await (await pedir('/sala/s1', { headers: await comLogin({ sub: 'p1' }) })).text(), 'ws');
  const pre = await pedir('/sala/s1/apagar-meus', { method: 'OPTIONS', headers: { Origin: 'https://sketcher-rpg.github.io' } });
  assert.equal(pre.status, 204); assert.equal(pre.headers.get('Access-Control-Allow-Origin'), 'https://sketcher-rpg.github.io');
  assert.equal((await pedir('/sala/s1/apagar-meus', { method: 'POST', headers: { Authorization: 'Bearer fake:p1' } })).status, 401);
  const r = await pedir('/sala/s1/apagar-meus', { method: 'POST', headers: { Authorization: 'Bearer ' + await token(k, { sub: 'p1' }) } });
  assert.deepEqual(await r.json(), { ok: true, apagadas: 3 });
  assert.equal((await pedir('/sala/s1/apagar-sala', { method: 'POST', headers: { Authorization: 'Bearer ' + await token(k, { sub: 'p1' }) } })).status, 403);
  assert.equal((await pedir('/sala/s1/apagar-sala', { method: 'POST', headers: { Authorization: 'Bearer ' + await token(k, { sub: 'gm' }) } })).status, 200);
  assert.deepEqual(chamadas, [['apagarDe', 'p1'], ['apagarTudo']]);
});

test('a porta: sem login, sem origem ou acima do limite a sala nem acorda', async () => {
  globalThis.fetch = fetchFalso({ jwks: [k.jwk], docs });
  let acordou = 0;
  const contador = (max) => { const usos = {}; return { usos, limit: async ({ key, delta = 1 }) => { const pode = (usos[key] || 0) < max; if (pode) usos[key] = (usos[key] || 0) + delta; return { success: pode }; } }; };
  const e = { ...env, SALA: { idFromName: (n) => n, get: () => ({ fetch: async () => { acordou++; return new Response('ws'); } }) }, LIMITE_ENDERECO: contador(60), LIMITE_CONTA: contador(20) };
  const site = { Upgrade: 'websocket', Origin: 'https://sketcher-rpg.github.io' };
  const abrir = (h, ip = '1.1.1.1', amb = e) => worker.fetch(new Request('https://sala.x/sala/inventada', { headers: { 'CF-Connecting-IP': ip, ...h } }), amb).then((r) => r.status);
  const login = async (d, c) => ({ 'Sec-WebSocket-Protocol': 'sketcher, login.' + await token(k, d, c) });
  assert.equal(await abrir({ Upgrade: 'websocket', ...await login({ sub: 'p1' }) }), 403); // não diz de que site veio
  assert.equal(await abrir(site), 401); // sem login
  assert.equal(await abrir({ ...site, 'Sec-WebSocket-Protocol': 'sketcher, login.abc' }), 401);
  assert.equal(await abrir({ ...site, ...await login({ sub: 'p1', exp: 1000 }) }), 401); // login vencido
  assert.equal(await abrir({ ...site, ...await login({ sub: 'p1', aud: 'outro' }) }), 401); // login de outro site
  assert.equal(acordou, 0);
  // a mesma conta em vários endereços: 20 por minuto
  const p1 = await login({ sub: 'p1' });
  for (let i = 0; i < 20; i++) assert.equal(await abrir({ ...site, ...p1 }, '2.2.2.' + i), 200);
  assert.equal(await abrir({ ...site, ...p1 }, '2.2.2.99'), 429);
  assert.equal(acordou, 20);
  // o mesmo endereço com várias contas: 60 por minuto, e a faixa IPv6 da casa conta junta
  for (let i = 0; i < 60; i++) assert.equal(await abrir({ ...site, ...await login({ sub: 'c' + i }) }, '2804:14d:0:1::' + i.toString(16)), 200);
  assert.equal(await abrir({ ...site, ...await login({ sub: 'c99' }) }, '2804:14d:0:1:aaaa:bbbb:cccc:dddd'), 429);
  assert.equal(await abrir({ ...site, ...await login({ sub: 'c99' }) }, '2804:14d:0:2::1'), 200);
  // a página aberta antes da mudança (sem o login junto): entra até a data, no máximo 20 por minuto por endereço
  const antiga = { ...e, ENTRADA_ANTIGA_ATE: new Date(Date.now() + 60e3).toISOString() };
  for (let i = 0; i < 20; i++) assert.equal(await abrir(site, '3.3.3.3', antiga), 200);
  assert.equal(await abrir(site, '3.3.3.3', antiga), 429);
  assert.equal(await abrir(site, '3.3.3.4', { ...e, ENTRADA_ANTIGA_ATE: new Date(Date.now() - 60e3).toISOString() }), 401);
  // limite que falha não derruba a mesa
  assert.equal(await abrir({ ...site, ...await login({ sub: 'z' }) }, '4.4.4.4', { ...e, LIMITE_CONTA: { limit: async () => { throw new Error('fora'); } } }), 200);
});

test('a sala responde o protocolo só pra quem pediu', async () => {
  const { sala } = await montar();
  const abrir = (h) => sala.fetch(new Request('https://x/sala/s1', { headers: { Upgrade: 'websocket', ...h } }));
  assert.equal((await abrir({ 'Sec-WebSocket-Protocol': 'sketcher, login.abc' })).headers.get('Sec-WebSocket-Protocol'), 'sketcher');
  assert.equal((await abrir({})).headers.get('Sec-WebSocket-Protocol'), null);
});

test('quadro: importa do Firestore (coisas e fundo), guarda no SQLite e chega pra todos', async () => {
  const { ctx, sala, conectar, falar } = await montar();
  const gm = await conectar('gm');
  const pedacos = gm.recebidas.filter((x) => x.t === 'quadro');
  assert.deepEqual(gm.recebidas[0].quadroConf, { fundo: '#15161a', grade: '#3a3d46' });
  assert.deepEqual(pedacos.flatMap((x) => x.itens).map((x) => x.id), ['ex-mapa', 'trAntigo1']);
  assert.equal(pedacos.at(-1).fim, true);
  const p1 = await conectar('p1');
  await falar(p1, { t: 'quadro+', item: { id: 'novoTexto1', tipo: 'texto', texto: 'Arasaka no cais', x: 100, y: 200 }, ref: 'q0' });
  assert.deepEqual(p1.ultima(), { t: 'erro', codigo: 'sem-permissao', ref: 'q0' }); // o player só marca
  await falar(p1, { t: 'quadro+', item: { id: 'novaMarca1', tipo: 'marca', x: 100, y: 200 }, ref: 'q1' });
  assert.deepEqual(gm.ultima(), { t: 'quadro+', item: { id: 'novaMarca1', tipo: 'marca', autor: 'p1', ts: gm.ultima().item.ts, x: 100, y: 200 } });
  await falar(p1, { t: 'quadro~', id: 'novaMarca1', campos: { x: 400 } });
  // o laser passa pra todo mundo e não fica guardado
  await falar(p1, { t: 'laser', k: 'l1', pts: [10, 20, 30, 40] });
  assert.deepEqual(gm.ultima(), { t: 'laser', uid: 'p1', k: 'l1', pts: [10, 20, 30, 40], fim: false });
  await falar(p1, { t: 'quadro-', id: 'ex-mapa', ref: 'q2' });
  assert.deepEqual(p1.ultima(), { t: 'erro', codigo: 'sem-permissao', ref: 'q2' });
  await falar(gm, { t: 'quadro-conf', conf: { fundo: '#f4f1ea', grade: '#c9c3b6' } });
  // a sala dorme (a memória some) e acorda: tudo continua no SQLite
  const acordada = new Sala(ctx, env);
  const r = acordada.logica.entrar({ uid: 'p2', mestre: false });
  const it = r.filter((x) => x.t === 'quadro').flatMap((x) => x.itens);
  assert.deepEqual(it.map((x) => x.id), ['ex-mapa', 'trAntigo1', 'novaMarca1']);
  assert.equal(it[2].x, 400);
  assert.deepEqual(it[1].pts, [1, 2, 30, 40, 51, 60]);
  assert.deepEqual(r[0].quadroConf, { fundo: '#f4f1ea', grade: '#c9c3b6' });
  // excluir conta: o traço do p1 sai pra todo mundo
  assert.equal(await sala.apagarDe('p1'), 2);
  assert.deepEqual(gm.recebidas.slice(-2).map((x) => x.t + ':' + x.id).sort(), ['quadro-:novaMarca1', 'quadro-:trAntigo1']);
});

test('documentos: o mestre traz do Firestore (fichas, alertas, ataques, fichas e estado dele); cada um recebe o que pode ler', async () => {
  const colecoes = {
    'sessoes/s1/fichas': [{ id: 'p1', dados: { NOME: 'Kira' }, por: 'p1', ts: 5 }, { id: 'p2', dados: { NOME: 'Beto' }, por: 'gm', ts: 6 }],
    'sessoes/s1/alertas': [{ id: 'al1', texto: 'velho', ts: 1, autor: 'gm' }, { id: 'al2', texto: 'Rolem iniciativa', ts: 9, autor: 'gm' }],
    'sessoes/s1/ataques': [{ id: 'at1', alvo: 'p1', de: 'Gangue', dano: 6, estado: 'pendente', ts: 7 }],
    'data/users/gm/s-s1/fichasMestre': [{ id: 'npc1', tipo: 'npc', dados: { NOME: 'Rogue' }, ts: 3 }],
  };
  const d2 = { ...docs, 'data/users/gm/s-s1/mestreEstado/ordem': { lista: ['player:p1'], vez: 0, rodada: 2 } };
  const { conectar, falar } = await montar({ colecoes, docs: d2 });
  // o player chega antes do mestre: traz só a ficha dele
  const p1 = await conectar('p1');
  const dp1 = () => p1.recebidas.filter((x) => x.t === 'docs').flatMap((x) => x.itens).map((x) => x.c + '/' + x.id);
  assert.deepEqual(dp1(), ['fichas/p1']);
  const gm = await conectar('gm');
  const dgm = gm.recebidas.filter((x) => x.t === 'docs').flatMap((x) => x.itens).map((x) => x.c + '/' + x.id).sort();
  assert.deepEqual(dgm, ['alertas/al1', 'alertas/al2', 'ataques/at1', 'fichas/p1', 'fichas/p2', 'fichasMestre/npc1', 'mestreEstado/ordem']);
  const p1b = await conectar('p1');
  const vistos = p1b.recebidas.filter((x) => x.t === 'docs').flatMap((x) => x.itens).map((x) => x.c + '/' + x.id).sort();
  assert.deepEqual(vistos, ['alertas/al1', 'alertas/al2', 'ataques/at1', 'fichas/p1'], 'o player não vê a ficha do outro nem as do mestre');
  // o player aceita o ataque; o mestre fica sabendo
  await falar(p1b, { t: 'doc', op: 'update', c: 'ataques', id: 'at1', d: { estado: 'aceito', respTs: 10 }, ref: 'x' });
  assert.deepEqual(gm.ultima(), { t: 'doc', c: 'ataques', id: 'at1', d: { alvo: 'p1', de: 'Gangue', dano: 6, estado: 'aceito', ts: 7, respTs: 10 } });
  // a ficha do mestre (NPC) não chega pro player
  const n = p1b.recebidas.length;
  await falar(gm, { t: 'doc', op: 'set', c: 'fichasMestre', id: 'npc2', d: { tipo: 'monstro', dados: {} } });
  assert.equal(p1b.recebidas.length, n);
  assert.equal(gm.ultima().id, 'npc2');
});

test('documentos: sem permissão numa coleção no Firestore, o resto vem do mesmo jeito', async () => {
  globalThis.fetch = null;
  const colecoes = { 'sessoes/s1/alertas': [{ id: 'al9', texto: 'oi', ts: 1, autor: 'gm' }] };
  const { conectar } = await montar({ colecoes });
  globalThis.fetch = fetchFalso({ jwks: [k.jwk], docs, chat: { s1: antigo }, quadro: { s1: quadroAntigo }, colecoes, negar: ['sessoes/s1/fichas'] });
  const gm = await conectar('gm');
  assert.deepEqual(gm.recebidas.filter((x) => x.t === 'docs').flatMap((x) => x.itens).map((x) => x.id), ['al9']);
});

test('conteúdo do mestre: quem entra primeiro traz do Firestore (cidade, lugares, NPCs, missões, reputação, aceites)', async () => {
  const colecoes = {
    'mestres/gm/sessoes/s1/conteudo': [{ id: 'mapa', cidade: 'Porto Sombrio', ts: 1 }],
    'mestres/gm/sessoes/s1/npcs': [{ id: 'ex-kira', nome: 'Kira Volt', ts: 2 }],
    'mestres/gm/sessoes/s1/locais': [{ id: 'ex-bar', nome: 'Bar', ts: 3 }],
    'mestres/gm/sessoes/s1/missoes': [{ id: 'ex-m1', titulo: 'Rastrear', ts: 4 }],
    'sessoes/s1/aceites': [{ id: 'ex-m1_p1', missao: 'ex-m1', autor: 'p1', ts: 5 }],
  };
  const { conectar } = await montar({ colecoes });
  const p1 = await conectar('p1');
  const ids = p1.recebidas.filter((x) => x.t === 'docs').flatMap((x) => x.itens).map((x) => x.c + '/' + x.id).sort();
  // os NPCs esperam o mestre: o player não lista os ocultos no Firestore
  assert.deepEqual(ids, ['aceites/ex-m1_p1', 'conteudo/mapa', 'locais/ex-bar', 'missoes/ex-m1']);
  assert.equal(p1.recebidas[0].importados.conteudo, true);
});

test('NPCs do Firestore: vêm com o mestre; o oculto não chega em nenhuma conexão de player', async () => {
  const colecoes = {
    'mestres/gm/sessoes/s1/npcs': [{ id: 'ex-kira', nome: 'Kira Volt', oculto: false, ts: 2 }, { id: 'traidor', nome: 'Traidor', bio: 'trabalha pra Arasaka', oculto: true, ts: 3 }],
  };
  const { sala, conectar, falar } = await montar({ colecoes });
  const p1 = await conectar('p1');
  assert.ok(!JSON.stringify(p1.recebidas).includes('Kira'));
  const gm = await conectar('gm');
  assert.deepEqual(gm.recebidas.filter((x) => x.t === 'docs').flatMap((x) => x.itens).filter((x) => x.c === 'npcs').map((x) => x.id).sort(), ['ex-kira', 'traidor']);
  // quem já estava na sala recebe o visível na hora
  assert.deepEqual(p1.recebidas.filter((x) => x.t === 'doc' && x.c === 'npcs').map((x) => x.id), ['ex-kira']);
  await falar(gm, { t: 'doc', op: 'update', c: 'npcs', id: 'traidor', d: { bio: 'segredo novo' } });
  const p2 = await conectar('p2');
  for (const w of [p1, p2]) assert.ok(!/traidor|Arasaka|segredo novo/i.test(JSON.stringify(w.recebidas)));
  // o que o mestre apagou não volta do Firestore quando ele entra de novo
  await falar(gm, { t: 'doc', op: 'delete', c: 'npcs', id: 'ex-kira' });
  await conectar('gm');
  assert.deepEqual(sala.logica.banco.docsDe('npcs').map((x) => x.id), ['traidor']);
});

test('sala que já tinha importado tudo antes desta versão não traz os NPCs de novo', async () => {
  const colecoes = { 'mestres/gm/sessoes/s1/npcs': [{ id: 'apagado', nome: 'Apagado pelo mestre', ts: 2 }] };
  const { sala, conectar } = await montar({ colecoes });
  sala.logica.marcarConteudo();
  await conectar('gm');
  assert.equal(sala.logica.banco.docsDe('npcs').length, 0);
});

test('Firestore falha ao trazer os NPCs: o mestre traz na próxima vez, nada se perde', async () => {
  const colecoes = { 'mestres/gm/sessoes/s1/npcs': [{ id: 'n1', nome: 'Rogue', ts: 2 }] };
  const { sala, conectar } = await montar({ colecoes });
  globalThis.fetch = fetchFalso({ jwks: [k.jwk], docs, colecoes, negar: ['mestres/gm/sessoes/s1/npcs'] });
  await conectar('gm');
  assert.equal(sala.logica.banco.docsDe('npcs').length, 0);
  globalThis.fetch = fetchFalso({ jwks: [k.jwk], docs, colecoes });
  await conectar('gm');
  assert.deepEqual(sala.logica.banco.docsDe('npcs').map((x) => x.id), ['n1']);
});

const envelhecer = (ws, ms) => { const at = JSON.parse(ws.att); at.desde -= ms; ws.att = JSON.stringify(at); };

test('conexão que não se identifica cai em 30 segundos; quem entrou fica', async () => {
  const { ctx, sala, conectar, falar } = await montar();
  const p1 = await conectar('p1'), muda = await conectar(), nova = await conectar();
  assert.ok(await ctx.storage.getAlarm() > Date.now(), 'a faxina fica marcada');
  envelhecer(muda, 31e3); envelhecer(p1, 3600e3);
  await ctx.storage.deleteAlarm(); await sala.alarm();
  assert.equal(muda.fechou.codigo, 4001);
  assert.equal(nova.fechou, null);
  assert.equal(p1.fechou, null);
  assert.ok(await ctx.storage.getAlarm() > Date.now(), 'ainda tem uma esperando: marca de novo');
  // a que se identifica a tempo entra normalmente
  await falar(nova, { t: 'oi', token: await token(k, { sub: 'p2' }) });
  assert.equal(nova.recebidas[0].t, 'ok');
  await ctx.storage.deleteAlarm(); await sala.alarm();
  assert.equal(await ctx.storage.getAlarm(), null, 'sem ninguém esperando, a sala dorme');
});

test('conexões paradas não enchem a sala: a mais velha dá lugar e quem é da mesa entra', async () => {
  const { ctx, conectar } = await montar();
  const paradas = [];
  for (let i = 0; i < 320; i++) { paradas.push(await conectar()); envelhecer(paradas.at(-1), 1000 - i); }
  assert.equal(ctx.getWebSockets().length, 50);
  assert.equal(paradas[0].fechou.codigo, 4001);
  assert.equal(paradas.at(-1).fechou, null);
  const p1 = await conectar('p1');
  assert.equal(p1.recebidas[0].t, 'ok');
});

test('a sala cheia conta só quem entrou, e solta quem não renova o login', async () => {
  const { sala, ctx, conectar } = await montar();
  const dentro = [];
  for (let i = 0; i < 300; i++) { const w = await conectar(); w.att = JSON.stringify({ sid: 's1', uid: 'u' + i, mestre: false, conf: Date.now() }); dentro.push(w); }
  const pedir = () => sala.fetch(new Request('https://x/sala/s1', { headers: { Upgrade: 'websocket' } }));
  assert.equal((await pedir()).status, 503);
  const at = JSON.parse(dentro[0].att); at.conf = Date.now() - 66 * 60e3; dentro[0].att = JSON.stringify(at);
  assert.equal((await pedir()).status, 101);
  assert.equal(dentro[0].fechou.codigo, 4001);
  assert.equal(ctx.getWebSockets().length, 300);
});

test('Firestore lento: quem já mandou o "oi" não cai na faxina', async () => {
  const { sala, conectar } = await montar();
  const p1 = await conectar();
  const rapido = globalThis.fetch;
  let soltar; const trava = new Promise((r) => { soltar = r; });
  globalThis.fetch = async (...a) => { if (String(a[0]).includes('/documents/')) await trava; return rapido(...a); };
  const entrando = sala.webSocketMessage(p1, JSON.stringify({ t: 'oi', token: await token(k, { sub: 'p1' }) }));
  await new Promise((r) => setTimeout(r, 20));
  envelhecer(p1, 40e3); await sala.alarm();
  assert.equal(p1.fechou, null);
  soltar(); await entrando;
  assert.equal(p1.recebidas[0].t, 'ok');
});

test('código de convite trocado pelo mestre não abre a sala', async () => {
  const d2 = { ...docs, 'mestres/gm/sessoes/s1': { gm: 'gm', aprovacao: 'automatica', codigo: 'NOVO-2222', codigosAceitos: ['VELH-1111', 'NOVO-2222'] },
    'mestres/gm/sessoes/s1/pedidos/x1': { codigo: 'VELH-1111', ts: 1 }, 'mestres/gm/sessoes/s1/pedidos/x2': { codigo: 'NOVO-2222', ts: 1 } };
  const { conectar } = await montar({ docs: d2 });
  assert.equal((await conectar('x1')).fechou.codigo, 4003);
  assert.equal((await conectar('x2')).recebidas[0].t, 'ok');
});
