// Camadas (@layer) e @scope do CSS. O build (tools/build.mjs) põe cada arquivo de CSS na camada dele e prende as
// regras das telas com @scope; o modo escuro gerado (tools/escuro.mjs) copia as regras pra mesma camada e o mesmo @scope.
//
// CAMADAS: a ordem decide quem ganha antes da especificidade. Uma regra de uma camada de cima ganha de qualquer
// regra das camadas de baixo, por mais específica que a de baixo seja. Dentro da mesma camada vale o de sempre
// (especificidade, depois a ordem). Com !important é ao contrário: o !important da camada de baixo ganha.
//   base     fonte, base dos elementos (button, input…), ícones e a fonte dos títulos
//   nucleo   peças da plataforma: barra de cima, menu ☰, palco, escolhas, janelas, impressão
//   telas    cada tela: ficha, anotações, história, livros, Comunidade, criação
//   celular  ajustes do celular em pé e deitado (body.mob / body.land) e o zoom do celular
//   escuro   os ajustes do modo escuro escritos à mão (estilos/escuro-ajustes.css)
//   ajustes  arquivos por assunto que mexem em várias telas de propósito (cor de destaque, setas, menu, botões)
// O modo escuro gerado fica na mesma camada da regra clara de onde veio.
//
// A divisão foi feita pra nenhuma tela mudar: a comparação de quem ganhava antes (especificidade + ordem) com quem
// ganha agora (camadas) achou as regras que precisavam ficar em outra camada. São as EXCECOES abaixo, cada uma
// na camada em que ela já se comportava. Arquivo de CSS novo tem que entrar em CAMADA (o build confere).
//
// SCOPE: em cada área de tela, a regra cujo seletor já passa pela raiz da tela (ex.: `.p6 …`, `:where(#comu) …`)
// vai pra dentro de `@scope (raízes da tela)`, com `:where(:scope)` na raiz: casa com os mesmos elementos de antes e
// com o mesmo peso, mas agora quem prende a regra na tela é o próprio navegador. Regra presa só pelo prefixo do nome
// (`.cm-…`, `.lv-…`) continua fora do @scope: a conferência de barreiras (tools/barreiras.mjs) segue valendo pra ela.
// Navegador sem @scope descarta o bloco inteiro, então o build gera também uma versão sem @scope (só as camadas),
// e o <head> escolhe a certa (window.CSSScopeRule).

export const ORDEM = ['base', 'nucleo', 'telas', 'celular', 'escuro', 'ajustes'];

