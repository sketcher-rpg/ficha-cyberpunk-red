/* ================= quadro livre (história): a mesa tática, com páginas =================
   O quadro tem tamanho fixo (QW × QH pontos) e aparece com zoom dentro da tela (moldura de HUD da criação, hud.js):
   encaixado, mais perto (+/−, pinça com dois dedos) e arrastado (Mão ou dois dedos). No celular em pé ele enche a
   altura e rola pro lado; "tela cheia" esconde o resto do site.
   Camadas: o desenho (canvas, transparente, salvo por página), as linhas de link (svg), as coisas soltas (notas de
   holograma, textos, imagens, pings) e o canvas de efeitos (laser, laço, régua sendo puxada).
   Ferramentas: Neon (traço com brilho e miolo branco), Caneta, Borracha, Laço (contorna: o desenho de dentro vira um
   pedaço solto e as coisas de dentro vão junto; arrasta, Apagar, Duplicar, Cor, OK), Link (toca numa coisa e noutra:
   uma linha de dados liga as duas e acompanha quando elas andam), Ping (alvo pulsando numerado), Laser (some sozinho),
   Régua (linha reta com a distância: 40 pontos = 1 m, a grade tática), Mão, Nota, Texto, Imagem, Desfazer/Refazer.
   Cada página guarda desenho, coisas, links, título e fundo (grade tática, relevo, hexágonos, circuito, papel branco).
   As páginas antigas (desenho em JPEG sobre branco) ganham o fundo branco e o branco do desenho vira transparente. */
const BOARD_KEY = chaveLocal('quadro');
const BOARD_OLD = SISTEMA.id === 'cpr' ? 'cpr-quadro-v1' : null; // quadro da versão bem antiga (só do CPR)
const QW = 1860, QH = 840;
const QD_FUNDOS = [['grade', 'Grade tática'], ['relevo', 'Mapa de relevo'], ['hex', 'Hexágonos'], ['circuito', 'Circuito'], ['branco', 'Papel branco']];
const QD_CORES = [['ficha', 'Cor da ficha'], ['#4de1ff', 'Ciano'], ['#7cff6b', 'Verde'], ['#ffd23f', 'Amarelo'], ['#ffffff', 'Branco'], ['#111111', 'Preto']];
const QD_TRACOS = [[3, 'fino'], [6, 'médio'], [12, 'grosso'], [22, 'marcador']];

