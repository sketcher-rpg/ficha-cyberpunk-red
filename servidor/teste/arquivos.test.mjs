import test from 'node:test';
import assert from 'node:assert/strict';
import { ArquivosLogica, bancoNaMemoria, PEDACO, BLOCO, sha256, idDeHashes, parteDe, assinaturaOk, COTA_DIA, FORA_DA_MESA, iniciarLivro, espacoDosLivros, LIVROS_POR_MESTRE } from '../src/arquivos.js';

// um "arquivo" de n pedaços com bytes conhecidos, e o que o site manda pra começar o envio
// cabeca: os primeiros bytes (o começo de um PNG, de um JPEG…)
async function arquivo(tamanho, semente = 1, cabeca = []) {
  const bytes = new Uint8Array(tamanho);
  for (let i = 0; i < tamanho; i++) bytes[i] = (i * 31 + semente) & 255;
  bytes.set(cabeca.slice(0, tamanho));
  const pedacos = [];
  for (let i = 0; i < tamanho; i += PEDACO) pedacos.push(bytes.subarray(i, i + PEDACO));
  const hashes = await Promise.all(pedacos.map((p) => sha256(p)));
  return { bytes, pedacos, hashes, id: await idDeHashes(hashes) };
}
const PNG = [0x89, ...Buffer.from('PNG\r\n\x1a\n')], JPEG = [0xff, 0xd8, 0xff, 0xe0];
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
  const s = nova(), img = await arquivo(2000, 3, PNG), livro = await arquivo(PEDACO + 9, 4);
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
  const s = nova(() => t), a = await arquivo(PEDACO * 2, 5), b = await arquivo(10, 6, [...Buffer.from('GIF89a')]);
  await s.inicio({ id: a.id, hashes: a.hashes, tamanho: a.bytes.length, tipo: 'application/pdf', dono: 'gm' });
  await s.pedaco(a.id, 0, a.pedacos[0]);
  t += 25 * 3600e3;
  await s.inicio({ id: b.id, hashes: b.hashes, tamanho: 10, tipo: 'image/gif', dono: 'u' });
  assert.equal(s.banco.arqPegar(a.id), null);
  assert.deepEqual(s.banco.pedacosTem(a.id), []);
  assert.equal(parteDe(a.id), a.id[0]);
  assert.match(parteDe('legado-AbC123'), /^[0-9a-f]$/);
});

test('imagem: o começo tem que ser de imagem do tipo dito; senão o envio todo sai', async () => {
  const b = (x) => new Uint8Array(typeof x === 'string' ? Buffer.from(x, 'latin1') : x);
  assert.ok(assinaturaOk('image/jpeg', b(JPEG)));
  assert.ok(assinaturaOk('image/png', b(PNG)));
  assert.ok(assinaturaOk('image/gif', b('GIF87a..')) && assinaturaOk('image/gif', b('GIF89a..')));
  assert.ok(assinaturaOk('image/webp', b('RIFF\x10\0\0\0WEBPVP8 ')));
  assert.ok(assinaturaOk('image/avif', b('\0\0\0\x1cftypavif\0\0\0\0avifmif1')));
  assert.ok(assinaturaOk('image/avif', b('\0\0\0\x20ftypmif1\0\0\0\0mif1miafavif')), 'avif entre as marcas compatíveis');
  assert.ok(!assinaturaOk('image/avif', b('\0\0\0\x18ftypheic\0\0\0\0mif1heic')), 'HEIC não é AVIF');
  assert.ok(!assinaturaOk('image/jpeg', b(PNG)), 'PNG dizendo ser JPEG');
  assert.ok(!assinaturaOk('image/png', b('<svg xmlns="http://www.w3.org/2000/svg">')));
  assert.ok(!assinaturaOk('image/webp', b('RIFF\x10\0\0\0WAVEfmt ')));
  assert.ok(!assinaturaOk('text/html', b('<html>')));
  assert.ok(assinaturaOk('application/pdf', b('qualquer coisa')), 'o livro não é conferido');
  const s = nova(), html = await arquivo(500, 2, [...Buffer.from('<html><script>')]), ok = await arquivo(PEDACO + 50, 2, JPEG);
  await s.inicio({ id: html.id, hashes: html.hashes, tamanho: 500, tipo: 'image/jpeg', dono: 'u' });
  assert.deepEqual(await s.pedaco(html.id, 0, html.pedacos[0]), { erro: 'tipo' });
  assert.equal(s.banco.arqPegar(html.id), null, 'o envio sai na hora');
  await s.inicio({ id: ok.id, hashes: ok.hashes, tamanho: ok.bytes.length, tipo: 'image/jpeg', dono: 'u' });
  assert.deepEqual(await s.pedaco(ok.id, 1, ok.pedacos[1]), { completo: false }, 'só o primeiro pedaço é conferido');
  assert.deepEqual(await s.pedaco(ok.id, 0, ok.pedacos[0]), { completo: true });
});

test('cota do dia por conta: quantas imagens e quantos bytes; vira no dia seguinte', () => {
  let t = 5 * 864e5 + 1000;
  const s = nova(() => t);
  for (let i = 0; i < COTA_DIA.n; i++) assert.ok(s.gastar('u', 10));
  assert.equal(s.gastar('u', 10), false, `passou de ${COTA_DIA.n} imagens`);
  assert.ok(s.gastar('outra', 10), 'a cota é de cada conta');
  t += 864e5;
  assert.ok(s.gastar('u', COTA_DIA.bytes), 'outro dia, cota nova');
  assert.equal(s.gastar('u', 1), false, 'passou dos bytes do dia');
  assert.equal(s.gastar('nova', 0), false, 'tamanho tem que ser de verdade');
});

