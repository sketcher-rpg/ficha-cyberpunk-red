/* ================= bonecos: retratos desenhados por conta =================
   Cada boneco é um busto que vira uma malha grossa de quadradinhos de tamanhos diferentes (meio-tom): quanto mais escuro
   o ponto, maior o quadrado. Nada de imagem pronta: o desenho sai das contas daqui, na hora.
   A ficha guarda só o nome do boneco (`__boneco: 'moicano'`), nunca a imagem. A foto da pessoa (`__img`) sempre ganha:
   quem mostra o retrato pede `retratoDe(dados)`. Nome que não existe mais (boneco tirado daqui) cai em outro, sempre o mesmo.
   O jeito deles (os 9 primeiros deram o tom): uma tinta só, fundo limpo, luz da esquerda e sombra chapada na direita, rosto
   só sugerido. Cada um se conhece pela silhueta e por um elemento forte; detalhe pequeno vira sujeira no tamanho de avatar.
   Boneco novo: uma linha em LISTA com as camadas, de trás pra frente. Camada é (x, y) => tom (0 papel, 1 tinta cheia) ou
   nada, se o ponto está fora dela. O rosto fica em volta de (0, -0,2); a caixa vai de -1 a 1. */
const { BONECOS, bonecoUrl, sortearBoneco, trocarBoneco, retratoDe } = (() => {
  const PAPEL = '#ece8e1', TINTA = '#14110f', LADO = 34, FUNDO = 0.06;
  const { abs, min, max, sin, cos, hypot, atan2 } = Math;
  const lim = (v, a = 0, b = 1) => max(a, min(b, v));

  // ---------- formas: (x, y) => dentro? ----------
  const el = (cx, cy, rx, ry) => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
  const cx = (x0, y0, x1, y1) => (x, y) => x > x0 && x < x1 && y > y0 && y < y1;
  const risco = (x1, y1, x2, y2, r, r2 = r) => (x, y) => { // traço com a grossura indo de r a r2
    const dx = x2 - x1, dy = y2 - y1, k = lim(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy));
    return hypot(x - x1 - k * dx, y - y1 - k * dy) < r + (r2 - r) * k;
  };
  const pol = (...p) => (x, y) => { // polígono: x1, y1, x2, y2…
    let d = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) d = !d;
    return d;
  };
  const par = (f) => (x, y) => f(abs(x), y); // dos dois lados
  const e = (f, g) => (x, y) => f(x, y) && g(x, y);
  const ou = (...f) => (x, y) => f.some((k) => k(x, y));
  const sem = (f, g) => (x, y) => f(x, y) && !g(x, y);
  const t = (forma, tom) => (x, y) => (forma(x, y) ? (typeof tom === 'function' ? tom(x, y) : tom) : undefined); // a tinta
  const luz = (a, b, larg = 0.4) => (x) => lim(a + (b - a) * (0.5 + x / (2 * larg)), 0.1, 0.95); // claro à esquerda, escuro à direita

  // ---------- o busto ----------
  const CABECA = el(0, -0.2, 0.36, 0.47), OMBROS = el(0, 1.12, 0.92, 0.74);
  const roupa = t(OMBROS, (x) => lim(0.62 + 0.45 * x, 0.3, 0.95) + (abs(x) < 0.025 ? 0.4 : 0)); // com o fecho no meio
  const pescoco = t(cx(-0.17, 0.1, 0.17, 0.5), 0.75);
  const rosto = t(CABECA, (x) => lim(0.42 + 0.62 * (x / 0.36), 0.1, 0.86));
  const olhos = t((x, y) => abs(abs(x) - 0.15) < 0.075 && abs(y + 0.24) < 0.03, 0.95);
  const boca = t((x, y) => abs(x) < 0.1 && abs(y - 0.06) < 0.02, 0.85);
  const cara = [roupa, pescoco, rosto, boca, olhos];
  const testa = (linha, tom = 0.95) => t(e(CABECA, (x, y) => y < linha(x)), tom); // cabelo por cima da cabeça
  const topo = (linha, g = 0.04, tom = 0.95) => t(e(el(0, -0.22, 0.36 + g, 0.47 + g), (x, y) => y < linha(x)), tom); // o mesmo, com volume
  const visor = [t(e(CABECA, (x, y) => y > -0.34 && y < -0.15), 1), t(e(CABECA, (x, y) => y > -0.27 && y < -0.22 && x < 0.2), 0)];

  // ---------- os bonecos: [nome, como se chama, camadas] ----------
  const LISTA = [
    ['moicano', 'Moicano', [...cara, t((x, y) => abs(x) < 0.11 && y > -1 && y < -0.45, 0.95)]],
    ['visor', 'Visor', [...cara, testa((x) => -0.42 + 0.1 * sin(x * 14), 0.92), ...visor]],
    ['longo', 'Cabelo longo', [t(el(0, -0.1, 0.5, 0.72), 0.9), roupa, t(el(0, -0.1, 0.5, 0.72), 0.9), rosto, boca, olhos, t(e(CABECA, (x, y) => y < -0.4 || abs(x) > 0.28), 0.95)]],
    ['ladocurto', 'Cabelo pro lado', [...cara, t((x, y) => x < 0 && el(-0.08, -0.08, 0.42, 0.62)(x, y) && !CABECA(x, y), 0.92), t(el(0.37, 0.02, 0.05, 0.05), 1), rosto, boca, olhos, testa((x) => -0.28 - 0.42 * x)]],
    ['gorro', 'Gorro e barba', [...cara, t(e(CABECA, (x, y) => y > 0.02 && !(y < 0.09 && abs(x) < 0.12)), 0.88), t(e(el(0, -0.42, 0.41, 0.32), (x, y) => y < -0.34), (x, y) => (y > -0.44 ? 1 : 0.7))]],
    ['capacete', 'Capacete', [...cara, ...visor, t(e(el(0, -0.32, 0.45, 0.46), (x, y) => y < -0.2), (x) => max(0.25, 0.55 + 0.7 * x) + (abs(x) < 0.03 ? 0.4 : 0))]],
    ['cicatriz', 'Careca com cicatriz', [roupa, pescoco, rosto, t(e(CABECA, (x, y) => abs(x - 0.1 - 0.3 * (y + 0.2)) < 0.022), 1), boca, olhos]],
    ['capuz', 'Capuz', [t(ou(el(0, -0.2, 0.56, 0.66), el(0, 1.1, 1, 0.85)), (x) => lim(0.55 + 0.5 * x, 0.3, 0.9)), t(el(0.02, -0.14, 0.33, 0.42), (x, y) => (y < -0.02 ? 0.98 : 0.5 + 0.4 * (0.42 + 0.62 * (x / 0.36))))]],
    ['drone', 'Drone', [t(par(cx(0.23, 0.2, 0.33, 0.68)), 0.8), t((x, y) => abs(y + 0.42) < 0.03 && abs(abs(x) - 0.8) < 0.2, 0.7), t((x, y) => abs(abs(x) - 0.8) < 0.05 && y < 0 && y > -0.42, 0.9), t((x, y) => abs(y + 0.1) < 0.045 && abs(x) < 0.98, 0.9),
      t(el(0, 0, 0.56, 0.36), (x, y) => 0.35 + 0.4 * (y + 0.36) + (abs(y - 0.12) < 0.03 ? 0.5 : 0)), t(el(0, -0.02, 0.2, 0.2), 1), t((x, y) => (x / 0.2) ** 2 + ((y + 0.02) / 0.2) ** 2 < 0.3, 0)]],

    ['blackpower', 'Black power', [t(el(0, -0.34, 0.63, 0.56), 0.93), ...cara, topo((x) => -0.4 + 0.5 * x * x, 0.02)]],
    ['coque', 'Coque', [t(el(0, -0.8, 0.17, 0.16), 0.95), ...cara, topo((x) => -0.4 + 0.9 * x * x, 0.02)]],
    ['chanel', 'Chanel', [roupa, pescoco, t(ou(el(0, -0.24, 0.52, 0.52), cx(-0.52, -0.24, 0.52, 0.14)), 0.95), rosto, boca, olhos, testa(() => -0.33), t(e(CABECA, (x) => abs(x) > 0.27), 0.95)]],
    ['franja', 'Franja no olho', [...cara, t(e(el(-0.02, -0.26, 0.44, 0.5), (x, y) => y < -0.36 + 0.95 * (x + 0.06) && y < 0.02), 0.95), t(pol(-0.46, -0.4, -0.3, -0.4, -0.3, -0.06), 0.95)]],
    ['rabodecavalo', 'Rabo de cavalo', [t(ou(risco(0.06, -0.72, 0.5, -0.72, 0.12), risco(0.52, -0.7, 0.66, 0.2, 0.15, 0.03)), 0.93), ...cara, topo((x) => -0.42 + 0.8 * x * x, 0.02)]],
    ['trancas', 'Duas tranças', [...cara, t(par((x, y) => y > -0.3 && y < 0.72 && abs(x - 0.42) < 0.085 + 0.03 * sin(y * 24)), 0.95), topo((x) => -0.36 - 0.1 * abs(x), 0.05), t((x, y) => abs(x) < 0.02 && y < -0.38 && y > -0.75, 0.2)]],
    ['dreads', 'Dreads', [t(par(ou(cx(0.3, -0.5, 0.4, 0.5), cx(0.47, -0.4, 0.57, 0.36))), 0.95), ...cara, topo(() => -0.4, 0.09), t(par(cx(0.3, -0.42, 0.4, 0.5)), 0.95), t(par(cx(0.47, -0.4, 0.57, 0.36)), 0.95)]],
    ['cachos', 'Cabelão cacheado', [roupa, t((x, y) => y < 0.4 && hypot(x / 0.66, (y + 0.2) / 0.66) < 0.92 + 0.08 * sin(atan2(y + 0.2, x) * 13), 0.92), pescoco, rosto, boca, olhos, testa((x) => -0.38 + 0.4 * x * x)]],
    ['espinhos', 'Cabelo espetado', [t((x, y) => y < 0 && hypot(x, y + 0.24) < 0.5 + 0.24 * abs(((atan2(y + 0.24, x) * 11) / Math.PI + 22.5) % 2 - 1), 0.95), ...cara, topo((x) => -0.42 + 0.3 * abs(x), 0.02)]],
    ['topete', 'Topete', [...cara, t(pol(-0.4, -0.46, -0.56, -0.72, -0.44, -0.92, -0.1, -0.98, 0.28, -0.88, 0.42, -0.62, 0.38, -0.3, 0.26, -0.44, -0.1, -0.52), 0.95)]],
    ['chapeu', 'Chapéu de aba', [...cara, t(e(CABECA, (x, y) => y < -0.12), 0.93), t(pol(-0.36, -0.4, -0.3, -0.86, 0.3, -0.86, 0.36, -0.4), (x, y) => (y > -0.54 ? 1 : lim(0.5 + 0.9 * x, 0.25, 0.9))), t(el(0, -0.38, 0.74, 0.09), 0.95)]],
    ['bone', 'Boné', [...cara, t(e(el(0, -0.38, 0.41, 0.38), (x, y) => y < -0.36), luz(0.3, 0.95)), t(ou(cx(-0.41, -0.42, 0.41, -0.33), pol(-0.38, -0.42, -0.38, -0.31, -0.76, -0.27, -0.74, -0.36)), 1)]],
    ['boina', 'Boina', [...cara, t(pol(-0.4, -0.42, -0.42, -0.62, -0.1, -0.8, 0.4, -0.76, 0.64, -0.56, 0.6, -0.38, 0.38, -0.42), luz(0.45, 1, 0.5)), t(cx(-0.38, -0.46, 0.38, -0.38), 1)]],
    ['fone', 'Fones de ouvido', [t(sem(el(0, -0.24, 0.54, 0.62), el(0, -0.24, 0.45, 0.53)), (x, y) => (y < -0.2 ? 0.95 : FUNDO)), ...cara, topo((x) => -0.44 + 0.06 * sin(x * 16), 0.02), t(par(el(0.45, -0.17, 0.13, 0.2)), 1)]],
    ['mascaragas', 'Máscara de gás', [roupa, pescoco, t(el(0, -0.2, 0.4, 0.5), luz(0.5, 1)), t(par(el(0.18, -0.24, 0.155, 0.155)), 1), t(par(el(0.18, -0.24, 0.09, 0.09)), 0.05), t(el(0, 0.14, 0.2, 0.2), 1), t(par(el(0.32, 0.2, 0.15, 0.14)), 1), t(cx(-0.09, 0.1, 0.09, 0.16), 0.1)]],
    ['respirador', 'Respirador', [...cara, topo((x) => -0.42 - 0.1 * x, 0.04), t(e(el(0, -0.18, 0.38, 0.49), (x, y) => y > -0.1), (x) => (abs(x) < 0.05 ? 0.35 : 0.95)), t(par(el(0.27, 0.12, 0.14, 0.14)), 1), t(par(el(0.27, 0.12, 0.05, 0.05)), 0.1)]],
    ['executivo', 'Terno e óculos', [t(OMBROS, luz(0.75, 1, 0.9)), t(pol(-0.2, 0.36, 0.2, 0.36, 0, 0.96), 0.05), t(pol(-0.05, 0.48, 0.05, 0.48, 0.07, 0.8, 0, 0.92, -0.07, 0.8), 1), pescoco, rosto, boca, topo((x) => -0.46 + 0.3 * x, 0.02), t(par(cx(0.03, -0.32, 0.3, -0.16)), 1), t(cx(-0.36, -0.32, 0.36, -0.27), 1)]],
    ['barbao', 'Barbão', [roupa, pescoco, rosto, olhos, topo((x) => -0.46 + 0.2 * x, 0.03), t(ou(e(CABECA, (x, y) => y > -0.04), pol(-0.35, -0.06, 0.35, -0.06, 0.3, 0.42, 0, 0.72, -0.3, 0.42)), 0.93), t(cx(-0.12, 0.05, 0.12, 0.09), 0.1)]],
    ['bandana', 'Bandana', [t(pol(0.3, -0.44, 0.7, -0.6, 0.62, -0.36, 0.72, -0.16, 0.3, -0.34), 0.95), ...cara, t(e(el(0, -0.24, 0.39, 0.48), (x, y) => y < -0.36), luz(0.55, 1)), t(e(el(0, -0.24, 0.39, 0.48), (x, y) => y < -0.36 && y > -0.44), 1), t(e(CABECA, (x, y) => y > 0.0), 0.5), boca]],
    ['oculossolda', 'Óculos de solda', [...cara, topo((x) => -0.5 + 0.05 * sin(x * 18), 0.05), t(cx(-0.4, -0.36, 0.4, -0.18), 1), t(par(el(0.18, -0.26, 0.18, 0.17)), 1), t(par(el(0.18, -0.26, 0.09, 0.085)), (x) => (x > 0 ? 0.45 : 0.05))]],
    ['lenco', 'Lenço', [roupa, t(el(0, -0.2, 0.46, 0.58), luz(0.3, 0.95)), t(ou(el(0, 0.34, 0.54, 0.24), pol(-0.44, 0.2, -0.1, 0.4, -0.34, 0.92)), luz(0.45, 1, 0.5)), t(e(CABECA, cx(-0.33, -0.36, 0.33, -0.12)), 0.97), t(par(cx(0.09, -0.27, 0.22, -0.21)), 0.05)]],
    ['veu', 'Véu', [t(ou(el(0, -0.18, 0.54, 0.7), pol(-0.54, -0.18, 0.54, -0.18, 0.82, 1, -0.82, 1)), luz(0.55, 0.98, 0.6)), t(el(0, -0.16, 0.36, 0.48), 1), t(el(0, -0.14, 0.3, 0.41), (x) => lim(0.36 + 0.62 * (x / 0.36), 0.08, 0.8)), boca, olhos]],
    ['golaalta', 'Gola alta', [t(OMBROS, luz(0.7, 1, 0.9)), rosto, olhos, topo((x) => -0.44 + 0.25 * x, 0.03), t(pol(-0.46, 0.02, -0.2, 0.1, 0, 0.16, 0.2, 0.1, 0.46, 0.02, 0.5, 0.6, -0.5, 0.6), luz(0.6, 1)), t(cx(-0.03, 0.14, 0.03, 0.6), 0.1)]],
    ['escafandro', 'Capacete de bolha', [t(OMBROS, luz(0.3, 0.8, 0.9)), t(el(0, 0.38, 0.5, 0.14), 1), t(el(0, -0.24, 0.58, 0.62), luz(0.12, 0.75, 0.58)), t(el(0, -0.24, 0.44, 0.4), 1), t(risco(-0.27, -0.24, -0.1, -0.48, 0.045), 0)]],
    ['elmo', 'Elmo de crista', [...cara, t(pol(-0.7, -1, -0.5, -0.62, -0.2, -0.5, 0.2, -0.5, 0.5, -0.62, 0.7, -1, 0.34, -0.72, 0, -0.66, -0.34, -0.72), 0.95), t(e(el(0, -0.3, 0.44, 0.44), (x, y) => y < -0.36), luz(0.4, 1)), t(par(pol(0.34, -0.42, 0.62, 0.12, 0.36, 0.1, 0.3, -0.3)), 0.93), t(e(CABECA, (x, y) => y > -0.06), 0.95), t(cx(-0.12, 0.04, 0.12, 0.08), 0.1)]],
    ['meiamaquina', 'Meio máquina', [...cara, t(e(CABECA, (x) => x > 0.02), 0.95), t(el(0.18, -0.24, 0.1, 0.1), 0), t(par(el(0.38, -0.18, 0.05, 0.1)), 0.95), topo((x) => (x < 0.02 ? -0.46 : -2), 0.03)]],
    ['telinha', 'Cabeça de tela', [roupa, t(cx(-0.12, 0.1, 0.12, 0.5), 0.9), t(risco(0.12, -0.66, 0.3, -0.96, 0.03), 0.95), t(cx(-0.56, -0.7, 0.56, 0.2), luz(0.3, 0.85, 0.56)), t(cx(-0.44, -0.58, 0.44, 0.08), 1), t(cx(-0.28, -0.3, 0.28, -0.22), 0)]],
    ['ciclope', 'Robô de um olho', [roupa, t(cx(-0.2, 0.1, 0.2, 0.5), 0.9), t(e(el(0, -0.14, 0.5, 0.62), (x, y) => y < 0.14), luz(0.2, 0.9, 0.5)), t(cx(-0.54, 0.08, 0.54, 0.2), 1), t(el(0, -0.26, 0.25, 0.25), 1), t(el(0, -0.26, 0.12, 0.12), 0)]],
    ['aranha', 'Robô aranha', [t(par(ou(risco(0.3, 0, 0.7, -0.46, 0.06, 0.05), risco(0.7, -0.46, 0.92, 0.5, 0.05, 0.02), risco(0.26, 0.1, 0.52, -0.04, 0.05), risco(0.52, -0.04, 0.56, 0.66, 0.05, 0.02))), 0.92), t(el(0, 0, 0.42, 0.34), luz(0.25, 0.9)), t(el(0, 0.02, 0.18, 0.18), 1), t(el(0, 0.02, 0.08, 0.08), 0)]],
  ];
  const MAQUINAS = new Set(['ciclope', 'aranha', 'drone', 'telinha']); // só vêm sorteados pra monstro
  const mapa = new Map(LISTA.map(([id, nome, camadas]) => [id, { id, nome, camadas }]));
  const ids = [...mapa.keys()], gente = ids.filter((id) => !MAQUINAS.has(id));

  // nome desconhecido (tirado da lista): sempre o mesmo no lugar dele
  const achar = (id) => { let n = 0; for (const c of String(id)) n = (n * 31 + c.codePointAt(0)) >>> 0; return mapa.get(id) || mapa.get(gente[n % gente.length]); };
  function pintar(b) {
    let d = '';
    for (let j = 0; j < LADO; j++) for (let i = 0; i < LADO; i++) {
      const x = ((i + 0.5) * 2) / LADO - 1, y = ((j + 0.5) * 2) / LADO - 1;
      let v = FUNDO;
      for (const f of b.camadas) { const n = f(x, y); if (n !== undefined) v = n; }
      const l = Math.round(Math.sqrt(lim(v)) * 20.4);
      if (l > 1) d += `M${i * 20 + 10 - l / 2} ${j * 20 + 10 - l / 2}h${l}v${l}h-${l}z`;
    }
    const n = LADO * 20;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${n}" height="${n}"><path fill="${PAPEL}" d="M0 0h${n}v${n}H0z"/><path fill="${TINTA}" d="${d}"/></svg>`;
  }
  const guardados = new Map();
  function url(id) {
    const b = achar(id);
    if (!guardados.has(b.id)) guardados.set(b.id, 'data:image/svg+xml,' + encodeURIComponent(pintar(b)));
    return guardados.get(b.id);
  }
  const um = (l) => l[Math.floor(Math.random() * l.length)];
  return {
    BONECOS: ids.map((id) => ({ id, nome: mapa.get(id).nome })),
    bonecoUrl: url,
    // um ao acaso (monstro: qualquer um; gente: sem as máquinas), diferente dos que já saíram, se der
    sortearBoneco: ({ monstro = false, menos = [] } = {}) => { const l = monstro ? ids : gente, livres = l.filter((x) => !menos.includes(x)); return um(livres.length ? livres : l); },
    // o seguinte da lista, dando a volta: tocando várias vezes a pessoa vê todos
    trocarBoneco: (id) => ids[(ids.indexOf(achar(id).id) + 1) % ids.length],
    // o que mostrar no lugar da foto de uma ficha: a foto da pessoa, senão o boneco, senão nada
    retratoDe: (dados) => (dados && (dados.__img || (typeof dados.__boneco === 'string' && dados.__boneco ? url(dados.__boneco) : ''))) || '',
  };
})();
