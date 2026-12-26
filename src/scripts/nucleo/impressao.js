/* ================= impressão: materializa todas as páginas ================= */
// as cores da caneta das anotações são claras (o terminal é escuro): no papel, escurecem até dar pra ler no branco
function corNoPapel(cor) {
  let c = (cor.match(/^rgba?\(([^)]+)\)/) || [, ''])[1].split(/[\s,/]+/).slice(0, 3).map(Number);
  if (c.length < 3 || c.some(Number.isNaN)) return cor;
  const luz = () => { const [r, g, b] = c.map((n) => { n /= 255; return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  while (1.05 / (luz() + 0.05) < 4.5) c = c.map((n) => n * 0.92);
  return `rgb(${c.map(Math.round).join(', ')})`;
}
function buildPrintPages() {
  const root = el('div'); root.id = 'print-root';
  const notes = window.__notesPages ? window.__notesPages() : [];
  const boards = window.__boardPages ? window.__boardPages() : [];

  notes.forEach((pg, i) => {
    const sc = el('div', 'scaler print-pg');
    const sheet = el('section', 'sheet p4');
    const cab = el('div', 'phead'); cab.textContent = (notes.length > 1 ? `Anotações (${i + 1}/${notes.length})` : 'Anotações') + (pg.title ? ` — ${pg.title}` : '');
    sheet.append(cab);
    const pad2 = el('div', 'notepad');
    const ed = el('div', 'npedit');
    ed.innerHTML = limparHtml(pg.html);
    ed.querySelectorAll('[style]').forEach((e) => { if (e.style.color) e.style.color = corNoPapel(e.style.color); });
    pad2.append(ed);
    for (const im of (pg.imgs || [])) {
      const w = el('div', 'bimg');
      const img = el('img'); img.src = im.src; img.alt = '';
      w.append(img);
      w.style.left = `${im.x}px`; w.style.top = `${im.y}px`; w.style.width = `${im.w}px`;
      pad2.append(w);
    }
    sheet.append(pad2); sc.append(sheet); root.append(sc);
  });

  boards.forEach((pg, i) => {
    const sc = el('div', 'scaler print-pg');
    const sheet = el('section', 'sheet p5');
    const cab = el('div', 'phead'); cab.textContent = (boards.length > 1 ? `Quadro Livre (${i + 1}/${boards.length})` : 'Quadro Livre') + (pg.title ? ` — ${pg.title}` : '');
    sheet.append(cab);
    // a folha tem 1860 × 840; o quadro que cresce (mundo) entra inteiro, reduzido pra caber; as páginas de antes
    // (quadro nunca aberto) têm esse tamanho mesmo
    const bd = el('div', 'board');
    bd.dataset.fundo = pg.fundo || 'branco';
    bd.style.cssText = 'flex:none;width:1860px;height:840px;-webkit-print-color-adjust:exact;print-color-adjust:exact';
    let alvo = bd;
    if (pg.mundo) {
      alvo = el('div');
      alvo.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0';
      bd.append(alvo);
      for (const [k, src] of Object.entries(pg.tiles || {})) {
        const [cx, cy] = k.split(',').map(Number), im = el('img');
        im.src = src; im.alt = '';
        im.style.cssText = `position:absolute;left:${cx * pg.T}px;top:${cy * pg.T}px;width:${pg.T}px;height:${pg.T}px`;
        alvo.append(im);
      }
    }
    if (pg.draw) {
      const im = el('img'); im.src = pg.draw; im.alt = '';
      im.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
      bd.append(im);
    }
    const centros = {};
    for (const it of (pg.items || [])) {
      const w = el('div', it.t === 'txt' ? `bimg btxt${it.nota ? ' nota' : ''}` : it.t === 'ping' ? 'bimg bping' : 'bimg');
      if (it.t === 'txt') {
        const ed2 = el('div', 'bedit');
        ed2.innerText = it.text || '';
        if (it.color && !it.nota) ed2.style.color = it.color;
        w.append(ed2);
      } else if (it.t === 'ping') {
        w.innerHTML = `<i class="qd-ping-alvo"></i><b>PING ${String(it.n || '').replace(/[^\w-]/g, '')}</b>`;
      } else {
        const img = el('img'); img.src = it.src; img.alt = '';
        w.append(img);
      }
      w.style.left = `${it.x}px`; w.style.top = `${it.y}px`;
      if (it.w && it.t !== 'ping') w.style.width = `${it.w}px`;
      alvo.append(w);
      if (it.id) centros[it.id] = w;
    }
    // o mundo: mede o que tem (pedaços e coisas) e reduz pra caber na folha
    if (pg.mundo) {
      requestAnimationFrame(() => {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const w of alvo.children) { if (!(w instanceof HTMLElement)) continue; x0 = Math.min(x0, w.offsetLeft); y0 = Math.min(y0, w.offsetTop); x1 = Math.max(x1, w.offsetLeft + w.offsetWidth); y1 = Math.max(y1, w.offsetTop + w.offsetHeight); }
        if (x0 === Infinity) return;
        const m = 20, e = Math.min(1, (1860 - 2 * m) / (x1 - x0), (840 - 2 * m) / (y1 - y0));
        alvo.style.transform = `translate(${m - x0 * e}px,${m - y0 * e}px) scale(${e})`;
      });
    }
    // os links, como linhas retas entre os centros (medidos depois de as coisas entrarem na página)
    if ((pg.links || []).length) {
      const NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg');
      sv.setAttribute('viewBox', '0 0 1860 840');
      sv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible';
      if (pg.mundo) { sv.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:1px;pointer-events:none;overflow:visible'; sv.removeAttribute('viewBox'); }
      alvo.prepend(sv);
      requestAnimationFrame(() => {
        const c = (w) => ({ x: w.offsetLeft + w.offsetWidth / 2, y: w.offsetTop + w.offsetHeight / 2 });
        for (const l of pg.links) {
          const a = centros[l.a], b = centros[l.b];
          if (!a || !b) continue;
          const p = c(a), q = c(b), ln = document.createElementNS(NS, 'line');
          ln.setAttribute('x1', p.x); ln.setAttribute('y1', p.y); ln.setAttribute('x2', q.x); ln.setAttribute('y2', q.y);
          ln.setAttribute('stroke', '#4de1ff'); ln.setAttribute('stroke-width', '3'); ln.setAttribute('stroke-dasharray', '14 9');
          sv.append(ln);
        }
      });
    }
    sheet.append(bd); sc.append(sheet); root.append(sc);
  });

  document.body.append(root);
  document.body.classList.add('pm');
}

window.addEventListener('beforeprint', () => { if (!$('#print-root')) buildPrintPages(); });
window.addEventListener('afterprint', () => { $('#print-root')?.remove(); document.body.classList.remove('pm'); });

// PWA


