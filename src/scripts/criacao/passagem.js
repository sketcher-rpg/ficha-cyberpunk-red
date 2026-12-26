/* ================= Criação rápida: a passagem de passo (o túnel) =================
   Trocar de passo (Próximo, Voltar ou tocando num passo) atravessa um túnel de anéis por cima da tela de HUD, com a
   infraestrutura parecendo avariada. O passo novo já está na tela desde o começo (o guia pinta na hora); aqui é só o
   show por cima, uns 1,5 s:
   - números: o contador de passo rodando como placar (01 / 07 → 02 / 07), a profundidade em cada anel (Z-04.2),
     colunas de código nas margens, a barra de sincronização que trava em 87% antes de completar e o relógio T+;
   - piscadas: a energia cai e volta algumas vezes, a moldura religa em pedaços (em cima, lados, embaixo), uma linha
     de varredura desce e o brilho fica instável um instante depois que chega;
   - dano: anéis quebrados (um desalinhado e um que falha e some), faixas que escorregam, estática, avisos piscando,
     pixels mortos, faíscas nos encaixes da direita, tremor no meio do túnel e o título do passo chegando corrompido.
   O dano piora a cada passo (desgaste, que também deixa cicatriz na moldura: hud.js). Tocar de novo pula. Com "menos
   movimento" ligado no aparelho não tem animação. */
