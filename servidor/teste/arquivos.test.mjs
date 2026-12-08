import test from 'node:test';
import assert from 'node:assert/strict';
import { ArquivosLogica, bancoNaMemoria, PEDACO, BLOCO, sha256, idDeHashes, parteDe } from '../src/arquivos.js';

// um "arquivo" de n pedaços com bytes conhecidos, e o que o site manda pra começar o envio
async function arquivo(tamanho, semente = 1) {
  const bytes = new Uint8Array(tamanho);
  for (let i = 0; i < tamanho; i++) bytes[i] = (i * 31 + semente) & 255;
  const pedacos = [];
  for (let i = 0; i < tamanho; i += PEDACO) pedacos.push(bytes.subarray(i, i + PEDACO));
  const hashes = await Promise.all(pedacos.map((p) => sha256(p)));
  return { bytes, pedacos, hashes, id: await idDeHashes(hashes) };
}
const nova = (agora = () => 1000) => new ArquivosLogica({ banco: bancoNaMemoria(), agora });

test('livro: começa, recebe os pedaços conferidos e lê em blocos de 8 MB', async () => {
  const s = nova(), a = await arquivo(PEDACO * 9 + 123);
  assert.deepEqual(await s.inicio({ id: a.id, hashes: a.hashes, tamanho: a.bytes.length, tipo: 'application/pdf', dono: 'gm:s1:red' }), { falta: [...Array(10).keys()] });
  assert.equal(s.ler(a.id, 0), null, 'incompleto não sai');
  for (let i = 0; i < 10; i++) assert.deepEqual(await s.pedaco(a.id, i, a.pedacos[i]), { completo: i === 9 });
  const b0 = s.ler(a.id, 0), b1 = s.ler(a.id, 1);
  assert.equal(b0.blocos, 2); assert.equal(b0.bytes.length, BLOCO * PEDACO); assert.equal(b1.bytes.length, PEDACO + 123);
  assert.deepEqual(Buffer.concat([b0.bytes, b1.bytes]), Buffer.from(a.bytes));
  assert.equal(s.ler(a.id, 2), null);
  assert.deepEqual(s.info(a.id), { tipo: 'application/pdf', tamanho: a.bytes.length, n: 10 });
});

test('o mesmo arquivo de novo: nada a enviar (guardado uma vez), e ganha mais um dono', async () => {
  const s = nova(), a = await arquivo(PEDACO + 5);
  await s.inicio({ id: a.id, hashes: a.hashes, tamanho: a.bytes.length, tipo: 'application/pdf', dono: 'gm:s1:red' });
  await s.pedaco(a.id, 0, a.pedacos[0]);
  assert.deepEqual(await s.inicio({ id: a.id, hashes: a.hashes, tamanho: a.bytes.length, tipo: 'application/pdf', dono: 'gm:s1:red' }), { falta: [1] }, 'retoma de onde parou');
  await s.pedaco(a.id, 1, a.pedacos[1]);
  assert.deepEqual(await s.inicio({ id: a.id, hashes: a.hashes, tamanho: a.bytes.length, tipo: 'application/pdf', dono: 'outro:s9:red' }), { falta: [] });
  assert.equal(s.soltar(a.id, 'gm:s1:red'), false, 'outra sessão ainda usa');
  assert.ok(s.ler(a.id, 0));
  assert.equal(s.soltar(a.id, 'outro:s9:red'), true);
  assert.equal(s.ler(a.id, 0), null, 'sem dono, sai');
});

test('ninguém põe outro conteúdo no id de um arquivo', async () => {
  const s = nova(), a = await arquivo(PEDACO * 2), b = await arquivo(PEDACO * 2, 7);
  assert.deepEqual(await s.inicio({ id: a.id, hashes: b.hashes, tamanho: a.bytes.length, tipo: 'application/pdf', dono: 'x' }), { erro: 'id' });
  await s.inicio({ id: a.id, hashes: a.hashes, tamanho: a.bytes.length, tipo: 'application/pdf', dono: 'x' });
  assert.deepEqual(await s.pedaco(a.id, 0, b.pedacos[0]), { erro: 'pedaco' });
  assert.deepEqual(await s.pedaco(a.id, 1, a.pedacos[0].subarray(0, 10)), { erro: 'pedaco' });
  assert.deepEqual(await s.pedaco(a.id, 5, a.pedacos[0]), { erro: 'nao-existe' });
});

