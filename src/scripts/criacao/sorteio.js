/* ================= Criação rápida: o sorteio animado =================
   O ícone de sorteio (Girar da roleta, Sortear da escolha e dos pontos, Sortear tudo da etapa) abre esta tela: uma
   grade de pontos acesos, vermelhos e rosa, com uma luz girando como roleta. Eles vão se apagando de fora pra dentro
   até sobrar só o do meio, que pulsa, cresce e mostra o resultado. Leva uns 10 segundos; segurar ESPAÇO (no celular,
   o dedo na tela) pula pro resultado. Quem chama já sorteou: aqui é só o show. Com "menos movimento" ligado no
   aparelho, vai direto pro resultado (sem glitch).
   Glitch: rajadas nos momentos fortes (acendem, começam a apagar, sobra um, o zoom, o resultado), umas pequenas ao
   acaso e mais forte enquanto segura ESPAÇO. Na rajada, faixas da tela escorregam pro lado, sai uma cópia em ciano
   deslocada, a linha do corte na cor do site com números piscando (como o glitch dos botões) e blocos de ruído; o
   texto treme separado em vermelho e ciano. O resultado chega "decodificando" de símbolos até o texto certo.
   Ícone: por enquanto o emoji 🎲 (iconeSorte). Quando o artista mandar o desenho: src/icones/sortear.svg, a linha em
   estilos/nucleo/icones.css e iconeSorte passa a devolver icone('sortear'). */