function setupBoard() {
  const cv = $('#board-canvas');
  if (!cv) return;
  const $$ = (q) => [...document.querySelectorAll(q)];
  const ctx = cv.getContext('2d');
  const fx = $('#board-fx'), fxc = fx.getContext('2d');
  const board = $('#board'), area = $('#qd-area'), palco = $('#qd-palco'), tela = $('#qd-tela'), svgLinks = $('#qd-links');
  const sheet = cv.closest('.sheet'), mira = $('#qd-mira');
  let tool = 'neon', corEsc = 'ficha', espessura = 6, drawing = false, last = null, inicio = null;
  let saveT = null, topZ = 10, rendered = false;
  const desfazer = [], refazer = [];
  let bPages = [{ draw: '', items: [], links: [], fundo: 'grade' }];
  let bCur = 0;
  let drawDirty = true;
  const cor = () => (corEsc === 'ficha' ? corDaFicha() : corEsc);

  // carrega as páginas salvas (migra o formato antigo de quadro único)
  try {
    let d = JSON.parse(localStorage.getItem(BOARD_KEY) || 'null');
    if (!d) {
      const old = BOARD_OLD && JSON.parse(localStorage.getItem(BOARD_OLD) || 'null');
      if (old) { d = { cur: 0, pages: [old] }; localStorage.removeItem(BOARD_OLD); }
    }
    if (d && Array.isArray(d.pages) && d.pages.length) {
      bPages = d.pages.map((p) => ({ ...p, fundo: p.fundo || 'branco', links: p.links || [] }));
      bCur = Math.min(Math.max(d.cur | 0, 0), bPages.length - 1);
    }
  } catch { /* corrompido — começa do zero */ }

  const toCanvas = (e) => {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (QW / r.width), y: (e.clientY - r.top) * (QH / r.height) };
  };
  const escala = () => board.getBoundingClientRect().width / QW || 1;
  const scheduleBoardSave = () => { clearTimeout(saveT); saveT = setTimeout(saveBoard, 600); };
  const novoId = () => `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  // o desenho vai transparente (WebP; onde não tem, PNG): o fundo é da página, não do desenho
  function encodeDraw() {
    if (!sel || !sel.c) return cv.toDataURL('image/webp', 0.92);
    const c = document.createElement('canvas'); c.width = QW; c.height = QH;
    const x = c.getContext('2d'); x.drawImage(cv, 0, 0); x.drawImage(sel.c, sel.x, sel.y);
    return c.toDataURL('image/webp', 0.92);
  }
  function snapshot() {
    if (!rendered) return; // quadro nunca exibido: o conteúdo salvo ainda é a verdade
    const items = itensAgora();
    const draw = drawDirty || (sel && sel.c) ? encodeDraw() : (bPages[bCur]?.draw || '');
    if (!sel || !sel.c) drawDirty = false;
    const ids = new Set(items.map((i) => i.id));
    const links = (bPages[bCur]?.links || []).filter((l) => ids.has(l.a) && ids.has(l.b));
    bPages[bCur] = { ...(bPages[bCur] || {}), draw, items, links };
  }
  function itensAgora() {
    return [...board.querySelectorAll('.bimg')].map((w) => {
      const base = { id: w.dataset.id, x: parseFloat(w.style.left), y: parseFloat(w.style.top), w: parseFloat(w.style.width) };
      if (w.classList.contains('bping')) return { t: 'ping', n: w.dataset.n, ...base };
      if (w.classList.contains('btxt')) {
        const o = { t: 'txt', text: w.querySelector('.bedit').innerText, color: w.querySelector('.bedit').style.color || '', ...base };
        if (w.classList.contains('nota')) o.nota = true;
        return o;
      }
      return { t: 'img', src: w.querySelector('img').src, ...base };
    });
  }
  // desfazer/refazer: foto do desenho, das coisas e dos links
  function foto() {
    const c = document.createElement('canvas'); c.width = QW; c.height = QH;
    c.getContext('2d').drawImage(cv, 0, 0);
    return { c, items: itensAgora(), links: JSON.parse(JSON.stringify(bPages[bCur]?.links || [])) };
  }
  function guardar() {
    if (!rendered) return;
    desfazer.push(foto());
    if (desfazer.length > 15) desfazer.shift();
    refazer.length = 0;
    botoesHistoria();
  }
  function aplicar(s) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, QW, QH);
    ctx.drawImage(s.c, 0, 0);
    board.querySelectorAll('.bimg').forEach((w) => w.remove());
    bPages[bCur].links = s.links;
    for (const it of s.items) addItem(it);
    drawDirty = true;
    desenharLinks();
    scheduleBoardSave();
  }
  function botoesHistoria() { $('#bt-undo').disabled = !desfazer.length; $('#bt-redo').disabled = !refazer.length; }
  function persist() {
    try {
      localStorage.setItem(BOARD_KEY, JSON.stringify({ cur: bCur, pages: bPages }));
      scheduleSave(); // atualiza o status "salvo às…"
    } catch { status.textContent = 'Quadro grande demais pro armazenamento do navegador'; }
  }
  function saveBoard() { snapshot(); persist(); }

  // desenho antigo (JPEG sobre branco): o branco vira transparente
  function semBranco() {
    const d = ctx.getImageData(0, 0, QW, QH), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const m = Math.min(p[i], p[i + 1], p[i + 2]);
      if (m > 200) p[i + 3] = Math.round(255 * Math.max(0, (245 - m) / 45));
    }
    ctx.putImageData(d, 0, 0);
  }
  function renderPage(i) {
    soltarSelecao(true);
    bCur = Math.max(0, Math.min(i, bPages.length - 1));
    desfazer.length = 0; refazer.length = 0; botoesHistoria();
    ctx.clearRect(0, 0, QW, QH);
    drawDirty = false; // a tela agora espelha exatamente o desenho salvo desta página
    board.querySelectorAll('.bimg').forEach((w) => w.remove());
    const pg = bPages[bCur] || { draw: '', items: [], links: [] };
    pg.links = pg.links || [];
    board.dataset.fundo = pg.fundo || 'branco';
    if (pg.draw) {
      const im = new Image();
      im.onload = () => {
        ctx.drawImage(im, 0, 0, QW, QH);
        if (/^data:image\/jpe?g/.test(pg.draw)) { semBranco(); drawDirty = true; scheduleBoardSave(); }
      };
      im.src = pg.draw;
    }
    for (const it of (pg.items || [])) addItem(it);
    desenharLinks();
    updateBar();
    persist();
  }
  function addItem(it) {
    if (!it.id) it.id = novoId();
    if (it.t === 'txt') addText(it);
    else if (it.t === 'ping') addPing(it);
    else addImage(it.src, it);
  }

  // ---------- páginas: chips PG-01, PG-02… ----------
  function updateBar() {
    $('#bp-chips').replaceChildren(...bPages.map((p, k) => {
      const b = el('button', `qd-pg${k === bCur ? ' on' : ''}`, `PG-${String(k + 1).padStart(2, '0')}`);
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(k === bCur));
      b.title = p.title || `Página ${k + 1}`;
      b.addEventListener('click', () => gotoPage(k));
      return b;
    }));
    if (document.activeElement !== $('#bp-title')) $('#bp-title').value = (bPages[bCur] && bPages[bCur].title) || '';
    $('#qd-fundo').value = (bPages[bCur] && bPages[bCur].fundo) || 'branco';
    $('#bp-del').disabled = bPages.length <= 1;
  }
  function gotoPage(i) {
    if (i === bCur || i < 0 || i >= bPages.length) return;
    soltarSelecao(true);
    snapshot(); // guarda a página atual antes de trocar
    if (!rendered) { bCur = i; updateBar(); persist(); return; }
    renderPage(i);
  }
  $('#qd-fundo').replaceChildren(...QD_FUNDOS.map(([v, n]) => { const o = el('option', '', n); o.value = v; return o; }));
  $('#qd-fundo').addEventListener('change', (e) => {
    bPages[bCur].fundo = e.target.value;
    board.dataset.fundo = e.target.value;
    persist();
  });
  $('#bp-add').addEventListener('click', () => {
    soltarSelecao(true);
    snapshot();
    bPages.push({ draw: '', items: [], links: [], title: '', fundo: 'grade' });
    if (!rendered) { bCur = bPages.length - 1; updateBar(); persist(); return; }
    renderPage(bPages.length - 1);
    $('#bp-title').focus();
  });
  $('#bp-del').addEventListener('click', async () => {
    if (bPages.length <= 1) return;
    if (!(await confirmar(`Apagar a página ${bCur + 1} do quadro? Isso não tem volta.`))) return;
    soltarSelecao(true, true);
    bPages.splice(bCur, 1);
    const alvo = Math.min(bCur, bPages.length - 1);
    if (!rendered) { bCur = alvo; updateBar(); persist(); return; }
    renderPage(alvo);
  });
  $('#bp-title').addEventListener('input', (e) => {
    if (!bPages[bCur]) bPages[bCur] = { draw: '', items: [], links: [] };
    bPages[bCur].title = e.target.value;
    const c = $('#bp-chips').children[bCur];
    if (c) c.title = e.target.value || `Página ${bCur + 1}`;
    persist();
  });
  $('#bp-title').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });

  // ---------- zoom e tela ----------
  let k = 1, encaixado = true;
  function encaixe() {
    const w = palco.clientWidth, h = palco.clientHeight;
    if (!w || !h) return 1;
    // no celular em pé (ou tela mais alta que larga), enche a altura e rola pro lado; senão, cabe inteiro
    return document.body.classList.contains('mob') || h > w ? h / QH : Math.min(w / QW, h / QH);
  }
  function zoom(novo, cx, cy) {
    const antes = k, minimo = encaixe();
    // nunca menor que o encaixe: o quadro sempre preenche a tela (no celular em pé, a altura toda)
    k = Math.max(minimo, Math.min(3, novo));
    if (k <= minimo + 0.001) encaixado = true;
    // mantém o ponto (cx, cy) do palco no mesmo lugar
    const px = cx == null ? palco.clientWidth / 2 : cx, py = cy == null ? palco.clientHeight / 2 : cy;
    const lx = (palco.scrollLeft + px - area.offsetLeft) / antes, ly = (palco.scrollTop + py - area.offsetTop) / antes;
    area.style.width = `${Math.round(QW * k)}px`;
    area.style.height = `${Math.round(QH * k)}px`;
    board.style.transform = `scale(${k})`;
    palco.scrollLeft = lx * k - px + area.offsetLeft;
    palco.scrollTop = ly * k - py + area.offsetTop;
    $('#qd-encaixar').textContent = `${Math.round(k * 100)}%`;
    $('#qd-encaixar').setAttribute('aria-label', `Encaixar o quadro (zoom ${Math.round(k * 100)}%)`);
  }
  function reencaixar(centro) {
    encaixado = true;
    zoom(encaixe());
    if (centro) { palco.scrollLeft = (area.offsetWidth - palco.clientWidth) / 2; palco.scrollTop = 0; }
  }
  if (window.ResizeObserver) new ResizeObserver(() => { if (encaixado || k < encaixe()) reencaixar(); }).observe(palco);
  $('#qd-mais').addEventListener('click', () => { encaixado = false; zoom(k * 1.25); });
  $('#qd-menos').addEventListener('click', () => { encaixado = false; zoom(k / 1.25); });
  $('#qd-encaixar').addEventListener('click', () => reencaixar(true));
  palco.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const r = palco.getBoundingClientRect();
    encaixado = false;
    zoom(k * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  // tela cheia: esconde o resto do site (Esc volta)
  function cheia(on) {
    document.body.classList.toggle('qd-cheio', on);
    $('#qd-cheia').setAttribute('aria-pressed', String(on));
    requestAnimationFrame(() => reencaixar(true));
  }
  $('#qd-cheia').addEventListener('click', () => cheia(!document.body.classList.contains('qd-cheio')));
  aoEsc(45, () => {
    if (sel) { soltarSelecao(); return true; }
    if (document.body.classList.contains('qd-cheio')) { cheia(false); return true; }
    return false;
  });
  // a moldura de HUD (a mesma da criação)
  // duas: a de trás pinta o painel com o recorte dos cantos, a da frente desenha as linhas por cima do quadro
  setTimeout(() => {
    if (!window.__criacaoHud) return;
    window.__criacaoHud.moldura(tela).svg.classList.add('qd-hud-fundo');
    window.__criacaoHud.moldura(tela);
  }, 0);

  // ---------- ferramentas ----------
  function setTool(t) {
    if (t !== 'laco') soltarSelecao();
    tool = t; linkDe = null; marcarLink();
    board.dataset.tool = t;
    $$('#qd-dock .qd-t').forEach((b) => { const on = b.dataset.tool === t; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  }
  $$('#qd-dock .qd-t').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
  $('#qd-maisbt').addEventListener('click', () => {
    const d = $('#qd-dock'), on = !d.classList.contains('aberto');
    d.classList.toggle('aberto', on);
    $('#qd-maisbt').setAttribute('aria-expanded', String(on));
  });
  $('#qd-cores').replaceChildren(...QD_CORES.map(([v, n]) => {
    const b = el('button', `qd-cor${v === corEsc ? ' on' : ''}`);
    b.type = 'button'; b.title = n; b.setAttribute('aria-label', n); b.dataset.cor = v;
    b.style.setProperty('--c', v === 'ficha' ? 'var(--red)' : v);
    b.addEventListener('click', () => escolherCor(v));
    return b;
  }), (() => {
    const l = el('label', 'qd-cor qd-outra'); l.title = 'Outra cor';
    const i = el('input'); i.type = 'color'; i.value = '#ff3b4e'; i.setAttribute('aria-label', 'Outra cor');
    i.addEventListener('input', () => { l.style.setProperty('--c', i.value); escolherCor(i.value); });
    l.append(i);
    return l;
  })());
  function escolherCor(v) {
    corEsc = v;
    $$('#qd-cores .qd-cor').forEach((b) => b.classList.toggle('on', b.dataset.cor === v || (b.classList.contains('qd-outra') && !QD_CORES.some(([c]) => c === v))));
    if (sel && sel.c) pintarSelecao();
    if (!['neon', 'caneta', 'regua'].includes(tool)) setTool('neon');
  }
  $('#bt-traco').addEventListener('click', () => {
    const i = (QD_TRACOS.findIndex((t) => t[0] === espessura) + 1) % QD_TRACOS.length;
    espessura = QD_TRACOS[i][0];
    $('#bt-traco').textContent = `Traço: ${QD_TRACOS[i][1]}`;
  });
  $('#bt-undo').addEventListener('click', () => {
    soltarSelecao(true);
    const s = desfazer.pop();
    if (!s) return;
    refazer.push(foto());
    aplicar(s); botoesHistoria();
  });
  $('#bt-redo').addEventListener('click', () => {
    soltarSelecao(true);
    const s = refazer.pop();
    if (!s) return;
    desfazer.push(foto());
    aplicar(s); botoesHistoria();
  });
  // atalhos: Ctrl+Z desfaz, Ctrl+Y ou Ctrl+Shift+Z refaz, Delete apaga a seleção do laço
  // (só com o quadro na tela e fora de campo de texto, que tem o próprio desfazer)
  document.addEventListener('keydown', (e) => {
    if (!document.body.classList.contains('on-board') || e.defaultPrevented) return;
    const alvo = e.target;
    if (alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName))) return;
    const ctrl = e.ctrlKey || e.metaKey, tecla = e.key.toLowerCase();
    if (ctrl && tecla === 'z' && !e.shiftKey) { e.preventDefault(); $('#bt-undo').click(); }
    else if (ctrl && (tecla === 'y' || (tecla === 'z' && e.shiftKey))) { e.preventDefault(); $('#bt-redo').click(); }
    else if (sel && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); apagarSelecao(); }
  });
  $('#bt-clear').addEventListener('click', async () => {
    if (!(await confirmar('Limpar a página atual do quadro (desenhos, notas, pings, textos e imagens)?'))) return;
    soltarSelecao(true, true);
    guardar();
    drawDirty = true;
    ctx.clearRect(0, 0, QW, QH);
    board.querySelectorAll('.bimg').forEach((w) => w.remove());
    bPages[bCur].links = [];
    desenharLinks();
    saveBoard();
  });
  $('#bt-nota').addEventListener('click', () => { guardar(); addText(null, { nota: true }); scheduleBoardSave(); });
  $('#bt-text').addEventListener('click', () => { guardar(); addText(); scheduleBoardSave(); });

  // ---------- desenhar ----------
  function tracar(a, b) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (tool === 'borracha') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = Math.max(30, espessura * 3);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      return;
    }
    ctx.globalCompositeOperation = 'source-over';
    const c = cor();
    if (tool === 'neon') {
      ctx.save();
      ctx.shadowColor = c; ctx.shadowBlur = espessura * 2.4;
      ctx.strokeStyle = c; ctx.lineWidth = espessura * 1.4;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = Math.max(1.5, espessura * 0.45);
    } else { ctx.strokeStyle = c; ctx.lineWidth = espessura; }
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  // régua: linha com pontas e a distância (40 pontos = 1 m, a grade tática)
  function regua(x, a, b, preview) {
    const c = cor(), d = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
    x.save();
    x.lineCap = 'round';
    x.strokeStyle = c; x.lineWidth = Math.max(2, espessura * 0.6);
    if (preview) x.setLineDash([12, 8]);
    x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke();
    x.setLineDash([]);
    for (const p of [a, b]) {
      x.beginPath(); x.moveTo(p.x + Math.cos(ang + Math.PI / 2) * 10, p.y + Math.sin(ang + Math.PI / 2) * 10);
      x.lineTo(p.x - Math.cos(ang + Math.PI / 2) * 10, p.y - Math.sin(ang + Math.PI / 2) * 10); x.stroke();
    }
    const txt = `${(d / 40).toFixed(1).replace('.', ',')} m`;
    x.font = '700 22px monospace';
    const tw = x.measureText(txt).width, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - 16;
    x.fillStyle = 'rgba(0,0,0,.7)'; x.fillRect(mx - tw / 2 - 6, my - 18, tw + 12, 26);
    x.fillStyle = c; x.fillText(txt, mx - tw / 2, my + 2);
    x.restore();
  }

  // ---------- efeitos (laser, laço, régua sendo puxada) ----------
  const lasers = [];
  let laco = null, reguaFim = null, fxRaf = 0;
  function fxPedir() { if (!fxRaf) fxRaf = requestAnimationFrame(fxQuadro); }
  function fxQuadro() {
    fxRaf = 0;
    const agora = performance.now();
    fxc.clearRect(0, 0, QW, QH);
    for (let i = lasers.length - 1; i >= 0; i--) {
      const l = lasers[i], a = l.fim ? 1 - (agora - l.fim) / 1500 : 1;
      if (a <= 0) { lasers.splice(i, 1); continue; }
      if (l.p.length < 2) continue;
      fxc.save();
      fxc.globalAlpha = a; fxc.lineCap = 'round'; fxc.lineJoin = 'round';
      fxc.shadowColor = '#7cff6b'; fxc.shadowBlur = 16; fxc.strokeStyle = '#7cff6b'; fxc.lineWidth = 8;
      fxc.beginPath(); fxc.moveTo(l.p[0].x, l.p[0].y); for (const q of l.p) fxc.lineTo(q.x, q.y); fxc.stroke();
      fxc.shadowBlur = 0; fxc.strokeStyle = '#fff'; fxc.lineWidth = 2.5; fxc.stroke();
      fxc.restore();
    }
    if (laco && laco.length > 1) {
      fxc.save();
      fxc.setLineDash([10, 8]); fxc.lineDashOffset = -agora / 25;
      fxc.strokeStyle = '#4de1ff'; fxc.lineWidth = 2.5; fxc.fillStyle = 'rgba(77,225,255,.08)';
      fxc.beginPath(); fxc.moveTo(laco[0].x, laco[0].y); for (const q of laco) fxc.lineTo(q.x, q.y); fxc.closePath(); fxc.fill(); fxc.stroke();
      fxc.restore();
    }
    if (inicio && reguaFim) regua(fxc, inicio, reguaFim, true);
    if (lasers.length || laco || (inicio && reguaFim)) fxPedir();
  }

  // ---------- laço: o desenho de dentro vira um pedaço solto; as coisas de dentro vão junto ----------
  let sel = null; // { el, c (canvas do pedaço ou null), x, y, w, h, coisas: [elementos] }
  const dentroDe = (p, poly) => {
    let d = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) d = !d;
    }
    return d;
  };
  const centro = (w) => ({ x: parseFloat(w.style.left) + w.offsetWidth / 2, y: parseFloat(w.style.top) + w.offsetHeight / 2 });
  function fecharLaco(poly) {
    const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
    const x0 = Math.max(0, Math.floor(Math.min(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys)));
    const x1 = Math.min(QW, Math.ceil(Math.max(...xs))), y1 = Math.min(QH, Math.ceil(Math.max(...ys)));
    const coisas = [...board.querySelectorAll('.bimg')].filter((w) => dentroDe(centro(w), poly));
    if (x1 - x0 < 4 || y1 - y0 < 4) { if (!coisas.length) return; }
    guardar();
    // copia o desenho de dentro do contorno e apaga do quadro
    let c = null;
    if (x1 - x0 >= 4 && y1 - y0 >= 4) {
      c = document.createElement('canvas'); c.width = x1 - x0; c.height = y1 - y0;
      const x = c.getContext('2d');
      x.save(); x.beginPath(); poly.forEach((p, i) => (i ? x.lineTo(p.x - x0, p.y - y0) : x.moveTo(p.x - x0, p.y - y0))); x.closePath(); x.clip();
      x.drawImage(cv, -x0, -y0); x.restore();
      const px = x.getImageData(0, 0, c.width, c.height).data;
      let tem = false;
      for (let i = 3; i < px.length; i += 16) if (px[i] > 8) { tem = true; break; }
      if (tem) {
        ctx.save(); ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath(); poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.fill();
        ctx.restore();
        drawDirty = true;
      } else c = null;
    }
    if (!c && !coisas.length) { desfazer.pop(); botoesHistoria(); return; }
    // a caixa da seleção abraça o pedaço e as coisas
    let bx0 = c ? x0 : 1e9, by0 = c ? y0 : 1e9, bx1 = c ? x1 : -1e9, by1 = c ? y1 : -1e9;
    for (const w of coisas) {
      const l = parseFloat(w.style.left), t = parseFloat(w.style.top);
      bx0 = Math.min(bx0, l); by0 = Math.min(by0, t); bx1 = Math.max(bx1, l + w.offsetWidth); by1 = Math.max(by1, t + w.offsetHeight);
      w.classList.add('qd-marcado');
    }
    const caixa = el('div', 'qd-sel');
    Object.assign(caixa.style, { left: `${bx0 - 8}px`, top: `${by0 - 8}px`, width: `${bx1 - bx0 + 16}px`, height: `${by1 - by0 + 16}px` });
    if (c) { c.className = 'qd-sel-px'; Object.assign(c.style, { left: `${x0 - bx0 + 8}px`, top: `${y0 - by0 + 8}px` }); caixa.append(c); }
    const n = (c ? 1 : 0) + coisas.length;
    const acoes = el('div', 'qd-sel-acoes');
    acoes.append(el('span', 'qd-sel-n', `SELEÇÃO · ${coisas.length + (c ? 1 : 0)} ${n === 1 ? 'ITEM' : 'ITENS'}`));
    [['Apagar', apagarSelecao], ['Duplicar', duplicarSelecao], ['Cor', pintarSelecao], ['OK', () => soltarSelecao()]].forEach(([t, f]) => {
      const b = el('button', 'qd-bt qd-mini', t); b.type = 'button';
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => { e.stopPropagation(); f(); });
      acoes.append(b);
    });
    caixa.append(acoes);
    board.append(caixa);
    sel = { el: caixa, c, x: x0, y: y0, coisas, bx: bx0 - 8, by: by0 - 8 };
    caixa.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault(); e.stopPropagation();
      const s = escala(), sx = e.clientX, sy = e.clientY, ox = sel.bx, oy = sel.by, oc = { x: sel.x, y: sel.y };
      const orig = sel.coisas.map((w) => [w, parseFloat(w.style.left), parseFloat(w.style.top)]);
      caixa.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        const dx = (ev.clientX - sx) / s, dy = (ev.clientY - sy) / s;
        sel.bx = ox + dx; sel.by = oy + dy; sel.x = oc.x + dx; sel.y = oc.y + dy;
        caixa.style.left = `${sel.bx}px`; caixa.style.top = `${sel.by}px`;
        for (const [w, l, t] of orig) { w.style.left = `${l + dx}px`; w.style.top = `${t + dy}px`; }
        desenharLinks();
      };
      const up = () => { caixa.removeEventListener('pointermove', mv); caixa.removeEventListener('pointerup', up); caixa.removeEventListener('pointercancel', up); scheduleBoardSave(); };
      caixa.addEventListener('pointermove', mv); caixa.addEventListener('pointerup', up); caixa.addEventListener('pointercancel', up);
    });
  }
  // solta o pedaço de volta no desenho (descartar: some com ele)
  function soltarSelecao(semSalvar, descartar) {
    if (!sel) return;
    if (sel.c && !descartar) { ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(sel.c, sel.x, sel.y); drawDirty = true; }
    sel.coisas.forEach((w) => w.classList.remove('qd-marcado'));
    sel.el.remove();
    sel = null;
    if (!semSalvar) scheduleBoardSave();
  }
  function apagarSelecao() {
    if (!sel) return;
    sel.coisas.forEach((w) => w.remove());
    soltarSelecao(false, true);
    desenharLinks();
  }
  function duplicarSelecao() {
    if (!sel) return;
    if (sel.c) { ctx.drawImage(sel.c, sel.x, sel.y); drawDirty = true; }
    const mapa = {};
    sel.coisas = sel.coisas.map((w) => {
      const it = itensAgora().find((i) => i.id === w.dataset.id);
      w.classList.remove('qd-marcado');
      const novo = { ...it, id: novoId() };
      mapa[it.id] = novo.id;
      addItem(novo);
      const n = board.querySelector(`.bimg[data-id="${novo.id}"]`);
      n.classList.add('qd-marcado');
      return n;
    });
    const ls = bPages[bCur].links;
    ls.filter((l) => mapa[l.a] && mapa[l.b]).forEach((l) => ls.push({ a: mapa[l.a], b: mapa[l.b] }));
    // a cópia fica selecionada, um pouco pro lado
    const d = 30;
    sel.x += d; sel.y += d; sel.bx += d; sel.by += d;
    sel.el.style.left = `${sel.bx}px`; sel.el.style.top = `${sel.by}px`;
    sel.coisas.forEach((w) => { w.style.left = `${parseFloat(w.style.left) + d}px`; w.style.top = `${parseFloat(w.style.top) + d}px`; });
    desenharLinks();
    scheduleBoardSave();
  }
  function pintarSelecao() {
    if (!sel || !sel.c) return;
    const x = sel.c.getContext('2d');
    x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = cor(); x.fillRect(0, 0, sel.c.width, sel.c.height); x.restore();
    scheduleBoardSave();
  }

  // ---------- link: uma linha de dados entre duas coisas ----------
  let linkDe = null;
  function marcarLink() { board.querySelectorAll('.qd-de').forEach((w) => w.classList.remove('qd-de')); if (linkDe) linkDe.classList.add('qd-de'); }
  board.addEventListener('pointerdown', (e) => {
    if (tool !== 'link') return;
    const w = e.target.closest('.bimg');
    e.preventDefault(); e.stopPropagation();
    if (!w || e.target.closest('.bdel')) { linkDe = null; marcarLink(); return; }
    if (!linkDe || linkDe === w) { linkDe = linkDe === w ? null : w; marcarLink(); return; }
    const a = linkDe.dataset.id, b = w.dataset.id, ls = bPages[bCur].links;
    if (!ls.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) { guardar(); ls.push({ a, b }); scheduleBoardSave(); }
    linkDe = null; marcarLink(); desenharLinks();
  }, true);
  let linksRaf = 0;
  function desenharLinks() {
    if (linksRaf) return;
    linksRaf = requestAnimationFrame(() => {
      linksRaf = 0;
      const ls = (bPages[bCur] && bPages[bCur].links) || [], NS = 'http://www.w3.org/2000/svg', partes = [];
      ls.forEach((l, i) => {
        const a = board.querySelector(`.bimg[data-id="${l.a}"]`), b = board.querySelector(`.bimg[data-id="${l.b}"]`);
        if (!a || !b) return;
        const p = centro(a), q = centro(b), mx = (p.x + q.x) / 2 + (q.y - p.y) * 0.15, my = (p.y + q.y) / 2 - (q.x - p.x) * 0.15;
        const d = `M${p.x.toFixed(1)} ${p.y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
        partes.push(`<path class="qd-lk" d="${d}"/><circle class="qd-lk-luz" r="6"><animateMotion dur="${(2 + (i % 3) * 0.4).toFixed(1)}s" repeatCount="indefinite" path="${d}"/></circle>`);
      });
      svgLinks.innerHTML = partes.join('');
      void NS;
    });
  }

  // ---------- os dedos: dois dedos dão zoom e arrastam; a Mão arrasta ----------
  const dedos = new Map();
  let gesto = null;
  palco.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.size === 2) {
      // o segundo dedo cancela o traço que o primeiro começou
      laco = null;
      if (drawing) { drawing = false; const s = desfazer.pop(); if (s) { ctx.clearRect(0, 0, QW, QH); ctx.drawImage(s.c, 0, 0); } botoesHistoria(); }
      const [a, b] = [...dedos.values()], r = palco.getBoundingClientRect();
      gesto = { d: Math.hypot(a.x - b.x, a.y - b.y), k, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top, sl: palco.scrollLeft, st: palco.scrollTop };
    }
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (!dedos.has(e.pointerId)) return;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gesto || dedos.size < 2) return;
    const [a, b] = [...dedos.values()], r = palco.getBoundingClientRect();
    const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
    encaixado = false;
    palco.scrollLeft = gesto.sl - (mx - gesto.mx);
    palco.scrollTop = gesto.st - (my - gesto.my);
    zoom(gesto.k * (Math.hypot(a.x - b.x, a.y - b.y) / gesto.d), mx, my);
    gesto.k = k; gesto.d = Math.hypot(a.x - b.x, a.y - b.y); gesto.mx = mx; gesto.my = my; gesto.sl = palco.scrollLeft; gesto.st = palco.scrollTop;
  });
  const tiraDedo = (e) => { dedos.delete(e.pointerId); if (dedos.size < 2) gesto = null; };
  window.addEventListener('pointerup', tiraDedo);
  window.addEventListener('pointercancel', tiraDedo);

  // ---------- no canvas: cada ferramenta ----------
  cv.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (gesto) return;
    const p = toCanvas(e);
    if (tool === 'mao') {
      const sx = e.clientX, sy = e.clientY, sl = palco.scrollLeft, st = palco.scrollTop;
      cv.setPointerCapture(e.pointerId);
      const mv = (ev) => { palco.scrollLeft = sl - (ev.clientX - sx); palco.scrollTop = st - (ev.clientY - sy); };
      const up = () => { cv.removeEventListener('pointermove', mv); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); };
      cv.addEventListener('pointermove', mv); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      return;
    }
    if (sel) soltarSelecao();
    if (tool === 'ping') { guardar(); addPing({ x: p.x - 20, y: p.y - 20 }); scheduleBoardSave(); return; }
    cv.setPointerCapture(e.pointerId);
    if (tool === 'laco') { laco = [p]; fxPedir(); return; }
    if (tool === 'laser') { lasers.push({ p: [p], fim: 0 }); drawing = true; fxPedir(); return; }
    if (tool === 'regua') { inicio = p; reguaFim = p; drawing = true; fxPedir(); return; }
    guardar();
    drawing = true; drawDirty = true; last = p;
    tracar(p, { x: p.x + 0.01, y: p.y + 0.01 }); // ponto único
  });
  cv.addEventListener('pointermove', (e) => {
    const p = toCanvas(e);
    if (e.pointerType === 'mouse') { mira.hidden = false; mira.style.left = `${p.x}px`; mira.style.top = `${p.y}px`; mira.textContent = `X${String(Math.round(p.x)).padStart(4, '0')} Y${String(Math.round(p.y)).padStart(4, '0')}`; }
    if (laco) { laco.push(p); return; }
    if (!drawing) return;
    if (tool === 'laser') { lasers[lasers.length - 1].p.push(p); return; }
    if (tool === 'regua') { reguaFim = p; return; }
    tracar(last, p);
    last = p;
  });
  cv.addEventListener('pointerleave', () => { mira.hidden = true; });
  const endStroke = () => {
    if (laco) { const poly = laco; laco = null; fxPedir(); if (poly.length > 2) fecharLaco(poly); return; }
    if (!drawing) return;
    drawing = false;
    if (tool === 'laser') { lasers[lasers.length - 1].fim = performance.now(); return; }
    if (tool === 'regua') {
      if (Math.hypot(reguaFim.x - inicio.x, reguaFim.y - inicio.y) > 6) { guardar(); regua(ctx, inicio, reguaFim, false); drawDirty = true; }
      inicio = null; reguaFim = null; fxPedir();
    }
    scheduleBoardSave();
  };
  cv.addEventListener('pointerup', endStroke);
  cv.addEventListener('pointercancel', endStroke);

  // ---------- imagens, textos, notas e pings soltos ----------
  $('#bt-img').addEventListener('click', () => $('#board-file').click());
  $('#board-file').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const max = 700; const kk = Math.min(1, max / Math.max(im.width, im.height));
        let src = rd.result;
        if (kk < 1) {
          const c2 = document.createElement('canvas');
          c2.width = Math.round(im.width * kk); c2.height = Math.round(im.height * kk);
          c2.getContext('2d').drawImage(im, 0, 0, c2.width, c2.height);
          src = c2.toDataURL('image/jpeg', 0.82);
        }
        guardar(); addImage(src);
        scheduleBoardSave();
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  });

  function base(w, pos, x, y, larg) {
    w.dataset.id = (pos && pos.id) || novoId();
    w.style.left = `${pos && pos.x != null ? pos.x : x}px`;
    w.style.top = `${pos && pos.y != null ? pos.y : y}px`;
    if (larg) w.style.width = `${pos && pos.w ? pos.w : larg}px`;
    board.insertBefore(w, fx);
  }
  function apagar(w) { w.remove(); desenharLinks(); scheduleBoardSave(); }
  function addImage(src, pos) {
    const w = el('div', 'bimg');
    const im = el('img'); im.src = src; im.alt = 'Imagem do quadro'; im.draggable = false;
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = 'Remover imagem';
    const rsz = el('span', 'brsz');
    w.append(im, del, rsz);
    const nI = board.querySelectorAll('.bimg').length;
    base(w, pos, 660 + (nI % 6) * 50, 200 + (nI % 6) * 50, 520);
    del.addEventListener('click', () => { guardar(); apagar(w); });
    w.addEventListener('pointerdown', (e) => { if (e.target === del || e.target === rsz) return; startDrag(e, w, w); });
    rsz.addEventListener('pointerdown', (e) => e.stopImmediatePropagation(), true);
    resizify(rsz, w);
    im.addEventListener('load', desenharLinks);
  }
  function addPing(pos) {
    const n = (pos && pos.n) || String([...board.querySelectorAll('.bping')].length + 1).padStart(2, '0');
    const w = el('div', 'bimg bping', `<i class="qd-ping-alvo" aria-hidden="true"></i><b>PING ${n}</b>`);
    w.dataset.n = n;
    w.setAttribute('aria-label', `Ping ${n}`);
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = 'Remover ping';
    w.append(del);
    base(w, pos, 0, 0);
    del.addEventListener('click', () => { guardar(); apagar(w); });
    w.addEventListener('pointerdown', (e) => { if (e.target === del) return; startDrag(e, w, w); });
  }

  function startDrag(e, w, captureEl) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    w.classList.add('moving');
    w.style.zIndex = ++topZ;
    const s = escala();
    const sx = e.clientX, sy = e.clientY, ox = parseFloat(w.style.left), oy = parseFloat(w.style.top);
    captureEl.setPointerCapture(e.pointerId);
    let mexeu = false;
    const mv = (ev) => {
      if (!mexeu) { mexeu = true; guardar(); }
      w.style.left = `${ox + (ev.clientX - sx) / s}px`;
      w.style.top = `${oy + (ev.clientY - sy) / s}px`;
      desenharLinks();
    };
    const up = () => {
      w.classList.remove('moving');
      captureEl.removeEventListener('pointermove', mv);
      captureEl.removeEventListener('pointerup', up);
      captureEl.removeEventListener('pointercancel', up);
      if (mexeu) scheduleBoardSave();
    };
    captureEl.addEventListener('pointermove', mv);
    captureEl.addEventListener('pointerup', up);
    captureEl.addEventListener('pointercancel', up);
  }
  function dragify(handle, w) { handle.addEventListener('pointerdown', (e) => startDrag(e, w, handle)); }
  function resizify(rsz, w) {
    rsz.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      w.classList.add('moving');
      const s = escala();
      const sx = e.clientX, ow = parseFloat(w.style.width);
      rsz.setPointerCapture(e.pointerId);
      const mv = (ev) => { w.style.width = `${Math.max(120, ow + (ev.clientX - sx) / s)}px`; desenharLinks(); };
      const up = () => {
        w.classList.remove('moving');
        rsz.removeEventListener('pointermove', mv);
        rsz.removeEventListener('pointerup', up);
        rsz.removeEventListener('pointercancel', up);
        scheduleBoardSave();
      };
      rsz.addEventListener('pointermove', mv);
      rsz.addEventListener('pointerup', up);
      rsz.addEventListener('pointercancel', up);
    });
  }
  // texto solto e nota (painel de holograma: título em cima, a linha de baixo em ciano)
  function addText(pos, opts) {
    const w = el('div', 'bimg btxt');
    const ehNota = !!((pos && pos.nota) || (opts && opts.nota));
    if (ehNota) w.classList.add('nota');
    const grip = el('span', 'bgrip', '<i class="ic ic-arrastar" aria-hidden="true"></i>');
    const edit = el('div', 'bedit');
    edit.contentEditable = 'true';
    edit.setAttribute('aria-label', ehNota ? 'Nota do quadro' : 'Bloco de texto do quadro');
    edit.innerText = pos ? (pos.text || '') : (ehNota ? 'PISTA\nSetor 07' : 'Escreve aqui…');
    if (pos && pos.color && !ehNota) edit.style.color = pos.color;
    else if (!pos && !ehNota) edit.style.color = cor();
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = ehNota ? 'Remover nota' : 'Remover texto';
    const rsz = el('span', 'brsz');
    w.append(grip, edit, del, rsz);
    const nT = board.querySelectorAll('.bimg').length;
    base(w, pos, 180 + (nT % 6) * 50, 160 + (nT % 6) * 50, ehNota ? 300 : 460);
    del.addEventListener('click', () => { guardar(); apagar(w); });
    edit.addEventListener('input', () => { scheduleBoardSave(); desenharLinks(); });
    edit.addEventListener('keydown', (e) => { e.stopPropagation(); });
    edit.addEventListener('pointerdown', () => { w.style.zIndex = ++topZ; });
    dragify(grip, w);
    resizify(rsz, w);
    if (!pos) { // texto novo: já entra em edição (foco imediato, senão a barra de espaço re-dispara o botão)
      edit.focus();
      document.getSelection()?.selectAllChildren(edit);
    }
  }

  window.__clearBoard = () => {
    bPages = [{ draw: '', items: [], links: [], fundo: 'grade' }];
    bCur = 0;
    drawDirty = false;
    localStorage.removeItem(BOARD_KEY);
    if (rendered) { soltarSelecao(true, true); ctx.clearRect(0, 0, QW, QH); board.querySelectorAll('.bimg').forEach((w) => w.remove()); board.dataset.fundo = 'grade'; desenharLinks(); }
    updateBar();
  };
  window.__boardPages = () => { snapshot(); return bPages; };
  window.__boardData = () => { snapshot(); persist(); return { cur: bCur, pages: bPages }; };

  // o quadro fica numa página oculta: desenha só na primeira exibição; encaixa toda vez que aparece
  window.__boardShow = () => {
    if (!rendered) { rendered = true; renderPage(bCur); }
    requestAnimationFrame(() => reencaixar(true));
  };

  board.dataset.fundo = (bPages[bCur] && bPages[bCur].fundo) || 'grade';
  updateBar();
  void sheet;
}

setupBoard();
