// Ícones do artista (src/icones/*.svg) embutidos no CSS: o arquivo original fica como o artista exportou,
// e o build enxuga (números inteiros na grade de 1000, cores curtas, atributos repetidos agrupados)
// antes de virar data: URL. Só entende o que o programa do artista gera: <path> com fill/stroke.

const cor = (v) => v.replace(/rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)/g, (_, r, g, b) => {
  const h = [r, g, b].map((x) => (+x).toString(16).padStart(2, '0')).join('');
  return '#' + (/^(.)\1(.)\2(.)\3$/.test(h) ? h[0] + h[2] + h[4] : h);
});
const inteiros = (s) => s.replace(/-?\d*\.?\d+/g, (n) => String(Math.round(+n)));

export function svgEnxuto(src) {
  const caixa = (src.match(/viewBox="([^"]+)"/) || [, '0 0 1000 1000'])[1];
  let out = '', grupo = null, n = 0;
  for (const [, attrs] of src.matchAll(/<path\b([^>]*?)\/?>/g)) {
    const a = Object.fromEntries([...attrs.matchAll(/([a-z-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    const d = inteiros(a.d || '').replace(/\s*([MLCZQSHVAmlczqshva])\s*/g, '$1').replace(/,/g, ' ').replace(/ -/g, '-');
    let p = '';
    if (a.fill && a.fill !== 'none') p += ` fill="${cor(a.fill)}"`;
    if (a['fill-opacity'] && +a['fill-opacity'] < 1) p += ` fill-opacity="${a['fill-opacity']}"`;
    if (a.stroke && a.stroke !== 'none') {
      p += ` stroke="${cor(a.stroke)}" stroke-width="${inteiros(a['stroke-width'] || '1')}"`;
      if (a['stroke-opacity'] && +a['stroke-opacity'] < 1) p += ` stroke-opacity="${a['stroke-opacity']}"`;
      if (a['stroke-linejoin'] && a['stroke-linejoin'] !== 'miter') p += ` stroke-linejoin="${a['stroke-linejoin']}"`;
    }
    if (p !== grupo) { if (grupo !== null) out += '</g>'; out += `<g${p}>`; grupo = p; }
    out += `<path d="${d}"/>`; n++;
  }
  if (!n) throw new Error('ícone sem <path> (o build só entende o SVG exportado pelo programa do artista)');
  if (grupo !== null) out += '</g>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${inteiros(caixa)}" fill="none" stroke-linecap="round">${out}</svg>`;
}

export const urlSvg = (s) => 'data:image/svg+xml,' + s.replace(/"/g, "'").replace(/%/g, '%25').replace(/#/g, '%23')
  .replace(/</g, '%3C').replace(/>/g, '%3E');
