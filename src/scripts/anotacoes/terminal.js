/* ================= anotações: o terminal (aparência e animações) =================
   window.__tm, usado por editor.js:
   - ligar(): ao entrar na página, a linha de cima varre e o texto se decifra (caracteres embaralhados que assentam);
   - trocar(fazer, depois): troca de aba com um glitch rápido e o texto novo se decifrando;
   - apagar(fazer): as letras da página caem e somem; depois liga a página que ficou;
   - salvo(coube): "salvo 16:39" pisca na barra de baixo e, de vez em quando, uma varredura desce pela tela; se não
     coube no navegador, a barra diz que não salvou;
   - marcar(termo): depois da busca, as palavras achadas ganham uma mira amarela que some sozinha;
   - status(arq, palavras): a barra de baixo.
   Ao digitar, cada letra nova acende em ciano e esfria (uma cópia por cima: o texto de verdade não é mexido).
   Tudo isso é por cima do editor (cópias e camadas sem clique): o que se escreve nunca muda por causa da animação.
   Também: a luz que segue o mouse, a formatação que aparece sobre o texto selecionado e o Ctrl+F (busca).
   Com "menos movimento" no aparelho, nada anima. */
(() => {
  const tela = $('#tm-tela');
  if (!tela) return;
  const pad = $('#notepad'), edit = $('#npedit'), fx = tela.querySelector('.tm-fx');
  const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const G = '#%&*<>/\\|=+$@01{}[]';
  const sorteio = () => G[Math.random() * G.length | 0];
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  // a folha tem zoom no PC: medidas da tela (getBoundingClientRect) ÷ escala = pontos do CSS
  const escala = (e) => (e.offsetWidth ? e.getBoundingClientRect().width / e.offsetWidth : 1);
  let ocupado = false;

  // ---------- decifrar: uma cópia do texto por cima, embaralhada, que vai assentando ----------
  function decifrar(dur = 520) {
    if (calmo() || !pad.offsetParent) return Promise.resolve();
    pad.querySelector('.tm-fantasma')?.remove();
    const f = edit.cloneNode(true);
    f.removeAttribute('id'); f.removeAttribute('contenteditable'); f.setAttribute('aria-hidden', 'true');
    f.classList.add('tm-fantasma');
    pad.append(f); pad.classList.add('tm-cobre');
    const nos = [];
    const w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT);
    // só o que está à vista (as primeiras linhas): o resto aparece pronto
    const ate = pad.scrollTop + pad.clientHeight;
    while (w.nextNode() && nos.length < 90) {
      const n = w.currentNode;
      if (!n.textContent.trim()) continue;
      if (n.parentElement.offsetTop > ate) break;
      nos.push({ n, txt: n.textContent });
    }
    const passo = nos.length ? Math.min(45, 420 / nos.length) : 0, um = Math.max(180, dur - passo * nos.length);
    const t0 = performance.now();
    // o título também se decifra (só se ninguém estiver escrevendo nele)
    const tit = $('#np-title'), titTxt = tit.value;
    return new Promise((fim) => {
      (function quadro() {
        const t = performance.now() - t0;
        let pronto = true;
        nos.forEach((o, i) => {
          const p = Math.max(0, Math.min(1, (t - i * passo) / um));
          if (p < 1) pronto = false;
          const k = Math.floor(o.txt.length * p);
          o.n.textContent = o.txt.slice(0, k) + [...o.txt.slice(k)].map((c) => (c.trim() ? sorteio() : c)).join('');
        });
        if (document.activeElement !== tit) {
          const p = Math.min(1, t / 380), k = Math.floor(titTxt.length * p);
          tit.value = titTxt.slice(0, k) + [...titTxt.slice(k)].map((c) => (c.trim() ? sorteio() : c)).join('');
          if (p < 1) pronto = false;
        }
        if (!pronto) { requestAnimationFrame(quadro); return; }
        if (document.activeElement !== tit) tit.value = titTxt;
        f.remove(); pad.classList.remove('tm-cobre');
        fim();
      })();
    });
  }

  function varrerLinha() {
    if (calmo()) return;
    fx.querySelector('.tm-linha').animate([{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 0 }],
      { duration: 700, easing: 'ease-out' });
  }
  function ligar() { varrerLinha(); return decifrar(620); }

  async function trocar(fazer, depois) {
    if (calmo() || ocupado || !pad.offsetParent) { fazer(); if (depois) depois(); return; }
    ocupado = true;
    try {
      tela.classList.remove('tm-gl'); void tela.offsetWidth; tela.classList.add('tm-gl');
      await esperar(170);
      fazer();
      await decifrar(480);
      tela.classList.remove('tm-gl');
    } finally { ocupado = false; }
    if (depois) depois();
  }

  // ---------- apagar: as letras caem ----------
  async function apagar(fazer) {
    if (calmo() || ocupado || !pad.offsetParent) { fazer(); return; }
    ocupado = true;
    try {
      const f = edit.cloneNode(true);
      f.removeAttribute('id'); f.removeAttribute('contenteditable'); f.setAttribute('aria-hidden', 'true');
      f.classList.add('tm-fantasma');
      pad.append(f); pad.classList.add('tm-cobre');
      const letras = [];
      const w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT), nos = [];
      while (w.nextNode()) nos.push(w.currentNode);
      for (const n of nos) {
        if (letras.length > 700) { n.textContent = ''; continue; }
        const frag = document.createDocumentFragment();
        for (const c of n.textContent) { const s = document.createElement('span'); s.className = 'tm-cai'; s.textContent = c; frag.append(s); letras.push(s); }
        n.replaceWith(frag);
      }
      await esperar(30);
      for (const s of letras) {
        s.style.transitionDelay = `${(Math.random() * 0.35).toFixed(2)}s`;
        s.style.transform = `translate(${Math.round(Math.random() * 40 - 20)}px,${Math.round(120 + Math.random() * 220)}px) rotate(${Math.round(Math.random() * 120 - 60)}deg)`;
        s.style.opacity = '0';
      }
      await esperar(1250);
      f.remove(); pad.classList.remove('tm-cobre');
      fazer();
      await ligar();
    } finally { ocupado = false; }
  }

  // ---------- salvar ----------
  let ultimaVarredura = 0;
  function salvo(coube = true) {
    const st = $('#tm-st-salvo'), d = new Date();
    st.classList.toggle('erro', !coube);
    if (!coube) { st.textContent = 'não salvou: sem espaço no navegador'; return; }
    st.textContent = `salvo ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (calmo() || !pad.offsetParent) return;
    st.classList.remove('pisca'); void st.offsetWidth; st.classList.add('pisca');
    if (Date.now() - ultimaVarredura < 8000) return; // discreto: no máximo uma varredura a cada 8 s
    ultimaVarredura = Date.now();
    fx.querySelector('.tm-scan').animate([{ top: '-100px' }, { top: `${tela.offsetHeight}px` }], { duration: 900, easing: 'ease-in-out' });
  }
  function status(arq, palavras) {
    $('#tm-st-arq').textContent = arq;
    $('#tm-st-pal').textContent = palavras;
  }

  // ---------- buscar: mira nas palavras achadas ----------
  const semAcento = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function marcar(termo) {
    const alvo = semAcento(termo || '');
    if (alvo.length < 2) return;
    pad.querySelectorAll('.tm-mira').forEach((m) => m.remove());
    const pr = pad.getBoundingClientRect(), k = escala(pad);
    const w = document.createTreeWalker(edit, NodeFilter.SHOW_TEXT);
    let primeira = null, n = 0;
    while (w.nextNode() && n < 40) {
      const no = w.currentNode, txt = no.textContent;
      // letra a letra, pra posição bater com o texto original (acentos têm o mesmo tamanho)
      const plano = [...txt].map((c) => semAcento(c)[0] || c).join('');
      let at = plano.indexOf(alvo);
      while (at >= 0 && n < 40) {
        const r = document.createRange();
        r.setStart(no, at); r.setEnd(no, Math.min(txt.length, at + alvo.length));
        for (const q of r.getClientRects()) {
          const m = el('div', 'tm-mira');
          const x = (q.left - pr.left) / k + pad.scrollLeft, y = (q.top - pr.top) / k + pad.scrollTop;
          Object.assign(m.style, { left: `${x - 3}px`, top: `${y - 2}px`, width: `${q.width / k + 6}px`, height: `${q.height / k + 4}px` });
          pad.append(m);
          if (primeira == null) primeira = y;
          setTimeout(() => m.remove(), 2900);
        }
        n++;
        at = plano.indexOf(alvo, at + alvo.length);
      }
    }
    if (primeira != null && (primeira < pad.scrollTop || primeira > pad.scrollTop + pad.clientHeight - 40)) pad.scrollTop = Math.max(0, primeira - pad.clientHeight / 3);
  }

  // ---------- digitar: a letra nova acende em ciano e esfria ----------
  edit.addEventListener('input', (e) => {
    if (calmo() || e.inputType !== 'insertText' || !e.data || pad.querySelectorAll('.tm-faisca').length > 14) return;
    const s = document.getSelection();
    if (!s.rangeCount) return;
    const r = s.getRangeAt(0).cloneRange();
    const no = r.startContainer;
    if (no.nodeType !== 3 || r.startOffset < 1) return;
    const letra = e.data.slice(-1);
    // o retângulo da letra que acabou de entrar (antes do cursor)
    const q = document.createRange(); q.setStart(no, r.startOffset - 1); q.setEnd(no, r.startOffset);
    const b = q.getClientRects()[0];
    if (!b || !b.width) return;
    const pr = pad.getBoundingClientRect(), k = escala(pad), est = getComputedStyle(no.parentElement);
    const f = el('span', 'tm-faisca');
    f.textContent = letra;
    Object.assign(f.style, {
      left: `${(b.left - pr.left) / k + pad.scrollLeft}px`, top: `${(b.top - pr.top) / k + pad.scrollTop}px`,
      font: est.font, lineHeight: `${b.height / k}px`,
    });
    f.addEventListener('animationend', () => f.remove());
    pad.append(f);
  });

  // ---------- luz do mouse ----------
  tela.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = tela.getBoundingClientRect(), k = escala(tela);
    tela.style.setProperty('--mx', `${(e.clientX - r.left) / k}px`);
    tela.style.setProperty('--my', `${(e.clientY - r.top) / k}px`);
  });
  tela.addEventListener('pointerleave', () => { tela.style.setProperty('--mx', '-400px'); });

  // ---------- formatação sobre o texto selecionado ----------
  const barra = $('#tm-fmt');
  function posicionar() {
    const s = document.getSelection();
    if (!s.rangeCount || s.isCollapsed || !edit.contains(s.anchorNode) || !edit.contains(s.focusNode)) { barra.hidden = true; return; }
    barra.hidden = false;
    if (document.body.classList.contains('mob') || document.body.classList.contains('land')) return; // no celular fica presa embaixo
    const r = s.getRangeAt(0).getBoundingClientRect(), tr = tela.getBoundingClientRect(), k = escala(tela);
    let x = (r.left + r.width / 2 - tr.left) / k - barra.offsetWidth / 2;
    let y = (r.top - tr.top) / k - barra.offsetHeight - 12;
    if (y < 8) y = (r.bottom - tr.top) / k + 12;
    x = Math.max(10, Math.min(tela.offsetWidth - barra.offsetWidth - 10, x));
    barra.style.left = `${x}px`; barra.style.top = `${y}px`;
  }
  document.addEventListener('selectionchange', posicionar);
  pad.addEventListener('scroll', () => { if (!barra.hidden) posicionar(); });

  // ---------- Ctrl+F: busca nas anotações (com a página à vista) ----------
  const naPagina = () => !!tela.closest('.sheet.active') && !document.querySelector('.jn-bg, .cfm-bg');
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f' && naPagina()) {
      e.preventDefault(); e.stopPropagation();
      $('#nt-busca').click();
    }
  }, true);

  // entrar na página liga o terminal
  addEventListener('sk:pagina', (e) => { if (e.detail.pagina === 3) setTimeout(e.detail.rolando ? varrerLinha : ligar, 30); }); // rolando, o texto já estava à vista

  window.__tm = { ligar, trocar, apagar, salvo, status, marcar, decifrar };
})();
