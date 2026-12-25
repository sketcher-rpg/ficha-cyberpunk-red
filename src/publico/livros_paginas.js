// O que se tira de uma página de PDF: a imagem, o texto e o lugar de cada letra. Roda em segundo plano (livros_fundo.js), pra
// rolagem não engasgar, ou na própria tela, onde o navegador não deixa (livros_local.js).

// a página desenhada, em JPEG
async function desenhar(L, page, { largura, tela }) {
  const base = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: largura / base.width });
  const canvas = tela(Math.round(viewport.width), Math.round(viewport.height));
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('sem-memoria');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    // uma página que trava (celular sem fôlego) não prende a fila: desiste e a página pede de novo depois
    const tarefa = page.render({ canvas, canvasContext: ctx, viewport });
    const trava = setTimeout(() => tarefa.cancel(), 30000);
    try { await tarefa.promise; } finally { clearTimeout(trava); page.cleanup(); }
    const blob = canvas.convertToBlob ? await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 }) : await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.9));
    if (!blob) throw new Error('sem-memoria'); // o navegador não conseguiu gerar a imagem (memória cheia)
    return blob;
  } finally { canvas.width = canvas.height = 0; }
}

// o texto da página e as medidas de que a camada de texto precisa
async function texto(L, page) {
  const { items, styles, lang } = await page.getTextContent();
  const v = page.getViewport({ scale: 1 });
  page.cleanup();
  return { items, styles, lang, largura: v.width, giro: v.rotation, medidas: { ...v.rawDims } };
}

// onde está cada letra da página, com as larguras da fonte do próprio PDF. A camada de texto não serve pra isso: ela usa
// outra fonte, esticada até a linha caber, e no meio da linha a letra não bate com o desenho. Refaz as contas que o pdf.js
// faz pra desenhar (showText). Volta { w, h, letras, onde }: a página na escala 1 e, pra cada letra, 6 números em onde:
// o começo e o fim dela na linha de base (x, y, x, y) e o tamanho da letra, pra cima da linha (x, y)
async function letras(L, page) {
  const O = L.OPS, vp = page.getViewport({ scale: 1 });
  const { fnArray: fn, argsArray: args } = await page.getOperatorList({ annotationMode: L.AnnotationMode.DISABLE });
  const fontes = {};
  const nomes = new Set();
  fn.forEach((f, i) => { if (f === O.setFont) nomes.add(args[i][0]); else if (f === O.setGState) for (const [k, v] of args[i][0]) if (k === 'Font') nomes.add(v[0]); });
  await Promise.all([...nomes].map((n) => new Promise((ok) => { page.commonObjs.get(n, (f) => { fontes[n] = f; ok(); }); })));
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const ponto = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  let e = { m: vp.transform, tm: [1, 0, 0, 1, 0, 0], x: 0, y: 0, lx: 0, ly: 0, fonte: null, tam: 0, cs: 0, ws: 0, h: 1, sobe: 0, entre: 0 };
  const pilha = [], letras = [], onde = [];
  const anda = (x, y) => { e.x = e.lx += x; e.y = e.ly += y; };
  const fonte = (n, t) => { e.fonte = fontes[n]; e.tam = t; };
  function mostra(glifos) {
    const f = e.fonte; if (!f || f.vertical || !e.tam) return;
    const fm = f.fontMatrix || [0.001, 0, 0, 0.001], t = Math.abs(e.tam), dir = e.tam < 0 ? -1 : 1, h = e.h * dir;
    const m = mul(e.m, e.tm), y = e.y + e.sobe, alto = t * dir, sobe = [m[2] * alto, m[3] * alto];
    for (const g of glifos) {
      if (typeof g === 'number') { e.x -= (g * t / 1000) * h; continue; }
      if (!g) continue;
      const larg = g.width * t * fm[0] * h, cs = [...(g.unicode || '').normalize('NFKC')];
      cs.forEach((c, i) => { letras.push(c); onde.push(...ponto(m, e.x + (larg * i) / cs.length, y), ...ponto(m, e.x + (larg * (i + 1)) / cs.length, y), ...sobe); });
      e.x += larg + ((g.isSpace ? e.ws : 0) + e.cs) * dir * h;
    }
  }
  const faz = {
    [O.save]: () => pilha.push({ ...e }), [O.restore]: () => { e = pilha.pop() || e; },
    [O.transform]: (...a) => { e.m = mul(e.m, a); },
    [O.paintFormXObjectBegin]: (m) => { pilha.push({ ...e }); if (m) e.m = mul(e.m, m); }, [O.paintFormXObjectEnd]: () => { e = pilha.pop() || e; },
    [O.beginGroup]: () => pilha.push({ ...e }), [O.endGroup]: () => { e = pilha.pop() || e; },
    [O.beginText]: () => { e.tm = [1, 0, 0, 1, 0, 0]; e.x = e.lx = e.y = e.ly = 0; },
    [O.setTextMatrix]: (m) => { e.tm = [...(m.length === undefined ? Object.values(m) : m)]; e.x = e.lx = e.y = e.ly = 0; },
    [O.setFont]: fonte, [O.setGState]: (g) => { for (const [k, v] of g) if (k === 'Font') fonte(...v); },
    [O.setCharSpacing]: (n) => { e.cs = n; }, [O.setWordSpacing]: (n) => { e.ws = n; }, [O.setHScale]: (n) => { e.h = n / 100; },
    [O.setTextRise]: (n) => { e.sobe = n; }, [O.setLeading]: (n) => { e.entre = -n; },
    [O.moveText]: anda, [O.setLeadingMoveText]: (x, y) => { e.entre = y; anda(x, y); }, [O.nextLine]: () => anda(0, e.entre),
    [O.showText]: mostra,
  };
  fn.forEach((f, i) => { if (faz[f]) faz[f](...(args[i] || [])); });
  page.cleanup();
  return { w: vp.width, h: vp.height, letras, onde: new Float32Array(onde) };
}

const TIPOS = { desenhar, texto, letras };
export const fazer = async (L, doc, tipo, p, extra) => TIPOS[tipo](L, await doc.getPage(p), extra);
