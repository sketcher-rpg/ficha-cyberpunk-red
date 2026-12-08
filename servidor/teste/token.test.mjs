import test from 'node:test';
import assert from 'node:assert/strict';
import { verificarToken } from '../src/token.js';
import { gerarChaves, token, fetchFalso } from './apoio.mjs';

const k1 = await gerarChaves('k1'), outra = await gerarChaves('k1');
const ok = (t, op = {}) => verificarToken(t, 'ficha-cpr', { chaves: [k1.jwk], ...op });
const falha = (t, op) => assert.rejects(ok(t, op), /token/);

test('token válido devolve o uid', async () => {
  assert.equal(await ok(await token(k1, { sub: 'abc123' })), 'abc123');
});

test('busca as chaves do Google e guarda', async () => {
  const f = fetchFalso({ jwks: [k1.jwk] });
  const t = await token(k1, { sub: 'u1' });
  assert.equal(await verificarToken(t, 'ficha-cpr', { buscar: f }), 'u1');
  assert.equal(await verificarToken(t, 'ficha-cpr', { buscar: f }), 'u1');
  assert.equal(f.pedidos.length, 1);
});

test('recusa assinatura errada, outro projeto, vencido e lixo', async () => {
  await falha(await token(outra, {}));
  await falha(await token(k1, { aud: 'outro-projeto' }));
  await falha(await token(k1, { iss: 'https://securetoken.google.com/outro' }));
  await falha(await token(k1, { exp: Math.floor(Date.now() / 1000) - 5 }));
  await falha(await token(k1, { iat: Math.floor(Date.now() / 1000) + 3600 }));
  await falha(await token(k1, { sub: '' }));
  await falha(await token(k1, {}, { alg: 'none' }));
  await falha(await token(k1, {}, { kid: 'desconhecida' }));
  await falha('fake:p1');
  await falha('');
  await falha(undefined);
  const t = await token(k1, { sub: 'p1' }), [a, , c] = t.split('.');
  await falha(a + '.' + Buffer.from(JSON.stringify({ sub: 'gm', aud: 'ficha-cpr' })).toString('base64url') + '.' + c);
});
