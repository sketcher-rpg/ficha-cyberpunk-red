/* ================= bonecos: retratos desenhados por conta =================
   Cada boneco é um busto que vira uma malha de quadradinhos de tamanhos diferentes (meio-tom): quanto mais escuro o
   ponto, maior o quadrado. Nada de imagem pronta: o desenho sai das contas daqui, na hora.
   A ficha guarda só o nome do boneco (`__boneco: 'moicano'`), nunca a imagem. A foto da pessoa (`__img`) sempre ganha:
   quem mostra o retrato pede `retratoDe(dados)`. Nome que não existe mais (boneco tirado daqui) cai em outro, sempre o mesmo.
   Boneco novo: uma linha em BONECOS com as camadas, de trás pra frente. Camada é (x, y) => tom (0 papel, 1 tinta cheia,
   2 a 3 = na cor de destaque) ou nada, se o ponto está fora dela. O rosto fica em volta de (0, -0,2); a caixa vai de -1 a 1. */
const { BONECOS, bonecoUrl, sortearBoneco, trocarBoneco, retratoDe } = (() => {
  const PAPEL = '#ece8e1', TINTA = '#14110f', DESTAQUE = '#d4152f', LADO = 48, PERTO = 0.87; // PERTO: quanto da caixa aparece (menor = rosto maior)
  const { abs, min, max, sin, cos, hypot, atan2, PI } = Math;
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
  const anel = (a, b, rx, ry, g) => (x, y) => el(a, b, rx, ry)(x, y) && !el(a, b, rx - g, ry - g)(x, y);
  const par = (f) => (x, y) => f(abs(x), y); // dos dois lados
  const sem = (f, ...g) => (x, y) => f(x, y) && !g.some((k) => k(x, y));
  const com = (...f) => (x, y) => f.some((k) => k(x, y));
  const e = (f, g) => (x, y) => f(x, y) && g(x, y);
  // ---------- tinta ----------
  const t = (forma, tom) => (x, y) => (forma(x, y) ? (typeof tom === 'function' ? tom(x, y) : tom) : undefined);
  const cor = (forma, tom = 1) => t(forma, 2 + tom);
  const luz = (a, b, larg = 0.4) => (x) => lim(a + (b - a) * (0.5 + x / (2 * larg))); // claro à esquerda, escuro à direita
  const fios = (a, b, f, ang = 0) => (x, y) => (sin((x * cos(ang) + y * sin(ang)) * f) > 0 ? a : b);

  // ---------- peças ----------
  const cabeca = (x, y) => { const k = y > -0.08 ? 1 - 0.3 * ((y + 0.08) / 0.36) ** 2 : 1; return (x / (0.35 * k)) ** 2 + ((y + 0.2) / 0.47) ** 2 < 1; };
  const cranio = (g = 0.03) => el(0, -0.24, 0.35 + g, 0.43 + g); // onde o cabelo encosta
  const OMBROS = el(0, 1.12, 0.92, 0.74), PESCOCO = cx(-0.17, 0.05, 0.17, 0.5);
  const corpo = (a = 0.5, b = 0.95) => t(OMBROS, luz(a, b, 0.9));
  const pele = (tom) => [t(PESCOCO, (x) => lim(0.5 + tom + x)), t(par(el(0.36, -0.18, 0.06, 0.1)), 0.35 + tom)];
  const rosto = (tom) => t(cabeca, (x, y) => lim(0.05 + tom + (x > 0.02 ? 0.24 : 0) + (x > 0.2 ? 0.3 : 0) + (y > 0.14 ? 0.12 : 0), 0.05, 0.8));
  const olhos = (o = {}) => {
    const { s = 0.03, bravo = 0, y: oy = -0.2 } = o;
    return [t((x, y) => { const a = abs(x); return a > 0.07 && a < 0.25 && abs(y - (oy - 0.1 - bravo * (a - 0.16))) < s; }, 0.95),
      t(par(el(0.155, oy, 0.075, 0.042)), 0), t(par(el(0.155, oy, 0.036, 0.046)), 1)];
  };
  const nariz = t(pol(0.0, -0.18, 0.065, 0.0, -0.03, 0.005), 0.72);
  const boca = (l = 0.1, cai = 0) => t((x, y) => abs(x) < l && abs(y - 0.105 - cai * abs(x)) < 0.02, 0.95);
  const labios = cor(el(0, 0.105, 0.09, 0.034));
  const cara = (tom, o) => [...pele(tom), rosto(tom), ...olhos(o), nariz, boca((o || {}).l, (o || {}).cai)];
  const ela = (tom, o) => [...pele(tom), rosto(tom), ...olhos({ s: 0.02, ...o }), t(par(risco(0.21, -0.22, 0.27, -0.26, 0.016)), 1), t(pol(0.0, -0.1, 0.05, 0.0, -0.02, 0.004), 0.6), labios];
  const topo = (linha, tom = 0.95, g = 0.03) => t(e(cranio(g), (x, y) => y < linha(x)), tom); // cabelo curto: a linha da testa
  const gola = (tom = 0.95) => t(par(pol(0.1, 0.5, 0.2, 0.22, 0.34, 0.36, 0.16, 0.74)), tom);
  const decote = (tom) => t(pol(-0.17, 0.4, 0.17, 0.4, 0, 0.72), tom);
  const brinco = cor(par(el(0.39, -0.02, 0.035, 0.05)));
  const lente = (a, b, r) => [t(el(a, b, r + 0.045, r + 0.045), 1), cor(el(a, b, r, r)), t(el(a - r * 0.3, b - r * 0.3, r * 0.35, r * 0.35), 0)];
  const barba = (tom = 0.92, y0 = 0.0, mais = 0) => t(com(sem(e(cabeca, (x, y) => y > y0 + 0.2 * (0.3 - abs(x)) - 0.02), el(0, 0.1, 0.1, 0.032)), sem(el(0, 0.22, 0.24, 0.12 + mais), (x, y) => y < 0.16)), tom);

  const menor = (k, sobe, camadas) => camadas.map((f) => (x, y) => f(x * k, (y + sobe) * k)); // o desenho inteiro encolhido

  // ---------- fundos ----------
  const FUNDO = {
    liso: () => 0.05,
    sol: (x, y) => (el(0, -0.22, 0.8, 0.8)(x, y) ? 0.26 : 0.03),
    linhas: (x, y) => (sin(y * 26) > 0.2 ? 0.2 : 0.02),
    raios: (x, y) => (sin(atan2(y + 0.2, x) * 12) > 0 ? 0.2 : 0.02),
    predios: (x, y) => { const c = Math.floor((x + 1) * 4.5), alto = [-0.35, 0.05, -0.6, -0.1, 0.2, 0.1, -0.45, -0.7, -0.2][c] || 0; return y > alto ? (sin(x * 55) > 0.5 && sin(y * 40) > 0.4 ? 0.02 : 0.32) : 0.03; },
    grade: (x, y) => (abs(((x + 1) * 5) % 1 - 0.5) > 0.42 || abs(((y + 1) * 5) % 1 - 0.5) > 0.42 ? 0.2 : 0.02),
    diagonal: (x, y) => (sin((x + y) * 16) > 0.3 ? 0.2 : 0.02),
    noite: (x, y) => lim(0.42 - 0.3 * (y + 1)),
  };

  // ---------- os bonecos: [nome, fundo, camadas] ----------
  const LISTA = [
    ['moicano', 'Moicano', 'raios', [corpo(), gola(), ...cara(0.05, { bravo: 0.4 }), topo((x) => -0.48 + 0.25 * abs(x), fios(0.35, 0.2, 90)),
      cor(sem((x, y) => abs(x) < 0.13 + 0.03 * sin(y * 40) && y > -0.98 && y < -0.42)), brinco]],
    ['visor', 'Visor', 'linhas', [corpo(), gola(), ...cara(0.05), t((x, y) => y < -0.3 && hypot(x / 0.42, (y + 0.28) / 0.46) < 1 + 0.07 * sin(x * 26), fios(1, 0.8, 60, 0.5)),
      t(cx(-0.42, -0.33, 0.42, -0.1), 1), cor(cx(-0.35, -0.27, 0.35, -0.16)), t(cx(-0.3, -0.25, -0.1, -0.21), 0)]],
    ['franja', 'Cabelão de franja', 'sol', [t(el(0, -0.12, 0.5, 0.66), fios(1, 0.82, 60)), t(cx(-0.5, -0.1, 0.5, 0.62), fios(1, 0.82, 60)), corpo(0.4), ...ela(0.02),
      topo(() => -0.33, fios(1, 0.85, 60), 0.06), t(par(pol(0.27, -0.4, 0.42, -0.4, 0.46, 0.55, 0.3, 0.55)), fios(1, 0.82, 60))]],
    ['ladocurto', 'Raspado de um lado', 'grade', [t(el(-0.14, -0.14, 0.4, 0.6), 0.95), corpo(), ...ela(0.05), topo((x) => -0.44 + 0.3 * x, 0.4), topo((x) => -0.34 - 0.75 * x, fios(1, 0.8, 50, 0.7), 0.07),
      t(pol(-0.42, -0.4, -0.2, -0.38, -0.26, 0.22, -0.48, 0.26), 0.95), brinco]],
    ['gorro', 'Gorro e barba', 'predios', [corpo(0.55), gola(0.8), ...cara(0.08), barba(), t(e(el(0, -0.4, 0.42, 0.38), (x, y) => y < -0.36), fios(0.75, 0.5, 70)), t(cx(-0.42, -0.45, 0.42, -0.33), 1)]],
    ['capacete', 'Capacete', 'diagonal', [corpo(0.6), t(PESCOCO, 0.9), t(el(0, -0.24, 0.47, 0.54), luz(0.2, 0.9, 0.5)), t(cx(-0.03, -0.8, 0.03, -0.42), 1), t(e(el(0, -0.2, 0.41, 0.3), (x, y) => y > -0.4 && y < -0.02), 1),
      cor(e(el(0, -0.2, 0.37, 0.24), (x, y) => y > -0.35 && y < -0.24)), t(par(cx(0.08, 0.1, 0.2, 0.14)), 1), t(par(cx(0.08, 0.18, 0.18, 0.22)), 1)]],
    ['cicatriz', 'Careca com cicatriz', 'liso', [corpo(), gola(), ...cara(0.1, { bravo: 0.5, cai: 0.25 }), t(risco(-0.24, -0.52, 0.02, -0.4, 0.02), 0.95), t(risco(-0.17, -0.44, -0.12, -0.55, 0.014), 0.95), t(risco(-0.07, -0.39, -0.03, -0.5, 0.014), 0.95), t(risco(-0.27, -0.1, -0.12, 0.1, 0.02), 0.95), t(par(el(0, 0.2, 0.34, 0.14)), (x, y) => (cabeca(x, y) && sin(x * 90) * sin(y * 90) > 0.2 ? 0.8 : undefined)), brinco]],
    ['capuz', 'Capuz', 'predios', [corpo(0.7, 1), t(el(0, -0.18, 0.55, 0.68), luz(0.5, 0.95, 0.5)), t(pol(-0.55, 0, 0.55, 0, 0.62, 0.7, -0.62, 0.7), luz(0.5, 0.95, 0.5)), t(el(0, -0.12, 0.35, 0.47), 1),
      t(e(el(0, 0.02, 0.24, 0.27), (x, y) => y > 0), (x) => (x < 0 ? 0.12 : 0.5)), t(cx(-0.09, 0.12, 0.09, 0.155), 1), cor(par(el(0.13, -0.18, 0.07, 0.028)))]],
    ['blackpower', 'Black power', 'sol', [t(el(0, -0.36, 0.62, 0.56), (x, y) => (sin(x * 47) * sin(y * 43) > 0.55 ? 0.55 : 1)), corpo(0.3, 0.8), decote(0.5), ...ela(0.32), topo((x) => -0.44 + 0.2 * x * x, 1), t(par(anel(0.17, -0.2, 0.14, 0.14, 0.035)), 1), t(cx(-0.05, -0.22, 0.05, -0.19), 1), brinco]],
    ['dreads', 'Dreads', 'grade', [t(par(pol(0.16, -0.6, 0.5, -0.5, 0.58, 0.6, 0.26, 0.6)), (x, y) => (sin(x * 44) > -0.35 ? (sin(y * 34) > 0.8 ? 0.6 : 1) : 0.1)), corpo(0.35, 0.85), ...cara(0.3, { cai: -0.2 }), barba(0.9, 0.12), topo((x) => -0.4 + 0.2 * abs(x), fios(1, 0.65, 44), 0.09), cor(e(cranio(0.06), (x, y) => abs(y + 0.45) < 0.045))]],
    ['coque', 'Coque', 'sol', [t(el(0, -0.78, 0.17, 0.16), 1), corpo(0.2, 0.75), t(pol(-0.34, 0.4, -0.12, 0.38, 0.16, 0.9, 0.02, 1.0), 1), t(pol(0.34, 0.4, 0.12, 0.38, -0.12, 1, 0.1, 1), 0.85), ...cara(0.04, { bravo: 0.3 }), t(com(cx(-0.09, 0.05, 0.09, 0.08), el(0, 0.2, 0.05, 0.07)), 0.95), topo((x) => -0.42 + 0.9 * x * x, fios(1, 0.75, 60)), cor(cx(-0.1, -0.69, 0.1, -0.63))]],
    ['chanel', 'Chanel com lente', 'linhas', [t(el(0, -0.22, 0.52, 0.54), 1), t(cx(-0.52, -0.2, 0.52, 0.16), 1), corpo(), ...ela(0.02), topo(() => -0.38, 1, 0.06), t(par(pol(0.24, -0.45, 0.52, -0.4, 0.52, 0.16, 0.3, 0.16)), 1), ...lente(0.155, -0.2, 0.085)]],
    ['franjao', 'Franja no olho', 'diagonal', [corpo(0.7, 1), t(pol(-0.2, 0.4, 0.2, 0.4, 0.3, 0.55, -0.3, 0.55), 0.3), ...cara(0.02, { l: 0.07 }), t(e(cranio(0.09), (x, y) => y < -0.34 + 0.95 * (x + 0.08) || (x > 0.02 && y < -0.06 + 0.5 * x)), fios(1, 0.8, 55, 2.4)), t(pol(-0.45, -0.35, -0.3, -0.5, -0.27, -0.05), 1), t(e(cx(0.05, -0.5, 0.18, 0.02), risco(0.05, -0.6, 0.16, 0.0, 0.04)), 3)]],
    ['rabodecavalo', 'Rabo de cavalo', 'raios', [t(com(risco(0.12, -0.72, 0.56, -0.62, 0.1), risco(0.56, -0.62, 0.68, 0.35, 0.13, 0.04)), fios(1, 0.75, 60, 0.4)), corpo(0.3, 0.8), decote(0.4), ...ela(0.12), topo((x) => -0.44 + 0.9 * x * x, fios(1, 0.75, 60, 0.5)), cor(el(0.13, -0.68, 0.06, 0.08)), t(par(risco(0.18, -0.08, 0.29, -0.05, 0.018)), 3), t(par(risco(0.17, -0.02, 0.27, 0.03, 0.018)), 3)]],
    ['coques', 'Dois coques', 'grade', [t(par(com(el(0.22, -0.74, 0.14, 0.15), risco(0.26, -0.84, 0.34, -0.92, 0.03, 0.006), risco(0.3, -0.78, 0.42, -0.8, 0.03, 0.006))), fios(1, 0.7, 50, 1)), corpo(0.25, 0.7), t(cx(-0.2, 0.3, 0.2, 0.46), 0.9), ...ela(0.02), topo((x) => -0.33 - 0.1 * abs(sin(x * 9)), 1), t(par(pol(0.28, -0.4, 0.38, -0.4, 0.38, 0.1, 0.33, 0.12)), 1), cor(par(cx(0.13, -0.63, 0.29, -0.58)))]],
    ['chapeu', 'Chapéu de aba', 'noite', [corpo(0.7, 1), ...cara(0.1), t(e(cabeca, (x, y) => y < -0.14), 0.88), cor(el(-0.155, -0.19, 0.05, 0.028)), t(par(pol(0.06, 0.62, 0.2, 0.1, 0.46, 0.2, 0.44, 0.7)), luz(0.6, 1)), t(pol(-0.34, -0.42, -0.28, -0.84, -0.06, -0.78, 0.08, -0.86, 0.3, -0.8, 0.34, -0.42), luz(0.55, 0.95)), cor(cx(-0.35, -0.53, 0.35, -0.44)), t(el(0, -0.4, 0.66, 0.085), 1)]],
    ['bone', 'Boné e fone', 'predios', [corpo(0.35, 0.85), gola(0.7), ...cara(0.2), t(e(el(0, -0.38, 0.39, 0.36), (x, y) => y < -0.36), luz(0.3, 0.8)), t(pol(-0.4, -0.4, 0.4, -0.4, 0.46, -0.31, -0.62, -0.3), 1), cor(cx(-0.12, -0.6, 0.06, -0.48)), t(e(anel(0, -0.28, 0.47, 0.54, 0.06), (x, y) => y < -0.2), 0.9), t(par(el(0.43, -0.15, 0.1, 0.16)), 1), cor(par(el(0.43, -0.15, 0.04, 0.07)))]],
    ['mascaragas', 'Máscara de gás', 'diagonal', [corpo(0.6), t(PESCOCO, 0.9), t(el(0, -0.2, 0.4, 0.5), luz(0.45, 0.95)), t(par(el(0.17, -0.25, 0.145, 0.145)), 1), t(par(el(0.17, -0.25, 0.1, 0.1)), 0.1), t(par(risco(0.13, -0.2, 0.2, -0.3, 0.02)), 0.6), t(el(0, 0.1, 0.17, 0.17), 1), t((x, y) => el(0, 0.1, 0.12, 0.12)(x, y) && sin(y * 80) > 0, 0.1), t(par(el(0.3, 0.16, 0.13, 0.12)), 0.95), cor(par(el(0.3, 0.16, 0.06, 0.055)))]],
    ['respirador', 'Respirador', 'raios', [corpo(), gola(), ...cara(0.05, { bravo: 0.3 }), topo((x) => -0.4 + 0.1 * abs(sin(x * 16))), t((x, y) => y < -0.4 && y > -0.62 - 0.28 * abs(sin(x * 11 + 0.8)) && abs(x) < 0.4 + 0.1 * (y + 0.4), 1), t(e(cabeca, (x, y) => y > -0.06), luz(0.65, 1)), t(par(el(0.2, 0.1, 0.11, 0.11)), 0.98), cor(par(el(0.2, 0.1, 0.055, 0.055))), t(e(cx(-0.07, 0.02, 0.07, 0.22), (x, y) => sin(y * 75) > 0), 0.1)]],
    ['meiometal', 'Metade metal', 'raios', [corpo(0.7, 1), gola(), ...cara(0.04), t(e(cabeca, (x) => x > 0.02), (x, y) => (abs(y + 0.36) < 0.02 || abs(y - 0.04) < 0.02 || abs(x - 0.27) < 0.016 ? 1 : 0.32)), topo((x) => -0.45 - 0.3 * x, fios(1, 0.75, 60, 0.5), 0.05),
      t(cx(0.0, -0.6, 0.04, 0.27), 1), ...lente(0.165, -0.18, 0.085), t(par(el(0.36, -0.18, 0.05, 0.09)), 0.9), t((x, y) => x > 0.05 && x < 0.22 && y > 0.08 && y < 0.17 && sin(x * 75) > -0.2, 1)]],
    ['caveira', 'Cara pintada', 'noite', [corpo(0.8, 1), ...pele(0.3), t(cabeca, (x) => (x > 0.22 ? 0.3 : 0)), t(par(el(0.155, -0.19, 0.115, 0.105)), 1), cor(par(el(0.155, -0.19, 0.035, 0.035))), t(par(pol(0.005, -0.06, 0.05, 0.02, 0.005, 0.01)), 1), t((x, y) => abs(x) < 0.21 && abs(y - 0.12) < 0.05 && (sin(x * 62) > 0.2 || abs(y - 0.12) < 0.014), 1), topo((x) => -0.5 + 0.35 * abs(x), 1), t(par(pol(0.32, -0.2, 0.24, 0.12, 0.34, 0.1)), 0.9)]],
    ['boina', 'Boina', 'linhas', [corpo(0.45), t(par(pol(0.16, 0.5, 0.34, 0.42, 0.6, 1, 0.3, 1)), 0.95), ...cara(0.1, { bravo: 0.3, cai: 0.2 }), t(par(cx(0.29, -0.42, 0.37, -0.2)), 0.6), t(pol(-0.38, -0.43, -0.36, -0.66, 0.05, -0.78, 0.5, -0.66, 0.6, -0.4, 0.42, -0.34, 0.34, -0.45), luz(0.7, 1)), t(cx(-0.38, -0.47, 0.38, -0.4), 1), cor(el(-0.2, -0.58, 0.07, 0.07)), t(risco(-0.24, -0.06, -0.14, 0.04, 0.018), 0.9)]],
    ['executivo', 'Terno e óculos', 'grade', [corpo(0.85, 1), t(pol(-0.2, 0.4, 0.2, 0.4, 0, 1), 0), cor(pol(-0.05, 0.46, 0.05, 0.46, 0.08, 0.9, 0, 1, -0.08, 0.9)), ...cara(0.03, { l: 0.09 }), topo((x) => -0.46 + 0.7 * x * x + 0.1 * x, fios(1, 0.8, 70, 0.35)), t(par(pol(0.035, -0.27, 0.29, -0.27, 0.26, -0.12, 0.08, -0.12)), 1), t(cx(-0.35, -0.27, 0.35, -0.235), 1), t(risco(-0.24, -0.15, -0.17, -0.23, 0.014), 0.1)]],
    ['medica', 'Touca e máscara', 'liso', [corpo(0.3, 0.7), t(pol(-0.2, 0.4, 0.2, 0.4, 0, 0.75), 0.95), ...ela(0.14), t(e(el(0, -0.4, 0.4, 0.36), (x, y) => y < -0.38 + 0.2 * x * x), luz(0.45, 0.9)), t(e(cx(-0.4, -0.43, 0.4, -0.38), cranio(0.05)), 1), t(e(cabeca, (x, y) => y > -0.06), (x, y) => (abs(y + 0.05) < 0.03 || sin(y * 60) > 0.75 ? 0.9 : 0.3 + 0.35 * (x > 0.1))), t(par(risco(0.3, -0.04, 0.37, -0.2, 0.014)), 0.9), t(el(0, -0.55, 0.13, 0.13), 1), cor(el(0, -0.55, 0.08, 0.08)), t(el(-0.02, -0.57, 0.03, 0.03), 0)]],
    ['bigode', 'Bigodão', 'raios', [corpo(0.75, 1), t(pol(-0.18, 0.38, 0.18, 0.38, 0, 0.8), 0.05), cor(par(pol(0, 0.5, 0.16, 0.42, 0.16, 0.6))), ...cara(0.08, { s: 0.045 }), topo((x) => -0.47 + 0.12 * abs(x), fios(0.9, 0.5, 60, 1.2), 0.04), t(par(cx(0.3, -0.45, 0.38, -0.06)), 0.8),
      t(cx(-0.12, 0.08, 0.12, 0.14), 0.3), t(par(com(risco(0.02, 0.05, 0.2, 0.09, 0.055, 0.045), risco(0.2, 0.09, 0.36, -0.01, 0.04, 0.01))), 1), t(cx(-0.05, 0.17, 0.05, 0.27), 0.9), t(anel(-0.155, -0.2, 0.11, 0.11, 0.03), 1), t(risco(-0.26, -0.18, -0.38, 0.4, 0.012), 0.95)]],
    ['lenco', 'Lenço e óculos de areia', 'sol', [corpo(0.3, 0.7), t(el(0, -0.24, 0.45, 0.52), fios(1, 0.6, 30, 0.9)), t(el(0, 0.32, 0.52, 0.28), fios(0.95, 0.5, 30, -0.7)), t(e(cabeca, cx(-0.4, -0.36, 0.4, -0.02)), 0.3), t(par(el(0.17, -0.2, 0.17, 0.13)), 1), cor(par(el(0.17, -0.2, 0.115, 0.08))), t(par(risco(0.1, -0.18, 0.16, -0.24, 0.016)), 0), t(cx(-0.46, -0.23, 0.46, -0.18), (x) => (abs(x) > 0.32 ? 1 : undefined)), t(risco(-0.42, -0.42, 0.42, -0.42, 0.03), 0.95)]],
    ['cabelao', 'Cabelão armado', 'raios', [t((x, y) => hypot(x / 0.72, (y + 0.24) / 0.68) < 0.84 + 0.16 * sin(atan2(y + 0.24, x) * 15), fios(1, 0.8, 40)), corpo(0.8, 1), decote(0.15), ...cara(0.04), topo((x) => -0.42 + 0.06 * sin(x * 30), 1), cor(e(cabeca, (x, y) => abs(y + 0.2) < 0.085)), ...olhos({ s: 0.022 }), t(par(el(0.39, 0.02, 0.03, 0.07)), 0)]],
    ['espinhos', 'Cabelo de espinhos', 'liso', [...[-1.15, -0.72, -0.32, 0.08, 0.48, 0.9, 1.3].map((a, i) => (i % 2 ? cor : t)(risco(sin(a) * 0.3, -0.3 - cos(a) * 0.3, sin(a) * 0.72, -0.28 - cos(a) * 0.7, 0.13, 0.008), 1)), corpo(0.75, 1), t(par((x, y) => abs(hypot(x - 0.5, y - 0.72)) < 0.045), 0), ...cara(0.05, { bravo: 0.5 }), topo((x) => -0.5 + 0.2 * abs(x), 1, 0.01), t(anel(0, 0.03, 0.045, 0.045, 0.022), 1), t(cx(-0.17, 0.33, 0.17, 0.42), (x) => (sin(x * 60) > 0 ? 1 : 0.2))]],
    ['androide', 'Androide', 'grade', [corpo(0.75, 1), cor(el(0, 0.68, 0.07, 0.07)), t(PESCOCO, (x, y) => (sin(y * 60) > 0 ? 1 : 0.3)), t(cabeca, (x) => (x > 0.04 ? 0.62 : 0.28)), t(e(cabeca, com(risco(0, -0.7, 0, -0.42, 0.02), risco(-0.35, -0.4, 0.35, -0.4, 0.02), par(risco(0.09, 0.27, 0.13, 0.05, 0.02)), par(risco(0.13, 0.05, 0.36, -0.06, 0.02)))), 1),
      t(par(el(0.155, -0.2, 0.12, 0.065)), 1), t(par(el(0.155, -0.2, 0.085, 0.038)), 0), cor(par(el(0.155, -0.2, 0.034, 0.04))), t(pol(0, -0.14, 0.045, 0, -0.02, 0.0), 0.95), t(cx(-0.08, 0.1, 0.08, 0.13), 1), t(par(el(0.36, -0.18, 0.07, 0.14)), 1), t(par(el(0.36, -0.18, 0.03, 0.06)), 0.1)]],
    ['telinha', 'Cabeça de tela', 'linhas', [corpo(0.6), t(cx(-0.1, 0.15, 0.1, 0.5), 0.9), t(risco(-0.1, -0.7, -0.3, -0.95, 0.018), 1), t(risco(0.1, -0.7, 0.26, -0.93, 0.018), 1), t(cx(-0.54, -0.7, 0.54, 0.22), luz(0.35, 0.8, 0.55)), t(cx(-0.44, -0.6, 0.44, 0.08), 1), cor(par(cx(0.13, -0.42, 0.23, -0.26))), cor((x, y) => abs(x) < 0.24 && abs(y + 0.02 + 1.6 * x * x) < 0.03), t(par(cx(0.4, 0.12, 0.47, 0.17)), 1)]],
    ['ciclope', 'Robô de um olho', 'diagonal', [corpo(0.55), t(PESCOCO, fios(0.95, 0.35, 60, PI / 2)), t(e(el(0, -0.16, 0.46, 0.56), (x, y) => y < 0.12), luz(0.2, 0.85, 0.45)), t(pol(-0.4, 0.1, 0.4, 0.1, 0.26, 0.3, -0.26, 0.3), luz(0.5, 0.95)), t(cx(-0.46, 0.08, 0.46, 0.12), 1), ...lente(0, -0.22, 0.17), t(par(el(0.46, -0.16, 0.07, 0.14)), 1), t(e((x, y) => sin(x * 50) > 0, cx(-0.18, 0.17, 0.18, 0.25)), 0)]],
    ['oni', 'Máscara de chifres', 'sol', [t(el(0, -0.16, 0.5, 0.64), 1), corpo(0.75, 1), t(par(com(risco(0.2, -0.55, 0.36, -0.75, 0.075, 0.05), risco(0.36, -0.75, 0.3, -0.98, 0.05, 0.008))), 0.05), cor(cabeca, 0.9), t(par(pol(0.04, -0.24, 0.28, -0.4, 0.3, -0.33, 0.07, -0.18)), 1), t(par(el(0.16, -0.18, 0.08, 0.045)), 0), t(par(el(0.15, -0.18, 0.03, 0.04)), 1), t(par(el(0.06, -0.02, 0.05, 0.035)), 1), t(el(0, 0.12, 0.2, 0.075), 1), t(par(pol(0.1, 0.17, 0.16, 0.17, 0.14, 0.03)), 0), t(e(cx(-0.08, 0.07, 0.08, 0.1), (x) => sin(x * 80) > -0.3), 0)]],
    ['netrunner', 'Cabos na cabeça', 'grade', [...[0.2, 0.34, 0.48].map((a, i) => t(par(com(risco(a * 0.6, -0.6 + a * 0.45, a + 0.16, -0.66 + i * 0.16, 0.026), risco(a + 0.16, -0.66 + i * 0.16, a + 0.34, 0.7, 0.026))), 0.95)), corpo(0.8, 1), t(pol(-0.05, 0.4, 0.05, 0.4, 0.03, 1, -0.03, 1), 3), ...cara(0.03, { l: 0.08 }), ...[0.15, 0.25].map((a, i) => t(par(el(a, -0.52 + i * 0.13, 0.035, 0.035)), 1)), t(el(0, -0.57, 0.035, 0.035), 1), t(par(el(0.155, -0.2, 0.09, 0.06)), 1), cor(par(el(0.155, -0.2, 0.05, 0.03)))]],
    ['bandana', 'Bandana e barbão', 'predios', [corpo(0.75, 1), t(par(pol(0.14, 0.5, 0.26, 0.4, 0.5, 1, 0.24, 1)), 0.35), ...cara(0.1), barba(0.9, -0.04, 0.24), t(com(e(cranio(0.04), (x, y) => y < -0.36 + 0.12 * x), pol(0.3, -0.42, 0.56, -0.5, 0.5, -0.3), pol(0.3, -0.42, 0.52, -0.24, 0.4, -0.16)), (x, y) => (sin(x * 34) * sin(y * 34) > 0.5 ? 0 : 3)), t(par(el(0.155, -0.2, 0.125, 0.08)), 1), t(cx(-0.35, -0.25, 0.35, -0.22), 1)]],
    ['tatuada', 'Tatuagem no rosto', 'diagonal', [corpo(0.85, 1), decote(0.2), ...ela(0.02), topo((x) => -0.47 + 0.3 * abs(x), fios(0.75, 0.5, 100)), t(e(cabeca, com(pol(-0.12, -0.08, -0.31, -0.13, -0.17, 0.2), risco(-0.2, -0.62, -0.17, -0.34, 0.03), risco(-0.1, -0.65, -0.09, -0.34, 0.03))), 1), t(el(-0.2, -0.03, 0.035, 0.035), 0), cor(pol(-0.02, -0.5, 0.05, -0.5, 0.015, -0.32)),
      t(com(risco(-0.1, 0.28, -0.1, 0.5, 0.018), risco(-0.03, 0.3, -0.03, 0.54, 0.018), risco(0.04, 0.3, 0.04, 0.54, 0.018)), 1), brinco]],
    ['cachos', 'Cachos e microfone', 'linhas', [...[[-0.36, -0.5], [-0.18, -0.68], [0.06, -0.72], [0.28, -0.6], [0.42, -0.4], [-0.46, -0.26], [0.48, -0.16], [-0.46, 0.0], [0.46, 0.1]].map(([a, b]) => t(el(a, b, 0.17, 0.17), (x, y) => (hypot(x - a, y - b) * 22 % 2 > 0.5 ? 1 : 0.5))), corpo(0.35, 0.8), decote(0.35), ...ela(0.2), topo((x) => -0.42 + 0.06 * sin(x * 24), 1, 0.05), t(par(el(0.4, -0.16, 0.08, 0.13)), 1), t(com(risco(-0.4, -0.06, -0.3, 0.12, 0.018), risco(-0.3, 0.12, -0.16, 0.13, 0.018)), 1), cor(el(-0.15, 0.13, 0.045, 0.035))]],
    ['lutador', 'Faixa na testa', 'raios', [t(com(risco(0.34, -0.42, 0.66, -0.34, 0.05, 0.03), risco(0.34, -0.42, 0.6, -0.16, 0.05, 0.03)), 0.95), t(el(0, 1.02, 0.96, 0.6), (x) => lim(0.3 + 0.4 * (x > 0.1))), t(par(cx(0.24, 0.42, 0.4, 1)), 0.95), t(e(OMBROS, (x, y) => y > 0.72), 0.95), ...cara(0.16, { bravo: 0.6, cai: 0.3 }), topo((x) => -0.48 + 0.1 * abs(sin(x * 14)), 1, 0.05), t(e(cranio(0.03), (x, y) => abs(y + 0.4) < 0.055), (x) => (sin(x * 40) > 0.8 ? 0.1 : 0.7)), cor(cx(-0.11, -0.13, 0.11, -0.05)), t(el(0.2, -0.06, 0.09, 0.05), 0.75)]],
    ['veu', 'Véu e joia', 'noite', [t(el(0, -0.12, 0.56, 0.76), luz(0.55, 0.95, 0.5)), t(pol(-0.55, 0, 0.55, 0, 0.72, 1, -0.72, 1), luz(0.55, 0.95, 0.6)), ...ela(0.08), t(sem(el(0, -0.2, 0.44, 0.58), el(0, -0.12, 0.33, 0.45)), 0.98), t(e(cabeca, (x, y) => y > -0.02), (x, y) => (sin(x * 75) * sin(y * 75) > 0 ? 0.8 : 0.25)), cor(pol(0, -0.56, 0.07, -0.46, 0, -0.36, -0.07, -0.46)), t(par(risco(0.07, -0.47, 0.3, -0.4, 0.014)), 1)]],
    ['cachorro', 'Cão mecânico', 'predios', [corpo(0.65), t(PESCOCO, 1), t(par(pol(0.14, -0.55, 0.42, -0.95, 0.44, -0.3)), luz(0.6, 1)), t(par(pol(0.22, -0.54, 0.37, -0.78, 0.38, -0.42)), 0.15), t(pol(-0.42, -0.42, -0.2, -0.6, 0.2, -0.6, 0.42, -0.42, 0.36, 0, 0.2, 0.32, -0.2, 0.32, -0.36, 0), luz(0.15, 0.75)), t(pol(-0.17, -0.12, 0.17, -0.12, 0.2, 0.3, -0.2, 0.3), luz(0.3, 0.8, 0.2)), t(pol(-0.1, -0.1, 0.1, -0.1, 0.05, 0.02, -0.05, 0.02), 1), t((x, y) => abs(x) < 0.17 && y > 0.12 && y < 0.24 && sin(x * 70) > -0.2, 1), t(par(pol(0.13, -0.24, 0.34, -0.36, 0.32, -0.2)), 1), cor(par(el(0.25, -0.265, 0.05, 0.035))), t(cx(-0.015, -0.6, 0.015, -0.12), 0.9)]],
    ['drone', 'Drone', 'linhas', menor(1.2, 0.1, [t(par(cx(0.76, -0.5, 0.84, -0.05)), 0.95), t(par(el(0.8, -0.52, 0.2, 0.035)), 0.75), t(cx(-0.84, -0.12, 0.84, -0.04), 0.95), t(par(risco(0.28, 0.2, 0.4, 0.62, 0.035)), 0.9), t(par(cx(0.28, 0.6, 0.54, 0.67)), 0.95), t(el(0, 0, 0.56, 0.38), luz(0.2, 0.85, 0.56)), t(cx(-0.55, 0.12, 0.55, 0.16), (x, y) => (el(0, 0, 0.56, 0.38)(x, y) ? 1 : undefined)), ...lente(0, -0.04, 0.17), t(risco(0.2, -0.3, 0.28, -0.62, 0.014), 1), cor(el(0.28, -0.64, 0.03, 0.03))])],
  ];
  const MAQUINAS = new Set(['ciclope', 'cachorro', 'drone', 'telinha']); // só vêm sorteados pra monstro
  const mapa = new Map(LISTA.map(([id, nome, fundo, camadas]) => [id, { id, nome, fundo: FUNDO[fundo], camadas }]));
  const ids = [...mapa.keys()], gente = ids.filter((id) => !MAQUINAS.has(id));

  // nome desconhecido (tirado da lista): sempre o mesmo no lugar dele
  const achar = (id) => { let n = 0; for (const c of String(id)) n = (n * 31 + c.codePointAt(0)) >>> 0; return mapa.get(id) || mapa.get(gente[n % gente.length]); };
  function pintar(b) {
    const d = ['', ''], passo = 2 / LADO, sub = [0.25, 0.75];
    for (let j = 0; j < LADO; j++) for (let i = 0; i < LADO; i++) {
      let soma = 0, verm = 0;
      for (const a of sub) for (const c of sub) {
        const x = ((i + a) * passo - 1) * PERTO, y = ((j + c) * passo - 1) * PERTO - 0.13;
        let v = b.fundo(x, y);
        for (const f of b.camadas) { const n = f(x, y); if (n !== undefined) v = n; }
        if (v >= 2) { verm++; v -= 2; }
        soma += lim(v);
      }
      const l = Math.round(Math.sqrt(soma / 4) * 10.2);
      if (l > 1) d[verm > 1 ? 1 : 0] += `M${(i * 10 + 5 - l / 2)} ${(j * 10 + 5 - l / 2)}h${l}v${l}h-${l}z`;
    }
    const n = LADO * 10;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${n}" height="${n}"><path fill="${PAPEL}" d="M0 0h${n}v${n}H0z"/><path fill="${TINTA}" d="${d[0]}"/><path fill="${DESTAQUE}" d="${d[1]}"/></svg>`;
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
