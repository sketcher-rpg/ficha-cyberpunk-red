// Barreiras do CSS por tela: toda regra do CSS de uma tela tem que estar presa a essa tela,
// pela raiz dela (ex.: `.p6 …`, `:where(.p6) …`) ou por um nome com o prefixo dela (ex.: `.cm-…`, `.lv-…`).
// Assim uma regra escrita pra uma tela não pega elementos de outra. Roda no `node tools/build.mjs --conferir`.
//
// Peça usada por várias telas vai em `estilos/nucleo/` (não é conferido aqui). Regra que sai da tela de
// propósito (ex.: o celular deitado mexendo no menu) também fica no núcleo ou no celular.
// Exceções que já existiam: a lista EXCECOES abaixo, cada uma com o motivo. Não aumente sem motivo.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// área -> o que conta como barreira: raízes (aparecem no seletor) e prefixos de nome de classe/id
const AREAS = {
  'estilos/anotacoes': { raiz: ['.p4', '.tm', '.jn-bg', '#print-root'], prefixo: ['tm', 'np', 'jn', 'pg', 'nimg'] },
  'estilos/historia': { raiz: ['.p5', '.qd', '.on-board'], prefixo: ['qd', 'board', 'btxt', 'bping', 'bgrip', 'bedit', 'bdel', 'brsz'] },
  'estilos/livros': {
    raiz: ['.p6', '#lvreader', '.lvreader', '#lvbar', '.lvbar', '.reading', '.lv-view', '.lvdrawer', '#lvdrawer', '.bkmodal', '#linkbar', '.linkbar'],
    prefixo: ['lv', 'bk', 'bm-', 'bmark', 'bres'],
  },
  'estilos/comunidade': { raiz: ['#comu', '.comu-on', '#cm-conta-painel', '#cm-remota', '#cm-aba-lado', '.cm-toasts'], prefixo: ['cm-'] },
  'estilos/criacao': { raiz: ['.sk-cria', '.sk-sorte', '.sk-criando'], prefixo: ['sk-cria', 'sk-sorte', 'sk-hud', 'hd-'] },
  'sistemas': { raiz: ['.pdfpage', '.sheet', '#qedit', '.qedit', '.qe-open'], prefixo: ['pdf', 'qe', 'portrait'] },
};
const EXCECOES = {
  // texto nas anotações e no quadro: o quadro da História reaproveita o editor de nota das Anotações
  'estilos/anotacoes/dossie-mural.css': ['.btxt.nota .bedit', '.btxt.nota::before', '#bt-cor-lbl', '#bt-cor-lbl input', '#bt-cor-lbl i'],
};

const semComentario = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
function regras(css) {
  const out = [];
  (function ler(t) {
    let i = 0;
    while (i < t.length) {
      const a = t.indexOf('{', i);
      if (a < 0) break;
      let d = 0, k = a;
      for (; k < t.length; k++) { if (t[k] === '{') d++; else if (t[k] === '}' && --d === 0) break; }
      const pre = t.slice(i, a).split(';').pop().trim(), corpo = t.slice(a + 1, k);
      if (/^@(media|supports|layer|container)/.test(pre)) ler(corpo);
      else if (pre && !pre.startsWith('@')) out.push(pre);
      i = k + 1;
    }
  })(semComentario(css));
  return out;
}
const separar = (sel) => sel.split(/,(?![^()]*\))/).map((s) => s.trim()).filter(Boolean);
const nomes = (sel) => [...sel.replace(/:not\([^()]*\)/g, '').replace(/\[[^\]]*\]/g, '').matchAll(/[.#]([\w-]+)/g)].map((m) => m[1]);

export function conferirBarreiras(SRC) {
  const erros = [];
  const arquivos = [];
  (function andar(d) {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) andar(p); else if (n.endsWith('.css')) arquivos.push(p);
    }
  })(SRC);
  for (const p of arquivos) {
    const rel = relative(SRC, p).replace(/\\/g, '/');
    const area = Object.keys(AREAS).find((a) => rel.startsWith(a + '/'));
    if (!area) continue;
    const { raiz, prefixo } = AREAS[area];
    const exc = EXCECOES[rel] || [];
    for (const r of regras(readFileSync(p, 'utf8'))) {
      for (const s of separar(r)) {
        if (s.startsWith(':root') || s === 'html' || s === 'body' || exc.includes(s)) continue;
        if (raiz.some((x) => new RegExp(x.replace(/[.#-]/g, '\\$&') + '(?![\\w-])').test(s))) continue;
        const ns = nomes(s);
        if (ns.some((n) => prefixo.some((pf) => n.startsWith(pf)))) continue;
        erros.push(`${rel}: ${s}`);
      }
    }
  }
  return erros;
}
