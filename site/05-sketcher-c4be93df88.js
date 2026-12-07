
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
        // páginas em HTML (Anotações, História, ficha do Sistema livre): a luz corre pelas bordas dos botões,
        // do texto, do quadro e de quem pedir com data-neon
        acender(sheet.querySelectorAll('.notepad,.board,.btool,.pgsel,.pgtitle,[data-neon]'), 0.9, 0.6);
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
/* ================= menu ☰: efeito ao passar o mouse num item =================
   o nome do item fica "fatiado" por uma linha (como letreiro de abertura) e essa linha
   atravessa o item virando um pulso, com dentes e números piscando em volta, na cor do site.
   Só com mouse/caneta (no toque não tem "passar por cima"). */
(() => {
  const menu = document.getElementById('menu');
  if (!menu) return;
  const NS = 'http://www.w3.org/2000/svg';
  let atual = null;

  // o nome do item: o texto solto vira <span class="m-txt">; no item do RPG o nome já é um <span>
  function rotuloDe(item) {
    const ja = item.querySelector(':scope > .m-txt');
    if (ja) return ja;
    for (const n of item.childNodes) {
      if (n.nodeType === 3 && n.textContent.trim()) {
        const s = document.createElement('span');
        s.className = 'm-txt';
        n.replaceWith(s); s.append(n);
        return s;
      }
      if (n.nodeType === 1 && n.tagName === 'SPAN') { n.classList.add('m-txt'); return n; }
    }
    return null;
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

  function ligar(item) {
    const caixa = item.getBoundingClientRect();
    const W = caixa.width, H = caixa.height;
    if (!W || !H) return;
    const rot = rotuloDe(item);
    let y = H / 2, iniTxt = 12, fimTxt = 12;
    if (rot) {
      rot.dataset.txt = rot.textContent;
      const b = rot.getBoundingClientRect();
      const corte = meioDasMaiusculas(rot, b.height);
      rot.style.setProperty('--corte', corte.toFixed(1) + 'px');
      y = b.top - caixa.top + corte;
      iniTxt = b.left - caixa.left;
      fimTxt = b.right - caixa.left;
    }
    // espaço livre: depois do nome até o que vem à direita (contador, "Trocar")
    const dir = rot && rot.nextElementSibling ? rot.nextElementSibling.getBoundingClientRect() : null;
    const livre0 = Math.min(W - 30, fimTxt + 14);
    const livre1 = Math.max(livre0 + 16, (dir && dir.width ? dir.left - caixa.left : W) - 12);
    const larg = livre1 - livre0;

    // a linha: entra pela esquerda até o nome, o corte atravessa o nome e ela sai do outro lado
    // com dentes pra baixo e pra cima no espaço livre
    const pts = [[fimTxt + 5, y]];
    const dentes = larg > 130 ? 3 : larg > 60 ? 2 : larg > 22 ? 1 : 0;
    for (let i = 0; i < dentes; i++) {
      const passo = larg / dentes;
      const x = livre0 + passo * i + passo * (0.3 + Math.random() * 0.4);
      const a = 5 + Math.random() * 4;
      const s = (i % 2 ? -1 : 1) * (Math.random() < 0.3 ? -1 : 1);
      pts.push([x - a, y], [x, y + s * a], [x + a, y]);
    }
    pts.push([W, y]);
    const fx = document.createElement('span');
    fx.className = 'm-fx';
    fx.setAttribute('aria-hidden', 'true');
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
    if (rot && iniTxt > 8) caminho([[0, y], [iniTxt - 5, y]], 'm-fx-entra');
    caminho(pts);
    fx.append(svg);

    // números em volta da linha, aparecendo conforme a linha passa
    const qtd = Math.round(Math.max(5, larg / 8));
    for (let i = 0; i < qtd; i++) {
      const d = document.createElement('i');
      d.dataset.n = numero(); // pelo CSS: o texto do item (textContent) não muda
      const x = livre0 - 6 + Math.random() * (larg + 6);
      d.style.left = x.toFixed(1) + 'px';
      d.style.top = (y + (Math.random() * 2 - 1) * 12).toFixed(1) + 'px';
      d.style.opacity = (0.3 + Math.random() * 0.65).toFixed(2);
      d.style.setProperty('--atraso', Math.round(100 + Math.max(0, (x - livre0) / larg) * 300 + Math.random() * 100) + 'ms'); // conforme a linha passa
      d.style.setProperty('--dur', Math.round(700 + Math.random() * 900) + 'ms');
      fx.append(d);
    }
    item.append(fx);
    item.classList.add('m-corte');
    atual = item;
  }

  function desligar() {
    if (!atual) return;
    atual.classList.remove('m-corte');
    atual.querySelectorAll(':scope > .m-fx').forEach((f) => f.remove());
    atual = null;
  }

  menu.addEventListener('pointerover', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    const item = e.target.closest && e.target.closest('.m-item');
    if (!item || !menu.contains(item) || item === atual) return;
    desligar();
    ligar(item);
  });
  menu.addEventListener('pointerout', (e) => { if (atual && !atual.contains(e.relatedTarget)) desligar(); });
  menu.addEventListener('click', desligar);
})();
