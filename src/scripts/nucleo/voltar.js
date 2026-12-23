// ---------- voltar do celular e do navegador: anda pra trás dentro do Sketcher ----------
// O site é uma página só; sem isto, o voltar do aparelho (botão, gesto, seta do navegador) saía do site. Agora cada passo
// que a pessoa dá — trocar de tela (tela inicial, entrada, sessões, sala e as abas dela, páginas da ficha) ou abrir algo
// por cima (menu ☰, Criação rápida, janelas, painéis) — vira uma entrada no histórico do navegador, e o voltar desfaz o
// último: fecha o que está por cima (como o Esc) ou volta pra tela anterior. Do primeiro passo pra trás, sai do site.
// Só entra no histórico o que a pessoa fez (toque ou tecla): o Chrome pula as entradas criadas sem isso.
// O que mudou sozinho (sessão carregando, volta do login) atualiza a entrada atual em vez de criar outra. Rolar de uma
// página da ficha pra outra também: rolar não é um passo. Cada entrada de página guarda o ponto dela em que a pessoa estava.

(() => {
  // o que conta como "algo por cima" (fecha com o Esc); a Criação rápida e as janelas da conta também
  const CAMADAS = ['#menu.open', '#sk-cria:not([hidden])', '#sk-conta-email:not([hidden])', '#ini-config:not([hidden])', '.cfm-bg',
    '.jn-bg', '.cm-modal-fundo', '#bkmodal.open', 'body.reading #lvdrawer.aberta', '#zoom-pop.open', '.cm-sino-painel:not([hidden])',
    '.cm-fx-menu', '.cm-fx-barra'];
  const visivel = (e) => !!e && e.getClientRects().length > 0;
  const camadas = () => CAMADAS.reduce((n, s) => n + [...document.querySelectorAll(s)].filter(visivel).length, 0);
  const bloqueado = () => visivel(document.getElementById('sk-termos')); // os Termos não saem com o voltar

  // onde a pessoa está: tela inicial, Comunidade (entrada, sessões, sala e aba) ou a página da ficha
  function lugar() {
    if (typeof escolhaRpg !== 'undefined' && escolhaRpg.aberta()) return 'inicio';
    const c = window.__comuLugar && window.__comuLugar.atual();
    if (c) return c;
    const i = [...document.querySelectorAll('.sheet')].findIndex((x) => x.classList.contains('active'));
    return 'pag:' + Math.max(0, i);
  }
  function irPara(l, f) {
    if (l === lugar()) return;
    if (l === 'inicio') { abrirEscolhaRpg(); return; }
    if (typeof escolhaRpg !== 'undefined' && escolhaRpg.aberta()) escolhaRpg.fechar();
    if (l.startsWith('pag:')) {
      if (window.__comuLugar) window.__comuLugar.ir(null);
      const i = +l.slice(4);
      if (typeof showPage === 'function' && document.querySelectorAll('.sheet')[i]) showPage(i, f);
      return;
    }
    if (window.__comuLugar) window.__comuLugar.ir(l);
  }

  // ---------- histórico: cada entrada guarda o lugar e quantas camadas estavam abertas ----------
  // (a página rola em pé agora: quem cuida da posição é a sequência, não o navegador)
  try { history.scrollRestoration = 'manual'; } catch { /* ok */ }
  const passos = {};
  const ehPagina = (l) => l.startsWith('pag:');
  const ponto = () => { const p = sequencia.posicao(); return p ? p.f : undefined; };
  let atual = 0, proximo = 1, navegando = false, ultimoGesto = 0;
  const agora = () => ({ l: lugar(), n: camadas() });
  const igual = (a, b) => a && b && a.l === b.l && a.n === b.n;
  const comGesto = () => (navigator.userActivation ? navigator.userActivation.isActive : false) || Date.now() - ultimoGesto < 2500;

  function registrar() {
    if (navegando || bloqueado()) return;
    const s = agora(), ant = passos[atual];
    if (igual(s, ant)) return;
    // fechou o que estava aberto sem usar o voltar: só atualiza (a entrada anterior continua servindo)
    if (ant && s.l === ant.l && s.n < ant.n) { passos[atual] = s; return; }
    if (ant && ehPagina(ant.l) && !ehPagina(s.l)) ant.f = ponto(); // foi pra Comunidade: a ficha continua onde estava, por baixo
    if (ant && comGesto()) {
      atual = proximo++;
      passos[atual] = s;
      try { history.pushState({ sk: atual }, ''); } catch { /* sem histórico */ }
    } else {
      passos[atual] = s;
      try { history.replaceState({ ...(history.state || {}), sk: atual }, ''); } catch { /* ok */ }
    }
  }

  // fecha o de cima com um Esc de mentira; devolve se algo mudou na página
  function fecharUmaCamada() {
    const obs = new MutationObserver(() => {});
    obs.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
    const alvo = document.activeElement && document.activeElement !== document.body ? document.activeElement : document;
    alvo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    const mudou = obs.takeRecords().length > 0;
    obs.disconnect();
    return mudou;
  }

  addEventListener('popstate', (e) => {
    const id = e.state && typeof e.state.sk === 'number' ? e.state.sk : 0;
    const alvo = passos[id] || passos[0];
    if (!alvo) return;
    const antes = agora(), anterior = atual;
    atual = id;
    if (bloqueado()) return;
    navegando = true;
    try {
      // primeiro fecha o que estiver por cima a mais; depois troca de tela
      for (let k = 0; k < 8 && camadas() > alvo.n; k++) if (!fecharUmaCamada()) break;
      if (lugar() !== alvo.l) irPara(alvo.l, alvo.f);
    } finally {
      setTimeout(() => {
        navegando = false;
        const depois = agora();
        passos[atual] = depois;
        // nada mudou (o que essa entrada fazia já tinha sido desfeito por outro caminho): anda mais um pra trás
        if (igual(depois, antes) && id > 0 && id < anterior) history.back();
      }, 80);
    }
  });

  // gesto da pessoa: anota a hora e confere o passo logo depois do que o clique/tecla fizer
  const depoisDoGesto = () => { ultimoGesto = Date.now(); setTimeout(registrar, 60); setTimeout(registrar, 400); };
  addEventListener('click', depoisDoGesto, true);
  addEventListener('keyup', depoisDoGesto, true);
  addEventListener('sk:trocando-pagina', (e) => {
    const l = lugar(), p = passos[atual];
    if (!ehPagina(l) || !p || p.l !== l) return;
    if (!e.detail.rolando) { p.f = ponto(); return; }
    // rolou pra outra página: a entrada de agora (e as de antes que eram o mesmo lugar) passam a ser ela
    for (let k = atual; k >= 0 && passos[k] && passos[k].l === l; k--) passos[k] = { l: 'pag:' + e.detail.pagina, n: passos[k].n };
  });
  addEventListener('sk:pagina', () => setTimeout(registrar, 0));
  addEventListener('cm-fechou', () => setTimeout(registrar, 0));
  setInterval(registrar, 700); // o que muda sozinho (sessão chegando, login) atualiza a entrada atual

  // começo: a entrada de agora é a 0
  setTimeout(() => {
    passos[0] = agora();
    try { history.replaceState({ ...(history.state || {}), sk: 0 }, ''); } catch { /* ok */ }
  }, 0);
  window.__voltar = { lugar, passos: () => ({ atual, passos: { ...passos } }) };
})();