const N = 'nucleo', T = 'telas', A = 'ajustes', B = 'base', C = 'celular';
export const CAMADA = {
  'estilos/nucleo/fonte.css': B, 'estilos/nucleo/base.css': B, 'estilos/nucleo/icones.css': B, 'estilos/nucleo/fonte-titulos.css': B,
  'estilos/nucleo/barra.css': N, 'estilos/nucleo/menu.css': N, 'estilos/nucleo/palco.css': N, 'estilos/nucleo/escolha.css': N,
  'estilos/nucleo/termos.css': N, 'estilos/nucleo/retrato.css': N, 'estilos/nucleo/pecas.css': N, 'estilos/nucleo/impressao.css': N,
  'estilos/nucleo/aviso-versao.css': N, 'estilos/nucleo/confirmar.css': N,
  'estilos/nucleo/escolha-rpg.css': A, 'estilos/nucleo/neon.css': A, 'estilos/nucleo/destaque.css': A, 'estilos/nucleo/seta.css': A,
  'estilos/nucleo/menu-principal.css': A, 'estilos/nucleo/menu-scouter.css': A, 'estilos/nucleo/glitch.css': A,
  'estilos/nucleo/dobra.css': A, 'estilos/nucleo/botoes.css': A,
  'estilos/celular/em-pe.css': C, 'estilos/celular/deitado.css': C, 'estilos/celular/zoom.css': C,
  'estilos/escuro-ajustes.css': 'escuro',
  // telas: o resto (sistemas/, anotacoes/, historia/, livros/, comunidade/, criacao/)
};
export function camadaDoArquivo(arq) {
  if (CAMADA[arq]) return CAMADA[arq];
  if (/^(sistemas|estilos\/(anotacoes|historia|livros|comunidade|criacao))\//.test(arq)) return T;
  return null;
}

// regra (seletor como está no arquivo; com " @ condição" quando está dentro de um @media) -> camada em que ela fica
export const EXCECOES = {
  'estilos/nucleo/fonte-titulos.css': { '#comu h2': T },       // ganhava do título dos livros da Comunidade (.cm-h h2) pelo #id
  'estilos/nucleo/icones.css': {
    '.ic+.lg,.ic+span:not(:empty)': T,                          // espaço do ícone: perde só pro que as telas já tiravam
    '.toolbar .ic,.m-head .ic,.lvbar .ic,.cm-bar .ic,.cm-sino .ic,.zoomfab .ic,.zoompop .ic,.qe-nav .ic,.cm-fb-x .ic,.cm-ml-recolher .ic,#cm-aba-lado .ic,.jn-hd .ic,html.cpr-escuro .ic': T,
  },
  'estilos/nucleo/menu.css': { '#menu .m-item.danger:hover': A }, // ganhava do item do menu novo pela ordem
  'estilos/nucleo/impressao.css': { '#print-root @print': T, '.sheet @print': T },
  'estilos/nucleo/destaque.css': { ':focus-visible': T },
  'estilos/nucleo/seta.css': { '.chev,.cm-conta-seta': T },
  'estilos/nucleo/menu-principal.css': { '#menu .m-head button': N, '#menu .m-item': N },
  'estilos/nucleo/menu-scouter.css': { '#menu:not(.x) .m-body': C },
  'estilos/nucleo/botoes.css': {
    'button:not(.sk-escolha,.sk-rpg-cartao)': T,
    '#lvb-app .ic,#lvb-menu .ic @(min-width:700px)': B,
    '#lvbar button @(max-width:699px)': T,
  },
  'estilos/anotacoes/anotacoes.css': { 'body.mob .p4.tm .npedit,body.land .p4.tm .npedit': C },
  'estilos/celular/em-pe.css': { 'body.mob .npedit': T, 'body.mob .btool': T },
  'estilos/celular/deitado.css': { 'body.land .btool': T, 'body.land .npedit': T, 'body.land #menu .m-head': A, 'body.land .zoomfab': N },
  'estilos/celular/zoom.css': { '.zmc': T },
  'estilos/livros/leitura.css': { '.p6.lvreader .lvdrawer .lv-side': C },
  'estilos/comunidade/conta-visor.css': { '#cm-conta-painel': 'escuro', '#cm-conta-painel .cm-btn.cm-perigo:hover': 'escuro' },
  'estilos/comunidade/telas.css': { '.cm-esc-op': N },
  'estilos/escuro-ajustes.css': {
    'html.cpr-escuro .sheet input,html.cpr-escuro .sheet textarea': T,
    // os botões dos painéis da conta e do sino: o visor da conta (#cm-conta-painel …) ganhava destes pelo #id
    'html.cpr-escuro .cm-sino-painel .cm-btn:not(.cm-pri)': T, 'html.cpr-escuro .cm-sino-painel .cm-btn:not(.cm-pri):hover': T,
    'html.cpr-escuro .cm-conta-atual small,html.cpr-escuro #menu .m-status': T,
  },
};

// raízes de cada área de tela pro @scope (as mesmas de tools/barreiras.mjs, sem as classes que ficam no <body>)
export const ESCOPO = {
  'sistemas/': ['.pdfpage', '.sheet', '#qedit', '.qedit'],
  'estilos/anotacoes/': ['.p4', '.tm', '.jn-bg', '#print-root'],
  'estilos/historia/': ['.p5', '.qd'],
  'estilos/livros/': ['.p6', '#lvreader', '.lvreader', '#lvbar', '.lvbar', '.lv-view', '.lvdrawer', '#lvdrawer', '.bkmodal', '#linkbar', '.linkbar'],
  'estilos/comunidade/': ['#comu', '#cm-conta-painel', '#cm-remota', '#cm-aba-lado', '.cm-toasts', '.cm-pop', '.toolbar', '#lvbar'],
  'estilos/criacao/': ['.sk-cria', '.sk-sorte'],
};
// regras que ficam fora do @scope mesmo passando pela raiz: dentro do @scope elas passariam a ganhar de uma regra
// de mesmo peso escrita depois (o navegador dá preferência à regra com @scope quando o peso empata)
export const FORA_DO_SCOPE = {
  'estilos/anotacoes/anotacoes.css': ['#print-root'],
  'estilos/historia/quadro.css': ['.p5 .phead'],
  'estilos/livros/livros.css': ['.p6 .lv-view img', '.p6 .lv-stack', '.p6 .lv-stack img'],
  // botão da conta: disputam com a seta (nucleo/seta.css) e com o botão da entrada (comunidade/telas.css), escritos depois
  'estilos/comunidade/conta-sino.css': [':where(.toolbar,#lvbar,#comu) .cm-conta:hover,:where(.toolbar,#lvbar,#comu) .cm-conta.on',
    ':where(.toolbar,#lvbar,#comu) .cm-conta-txt', ':where(.toolbar,#lvbar,#comu) .cm-conta-txt,:where(.toolbar,#lvbar,#comu) .cm-conta-seta'],
};
const raizesDe = (arq) => { const a = Object.keys(ESCOPO).find((k) => arq.startsWith(k)); return a ? ESCOPO[a] : null; };

// ---------- leitura do CSS em itens, guardando o texto exato ----------
function pular(css, i, fim) { // devolve o índice depois de um comentário ou string que começa em i (ou i)
  if (css.startsWith('/*', i)) { const j = css.indexOf('*/', i + 2); return j < 0 ? css.length : j + 2; }
  const c = css[i];
  if (c === '"' || c === "'") { let j = i + 1; while (j < fim && css[j] !== c) j += css[j] === '\\' ? 2 : 1; return j + 1; }
  return i;
}
// itens no nível de cima: {tipo:'regra', antes, pre, corpo} | {tipo:'bloco', antes, pre, itens} | {tipo:'texto', texto}
export function itens(css) {
  const out = []; let i = 0, ini = 0; const n = css.length;
  while (i < n) {
    const k = pular(css, i, n); if (k !== i) { i = k; continue; }
    const c = css[i];
    if (c === ';' && /^\s*(?:\/\*[\s\S]*?\*\/\s*)*@/.test(css.slice(ini, i))) { out.push({ tipo: 'texto', texto: css.slice(ini, i + 1) }); ini = i = i + 1; continue; }
    if (c === '}') throw new Error('chave fechando sem abrir: ' + css.slice(Math.max(0, i - 80), i + 1));
    if (c === '{') {
      let prof = 1, j = i + 1;
      while (j < n && prof) { const k2 = pular(css, j, n); if (k2 !== j) { j = k2; continue; } if (css[j] === '{') prof++; else if (css[j] === '}') prof--; j++; }
      if (prof) throw new Error('chave sem fechar: ' + css.slice(i - 80, i));
      const cab = css.slice(ini, i), corpo = css.slice(i + 1, j - 1);
      const m = cab.match(/^((?:\s|\/\*[\s\S]*?\*\/)*)([\s\S]*)$/);
      const antes = m[1], pre = m[2];
      if (/^@(media|supports)\b/i.test(pre)) out.push({ tipo: 'bloco', antes, pre, itens: itens(corpo) });
      else if (pre.startsWith('@')) out.push({ tipo: 'texto', texto: cab + '{' + corpo + '}' });
      else out.push({ tipo: 'regra', antes, pre, corpo });
      ini = i = j; continue;
    }
    i++;
  }
  if (css.slice(ini).trim()) {
    if (!/^(\s|\/\*[\s\S]*?\*\/)*$/.test(css.slice(ini))) throw new Error('texto solto no fim: ' + css.slice(ini, ini + 120));
  }
  if (ini < n) out.push({ tipo: 'texto', texto: css.slice(ini) });
  return out;
}
const texto = (its) => its.map((t) => (t.tipo === 'texto' ? t.texto : t.tipo === 'regra' ? t.antes + t.pre + '{' + t.corpo + '}' : t.antes + t.pre + '{' + texto(t.itens) + '}')).join('');
// tira comentários e junta os espaços (fora das aspas), pra comparar seletores
function limpo(s) {
  let out = '', q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { out += c; if (c === '\\') out += s[++i]; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; out += c; continue; }
    if (s.startsWith('/*', i)) { const j = s.indexOf('*/', i + 2); i = (j < 0 ? s.length : j + 2) - 1; out += ' '; continue; }
    if (/\s/.test(c)) { if (!/[\s>+~,(]$/.test(out) && out) out += ' '; continue; }
    if ('>+~,)'.includes(c)) out = out.replace(/ $/, '');
    out += c;
  }
  return out.trim();
}
const condicao = (pre) => limpo(pre.replace(/^@media\s*/i, '').replace(/^@supports\s*/i, '@supports ')).replace(/\s/g, '');

// ---------- camadas ----------
// divide o CSS de um arquivo em trechos [camada, css], na ordem, respeitando as exceções
export function partirEmCamadas(arq, css) {
  const padrao = camadaDoArquivo(arq);
  if (!padrao) throw new Error(`CSS sem camada: src/${arq} (ponha em tools/camadas.mjs)`);
  const exc = EXCECOES[arq] || {};
  const usadas = new Set();
  const camadaDe = (t, cond) => {
    if (t.tipo !== 'regra') return null;
    const chave = limpo(t.pre) + (cond ? ' @' + cond : '');
    if (exc[chave]) { if (usadas.has(chave)) throw new Error(`exceção de camada casa com 2 regras: ${arq} ${chave}`); usadas.add(chave); return exc[chave]; }
    return null;
  };
  const trechos = [];
  const pôr = (camada, txt) => { const u = trechos[trechos.length - 1]; if (u && u[0] === camada) u[1] += txt; else trechos.push([camada, txt]); };
  for (const t of itens(css)) {
    if (t.tipo === 'bloco') {
      // um @media com regras em camadas diferentes vira vários @media seguidos, cada um na sua camada
      let grupo = [], gc = null;
      const fecha = () => { if (grupo.length) pôr(gc, t.antes + t.pre + '{' + texto(grupo) + '}'); grupo = []; };
      for (const d of t.itens) {
        const c = camadaDe(d, condicao(t.pre)) || padrao;
        if (gc !== null && c !== gc) fecha();
        gc = c; grupo.push(d);
      }
      if (gc === null) pôr(padrao, t.antes + t.pre + '{}'); else fecha();
    } else pôr(camadaDe(t, '') || padrao, texto([t]));
  }
  for (const k of Object.keys(exc)) if (!usadas.has(k)) throw new Error(`exceção de camada não achou a regra: ${arq} ${k}`);
  return trechos;
}

// ---------- @scope ----------
function compostos(sel) { // [[composto, combinador antes]]
  const out = []; let cur = '', comb = null, d = 0, q = null;
  const s = sel.trim();
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === '\\') { cur += s[++i]; } else if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === '\\') { cur += c + s[++i]; continue; }
    if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--;
    if (d === 0 && ' >+~'.includes(c)) {
      let j = i, cb = ' ';
      while (j < s.length && ' >+~'.includes(s[j])) { if (s[j] !== ' ') cb = s[j]; j++; }
      if (cur) { out.push([cur, comb]); cur = ''; }
      comb = cb; i = j - 1; continue;
    }
    cur += c;
  }
  if (cur) out.push([cur, comb]);
  return out;
}
function virgulas(sel) {
  const out = []; let d = 0, ini = 0, q = null;
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--;
    else if (c === ',' && d === 0) { out.push(sel.slice(ini, i)); ini = i + 1; }
  }
  out.push(sel.slice(ini));
  return out.map((x) => x.trim()).filter(Boolean);
}
// posição do composto (índice) que tem a raiz, ou -1
function ondeEstaARaiz(cs, raizes) {
  for (let k = 0; k < cs.length; k++) {
    const comp = cs[k][0];
    const tops = [], extras = [];
    for (const m of comp.matchAll(/[.#][\w-]+|:(where|is)\(([^()]*)\)|:[\w-]+\([^()]*(?:\([^()]*\))*[^()]*\)|\[[^\]]*\]|:[\w-]+/g)) {
      const t = m[0];
      if (t[0] === '.' || t[0] === '#') tops.push(t);
      else if (m[1]) extras.push(m[2].split(',').map((x) => x.trim()));
    }
    let tem = tops.some((t) => raizes.includes(t));
    if (!tem) tem = extras.some((args) => args.length && args.every((a) => raizes.includes(a)));
    if (tem) return (k + 1 < cs.length && '+~'.includes(cs[k + 1][1])) ? -1 : k;
  }
  return -1;
}
const PE = /::|:(before|after|first-line|first-letter)(?![\w-])/;
function comScope(sel, raizes) {
  const cs = compostos(sel);
  const k = ondeEstaARaiz(cs, raizes);
  if (k < 0) return null;
  return cs.map(([comp, cb], i) => {
    let c = comp;
    if (i === k) {
      // :where(:scope) antes do pseudo-elemento, se houver, no nível de cima do composto
      let d = 0, pos = -1;
      for (let j = 0; j < c.length; j++) {
        if (c[j] === '(' || c[j] === '[') d++; else if (c[j] === ')' || c[j] === ']') d--;
        else if (d === 0 && c[j] === ':' && PE.test(c.slice(j)) && c.slice(j).search(PE) === 0) { pos = j; break; }
      }
      c = pos < 0 ? c + ':where(:scope)' : c.slice(0, pos) + ':where(:scope)' + c.slice(pos);
    }
    return (i === 0 ? '' : (cb === ' ' ? ' ' : cb)) + c;
  }).join('');
}
// põe @scope nas regras do CSS de uma área de tela; devolve [css, quantas regras entraram]
export function escopar(arq, css) {
  const raizes = raizesDe(arq);
  if (!raizes) return [css, 0, []];
  let n = 0;
  const fora = new Set(FORA_DO_SCOPE[arq] || []), achados = new Set();
  const prelude = '@scope (' + raizes.join(',') + ')';
  function passar(its) {
    let out = '', run = '';
    const fecha = () => { if (run) { out += prelude + '{' + run + '}'; run = ''; } };
    for (const t of its) {
      if (t.tipo === 'regra') {
        const sels = virgulas(limpo(t.pre));
        const novos = fora.has(limpo(t.pre)) ? [null] : sels.map((s) => comScope(s, raizes));
        if (fora.has(limpo(t.pre))) achados.add(limpo(t.pre));
        if (novos.every(Boolean)) { run += t.antes + novos.join(',') + '{' + t.corpo + '}'; n++; continue; }
        fecha(); out += texto([t]);
      } else if (t.tipo === 'bloco') { fecha(); out += t.antes + t.pre + '{' + passar(t.itens) + '}'; } else { fecha(); out += t.texto; }
    }
    fecha();
    return out;
  }
  const out = passar(itens(css));
  return [out, n, [...fora].filter((x) => !achados.has(x))];
}
