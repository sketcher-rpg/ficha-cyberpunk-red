/* ================= quadro livre (história): a mesa tática, que cresce conforme anda =================
   Sem páginas: é um quadro só, feito de pedaços de QT × QT pontos (como os chunks do Minecraft). Começa com a área
   de antes (2 × 1 pedaços) e, quando a tela chega perto da borda (arrastando com a Mão, com dois dedos, rolando ou
   afastando o zoom), ganha pedaços daquele lado. Desenhar ou arrastar uma coisa perto da borda também gera. Só os
   pedaços desenhados têm canvas e vão pro armazenamento (WebP; onde não tem, PNG): o resto é fundo.
   Coordenadas: tudo é guardado em pontos do mundo (x, y podem ser negativos). #board tem o tamanho dos pedaços
   gerados e, dentro, #qd-mundo é deslocado pra que o ponto (0, 0) do mundo caia no lugar certo; pedaços, linhas de
   link e coisas soltas ficam no mundo. O canvas de efeitos (laser, laço) cobre só a tela e desenha convertendo.
   Ferramentas: Caneta, Borracha, Laço (contorna: o desenho de dentro vira um pedaço solto e as coisas de dentro vão
   junto; arrasta, Apagar, Duplicar, Cor, OK), Link (toca numa coisa e noutra: uma linha de dados liga as duas),
   Ping (alvo numerado), Laser (some sozinho), Mão, Nota, Texto, Imagem, Desfazer/Refazer (Ctrl+Z / Ctrl+Y).
   Formato salvo (v 2): { v, fundo, lim: {x0,y0,x1,y1} (pedaços gerados), tiles: {"cx,cy": imagem}, items, links }.
   As páginas de antes ({cur, pages}) viram áreas lado a lado (a página i começa em x = i × 2·QT), com o título num
   texto em cima; o desenho em JPEG sobre branco das páginas bem antigas perde o branco. */
const BOARD_KEY = chaveLocal('quadro');
const BOARD_OLD = SISTEMA.id === 'cpr' ? 'cpr-quadro-v1' : null; // quadro da versão bem antiga (só do CPR)
const QT = 1024; // lado de um pedaço do quadro, em pontos
const QD_FUNDOS = [['grade', 'Grade tática'], ['relevo', 'Mapa de relevo'], ['hex', 'Hexágonos'], ['circuito', 'Circuito'], ['branco', 'Papel branco']];
const QD_CORES = [['ficha', 'Cor da ficha'], ['#4de1ff', 'Ciano'], ['#7cff6b', 'Verde'], ['#ffd23f', 'Amarelo'], ['#ffffff', 'Branco'], ['#111111', 'Preto']];
const QD_TRACOS = [[3, 'fino'], [6, 'médio'], [12, 'grosso'], [22, 'marcador']];
const QD_MAX = 64; // no máximo 64 × 64 pedaços

