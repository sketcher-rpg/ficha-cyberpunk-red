// Build do site: monta o index.html a partir de src/ e copia os arquivos de src/publico/.
// O CSS e o JavaScript grandes saem do index.html pra arquivos próprios em site/ (nome com a impressão
// digital do conteúdo: o navegador guarda e só baixa de novo o que mudou). Os pequenos do <head>, que
// precisam rodar antes de a página aparecer (modo escuro, RPG escolhido), ficam no index.html.
//
//   node tools/build.mjs              gera o site em montado/ (fora do git: quem publica é a ação Publicar, que monta na hora)
//   node tools/build.mjs --conferir   não grava nada: falha se o site não monta, se tem CSS sem barreira ou se o site
//                                     gerado voltou pra raiz do repositório
//   node tools/build.mjs --saida DIR  gera em outra pasta
//
// O JS e o CSS saem sem comentários e sem espaços (tools/enxugar.mjs, com o esbuild do package.json): rode `npm ci` uma vez.
// Sem ele o site monta igual, só mais pesado, com um aviso.
//
// Diretivas usadas em src/pagina.html (e dentro dos arquivos incluídos):
//   {{> caminho}}          conteúdo do arquivo src/caminho, como está
//   {{base64 caminho}}     o arquivo em base64 (imagens embutidas no CSS)
//   {{arquivo caminho}}    copia pra site/ (fontes) e vira o nome do arquivo lá, com a impressão digital
//   {{svg caminho}}        o SVG enxuto como data: URL (ícones do artista, ver tools/svg.mjs)
//   <style>{{> a.css}}…</style>   cada arquivo vai pra camada dele (@layer) e as telas ganham @scope (tools/camadas.mjs).
//                          Sai em duas versões, com e sem @scope (navegador sem @scope descarta o bloco inteiro);
//                          o <head> escolhe a certa na hora de carregar.
//   __CSP__                a lista do que pode rodar na página (tools/csp.mjs)
//   __CPR_BUILD__          vira a impressão digital desta versão (avisa quem está com a página velha aberta)

import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { ORDEM, partirEmCamadas, escopar } from './camadas.mjs';
import { svgEnxuto, urlSvg } from './svg.mjs';
import { conferirBarreiras } from './barreiras.mjs';
import { enxugar } from './enxugar.mjs';
import { csp } from './csp.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(RAIZ, 'src');
const PUBLICO = join(SRC, 'publico');
const args = process.argv.slice(2);
const conferir = args.includes('--conferir');
const MONTADO = join(RAIZ, 'montado');
const saida = args.includes('--saida') ? resolve(args[args.indexOf('--saida') + 1])
  : conferir ? mkdtempSync(join(tmpdir(), 'sketcher-')) : MONTADO;

const usados = new Set();
const COPIAS = {}; // arquivos que vão como estão pra site/ ({{arquivo …}})
function ler(caminho, binario = false) {
  const p = join(SRC, caminho);
  if (!existsSync(p)) throw new Error(`arquivo incluído não existe: src/${caminho}`);
  usados.add(caminho);
  return binario ? readFileSync(p) : readFileSync(p, 'utf8');
}

function expandir(texto, pilha = []) {
  const comInclusoes = texto.replace(/\{\{> ([^}]+)\}\}/g, (_, caminho) => {
    if (pilha.includes(caminho)) throw new Error(`inclusão circular: ${[...pilha, caminho].join(' → ')}`);
    return expandir(ler(caminho), [...pilha, caminho]);
  });
  return comInclusoes.replace(/\{\{base64 ([^}]+)\}\}/g, (_, caminho) => ler(caminho, true).toString('base64'))
    .replace(/\{\{arquivo ([^}]+)\}\}/g, (_, caminho) => {
      const dados = ler(caminho, true), ext = extname(caminho);
      const nome = `${basename(caminho, ext)}-${createHash('sha1').update(dados).digest('hex').slice(0, 10)}${ext}`;
      COPIAS[`site/${nome}`] = dados;
      return nome;
    })
    .replace(/\{\{svg ([^}]+)\}\}/g, (_, caminho) => {
      try { return urlSvg(svgEnxuto(ler(caminho))); } catch (e) { throw new Error(`src/${caminho}: ${e.message}`); }
    });
}

