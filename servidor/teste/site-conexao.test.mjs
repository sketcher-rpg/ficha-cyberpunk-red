// O lado do site (src/scripts/comunidade/sala-ao-vivo.js) na hora de conectar: o login vai junto com o pedido, e com o
// servidor de antes dessa mudança (que não responde o protocolo) a tentativa seguinte vai do jeito antigo
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SALA = fs.readFileSync(new URL('../../src/scripts/comunidade/sala-ao-vivo.js', import.meta.url), 'utf8');
const passo = () => new Promise((r) => setImmediate(r));

function site(aceita, token = async () => 'aaa.bbb.ccc') {
  const abertas = [], esperas = [];
  class WebSocket {
    constructor(url, protocolos) { Object.assign(this, { url, protocolos, readyState: 0, enviadas: [] }); abertas.push(this); }
    responder() { if (aceita(this)) { this.readyState = 1; this.onopen(); } else this.cair(); }
    cair() { this.readyState = 3; this.onclose({ code: 1006 }); }
    send(t) { this.enviadas.push(JSON.parse(t)); }
    close() { this.readyState = 3; }
  }
  const g = { window: { FIREBASE_CONFIG: { salaUrl: 'wss://sala.test' } }, WebSocket, S: { user: { token }, d: {}, carregou: new Set() }, document: { addEventListener() {} },
    addEventListener() {}, mudou() {}, laserChegou() {}, CHAT_LIM: 50, setInterval: () => 0, clearInterval() {},
    setTimeout: (f, ms) => { const t = { f, ms }; esperas.push(t); return t; }, clearTimeout: (t) => { const i = esperas.indexOf(t); if (i >= 0) esperas.splice(i, 1); } };
  const sala = new Function(...Object.keys(g), SALA + ';return salaAoVivo;')(...Object.values(g));
  return { sala, abertas, passar: async () => { for (const t of esperas.splice(0)) t.f(); await passo(); } };
}

test('servidor novo: conecta de primeira com o login junto', async () => {
  const { sala, abertas } = site((w) => !!w.protocolos);
  sala.entrar('s1'); sala.doc('s1', 'fichas', 'p1').onSnapshot(() => {}); // dois usos ao mesmo tempo: uma conexão só
  await passo();
  assert.equal(abertas.length, 1);
  assert.equal(abertas[0].url, 'wss://sala.test/sala/s1');
  assert.deepEqual(abertas[0].protocolos, ['sketcher', 'login.aaa.bbb.ccc']);
  abertas[0].responder(); await passo();
  assert.deepEqual(abertas[0].enviadas, [{ t: 'oi', token: 'aaa.bbb.ccc' }]);
});

test('servidor antigo: a segunda tentativa vai sem o login junto, e a próxima conexão volta ao jeito novo', async () => {
  const { sala, abertas, passar } = site((w) => !w.protocolos);
  sala.entrar('s1'); await passo();
  abertas[0].responder(); await passar();
  assert.equal(abertas.length, 2); assert.equal(abertas[1].protocolos, undefined);
  abertas[1].responder(); await passo();
  assert.equal(abertas[1].enviadas[0].t, 'oi');
  abertas[1].cair(); await passar();
  assert.deepEqual(abertas[2].protocolos, ['sketcher', 'login.aaa.bbb.ccc']);
});

test('sem o token do login não conecta: tenta de novo depois', async () => {
  let tk = null;
  const { sala, abertas, passar } = site(() => true, async () => tk);
  sala.entrar('s1'); await passo();
  assert.equal(abertas.length, 0);
  tk = 'a.b.c'; await passar();
  assert.equal(abertas.length, 1);
  sala.sair(); await passar();
  assert.equal(abertas.length, 1); // saiu da sala: não volta
});