test('formato: tipo, tamanho e limites', async () => {
  const s = nova(), a = await arquivo(PEDACO + 1);
  const ini = (x) => s.inicio({ id: a.id, hashes: a.hashes, tamanho: a.bytes.length, tipo: 'application/pdf', dono: 'gm', ...x });
  assert.equal((await ini({ tipo: 'text/html' })).erro, 'formato');
  assert.equal((await ini({ tamanho: PEDACO })).erro, 'formato', 'tamanho não bate com a quantidade de pedaços');
  assert.equal((await ini({ tamanho: PEDACO * 3 })).erro, 'formato');
  assert.equal((await ini({ id: 'xyz' })).erro, 'formato');
  assert.equal((await ini({ hashes: ['abc'] })).erro, 'formato');
  assert.equal((await ini({ dono: '' })).erro, 'formato');
  const img = await arquivo(PEDACO * 5);
  assert.equal((await s.inicio({ id: img.id, hashes: img.hashes, tamanho: img.bytes.length, tipo: 'image/jpeg', dono: 'u' })).erro, 'formato', 'imagem até 4 MB');
});

test('imagem antiga do Firestore e excluir conta', async () => {
  const s = nova(), img = await arquivo(2000, 3), livro = await arquivo(PEDACO + 9, 4);
  await s.inicio({ id: img.id, hashes: img.hashes, tamanho: 2000, tipo: 'image/png', dono: 'p1' });
  await s.pedaco(img.id, 0, img.pedacos[0]);
  await s.inicio({ id: livro.id, hashes: livro.hashes, tamanho: livro.bytes.length, tipo: 'application/pdf', dono: 'p1:s1:red' });
  await s.inicio({ id: livro.id, hashes: livro.hashes, tamanho: livro.bytes.length, tipo: 'application/pdf', dono: 'p10:s1:red' });
  assert.equal(s.guardarLegado('AbC123', 'image/jpeg', new Uint8Array([1, 2, 3])), 'legado-AbC123');
  assert.deepEqual([...s.ler('legado-AbC123', null).bytes], [1, 2, 3]);
  assert.equal(s.guardarLegado('x', 'application/pdf', new Uint8Array([1])), null, 'legado só imagem');
  assert.equal(s.apagarDono('p1'), 1, 'a imagem do p1 sai; o livro fica (p10 também usa)');
  assert.equal(s.ler(img.id, null), null);
  assert.ok(s.banco.arqPegar(livro.id));
  assert.deepEqual(s.banco.donosDe(livro.id), ['p10:s1:red'], 'p10 não é confundido com p1');
  assert.ok(s.ler('legado-AbC123', null), 'imagem antiga não é de ninguém');
});

test('envio que parou no meio sai depois de um dia; parte de cada id', async () => {
  let t = 1000;
  const s = nova(() => t), a = await arquivo(PEDACO * 2, 5), b = await arquivo(10, 6);
  await s.inicio({ id: a.id, hashes: a.hashes, tamanho: a.bytes.length, tipo: 'application/pdf', dono: 'gm' });
  await s.pedaco(a.id, 0, a.pedacos[0]);
  t += 25 * 3600e3;
  await s.inicio({ id: b.id, hashes: b.hashes, tamanho: 10, tipo: 'image/gif', dono: 'u' });
  assert.equal(s.banco.arqPegar(a.id), null);
  assert.deepEqual(s.banco.pedacosTem(a.id), []);
  assert.equal(parteDe(a.id), a.id[0]);
  assert.match(parteDe('legado-AbC123'), /^[0-9a-f]$/);
});
