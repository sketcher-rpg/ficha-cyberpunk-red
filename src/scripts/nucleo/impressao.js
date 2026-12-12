/* ================= impressão: materializa todas as páginas ================= */
function buildPrintPages() {
  const root = el('div'); root.id = 'print-root';
  const notes = window.__notesPages ? window.__notesPages() : [];
  const boards = window.__boardPages ? window.__boardPages() : [];

  notes.forEach((pg, i) => {
    const sc = el('div', 'scaler print-pg');
    const sheet = el('section', 'sheet p4');
    sheet.append(el('div', 'phead', (notes.length > 1 ? `Anotações (${i + 1}/${notes.length})` : 'Anotações') + (pg.title ? ` — ${pg.title}` : '')));
    const pad2 = el('div', 'notepad');
    const ed = el('div', 'npedit');
    ed.innerHTML = pg.html || '';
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
    sheet.append(el('div', 'phead', (boards.length > 1 ? `Quadro Livre (${i + 1}/${boards.length})` : 'Quadro Livre') + (pg.title ? ` — ${pg.title}` : '')));
    // o quadro tem tamanho fixo (1860 × 840): as coisas soltas ficam no lugar; o fundo é o da página
    const bd = el('div', 'board');
    bd.dataset.fundo = pg.fundo || 'branco';
    bd.style.cssText = 'flex:none;width:1860px;height:840px;-webkit-print-color-adjust:exact;print-color-adjust:exact';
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
      bd.append(w);
      if (it.id) centros[it.id] = w;
    }
    // os links, como linhas retas entre os centros (medidos depois de as coisas entrarem na página)
    if ((pg.links || []).length) {
      const NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg');
      sv.setAttribute('viewBox', '0 0 1860 840');
      sv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
      bd.prepend(sv);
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


