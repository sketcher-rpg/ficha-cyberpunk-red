/* ================= as páginas: separadas ou em sequência, como num leitor de PDF =================
   A pessoa escolhe no menu ☰ → Páginas (escolher()), e a escolha fica no aparelho (sk-paginas). Quem nunca escolheu vê as
   páginas separadas: uma por vez, trocando pelo menu. O resto deste texto é o outro jeito, Rolar como PDF (.stage.rolar).
   As páginas ficam uma embaixo da outra dentro de #stage e quem rola é a janela. A página "aberta" (.sheet.active, a que
   o menu marca e o zoom usa) é a que aparece na tela: muda sozinha quando a rolagem para, ou quando a pessoa toca numa
   delas. showPage(i) (menu-abas.js) leva até uma página.
   Quem aparece junto (o CSS fica em estilos/nucleo/palco.css):
     as da ficha, Anotações e Quadro   sempre
     Livros                            sozinha: é o leitor de tela cheia, com a rolagem dele
     ficha guardada (cm-guardada)      só as páginas da ficha
     mestre sem ficha (cm-semficha)    a escolha de ficha sozinha; Anotações e Quadro juntos
   Pra não pesar, a página fora da tela não é desenhada (content-visibility) e o Quadro só é montado quando chega perto. */
const sequencia = (() => {
  const PARADA = 120; // ms sem rolar pra valer como "parou"
  const stage = $('#stage'), raiz = document.documentElement;
  let atual = 0;
  let pino = null;    // onde o próprio site deixou a rolagem: enquanto ela estiver ali, a página aberta não muda
  let ultima = null;  // a última posição conhecida, com a largura da tela: ao girar, o celular mexe na rolagem e na altura das
                      // páginas antes de avisar, então é dela que se volta
  let tParou = 0;

  const CHAVE = 'sk-paginas'; // 'rolar' ou 'separadas', por aparelho
  let rolar = false;
  try { rolar = localStorage.getItem(CHAVE) === 'rolar'; } catch { /* sem armazenamento */ }
  function pintarModo() {
    stage.classList.toggle('rolar', rolar);
    document.querySelectorAll('.m-modo [data-modo]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.modo === 'rolar') === rolar)));
  }
  pintarModo();

  const paginas = () => [...stage.querySelectorAll(':scope > .scaler')];
  const caixa = (sc) => (sc && sc.getClientRects().length ? sc.getBoundingClientRect() : null);
  const temClasse = (c) => document.body.classList.contains(c);
  // tem algo cobrindo a ficha: a rolagem que acontecer por baixo não conta
  const coberta = () => temClasse('comu-on') || temClasse('reading') || raiz.classList.contains('cm-gate') || atual === PAGINA_LIVROS;
  const barra = () => { const tb = document.querySelector('.toolbar'); return tb && !temClasse('land') ? tb.offsetHeight : 0; };
  // a altura da tela em que o topo de uma página fica encostado
  const linha = () => barra() + (parseFloat(getComputedStyle(stage).paddingTop) || 0);

  function marcar(i) {
    atual = i;
    document.querySelectorAll('.tab').forEach((t, k) => t.classList.toggle('active', k === i));
    document.querySelectorAll('.sheet').forEach((s, k) => s.classList.toggle('active', k === i));
    paginas().forEach((sc, k) => sc.classList.toggle('atual', k === i));
    stage.dataset.grupo = i === PAGINA_LIVROS ? 'livros' : i >= PAGINAS_FICHA ? 'comuns' : 'ficha';
    document.body.classList.toggle('on-board', i === PAGINA_QUADRO);
  }

  // onde a leitura está: a página aberta e quanto dela já passou da linha do topo (0 = encostada)
  function posicao() {
    const r = caixa(paginas()[atual]);
    return r && r.height ? { i: atual, f: (linha() - r.top) / r.height } : null;
  }
  const anotar = (p) => { ultima = p && { ...p, larg: innerWidth }; };
  function rolarPara(i, f) {
    const r = caixa(paginas()[i]);
    if (!r) return;
    window.scrollTo({ top: Math.max(0, scrollY + r.top - linha() + (f || 0) * r.height), behavior: 'instant' });
    pino = scrollY;
    anotar({ i, f: f || 0 });
  }
  // faz uma mudança de tamanho sem tirar a pessoa do ponto que ela está vendo
  function segurar(mudar, girou) {
    const p = ultima && ultima.i === atual && (girou || ultima.larg !== innerWidth) ? ultima : posicao();
    mudar();
    if (p) rolarPara(p.i, girou ? Math.max(0, p.f) : p.f);
  }

  // a página aberta é a primeira, de cima pra baixo, com pelo menos metade dela na tela (ou ocupando metade da tela)
  function naTela() {
    const topo = barra(), alt = innerHeight - topo;
    let melhor = -1, mais = 0;
    for (const [i, sc] of paginas().entries()) {
      const r = caixa(sc);
      if (!r || !r.height) continue;
      const v = (Math.min(r.bottom, innerHeight) - Math.max(r.top, topo)) / Math.min(r.height, alt);
      if (v >= 0.5) return i;
      if (v > mais) { mais = v; melhor = i; }
    }
    return melhor;
  }
  // trocou sem ser pelo menu: avisa como o showPage, com rolando: true, e não mexe na rolagem
  function trocar(i) {
    if (i < 0 || i === atual) return;
    const detail = { pagina: i, rolando: true };
    dispatchEvent(new CustomEvent('sk:trocando-pagina', { detail }));
    marcar(i);
    anotar(posicao());
    dispatchEvent(new CustomEvent('sk:pagina', { detail }));
  }
  function parou() {
    montarQuadro();
    if (coberta() || (pino !== null && Math.abs(scrollY - pino) < 2)) return;
    pino = null;
    trocar(naTela());
    anotar(posicao());
  }
  addEventListener('scroll', () => { clearTimeout(tParou); tParou = setTimeout(parou, PARADA); }, { passive: true });

  // troca o jeito de ver sem sair da página (nem do ponto dela) em que a pessoa está
  function escolher(modo) {
    if ((modo === 'rolar') === rolar) return;
    clearTimeout(tParou); parou(); // a rolagem pode não ter parado ainda: vale a página que está na tela
    const p = posicao();
    rolar = modo === 'rolar';
    try { localStorage.setItem(CHAVE, rolar ? 'rolar' : 'separadas'); } catch { /* vale só até fechar */ }
    pintarModo();
    applyScale();
    if (p) rolarPara(p.i, Math.max(0, p.f));
    dispatchEvent(new CustomEvent('sk:modo-paginas', { detail: { rolar } }));
  }

  // tocar numa página (ou entrar num campo dela) abre ela, mesmo com outra maior na tela
  function tocou(e) {
    if (coberta() || !e.target.closest) return;
    const sc = e.target.closest('#stage > .scaler');
    if (sc) trocar(paginas().indexOf(sc));
  }
  document.addEventListener('click', tocou, true);
  document.addEventListener('focusin', tocou, true);

  // entrou ou saiu de uma ficha guardada (ou o mestre ficou sem ficha): mudam as páginas da fila, a aberta fica no lugar
  const quaisFila = () => `${temClasse('cm-guardada')} ${temClasse('cm-semficha')}`;
  let fila = quaisFila();
  new MutationObserver(() => {
    const f = quaisFila();
    if (f === fila) return;
    fila = f;
    if (atual !== PAGINA_LIVROS) rolarPara(atual);
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  // o Quadro só é montado quando falta uma tela pra chegar nele
  let io = null, quadroPerto = false;
  function montarQuadro() {
    if (!rolar || !quadroPerto || !io || coberta() || !scrollY) return; // no começo da ficha ninguém está indo pra ele ainda
    io.disconnect(); io = null;
    if (window.__boardShow) window.__boardShow();
  }
  addEventListener('load', () => {
    const quadro = paginas()[PAGINA_QUADRO];
    if (!quadro || !window.IntersectionObserver) return;
    io = new IntersectionObserver((v) => { quadroPerto = v[v.length - 1].isIntersecting; montarQuadro(); }, { rootMargin: '100% 0px' });
    io.observe(quadro);
  });

  // com zoom, a barra de rolar de lado da área da ficha ficaria só no fim da última página: esta fica no pé da tela.
  // No celular, Anotações e Quadro têm a largura da tela: com a ficha ampliada e rolada de lado, eles acompanham (--lado).
  const lado = el('div', 'rola-lado'), dentro = el('div');
  let posto = 0; // onde o site pôs a barra: o aviso de rolagem dela chega atrasado e não pode puxar a ficha de volta
  const seguir = () => { lado.scrollLeft = stage.scrollLeft; posto = lado.scrollLeft; };
  lado.hidden = true; lado.setAttribute('aria-hidden', 'true');
  lado.append(dentro); document.body.append(lado);
  function medirLado() {
    const sobra = stage.scrollWidth > stage.clientWidth + 1;
    lado.hidden = !rolar || !sobra || atual === PAGINA_LIVROS;
    stage.classList.toggle('com-lado', !lado.hidden);
    if (lado.hidden) return;
    lado.style.width = `${stage.clientWidth}px`;
    dentro.style.width = `${stage.scrollWidth}px`;
    seguir();
  }
  stage.addEventListener('scroll', () => {
    stage.style.setProperty('--lado', `${stage.scrollLeft}px`);
    if (!lado.hidden) seguir();
  }, { passive: true });
  lado.addEventListener('scroll', () => { if (Math.abs(lado.scrollLeft - posto) > 1) stage.scrollLeft = posto = lado.scrollLeft; }, { passive: true });

  return { atual: () => atual, escolher, marcar, posicao, rolarPara, segurar, medirLado, barra };
})();