(function criacaoSorteio() {
  const D = window.__criacaoDados;
  if (!D) return;
  const h = D.h;
  // segundos: acendem · a luz gira · vão se apagando · só o do meio, pulsando · ele cresce · o resultado inteiro
  const T = { acende: 0.7, apaga: 1.8, sobra: 7.0, pulsa: 8.2, zoom: 9.4, fim: 10.0 };
  const SEGURAR = 0.5; // segundos segurando ESPAÇO pra pular
  const toque = () => matchMedia('(pointer: coarse)').matches;
  const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lim = (x) => Math.max(0, Math.min(1, x));
  const sai = (u) => 1 - Math.pow(1 - u, 3);
  const estoura = (u) => 1 + 2.25 * Math.pow(u - 1, 3) + 1.25 * Math.pow(u - 1, 2); // passa um pouco e volta
  const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const mistura = (a, b, u) => { const A = rgb(a), B = rgb(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * u)).join(',')})`; };

  const GLIFOS = '01#%&*+=<>/\\|ABCDEFXZ7';
  const sorteia = (l) => l[Math.floor(Math.random() * l.length)];
  const iconeSorte = () => h('span', { class: 'sk-sorte-ic', 'aria-hidden': 'true', text: '🎲' });

  // os pontos, nas cores da referência: miolo com anel claro em volta, alguns apagados, um ou outro amarelo
  const ESTILOS = [
    { miolo: '#e8174a', anel: '#ff9bb8', brilho: '#ff2a5a', p: 1, peso: 5 },
    { miolo: '#ff6f98', anel: '#ffe3ec', brilho: '#ff6f98', p: 0.92, peso: 3 },
    { miolo: '#8a0f2c', brilho: '#a0112f', p: 0.66, peso: 3 },
    { miolo: '#ffc23d', anel: '#e8174a', brilho: '#ff9a2a', p: 0.7, peso: 1, dentro: 0.42 },
    { miolo: '#3a0716', anel: '#ff86a8', brilho: '#ff4f7a', p: 0.86, peso: 2 },
    { miolo: '#ff3d6e', brilho: '#ff3d6e', p: 0.46, peso: 2 },
  ];
  const SORTE_ESTILO = ESTILOS.flatMap((e, i) => Array(e.peso).fill(i));
  // cada estilo é desenhado uma vez (com o brilho) e depois só copiado
  function sprite(e, r, dpr) {
    const g = Math.ceil(r * 2), c = document.createElement('canvas');
    c.width = c.height = Math.ceil(g * 2 * dpr);
    const x = c.getContext('2d');
    x.scale(dpr, dpr); x.translate(g, g);
    const R = r * e.p;
    x.shadowColor = e.brilho; x.shadowBlur = r * 0.9;
    if (e.anel) {
      x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.arc(0, 0, R * 0.78, 0, Math.PI * 2, true);
      x.fillStyle = e.anel; x.fill();
      x.shadowBlur = r * 0.4;
      x.beginPath(); x.arc(0, 0, R * (e.dentro || 0.56), 0, Math.PI * 2);
    } else { x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); }
    x.fillStyle = e.miolo; x.fill();
    return { c, g };
  }

  // o cartão do resultado (fica no meio do ponto que cresce)
  function cartao(res, ok) {
    const itens = (res.itens || []).filter(([, v]) => String(v == null ? '' : v).trim() !== '');
    const txt = String(res.texto || '');
    return h('div', { class: 'sk-sorte-res', 'aria-hidden': 'true' },
      h('p', { class: 'sk-sorte-rot', text: res.titulo ? `Resultado · ${res.titulo}` : 'Resultado' }),
      res.numero ? h('p', { class: 'sk-sorte-num' }, h('b', { text: res.numero }), res.dado ? h('small', { text: res.dado }) : null) : null,
      txt ? h('p', { class: 'sk-sorte-txt' + (txt.length > 90 ? ' longo' : ''), text: txt }) : null,
      itens.length ? h('dl', { class: 'sk-sorte-itens' + (res.linhas ? ' linhas' : '') }, itens.map(([a, v]) => h('div', null, h('dt', { text: a }), h('dd', { text: String(v) })))) : null,
      ok);
  }
  const falado = (res) => [res.titulo, res.numero ? `saiu ${res.numero}` : '', res.texto, ...(res.itens || []).map(([a, v]) => `${a} ${v}`)].filter(Boolean).join('. ');

  let fecharAtual = null;
  aoEsc(80, () => { if (!fecharAtual) return false; fecharAtual(); return true; });

  // res: { titulo, numero, dado, texto, itens: [[rótulo, valor]], linhas } → Promise que termina quando fecha
  function mostrar(res) {
    if (fecharAtual) return Promise.resolve();
    return new Promise((fim) => abrir(res || {}, fim));
  }

  function abrir(res, depois) {
    const antes = document.activeElement;
    const tela = h('canvas', { class: 'sk-sorte-tela', 'aria-hidden': 'true' });
    const barra = h('i');
    const pular = h('p', { class: 'sk-sorte-pular', 'aria-hidden': 'true' },
      h('span', { text: toque() ? 'Segure o dedo na tela pra pular' : 'Segure ESPAÇO pra pular' }), h('b', { class: 'sk-sorte-barra' }, barra));
    const ok = h('button', { type: 'button', class: 'sk-cria-bt pri sk-sorte-ok', onclick: () => fechar() }, h('span', { text: 'Continuar' }));
    const caixa = cartao(res, ok);
    const falar = h('p', { class: 'sk-sorte-sr', 'aria-live': 'assertive' });
    const raiz = h('div', { class: 'sk-sorte', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Sorteio${res.titulo ? ': ' + res.titulo : ''}`, tabindex: '-1' },
      tela,
      h('p', { class: 'sk-sorte-topo', 'aria-hidden': 'true' }, iconeSorte(), h('span', { text: 'Sorteando' }), res.titulo ? h('b', { text: res.titulo }) : null),
      caixa, pular, falar);
    document.body.append(raiz);
    raiz.focus({ preventScroll: true });

    const ctx = tela.getContext('2d');
    let W = 0, H = 0, dpr = 1, pontos = [], sprites = [], centro = { x: 0, y: 0, r: 10 }, rFinal = 100;
    let inicio = performance.now(), ultimo = 0, teta = 0, raf = 0;
    let fase = 'anim', revelou = false, segura = 0, esperaSoltar = false, apertouNa = '', fechado = false, pulou = false;
    // glitch: cópias da tela (pra deslocar faixas e tingir de ciano) e as rajadas [início, duração, força] em segundos
    const calmo = semMovimento();
    const copia = document.createElement('canvas'), tinta = document.createElement('canvas');
    const cc = copia.getContext('2d'), tc = tinta.getContext('2d');
    let fonte = '';
    const rajadas = [[T.acende, 0.25, 0.45], [T.apaga, 0.3, 0.55], [T.sobra, 0.45, 0.9], [T.pulsa, 0.35, 1], [T.zoom - 0.35, 0.3, 0.7]];

    // a grade cobre a tela com um ponto bem no meio; cada ponto tem a hora de acender e a de apagar
    function medir() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = raiz.clientWidth; H = raiz.clientHeight;
      tela.width = copia.width = tinta.width = Math.round(W * dpr);
      tela.height = copia.height = tinta.height = Math.round(H * dpr);
      fonte = `700 ${Math.round(10 * dpr)}px ${getComputedStyle(raiz).fontFamily}`;
      const s = Math.max(26, Math.min(46, Math.min(W, H) / 14)), r = s * 0.36;
      sprites = ESTILOS.map((e) => sprite(e, r, dpr));
      const cx = W / 2, cy = H / 2, nx = Math.ceil(cx / s), ny = Math.ceil(cy / s);
      pontos = [];
      for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) {
        if (!i && !j) continue;
        pontos.push({ x: cx + i * s, y: cy + j * s, e: SORTE_ESTILO[Math.floor(Math.random() * SORTE_ESTILO.length)], ang: Math.atan2(j, i),
          liga: Math.random() * (T.acende - 0.2), fase: Math.random() * 6.3, ordem: Math.hypot(i, j) + Math.random() * 3.2 });
      }
      // apagam de fora pra dentro (com sorte no meio): muitos no começo, cada vez mais devagar, os últimos bem perto do meio
      const M = pontos.length, lM = Math.log(Math.max(2, M));
      pontos.slice().sort((a, b) => b.ordem - a.ordem).forEach((p, k) => {
        p.morre = T.apaga + (T.sobra - T.apaga) * (k / Math.max(1, M - 1) + Math.log(M / (M - k)) / lM) / 2;
      });
      centro = { x: cx, y: cy, r };
      // o do meio cresce até o resultado caber dentro dele
      rFinal = Math.min(Math.max(W, H) * 0.8, Math.max(Math.min(W, H) * 0.36, Math.hypot(caixa.offsetWidth / 2, caixa.offsetHeight / 2) + 22));
    }

    function desenhar(t, f) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, tela.width, tela.height);
      // tremor: forte quando o do meio começa a crescer, um pouco em cada rajada
      const treme = (t >= T.pulsa && t < T.pulsa + 0.35 ? 8 * (1 - (t - T.pulsa) / 0.35) : 0) + 4 * f;
      ctx.setTransform(dpr, 0, 0, dpr, (Math.random() - 0.5) * 2 * treme * dpr, (Math.random() - 0.5) * 2 * treme * dpr);
      if (t < T.sobra + 0.5) for (const p of pontos) {
        if (t < p.liga) continue;
        let a = lim((t - p.liga) / 0.25), esc = 1;
        // a luz da roleta passa girando (cada vez mais devagar), com um rastro atrás, e cada ponto pisca um pouco
        const d = ((teta - p.ang) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        let b = 0.28 + 0.72 * Math.max(Math.pow(Math.max(0, Math.cos(d)), 14), 0.55 * Math.exp(-d * 2.2)) + 0.12 * Math.sin(t * 6 + p.fase);
        if (t >= p.morre) {
          // apaga como neon com defeito: falha umas vezes, dá um clarão e some
          const k = (t - p.morre) / 0.42;
          if (k >= 1) continue;
          b = 1; esc = 1 + 0.55 * Math.sin(lim(k * 2.2) * Math.PI); a *= (k < 0.55 && !calmo && Math.random() < 0.3 ? 0.15 : 1) * (1 - sai(k));
        }
        b = Math.max(0.14, Math.min(1, b));
        const sp = sprites[p.e], g = sp.g * esc * (0.82 + 0.26 * b);
        ctx.globalAlpha = a * b;
        ctx.drawImage(sp.c, p.x - g, p.y - g, g * 2, g * 2);
      }
      ctx.globalAlpha = 1;
      meio(t);
      glitch(f);
    }
    function forcaEm(t) {
      if (calmo) return 0;
      let f = 0;
      for (const [ini, dur, forca] of rajadas) if (t >= ini && t < ini + dur) f = Math.max(f, forca * Math.sqrt(1 - (t - ini) / dur));
      if (segura) f = Math.max(f, 0.12 + 0.5 * lim((performance.now() - segura) / (SEGURAR * 1000)));
      return f * (0.55 + 0.45 * Math.random());
    }
    // por cima do quadro pronto: cópia em ciano deslocada, faixas escorregando, a linha do corte com números, ruído
    function glitch(f) {
      const forte = f > 0.3;
      raiz.classList.toggle('gl', forte);
      if (forte) raiz.style.setProperty('--gx', `${((Math.random() - 0.5) * 12 * f).toFixed(1)}px`);
      if (f < 0.04) return;
      const w = tela.width, hh = tela.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      cc.globalCompositeOperation = 'copy'; cc.drawImage(tela, 0, 0);
      tc.globalCompositeOperation = 'copy'; tc.drawImage(copia, 0, 0);
      tc.globalCompositeOperation = 'source-in'; tc.fillStyle = '#00e5ff'; tc.fillRect(0, 0, w, hh);
      // a cópia em ciano vai por baixo: só aparece na borda que sobra (separação de cor, sem lavar o que está em cima)
      ctx.globalCompositeOperation = 'destination-over'; ctx.globalAlpha = Math.min(0.85, 0.35 + 0.5 * f);
      ctx.drawImage(tinta, (4 + 14 * f) * dpr * (Math.random() < 0.5 ? -1 : 1), 0);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.font = fonte; ctx.textBaseline = 'middle';
      for (let i = 0, n = 1 + Math.floor(f * 7); i < n; i++) {
        const y = Math.random() * hh, a = (2 + Math.random() * 34 * f) * dpr, dx = (Math.random() - 0.5) * 2 * (6 + 70 * f) * dpr;
        ctx.clearRect(0, y, w, a);
        ctx.drawImage(copia, 0, y, w, a, dx, y, w, a);
        if (Math.random() < 0.6) {
          const x0 = Math.random() * w * 0.6, lw = (40 + Math.random() * 260) * dpr;
          ctx.fillStyle = Math.random() < 0.7 ? '#ff2a5a' : '#ffe3ec';
          ctx.fillRect(x0, y, lw, Math.random() < 0.5 ? dpr : 2 * dpr);
          ctx.fillText(Math.floor(Math.random() * 256).toString(16).toUpperCase().padStart(2, '0'), x0 + lw + 6 * dpr, y);
        }
      }
      for (let i = 0, m = Math.floor(f * 6); i < m; i++) {
        ctx.fillStyle = ['rgba(255,42,90,.5)', 'rgba(0,229,255,.35)', 'rgba(255,255,255,.25)'][i % 3];
        ctx.fillRect(Math.random() * w, Math.random() * hh, (8 + Math.random() * 120) * dpr, (2 + Math.random() * 8) * dpr);
      }
    }
    // o resultado chega decodificando: símbolos que viram o texto certo (os números correm até o certo)
    function decodificar(dur) {
      const lados = +((/d(\d+)/.exec(String(res.dado || '')) || [])[1] || 10);
      const alvos = [...caixa.querySelectorAll('.sk-sorte-num b, .sk-sorte-txt, .sk-sorte-itens dd')].map((el) => {
        const fim = el.textContent, num = /^\d+$/.test(fim);
        // o número do dado corre só pelas faces dele
        const max = !num ? 0 : el.matches('.sk-sorte-num b') ? Math.max(lados, +fim) : Math.max(9, +fim);
        return { el, fim, num, max, ordem: [...fim].map(() => 0.1 + Math.random() * 0.85) };
      });
      if (calmo || !alvos.length) return;
      caixa.classList.add('decod');
      const ini = performance.now();
      let ult = 0;
      function passo(agora) {
        if (fechado) return;
        const u = (agora - ini) / dur;
        if (u >= 1) { alvos.forEach((a) => { a.el.textContent = a.fim; }); caixa.classList.remove('decod'); return; }
        if (agora - ult > 45) {
          ult = agora;
          for (const a of alvos) {
            a.el.textContent = a.num ? (u > 0.8 ? a.fim : String(1 + Math.floor(Math.random() * a.max)))
              : [...a.fim].map((c, i) => (c === ' ' || u >= a.ordem[i] ? c : sorteia(GLIFOS))).join('');
          }
        }
        requestAnimationFrame(passo);
      }
      requestAnimationFrame(passo);
    }
    // o ponto do meio: aceso como os outros, pulsa quando fica sozinho, cresce e escurece por dentro pro texto
    function meio(t) {
      const { x, y, r } = centro;
      let rad, z = 0;
      if (t < T.sobra) rad = r * (1.05 + 0.1 * Math.sin(t * 5)) * lim(t / 0.35);
      else if (t < T.pulsa) rad = r * (1.15 + 0.5 * Math.pow(Math.abs(Math.sin((t - T.sobra) / (T.pulsa - T.sobra) * Math.PI * 2)), 1.5));
      else { z = estoura(lim((t - T.pulsa) / (T.zoom - T.pulsa))); rad = r * 1.15 + (rFinal - r * 1.15) * z; }
      if (rad <= 0) return;
      const zz = lim(z);
      if (t >= T.pulsa && t < T.pulsa + 1.1) {
        const u = (t - T.pulsa) / 1.1;
        ctx.beginPath(); ctx.arc(x, y, rad + sai(u) * Math.max(W, H) * 0.6, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255,155,184,${(1 - u) * 0.7})`; ctx.lineWidth = 3 + 6 * (1 - u); ctx.stroke();
      }
      const anel = Math.max(r * 0.22, 3 + 3 * zz);
      ctx.save();
      ctx.shadowColor = '#ff2a5a';
      ctx.shadowBlur = (14 + 36 * zz) * (t > T.fim ? 0.85 + 0.15 * Math.sin(t * 2.4) : 1);
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.arc(x, y, Math.max(0, rad - anel), 0, Math.PI * 2, true);
      ctx.fillStyle = mistura('#ffb3c8', '#ff7aa0', zz); ctx.fill();
      ctx.restore();
      const dentro = Math.max(0, rad - anel - Math.max(r * 0.14, 2 + 4 * zz));
      if (dentro > 0) {
        const gr = ctx.createRadialGradient(x, y, 0, x, y, dentro);
        gr.addColorStop(0, mistura('#ff6f98', '#14020a', zz)); gr.addColorStop(1, mistura('#e8174a', '#5a0a24', zz));
        ctx.beginPath(); ctx.arc(x, y, dentro, 0, Math.PI * 2); ctx.fillStyle = gr; ctx.fill();
      }
      if (zz > 0.02) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.35); ctx.setLineDash([14, 10]);
        ctx.beginPath(); ctx.arc(0, 0, rad + 10, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(232,23,74,${0.8 * zz})`; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
      }
    }

    function revelar() {
      revelou = true;
      raiz.classList.add('revelou');
      caixa.removeAttribute('aria-hidden');
      falar.textContent = falado(res);
      decodificar(fase === 'anim' && !pulou ? 900 : 600);
    }
    function terminar() {
      fase = 'fim';
      raiz.classList.add('fim');
      ok.focus({ preventScroll: true });
    }
    function quadro(agora) {
      if (fechado) return;
      const t = (agora - inicio) / 1000, dt = ultimo ? Math.min(0.05, (agora - ultimo) / 1000) : 0;
      ultimo = agora;
      teta += dt * (0.6 + 8.4 * Math.pow(1 - lim(t / T.sobra), 2));
      if (segura) {
        const u = (agora - segura) / (SEGURAR * 1000);
        barra.style.transform = `scaleX(${lim(u)})`;
        if (u >= 1) pularPro();
      }
      const tt = (agora - inicio) / 1000;
      if (!revelou && tt >= T.zoom - 0.35) revelar();
      if (fase === 'anim' && tt >= T.fim) terminar();
      // umas rajadas pequenas ao acaso enquanto gira e, de vez em quando, no resultado parado
      if (!calmo && Math.random() < dt * (tt > 0.8 && tt < T.sobra ? 1.3 : fase === 'fim' ? 0.3 : 0)) {
        rajadas.push([tt, 0.1 + Math.random() * 0.15, 0.2 + Math.random() * 0.3]);
        if (rajadas.length > 40) rajadas.splice(5, rajadas.length - 30);
      }
      desenhar(tt, forcaEm(tt));
      raf = requestAnimationFrame(quadro);
    }
    function segurar() { if (fase !== 'anim' || segura) return; segura = performance.now(); raiz.classList.add('segurando'); }
    function soltar() {
      // aparelho lento: segurou o tempo todo mas nenhum quadro passou da marca; pula do mesmo jeito
      const ja = segura && fase === 'anim' && performance.now() - segura >= SEGURAR * 1000;
      segura = 0; esperaSoltar = false; raiz.classList.remove('segurando');
      if (ja) irProFim();
      else barra.style.transform = 'scaleX(0)';
    }
    // pular: uma rajada forte e direto pro fim
    function irProFim() { pulou = true; inicio = performance.now() - T.fim * 1000; rajadas.push([T.fim, 0.4, 1]); }
    // segurou o bastante (e o ESPAÇO que ainda está apertado não fecha)
    function pularPro() { irProFim(); segura = 0; esperaSoltar = true; barra.style.transform = 'scaleX(1)'; }

    function tecla(e) {
      if (e.key === 'Escape') return; // a camada de Esc fecha
      const espaco = e.code === 'Space' || e.key === ' ';
      if (e.type === 'keyup') { if (espaco) { e.preventDefault(); e.stopPropagation(); soltar(); } return; }
      e.stopPropagation(); // nada de atalho da ficha por baixo
      if (e.key === 'Tab') { e.preventDefault(); (fase === 'fim' ? ok : raiz).focus({ preventScroll: true }); return; }
      if (espaco) { e.preventDefault(); if (fase === 'anim') segurar(); else if (!e.repeat && !esperaSoltar) fechar(); return; }
      if (e.key === 'Enter') { e.preventDefault(); if (fase === 'fim') fechar(); }
    }
    const solta = () => { if (segura || esperaSoltar) soltar(); };
    raiz.addEventListener('pointerdown', (e) => { apertouNa = fase; if (fase === 'anim' && !e.target.closest('button')) segurar(); });
    raiz.addEventListener('click', (e) => { if (fase === 'fim' && apertouNa === 'fim' && !e.target.closest('.sk-sorte-res')) fechar(); });
    raiz.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', tecla, true);
    window.addEventListener('keyup', tecla, true);
    window.addEventListener('pointerup', solta);
    window.addEventListener('pointercancel', solta);
    window.addEventListener('resize', medir);

    function fechar() {
      if (fechado) return;
      fechado = true; fecharAtual = null;
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', tecla, true);
      window.removeEventListener('keyup', tecla, true);
      window.removeEventListener('pointerup', solta);
      window.removeEventListener('pointercancel', solta);
      window.removeEventListener('resize', medir);
      raiz.classList.add('saindo');
      setTimeout(() => raiz.remove(), 200);
      depois();
      // o foco volta pra onde estava (se quem chamou não repintou e já pôs em outro lugar)
      requestAnimationFrame(() => {
        const f = document.activeElement;
        if (antes && antes.isConnected && !antes.disabled && (!f || f === document.body || raiz.contains(f))) antes.focus({ preventScroll: true });
      });
    }
    fecharAtual = fechar;
    medir();
    if (semMovimento()) inicio -= T.fim * 1000;
    raf = requestAnimationFrame(quadro);
  }

  window.__criacaoSorteio = { mostrar, icone: iconeSorte, aberto: () => !!fecharAtual, TEMPO: T.fim };
})();
