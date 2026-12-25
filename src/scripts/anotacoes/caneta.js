/* ================= anotações: a cor da caneta =================
   A fileira de cores do terminal (#tm-pen), sempre à vista. A cor marcada é a que escreve: vale pro que for digitado
   dali em diante, em qualquer linha ou página, até trocar (fica em 'sk-caneta', neste navegador). Com texto
   selecionado, tocar numa cor pinta só o selecionado e a caneta continua como estava.
   O último botão abre o círculo cromático: ângulo = matiz, distância do meio = saturação, e a barra embaixo é o brilho.
   A cor entra no texto como style="color: rgb(…)" (execCommand), então salva, vai no backup e passa pelo limparHtml. */
(() => {
  const edit = $('#npedit'), fila = $('#tm-pen'), roda = $('#tm-roda');
  if (!edit || !fila || !roda) return;
  const GUARDA = 'sk-caneta';
  // o que se grava é sempre a cor clara, a do terminal escuro; no modo claro ela só aparece mais escura (tema-claro.css)
  const CORES = [['normal', 'Normal', 'var(--tm-tx)'], ['ficha', 'Cor da ficha', 'var(--hud)'], ['#4de1ff', 'Ciano'], ['#7aa8ff', 'Azul'],
    ['#7cff6b', 'Verde'], ['#ffd23f', 'Amarelo'], ['#ff9b4a', 'Laranja'], ['#ff7ac8', 'Rosa'], ['#c39bff', 'Roxo']];
  const pronta = (v) => CORES.some(([c]) => c === v);
  let caneta = 'normal';
  try { const g = localStorage.getItem(GUARDA); if (pronta(g) || /^#[0-9a-f]{6}$/.test(g || '')) caneta = g; } catch { /* ok */ }

  // ---------- contas de cor ----------
  const px = document.createElement('canvas'); px.width = px.height = 1;
  const ctx = px.getContext('2d', { willReadFrequently: true });
  const lidas = {};
  // qualquer cor do CSS (inclusive oklch) → [r, g, b]
  function rgbDe(css) {
    if (!lidas[css]) { ctx.fillStyle = '#000'; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1); lidas[css] = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3); }
    return lidas[css];
  }
  const hexDe = (rgb) => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
  const perto = (a, b) => a.every((n, i) => Math.abs(n - b[i]) <= 3);
  function hsvRgb(h, s, v) { return [5, 3, 1].map((n) => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); }); }
  function rgbHsv([r, g, b]) {
    const M = Math.max(r, g, b), d = M - Math.min(r, g, b);
    const h = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, M ? d / M : 0, M / 255];
  }

  // ---------- a fileira ----------
  const botoes = CORES.map(([v, nome, css]) => {
    const b = el('button', 'tm-pc'); b.type = 'button'; b.title = nome; b.setAttribute('aria-label', nome); b.dataset.cor = v;
    b.style.setProperty('--c', css || v);
    b.addEventListener('click', () => { abrirRoda(false); escolher(v); });
    return b;
  });
  const bRoda = el('button', 'tm-pc tm-pc-roda'); bRoda.type = 'button'; bRoda.title = 'Escolher no círculo cromático';
  bRoda.setAttribute('aria-label', 'Escolher no círculo cromático'); bRoda.setAttribute('aria-expanded', 'false');
  bRoda.append(el('i'));
  bRoda.addEventListener('click', () => abrirRoda(roda.hidden));
  fila.append(...botoes, bRoda);
  // tocar na fileira não tira o cursor (nem a seleção) do texto
  fila.addEventListener('pointerdown', (e) => e.preventDefault());

  // a cor de verdade: a normal e a da ficha saem do CSS (a da ficha acompanha a cor do site)
  const corDa = (v) => rgbDe(pronta(v) ? getComputedStyle(botoes[CORES.findIndex(([c]) => c === v)]).backgroundColor : v);
  function mostrar() {
    for (const b of botoes) { const on = b.dataset.cor === caneta; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    const livre = !pronta(caneta);
    bRoda.classList.toggle('on', livre); bRoda.setAttribute('aria-pressed', String(livre));
    if (livre) bRoda.style.setProperty('--c', caneta);
  }

  // ---------- escrever com a cor ----------
  const noTexto = () => {
    const s = document.getSelection();
    return document.activeElement === edit && s.rangeCount && edit.contains(s.anchorNode) && edit.contains(s.focusNode) ? s : null;
  };
  const pintar = (v) => document.execCommand('foreColor', false, hexDe(corDa(v)));
  function escolher(v) {
    const s = noTexto();
    if (s && !s.isCollapsed) { pintar(v); return; }
    caneta = v;
    try { localStorage.setItem(GUARDA, v); } catch { /* sem espaço: vale só até recarregar */ }
    mostrar();
    if (s) pintar(v);
  }
  // o cursor está no meio de uma palavra: é correção, a letra nova fica da cor da palavra
  function noMeio(s) {
    const n = s.anchorNode, o = s.anchorOffset, letra = /[\p{L}\p{N}]/u;
    return n.nodeType === 3 && o > 0 && letra.test(n.data[o - 1]) && letra.test(n.data[o] || '');
  }
  function corEscrita(no) {
    for (let e = no.nodeType === 1 ? no : no.parentElement; e && e !== edit; e = e.parentElement) if (e.style.color || e.hasAttribute('color')) return true;
    return false;
  }
  // o cursor mudou de lugar: o navegador esquece a cor escolhida, então ela é posta de novo
  let digitando = false, compondo = false;
  function firmar() {
    const s = noTexto();
    if (!s || !s.isCollapsed || compondo || noMeio(s)) return;
    if (caneta === 'normal' && !corEscrita(s.anchorNode)) return; // texto comum não precisa de cor escrita nele
    if (!perto(rgbDe(document.queryCommandValue('foreColor') || '#000'), corDa(caneta))) pintar(caneta);
  }
  edit.addEventListener('compositionstart', () => { compondo = true; });
  edit.addEventListener('compositionend', () => { compondo = false; });
  edit.addEventListener('input', (e) => { digitando = /^(insertText|insertCompositionText|delete)/.test(e.inputType || ''); });
  for (const t of ['keydown', 'pointerdown']) edit.addEventListener(t, () => { digitando = false; }, true);
  document.addEventListener('selectionchange', () => {
    // quem mexeu no cursor foi a digitação: a letra seguinte continua na mesma cor (menos se a linha ficou vazia)
    if (digitando) { digitando = false; const n = document.getSelection().anchorNode; if (n && n.nodeType === 3 && n.data) return; }
    firmar();
  });
  edit.addEventListener('focus', () => setTimeout(firmar, 0));

  // ---------- o círculo cromático ----------
  const disco = roda.querySelector('.tm-disco'), brilho = roda.querySelector('.tm-brilho'), amostra = roda.querySelector('.tm-amostra');
  let hsv = [190, 0.7, 1];
  function desenhar() {
    const [h, s, v] = hsv, a = h * Math.PI / 180, cor = hexDe(hsvRgb(h, s, v));
    disco.style.setProperty('--px', `${50 + Math.sin(a) * s * 50}%`); disco.style.setProperty('--py', `${50 - Math.cos(a) * s * 50}%`);
    disco.style.setProperty('--escuro', String(1 - v));
    brilho.style.setProperty('--px', `${v * 100}%`); brilho.style.setProperty('--cheia', hexDe(hsvRgb(h, s, 1)));
    amostra.style.setProperty('--c', cor); amostra.lastElementChild.textContent = cor;
    disco.setAttribute('aria-valuenow', String(Math.round(h))); disco.setAttribute('aria-valuetext', cor);
    brilho.setAttribute('aria-valuenow', String(Math.round(v * 100)));
    return cor;
  }
  function abrirRoda(sim) {
    if (sim === !roda.hidden) return;
    roda.hidden = !sim;
    bRoda.setAttribute('aria-expanded', String(sim));
    if (!sim) return;
    if (!pronta(caneta)) hsv = rgbHsv(rgbDe(caneta));
    desenhar();
    // logo abaixo da fileira, com a borda direita na do botão (no celular o CSS encosta nos dois lados)
    const t = roda.offsetParent, tr = t.getBoundingClientRect(), r = bRoda.getBoundingClientRect(), k = tr.width / t.offsetWidth;
    roda.style.top = `${Math.max(8, Math.min((r.bottom - tr.top) / k + 10, t.offsetHeight - roda.offsetHeight - 10))}px`;
    roda.style.left = `${Math.max(10, Math.min((r.right - tr.left) / k - roda.offsetWidth, t.offsetWidth - roda.offsetWidth - 10))}px`;
  }
  // arrastar no disco ou na barra: mostra na hora, e a cor vale ao soltar
  function arrastar(alvo, ler) {
    alvo.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      e.preventDefault(); // o cursor fica no texto
      alvo.setPointerCapture(e.pointerId);
      const mv = (ev) => { const r = alvo.getBoundingClientRect(); ler((ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height); desenhar(); };
      const fim = () => { for (const [t, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', fim]]) alvo.removeEventListener(t, f); };
      const up = (ev) => { mv(ev); fim(); escolher(desenhar()); };
      alvo.addEventListener('pointermove', mv); alvo.addEventListener('pointerup', up); alvo.addEventListener('pointercancel', fim);
      mv(e);
    });
  }
  arrastar(disco, (x, y) => {
    const dx = x * 2 - 1, dy = y * 2 - 1;
    hsv[0] = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360; hsv[1] = Math.min(1, Math.hypot(dx, dy));
  });
  arrastar(brilho, (x) => { hsv[2] = Math.max(0, Math.min(1, x)); });
  // pelo teclado: setas no disco (matiz e saturação) e na barra (brilho)
  const teclas = (alvo, i, passo, j, passo2) => alvo.addEventListener('keydown', (e) => {
    const d = { ArrowRight: [i, passo], ArrowLeft: [i, -passo], ArrowUp: [j, passo2], ArrowDown: [j, -passo2] }[e.key];
    if (!d) return;
    e.preventDefault(); e.stopPropagation();
    hsv[d[0]] = d[0] ? Math.max(0, Math.min(1, hsv[d[0]] + d[1])) : (hsv[0] + d[1] + 360) % 360;
    escolher(desenhar());
  });
  teclas(disco, 0, 5, 1, 0.05); teclas(brilho, 2, 0.05, 2, 0.05);
  document.addEventListener('pointerdown', (e) => { if (!roda.hidden && !roda.contains(e.target) && !fila.contains(e.target)) abrirRoda(false); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !roda.hidden) { e.stopPropagation(); abrirRoda(false); } }, true);
  addEventListener('sk:pagina', () => abrirRoda(false));

  mostrar();
})();