test('gasta cota só imagem nova: a que já existe ou o envio retomado não contam', async () => {
  const s = nova(), a = await arquivo(100, 1, JPEG);
  assert.ok(s.gastaCota(a.id, 'u'));
  await s.inicio({ id: a.id, hashes: a.hashes, tamanho: 100, tipo: 'image/jpeg', dono: 'u' });
  assert.equal(s.gastaCota(a.id, 'u'), false, 'retomando o próprio envio');
  assert.ok(s.gastaCota(a.id, 'v'), 'outra pessoa, envio ainda no meio');
  await s.pedaco(a.id, 0, a.pedacos[0]);
  assert.equal(s.gastaCota(a.id, 'v'), false, 'completo: não ocupa mais espaço');
});

test('fotos de fora da mesa: ficam as últimas; excluir conta tira a linha', () => {
  const s = nova();
  assert.deepEqual(s.foraDaMesa('u', 'a'), []);
  assert.deepEqual(s.foraDaMesa('u', 'b'), []);
  assert.deepEqual(s.foraDaMesa('u', 'c'), []);
  assert.deepEqual(s.foraDaMesa('u', 'a'), [], 'a mesma de novo só vai pro fim');
  assert.deepEqual(s.foraDaMesa('u', 'd'), ['b'], `ficam as últimas ${FORA_DA_MESA.guarda}`);
  assert.ok(s.gastar('u', 10));
  assert.deepEqual(s.apagarConta('u'), ['c', 'a', 'd']);
  assert.equal(s.banco.contaPegar('u'), null);
});

// um envio só com os hashes (não precisa dos bytes pra reservar o espaço)
async function envioDe(mb, semente) {
  const hashes = await Promise.all(Array.from({ length: mb }, (_, i) => sha256(`${semente}-${i}`)));
  return { id: await idDeHashes(hashes), hashes, tamanho: mb * PEDACO, tipo: 'application/pdf' };
}

test('limite de livros: 1 GB por mestre, somando as sessões; passou, não entra e nada do que já estava sai', async () => {
  let t = 1000;
  const partes = [nova(() => t), nova(() => t)], ini = (n, envio, dono) => iniciarLivro({ arq: partes[n], partes, uid: dono.split(':')[0], dono, envio });
  const a = await envioDe(300, 'a'), b = await envioDe(300, 'b'), c = await envioDe(300, 'c'), d = await envioDe(124, 'd'), e = await envioDe(1, 'e');
  assert.equal(LIVROS_POR_MESTRE, 1024 * PEDACO);
  assert.ok((await ini(0, a, 'gm:s1:a')).falta); assert.ok((await ini(1, b, 'gm:s2:b')).falta); assert.ok((await ini(0, c, 'gm:s1:c')).falta);
  assert.ok((await ini(1, d, 'gm:s1:d')).falta, 'cabe até o último byte');
  assert.deepEqual(await ini(0, e, 'gm:s1:e'), { erro: 'espaco', usado: LIVROS_POR_MESTRE, limite: LIVROS_POR_MESTRE });
  assert.equal(partes[0].banco.arqPegar(e.id), null, 'o recusado não fica');
  assert.equal(await espacoDosLivros(partes, 'gm'), LIVROS_POR_MESTRE);
  assert.ok((await ini(0, a, 'gm:s1:a')).falta, 'retomar o que já tinha começado continua valendo');
  assert.ok((await ini(0, a, 'gm:s3:a')).falta, 'o mesmo PDF em outra sessão conta uma vez');
  assert.ok((await ini(0, e, 'outro:s9:e')).falta, 'o limite é de cada mestre');
  assert.equal(await espacoDosLivros(partes, 'gm2'), 0);
  // tirou um livro: abre espaço
  partes[1].soltar(d.id, 'gm:s1:d');
  assert.ok((await ini(0, e, 'gm:s1:e')).falta);
  // envio que parou há mais de um dia não segura o espaço
  t += 25 * 3600e3;
  assert.equal(await espacoDosLivros(partes, 'gm'), 0);
});

test('limite de livros: quem já passava fica com o que tem; dois envios ao mesmo tempo não passam juntos', async () => {
  const s = nova(), dois = await arquivo(PEDACO * 2), um = await arquivo(PEDACO, 5), x = await arquivo(PEDACO, 6), y = await arquivo(PEDACO, 7);
  const envio = (a) => ({ id: a.id, hashes: a.hashes, tamanho: a.bytes.length, tipo: 'application/pdf' });
  const ini = (a, dono, limite) => iniciarLivro({ arq: s, partes: [s], uid: 'gm', dono, envio: envio(a), limite });
  await ini(dois, 'gm:s1:l'); for (const i of [0, 1]) await s.pedaco(dois.id, i, dois.pedacos[i]);
  assert.equal((await ini(um, 'gm:s1:um', PEDACO)).erro, 'espaco');
  assert.deepEqual(await ini(dois, 'gm:s2:l', PEDACO), { falta: [] }, 'o livro que já é dele vai pra outra sessão');
  assert.ok(s.ler(dois.id, 0), 'o que já estava continua');
  const r = await Promise.all([ini(x, 'gm:s1:x', PEDACO * 3), ini(y, 'gm:s1:y', PEDACO * 3)]);
  assert.ok(r.some((z) => z.erro === 'espaco'));
  assert.ok(await espacoDosLivros([s], 'gm') <= PEDACO * 3);
});
