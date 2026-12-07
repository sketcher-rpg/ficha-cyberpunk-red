/* ================= menu ☰ que se monta em triângulos =================
   Abrindo: o vidro aparece triângulo por triângulo, de cima pra baixo, os cacos vindo da esquerda (na cor do
   site, com a borda acesa). Quando a montagem chega no canto quebrado (embaixo à direita), o caco daquele canto
   fica preto e cai, deixando o corte. Fechando: os triângulos se soltam de baixo pra cima e somem pra esquerda.
   O painel em si só é recortado (clip-path: path() com os triângulos que já estão no lugar), então dá pra clicar
   no que já montou; os cacos vão num <canvas> por cima. O estado (classe .open) muda na hora; o efeito é só
   visual. Pra quem pede menos movimento e no celular deitado (o menu ocupa a tela toda), abre e fecha como antes.
   O canto quebrado (CANTO) tem que bater com o clip-path de #menu#menu em estilos/nucleo/menu-scouter.css. */
let menuTriAnim = null;
function menuTriangulos(menu, abrindo) {
  const CANTO = (W, H) => [[W, H - 76], [W - 20, H - 48], [W - 27, H - 50], [W - 31, H - 40], [W - 54, H], [W, H]];
  if (menuTriAnim) menuTriAnim.fim();
  const land = document.body.classList.contains('land');
  if (land || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // segura o painel no lugar (sem o deslizar do CSS) enquanto o efeito roda
  menu.classList.add(abrindo ? 'mt-anim' : 'mt-segura');
  const r = menu.getBoundingClientRect();
  if (!r.width || !r.height) { menu.classList.remove('mt-anim', 'mt-segura'); return; }
  const W = r.width, H = r.height;

  // malha de triângulos: grade com os pontos de dentro um pouco tortos (cacos irregulares)
  const lado = Math.max(34, Math.min(56, Math.sqrt((W * H) / 150)));
  const linhas = Math.max(3, Math.round(H / lado)), cols = Math.max(2, Math.round(W / (H / linhas)));
  const tw = W / cols, th = H / linhas;
  const pt = [];
  for (let l = 0; l <= linhas; l++) {
    pt.push([]);
    for (let c = 0; c <= cols; c++) {
      const borda = l === 0 || c === 0 || l === linhas || c === cols;
      pt[l].push([c * tw + (borda ? 0 : (Math.random() - 0.5) * tw * 0.5), l * th + (borda ? 0 : (Math.random() - 0.5) * th * 0.5)]);
    }
  }
  const tris = [];
  for (let l = 0; l < linhas; l++) {
    for (let c = 0; c < cols; c++) {
      const A = pt[l][c], B = pt[l][c + 1], C = pt[l + 1][c + 1], D = pt[l + 1][c];
      const pares = (c + l) % 2 ? [[A, B, C], [A, C, D]] : [[A, B, D], [B, C, D]];
      for (const p of pares) {
        const cx = (p[0][0] + p[1][0] + p[2][0]) / 3, cy = (p[0][1] + p[1][1] + p[2][1]) / 3;
        let ordem = Math.min(1, Math.max(0, (cy / H) * 0.82 + (cx / W) * 0.06 + Math.random() * 0.12));
        if (!abrindo) ordem = 1 - ordem; // fechando: de baixo pra cima
        tris.push({ p: p.map(([x, y]) => [x - cx, y - cy]), abs: p, cx, cy, ordem, dentro: !abrindo,
          giro: (Math.random() * 2 - 1) * 1.4, dx: -(110 + Math.random() * 190), dy: (Math.random() * 2 - 1) * 60 });
      }
    }
  }
  const n2 = (v) => Math.round(v * 10) / 10;
  const recortar = () => {
    const d = tris.filter((t) => t.dentro).map((t) => `M${n2(t.abs[0][0])} ${n2(t.abs[0][1])}L${n2(t.abs[1][0])} ${n2(t.abs[1][1])}L${n2(t.abs[2][0])} ${n2(t.abs[2][1])}Z`).join('');
    menu.style.clipPath = `path('${d || 'M0 0Z'}')`;
  };

  // cores: a do site (vem da variável) pros cacos
  const sonda = document.createElement('i'); sonda.style.color = 'var(--red)'; sonda.style.display = 'none';
  menu.append(sonda); const cor = getComputedStyle(sonda).color; sonda.remove();
  const rgb = (cor.match(/\d+/g) || [207, 43, 33]).slice(0, 3).join(',');

  const tela = document.createElement('canvas');
  tela.className = 'mt-cacos'; tela.setAttribute('aria-hidden', 'true');
  tela.style.zIndex = String((parseInt(getComputedStyle(menu).zIndex, 10) || 100) + 1);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  tela.width = Math.round(innerWidth * dpr); tela.height = Math.round(innerHeight * dpr);
  document.body.append(tela);
  const ctx = tela.getContext('2d'); ctx.scale(dpr, dpr);
  const caco = (pts, x, y, giro, esc, alfa, preto) => {
    if (alfa <= 0.01) return;
    ctx.save(); ctx.globalAlpha = alfa; ctx.translate(x, y); ctx.rotate(giro); ctx.scale(esc, esc);
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath();
    ctx.fillStyle = preto ? `rgba(5,5,6,${preto})` : 'rgba(6,8,10,.5)'; ctx.fill();
    if (!preto || preto < 1) { ctx.fillStyle = `rgba(${rgb},${0.3 * (1 - (preto || 0))})`; ctx.fill(); }
    ctx.strokeStyle = `rgba(${rgb},.95)`; ctx.lineWidth = 1.2 / esc; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]);
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1 / esc; ctx.stroke();
    ctx.restore();
  };

  const spread = abrindo ? 420 : 200, voo = abrindo ? 300 : 240;
  const montagem = spread + voo;
  // o canto quebrado (só abrindo): fica preto e cai depois que a montagem chega nele
  const canto = abrindo ? CANTO(W, H) : null;
  const ccx = canto ? canto.reduce((a, p) => a + p[0], 0) / canto.length : 0, ccy = canto ? canto.reduce((a, p) => a + p[1], 0) / canto.length : 0;
  const cantoRel = canto ? canto.map(([x, y]) => [x - ccx, y - ccy]) : null;
  const ESCURECE = 220, CAI = 650;
  // lasquinhas pretas que soltam junto do caco
  const farelos = canto ? Array.from({ length: 5 }, () => {
    const s = 5 + Math.random() * 6;
    return { p: [[-s, -s * 0.6], [s, -s * 0.2], [-s * 0.2, s]], x: W - 10 - Math.random() * 40, y: H - Math.random() * 50,
      vx: 20 + Math.random() * 110, vy: -60 - Math.random() * 160, giro: (Math.random() * 2 - 1) * 9 };
  }) : [];
  const total = montagem + (abrindo ? ESCURECE + CAI : 0);
  recortar();
  const ini = performance.now();
  let cortou = false;
  const fim = () => {
    if (menuTriAnim !== a) return;
    menuTriAnim = null; cancelAnimationFrame(a.raf); clearTimeout(a.t);
    tela.remove();
    menu.style.transition = 'none';
    menu.classList.remove('mt-anim', 'mt-segura');
    menu.style.clipPath = '';
    void menu.offsetWidth; menu.style.transition = '';
  };
  const quadro = (agora) => {
    if (menuTriAnim !== a) return;
    const t = agora - ini;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    let mudou = false;
    for (const q of tris) {
      const k = (t - q.ordem * spread) / voo;
      const x = r.left + q.cx, y = r.top + q.cy;
      if (abrindo) {
        if (k >= 1) { if (!q.dentro) { q.dentro = true; mudou = true; } continue; }
        if (k < 0) continue;
        const e = 1 - Math.pow(1 - k, 3); // chega freando
        caco(q.p, x + q.dx * (1 - e), y + q.dy * (1 - e), q.giro * (1 - e), 0.35 + 0.65 * e, Math.min(1, k * 2.5));
      } else {
        if (k < 0) continue;
        if (q.dentro) { q.dentro = false; mudou = true; }
        if (k >= 1) continue;
        const e = k * k; // sai acelerando
        caco(q.p, x + q.dx * e, y + q.dy * e, q.giro * e, 1 - 0.5 * k, 1 - k);
      }
    }
    if (mudou && !cortou) recortar();
    if (abrindo && t >= montagem) {
      // montou: o painel já fica com o corte; o caco do canto, preto, cai
      if (!cortou) { cortou = true; menu.style.clipPath = ''; }
      const tq = t - montagem;
      // escurece piscando (vidro morrendo), depois solta: um pulinho, gira e cai pra fora da tela
      const pe = tq / ESCURECE;
      const preto = pe < 0.25 ? 0.05 + pe * 2.4 : pe < 0.4 ? 0.15 : pe < 0.6 ? 1 : pe < 0.72 ? 0.45 : 1;
      const tc = Math.max(0, tq - ESCURECE) / 1000; // segundos caindo
      const kc = Math.min(1, Math.max(0, (tq - ESCURECE) / CAI));
      const alfa = kc > 0.6 ? 1 - (kc - 0.6) / 0.4 : 1;
      caco(cantoRel, r.left + ccx + 70 * tc, r.top + ccy - 140 * tc + 0.5 * 1800 * tc * tc, 1.7 * tc, 1, alfa, preto);
      if (tc > 0) for (const f of farelos) caco(f.p, r.left + f.x + f.vx * tc, r.top + f.y + f.vy * tc + 0.5 * 1800 * tc * tc, f.giro * tc, 1, alfa, 1);
    }
    if (t < total) a.raf = requestAnimationFrame(quadro); else fim();
  };
  const a = { fim, raf: 0, t: 0 };
  menuTriAnim = a;
  a.raf = requestAnimationFrame(quadro);
  a.t = setTimeout(fim, total + 400); // se a aba ficar sem quadros (em segundo plano), termina mesmo assim
}