// ---------- monta a página ----------
// os <style> do pagina.html (só com inclusões de CSS) viram CSS em camadas, nas versões com e sem @scope
const blocosCss = [];
let pagina = ler('pagina.html').replace(/<style>((?:\{\{> [^}]+\}\})+)<\/style>/g, (_, incl) => {
  blocosCss.push([...incl.matchAll(/\{\{> ([^}]+)\}\}/g)].map((m) => m[1]));
  return `__ESTILOS_${blocosCss.length - 1}__`;
});
let comScope = 0;
const faltaFora = [], trechosArq = {};
const cssBloco = { com: [], sem: [] };
blocosCss.forEach((arqs, k) => {
  for (const v of ['com', 'sem']) {
    let css = k === 0 ? `@layer ${ORDEM.join(',')};` : '';
    for (const arq of arqs) {
      for (const [camada, trecho] of partirEmCamadas(arq, expandir(ler(arq)))) {
        let t = trecho;
        if (v === 'com') { trechosArq[arq] = (trechosArq[arq] || 0) + 1; const [e, n, falta] = escopar(arq, trecho); t = e; comScope += n; faltaFora.push(...falta.map((x) => arq + ' ' + x)); }
        css += `@layer ${camada}{${t}\n}`;
      }
    }
    cssBloco[v].push(css);
  }
});
// regra de FORA_DO_SCOPE tem que existir em algum trecho do arquivo (escopar avisa em cada trecho que não tem)
{ const cont = {}; for (const x of faltaFora) cont[x] = (cont[x] || 0) + 1;
  const nunca = Object.entries(cont).filter(([x, k]) => k === trechosArq[x.split(' ')[0]]).map(([x]) => x);
  if (nunca.length) throw new Error('FORA_DO_SCOPE não achou a regra: ' + nunca.join(', ')); }
const estiloCom = (css, v) => `<style data-escopo="${v}">${css}</style>`;
pagina = pagina.replace(/__ESTILOS_(\d+)__/g, (_, k) => estiloCom(cssBloco.com[k], 'com') + estiloCom(cssBloco.sem[k], 'sem'));
let html = expandir(pagina);

const impressao = createHash('sha1').update(html, 'utf8').digest('hex').slice(0, 12);
html = html.replaceAll('__CPR_BUILD__', impressao);

// ---------- conferências ----------
const sobras = html.match(/\{\{(?:>|base64|arquivo|svg) [^}]+\}\}/);
if (sobras) throw new Error(`diretiva não resolvida: ${sobras[0]}`);
for (const [, attrs, codigo] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
  if (/\bsrc=/.test(attrs) || /type="module"/.test(attrs) || !codigo.trim()) continue;
  try { new vm.Script(codigo, { filename: 'index.html' }); } catch (e) { throw new Error(`erro de sintaxe num <script>: ${e.message}\n${codigo.slice(0, 200)}`); }
}
JSON.parse(readFileSync(join(SRC, 'sistemas/cpr/ficha/campos.json'), 'utf8'));

// arquivos de src/ que ninguém inclui (fora de publico/) — provavelmente esquecidos
const todos = [];
(function andar(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { if (p !== PUBLICO) andar(p); } else todos.push(relative(SRC, p).split('\\').join('/'));
  }
})(SRC);
const soltos = todos.filter((p) => !usados.has(p) && p !== 'pagina.html' && !p.endsWith('.md'));
if (soltos.length) console.warn('aviso: arquivos em src/ que o build não usa:\n  ' + soltos.join('\n  '));

// ---------- CSS e JS grandes viram arquivos em site/ ----------
const ARQUIVOS = {};
const PEQUENO = 2000; // até isso fica no index.html
let n = 0;
const nomeDe = (original, base, ext) => {
  const codigo = enxugar(original, ext);
  const h = createHash('sha1').update(codigo, 'utf8').digest('hex').slice(0, 10);
  const nome = `site/${String(++n).padStart(2, '0')}-${base}-${h}.${ext}`;
  ARQUIVOS[nome] = codigo;
  return nome;
};
html = html.replace(/<style([^>]*)>([\s\S]*?)<\/style>/g, (todo, attrs, codigo) =>
  (codigo.length <= PEQUENO && !/data-escopo/.test(attrs) ? todo
    : `<link rel="stylesheet"${attrs} href="${nomeDe(codigo, 'estilos' + (/data-escopo="sem"/.test(attrs) ? '-sem-scope' : ''), 'css')}">`));
