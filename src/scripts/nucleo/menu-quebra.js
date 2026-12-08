/* ================= menu ☰: o caco do canto quebrado cai =================
   Abrindo, o menu desliza como sempre e chega inteiro: o caco do canto de baixo à direita vai junto, desenhado num
   <canvas> por cima do recorte. Quando o menu para, o caco fica preto piscando (vidro morrendo) e cai pra fora da
   tela com umas lasquinhas, deixando o corte do clip-path. Fechando, só desliza. O efeito é só visual: o estado
   (classe .open) e os cliques não esperam por ele. Pra quem pede menos movimento e no celular deitado (o menu
   ocupa a tela toda, sem o corte), não tem caco.
   O canto (CANTO) tem que bater com o clip-path de #menu#menu em estilos/nucleo/menu-scouter.css. */
let menuQuebraAnim = null;
function menuQuebra(menu, abrindo) {
  const CANTO = (W, H) => [[W, H - 76], [W - 20, H - 48], [W - 27, H - 50], [W - 31, H - 40], [W - 54, H], [W, H]];
  if (menuQuebraAnim) menuQuebraAnim.fim();
  if (!abrindo || document.body.classList.contains('land') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r0 = menu.getBoundingClientRect();
  if (!r0.width || !r0.height) return;
  const W = r0.width, H = r0.height;

  // a cor do site (vem da variável) pra borda e o tom do caco
  const sonda = document.createElement('i'); sonda.style.color = 'var(--red)'; sonda.style.display = 'none';
  menu.append(sonda); const cor = getComputedStyle(sonda).color; sonda.remove();
  const rgb = (cor.match(/\d+/g) || [207, 43, 33]).slice(0, 3).join(',');

  const tela = document.createElement('canvas');
  tela.className = 'mq-caco'; tela.setAttribute('aria-hidden', 'true');
  tela.style.zIndex = String((parseInt(getComputedStyle(menu).zIndex, 10) || 100) + 1);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  tela.width = Math.round(innerWidth * dpr); tela.height = Math.round(innerHeight * dpr);
  document.body.append(tela);
  const ctx = tela.getContext('2d'); ctx.scale(dpr, dpr);
  const caco = (pts, x, y, giro, alfa, preto) => {
    if (alfa <= 0.01) return;
    ctx.save(); ctx.globalAlpha = alfa; ctx.translate(x, y); ctx.rotate(giro);
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath();
    ctx.fillStyle = preto ? `rgba(5,5,6,${preto})` : 'rgba(6,8,10,.55)'; ctx.fill();
    if (!preto || preto < 1) { ctx.fillStyle = `rgba(${rgb},${0.3 * (1 - (preto || 0))})`; ctx.fill(); }
    ctx.strokeStyle = `rgba(${rgb},.95)`; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
  };

  const canto = CANTO(W, H);
  const ccx = canto.reduce((s, p) => s + p[0], 0) / canto.length, ccy = canto.reduce((s, p) => s + p[1], 0) / canto.length;
  const rel = canto.map(([x, y]) => [x - ccx, y - ccy]);
  // lasquinhas pretas que soltam junto do caco
  const farelos = Array.from({ length: 5 }, () => {
    const s = 5 + Math.random() * 6;
    return { p: [[-s, -s * 0.6], [s, -s * 0.2], [-s * 0.2, s]], x: W - 10 - Math.random() * 40, y: H - Math.random() * 50,
      vx: 20 + Math.random() * 110, vy: -60 - Math.random() * 160, giro: (Math.random() * 2 - 1) * 9 };
  });
  // DESLIZA cobre o deslizar do CSS (.22s em estilos/nucleo/menu.css)
  const DESLIZA = 260, ESCURECE = 220, CAI = 650, total = DESLIZA + ESCURECE + CAI;
  const ini = performance.now();
  const fim = () => {
    if (menuQuebraAnim !== a) return;
    menuQuebraAnim = null; cancelAnimationFrame(a.raf); clearTimeout(a.t);
    tela.remove();
  };
  const quadro = (agora) => {
    if (menuQuebraAnim !== a) return;
    const t = agora - ini, r = menu.getBoundingClientRect();
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (t < DESLIZA) caco(rel, r.left + ccx, r.top + ccy, 0, 1, 0); // inteiro, deslizando junto
    else {
      const tq = t - DESLIZA;
      const pe = tq / ESCURECE;
      const preto = pe < 0.25 ? 0.05 + pe * 2.4 : pe < 0.4 ? 0.15 : pe < 0.6 ? 1 : pe < 0.72 ? 0.45 : 1;
      const tc = Math.max(0, tq - ESCURECE) / 1000; // segundos caindo
      const kc = Math.min(1, Math.max(0, (tq - ESCURECE) / CAI));
      const alfa = kc > 0.6 ? 1 - (kc - 0.6) / 0.4 : 1;
      caco(rel, r.left + ccx + 70 * tc, r.top + ccy - 140 * tc + 0.5 * 1800 * tc * tc, 1.7 * tc, alfa, preto);
      if (tc > 0) for (const f of farelos) caco(f.p, r.left + f.x + f.vx * tc, r.top + f.y + f.vy * tc + 0.5 * 1800 * tc * tc, f.giro * tc, alfa, 1);
    }
    if (t < total) a.raf = requestAnimationFrame(quadro); else fim();
  };
  const a = { fim, raf: 0, t: 0 };
  menuQuebraAnim = a;
  a.raf = requestAnimationFrame(quadro);
  a.t = setTimeout(fim, total + 400); // se a aba ficar sem quadros (em segundo plano), termina mesmo assim
}
