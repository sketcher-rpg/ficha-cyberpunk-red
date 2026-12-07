/* ================= barra do leitor: some em cubos e se remonta em cubos =================
   Tocar na página esconde/mostra a barra de cima (#lvbar). alternarBarraLeitura(mostrar?) faz isso com o efeito:
   a barra é dividida numa grade de quadradinhos (quase quadrados, 2–4 linhas). Some: numa varredura da
   esquerda pra direita (com um pouco de sorte), cada quadradinho sai da barra (clip-path) e vira um cubo que
   desaba e some. Volta: os cubos vêm de baixo, espalhados, e cada um que chega no lugar devolve aquele pedaço
   da barra. Os cubos são desenhados num <canvas> por cima (leve mesmo com centenas); a barra em si só
   recorta (clip-path: path() com um retângulo por quadradinho que está no lugar).
   Pra quem pede menos movimento, a barra só aparece/some como antes (opacidade). */
(() => {
  const SPREAD = 260; // ms entre o primeiro e o último quadradinho começarem
  const VOO_SAI = 420, VOO_VEM = 340;
  let anim = null; // { fim(), raf }

  const corDe = (expr, ref) => {
    const s = document.createElement('i'); s.style.color = expr; s.style.display = 'none';
    (ref || document.body).append(s); const c = getComputedStyle(s).color; s.remove(); return c;
  };

  function grade(bar) {
    const r = bar.getBoundingClientRect();
    const linhas = Math.max(2, Math.min(4, Math.round(r.height / 18)));
    const th = r.height / linhas, cols = Math.max(4, Math.round(r.width / th)), tw = r.width / cols;
    const ts = [];
    for (let l = 0; l < linhas; l++) {
      for (let c = 0; c < cols; c++) {
        // ordem: varredura da esquerda pra direita, com sorte (e um tiquinho de diagonal)
        const ordem = Math.min(1, Math.max(0, (c / cols) * 0.78 + (l / linhas) * 0.06 + Math.random() * 0.16));
        ts.push({ x: c * tw, y: l * th, w: tw, h: th, ordem, dentro: true, giro: (Math.random() * 2 - 1) * 5, cor2: Math.random() < 0.12,
          vx: (Math.random() * 2 - 1) * 90, vy: -60 - Math.random() * 140, // saindo: um pulinho e cai
          ox: (Math.random() * 2 - 1) * 110, oy: 50 + Math.random() * 150 }); // voltando: vem de baixo, espalhado
      }
    }
    return { r, ts };
  }
  const n2 = (v) => Math.round(v * 100) / 100;
  function recortar(bar, ts) {
    const d = ts.filter((t) => t.dentro).map((t) => `M${n2(t.x)} ${n2(t.y)}h${n2(t.w)}v${n2(t.h)}h${n2(-t.w)}Z`).join('');
    bar.style.clipPath = `path('${d || 'M0 0Z'}')`;
  }

  function tela() {
    const c = document.createElement('canvas');
    c.className = 'lv-cubos'; c.setAttribute('aria-hidden', 'true');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(innerWidth * dpr); c.height = Math.round(innerHeight * dpr);
    document.body.append(c);
    const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    return { c, ctx };
  }
  // um cubo em perspectiva simples: frente preta com borda na cor do site, topo na cor (ou na de destaque) e
  // lado na cor escurecida
  function cubo(ctx, cx, cy, s, giro, alfa, cores, cor2) {
    if (alfa <= 0.01 || s < 0.5) return;
    const m = s / 2, d = s * 0.28;
    ctx.save(); ctx.globalAlpha = alfa; ctx.translate(cx, cy); ctx.rotate(giro);
    ctx.fillStyle = cor2 ? cores.acc2 : cores.red;
    ctx.beginPath(); ctx.moveTo(-m, -m); ctx.lineTo(-m + d, -m - d); ctx.lineTo(m + d, -m - d); ctx.lineTo(m, -m); ctx.closePath(); ctx.fill();
    ctx.fillStyle = cores.red;
    ctx.beginPath(); ctx.moveTo(m, -m); ctx.lineTo(m + d, -m - d); ctx.lineTo(m + d, m - d); ctx.lineTo(m, m); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fill();
    ctx.fillStyle = '#0d0d0d'; ctx.fillRect(-m, -m, s, s);
    ctx.strokeStyle = cores.red; ctx.lineWidth = Math.max(1, s / 12); ctx.strokeRect(-m, -m, s, s);
    ctx.restore();
  }

  function terminar() { if (anim) { const a = anim; anim = null; cancelAnimationFrame(a.raf); a.fim(); } }

  function alternarBarraLeitura(mostrar) {
    const bar = document.getElementById('lvbar'); if (!bar) return;
    terminar();
    const some = mostrar === undefined ? !bar.classList.contains('oculta') : !mostrar;
    if (some === bar.classList.contains('oculta')) return;
    const mexer = document.body.classList.contains('reading') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    bar.classList.toggle('oculta', some); // o estado (e os cliques) mudam na hora; o efeito é só visual
    if (!mexer) return;
    const { r, ts } = grade(bar);
    if (!r.width || !r.height) return;
    const cores = { red: corDe('var(--red)', bar), acc2: corDe('var(--acc2, #fcee0a)', bar) };
    const { c, ctx } = tela();
    bar.classList.add('lvb-cubos');
    if (!some) ts.forEach((t) => { t.dentro = false; });
    recortar(bar, ts);
    const ini = performance.now(), voo = some ? VOO_SAI : VOO_VEM, total = SPREAD + voo;
    // no fim volta tudo sem a transição de opacidade (senão a barra inteira piscaria sumindo de novo)
    const fim = () => { c.remove(); bar.style.transition = 'none'; bar.classList.remove('lvb-cubos'); bar.style.clipPath = ''; void bar.offsetWidth; bar.style.transition = ''; };
    const quadro = (agora) => {
      const t = agora - ini;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      let mudou = false;
      for (const q of ts) {
        const t0 = q.ordem * SPREAD, k = (t - t0) / voo;
        const cx = r.left + q.x + q.w / 2, cy = r.top + q.y + q.h / 2, s = Math.min(q.w, q.h) * 0.92;
        if (some) {
          if (k < 0) continue;
          if (q.dentro) { q.dentro = false; mudou = true; }
          if (k >= 1) continue;
          const tt = k * voo / 1000; // segundos de voo: pulinho, gravidade e encolhendo
          cubo(ctx, cx + q.vx * tt, cy + q.vy * tt + 0.5 * 1500 * tt * tt, s * (1 - 0.55 * k), q.giro * tt, 1 - k * k, cores, q.cor2);
        } else {
          if (k >= 1) { if (!q.dentro) { q.dentro = true; mudou = true; } continue; }
          if (k < 0) continue;
          const e = 1 - Math.pow(1 - k, 3); // chega freando
          cubo(ctx, cx + q.ox * (1 - e), cy + q.oy * (1 - e), s * (0.35 + 0.65 * e), q.giro * 0.25 * (1 - e), Math.min(1, k * 2.2), cores, q.cor2);
        }
      }
      if (mudou) recortar(bar, ts);
      if (t < total + 20) anim.raf = requestAnimationFrame(quadro);
      else terminar();
    };
    anim = { fim, raf: requestAnimationFrame(quadro) };
  }
  window.alternarBarraLeitura = alternarBarraLeitura;
  // saiu da leitura no meio do efeito: limpa
  addEventListener('sk:trocando-pagina', () => terminar());
})();
