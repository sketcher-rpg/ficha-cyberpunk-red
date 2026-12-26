/* ================= leitor de livros: barra e painel que somem e se montam em cubos =================
   efeitoCubos(el, some, op): o elemento é dividido numa grade de quadradinhos (quase quadrados). Sumindo, numa
   varredura (com um pouco de sorte) cada quadradinho sai do elemento e vira um cubo que voa e some; montando,
   os cubos chegam espalhados e cada um que encaixa devolve aquele pedaço. O elemento só é recortado
   (clip-path: path() com um retângulo por quadradinho no lugar); os cubos vão num <canvas> por cima, leve
   mesmo com centenas. Quem chama já mudou o estado (classes, cliques); o efeito é só visual e, durante ele,
   op.classe mantém o elemento visível. Pra quem pede menos movimento, nada de cubos.
   Usos: as barras de cima e de baixo (tocar na página esconde/mostra) e o painel de livros/páginas salvas/busca. */
(() => {
  const ativos = new Map(); // elemento → { raf, fim() }

  const corDe = (expr, ref) => {
    const s = document.createElement('i'); s.style.color = expr; s.style.display = 'none';
    ref.append(s); const c = getComputedStyle(s).color; s.remove(); return c;
  };

  // grade: quadradinhos de ~16–34px (maiores em elemento grande, pra não passar de umas 350 peças)
  function grade(r, op) {
    const lado = Math.max(16, Math.min(34, Math.sqrt((r.width * r.height) / 340)));
    const linhas = Math.max(2, Math.round(r.height / lado)), th = r.height / linhas;
    const cols = Math.max(2, Math.round(r.width / th)), tw = r.width / cols;
    const ts = [];
    for (let l = 0; l < linhas; l++) {
      for (let c = 0; c < cols; c++) {
        const [a, b] = op.eixo === 'y' ? [l / linhas, c / cols] : [c / cols, l / linhas];
        const ordem = Math.min(1, Math.max(0, a * 0.78 + b * 0.06 + Math.random() * 0.16));
        ts.push({ x: c * tw, y: l * th, w: tw, h: th, ordem, dentro: true, giro: (Math.random() * 2 - 1) * 5, cor2: Math.random() < 0.12,
          sai: op.sai(), vem: op.vem() });
      }
    }
    return ts;
  }
  const n2 = (v) => Math.round(v * 100) / 100;
  function recortar(el, ts) {
    const d = ts.filter((t) => t.dentro).map((t) => `M${n2(t.x)} ${n2(t.y)}h${n2(t.w)}v${n2(t.h)}h${n2(-t.w)}Z`).join('');
    el.style.clipPath = `path('${d || 'M0 0Z'}')`;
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
  // um cubo em perspectiva simples: frente preta com borda na cor do site, topo na cor (às vezes na de
  // destaque) e lado na cor escurecida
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

  function pararCubos(el) {
    const a = ativos.get(el); if (!a) return;
    ativos.delete(el); cancelAnimationFrame(a.raf); a.fim();
  }
  function efeitoCubos(el, some, op) {
    pararCubos(el);
    if (!document.body.classList.contains('reading') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.classList.add(op.classe); // visível durante o efeito (mesmo já "fechado")
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) { el.classList.remove(op.classe); return; }
    const ts = grade(r, op);
    const cores = { red: corDe('var(--red)', el), acc2: corDe('var(--acc2, #fcee0a)', el) };
    const { c, ctx } = tela();
    if (!some) ts.forEach((t) => { t.dentro = false; });
    recortar(el, ts);
    const spread = op.spread || 260, voo = some ? 420 : 340, ini = performance.now();
    // no fim volta tudo sem transição (senão o elemento inteiro piscaria sumindo de novo)
    const fim = () => { c.remove(); el.style.transition = 'none'; el.classList.remove(op.classe); el.style.clipPath = ''; void el.offsetWidth; el.style.transition = ''; };
    const quadro = (agora) => {
      const t = agora - ini;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      let mudou = false;
      for (const q of ts) {
        const k = (t - q.ordem * spread) / voo;
        const cx = r.left + q.x + q.w / 2, cy = r.top + q.y + q.h / 2, s = Math.min(q.w, q.h) * 0.92;
        if (some) {
          if (k < 0) continue;
          if (q.dentro) { q.dentro = false; mudou = true; }
          if (k >= 1) continue;
          const tt = k * voo / 1000; // segundos de voo: impulso, gravidade e encolhendo
          cubo(ctx, cx + q.sai[0] * tt, cy + q.sai[1] * tt + 750 * tt * tt, s * (1 - 0.55 * k), q.giro * tt, 1 - k * k, cores, q.cor2);
        } else {
          if (k >= 1) { if (!q.dentro) { q.dentro = true; mudou = true; } continue; }
          if (k < 0) continue;
          const e = 1 - Math.pow(1 - k, 3); // chega freando
          cubo(ctx, cx + q.vem[0] * (1 - e), cy + q.vem[1] * (1 - e), s * (0.35 + 0.65 * e), q.giro * 0.25 * (1 - e), Math.min(1, k * 2.2), cores, q.cor2);
        }
      }
      if (mudou) recortar(el, ts);
      const a = ativos.get(el);
      if (!a) return;
      if (t < spread + voo + 20) a.raf = requestAnimationFrame(quadro);
      else pararCubos(el);
    };
    ativos.set(el, { fim, raf: requestAnimationFrame(quadro) });
  }
  const sorte = (a, b) => a + Math.random() * (b - a);

  // barras de cima e de baixo: somem da esquerda pra direita (cada pedaço pula e cai); volta subindo de baixo, espalhada
  function alternarBarraLeitura(mostrar) {
    const bars = [...document.querySelectorAll('.lvbar')]; if (!bars.length) return;
    bars.forEach(pararCubos);
    const some = mostrar === undefined ? !bars[0].classList.contains('oculta') : !mostrar;
    if (some === bars[0].classList.contains('oculta')) return;
    document.body.classList.toggle('lv-limpa', some); // sem as barras, a página usa a tela toda
    for (const bar of bars) {
      bar.classList.toggle('oculta', some); // o estado (e os cliques) mudam na hora
      efeitoCubos(bar, some, { classe: 'lvb-cubos', eixo: 'x', sai: () => [sorte(-90, 90), sorte(-200, -60)], vem: () => [sorte(-110, 110), sorte(50, 200)] });
    }
  }
  // painel (livros, páginas salvas, busca): monta de cima pra baixo (saindo do botão), os cubos vindo da
  // direita; desmonta na mesma ordem, os cubos voando pra direita e caindo
  function cubosGaveta(gaveta, some) {
    efeitoCubos(gaveta, some, { classe: 'lvd-cubos', eixo: 'y', spread: 320, sai: () => [sorte(60, 280), sorte(-180, 20)], vem: () => [sorte(80, 260), sorte(-50, 50)] });
  }
  window.alternarBarraLeitura = alternarBarraLeitura;
  window.cubosGaveta = cubosGaveta;
  window.pararCubos = pararCubos;
  // saiu da leitura no meio do efeito: limpa tudo
  addEventListener('sk:trocando-pagina', () => [...ativos.keys()].forEach(pararCubos));
})();
