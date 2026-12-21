// Gera o CSS "marcado": cada arquivo dentro de @layer fN{...}, na ordem do pagina.html, + o escuro marcado.
// node marcar.mjs REPO SAIDA.css SAIDA-arquivos.json
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [REPO, OUT, OUTJ] = process.argv.slice(2);
const { converter } = await import(join(REPO, 'tools/escuro.mjs'));
const SRC = join(REPO, 'src');
const pag = readFileSync(join(SRC, 'pagina.html'), 'utf8');
function expandir(t) {
  return t.replace(/\{\{> ([^}]+)\}\}/g, (_, c) => expandir(readFileSync(join(SRC, c), 'utf8')))
    .replace(/\{\{base64 ([^}]+)\}\}/g, 'AAAA').replace(/\{\{svg ([^}]+)\}\}/g, 'data:image/svg+xml,x');
}
const estilos = [...pag.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
const folhas = []; const arquivos = [];
let todo = '';
for (const st of estilos) {
  let saida = '';
  for (const m of st.matchAll(/\{\{> ([^}]+)\}\}/g)) {
    const css = expandir(readFileSync(join(SRC, m[1]), 'utf8'));
    arquivos.push(m[1]);
    saida += `@layer f${arquivos.length - 1}{${css}\n}`;
    todo += css;
  }
  folhas.push(saida);
}
// escuro
const esc = pag.match(/\{\{escuro ([^}]+)\}\}/)[1];
const ajustes = readFileSync(join(SRC, esc), 'utf8');
let porArquivo = ''; let marcado = '';
let i = 0;
for (const st of estilos) for (const m of st.matchAll(/\{\{> ([^}]+)\}\}/g)) {
  const c = converter(expandir(readFileSync(join(SRC, m[1]), 'utf8')));
  porArquivo += c; if (c) marcado += `@layer e${i}{${c}}`; i++;
}
const inteiro = converter(todo);
console.error('escuro por arquivo igual ao inteiro:', porArquivo === inteiro, porArquivo.length, inteiro.length);
arquivos.push(esc);
folhas.push('@media screen{' + marcado + `@layer f${arquivos.length - 1}{${ajustes}}` + '}');
writeFileSync(OUT, JSON.stringify(folhas));
writeFileSync(OUTJ, JSON.stringify(arquivos));
console.error(arquivos.length, 'arquivos', folhas.map((f) => f.length));
