
/* neon: na primeira vez que cada página da ficha aparece (nesta visita), as linhas acendem */
(function () {
  const vistas = new Set();
  function brilhar(i) {
    if (i === 5 || vistas.has(i)) return; // Livros abre no leitor
    if (document.body.classList.contains('comu-on')) { // a Comunidade está cobrindo a ficha: espera ela fechar
      addEventListener('cm-fechou', () => setTimeout(() => brilhar([...document.querySelectorAll('.sheet')].findIndex((s) => s.classList.contains('active'))), 80), { once: true });
      return;
    }
    vistas.add(i);
    const sheet = document.querySelectorAll('.sheet')[i];
    const fim = [];
    // passa a luz pela borda de cada elemento, com atraso conforme a posição na tela
    const acender = (lista, fx, fy) => {
      const H = innerHeight, W = innerWidth;
      lista.forEach((c) => {
        const r = c.getBoundingClientRect();
        if (!r.width || r.bottom < -50 || r.top > H + 200) return;
        c.classList.add('neon');
        if (getComputedStyle(c).position === 'static') c.classList.add('neon-rel');
        c.style.setProperty('--d', `${(Math.max(0, r.top) / H * fy + Math.max(0, r.left) / W * fx).toFixed(2)}s`);
        fim.push(() => { c.classList.remove('neon', 'neon-rel'); c.style.removeProperty('--d'); });
      });
    };
    if (sheet) {
      const bg = sheet.querySelector('.pdfbg'), art = bg && bg.querySelector(':scope > .pdfart');
      if (art) {
        // cópia das linhas, clara e brilhante, que só aparece dentro da faixa de luz
        const cor = document.createElement('div'); cor.className = 'corrida';
        const copia = art.cloneNode(true);
        copia.querySelectorAll('defs').forEach((d) => d.remove());
        copia.removeAttribute('id');
        cor.append(copia); bg.append(cor);
        fim.push(() => cor.remove());
      } else {
        // páginas em HTML (Anotações, História): a luz corre pelas bordas dos botões,
        // do texto, do quadro e de quem pedir com data-neon
        acender(sheet.querySelectorAll('.notepad,.board,.btool,.tm-bt,.tm-aba,.pgsel,.pgtitle,[data-neon]'), 0.9, 0.6);
      }
      sheet.classList.add('brilha'); fim.push(() => sheet.classList.remove('brilha'));
    }
    setTimeout(() => fim.forEach((f) => f()), 2900);
  }
  addEventListener('sk:pagina', (e) => brilhar(e.detail.pagina));
  const comecar = () => {
    if (document.documentElement.classList.contains('cm-gate')) { addEventListener('cm-gate-fim', () => setTimeout(comecar, 150), { once: true }); return; }
    if (document.visibilityState !== 'visible') {
      document.addEventListener('visibilitychange', function v() { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', v); comecar(); } });
      return;
    }
    setTimeout(() => requestAnimationFrame(() => {
      const atual = [...document.querySelectorAll('.sheet')].findIndex((s) => s.classList.contains('active'));
      brilhar(atual < 0 ? 0 : atual);
    }), 350);
  };
  if (document.readyState === 'complete') comecar(); else addEventListener('load', comecar, { once: true });
})();
/* ================= glitch ao passar o mouse =================
   O nome (e o ícone) ficam "fatiados" no meio das maiúsculas: as duas metades um pouco deslocadas (sem vão
   entre elas, pra continuar legível), com um tremido rápido na entrada; o corte continua como uma linha na cor do site, com dentes e números piscando onde
   sobra espaço.
   - itens do menu ☰: a linha entra pela esquerda e sai pela direita do nome até a ponta do item;
   - botões menores (lista BOTOES): a linha nas sobras de cada lado do conteúdo e os números em volta do botão.
   Só com mouse/caneta (no toque não tem "passar por cima"); o texto dos botões não muda (os números vêm
   do CSS) e o nome volta a ser texto solto quando o mouse sai. */
(() => {
  const BOTOES = [
    // barra de cima, menu e sala
    '.hamb', '.m-head button', '.cm-app', '.cm-sino', '.cm-conta', '.cm-tab',
    // Comunidade
    '.cm-btn', '.cm-seg-b', '.cm-ferr-troca', '.cm-qdb', '.cm-qzb', '.cm-qsb', '.cm-fb-x', '.cm-ml-recolher',
    // páginas (Anotações, História, Livros), leitor de livro, diálogos e zoom
    '.btool:not(.swatch)', '.tm-bt', '.tm-aba', '.lv-tab', '.lvbar button', '.bkbox button', '.cfm button',
    '.zoomfab', '.zoompop button', '.qe-nav', '.qe-ok',
  ].join(',');
  const ITEM_MENU = '#menu .m-item';
  const NS = 'http://www.w3.org/2000/svg';
  let atual = null;

  // ---------- o que é fatiado: o texto (vira <span class="gl-txt">) e os ícones ----------
  function rotuloDe(el) {
    const nome = el.querySelector('.cm-conta-nome'); // botão da conta: só o nome
    if (nome) { nome.classList.add('gl-txt'); return nome; }
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && n.textContent.trim()) {
        const s = document.createElement('span');
        s.className = 'gl-txt'; s.dataset.glSolto = '1';
        n.replaceWith(s); s.append(n);
        return s;
      }
      if (n.nodeType === 1 && n.tagName === 'SPAN' && !n.children.length && n.textContent.trim() && !n.classList.contains('cm-av') && !n.hasAttribute('aria-hidden')) {
        n.classList.add('gl-txt');
        return n;
      }
    }
    return null;
  }
  function soltar(el) {
    el.querySelectorAll('.gl-txt').forEach((s) => {
      if (s.dataset.glSolto) s.replaceWith(...s.childNodes);
      else { s.classList.remove('gl-txt'); s.style.removeProperty('--corte'); delete s.dataset.txt; }
    });
  }

  // onde cortar: no meio das maiúsculas (não no meio da linha, que inclui o espaço das letras que descem)
  const tela = document.createElement('canvas').getContext('2d');
  function meioDasMaiusculas(el, alturaLinha) {
    tela.font = getComputedStyle(el).font;
    const m = tela.measureText('H');
    if (!m.fontBoundingBoxAscent) return alturaLinha / 2;
    const meia = (alturaLinha - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2; // meia-entrelinha
    return meia + m.fontBoundingBoxAscent - m.actualBoundingBoxAscent / 2;
  }

  const numero = () => {
    const r = Math.random();
    return String(Math.floor(r < 0.6 ? Math.random() * 10 : r < 0.85 ? Math.random() * 90 + 10 : Math.random() * 900 + 100));
  };
  // cor da linha: a do site; num botão já pintado com ela (principal, ou no hover), a do texto
  function corDaLinha(el) {
    const fundo = getComputedStyle(el).backgroundColor;
    const sonda = document.createElement('i');
    sonda.style.color = 'var(--red)'; el.append(sonda);
    const red = getComputedStyle(sonda).color; sonda.remove();
    return fundo === red ? 'currentColor' : 'var(--red)';
  }

  // um trecho de linha de x0 a x1 na altura y, com dentes pra baixo e pra cima se couber
  function trecho(x0, x1, y, alto) {
    const larg = x1 - x0, pts = [[x0, y]];
    const dentes = larg > 130 ? 3 : larg > 60 ? 2 : larg > 26 ? 1 : 0;
    const a0 = Math.min(9, Math.max(3, Math.min(y, alto - y) - 2));
    for (let i = 0; i < dentes; i++) {
      const passo = larg / dentes;
      const x = x0 + passo * i + passo * (0.3 + Math.random() * 0.4);
      const a = Math.min(a0, 5 + Math.random() * 4);
      const s = (i % 2 ? -1 : 1) * (Math.random() < 0.3 ? -1 : 1);
      pts.push([x - a, y], [x, y + s * a], [x + a, y]);
    }
    pts.push([x1, y]);
    return pts;
  }

  function ligar(el, menu) {
    const caixa = el.getBoundingClientRect();
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H || !caixa.width) return;
    // as páginas da ficha podem estar com zoom (transform): mede tudo na escala do próprio elemento
    const esc = caixa.width / el.offsetWidth || 1;
    const lx = (x) => (x - caixa.left) / esc - el.clientLeft, ly = (y) => (y - caixa.top) / esc - el.clientTop;
    const rot = rotuloDe(el);
    const icones = [...el.querySelectorAll(':scope > .ic')].filter((i) => i.getClientRects().length);
    if (!rot && !icones.length) return;
    let y = H / 2;
    if (rot) {
      rot.dataset.txt = rot.textContent;
      const b = rot.getBoundingClientRect();
      const corte = meioDasMaiusculas(rot, b.height / esc);
      rot.style.setProperty('--corte', corte.toFixed(1) + 'px');
      y = ly(b.top) + corte;
    } else {
      const b = icones[0].getBoundingClientRect();
      y = ly(b.top) + b.height / esc / 2;
    }

    // onde tem conteúdo: o nome/ícones (o que é fatiado) e o resto (contador, "Trocar", foto…)
    const fatiados = [rot, ...icones].filter(Boolean).map((e) => e.getBoundingClientRect());
    const ini = lx(Math.min(...fatiados.map((r) => r.left))), fim = lx(Math.max(...fatiados.map((r) => r.right)));
    const outros = [...el.children].filter((c) => c !== rot && !icones.includes(c) && !c.contains(rot) && getComputedStyle(c).position !== 'absolute')
      .map((c) => c.getBoundingClientRect()).filter((r) => r.width && r.height);
    const antes = Math.min(ini, ...outros.map((r) => lx(r.left))), depois = Math.max(fim, ...outros.map((r) => lx(r.right)));
    // até onde vão os dentes e números à direita do nome: antes do próximo conteúdo
    const prox = Math.min(W, ...outros.filter((r) => lx(r.left) >= fim - 1).map((r) => lx(r.left)));

    const fx = document.createElement('span');
    fx.className = 'gl-fx';
    fx.setAttribute('aria-hidden', 'true');
    if (!menu) fx.style.color = corDaLinha(el);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    const caminho = (ps, cls) => {
      const c = document.createElementNS(NS, 'path');
      c.setAttribute('d', 'M' + ps.map(([a, b]) => a.toFixed(1) + ' ' + b.toFixed(1)).join('L'));
      c.setAttribute('pathLength', '1');
      if (cls) c.setAttribute('class', cls);
      svg.append(c);
    };
    const faixas = []; // onde vão os números
    if (menu) {
      // menu: entra pela esquerda até o nome e sai do outro lado até a ponta do item
      if (ini > 8) caminho([[0, y], [ini - 5, y]], 'gl-entra');
      const l0 = Math.min(W - 30, fim + 14), l1 = Math.max(l0 + 16, prox - 12); // dentes e números só no espaço livre
      caminho([[fim + 5, y], ...trecho(l0, l1, y, H), [W, y]]);
      // números só até antes do próximo conteúdo (no item do RPG, o "Trocar"), mesmo com pouco espaço livre
      const n1 = Math.min(l1, prox - 12);
      if (n1 > fim + 10) faixas.push([fim + 8, n1, Math.max(12, (n1 - fim - 8) / 3.5)]);
      if (ini > 12) faixas.push([3, ini - 4, (ini - 6) / 3]);
    } else {
      // botão: a linha só nas sobras dos dois lados
      // (em botão só de ícone sobra pouco: vira um risquinho de cada lado, o corte chegando na borda)
      const e1 = antes - 2, d0 = depois + 2;
      if (e1 >= 2) caminho(trecho(0, e1, y, H).reverse(), 'gl-entra');
      if (W - d0 >= 2) caminho(trecho(d0, W, y, H));
    }
    fx.append(svg);

    // números em volta da linha, aparecendo conforme a linha passa
    for (const [a, b, qtd] of faixas) {
      for (let i = 0; i < Math.round(qtd); i++) {
        const d = document.createElement('i');
        d.dataset.n = numero(); // pelo CSS: o texto do elemento (textContent) não muda
        const x = a + Math.random() * (b - a);
        const yy = Math.min(H - 4, Math.max(4, y + (Math.random() * 2 - 1) * 15));
        d.style.left = x.toFixed(1) + 'px';
        d.style.top = yy.toFixed(1) + 'px';
        d.style.opacity = (0.4 + Math.random() * 0.6).toFixed(2);
        d.style.setProperty('--atraso', Math.round(100 + Math.max(0, (x - a) / Math.max(1, b - a)) * 300 + Math.random() * 100) + 'ms');
        d.style.setProperty('--dur', Math.round(700 + Math.random() * 900) + 'ms');
        fx.append(d);
      }
    }
    if (!menu) numerosEmVolta(el, caixa, caixa.top + (el.clientTop + y) * esc, [...fatiados, ...outros],
      /currentcolor/i.test(fx.style.color) ? getComputedStyle(el).color : null);
    if (getComputedStyle(el).position === 'static') el.classList.add('gl-pos');
    el.append(fx);
    el.classList.add('gl-on');
    atual = el;
  }

  // botão: os números ficam numa camada por cima da página, em volta do botão e da linha (até um pouco pra fora),
  // sem cobrir o nome; assim não somem em botão pequeno nem são cortados pelos cantos do botão
  let camada = null;
  // corDentro: num botão pintado na cor do site, os números de dentro dele vão na cor do texto
  function numerosEmVolta(el, caixa, yTela, conteudo, corDentro) {
    const M = 22, ALT = 13;
    camada = document.createElement('div');
    camada.className = 'gl-nums';
    camada.setAttribute('aria-hidden', 'true');
    const x0 = caixa.left - M, x1 = caixa.right + M;
    const cobre = (x, y) => conteudo.some((r) => x > r.left - 3 && x < r.right + 3 && y > r.top - 3 && y < r.bottom + 3);
    const qtd = Math.min(30, Math.max(10, Math.round(10 + caixa.width / 9)));
    for (let i = 0; i < qtd; i++) {
      let x, y, n = 0;
      do { x = x0 + Math.random() * (x1 - x0); y = yTela + (Math.random() * 2 - 1) * ALT; } while (cobre(x, y) && ++n < 15);
      if (n >= 15) continue;
      const d = document.createElement('i');
      d.dataset.n = numero();
      d.style.left = x.toFixed(1) + 'px';
      d.style.top = y.toFixed(1) + 'px';
      d.style.opacity = (0.4 + Math.random() * 0.6).toFixed(2);
      if (corDentro && x > caixa.left && x < caixa.right && y > caixa.top && y < caixa.bottom) d.style.color = corDentro;
      d.style.setProperty('--atraso', Math.round(60 + ((x - x0) / (x1 - x0)) * 320 + Math.random() * 100) + 'ms');
      d.style.setProperty('--dur', Math.round(700 + Math.random() * 900) + 'ms');
      camada.append(d);
    }
    document.body.append(camada);
  }

  function desligar() {
    if (!atual) return;
    atual.classList.remove('gl-on', 'gl-pos');
    atual.querySelectorAll(':scope > .gl-fx').forEach((f) => f.remove());
    if (camada) { camada.remove(); camada = null; }
    soltar(atual);
    atual = null;
  }

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    if (!e.target.closest) return;
    const item = e.target.closest(ITEM_MENU);
    const el = item || e.target.closest(BOTOES);
    if (el === atual) return;
    desligar();
    if (!el || el.disabled) return;
    if (el.closest('.fx-abre, .fx-fecha')) return; // seção do menu abrindo/fechando: o nome está embaralhado (nucleo/dobra.js)
    ligar(el, !!item);
  });
  document.addEventListener('pointerout', (e) => { if (atual && !atual.contains(e.relatedTarget)) desligar(); });
  addEventListener('scroll', () => { if (camada) desligar(); }, true); // a camada dos números não acompanha a rolagem
  // clicar: no menu (que fecha) tira o efeito; num botão, só se ele sumiu (a tela foi redesenhada)
  document.addEventListener('click', () => setTimeout(() => {
    if (atual && (atual.matches(ITEM_MENU) || !atual.isConnected || !atual.getClientRects().length)) desligar();
  }, 0));
})();
