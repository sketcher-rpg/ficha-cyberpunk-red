async (folhas) => {
  const R = { regras: [], elems: [], casam: {}, media: {}, supports: {}, erros: [], confere: null, outras: [] };
  const elems = [...document.querySelectorAll('*')];
  const idx = new Map(elems.map((e, i) => [e, i]));
  for (const e of elems) {
    const inl = [];
    if (e.style) for (let k = 0; k < e.style.length; k++) { const p = e.style[k]; inl.push([p, e.style.getPropertyPriority(p) ? 1 : 0]); }
    const cls = typeof e.className === 'string' ? e.className : (e.getAttribute('class') || '');
    R.elems.push([e.localName, e.id || '', cls, e.parentElement ? idx.get(e.parentElement) : -1, inl]);
  }
  function split(s) {
    const out = []; let d = 0, ini = 0, q = null;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'") q = c;
      else if (c === '(' || c === '[') d++;
      else if (c === ')' || c === ']') d--;
      else if (c === ',' && d === 0) { out.push(s.slice(ini, i).trim()); ini = i + 1; }
    }
    out.push(s.slice(ini).trim());
    return out.filter(Boolean);
  }
  const INTER = /^:(hover|focus-visible|focus-within|focus|active|visited|target|any-link|-webkit-any-link)(?![\w-])/;
  const PE1 = /^:(before|after|first-line|first-letter)(?![\w-])/;
  function preparar(sel) {
    // devolve [base, pseudo] com as pseudo-classes de interação trocadas
    let out = '', i = 0, pilha = [], q = null, pseudo = '';
    while (i < sel.length) {
      const c = sel[i];
      if (q) { out += c; if (c === '\\') { out += sel[i + 1]; i += 2; continue; } if (c === q) q = null; i++; continue; }
      if (c === '"' || c === "'") { q = c; out += c; i++; continue; }
      if (c === '\\') { out += c + sel[i + 1]; i += 2; continue; }
      if (c === '(') { const m = out.match(/:([\w-]+)$/); pilha.push(m ? m[1] : ''); out += c; i++; continue; }
      if (c === ')') { pilha.pop(); out += c; i++; continue; }
      if (c === ':') {
        const resto = sel.slice(i);
        if (pilha.length === 0 && (resto.startsWith('::') || PE1.test(resto))) { pseudo = resto; break; }
        const m = resto.match(INTER);
        if (m) { const neg = pilha.filter((p) => p === 'not').length % 2; out += neg ? ':not(*)' : ':is(*)'; i += m[0].length; continue; }
      }
      out += c; i++;
    }
    let base = out.trim();
    if (!base || /[\s>+~]$/.test(base)) base += '*';
    if (pseudo) pseudo = pseudo.replace(/:(hover|focus-visible|focus-within|focus|active)(?![\w-])/g, '');
    return [base, pseudo];
  }
  function andar(regras, ctx, sink) {
    for (const r of regras) {
      if (r instanceof CSSLayerBlockRule) andar(r.cssRules, { ...ctx, camada: r.name }, sink);
      else if (r instanceof CSSMediaRule) andar(r.cssRules, { ...ctx, media: [...ctx.media, r.media.mediaText] }, sink);
      else if (r instanceof CSSSupportsRule) andar(r.cssRules, { ...ctx, sup: [...ctx.sup, r.conditionText] }, sink);
      else if (r instanceof CSSStyleRule) {
        if (r.cssRules && r.cssRules.length) R.erros.push('aninhada: ' + r.selectorText);
        sink(r, ctx);
      } else if (r.cssRules) R.erros.push('outra regra com filhos: ' + r.constructor.name);
    }
  }
  // confere: as folhas reais (na ordem) têm a mesma sequência de seletores que as marcadas
  const reais = [];
  for (const sh of document.styleSheets) {
    let rs; try { rs = sh.cssRules; } catch (e) { R.outras.push('sem acesso ' + sh.href); continue; }
    if (!sh.href || !sh.href.includes('/site/')) { R.outras.push((sh.href || 'inline') + ' ' + rs.length); continue; }
    andar(rs, { media: [], sup: [] }, (r) => reais.push(r.selectorText));
  }
  const marcadas = [];
  for (const texto of folhas) {
    const sh = new CSSStyleSheet(); sh.replaceSync(texto);
    andar(sh.cssRules, { media: [], sup: [], camada: '' }, (r, ctx) => {
      const decl = [];
      for (let k = 0; k < r.style.length; k++) { const p = r.style[k]; decl.push([p, r.style.getPropertyValue(p), r.style.getPropertyPriority(p) ? 1 : 0]); }
      marcadas.push(r.selectorText);
      R.regras.push([ctx.camada, r.selectorText, ctx.media, ctx.sup, decl]);
    });
  }
  let dif = -1;
  for (let k = 0; k < Math.max(reais.length, marcadas.length); k++) if (reais[k] !== marcadas[k]) { dif = k; break; }
  R.confere = [reais.length, marcadas.length, dif, dif >= 0 ? [reais[dif], marcadas[dif]] : null];
  const medias = new Set(), sups = new Set();
  R.regras.forEach((r) => { r[2].forEach((m) => medias.add(m)); r[3].forEach((s) => sups.add(s)); });
  for (const m of medias) R.media[m] = matchMedia(m).matches;
  for (const s of sups) { try { R.supports[s] = CSS.supports(s); } catch (e) { R.supports[s] = null; } }
  const cache = new Map();
  R.regras.forEach((r, i) => {
    const sels = split(r[1]); const res = [];
    sels.forEach((s, j) => {
      const [base, pseudo] = preparar(s);
      let lista = cache.get(base);
      if (!lista) {
        try { lista = [...document.querySelectorAll(base)].map((e) => idx.get(e)).filter((x) => x !== undefined); }
        catch (e) { R.erros.push('seletor: ' + s + ' => ' + base); lista = []; }
        cache.set(base, lista);
      }
      if (lista.length) res.push([j, pseudo, lista]);
    });
    if (res.length) R.casam[i] = res;
  });
  return R;
}