// cada par (com @scope, sem @scope) vira uma escolha feita no <head>: o navegador sem @scope pega a versão sem
html = html.replace(/<link rel="stylesheet" data-escopo="com"([^>]*)>(?:\s*)<link rel="stylesheet" data-escopo="sem"([^>]*)>/g, (_, com, sem) => {
  const a = `<link rel="stylesheet"${com}>`, b = `<link rel="stylesheet"${sem}>`;
  return `<script>document.write(window.__skSemScope?'${b}':'${a}')</script><noscript>${a}</noscript>`;
});
if (/data-escopo/.test(html)) throw new Error('sobrou CSS com/sem @scope sem par');
// a arte da tela inicial (<script data-arte="pc">): um arquivo por tamanho de tela, sem entrar na página. Os nomes vão pro
// __ARTES__ do <head> (scripts/cabeca/arte.js), que baixa só o do aparelho.
const artes = {};
html = html.replace(/<script data-arte="(\w+)">([\s\S]*?)<\/script>\n?/g, (_, tam, codigo) => {
  artes[tam] = `site/arte-${tam}-${createHash('sha1').update(codigo, 'utf8').digest('hex').slice(0, 10)}.js`;
  ARQUIVOS[artes[tam]] = codigo;
  return '';
});
html = html.replace('__ARTES__', () => JSON.stringify(artes));
html = html.replace(/<script([^>]*)>([\s\S]*?)<\/script>/g, (todo, attrs, codigo) =>
  (/\bsrc=|type=/.test(attrs) ? todo : codigo.length <= PEQUENO ? `<script${attrs}>${enxugar(codigo, 'js')}</script>`
    : `<script${attrs} src="${nomeDe(codigo, /COMUNIDADE =/.test(codigo.slice(0, 300)) ? 'comunidade' : 'sketcher', 'js')}"></script>`));
// por último, com os <script> da página já como vão pro ar
html = html.replace('__CSP__', () => csp(html, readFileSync(join(PUBLICO, 'firebase-config.js'), 'utf8')));

// ---------- grava ----------
if (saida === MONTADO) rmSync(MONTADO, { recursive: true, force: true }); // começa do zero: arquivo apagado de src/publico/ não sobra
mkdirSync(saida, { recursive: true });
rmSync(join(saida, 'site'), { recursive: true, force: true }); // versões velhas saem
mkdirSync(join(saida, 'site'), { recursive: true });
for (const [nome, codigo] of Object.entries({ ...ARQUIVOS, ...COPIAS })) writeFileSync(join(saida, nome), codigo);
writeFileSync(join(saida, 'index.html'), html);
cpSync(PUBLICO, saida, { recursive: true });
// os .js soltos de src/publico/ também (os de lib/ já vêm prontos de fora)
for (const f of readdirSync(PUBLICO)) if (f.endsWith('.js')) writeFileSync(join(saida, f), enxugar(readFileSync(join(PUBLICO, f), 'utf8'), 'js'));
writeFileSync(join(saida, '.nojekyll'), '');

if (conferir) {
  const vazam = conferirBarreiras(join(RAIZ, 'src'));
  if (vazam.length) {
    console.error('Regra de CSS sem barreira (não está presa à tela dela; ver tools/barreiras.mjs):\n  ' + vazam.join('\n  '));
    process.exit(1);
  }
  // o site gerado não mora mais no repositório: um ramo antigo pode trazer a cópia de volta sem querer
  const naRaiz = readdirSync(saida).filter((x) => existsSync(join(RAIZ, x)));
  rmSync(saida, { recursive: true, force: true });
  if (naRaiz.length) {
    console.error('O site gerado voltou pra raiz do repositório. Ele é montado na hora de publicar; tire com:\n  git rm -r ' + naRaiz.join(' '));
    process.exit(1);
  }
  console.log('o site monta ✓');
} else {
  const kb = (t) => (t.length / 1024).toFixed(0);
  console.log(`${comScope} regras das telas com @scope`);
  console.log(`site gerado em ${relative(process.cwd(), saida) || '.'} — index.html ${kb(html)} KB + ${Object.keys(ARQUIVOS).length} arquivos em site/ (${kb(Object.values(ARQUIVOS).join(''))} KB), versão ${impressao}`);
}