function setupBoard() {
  const board = $('#board');
  if (!board) return;
  const $$ = (q) => [...document.querySelectorAll(q)];
  const mundo = $('#qd-mundo'), area = $('#qd-area'), palco = $('#qd-palco'), tela = $('#qd-tela'), svgLinks = $('#qd-links');
  const fx = $('#board-fx'), fxc = fx.getContext('2d'), mira = $('#qd-mira');
  let tool = 'caneta', corEsc = 'ficha', espessura = 6, drawing = false, last = null;
  let saveT = null, topZ = 10, rendered = false, emUso = false;
  const desfazer = [], refazer = [];
  const cor = () => (corEsc === 'ficha' ? corDaFicha() : corEsc);
  const novoId = () => `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const vazio = () => ({ v: 2, fundo: 'grade', lim: { x0: 0, y0: 0, x1: 1, y1: 0 }, tiles: {}, items: [], links: [] });

  // ---------- os dados (formato novo, ou as páginas de antes, que viram áreas na primeira exibição) ----------
  let dado = vazio(), antigas = null;
  try {
    let d = JSON.parse(localStorage.getItem(BOARD_KEY) || 'null');
    if (!d) {
      const old = BOARD_OLD && JSON.parse(localStorage.getItem(BOARD_OLD) || 'null');
      if (old) { d = { cur: 0, pages: [old] }; localStorage.removeItem(BOARD_OLD); }
    }
    if (d && d.v === 2) dado = { ...vazio(), ...d, lim: { ...vazio().lim, ...(d.lim || {}) }, tiles: d.tiles || {}, items: d.items || [], links: d.links || [] };
    else if (d && Array.isArray(d.pages) && d.pages.length) antigas = d.pages;
  } catch { /* corrompido — começa do zero */ }
  let lim = { ...dado.lim };

  // ---------- os pedaços ----------
  const tiles = new Map(); // "cx,cy" → { c, x (contexto) }
  const sujos = new Set(); // pedaços mudados desde o último salvar
  const chave = (cx, cy) => `${cx},${cy}`;
  function tile(cx, cy, criar) {
    const kk = chave(cx, cy);
    let t = tiles.get(kk);
    if (t || !criar) return t;
    garantir(cx, cy);
    const c = el('canvas', 'qd-tile');
    c.width = QT; c.height = QT;
    Object.assign(c.style, { left: `${cx * QT}px`, top: `${cy * QT}px` });
    mundo.insertBefore(c, mundo.firstChild);
    t = { c, x: c.getContext('2d') };
    tiles.set(kk, t);
    return t;
  }
  // os pedaços que um retângulo do mundo toca (criar: gera os que faltam)
  function cadaTile(x0, y0, x1, y1, criar, fn) {
    for (let cy = Math.floor(y0 / QT); cy <= Math.floor(y1 / QT); cy++) {
      for (let cx = Math.floor(x0 / QT); cx <= Math.floor(x1 / QT); cx++) {
        const t = tile(cx, cy, criar);
        if (!t) continue;
        tocar(cx, cy);
        t.x.save(); t.x.translate(-cx * QT, -cy * QT);
        fn(t.x);
        t.x.restore();
      }
    }
  }
  // um pedaço que vai mudar: guarda como estava (pro desfazer) e marca pra salvar
  function tocar(cx, cy) {
    const kk = chave(cx, cy), op = desfazer[desfazer.length - 1];
    if (op && op.aberta && !op.tiles.has(kk)) op.tiles.set(kk, copia(kk));
    sujos.add(kk);
  }
  function copia(kk) {
    const t = tiles.get(kk);
    if (!t) return null;
    const c = document.createElement('canvas'); c.width = QT; c.height = QT;
    c.getContext('2d').drawImage(t.c, 0, 0);
    return c;
  }
  const temTinta = (t) => {
    const p = t.x.getImageData(0, 0, QT, QT).data;
    for (let i = 3; i < p.length; i += 32) if (p[i] > 4) return true;
    return false;
  };

  // ---------- o tamanho do quadro (os pedaços gerados) ----------
  let W = 0, H = 0, k = 1;
  function layout() {
    W = (lim.x1 - lim.x0 + 1) * QT; H = (lim.y1 - lim.y0 + 1) * QT;
    Object.assign(board.style, { width: `${W}px`, height: `${H}px`, backgroundPosition: `${-lim.x0 * QT}px ${-lim.y0 * QT}px`, transform: `scale(${k})` });
    Object.assign(mundo.style, { left: `${-lim.x0 * QT}px`, top: `${-lim.y0 * QT}px` });
    Object.assign(svgLinks.style, { left: `${lim.x0 * QT}px`, top: `${lim.y0 * QT}px`, width: `${W}px`, height: `${H}px` });
    svgLinks.setAttribute('viewBox', `${lim.x0 * QT} ${lim.y0 * QT} ${W} ${H}`);
    area.style.width = `${Math.round(W * k)}px`;
    area.style.height = `${Math.round(H * k)}px`;
  }
  // gera os pedaços até (cx, cy); se cresceu pra esquerda ou pra cima, a tela não pula
  function garantir(cx, cy) {
    const n = { x0: Math.min(lim.x0, cx), y0: Math.min(lim.y0, cy), x1: Math.max(lim.x1, cx), y1: Math.max(lim.y1, cy) };
    if (n.x1 - n.x0 >= QD_MAX || n.y1 - n.y0 >= QD_MAX) return false;
    if (n.x0 === lim.x0 && n.y0 === lim.y0 && n.x1 === lim.x1 && n.y1 === lim.y1) return false;
    const dx = (lim.x0 - n.x0) * QT * k, dy = (lim.y0 - n.y0) * QT * k;
    lim = n; layout();
    if (dx) palco.scrollLeft += dx;
    if (dy) palco.scrollTop += dy;
    return true;
  }
  // a tela perto da borda: gera mais pedaços daquele lado (e sempre sobra espaço pra rolar)
  function crescer() {
    if (!rendered || !palco.clientWidth) return;
    const mx = palco.clientWidth * 0.35, my = palco.clientHeight * 0.35;
    for (let i = 0; i < 12; i++) {
      let mudou = false;
      if (palco.scrollLeft < mx) mudou = garantir(lim.x0 - 1, lim.y0) || mudou;
      if (palco.scrollLeft + palco.clientWidth > palco.scrollWidth - mx) mudou = garantir(lim.x1 + 1, lim.y0) || mudou;
      if (palco.scrollTop < my) mudou = garantir(lim.x0, lim.y0 - 1) || mudou;
      if (palco.scrollTop + palco.clientHeight > palco.scrollHeight - my) mudou = garantir(lim.x0, lim.y1 + 1) || mudou;
      if (!mudou) break;
    }
  }
  palco.addEventListener('scroll', () => { crescer(); fxPedir(); });

  // ---------- coordenadas ----------
  const escala = () => board.getBoundingClientRect().width / W || 1; // pontos da tela por ponto do mundo
  const escalaPalco = () => { const r = palco.getBoundingClientRect(); return palco.offsetWidth ? r.width / palco.offsetWidth : 1; };
  const noMundo = (e) => {
    const r = board.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width) + lim.x0 * QT, y: (e.clientY - r.top) * (H / r.height) + lim.y0 * QT };
  };
  // ponto do mundo → ponto do palco (CSS), pro canvas de efeitos
  const naTela = (p) => ({ x: area.offsetLeft + (p.x - lim.x0 * QT) * k - palco.scrollLeft, y: area.offsetTop + (p.y - lim.y0 * QT) * k - palco.scrollTop });
  // o meio do que está na tela, em pontos do mundo (onde nasce a nota, o texto, a imagem)
  const meioDaVista = () => ({
    x: (palco.scrollLeft + palco.clientWidth / 2 - area.offsetLeft) / k + lim.x0 * QT,
    y: (palco.scrollTop + palco.clientHeight / 2 - area.offsetTop) / k + lim.y0 * QT,
  });

  // ---------- salvar ----------
  const scheduleBoardSave = () => { clearTimeout(saveT); saveT = setTimeout(saveBoard, 600); };
  function itensAgora() {
    return [...mundo.querySelectorAll('.bimg')].map((w) => {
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
  function snapshot() {
    if (!rendered) return; // nunca exibido: o que está salvo ainda é a verdade
    const items = itensAgora(), ids = new Set(items.map((i) => i.id));
    // a seleção do laço entra no que é salvo, sem soltar ela da tela
    const tirar = sel && sel.c ? colarPorUmInstante() : null;
    for (const kk of sujos) {
      const t = tiles.get(kk);
      if (t && temTinta(t)) dado.tiles[kk] = t.c.toDataURL('image/webp', 0.92);
      else delete dado.tiles[kk];
    }
    if (tirar) tirar(); else sujos.clear();
    dado.items = items;
    dado.links = dado.links.filter((l) => ids.has(l.a) && ids.has(l.b));
    dado.lim = { ...lim };
  }
  function persist() {
    if (window.__gravandoBackup) return; // um arquivo acabou de ser carregado: a página vai recarregar com ele
    try {
      localStorage.setItem(BOARD_KEY, JSON.stringify(antigas && !rendered ? { cur: 0, pages: antigas } : dado));
      scheduleSave(); // atualiza o status "salvo às…"
      avisoCheio('o quadro', null);
    } catch (e) { status.textContent = 'Quadro grande demais pro armazenamento do navegador'; avisoCheio('o quadro', e, persist); }
  }
  function saveBoard() { snapshot(); persist(); }

  // ---------- desfazer / refazer: só os pedaços que mudaram, as coisas e os links ----------
  function guardar() {
    if (!rendered) return;
    const op = desfazer[desfazer.length - 1];
    if (op) op.aberta = false;
    desfazer.push({ aberta: true, tiles: new Map(), items: itensAgora(), links: JSON.parse(JSON.stringify(dado.links)) });
    if (desfazer.length > 20) desfazer.shift();
    refazer.length = 0;
    botoesHistoria();
  }
  // volta pro estado da op e devolve a op do estado de agora (pra ir e voltar)
  function aplicar(op) {
    op.aberta = false;
    const volta = { aberta: false, tiles: new Map(), items: itensAgora(), links: JSON.parse(JSON.stringify(dado.links)) };
    for (const [kk, c] of op.tiles) {
      volta.tiles.set(kk, copia(kk));
      const [cx, cy] = kk.split(',').map(Number);
      const t = c ? tile(cx, cy, true) : tiles.get(kk);
      if (t) { t.x.clearRect(0, 0, QT, QT); if (c) t.x.drawImage(c, 0, 0); }
      sujos.add(kk);
    }
    mundo.querySelectorAll('.bimg').forEach((w) => w.remove());
    dado.links = op.links;
    for (const it of op.items) addItem(it);
    desenharLinks();
    scheduleBoardSave();
    return volta;
  }
  function botoesHistoria() { $('#bt-undo').disabled = !desfazer.length; $('#bt-redo').disabled = !refazer.length; }
  $('#bt-undo').addEventListener('click', () => {
    soltarSelecao(true);
    const op = desfazer.pop();
    if (!op) return;
    refazer.push(aplicar(op)); botoesHistoria();
  });
  $('#bt-redo').addEventListener('click', () => {
    soltarSelecao(true);
    const op = refazer.pop();
    if (!op) return;
    desfazer.push(aplicar(op)); botoesHistoria();
  });
  // atalhos (só com o quadro na tela e fora de campo de texto, que tem o próprio desfazer)
  document.addEventListener('keydown', (e) => {
    if (!emUso || !document.body.classList.contains('on-board') || e.defaultPrevented) return;
    const alvo = e.target;
    if (alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName))) return;
    const ctrl = e.ctrlKey || e.metaKey, tecla = e.key.toLowerCase();
    if (ctrl && tecla === 'z' && !e.shiftKey) { e.preventDefault(); $('#bt-undo').click(); }
    else if (ctrl && (tecla === 'y' || (tecla === 'z' && e.shiftKey))) { e.preventDefault(); $('#bt-redo').click(); }
    else if (sel && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); apagarSelecao(); }
  });

  // ---------- montar na primeira exibição ----------
  const carregar = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
  async function montar() {
    layout();
    board.dataset.fundo = dado.fundo || 'grade';
    $('#qd-fundo').value = board.dataset.fundo;
    for (const it of dado.items) addItem(it);
    await Promise.all(Object.entries(dado.tiles).map(async ([kk, src]) => {
      const im = await carregar(src);
      if (!im) return;
      const [cx, cy] = kk.split(',').map(Number);
      tile(cx, cy, true).x.drawImage(im, 0, 0);
    }));
    sujos.clear();
    if (antigas) await migrar();
    desenharLinks();
  }
  // as páginas de antes: lado a lado, cada uma em 2 × 1 pedaços, com o título num texto em cima
  async function migrar() {
    const pags = antigas;
    antigas = null;
    dado.fundo = pags[0].fundo || 'branco';
    board.dataset.fundo = dado.fundo; $('#qd-fundo').value = dado.fundo;
    for (let i = 0; i < pags.length; i++) {
      const pg = pags[i], ox = i * 2 * QT;
      garantir(2 * i + 1, 0);
      if (pg.draw) {
        const im = await carregar(pg.draw);
        if (im) {
          const c = document.createElement('canvas'); c.width = 1860; c.height = 840;
          const x = c.getContext('2d'); x.drawImage(im, 0, 0, 1860, 840);
          if (/^data:image\/jpe?g/.test(pg.draw)) semBranco(x);
          cadaTile(ox, 0, ox + 1859, 839, true, (t) => t.drawImage(c, ox, 0));
        }
      }
      for (const it of (pg.items || [])) addItem({ ...it, id: it.id || novoId(), x: (+it.x || 0) + ox, y: +it.y || 0 });
      if (pg.title) addItem({ t: 'txt', id: novoId(), text: pg.title, x: ox + 10, y: -110, w: 900 });
      dado.links.push(...(pg.links || []));
    }
    saveBoard();
  }
  // desenho antigo (JPEG sobre branco): o branco vira transparente
  function semBranco(x) {
    const d = x.getImageData(0, 0, 1860, 840), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const m = Math.min(p[i], p[i + 1], p[i + 2]);
      if (m > 200) p[i + 3] = Math.round(255 * Math.max(0, (245 - m) / 45));
    }
    x.putImageData(d, 0, 0);
  }
  function addItem(it) {
    if (!it.id) it.id = novoId();
    if (it.t === 'txt') addText(it);
    else if (it.t === 'ping') addPing(it);
    else addImage(it.src, it);
  }

  // ---------- fundo, zoom, tela cheia ----------
  $('#qd-fundo').replaceChildren(...QD_FUNDOS.map(([v, n]) => { const o = el('option', '', n); o.value = v; return o; }));
  $('#qd-fundo').value = dado.fundo || 'grade';
  board.dataset.fundo = dado.fundo || 'grade';
  $('#qd-fundo').addEventListener('change', (e) => { dado.fundo = e.target.value; board.dataset.fundo = e.target.value; persist(); });
  // o que tem no quadro (pedaços desenhados e coisas), em pontos do mundo; nada: a área do começo
  function conteudo() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const junta = (a, b, c, d) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); };
    for (const [kk] of tiles) if (dado.tiles[kk] || sujos.has(kk)) { const [cx, cy] = kk.split(',').map(Number); junta(cx * QT, cy * QT, (cx + 1) * QT, (cy + 1) * QT); }
    for (const w of mundo.querySelectorAll('.bimg')) { const x = parseFloat(w.style.left), y = parseFloat(w.style.top); junta(x, y, x + w.offsetWidth, y + w.offsetHeight); }
    return x0 === Infinity ? null : { x0, y0, x1, y1 };
  }
  function zoom(novo, cx, cy) {
    const antes = k;
    k = Math.max(0.08, Math.min(3, novo));
    // o ponto (cx, cy) do palco fica no lugar
    const px = cx == null ? palco.clientWidth / 2 : cx, py = cy == null ? palco.clientHeight / 2 : cy;
    const lx = (palco.scrollLeft + px - area.offsetLeft) / antes, ly = (palco.scrollTop + py - area.offsetTop) / antes;
    layout();
    palco.scrollLeft = lx * k - px + area.offsetLeft;
    palco.scrollTop = ly * k - py + area.offsetTop;
    crescer();
    $('#qd-encaixar').textContent = `${Math.round(k * 100)}%`;
    $('#qd-encaixar').setAttribute('aria-label', `Mostrar tudo o que tem no quadro (zoom ${Math.round(k * 100)}%)`);
    fxPedir();
  }
  // olha pra um ponto do mundo (no meio da tela)
  function olhar(x, y) {
    palco.scrollLeft = area.offsetLeft + (x - lim.x0 * QT) * k - palco.clientWidth / 2;
    palco.scrollTop = area.offsetTop + (y - lim.y0 * QT) * k - palco.clientHeight / 2;
    crescer();
  }
  // mostrar tudo o que tem no quadro; vazio: a área do começo (no celular em pé, ela enche a altura)
  function encaixar() {
    if (!palco.clientWidth) return;
    const c = conteudo();
    if (!c) {
      const emPe = document.body.classList.contains('mob') || palco.clientHeight > palco.clientWidth;
      zoom(emPe ? palco.clientHeight / QT : Math.min(palco.clientWidth / (2 * QT), palco.clientHeight / QT));
      if (emPe) { palco.scrollLeft = area.offsetLeft - lim.x0 * QT * k; palco.scrollTop = area.offsetTop - lim.y0 * QT * k; crescer(); } else olhar(QT, QT / 2);
      return;
    }
    zoom(Math.min(palco.clientWidth / (c.x1 - c.x0), palco.clientHeight / (c.y1 - c.y0)) * 0.92);
    olhar((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2);
  }
  if (window.ResizeObserver) new ResizeObserver(() => { tamanhoFx(); crescer(); fxPedir(); }).observe(palco);
  $('#qd-mais').addEventListener('click', () => zoom(k * 1.25));
  $('#qd-menos').addEventListener('click', () => zoom(k / 1.25));
  $('#qd-encaixar').addEventListener('click', encaixar);
  palco.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const r = palco.getBoundingClientRect(), s = escalaPalco();
    zoom(k * (e.deltaY < 0 ? 1.12 : 1 / 1.12), (e.clientX - r.left) / s, (e.clientY - r.top) / s);
  }, { passive: false });
  function cheia(on) {
    document.body.classList.toggle('qd-cheio', on);
    $('#qd-cheia').setAttribute('aria-pressed', String(on));
    requestAnimationFrame(() => { tamanhoFx(); crescer(); fxPedir(); });
  }
  $('#qd-cheia').addEventListener('click', () => cheia(!document.body.classList.contains('qd-cheio')));
  aoEsc(45, () => {
    if (sel) { soltarSelecao(); return true; }
    if (document.body.classList.contains('qd-cheio')) { cheia(false); return true; }
    return false;
  });
  // a moldura de HUD (a mesma da criação): a de trás pinta o painel, a da frente as linhas por cima
  setTimeout(() => {
    if (!window.__criacaoHud) return;
    window.__criacaoHud.moldura(tela).svg.classList.add('qd-hud-fundo');
    window.__criacaoHud.moldura(tela);
  }, 0);

  // ---------- em repouso: quem chega rolando as páginas passa direto ----------
  // O quadro é infinito e desenha com o dedo: sem isto, a rolagem da ficha ficaria presa nele e riscaria a tela. Chegando
  // pela rolagem, uma capa transparente deixa a página rolar; tocar nela (ou numa ferramenta), ou abrir pelo menu, põe o
  // quadro em uso. Saindo da página ele volta ao repouso.
  const capa = el('button', 'qd-capa');
  capa.type = 'button';
  capa.append(el('span', '', `${matchMedia('(pointer: coarse)').matches ? 'Toque' : 'Clique'} pra usar o quadro`));
  tela.append(capa);
  function usar(on) { emUso = on; capa.hidden = on; }
  capa.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); usar(true); } }, { passive: false }); // zoom: quer usar
  tela.closest('.sheet').addEventListener('click', () => usar(true));
  addEventListener('sk:pagina', (e) => { if (e.detail.pagina !== PAGINA_QUADRO) usar(false); else if (!e.detail.rolando) usar(true); });
  // nas páginas separadas não tem por onde passar rolando: no Quadro, ele está em uso
  addEventListener('sk:modo-paginas', (e) => { if (!e.detail.rolar && document.body.classList.contains('on-board')) { usar(true); window.__boardShow(); } });
  usar(document.body.classList.contains('on-board'));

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
    else if (tool !== 'caneta') setTool('caneta');
  }
  $('#bt-traco').addEventListener('click', () => {
    const i = (QD_TRACOS.findIndex((t) => t[0] === espessura) + 1) % QD_TRACOS.length;
    espessura = QD_TRACOS[i][0];
    $('#bt-traco').textContent = `Traço: ${QD_TRACOS[i][1]}`;
  });
  $('#bt-clear').addEventListener('click', async () => {
    if (!(await confirmar('Limpar o quadro inteiro (desenhos, notas, pings, textos e imagens)?'))) return;
    soltarSelecao(true, true);
    guardar();
    for (const [kk, t] of tiles) { const [cx, cy] = kk.split(',').map(Number); tocar(cx, cy); t.x.clearRect(0, 0, QT, QT); }
    mundo.querySelectorAll('.bimg').forEach((w) => w.remove());
    dado.links = [];
    desenharLinks();
    saveBoard();
  });
  // nota e texto nascem no meio do que está na tela
  $('#bt-nota').addEventListener('click', () => { guardar(); const m = meioDaVista(); addText({ nova: true, x: m.x - 150, y: m.y - 60 }, { nota: true }); scheduleBoardSave(); });
  $('#bt-text').addEventListener('click', () => { guardar(); const m = meioDaVista(); addText({ nova: true, x: m.x - 230, y: m.y - 30 }); scheduleBoardSave(); });

  // ---------- desenhar ----------
  function tracar(a, b) {
    const borracha = tool === 'borracha', largura = borracha ? Math.max(30, espessura * 3) : espessura, r = largura / 2 + 2;
    cadaTile(Math.min(a.x, b.x) - r, Math.min(a.y, b.y) - r, Math.max(a.x, b.x) + r, Math.max(a.y, b.y) + r, !borracha, (c) => {
      c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = largura;
      c.globalCompositeOperation = borracha ? 'destination-out' : 'source-over';
      c.strokeStyle = borracha ? '#000' : cor();
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    });
  }

  // ---------- efeitos (laser, laço): o canvas cobre só a tela ----------
  const lasers = [];
  let laco = null, fxRaf = 0;
  function tamanhoFx() {
    const d = devicePixelRatio || 1;
    Object.assign(fx.style, { left: `${palco.offsetLeft}px`, top: `${palco.offsetTop}px`, width: `${palco.clientWidth}px`, height: `${palco.clientHeight}px` });
    fx.width = Math.max(1, Math.round(palco.clientWidth * d)); fx.height = Math.max(1, Math.round(palco.clientHeight * d));
  }
  function fxPedir() { if (!fxRaf) fxRaf = requestAnimationFrame(fxQuadro); }
  function linhaFx(pts, fechar) {
    pts.forEach((q, i) => { const s = naTela(q); if (i) fxc.lineTo(s.x, s.y); else fxc.moveTo(s.x, s.y); });
    if (fechar) fxc.closePath();
  }
  function fxQuadro() {
    fxRaf = 0;
    const agora = performance.now(), d = devicePixelRatio || 1;
    fxc.setTransform(d, 0, 0, d, 0, 0);
    fxc.clearRect(0, 0, fx.width, fx.height);
    for (let i = lasers.length - 1; i >= 0; i--) {
      const l = lasers[i], a = l.fim ? 1 - (agora - l.fim) / 1500 : 1;
      if (a <= 0) { lasers.splice(i, 1); continue; }
      if (l.p.length < 2) continue;
      fxc.save();
      fxc.globalAlpha = a; fxc.lineCap = 'round'; fxc.lineJoin = 'round';
      fxc.shadowColor = '#7cff6b'; fxc.shadowBlur = 16; fxc.strokeStyle = '#7cff6b'; fxc.lineWidth = Math.max(3, 8 * k);
      fxc.beginPath(); linhaFx(l.p); fxc.stroke();
      fxc.shadowBlur = 0; fxc.strokeStyle = '#fff'; fxc.lineWidth = Math.max(1.2, 2.5 * k); fxc.stroke();
      fxc.restore();
    }
    if (laco && laco.length > 1) {
      fxc.save();
      fxc.setLineDash([10, 8]); fxc.lineDashOffset = -agora / 25;
      fxc.strokeStyle = '#4de1ff'; fxc.lineWidth = 2.5; fxc.fillStyle = 'rgba(77,225,255,.08)';
      fxc.beginPath(); linhaFx(laco, true); fxc.fill(); fxc.stroke();
      fxc.restore();
    }
    if (lasers.length || laco) fxPedir();
  }

  // ---------- laço: o desenho de dentro vira um pedaço solto; as coisas de dentro vão junto ----------
  let sel = null; // { el, c (canvas do pedaço ou null), x, y (onde o pedaço está no mundo), coisas, bx, by }
  const dentroDe = (p, poly) => {
    let d = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) d = !d;
    }
    return d;
  };
  const centro = (w) => ({ x: parseFloat(w.style.left) + w.offsetWidth / 2, y: parseFloat(w.style.top) + w.offsetHeight / 2 });
  const caminho = (c, poly, dx = 0, dy = 0) => { c.beginPath(); poly.forEach((p, i) => (i ? c.lineTo(p.x - dx, p.y - dy) : c.moveTo(p.x - dx, p.y - dy))); c.closePath(); };
  function fecharLaco(poly) {
    const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
    const x0 = Math.floor(Math.min(...xs)), y0 = Math.floor(Math.min(...ys)), x1 = Math.ceil(Math.max(...xs)), y1 = Math.ceil(Math.max(...ys));
    const coisas = [...mundo.querySelectorAll('.bimg')].filter((w) => dentroDe(centro(w), poly));
    if ((x1 - x0 < 4 || y1 - y0 < 4) && !coisas.length) return;
    guardar();
    // copia o desenho de dentro do contorno (de todos os pedaços que ele toca) e apaga do quadro
    let c = null;
    if (x1 - x0 >= 4 && y1 - y0 >= 4 && (x1 - x0) * (y1 - y0) < 6e7) {
      c = document.createElement('canvas'); c.width = x1 - x0; c.height = y1 - y0;
      const x = c.getContext('2d');
      x.save(); caminho(x, poly, x0, y0); x.clip();
      for (let cy = Math.floor(y0 / QT); cy <= Math.floor(y1 / QT); cy++) for (let cx = Math.floor(x0 / QT); cx <= Math.floor(x1 / QT); cx++) {
        const t = tiles.get(chave(cx, cy));
        if (t) x.drawImage(t.c, cx * QT - x0, cy * QT - y0);
      }
      x.restore();
      const px = x.getImageData(0, 0, c.width, c.height).data;
      let tem = false;
      for (let i = 3; i < px.length; i += 16) if (px[i] > 8) { tem = true; break; }
      if (tem) cadaTile(x0, y0, x1, y1, false, (t) => { t.globalCompositeOperation = 'destination-out'; caminho(t, poly); t.fill(); });
      else c = null;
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
    acoes.append(el('span', 'qd-sel-n', `SELEÇÃO · ${n} ${n === 1 ? 'ITEM' : 'ITENS'}`));
    [['Apagar', apagarSelecao], ['Duplicar', duplicarSelecao], ['Cor', pintarSelecao], ['OK', () => soltarSelecao()]].forEach(([t, f]) => {
      const b = el('button', 'qd-bt qd-mini', t); b.type = 'button';
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => { e.stopPropagation(); f(); });
      acoes.append(b);
    });
    caixa.append(acoes);
    mundo.append(caixa);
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
  const colar = (c, x, y) => cadaTile(x, y, x + c.width - 1, y + c.height - 1, true, (t) => { t.globalCompositeOperation = 'source-over'; t.drawImage(c, x, y); });
  // pra salvar com a seleção no lugar sem soltar ela: cola, e devolve o que desfaz a colagem
  function colarPorUmInstante() {
    const x = Math.round(sel.x), y = Math.round(sel.y), antes = new Map();
    for (let cy = Math.floor(y / QT); cy <= Math.floor((y + sel.c.height - 1) / QT); cy++) for (let cx = Math.floor(x / QT); cx <= Math.floor((x + sel.c.width - 1) / QT); cx++) {
      const kk = chave(cx, cy); antes.set(kk, copia(kk)); sujos.add(kk);
    }
    for (const [kk] of antes) { const [cx, cy] = kk.split(',').map(Number); tile(cx, cy, true).x.drawImage(sel.c, x - cx * QT, y - cy * QT); }
    return () => {
      for (const [kk, c] of antes) { const t = tiles.get(kk); if (!t) continue; t.x.clearRect(0, 0, QT, QT); if (c) t.x.drawImage(c, 0, 0); }
      sujos.clear(); for (const [kk] of antes) sujos.add(kk);
    };
  }
  // solta o pedaço de volta no desenho (descartar: some com ele)
  function soltarSelecao(semSalvar, descartar) {
    if (!sel) return;
    if (sel.c && !descartar) colar(sel.c, Math.round(sel.x), Math.round(sel.y));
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
    if (sel.c) colar(sel.c, Math.round(sel.x), Math.round(sel.y));
    const mapa = {}, agora = itensAgora();
    sel.coisas = sel.coisas.map((w) => {
      const it = agora.find((i) => i.id === w.dataset.id);
      w.classList.remove('qd-marcado');
      const novo = { ...it, id: novoId() };
      mapa[it.id] = novo.id;
      addItem(novo);
      const n = mundo.querySelector(`.bimg[data-id="${novo.id}"]`);
      n.classList.add('qd-marcado');
      return n;
    });
    dado.links.filter((l) => mapa[l.a] && mapa[l.b]).forEach((l) => dado.links.push({ a: mapa[l.a], b: mapa[l.b] }));
    const d = 30; // a cópia fica selecionada, um pouco pro lado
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
  function marcarLink() { mundo.querySelectorAll('.qd-de').forEach((w) => w.classList.remove('qd-de')); if (linkDe) linkDe.classList.add('qd-de'); }
  board.addEventListener('pointerdown', (e) => {
    if (tool !== 'link') return;
    const w = e.target.closest('.bimg');
    e.preventDefault(); e.stopPropagation();
    if (!w || e.target.closest('.bdel')) { linkDe = null; marcarLink(); return; }
    if (!linkDe || linkDe === w) { linkDe = linkDe === w ? null : w; marcarLink(); return; }
    const a = linkDe.dataset.id, b = w.dataset.id;
    if (!dado.links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) { guardar(); dado.links.push({ a, b }); scheduleBoardSave(); }
    linkDe = null; marcarLink(); desenharLinks();
  }, true);
  let linksRaf = 0;
  function desenharLinks() {
    if (linksRaf) return;
    linksRaf = requestAnimationFrame(() => {
      linksRaf = 0;
      const partes = [];
      dado.links.forEach((l, i) => {
        const a = mundo.querySelector(`.bimg[data-id="${l.a}"]`), b = mundo.querySelector(`.bimg[data-id="${l.b}"]`);
        if (!a || !b) return;
        const p = centro(a), q = centro(b), mx = (p.x + q.x) / 2 + (q.y - p.y) * 0.15, my = (p.y + q.y) / 2 - (q.x - p.x) * 0.15;
        const d = `M${p.x.toFixed(1)} ${p.y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
        partes.push(`<path class="qd-lk" d="${d}"/><circle class="qd-lk-luz" r="6"><animateMotion dur="${(2 + (i % 3) * 0.4).toFixed(1)}s" repeatCount="indefinite" path="${d}"/></circle>`);
      });
      svgLinks.innerHTML = partes.join('');
    });
  }

  // ---------- andar pela tela: a Mão, dois dedos (também dão zoom) ----------
  function rolar(dx, dy) { palco.scrollLeft += dx; palco.scrollTop += dy; crescer(); }
  const dedos = new Map();
  let gesto = null;
  palco.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.size === 2) {
      // o segundo dedo cancela o traço que o primeiro começou
      laco = null; fxPedir();
      if (drawing && tool !== 'laser') { drawing = false; $('#bt-undo').click(); refazer.length = 0; botoesHistoria(); }
      drawing = false;
      const [a, b] = [...dedos.values()];
      gesto = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    }
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (!dedos.has(e.pointerId)) return;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gesto || dedos.size < 2) return;
    const [a, b] = [...dedos.values()], r = palco.getBoundingClientRect(), s = escalaPalco();
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.hypot(a.x - b.x, a.y - b.y);
    rolar(-(mx - gesto.mx) / s, -(my - gesto.my) / s);
    if (gesto.d > 0 && Math.abs(d / gesto.d - 1) > 0.01) zoom(k * (d / gesto.d), (mx - r.left) / s, (my - r.top) / s);
    gesto.d = d; gesto.mx = mx; gesto.my = my;
  });
  const tiraDedo = (e) => { dedos.delete(e.pointerId); if (dedos.size < 2) gesto = null; };
  window.addEventListener('pointerup', tiraDedo);
  window.addEventListener('pointercancel', tiraDedo);

  // ---------- no quadro: cada ferramenta ----------
  const noFundo = (e) => !e.target.closest('.bimg, .qd-sel');
  board.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (gesto || tool === 'link' || !noFundo(e)) return;
    const p = noMundo(e);
    if (tool === 'mao') {
      let sx = e.clientX, sy = e.clientY;
      const s = escalaPalco();
      board.setPointerCapture(e.pointerId);
      const mv = (ev) => { rolar(-(ev.clientX - sx) / s, -(ev.clientY - sy) / s); sx = ev.clientX; sy = ev.clientY; };
      const up = () => { board.removeEventListener('pointermove', mv); board.removeEventListener('pointerup', up); board.removeEventListener('pointercancel', up); };
      board.addEventListener('pointermove', mv); board.addEventListener('pointerup', up); board.addEventListener('pointercancel', up);
      return;
    }
    if (sel) soltarSelecao();
    if (tool === 'ping') { guardar(); addPing({ x: p.x - 20, y: p.y - 20 }); scheduleBoardSave(); return; }
    board.setPointerCapture(e.pointerId);
    if (tool === 'laco') { laco = [p]; fxPedir(); return; }
    if (tool === 'laser') { lasers.push({ p: [p], fim: 0 }); drawing = true; fxPedir(); return; }
    guardar();
    drawing = true; last = p;
    tracar(p, { x: p.x + 0.01, y: p.y + 0.01 }); // ponto único
  });
  board.addEventListener('pointermove', (e) => {
    const p = noMundo(e);
    if (e.pointerType === 'mouse') { mira.hidden = false; mira.style.left = `${p.x}px`; mira.style.top = `${p.y}px`; mira.textContent = `X${Math.round(p.x)} Y${Math.round(p.y)}`; }
    if (laco) { laco.push(p); fxPedir(); return; }
    if (!drawing) return;
    if (tool === 'laser') { lasers[lasers.length - 1].p.push(p); fxPedir(); return; }
    tracar(last, p);
    last = p;
  });
  board.addEventListener('pointerleave', () => { mira.hidden = true; });
  const endStroke = () => {
    if (laco) { const poly = laco; laco = null; fxPedir(); if (poly.length > 2) fecharLaco(poly); return; }
    if (!drawing) return;
    drawing = false;
    if (tool === 'laser') { lasers[lasers.length - 1].fim = performance.now(); fxPedir(); return; }
    scheduleBoardSave();
  };
  board.addEventListener('pointerup', endStroke);
  board.addEventListener('pointercancel', endStroke);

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
        guardar();
        const m = meioDaVista();
        addImage(src, { x: m.x - 260, y: m.y - 200 });
        scheduleBoardSave();
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  });

  function base(w, pos, larg) {
    w.dataset.id = (pos && pos.id) || novoId();
    const x = pos && pos.x != null ? +pos.x : 100, y = pos && pos.y != null ? +pos.y : 100;
    w.style.left = `${x}px`; w.style.top = `${y}px`;
    if (larg) w.style.width = `${pos && pos.w ? pos.w : larg}px`;
    mundo.append(w);
    garantir(Math.floor(x / QT), Math.floor(y / QT)); // a coisa nasce dentro do quadro gerado
  }
  function apagar(w) { w.remove(); desenharLinks(); scheduleBoardSave(); }
  function addImage(src, pos) {
    const w = el('div', 'bimg');
    const im = el('img'); im.src = src; im.alt = 'Imagem do quadro'; im.draggable = false;
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = 'Remover imagem';
    const rsz = el('span', 'brsz');
    w.append(im, del, rsz);
    base(w, pos, 520);
    del.addEventListener('click', () => { guardar(); apagar(w); });
    w.addEventListener('pointerdown', (e) => { if (e.target === del || e.target === rsz) return; startDrag(e, w, w); });
    rsz.addEventListener('pointerdown', (e) => e.stopImmediatePropagation(), true);
    resizify(rsz, w);
    im.addEventListener('load', desenharLinks);
  }
  function addPing(pos) {
    const n = String((pos && pos.n) || '').replace(/[^\w-]/g, '').slice(0, 12) || String([...mundo.querySelectorAll('.bping')].length + 1).padStart(2, '0');
    const w = el('div', 'bimg bping', `<i class="qd-ping-alvo" aria-hidden="true"></i><b>PING ${n}</b>`);
    w.dataset.n = n;
    w.setAttribute('aria-label', `Ping ${n}`);
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = 'Remover ping';
    w.append(del);
    base(w, pos);
    del.addEventListener('click', () => { guardar(); apagar(w); });
    w.addEventListener('pointerdown', (e) => { if (e.target === del) return; startDrag(e, w, w); });
  }
  function startDrag(e, w, captureEl) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (tool === 'link') return;
    e.preventDefault();
    w.classList.add('moving');
    w.style.zIndex = ++topZ;
    const s = escala();
    const sx = e.clientX, sy = e.clientY, ox = parseFloat(w.style.left), oy = parseFloat(w.style.top);
    captureEl.setPointerCapture(e.pointerId);
    let mexeu = false;
    const mv = (ev) => {
      if (!mexeu) { mexeu = true; guardar(); }
      const x = ox + (ev.clientX - sx) / s, y = oy + (ev.clientY - sy) / s;
      w.style.left = `${x}px`; w.style.top = `${y}px`;
      garantir(Math.floor(x / QT), Math.floor(y / QT));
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
    const nova = !!(pos && pos.nova), ehNota = !!((pos && pos.nota) || (opts && opts.nota));
    if (ehNota) w.classList.add('nota');
    const grip = el('span', 'bgrip', '<i class="ic ic-arrastar" aria-hidden="true"></i>');
    const edit = el('div', 'bedit');
    edit.contentEditable = 'true';
    edit.setAttribute('aria-label', ehNota ? 'Nota do quadro' : 'Bloco de texto do quadro');
    edit.innerText = !nova ? (pos.text || '') : (ehNota ? 'PISTA\nSetor 07' : 'Escreve aqui…');
    if (!nova && pos.color && !ehNota) edit.style.color = pos.color;
    else if (nova && !ehNota) edit.style.color = cor();
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = ehNota ? 'Remover nota' : 'Remover texto';
    const rsz = el('span', 'brsz');
    w.append(grip, edit, del, rsz);
    base(w, nova ? { x: pos.x, y: pos.y } : pos, ehNota ? 300 : 460);
    del.addEventListener('click', () => { guardar(); apagar(w); });
    edit.addEventListener('input', () => { scheduleBoardSave(); desenharLinks(); });
    edit.addEventListener('keydown', (e) => { e.stopPropagation(); });
    edit.addEventListener('pointerdown', () => { w.style.zIndex = ++topZ; });
    dragify(grip, w);
    resizify(rsz, w);
    if (nova) { // texto novo: já entra em edição (foco imediato, senão a barra de espaço re-dispara o botão)
      edit.focus({ preventScroll: true });
      document.getSelection()?.selectAllChildren(edit);
    }
  }

  // ---------- pro resto do site (impressão, backup, começar do zero) e pros testes ----------
  window.__clearBoard = () => {
    if (sel) soltarSelecao(true, true);
    dado = vazio(); antigas = null; lim = { ...dado.lim };
    localStorage.removeItem(BOARD_KEY);
    for (const [, t] of tiles) t.c.remove();
    tiles.clear(); sujos.clear();
    mundo.querySelectorAll('.bimg').forEach((w) => w.remove());
    board.dataset.fundo = 'grade'; $('#qd-fundo').value = 'grade';
    desfazer.length = 0; refazer.length = 0; botoesHistoria();
    if (rendered) { layout(); encaixar(); desenharLinks(); }
  };
  // a impressão: o quadro todo numa folha (ou as páginas de antes, se ele nunca foi aberto)
  window.__boardPages = () => {
    if (antigas && !rendered) return antigas;
    snapshot();
    return [{ mundo: true, T: QT, fundo: dado.fundo, tiles: { ...dado.tiles }, items: dado.items, links: dado.links }];
  };
  window.__boardData = () => { snapshot(); persist(); return antigas && !rendered ? { cur: 0, pages: antigas } : JSON.parse(JSON.stringify(dado)); };
  window.__quadroTeste = {
    pixel: (x, y) => { const t = tiles.get(chave(Math.floor(x / QT), Math.floor(y / QT))); return t ? [...t.x.getImageData(((x % QT) + QT) % QT, ((y % QT) + QT) % QT, 1, 1).data] : [0, 0, 0, 0]; },
    naTela: (x, y) => { const r = board.getBoundingClientRect(); return [r.left + (x - lim.x0 * QT) * (r.width / W), r.top + (y - lim.y0 * QT) * (r.height / H)]; },
    lim: () => ({ ...lim }), k: () => k, escala, pedacos: () => [...tiles.keys()], olhar,
  };

  // o quadro fica numa página oculta: monta na primeira exibição e mostra tudo o que tem
  window.__boardShow = async () => {
    const primeira = !rendered;
    if (primeira) { rendered = true; await montar(); }
    requestAnimationFrame(() => { tamanhoFx(); if (primeira) encaixar(); else crescer(); fxPedir(); });
  };
}

setupBoard();
