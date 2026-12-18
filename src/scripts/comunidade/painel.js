  // ---------- painel e menu ----------
  const painel = h('section', { id: 'comu', hidden: true, 'aria-label': 'Comunidade' });
  const appBtn = h('button', { type: 'button', class: 'cm-app', 'aria-label': 'Menu principal', title: 'Menu principal', onclick: () => openMenu(true) }, icone('menu', 'so'), h('b', { class: 'cm-dot', 'data-total': '' }));
  const papel = h('span', { class: 'cm-papel' });
  const titulo = h('div', { class: 'cm-tit' }, h('small', { text: 'Comunidade' }), h('span', { class: 'cm-cidade', text: 'Cidade' }));
  const tabs = h('nav', { class: 'cm-tabs', role: 'tablist', 'aria-label': 'Seções da comunidade' },
    SECS.map(([k, n]) => h('button', { type: 'button', class: 'cm-tab', role: 'tab', 'data-sec': k, onclick: (e) => { if (k === 'ferramentas' && S.mestre) { e.stopPropagation(); alternarFerr(); } else abrir(k); } }, n, h('b', { class: 'cm-n', 'data-n': k }))));
  // novidades: sino na barra, com painel suspenso
  // novidades: sino na barra da Comunidade e na barra da ficha (vai junto pra todo lado), com painel suspenso
  const sinos = [];
  function novoSino() {
    const b = h('button', { type: 'button', class: 'cm-sino', 'aria-label': 'Novidades', title: 'Novidades', 'aria-expanded': 'false', onclick: (e) => { e.stopPropagation(); alternarSino(undefined, b); } });
    b.append(icone('sino'), h('b', { class: 'cm-n', 'data-total': '' }));
    sinos.push(b); return b;
  }
  // conta: avatar + papel; abre o menu com sessões, papel, modo escuro e troca de conta
  const contas = [];
  function novaConta() {
    const b = h('button', { type: 'button', class: 'cm-conta', 'aria-label': 'Conta e sessões', title: 'Conta e sessões', 'aria-expanded': 'false', onclick: (e) => { e.stopPropagation(); alternarConta(undefined, b); } },
      h('span', { class: 'cm-av' }), h('span', { class: 'cm-conta-txt' }, h('b', { class: 'cm-conta-nome' }), h('small', { class: 'cm-conta-papel' })), h('i', { class: 'cm-conta-seta', 'aria-hidden': 'true', text: '▾' }));
    contas.push(b); return b;
  }
  const sinoBtn = novoSino(), contaBtn = novaConta();
  const sinoBtnT = novoSino(), contaBtnT = novaConta();
  // na barra da leitura de livros (que cobre a barra da ficha) a conta também aparece, só com a foto
  const contaBtnL = novaConta(); contaBtnL.classList.add('cm-conta-leitura');
  // na barra da ficha a conta aparece sempre (antes só depois de escolher Mestre/Player ou entrar numa sessão)
  sinoBtnT.hidden = true;
  const barraT = h('span', { class: 'cm-tb' }, sinoBtnT, contaBtnT);
  const sinoPainel = h('div', { class: 'cm-sino-painel cm-pop', hidden: true, role: 'dialog', 'aria-label': 'Novidades', onclick: (e) => e.stopPropagation() });
  const contaPainel = h('div', { id: 'cm-conta-painel', class: 'cm-sino-painel cm-pop cm-conta-painel', hidden: true, role: 'dialog', 'aria-label': 'Conta e sessões', onclick: (e) => e.stopPropagation() });
  const corpo = h('div', { class: 'cm-body' });
  const avisoLento = h('div', { class: 'cm-aviso cm-lento', hidden: true, text: 'Sem resposta do servidor ainda. Confira a internet.' });
  // o mestre vendo a sessão como um player vê (Ferramentas → Ver como player)
  const barraComo = h('div', { class: 'cm-como', hidden: true, role: 'status' }, h('span', { text: 'Você está vendo a sessão como um player vê. Nada é gravado.' }),
    h('button', { type: 'button', class: 'cm-btn cm-mini cm-pri', text: 'Voltar pro mestre', onclick: () => verComoPlayer(false) }));
  painel.append(h('header', { class: 'cm-top' }, h('div', { class: 'cm-bar' }, appBtn, titulo, h('span', { style: 'flex:1' }), sinoBtn, contaBtn), tabs), barraComo, avisoLento, corpo);
  queueMicrotask(() => painel.querySelector('.cm-top').append(ferrPainel));
  const fecharPops = () => { if (!sinoPainel.hidden) alternarSino(false); if (!contaPainel.hidden) alternarConta(false); };
  document.addEventListener('click', fecharPops);
  aoEsc(60, () => { if (sinoPainel.hidden && contaPainel.hidden) return false; fecharPops(); return true; });
  addEventListener('resize', fecharPops);

  function abrir(sec) {
    if (sec && sec !== S.sec) { S.npcAberto = null; S.chatNpc = null; fecharThread(); S.perfilAberto = null; }
    if (sec === 'mural' || sec === 'mapa') sec = 'historia'; // nomes de antes (links e avisos guardados)
    if (sec === 'pistas') sec = 'chat'; // as Pistas deram lugar ao Chat da mesa
    S.sec = (sec && SECOES[sec] && NOME_SEC[sec]) ? sec : (SECOES[S.sec] && NOME_SEC[S.sec] ? S.sec : 'historia');
    if (S.sec === 'ferramentas' && !S.mestre) S.sec = 'historia';
    S.aberto = true; S.verLobby = false;
    painel.hidden = false; marca.hidden = !(S.sess && !S.mestre && !marca.hidden);
    document.body.classList.add('comu-on');
    if (typeof openMenu === 'function') openMenu(false);
    tabs.querySelectorAll('.cm-tab').forEach((t) => { const on = t.dataset.sec === S.sec; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); if (on) t.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
    montar();
    marcarMenu();
  }
  // menu principal: com a Comunidade aberta, quem fica marcado é ela (e não a página da ficha que está por baixo)
  function marcarMenu() {
    const pags = [...document.querySelectorAll('#menu .tab')];
    const itensC = [...document.querySelectorAll('#menu .cm-go')];
    if (S.aberto) {
      pags.forEach((t) => t.classList.remove('active'));
      itensC.forEach((b) => b.classList.toggle('active', !noLobby() ? b.dataset.sec === S.sec : !b.dataset.sec));
    } else {
      itensC.forEach((b) => b.classList.remove('active'));
      const i = [...document.querySelectorAll('.sheet')].findIndex((x) => x.classList.contains('active'));
      pags.forEach((t, k) => t.classList.toggle('active', k === i));
    }
  }
  // a ficha fica escondida (html.cm-gate) até a pessoa escolher Mestre ou Player
  function liberarFicha() {
    if (!document.documentElement.classList.contains('cm-gate')) return;
    document.documentElement.classList.remove('cm-gate');
    window.dispatchEvent(new Event('cm-gate-fim'));
  }
  function fechar() {
    liberarFicha();
    if (!S.aberto) return;
    S.aberto = false; painel.hidden = true; document.body.classList.remove('comu-on'); fecharThread();
    alternarSino(false);
    marcarMenu();
    pintarMarca();
    window.dispatchEvent(new Event('cm-fechou')); // a página da ficha ficou visível agora
  }
  window.__comuAbrir = abrir;
  window.__comuEstado = S;
  // pro voltar do aparelho (nucleo/voltar.js): onde a pessoa está na Comunidade e como voltar pra lá
  window.__comuLugar = {
    atual() {
      if (!S.aberto) return null;
      if (S.sess && !S.verLobby) return 'sala:' + S.sec;
      const p = S.lob.papel || '';
      if (S.me && S.lob.editarPerfil) return 'perfil:' + p;
      return p ? 'lobby:' + p : 'entrada';
    },
    ir(l) {
      if (!l) { fechar(); return; }
      if (l.startsWith('sala:')) { if (S.sess) abrir(l.slice(5)); return; }
      // entrada, sessões e perfil: a lista (a sessão atual, se tiver, continua ligada por baixo)
      if (!S.aberto || (S.sess && !S.verLobby)) irLobby();
      const papel = l === 'entrada' ? null : l.slice(l.indexOf(':') + 1) || null;
      S.lob.editarPerfil = l.startsWith('perfil:');
      if ((S.lob.papel || null) !== papel) trocarPapel(papel); else atualizarLobby();
    },
  };

