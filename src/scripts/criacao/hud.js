/* ================= Criação rápida: a moldura de HUD =================
   A lâmina do guia ganha uma moldura de tela de HUD desenhada em SVG e refeita quando muda de tamanho: contorno com
   chanfros (o de baixo à direita é o canto cortado do site), uma aba em cima com listras, uma barra cheia embaixo, a
   moldura fina de dentro, uma faixa listrada na esquerda, cantoneiras grossas e, nas margens, os detalhes de visor
   (linhas de dados, setas, bolinhas, +, barrinhas de gráfico e os encaixes do lado direito). Tudo em currentColor:
   segue a cor do site. O conteúdo fica por cima, dentro da moldura de dentro (as margens estão em criacao.css). */
(function criacaoHud() {
  const NS = 'http://www.w3.org/2000/svg';
  const P = (pts) => pts.map(([x, y]) => `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`).join(' ');
  const pol = (cls, pts) => `<polygon class="${cls}" points="${P(pts)}"/>`;
  const lin = (cls, pts) => `<polyline class="${cls}" points="${P(pts)}"/>`;
  const GRAFICO = [10, 6, 13, 4, 8, 15, 6, 11, 5, 9, 13, 7, 10, 4];

  function pecas(w, h) {
    const T = 12, B = h - 12, L = 1, R = w - 1, s = [];
    const peq = w < 560;
    const ta = peq ? 24 : 34 + w * 0.04, tb = ta + Math.min(peq ? 120 : 250, w * 0.34);
    const bw = Math.min(peq ? 110 : 220, w * 0.3), ba = (w - bw) / 2;
    const ny = Math.max(T + 70, h * 0.38), nh = Math.min(76, h * 0.16);
    const fora = [[L, T + 22], [L + 22, T], [ta, T], [ta + 11, L], [tb, L], [tb + 11, T], [R - 30, T], [R, T + 30],
      [R, ny], [R - 6, ny + 6], [R - 6, ny + nh], [R, ny + nh + 6], [R, B - 24], [R - 24, B],
      [ba + bw + 11, B], [ba + bw, h - 1], [ba, h - 1], [ba - 11, B], [L + 14, B], [L, B - 14]];
    s.push(pol('hd-fd', fora));
    // a aba de cima, listrada
    for (let x = ta + 18; x < tb - 8; x += 13) s.push(pol('hd-f', [[x, T - 2], [x + 7, 3], [x + 12, 3], [x + 5, T - 2]]));
    // a barra de baixo
    s.push(pol('hd-f', [[ba - 5, B + 3], [ba + bw + 5, B + 3], [ba + bw - 1, h - 4], [ba + 1, h - 4]]));
    // o contorno e a moldura fina de dentro
    s.push(pol('hd-l', fora));
    s.push(pol('hd-l2', [[L + 15, T + 24], [L + 31, T + 8], [R - 33, T + 8], [R - 11, T + 30], [R - 11, B - 26], [R - 29, B - 8], [L + 25, B - 8], [L + 15, B - 18]]));
    // faixa listrada na esquerda, entre o contorno e a moldura de dentro
    const y0 = h * 0.5, y1 = Math.min(B - 46, y0 + Math.max(90, h * 0.24));
    for (let y = y0; y < y1; y += 9) s.push(pol('hd-f', [[L + 3, y + 7], [L + 11, y], [L + 11, y + 4], [L + 3, y + 11]]));
    // cantoneiras grossas
    s.push(pol('hd-f', [[L, T + 22], [L + 22, T], [L + 72, T], [L + 72, T + 4], [L + 24, T + 4], [L + 4, T + 24], [L + 4, T + 72], [L, T + 72]]));
    s.push(pol('hd-f', [[R, B - 72], [R, B - 24], [R - 24, B], [R - 72, B], [R - 72, B - 4], [R - 26, B - 4], [R - 4, B - 26], [R - 4, B - 72]]));
    // encaixes no recuo da direita
    for (let k = 0; k < 3; k++) s.push(`<rect class="hd-f" x="${R - 4}" y="${Math.round(ny + 14 + k * 16)}" width="4" height="9"/>`);
    // em cima: linhas de dados à esquerda, setas à direita
    [[30, 0], [16, 4], [23, 8]].forEach(([lw, dy]) => s.push(`<rect class="hd-d" x="${L + 36}" y="${T + 12 + dy}" width="${lw}" height="2"/>`));
    for (let k = 0; k < 3; k++) { const x = R - 96 + k * 8, y = T + 18; s.push(lin('hd-c', [[x, y - 5], [x + 5, y], [x, y + 5]])); }
    // embaixo: bolinhas e + à esquerda, gráfico de barrinhas à direita
    for (let k = 0; k < 4; k++) s.push(`<circle class="${k ? 'hd-c' : 'hd-f'}" cx="${L + 38 + k * 12}" cy="${B - 18}" r="3"/>`);
    s.push(lin('hd-c', [[L + 92, B - 18], [L + 102, B - 18]]), lin('hd-c', [[L + 97, B - 23], [L + 97, B - 13]]));
    if (!peq) GRAFICO.forEach((a, k) => s.push(`<rect class="hd-d" x="${R - 46 - k * 6}" y="${B - 12 - a}" width="2" height="${a}"/>`));
    return s.join('');
  }

  // põe a moldura em el (que precisa de position) e refaz quando el muda de tamanho
  function moldura(el) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'sk-hud');
    svg.setAttribute('aria-hidden', 'true');
    el.prepend(svg);
    let antes = '';
    const desenhar = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h || antes === `${w}x${h}`) return;
      antes = `${w}x${h}`;
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      svg.innerHTML = pecas(w, h);
    };
    if (window.ResizeObserver) new ResizeObserver(desenhar).observe(el);
    else window.addEventListener('resize', desenhar);
    desenhar();
    return svg;
  }

  window.__criacaoHud = { moldura };
})();
