// Testar o Sketcher no PC. Baixe uma vez so: a cada abertura ele pega do GitHub a lista de rascunhos e a versao mais nova.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile, writeFile, rm, mkdir, cp, readdir } from 'node:fs/promises';
import { execFileSync, spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = 'sketcher-rpg/ficha-cyberpunk-red';
const aqui = path.dirname(fileURLToPath(import.meta.url));
const RAMOS = path.join(aqui, 'ramos'); // pasta de passagem, apagada a cada abertura
const rl = createInterface({ input: process.stdin });
const linhas = rl[Symbol.asyncIterator]();
const perguntar = async (t) => { process.stdout.write(t); const { value, done } = await linhas.next(); if (done) process.exit(0); return String(value ?? '').trim(); };

async function escolher() {
  let lista = [];
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/pulls?state=open&sort=updated&direction=desc&per_page=20`, { headers: { 'User-Agent': 'sketcher-teste', Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error('o GitHub respondeu ' + r.status);
    lista = (await r.json()).filter((p) => p.head?.repo?.full_name === REPO)
      .map((p) => ({ ramo: p.head.ref, nome: p.title, quando: new Date(p.updated_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) }));
  } catch (e) { console.log(`Nao deu pra ler a lista de rascunhos (${e.message}). Da pra digitar o nome do ramo.\n`); }
  lista.push({ ramo: 'main', nome: 'O que esta no site hoje' });
  console.log('Rascunhos no GitHub agora:\n');
  lista.forEach((x, i) => console.log(`  ${i + 1}. ${x.nome}  (${x.ramo}${x.quando ? ', mexido em ' + x.quando : ''})`));
  for (;;) {
    const t = await perguntar('\nDigite o numero (ou o nome do ramo) e aperte Enter [1]: ') || '1';
    if (/^\d+$/.test(t)) { if (lista[t - 1]) return lista[t - 1].ramo; } else if (/^[\w][\w./-]*$/.test(t) && !t.includes('..')) return t;
    console.log('Nao achei essa opcao.');
  }
}

async function baixar(ramo) {
  console.log(`\nBaixando a versao mais nova de ${ramo}...`);
  const r = await fetch(`https://codeload.github.com/${REPO}/tar.gz/refs/heads/${ramo}`);
  if (!r.ok) throw new Error(`O GitHub respondeu ${r.status}. O ramo pode ja ter sido juntado ou apagado.`);
  const pasta = path.join(RAMOS, ramo.replace(/[^\w.-]/g, '_'));
  await rm(pasta, { recursive: true, force: true });
  await mkdir(pasta, { recursive: true });
  await writeFile(path.join(pasta, 'ramo.tgz'), Buffer.from(await r.arrayBuffer()));
  execFileSync('tar', ['-xzf', 'ramo.tgz', '--strip-components=1'], { cwd: pasta, stdio: 'inherit' });
  console.log('Montando o site...');
  execFileSync(process.execPath, ['tools/build.mjs'], { cwd: pasta, stdio: 'inherit' });
  return pasta;
}

// Troca o Firebase por um de mentira, com uma sessao de exemplo que fica so neste PC
async function comExemplo(pasta) {
  const para = path.join(pasta, 'exemplo');
  await rm(para, { recursive: true, force: true });
  await cp(path.join(pasta, 'montado'), para, { recursive: true });
  await rm(path.join(para, 'sw.js'), { force: true });
  const ler = (p) => readFile(path.join(para, p), 'utf8');
  const trocar = (s, a, b, oque) => { if (!(a instanceof RegExp ? a.test(s) : s.includes(a))) throw new Error(`o exemplo nao encaixa mais neste ramo (${oque}). Avise o Claude e abra sem o exemplo.`); return s.replace(a, b); };
  const nomes = (await readdir(path.join(para, 'site'))).filter((f) => f.endsWith('.js'));
  for (const p of ['index.html', 'fb.js', ...nomes.map((f) => 'site/' + f)]) {
    let t = (await ler(p)).replace(/window\.claude\b/g, 'window.__skClaude').replace(/(?<![\w.$])claude\.use\(/g, 'window.__skClaude.use(');
    if (p === 'fb.js') t = trocar(t, /`https:\/\/www\.gstatic\.com\/firebasejs\/\$\{V\}\/[\w-]+\.js`/g, () => "'./firebase-falso.js'", 'fb.js');
    if (p === 'index.html') {
      t = trocar(t, '<head>', () => '<head>\n<script src="copia-dados.js"></script>\n<script src="copia-inicio.js"></script>', 'head');
      t = t.replace(/<script>if\("serviceWorker" in navigator.*?<\/script>\n/, '').replace('setTimeout(checar, 20000); setInterval(checar, 120000);', 'return;');
      // a protecao do site so roda <script> conhecido; os que mudaram aqui em cima entram na lista
      const novos = [...t.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
      t = t.replace("; script-src 'self'", () => `; script-src 'self' ${novos.join(' ')}`);
    }
    await writeFile(path.join(para, p), t);
  }
  let f = await readFile(path.join(pasta, 'tests', 'fake_firebase.js'), 'utf8');
  f = trocar(f, '(location.hash.match(/u=(\\w+)/) || [])[1] || null', () => 'window.__copiaQuem', 'usuario');
  f = trocar(f, '|| /login=1/.test(location.hash) }', () => '|| true }', 'login');
  await writeFile(path.join(para, 'firebase-falso.js'), f);
  await writeFile(path.join(para, 'copia-dados.js'), 'window.__copiaDados=' + (await readFile(path.join(aqui, 'exemplo', 'semente.json'), 'utf8')).replaceAll('</', '<\\/') + ';');
  await writeFile(path.join(para, 'copia-inicio.js'), await readFile(path.join(aqui, 'exemplo', 'inicio.js'), 'utf8'));
  await writeFile(path.join(para, 'firebase-config.js'), "window.FIREBASE_CONFIG = { apiKey: 'copia', projectId: 'copia' };\n");
  return para;
}

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.wasm': 'application/wasm' };
// Guarda o site na memoria e apaga a pasta baixada: nao sobra nada no PC, mesmo fechando a janela no X
async function guardar(raiz) {
  const m = new Map();
  for (const e of await readdir(raiz, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const f = path.join(e.parentPath ?? e.path, e.name);
    m.set(path.relative(raiz, f).split(path.sep).join('/'), await readFile(f));
  }
  await rm(RAMOS, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => console.log('A pasta "ramos" nao apagou agora; ela sai na proxima vez que voce abrir.'));
  return m;
}
function servir(site, porta) {
  const limite = porta + 200;
  return new Promise((ok, falhou) => {
  const srv = createServer(async (q, s) => {
    try {
      let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const corpo = site.get(p.slice(1));
      if (!corpo) throw 0;
      s.writeHead(200, { 'Content-Type': TIPOS[path.extname(p).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      s.end(corpo);
    } catch { s.writeHead(404); s.end('Nao achei'); }
  });
  srv.on('error', (e) => { if (e.code === 'EADDRINUSE' && porta < limite) srv.listen(++porta, '127.0.0.1'); else falhou(e); });
  srv.on('listening', () => {
    const url = `http://localhost:${porta}/`;
    console.log(`\nPronto: ${url}\nDeixe esta janela aberta enquanto usa.`);
    if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' });
    ok();
  });
  srv.listen(porta, '127.0.0.1');
  });
}

// Depois de abrir um ramo, volta pra lista ja pronta pro proximo. Os que ja abriram continuam no ar ate fechar a janela.
for (let vez = 0; ; vez++) {
  try {
    if (vez) console.log('\n----------------------------------------\nQuer abrir outro? Escolha aqui embaixo. Pra sair, feche esta janela.\n');
    const ramo = await escolher();
    console.log('\nComo abrir?\n  1. Com a sessao de exemplo, sem login\n  2. Como no site, com o seu login (no PC as sessoes podem nao carregar)');
    const exemplo = (await perguntar('\nDigite 1 ou 2 e aperte Enter [1]: ')) !== '2';
    await rm(RAMOS, { recursive: true, force: true });
    const pasta = await baixar(ramo);
    await servir(await guardar(exemplo ? await comExemplo(pasta) : path.join(pasta, 'montado')), exemplo ? 8091 : 8080);
  } catch (e) { console.log('\nNao deu certo: ' + e.message); }
}