(function criacaoPassagem() {
  const DUR = 1500, TROCA = 0.55, ANEIS = 4; // anéis no túnel (eram 8: ficava carregado demais)
  const ERROS = ['ERR 0x3F · SINAL INSTÁVEL', 'PERDA DE PACOTE 12%', 'SETOR 07 SEM RESPOSTA', 'REROTEANDO ENERGIA…', 'FALHA NO NÚCLEO 0x1C'];
  const GLIFOS = '#%&01X7/\\<>';
  const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const leve = () => matchMedia('(max-width: 760px)').matches;
  const R = (a, b) => a + Math.random() * (b - a);
  const hex = (n = 4) => Math.floor(Math.random() * 16 ** n).toString(16).toUpperCase().padStart(n, '0');
  const dentro = (t, a, b) => t >= a && t < b;
  let atual = null;

  // o triângulo do aviso (ícone do artista): o canvas precisa dele como imagem, com largura e altura;
  // o contorno branco vira preto, porque desse tamanho a mistura dos dois some na faixa
  const alerta = new Image();
  function carregarAlerta() {
    const u = !alerta.src && /url\("(.+)"\)/.exec(getComputedStyle(document.documentElement).getPropertyValue('--ic-alerta'));
    if (u) alerta.src = u[1].replace('%3Csvg ', "%3Csvg width='72' height='72' ").replaceAll('%23fff', '%23000');
  }

  // a cor do site já resolvida (a --hud pode ser color-mix/oklch, que o canvas nem sempre entende)
  function corDe(el) {
    const s = getComputedStyle(el).color, c = document.createElement('canvas');
    c.width = c.height = 1;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#000'; x.fillStyle = s; x.fillRect(0, 0, 1, 1);
    const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
    return r + g + b > 30 ? [r, g, b] : [255, 77, 106];
  }

  function tocar(o) {
    if (atual) atual.fim();
    if (semMovimento()) return;
    carregarAlerta();
    atual = rodar(o);
  }

  function rodar({ raiz, vidro, corpo, velho, rolou, de, para, total, desgaste }) {
    const dir = para >= de ? 1 : -1, k = Math.min(1, 0.55 + 0.09 * desgaste), pouco = leve();
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = vidro.clientWidth, H = vidro.clientHeight;
    const svg = vidro.querySelector('.sk-hud');
    const [cr, cg, cb] = corDe(svg || vidro);
    const cor = (a) => `rgba(${cr},${cg},${cb},${a})`, dia = !document.documentElement.classList.contains('cpr-escuro');
    // no modo claro o túnel é o mesmo, com tinta escura no lugar da luz
    const p = dia ? [65, 63, 84] : [255, 255, 255], clara = (a) => `rgba(${(cr + p[0]) >> 1},${(cg + p[1]) >> 1},${(cb + p[2]) >> 1},${a})`;
    const CIANO = (a) => (dia ? `rgba(0,99,127,${a})` : `rgba(77,225,255,${a})`), BRANCO = (a) => `rgba(${p},${a})`, FUNDO = (a) => (dia ? `rgba(203,204,214,${a})` : `rgba(0,0,0,${a})`);
    const fonte = getComputedStyle(vidro).getPropertyValue('--font-titulo').trim() || 'sans-serif';

    // o passo que sai, por cima, indo embora; o que chega, por baixo, aparecendo
    // (uma caixa parada no lugar do corpo, que corta; dentro, a cópia do passo de antes, que cresce e some)
    let fantasma = null, sai = null;
    if (velho && velho.length) {
      fantasma = document.createElement('div');
      fantasma.className = 'sk-cria-fantasma' + (dir < 0 ? ' volta' : '');
      fantasma.setAttribute('aria-hidden', 'true');
      fantasma.inert = true;
      Object.assign(fantasma.style, { top: corpo.offsetTop + 'px', left: corpo.offsetLeft + 'px', width: corpo.offsetWidth + 'px', height: corpo.offsetHeight + 'px' });
      sai = document.createElement('div');
      sai.className = 'sk-cria-corpo';
      sai.append(...velho);
      fantasma.append(sai);
      vidro.append(fantasma);
      sai.scrollTop = rolou || 0;
    }
    corpo.classList.remove('chegando', 'volta');
    void corpo.offsetWidth;
    corpo.classList.add('chegando');
    if (dir < 0) corpo.classList.add('volta');
    const cv = document.createElement('canvas');
    cv.className = 'sk-cria-tunel';
    cv.setAttribute('aria-hidden', 'true');
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    vidro.append(cv);
    const x = cv.getContext('2d');

    // o título do passo novo chega corrompido
    const titulo = corpo.querySelector('h3'), certo = titulo ? titulo.textContent : '';
    // piscadas (queda de energia): janelas de tempo; com desgaste, mais uma
    const quedas = [[0.03, 0.07], [0.47, 0.5], [0.56, 0.59], [0.86, 0.9], ...(desgaste >= 3 ? [[0.71, 0.73]] : [])].map(([a, b]) => ({ a, b, vista: false }));
    const rajadas = [[0.1, 0.16], [0.5, 0.56], [0.7, 0.74]];
    const centro = [W / 2, H / 2 + 6], base = Math.min(W, H) * 0.34;
    const ny = Math.max(82, H * 0.38), faiscas = [];
    const ini = performance.now();
    let raf = 0, fechado = false, religou = false, corrompeu = false;
    const tPassado = desgaste * 1.5;

    function anel(i, t) {
      let z = 6 - ((t * 7 + i * (6.4 / ANEIS)) % 6.4);
      if (dir < 0) z = 6.2 - z;
      if (z <= 0.2) return;
      const r = (base * 0.28) / z * 3.4, a = Math.min(1, (6 - z) / 2) * Math.min(1, z / 0.6);
      if (i === ANEIS - 1 && t > 0.4 && (t > 0.48 || Math.random() < 0.5)) return; // o anel que falha e some
      const quebrado = i % 2 === 0 && Math.random() < 0.6 + 0.4 * k, rot = t * (i % 2 ? 2 : -1.5) + i;
      const dx = i === 2 ? R(-5, 5) * k : 0;
      x.save();
      x.globalAlpha = a * 0.9;
      x.strokeStyle = i % 2 ? cor(1) : clara(1);
      x.lineWidth = i % 3 === 0 ? 2 : 1.2;
      if (quebrado) {
        const n = 5, abre = 0.95 - 0.35 * k;
        for (let j = 0; j < n; j++) { const g = rot + (j * Math.PI * 2) / n; x.beginPath(); x.ellipse(centro[0] + dx, centro[1], r, r * 0.9, 0, g, g + abre); x.stroke(); }
      } else {
        if (i % 3 === 1) x.setLineDash([8, 6]);
        x.beginPath(); x.ellipse(centro[0] + dx, centro[1], r, r * 0.9, 0, 0, Math.PI * 2); x.stroke();
      }
      // a profundidade do anel
      if (r > 40 && r < Math.max(W, H)) {
        const g = t * 2 + i;
        x.setLineDash([]);
        x.globalAlpha = a * 0.85;
        x.fillStyle = clara(1);
        x.font = '11px monospace';
        x.fillText(`Z-${(z * 10).toFixed(1)}`, centro[0] + Math.cos(g) * r, centro[1] + Math.sin(g) * r * 0.9);
      }
      x.restore();
    }
    // o contador rodando como placar
    function contador(t) {
      const u = Math.max(0, Math.min(1, (t - 0.45) / 0.17)), sob = u < 1 ? 1 - Math.pow(1 - u, 3) : 1;
      const y = 42, alto = 30;
      x.save();
      x.font = `700 28px ${fonte}`;
      x.textAlign = 'right';
      x.textBaseline = 'middle';
      x.beginPath(); x.rect(centro[0] - 90, y - alto / 2 - 2, 70, alto + 4); x.clip();
      x.fillStyle = cor(1);
      x.shadowColor = cor(0.8); x.shadowBlur = 10;
      x.fillText(String(de).padStart(2, '0'), centro[0] - 24, y - sob * alto * dir);
      x.fillText(String(para).padStart(2, '0'), centro[0] - 24, y + (1 - sob) * alto * dir);
      x.restore();
      x.save();
      x.font = `700 28px ${fonte}`;
      x.textAlign = 'left'; x.textBaseline = 'middle';
      x.fillStyle = clara(0.9);
      x.fillText(`/ ${String(total).padStart(2, '0')}`, centro[0] - 14, y);
      x.restore();
    }
    function numeros(t, agora) {
      x.save();
      x.font = '11px monospace';
      x.textBaseline = 'middle';
      const linhas = Math.floor((H - 130) / 18);
      for (let i = 0; i < linhas; i++) {
        x.globalAlpha = 0.25 + 0.5 * Math.random();
        x.fillStyle = clara(1);
        x.fillText(`${hex()} ${hex(2)}`, 34, 70 + i * 18);
        if (!pouco) x.fillText(hex(), W - 74, 70 + i * 18);
      }
      x.globalAlpha = 1;
      // sincronização: sobe, trava em 87% e completa
      const pc = t < 0.35 ? Math.round((t / 0.35) * 87) : t < 0.55 ? 87 : Math.min(100, Math.round(87 + ((t - 0.55) / 0.25) * 13));
      const travado = t >= 0.35 && t < 0.55, bx = centro[0] - 110, by = H - 50;
      if (!travado || Math.floor(agora / 120) % 2) {
        x.fillStyle = travado ? CIANO(1) : cor(1);
        x.font = '12px monospace';
        x.fillText(`SINC ${String(pc).padStart(3, '0')}%${travado ? ' · AGUARDANDO' : ''}`, bx, by - 10);
      }
      for (let i = 0; i < 22; i++) { x.fillStyle = i < Math.round(pc / 100 * 22) ? cor(1) : cor(0.18); x.fillRect(bx + i * 10, by, 7, 6); }
      // relógio de missão
      x.fillStyle = clara(0.9);
      x.font = '12px monospace';
      x.fillText(`T+00:${String(Math.floor(tPassado + t * 1.5)).padStart(2, '0')}.${String(Math.floor(((tPassado + t * 1.5) % 1) * 100)).padStart(2, '0')}`, W < 560 ? W - 122 : W - 150, W < 560 ? 72 : 40);
      x.restore();
    }
    function dano(t, agora) {
      // faixas que escorregam e a linha do corte
      const forte = rajadas.some(([a, b]) => dentro(t, a, b));
      if (forte || Math.random() < 0.25 * k) {
        const n = (pouco ? 1 : 2) + Math.floor(Math.random() * (forte ? 4 : 2) * k);
        x.setTransform(1, 0, 0, 1, 0, 0);
        for (let i = 0; i < n; i++) {
          const y = R(0, cv.height), h = R(3, 22) * dpr, dx = R(-40, 40) * k * dpr;
          x.drawImage(cv, 0, y, cv.width, h, dx, y, cv.width, h);
          x.fillStyle = Math.random() < 0.5 ? cor(0.7) : CIANO(0.6);
          x.fillRect(R(0, cv.width * 0.6), y, R(40, 220) * dpr, dpr);
        }
        x.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      // estática
      if (dentro(t, 0.15, 0.35) || dentro(t, 0.7, 0.8)) {
        const n = (pouco ? 70 : 170) * k;
        for (let i = 0; i < n; i++) { x.fillStyle = Math.random() < 0.5 ? BRANCO('.35') : cor(0.35); x.fillRect(R(0, W), R(0, H), R(1, 3), 1); }
      }
      // pixels mortos
      for (let i = 0; i < 6 * k; i++) { x.fillStyle = Math.random() < 0.3 ? CIANO(0.9) : cor(0.9); x.fillRect(R(0, W), R(0, H), R(4, 10), R(4, 10)); }
      // aviso piscando, com listras
      if (Math.floor(agora / 90) % 2) {
        const e = ERROS[(Math.floor(t * 4) + desgaste) % ERROS.length], ax = W - 300, ay = H - 76;
        x.fillStyle = cor(1);
        x.fillRect(ax, ay, 262, 22);
        x.fillStyle = 'rgba(0,0,0,.25)';
        for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(ax + 232 + i * 8, ay + 22); x.lineTo(ax + 240 + i * 8, ay); x.lineTo(ax + 244 + i * 8, ay); x.lineTo(ax + 236 + i * 8, ay + 22); x.fill(); }
        x.fillStyle = dia ? '#fff' : '#07070b';
        x.font = '700 12px monospace';
        x.textBaseline = 'middle';
        if (alerta.complete && alerta.naturalWidth) x.drawImage(alerta, ax + 5, ay + 2, 18, 18);
        x.fillText(e, ax + 28, ay + 11);
      }
      // faíscas nos encaixes da direita
      if (dentro(t, 0.45, 0.75) && !pouco) for (let i = 0; i < 3 * k; i++) {
        const j = Math.floor(R(0, 3));
        faiscas.push({ x: W - 4, y: ny + 18 + j * 16, vx: R(-260, -60), vy: R(-160, 60), v: 0, max: R(0.15, 0.4) });
      }
    }
    let antes = ini;
    function voar(agora) {
      const dt = Math.min(0.05, (agora - antes) / 1000);
      antes = agora;
      for (let i = faiscas.length - 1; i >= 0; i--) {
        const f = faiscas[i];
        f.v += dt;
        if (f.v > f.max) { faiscas.splice(i, 1); continue; }
        const px = f.x, py = f.y;
        f.vy += 600 * dt; f.x += f.vx * dt; f.y += f.vy * dt;
        x.strokeStyle = Math.random() < 0.3 ? BRANCO('.95') : clara(1);
        x.lineWidth = 1.5;
        x.beginPath(); x.moveTo(px, py); x.lineTo(f.x, f.y); x.stroke();
      }
    }

    function quadro(agora) {
      if (fechado) return;
      const t = (agora - ini) / DUR;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.clearRect(0, 0, W, H);
      // escurece (no claro, apaga) o meio enquanto atravessa
      if (t < 0.7) {
        const g = x.createRadialGradient(centro[0], centro[1], 0, centro[0], centro[1], Math.max(W, H) * 0.6);
        g.addColorStop(0, FUNDO(0.55 * Math.min(1, t * 6) * (1 - Math.max(0, (t - 0.55) / 0.15)))); g.addColorStop(1, FUNDO(0));
        x.fillStyle = g; x.fillRect(0, 0, W, H);
      }
      if (t < 1) for (let i = 0; i < ANEIS; i++) anel(i, t);
      contador(t);
      numeros(t, agora);
      // linha de varredura
      if (dentro(t, 0.62, 0.9)) {
        const y = ((t - 0.62) / 0.28) * H, g = x.createLinearGradient(0, y - 40, 0, y + 4);
        g.addColorStop(0, cor(0)); g.addColorStop(1, clara(0.35));
        x.fillStyle = g; x.fillRect(0, y - 40, W, 44);
        x.fillStyle = clara(0.8); x.fillRect(0, y + 3, W, 1);
      }
      voar(agora);
      dano(t, agora);
      // queda de energia, rachadura acesa, moldura religando
      // (aparelho lento: cada queda apaga ao menos um quadro, mesmo se nenhum caiu dentro da janela)
      let apaga = false;
      for (const q of quedas) if (dentro(t, q.a, q.b) || (t >= q.b && !q.vista && t < 1)) { apaga = true; q.vista = true; break; }
      raiz.classList.toggle('apagada', apaga);
      vidro.classList.toggle('queda', dentro(t, 0.03, 0.95) && (apaga || Math.random() < 0.15));
      if (!religou && t >= 0.6) { religou = true; vidro.classList.add('religa'); }
      // tremor no meio do túnel
      vidro.style.translate = dentro(t, 0.45, 0.62) ? `${(R(-6, 6) * k).toFixed(1)}px ${(R(-4, 4) * k).toFixed(1)}px` : '';
      // o conteúdo treme separado em vermelho e ciano nas rajadas
      const gl = rajadas.some(([a, b]) => dentro(t, a, b)) || Math.random() < 0.06 * k;
      corpo.classList.toggle('gl', gl);
      if (sai) sai.classList.toggle('gl', gl);
      if (gl) vidro.style.setProperty('--gx', `${(R(-8, 8) * k).toFixed(1)}px`);
      // o título chega corrompido e vai se consertando
      if (titulo && certo) {
        let u = (t - TROCA) / 0.32;
        if (u >= 1 && !corrompeu) u = 0.2; // aparelho lento: corrompe ao menos um quadro
        if (u < 1) corrompeu = true;
        titulo.textContent = u >= 1 ? certo : [...certo].map((c, i) => (c === ' ' || (u > 0 && Math.random() < u + (i % 3) * 0.05) ? c : GLIFOS[Math.floor(Math.random() * GLIFOS.length)])).join('');
      }
      if (t >= 1.05) { fim(); return; }
      raf = requestAnimationFrame(quadro);
    }
    function fim() {
      if (fechado) return;
      fechado = true; atual = null;
      cancelAnimationFrame(raf);
      cv.remove();
      if (fantasma) fantasma.remove();
      if (titulo && certo) titulo.textContent = certo;
      raiz.classList.remove('apagada');
      vidro.classList.remove('queda', 'religa');
      vidro.style.translate = '';
      corpo.classList.remove('chegando', 'volta', 'gl');
      // o brilho fica instável um instante
      vidro.classList.remove('oscila'); void vidro.offsetWidth; vidro.classList.add('oscila');
    }
    raf = requestAnimationFrame(quadro);
    return { fim };
  }

  window.__criacaoPassagem = { tocar, pular: () => { if (atual) atual.fim(); }, ativa: () => !!atual };
})();
