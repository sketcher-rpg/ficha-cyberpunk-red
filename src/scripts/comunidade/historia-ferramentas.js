  // ---------- HISTÓRIA: as ferramentas do mestre iguais às do Quadro da ficha (scripts/historia/quadro.js) ----------
  // Laço, Link, Nota, Mão, borracha que apaga só o pedaço, Desfazer/Refazer, Limpar, tela cheia, dois dedos e o quadro
  // que cresce conforme anda. Tudo é guardado onde a História já ficava (servidor da sala; sem ele, sessoes/{sid}/quadro),
  // em campos a mais das mesmas coisas: `nota` (texto com cara de holograma), `liga` (ids ligados por uma linha), `n`
  // (número da marca) e `cortes` (onde o traço recomeça em pts). O Quadro da ficha continua só no navegador.

  // ----- o tamanho: cresce em pedaços; é de cada tela (não é guardado) e sempre cabe o que o servidor aceita -----
  const Q_PED = 800, Q_X0 = -4800, Q_Y0 = -4800, Q_X1 = 9600, Q_Y1 = 9200;
  function qLim() {
    const sid = S.sess && S.sess.id;
    if (!S.qLim || S.qLim.sid !== sid) S.qLim = { sid, x0: 0, y0: 0, x1: QW, y1: QH };
    return S.qLim;
  }
  function qLayout() {
    const t = S.ui.qTabua, m = S.ui.qMundo; if (!t || !m) return;
    const l = qLim(), w = l.x1 - l.x0, a = l.y1 - l.y0, z = S.qz || 0.4;
    Object.assign(t.style, { zoom: z, width: `${w}px`, height: `${a}px` });
    Object.assign(m.style, { left: `${-l.x0}px`, top: `${-l.y0}px` });
    m.style.setProperty('--q-ox', `${-l.x0}px`); m.style.setProperty('--q-oy', `${-l.y0}px`);
    for (const e of [S.ui.qGrade, S.ui.qSvg, S.ui.qLinks, S.ui.qLaser, S.ui.qFx]) {
      if (!e) continue;
      Object.assign(e.style, { left: `${l.x0}px`, top: `${l.y0}px`, width: `${w}px`, height: `${a}px` });
      if (e !== S.ui.qGrade) e.setAttribute('viewBox', `${l.x0} ${l.y0} ${w} ${a}`);
    }
    qRotulos();
    if (S.ui.qPct) S.ui.qPct.textContent = Math.round(z * 100) + '%';
  }
  // letras e números da grade: A1 é sempre o mesmo lugar; pra esquerda e pra cima vão com menos (-A, -1)
  const qLetra = (i) => (i < 0 ? '-' + qLetra(-i - 1) : (i > 25 ? qLetra(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26)));
  function qRotulos() {
    const g = S.ui.qGrade; if (!g) return;
    const l = qLim(), k = [l.x0, l.y0, l.x1, l.y1].join(); if (g.dataset.lim === k) return;
    g.dataset.lim = k;
    const n = (a, b) => Array.from({ length: (b - a) / 200 }, (_, i) => a / 200 + i);
    rc(g, n(l.x0, l.x1).map((i) => h('span', { class: 'cm-qcx', style: `left:${i * 200 - l.x0 + 10}px;top:${8 - l.y0}px`, text: qLetra(i) })),
      n(l.y0, l.y1).map((i) => h('span', { class: 'cm-qcy', style: `top:${i * 200 - l.y0 + 8}px;left:${12 - l.x0}px`, text: String(i < 0 ? i : i + 1) })));
  }
  // garante que o retângulo cabe; se cresceu pra esquerda ou pra cima, a tela não pula
  function qGarantir(x0, y0, x1, y1) {
    const l = qLim(), n = { ...l }, v = S.ui.qVista, z = S.qz || 0.4;
    while (n.x0 > x0 && n.x0 > Q_X0) n.x0 -= Q_PED;
    while (n.y0 > y0 && n.y0 > Q_Y0) n.y0 -= Q_PED;
    while (n.x1 < x1 && n.x1 < Q_X1) n.x1 += Q_PED;
    while (n.y1 < y1 && n.y1 < Q_Y1) n.y1 += Q_PED;
    if (n.x0 === l.x0 && n.y0 === l.y0 && n.x1 === l.x1 && n.y1 === l.y1) return false;
    S.qLim = n; qLayout();
    if (v && n.x0 !== l.x0) v.scrollLeft += (l.x0 - n.x0) * z;
    if (v && n.y0 !== l.y0) v.scrollTop += (l.y0 - n.y0) * z;
    return true;
  }
  // a tela perto da borda: mais quadro daquele lado
  function qCrescer() {
    const v = S.ui.qVista; if (!v || !v.clientWidth || !S.qz) return;
    const mx = v.clientWidth * 0.35, my = v.clientHeight * 0.35;
    for (let i = 0; i < 20; i++) {
      const l = qLim();
      if (!qGarantir(l.x0 - (v.scrollLeft < mx ? 1 : 0), l.y0 - (v.scrollTop < my ? 1 : 0),
        l.x1 + (v.scrollLeft + v.clientWidth > v.scrollWidth - mx ? 1 : 0), l.y1 + (v.scrollTop + v.clientHeight > v.scrollHeight - my ? 1 : 0))) break;
    }
  }
  // põe o ponto (x, y) do quadro no canto da tela
  function qCanto(x, y) {
    const v = S.ui.qVista; if (!v) return;
    const l = qLim(), z = S.qz || 0.4;
    v.scrollLeft = (x - l.x0) * z; v.scrollTop = (y - l.y0) * z;
    qCrescer();
  }
  // a caixa de uma coisa na tela, em pontos do quadro
  function qCaixa(el) {
    const r = el.getBoundingClientRect(), m = S.ui.qMundo.getBoundingClientRect(), z = S.qz || 0.4;
    return { x0: (r.left - m.left) / z, y0: (r.top - m.top) / z, x1: (r.right - m.left) / z, y1: (r.bottom - m.top) / z };
  }
  const qElDe = (id) => S.ui.qMundo && S.ui.qMundo.querySelector(`[data-id="${CSS.escape(id)}"]`);
  const qItem = (id) => (S.d.quadro || []).find((x) => x.id === id);
  function qCaixaDe(it) {
    if (it.tipo !== 'traco') { const el = qElDe(it.id); return el ? qCaixa(el) : null; }
    const p = it.pts || [], r = (it.esp || 6) / 2, c = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (let i = 0; i < p.length; i += 2) { c.x0 = Math.min(c.x0, p[i] - r); c.x1 = Math.max(c.x1, p[i] + r); c.y0 = Math.min(c.y0, p[i + 1] - r); c.y1 = Math.max(c.y1, p[i + 1] + r); }
    return p.length ? c : null;
  }
  function qCaixaDeTodos(its) {
    const cs = its.map(qCaixaDe).filter(Boolean); if (!cs.length) return null;
    return { x0: Math.min(...cs.map((c) => c.x0)), y0: Math.min(...cs.map((c) => c.y0)), x1: Math.max(...cs.map((c) => c.x1)), y1: Math.max(...cs.map((c) => c.y1)) };
  }

  // ----- histórico: o que ESTE mestre fez nesta sala (Desfazer não mexe no que os outros fizeram) -----
  // uma mudança: { id, antes, depois } com a coisa inteira (null = não existia) ou, com muda:true, só os campos mudados
  function qHist() {
    const sid = S.sess && S.sess.id;
    if (!S.qHist || S.qHist.sid !== sid) S.qHist = { sid, desf: [], ref: [], indo: false };
    return S.qHist;
  }
  function qAnotar(mud) {
    if (!mud.length || !S.mestre) return;
    const x = qHist(); x.desf.push(mud); if (x.desf.length > 40) x.desf.shift(); x.ref.length = 0;
    if (S.ui.qPintarBarra) S.ui.qPintarBarra();
  }
  async function qVoltar(refazer) {
    const x = qHist(), de = refazer ? x.ref : x.desf, para = refazer ? x.desf : x.ref;
    if (x.indo || S.qArrasto || !de.length) return;
    x.indo = true; S.qSel = null; S.qLaco = null;
    const op = de.pop(), inv = refazer ? op : op.map((m) => ({ ...m, antes: m.depois, depois: m.antes }));
    const ok = await salvar(() => qGravar(inv, true));
    (ok ? para : de).push(op); x.indo = false;
    pintarQuadro(); if (S.ui.qPintarBarra) S.ui.qPintarBarra();
  }
  // a mesa inteira vê: pergunta antes; dá pra voltar com o Desfazer
  async function qLimpar() {
    const its = S.d.quadro || []; if (!its.length) return;
    if (!(await confirmar('Limpar o quadro da História inteiro (desenhos, textos, notas, imagens e marcas, também as dos players)? Some pra mesa toda. Se for sem querer, o Desfazer traz de volta.', 'Limpar tudo'))) return;
    S.qSel = null; S.qLaco = null;
    await salvar(() => qTirar(its.map((x) => x.id)));
    pintarQuadro();
  }

  // ----- borracha: apaga só o pedaço por onde passa (o traço continua um só, com cortes) -----
  function qPartes(it) {
    const p = it.pts || [], cs = [0, ...(it.cortes || []).filter((c) => c > 0 && c < p.length), p.length];
    return cs.slice(1).map((c, i) => p.slice(cs[i], c)).filter((x) => x.length >= 4);
  }
  function qJuntar(partes) {
    let ps = partes.map((p) => p.map(Math.round));
    // o servidor aceita até 4000 números por traço: passou (muitos cortes), tira pontos do meio dos pedaços compridos
    for (let i = 0; i < 6 && ps.reduce((n, p) => n + p.length, 0) > 4000; i++) ps = ps.map((p) => (p.length <= 8 ? p : p.filter((_, j) => { const k = j >> 1; return k === 0 || k === (p.length >> 1) - 1 || k % 2 === 0; })));
    const pts = [], cortes = [];
    for (const p of ps) { if (pts.length) cortes.push(pts.length); pts.push(...p); }
    return { pts, cortes };
  }
  // tira das partes o que está a até r do ponto (cx, cy); devolve null se não pegou nada
  function qFurar(partes, cx, cy, r) {
    let mudou = false;
    const out = [];
    for (const p of partes) {
      let at = [];
      const fecha = () => { if (at.length >= 4) out.push(at); at = []; };
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i], ay = p[i + 1], dx = p[i + 2] - ax, dy = p[i + 3] - ay, fx = ax - cx, fy = ay - cy;
        const a = dx * dx + dy * dy, b = 2 * (fx * dx + fy * dy), c = fx * fx + fy * fy - r * r, d = b * b - 4 * a * c;
        let t0 = 2, t1 = 2; // o trecho [t0, t1] do segmento está dentro do círculo
        if (a === 0) { if (c <= 0) { t0 = 0; t1 = 1; } } else if (d > 0) { const q = Math.sqrt(d); t0 = (-b - q) / (2 * a); t1 = (-b + q) / (2 * a); }
        if (t0 >= 1 || t1 <= 0) { if (!at.length) at.push(ax, ay); at.push(p[i + 2], p[i + 3]); continue; }
        mudou = true;
        if (t0 > 0) { if (!at.length) at.push(ax, ay); at.push(ax + dx * t0, ay + dy * t0); }
        fecha();
        if (t1 < 1) at.push(ax + dx * t1, ay + dy * t1, p[i + 2], p[i + 3]);
      }
      fecha();
    }
    return mudou ? out : null;
  }
  const qRaio = () => Math.max(30, (S.qEsp || 9) * 1.8);
  // passa a borracha de a até b: muda na tela; o que mudou fica em ar.mexidos (id → partes) pra gravar no fim
  function qApagarDe(a, b, ar) {
    const r = qRaio(), n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (r / 2)));
    for (const it of S.d.quadro || []) {
      if (it.tipo !== 'traco' || !qPode(it)) continue;
      const e = (it.esp || 6) / 2, cx = ar.caixas.get(it.id) || qCaixaDe(it); if (!cx) continue;
      ar.caixas.set(it.id, cx);
      if (Math.max(a.x, b.x) + r < cx.x0 || Math.min(a.x, b.x) - r > cx.x1 || Math.max(a.y, b.y) + r < cx.y0 || Math.min(a.y, b.y) - r > cx.y1) continue;
      let ps = ar.mexidos.get(it.id) || qPartes(it), mudou = false;
      for (let i = 0; i <= n; i++) { const o = qFurar(ps, a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, r + e); if (o) { ps = o; mudou = true; } }
      if (!mudou) continue;
      ar.mexidos.set(it.id, ps);
      const el = qElDe(it.id), j = qJuntar(ps); if (el) el.setAttribute('d', qPts(j.pts, j.cortes));
    }
  }
  async function qApagarFim(ar) {
    const mud = [];
    for (const [id, ps] of ar.mexidos) {
      const it = qItem(id); if (!it) continue;
      if (!ps.length) mud.push({ id, antes: it, depois: null });
      else mud.push({ id, muda: true, antes: { pts: it.pts, cortes: it.cortes || [] }, depois: qJuntar(ps) });
    }
    if (mud.length) await salvar(() => qGravar(mud));
  }

  // ----- link: uma linha de dados entre duas coisas (guardada numa delas); de novo no mesmo par, desliga -----
  async function qLigar(a, b) {
    const x = qItem(a), y = qItem(b); if (!x || !y) return;
    const muda = (it, liga) => salvar(() => qMudar(it.id, { liga }));
    if ((x.liga || []).includes(b)) { await muda(x, x.liga.filter((i) => i !== b)); return; }
    if ((y.liga || []).includes(a)) { await muda(y, y.liga.filter((i) => i !== a)); return; }
    const [de, pra] = x.tipo === 'marca' && y.tipo !== 'marca' ? [y, x] : [x, y];
    await muda(de, [...(de.liga || []).filter(qItem), pra.id].slice(-60));
  }
  function qDesenharLinks() {
    const sv = S.ui.qLinks; if (!sv) return;
    const meio = (it) => { const c = it.tipo === 'marca' && qElDe(it.id) ? qCaixa(qElDe(it.id).firstElementChild) : qCaixaDe(it); return c && { x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2 }; };
    let s = '', i = 0;
    for (const it of S.d.quadro || []) for (const id of it.liga || []) {
      const o = qItem(id), p = o && meio(it), q = o && meio(o); if (!p || !q) continue;
      const mx = (p.x + q.x) / 2 + (q.y - p.y) * 0.15, my = (p.y + q.y) / 2 - (q.x - p.x) * 0.15;
      const d = `M${p.x.toFixed(1)} ${p.y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
      s += `<path class="cm-qlk" d="${d}"/><circle class="cm-qlk-luz" r="9"><animateMotion dur="${(2 + (i++ % 3) * 0.4).toFixed(1)}s" repeatCount="indefinite" path="${d}"/></circle>`;
    }
    sv.innerHTML = s;
  }

  // ----- laço: contorna e pega o que está dentro (o traço inteiro, se metade dele está dentro) -----
  const qLacoItens = () => (S.mestre && S.qLaco ? S.qLaco.map(qItem).filter(Boolean) : []);
  function qDentro(x, y, poly) {
    let d = false;
    for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
      const [ax, ay, bx, by] = [poly[i], poly[i + 1], poly[j], poly[j + 1]];
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) d = !d;
    }
    return d;
  }
  function qFecharLaco(poly) {
    const ids = [];
    if (poly.length >= 6) for (const it of S.d.quadro || []) {
      if (!qPode(it)) continue;
      if (it.tipo === 'traco') {
        const p = it.pts || []; let n = 0;
        for (let i = 0; i < p.length; i += 2) if (qDentro(p[i], p[i + 1], poly)) n++;
        if (n && n >= p.length / 4) ids.push(it.id);
      } else { const c = qCaixaDe(it); if (c && qDentro((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, poly)) ids.push(it.id); }
    }
    S.qLaco = ids.length ? ids : null;
  }
  function qPintarLaco() {
    const m = S.ui.qMundo; if (!m) return;
    m.querySelectorAll('.cm-qlacobox').forEach((e) => e.remove());
    const its = qLacoItens(); if (!its.length) return;
    its.forEach((it) => { const el = qElDe(it.id); if (el) el.classList.add('cm-qlac'); });
    const c = qCaixaDeTodos(its); if (!c) return;
    m.append(h('div', { class: 'cm-qlacobox', style: `left:${c.x0 - 14}px;top:${c.y0 - 14}px;width:${c.x1 - c.x0 + 28}px;height:${c.y1 - c.y0 + 28}px` }));
  }
  function qLacoArrastar(dx, dy) {
    for (const id of S.qLaco || []) { const el = qElDe(id); if (el) el.style.translate = `${dx}px ${dy}px`; }
    const b = S.ui.qMundo.querySelector('.cm-qlacobox'); if (b) b.style.translate = `${dx}px ${dy}px`;
    qDesenharLinks();
  }
  const qAndou = (it, dx, dy) => (it.tipo === 'traco' ? { pts: it.pts.map((v, i) => v + (i % 2 ? dy : dx)), cortes: it.cortes || [] } : { x: it.x + dx, y: it.y + dy });
  const qLacoMover = (dx, dy) => qGravar(qLacoItens().map((it) => ({ id: it.id, muda: true, antes: qAndou(it, 0, 0), depois: qAndou(it, dx, dy) })));
  async function qLacoApagar() {
    const ids = qLacoItens().map((x) => x.id); S.qLaco = null;
    if (ids.length) await salvar(() => qTirar(ids));
    pintarQuadro(); S.ui.qPintarBarra();
  }
  async function qLacoDuplicar() {
    const its = qLacoItens(); if (!its.length) return;
    const novo = new Map(its.map((it) => [it.id, qNovoId()]));
    let n = qNumeroMarca();
    const copias = its.map((it) => {
      const c = { ...it, ...qAndou(it, 40, 40), id: novo.get(it.id), autor: S.me, ts: agora() };
      delete c.liga; const liga = (it.liga || []).filter((i) => novo.has(i)).map((i) => novo.get(i)); if (liga.length) c.liga = liga;
      if (it.tipo === 'marca' && it.n) c.n = n++;
      return c;
    });
    if (await salvar(() => qPor(copias))) S.qLaco = copias.map((c) => c.id); // a cópia fica selecionada
    pintarQuadro(); S.ui.qPintarBarra();
  }
  async function qLacoPintar(cor) {
    const mud = qLacoItens().filter((it) => it.tipo !== 'imagem' && !it.nota && it.cor !== cor).map((it) => ({ id: it.id, muda: true, antes: { cor: it.cor || 'auto' }, depois: { cor } }));
    if (mud.length) { await salvar(() => qGravar(mud)); pintarQuadro(); }
  }
  // o número da próxima marca (as marcas são "01", "02"…, como os pings do Quadro da ficha)
  const qNumeroMarca = () => 1 + (S.d.quadro || []).reduce((m, x) => (x.tipo === 'marca' && x.n > m ? x.n : m), 0);

  // ----- tela cheia (só o quadro) e teclado -----
  function qCheia(on) {
    S.qCheia = on;
    if (S.ui.qCena) S.ui.qCena.classList.toggle('cm-qcheia', on);
    if (S.ui.qPintarBarra) S.ui.qPintarBarra();
    requestAnimationFrame(qCrescer);
  }
  const qNaTela = () => !!(S.ui.qCena && S.ui.qCena.isConnected && S.ui.qCena.getClientRects().length);
  aoEsc(46, () => {
    if (!qNaTela()) return false;
    if (S.qLaco || S.qLinkDe) { S.qLaco = null; S.qLinkDe = null; pintarQuadro(); S.ui.qPintarBarra(); return true; }
    if (S.qCheia) { qCheia(false); return true; }
    if (S.qAceso) { qAcender(false); return true; }
    return false;
  });
  // ----- ligado e apagado: o quadro só anda (rodinha, arrastar, dedo) depois de um clique nele; antes disso, a rodinha e o
  // dedo por cima dele rolam a página. Clicar fora ou Esc apaga; na tela cheia fica sempre ligado -----
  const qAceso = () => !!(S.qAceso || S.qCheia);
  function qAcender(on) {
    S.qAceso = on;
    if (S.ui.qCena) S.ui.qCena.classList.toggle('cm-qaceso', on);
  }
  document.addEventListener('pointerdown', (e) => {
    if (S.qAceso && S.ui.qCena && !S.ui.qCena.contains(e.target) && !e.target.closest('.cm-modal-fundo,.jn-bg,.cfm-bg')) qAcender(false);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || !S.mestre || !qNaTela() || document.querySelector('.jn-bg,.cfm-bg,.cm-modal-fundo')) return;
    const alvo = e.target;
    if (alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName))) return; // o campo tem o próprio desfazer
    const ctrl = e.ctrlKey || e.metaKey, tecla = e.key.toLowerCase();
    if (ctrl && tecla === 'z' && !e.shiftKey) { e.preventDefault(); qVoltar(false); }
    else if (ctrl && (tecla === 'y' || (tecla === 'z' && e.shiftKey))) { e.preventDefault(); qVoltar(true); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && qLacoItens().length) { e.preventDefault(); qLacoApagar(); }
  });
