/* ================= Criação rápida: a moldura de HUD =================
   A lâmina do guia ganha uma moldura de tela de HUD desenhada em SVG e refeita quando muda de tamanho: contorno com
   chanfros (o de baixo à direita é o canto cortado do site), uma aba em cima com listras, uma barra cheia embaixo, a
   moldura fina de dentro, uma faixa listrada na esquerda, cantoneiras grossas e, nas margens, os detalhes de visor
   (linhas de dados, setas, bolinhas, +, barrinhas de gráfico e os encaixes do lado direito). Tudo em currentColor:
   segue a cor do site. O conteúdo fica por cima, dentro da moldura de dentro (as margens estão em criacao.css).
   As peças vêm em três grupos (em cima, lados, embaixo) pra religar em pedaços depois de uma queda de energia
   (passagem.js). E a moldura se desgasta: a cada passo passado, mais pixels mortos no contorno e uma rachadura no canto
   de cima à direita que cresce (desgaste(n)); a rachadura acende quando a energia cai. */
(function criacaoHud() {
  const NS = 'http://www.w3.org/2000/svg';
  const P = (pts) => pts.map(([x, y]) => `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`).join(' ');
  const pol = (cls, pts) => `<polygon class="${cls}" points="${P(pts)}"/>`;
  const lin = (cls, pts) => `<polyline class="${cls}" points="${P(pts)}"/>`;
  const GRAFICO = [10, 6, 13, 4, 8, 15, 6, 11, 5, 9, 13, 7, 10, 4];
  // sorteio fixo (a mesma cicatriz no mesmo lugar toda vez que redesenha)
  function semente(n) { let a = n >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function pecas(w, h, desgaste) {
    const T = 12, B = h - 12, L = 1, R = w - 1, cima = [], lados = [], baixo = [], dano = [];
    const peq = w < 560;
    const ta = peq ? 24 : 34 + w * 0.04, tb = ta + Math.min(peq ? 120 : 250, w * 0.34);
    const bw = Math.min(peq ? 110 : 220, w * 0.3), ba = (w - bw) / 2;
    const ny = Math.max(T + 70, h * 0.38), nh = Math.min(76, h * 0.16);
    const fora = [[L, T + 22], [L + 22, T], [ta, T], [ta + 11, L], [tb, L], [tb + 11, T], [R - 30, T], [R, T + 30],
      [R, ny], [R - 6, ny + 6], [R - 6, ny + nh], [R, ny + nh + 6], [R, B - 24], [R - 24, B],
      [ba + bw + 11, B], [ba + bw, h - 1], [ba, h - 1], [ba - 11, B], [L + 14, B], [L, B - 14]];
    // em cima: a aba listrada, a cantoneira, as linhas de dados e as setas
    for (let x = ta + 18; x < tb - 8; x += 13) cima.push(pol('hd-f', [[x, T - 2], [x + 7, 3], [x + 12, 3], [x + 5, T - 2]]));
    cima.push(pol('hd-f', [[L, T + 22], [L + 22, T], [L + 72, T], [L + 72, T + 4], [L + 24, T + 4], [L + 4, T + 24], [L + 4, T + 72], [L, T + 72]]));
    [[30, 0], [16, 4], [23, 8]].forEach(([lw, dy]) => cima.push(`<rect class="hd-d" x="${L + 36}" y="${T + 12 + dy}" width="${lw}" height="2"/>`));
    for (let k = 0; k < 3; k++) { const x = R - 96 + k * 8, y = T + 18; cima.push(lin('hd-c', [[x, y - 5], [x + 5, y], [x, y + 5]])); }
    // lados: o contorno, a moldura fina de dentro, a faixa listrada da esquerda e os encaixes da direita
    lados.push(pol('hd-l', fora));
    lados.push(pol('hd-l2', [[L + 15, T + 24], [L + 31, T + 8], [R - 33, T + 8], [R - 11, T + 30], [R - 11, B - 26], [R - 29, B - 8], [L + 25, B - 8], [L + 15, B - 18]]));
    const y0 = h * 0.5, y1 = Math.min(B - 46, y0 + Math.max(90, h * 0.24));
    for (let y = y0; y < y1; y += 9) lados.push(pol('hd-f', [[L + 3, y + 7], [L + 11, y], [L + 11, y + 4], [L + 3, y + 11]]));
    for (let k = 0; k < 3; k++) lados.push(`<rect class="hd-f" x="${R - 4}" y="${Math.round(ny + 14 + k * 16)}" width="4" height="9"/>`);
    // embaixo: a barra, a cantoneira, as bolinhas, o + e o gráfico de barrinhas
    baixo.push(pol('hd-f', [[ba - 5, B + 3], [ba + bw + 5, B + 3], [ba + bw - 1, h - 4], [ba + 1, h - 4]]));
    baixo.push(pol('hd-f', [[R, B - 72], [R, B - 24], [R - 24, B], [R - 72, B], [R - 72, B - 4], [R - 26, B - 4], [R - 4, B - 26], [R - 4, B - 72]]));
    for (let k = 0; k < 4; k++) baixo.push(`<circle class="${k ? 'hd-c' : 'hd-f'}" cx="${L + 38 + k * 12}" cy="${B - 18}" r="3"/>`);
    baixo.push(lin('hd-c', [[L + 92, B - 18], [L + 102, B - 18]]), lin('hd-c', [[L + 97, B - 23], [L + 97, B - 13]]));
    if (!peq) GRAFICO.forEach((a, k) => baixo.push(`<rect class="hd-d" x="${R - 46 - k * 6}" y="${B - 12 - a}" width="2" height="${a}"/>`));
    // o desgaste: pixels mortos cortando o contorno e a rachadura no canto de cima à direita
    if (desgaste > 0) {
      const r = semente(97);
      const pontos = [() => [L + 30 + r() * (ta - 40), T], () => [tb + 20 + r() * (R - 60 - tb), T], () => [L, T + 80 + r() * (B - T - 180)],
        () => [R, T + 40 + r() * (ny - T - 50)], () => [L + 30 + r() * (ba - 50), B], () => [ba + bw + 20 + r() * (R - ba - bw - 110), B]];
      for (let i = 0; i < Math.min(24, desgaste * 3); i++) {
        const [x, y] = pontos[i % pontos.length](), s = 3 + Math.floor(r() * 4);
        dano.push(`<rect class="hd-morto" x="${Math.round(x - s / 2)}" y="${Math.round(y - s / 2)}" width="${s}" height="${s}"/>`);
        if (r() < 0.5) dano.push(`<rect class="hd-d" x="${Math.round(x + s)}" y="${Math.round(y - 1)}" width="2" height="2"/>`);
      }
      if (desgaste >= 2) {
        const passos = Math.min(9, 2 + desgaste), tr = [[R - 14, T + 15]];
        for (let i = 1; i <= passos; i++) tr.push([R - 14 - i * 15 - r() * 8, T + 15 + i * 11 + (r() - 0.5) * 14]);
        dano.push(lin('hd-trinca', tr));
        if (desgaste >= 4) { const m = tr[Math.floor(tr.length / 2)]; dano.push(lin('hd-trinca', [m, [m[0] - 20 - r() * 10, m[1] - 18], [m[0] - 34, m[1] - 24 - r() * 8]])); }
      }
    }
    return pol('hd-fd', fora) + `<g class="hd-g1">${cima.join('')}</g><g class="hd-g2">${lados.join('')}</g><g class="hd-g3">${baixo.join('')}</g><g class="hd-g4">${dano.join('')}</g>`;
  }

  // põe a moldura em el (que precisa de position) e refaz quando el muda de tamanho ou de desgaste
  function moldura(el) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'sk-hud');
    svg.setAttribute('aria-hidden', 'true');
    el.prepend(svg);
    let antes = '', desgaste = 0;
    const desenhar = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h || antes === `${w}x${h}x${desgaste}`) return;
      antes = `${w}x${h}x${desgaste}`;
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      svg.innerHTML = pecas(w, h, desgaste);
    };
    if (window.ResizeObserver) new ResizeObserver(desenhar).observe(el);
    else window.addEventListener('resize', desenhar);
    desenhar();
    return { svg, desgaste(n) { desgaste = Math.max(0, Math.min(8, n | 0)); desenhar(); }, nivel: () => desgaste };
  }

  window.__criacaoHud = { moldura };
})();
