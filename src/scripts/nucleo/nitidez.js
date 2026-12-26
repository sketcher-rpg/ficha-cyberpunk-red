/* ===== ficha nítida no celular =====
   Em pé, a ficha inteira cabe em ~20% do tamanho e o texto vira borrão. Aqui:
   - em pé ela já abre no tamanho de leitura: uma coluna do desenho ocupa a largura da tela. Rolando de lado, ela para
     no começo de uma coluna (SISTEMA.colunas), sem cortar nenhuma no meio;
   - tocar na ficha (página inteira) amplia na coluna tocada, no mesmo tamanho;
   - botões − / + / "Página inteira" no canto; tocar duas vezes num espaço vazio volta pra página inteira.
   A ampliação muda o tamanho de verdade (zoom do CSS), então o navegador redesenha tudo nítido. */
(() => {
  const PASSOS = [0.35, 0.45, 0.6, 0.8, 1, 1.25];
  const PADRAO = 0.45;
  const COLUNA = 550; // px do desenho que cabem na largura da tela no tamanho de leitura (a coluna mais larga tem 530)
  const stage = document.querySelector('.stage');
  if (!stage || typeof applyScale !== 'function') return;
  const emPe = () => celular() && !document.body.classList.contains('land');
  const folha = () => document.querySelector('.sheet.active');
  const ehPdf = () => { const s = folha(); return !!(s && s.classList.contains('pdfpage')); };
  const ampliada = () => zoomMode === 'manual';
  const leitura = () => (emPe() ? Math.min(0.85, Math.max(PADRAO, (document.documentElement.clientWidth - 8) / COLUNA)) : PADRAO);
  const lendo = () => ampliada() && emPe() && Math.abs(zoomVal - leitura()) < 0.001;
  const colunas = () => (SISTEMA.colunas || [])[sequencia.atual()] || [0];
  let querInteira = false; // escolheu ver a página inteira: girar o celular não desfaz
  let auto = false;        // está no tamanho de leitura: ele acompanha a largura da tela

  const b = (txt, tit, fn, cls) => { const e = document.createElement('button'); e.type = 'button'; e.className = 'zmc-b' + (cls ? ' ' + cls : ''); e.textContent = txt; e.title = tit; e.setAttribute('aria-label', tit); e.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); }); return e; };
  const ctl = document.createElement('div'); ctl.className = 'zmc'; ctl.hidden = true;
  const menos = b('−', 'Diminuir', () => passo(-1));
  const pct = document.createElement('span'); pct.className = 'zmc-pct';
  const mais = b('+', 'Aumentar', () => passo(1));
  const inteira = b('Página inteira', 'Ver a página inteira', verInteira, 'zmc-largo');
  const ampliar = b('Ampliar', 'Ampliar a ficha', () => { if (emPe()) ler(0); else aplicar(PADRAO, centro()); }, 'zmc-largo zmc-pri');
  const dica = document.createElement('span'); dica.className = 'zmc-dica'; dica.textContent = 'ou toque na ficha';
  ctl.append(ampliar, dica, menos, pct, mais, inteira);
  document.body.append(ctl);

  const centro = () => ({ x: innerWidth / 2, y: Math.min(innerHeight / 2, (folha() ? folha().getBoundingClientRect().bottom : innerHeight) - 40) });
  function aplicar(v, ancora) {
    const sh = folha();
    let rel = null;
    if (ancora && sh) { const r = sh.getBoundingClientRect(); rel = { x: (ancora.x - r.left) / r.width, y: (ancora.y - r.top) / r.height, cx: ancora.x, cy: ancora.y }; }
    if (v == null) zoomMode = 'fit'; else { zoomMode = 'manual'; zoomVal = v; }
    auto = lendo();
    applyScale();
    if (rel && sh) {
      const r = sh.getBoundingClientRect();
      stage.scrollLeft += (r.left + rel.x * r.width) - rel.cx;
      window.scrollBy(0, (r.top + rel.y * r.height) - rel.cy);
    } else if (v == null) { stage.scrollLeft = 0; }
    pintar();
  }
  // tamanho de leitura, com a coluna que tem o ponto x (px do desenho) encostada na esquerda da tela
  function ler(x, ancora) {
    querInteira = false;
    aplicar(leitura(), ancora);
    stage.scrollLeft = colunas().reduce((c, n) => (n <= x ? n : c), 0) * zoomVal;
  }
  function verInteira() { querInteira = true; aplicar(null); sequencia.rolarPara(sequencia.atual()); }
  // modo ajuda (celular): 1) página inteira pro player ver onde fica; 2) amplia no campo num tamanho que dá pra ler
  window.__cprAjudaCel = (el, etapa) => {
    if (!el || !celular() || !ehPdf()) return false;
    const sh = folha(); if (!sh || !sh.contains(el)) return false;
    if (etapa === 'inteira') { if (ampliada()) aplicar(null); sequencia.rolarPara(sequencia.atual()); return true; }
    const r = el.getBoundingClientRect(), esc = sh.getBoundingClientRect().width / 1920;
    if (!r.width || !esc) return false;
    const v = Math.max(0.35, Math.min(1, (innerWidth - 28) / (r.width / esc)));
    if (!ampliada() || r.width > innerWidth - 12) aplicar(v, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    const r2 = el.getBoundingClientRect();
    stage.scrollLeft += (r2.left + r2.width / 2) - innerWidth / 2;
    window.scrollBy({ left: 0, top: (r2.top + r2.height / 2) - innerHeight * 0.42, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return true;
  };
  function passo(d) {
    const atual = ampliada() ? zoomVal : 0, l = leitura();
    const passos = [...PASSOS.filter((x) => Math.abs(x - l) > 0.06), l].sort((a, b) => a - b); // o de leitura é um dos passos
    const v = d < 0 ? passos.filter((x) => x < atual - 0.001).pop() : passos.find((x) => x > atual + 0.001);
    if (v) aplicar(v, centro()); else if (d < 0) verInteira();
  }
  function pintar() {
    const mostra = celular() && ehPdf() && !document.body.classList.contains('comu-on') && !(document.getElementById('menu') || {}).classList?.contains('open');
    ctl.hidden = !mostra;
    document.body.classList.toggle('zm-ctl', mostra);
    const amp = ampliada();
    document.body.classList.toggle('zm-ampliada', amp && celular());
    document.body.classList.toggle('zm-toca', !amp && emPe());
    document.body.classList.toggle('zm-colunas', lendo());
    ampliar.hidden = dica.hidden = amp;
    dica.hidden = amp || !emPe();
    menos.hidden = pct.hidden = mais.hidden = inteira.hidden = !amp;
    pct.textContent = Math.round(zoomVal * 100) + '%';
  }
  // página inteira (em pé): tocar amplia ali; os campos só recebem toque depois de ampliar
  stage.addEventListener('click', (e) => {
    if (ampliada() || !emPe() || !ehPdf()) return;
    const sh = folha(); if (!sh || !sh.contains(e.target)) return;
    e.preventDefault();
    const r = sh.getBoundingClientRect();
    ler(((e.clientX - r.left) / r.width) * 1920, { x: e.clientX, y: e.clientY });
  });
  // ampliada: dois toques num espaço sem campo voltam pra página inteira
  stage.addEventListener('dblclick', (e) => {
    if (!ampliada() || !celular() || !ehPdf()) return;
    if (e.target.closest('input,textarea,select,button,label,[contenteditable]')) return;
    verInteira();
  });
  // girou o celular: deitado a página inteira já dá pra ler; em pé volta pro tamanho de leitura
  // (alguns avisam da posição nova antes de trocar a largura, por isso o tamanho é conferido de novo)
  let estavaEmPe = null, larg = innerWidth;
  function conferir() {
    const pe = emPe(), virou = pe !== estavaEmPe;
    const mudou = Math.abs(innerWidth - larg) > 80;
    estavaEmPe = pe; larg = innerWidth;
    if (pe && !querInteira && (virou || (auto && ampliada() && !lendo()))) aplicar(leitura());
    else if (celular() && !pe && ampliada() && (virou || mudou)) aplicar(null);
    else pintar();
  }
  // as marcas onde a rolagem de lado para (o CSS só liga elas no tamanho de leitura)
  document.querySelectorAll('#stage > .scaler').forEach((sc, i) => {
    for (const x of (SISTEMA.colunas || [])[i] || []) { const m = document.createElement('i'); m.className = 'zm-col'; m.style.left = `${x / 19.2}%`; sc.append(m); }
  });
  addEventListener('resize', conferir);
  addEventListener('sk:pagina', (e) => { if (celular() && !e.detail.rolando) stage.scrollLeft = 0; setTimeout(pintar, 0); });
  new MutationObserver(conferir).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  const mn = document.getElementById('menu'); if (mn) new MutationObserver(pintar).observe(mn, { attributes: true, attributeFilter: ['class'] });
  conferir();
})();

(() => {
  if (typeof applyScale !== 'function') return;
  /* ===== zoom na ficha com Ctrl + rodinha (ou pinça do touchpad) e Ctrl + / Ctrl −, aproximando onde está o mouse =====
     Só a ficha aumenta (a barra de cima fica do tamanho normal) e o ponto embaixo do mouse continua no lugar. */
  const toque = () => matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
  // a página embaixo do ponto (com as páginas em sequência, duas podem estar na tela); no vão entre elas, a aberta
  const fichaAberta = (x, y) => { const e = x == null ? null : document.elementFromPoint(x, y), sh = (e && e.closest('.sheet')) || document.querySelector('.sheet.active'); return sh && sh.classList.contains('pdfpage') && !document.body.classList.contains('comu-on') && !document.body.classList.contains('cartoes') ? sh : null; };
  let mx = innerWidth / 2, my = innerHeight / 2;
  addEventListener('mousemove', (e) => { mx = e.clientX; my = e.clientY; }, { passive: true });
  let ancora = null;
  function zoomEm(fator, cx, cy) {
    const sh = fichaAberta(cx, cy); if (!sh) return false;
    const r = sh.getBoundingClientRect();
    const atual = r.width / 1920;
    const fit = encaixe();
    let novo = Math.min(ZMAX, Math.max(ZMIN, atual * fator));
    // ponto da ficha embaixo do mouse (em px da ficha sem escala). Durante um mesmo gesto o ponto fica guardado:
    // enquanto a ficha ainda é mais estreita que a tela ela fica centralizada e não dá pra segurar o ponto,
    // mas assim que der pra rolar ele volta pra baixo do mouse.
    let px, py;
    if (ancora && ancora.sh === sh && Math.abs(ancora.cx - cx) < 4 && Math.abs(ancora.cy - cy) < 4 && Date.now() - ancora.t < 1500) { px = ancora.px; py = ancora.py; }
    else { px = Math.min(1920, Math.max(0, (cx - r.left) / atual)); py = Math.min(1080, Math.max(0, (cy - r.top) / atual)); }
    ancora = { sh, px, py, cx, cy, t: Date.now() };
    // passando pelo tamanho que cabe na tela, ele "gruda" ali um instante; dá pra continuar afastando até 20%
    if (Math.abs(novo - fit) < 0.015) { zoomMode = 'fit'; } else { zoomMode = 'manual'; zoomVal = novo; }
    applyScale();
    const r2 = sh.getBoundingClientRect(), s2 = r2.width / 1920;
    const st = document.querySelector('.stage');
    if (st) st.scrollLeft += (r2.left + px * s2) - cx;
    window.scrollBy({ left: 0, top: (r2.top + py * s2) - cy, behavior: 'instant' });
    selo(Math.round(s2 * 100));
    return true;
  }
  // mostra o tamanho por um instante, perto do mouse
  const badge = document.createElement('div'); badge.className = 'zm-selo'; badge.hidden = true; document.body.append(badge);
  let tSelo = 0;
  function selo(pct) {
    badge.textContent = pct + '%'; badge.hidden = false;
    badge.style.left = Math.min(innerWidth - 70, mx + 14) + 'px'; badge.style.top = Math.min(innerHeight - 40, my + 14) + 'px';
    clearTimeout(tSelo); tSelo = setTimeout(() => { badge.hidden = true; }, 900);
  }
  addEventListener('wheel', (e) => {
    if (!e.ctrlKey || toque() || !fichaAberta(e.clientX, e.clientY)) return;
    e.preventDefault();
    // rodinha: ~10% por clique; pinça do touchpad manda passos pequenos
    const passo = Math.max(-1, Math.min(1, -e.deltaY / (e.deltaMode === 1 ? 3 : 100)));
    zoomEm(Math.pow(1.12, passo), e.clientX, e.clientY);
  }, { passive: false });
  addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || toque() || !fichaAberta(mx, my)) return;
    const k = e.key;
    if (k === '+' || k === '=' || k === 'Add') { e.preventDefault(); zoomEm(1.15, mx, my); }
    else if (k === '-' || k === '_' || k === 'Subtract') { e.preventDefault(); zoomEm(1 / 1.15, mx, my); }
    else if (k === '0' && zoomMode === 'manual') { e.preventDefault(); zoomMode = 'fit'; applyScale(); sequencia.rolarPara(sequencia.atual()); const st = document.querySelector('.stage'); if (st) st.scrollLeft = 0; selo(Math.round((document.querySelector('.sheet.active').getBoundingClientRect().width / 1920) * 100)); }
  });

  /* ===== mãozinha: segurar o botão direito e arrastar move a ficha, como num leitor de PDF =====
     Só no PC (mouse) e só quando a página não cabe na tela (com zoom). Um clique direito sem arrastar continua
     abrindo o menu do navegador (no Windows ele aparece ao soltar o botão). No Mac/Linux o menu abre ao apertar,
     então ali ele só fica de fora em cima de um campo, pra copiar e colar continuar funcionando. */
  const MEXEU = 4; // px até virar arrasto
  let mao = null, arrastou = false;
  const editavel = (el) => !!(el && el.closest && el.closest('input,textarea,select,[contenteditable]'));
  const rola = (st, sh) => st.scrollWidth > st.clientWidth + 1 || sh.getBoundingClientRect().height > innerHeight - sequencia.barra();
  function soltar() {
    if (!mao) return;
    if (mao.capa) mao.capa.remove();
    arrastou = mao.mexeu;
    mao = null;
    setTimeout(() => { arrastou = false; }, 400); // o menu do Windows chega logo depois de soltar
  }
  addEventListener('pointerdown', (e) => {
    if (e.button !== 2 || e.pointerType !== 'mouse' || toque()) return;
    const st = e.target.closest && e.target.closest('.stage'), sh = st && fichaAberta(e.clientX, e.clientY);
    if (!sh || !rola(st, sh)) return;
    mao = { id: e.pointerId, x: e.clientX, y: e.clientY, sl: st.scrollLeft, sy: scrollY, st, mexeu: false, capa: null };
  }, true);
  addEventListener('pointermove', (e) => {
    if (!mao || e.pointerId !== mao.id) return;
    if (!(e.buttons & 2)) { soltar(); return; }
    const dx = e.clientX - mao.x, dy = e.clientY - mao.y;
    if (!mao.mexeu) {
      if (Math.abs(dx) < MEXEU && Math.abs(dy) < MEXEU) return;
      mao.mexeu = true;
      // capa invisível por cima de tudo: mostra a mão fechada e não deixa o arrasto passar por cima dos campos
      const c = document.createElement('div');
      c.className = 'zm-mao';
      c.style.cssText = 'position:fixed;inset:0;z-index:2147483646;cursor:grabbing;background:transparent';
      document.body.append(c); mao.capa = c;
      try { c.setPointerCapture(e.pointerId); } catch (_) { /* sem captura: os eventos ainda chegam pela janela */ }
    }
    e.preventDefault();
    mao.st.scrollLeft = mao.sl - dx;
    window.scrollTo({ left: scrollX, top: mao.sy - dy, behavior: 'instant' });
  }, true);
  addEventListener('pointerup', (e) => { if (mao && e.pointerId === mao.id && !(e.buttons & 2)) soltar(); }, true);
  addEventListener('pointercancel', (e) => { if (mao && e.pointerId === mao.id) soltar(); }, true);
  addEventListener('blur', soltar);
  addEventListener('contextmenu', (e) => {
    if (arrastou) { e.preventDefault(); arrastou = false; return; }      // Windows: soltou depois de arrastar
    if (mao && !mao.mexeu && !editavel(e.target)) e.preventDefault();  // Mac/Linux: o menu viria antes do arrasto
  }, true);
})();
