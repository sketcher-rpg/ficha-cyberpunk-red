(pares) => {
  const INTER = /:(hover|focus-visible|focus-within|focus|active|visited|target)(?![\w-])/g;
  const prep = (s) => { let b = s.replace(INTER, ''); b = b.replace(/::?(before|after)\b.*$/, ''); return b.trim() || '*'; };
  const out = [];
  for (const [arq, a, b] of pares) {
    try {
      const A = new Set(document.querySelectorAll(prep(a))), B = new Set(document.querySelectorAll(prep(b)));
      const so = [...A].filter((x) => !B.has(x)).length + [...B].filter((x) => !A.has(x)).length;
      if (so) out.push([a, b, A.size, B.size]);
    } catch (e) { out.push([a, b, 'erro ' + e.message]); }
  }
  return out;
}
