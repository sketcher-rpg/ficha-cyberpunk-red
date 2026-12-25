// Os livros em segundo plano: um worker que abre o PDF guardado no aparelho e devolve as páginas prontas (a imagem, o texto e o
// lugar das letras). Assim desenhar uma página pesada não segura a rolagem. Quem chama é livros_local.js (pagina).
import * as L from './lib/pdf.js';
import * as leitor from './lib/pdf.worker.js';
import { fazer } from './livros_paginas.js';

globalThis.pdfjsWorker = leitor; // já estamos fora da tela: o pdf.js lê e desenha aqui mesmo, sem abrir outro worker

// o que o pdf.js pede da página da web, na versão que existe aqui
const documento = { fonts: self.fonts, createElement: () => new OffscreenCanvas(1, 1) };
// os filtros do pdf.js são SVG, que não existe aqui. A máscara de luz ele mesmo refaz ponto a ponto; a troca de tons
// (transfer function, rara) não, então a página que usa isso é desenhada na tela
let semFiltro = false;
class Filtros {
  addFilter(mapas) { if (mapas) semFiltro = true; return 'none'; }
  addHCMFilter() { return 'none'; }
  addAlphaFilter() { return 'none'; }
  addLuminosityFilter() { return 'none'; }
  addKnockoutFilter() { return 'none'; }
  addHighlightHCMFilter() { return 'none'; }
  addSelectionHCMFilter() { return 'none'; }
  addSelectionFilter() { return 'none'; }
  createSelectionStyle() { return null; }
  destroy() { /* nada guardado */ }
}

const docs = new Map();
const lerPdf = (id) => new Promise((ok, erro) => {
  const r = indexedDB.open('cpr-livros');
  r.onerror = () => erro(r.error);
  r.onsuccess = () => {
    const q = r.result.transaction('pdfs').objectStore('pdfs').get(id);
    q.onerror = () => erro(q.error);
    q.onsuccess = () => { r.result.close(); if (q.result) ok(q.result.bytes); else erro(new Error('sem-pdf')); };
  };
});
function abrir(id) {
  if (!docs.has(id)) {
    const d = lerPdf(id).then((bytes) => L.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, ownerDocument: documento, FilterFactory: Filtros }).promise);
    docs.set(id, d);
    d.catch(() => { if (docs.get(id) === d) docs.delete(id); });
  }
  return docs.get(id);
}
function esquecer(id) { const d = docs.get(id); docs.delete(id); if (d) d.then((x) => x.loadingTask.destroy()).catch(() => {}); }

onmessage = async ({ data: { n, tipo, id, p, largura } }) => {
  if (tipo === 'esquecer') { esquecer(id); return; }
  try {
    if (tipo === 'desenhar') semFiltro = false;
    const res = await fazer(L, await abrir(id), tipo, p, { largura, tela: (w, h) => new OffscreenCanvas(w, h) });
    if (tipo === 'desenhar' && semFiltro) throw new Error('precisa-da-tela');
    postMessage({ n, res }, res.onde ? [res.onde.buffer] : []);
  } catch (e) { postMessage({ n, erro: String((e && e.message) || e) }); }
};
postMessage({ pronto: true });
