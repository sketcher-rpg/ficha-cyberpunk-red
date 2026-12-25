  // ---------- painel e menu ----------
  const painel = h('section', { id: 'comu', hidden: true, 'aria-label': 'Comunidade' });
  const appBtn = h('button', { type: 'button', class: 'cm-app', 'aria-label': 'Menu principal', title: 'Menu principal', onclick: () => openMenu(true) }, icone('menu', 'so'), h('b', { class: 'cm-dot', 'data-total': '' }));
  const papel = h('span', { class: 'cm-papel' });
  const titulo = h('div', { class: 'cm-tit' }, h('small', { text: 'Comunidade' }), h('span', { class: 'cm-cidade', text: 'Cidade' }));
  // a barra de abas tem dois lados: o da mesa (História, NPCs…) e o do mestre (as ferramentas). O interruptor Mestre,
  // no fim da barra, troca um pelo outro; ligado = a seção Ferramentas aberta.
  const FERR_ABAS = [['fichas', 'Fichas'], ['combate', 'Combate'], ['geradores', 'Geradores', true], ['netrun', 'Netrun', true]];
  const interruptor = h('button', { type: 'button', class: 'cm-interruptor', role: 'switch', 'aria-checked': 'false', 'data-sec': 'ferramentas', title: 'Ferramentas do mestre',
    onclick: () => { if (S.sec === 'ferramentas' && S.aberto) abrir(S.secMesa || 'historia'); else abrir('ferramentas'); } },
  h('span', { class: 'cm-int-rot', text: 'Mestre' }), h('span', { class: 'cm-int-trilho', 'aria-hidden': 'true' }, h('span', { class: 'cm-int-bola' })), h('b', { class: 'cm-n', 'data-n': 'ferramentas' }));
  const tabs = h('nav', { class: 'cm-tabs', role: 'tablist', 'aria-label': 'Seções da comunidade' },
    SECS.filter(([k]) => k !== 'ferramentas').map(([k, n]) => h('button', { type: 'button', class: 'cm-tab', role: 'tab', 'data-sec': k, onclick: () => abrir(k) }, n, h('b', { class: 'cm-n', 'data-n': k }))),
    FERR_ABAS.map(([k, n, cpr]) => h('button', { type: 'button', class: 'cm-tab cm-tab-mestre', role: 'tab', 'data-ferr': k, 'data-cpr': cpr ? '1' : null, hidden: true, onclick: () => { S.ferrVer = k; abrir('ferramentas'); } }, n)),
    h('button', { type: 'button', class: 'cm-tab cm-tab-mestre cm-tab-como', 'data-ferr': 'como', hidden: true, onclick: () => verComoPlayer(true) }, 'Ver como player'),
    h('span', { class: 'cm-tabs-fim' }), interruptor);
  // embaixo das abas: no combate, Voltar no lugar delas e a ordem de jogada recolhida (ordem-lado.js)
  const voltarVez = h('button', { type: 'button', class: 'cm-vez-volta', onclick: () => sairDoCombate() }, icone('anterior'), h('span', { text: 'Voltar' }));
  const botaoVez = h('button', { type: 'button', class: 'cm-vez-bt', onclick: () => abrirListaOrdem() });
  const faixaVez = h('div', { class: 'cm-vezbarra', hidden: true }, voltarVez, h('span', { style: 'flex:1' }), botaoVez);
  // Resumo (PC): as outras seções da sala, num painel à direita que empurra a tela, só quando a pessoa pede. No combate não tem
  const resumoBt = h('button', { type: 'button', class: 'cm-resumo-bt', hidden: true, 'aria-expanded': 'false', onclick: () => alternarResumo() }, icone('anterior'), h('span', { text: 'Resumo' }));
  const naMesa = h('span', { class: 'cm-leit' }, h('small', { text: 'Na mesa' }), h('b'));
  function alternarResumo(v = !S.resumo) {
    S.resumo = v && !!S.sess && !noLobby();
    pintarResumo();
    if (S.resumo && S.ui.lado) { pintarLado(); const x = S.ui.lado.querySelector('.cm-lado-x'); if (x) x.focus({ preventScroll: true }); }
  }
  function pintarResumo() {
    const da = !!S.sess && !noLobby() && !emCombate(), on = da && !!S.resumo;
    resumoBt.hidden = !da;
    painel.style.setProperty('--cm-topo', painel.querySelector('.cm-top').offsetHeight + 'px');
    painel.classList.toggle('cm-com-resumo', on);
    resumoBt.setAttribute('aria-expanded', String(on));
  }
  // onde o botão mora: 'borda' (puxador na beirada direita, onde o painel abre) ou 'titulo' (ao lado do nome da tela)
  function porResumo(principal) {
    const tit = S.resumoLugar === 'titulo' && principal.querySelector('.cm-h h2');
    if (tit) tit.after(resumoBt); else principal.parentElement.append(h('div', { class: 'cm-resumo-alca' }, resumoBt));
    pintarResumo();
  }
  aoEsc(55, () => { if (!S.resumo) return false; alternarResumo(false); resumoBt.focus(); return true; });
  // quando as abas não cabem, a beirada com mais abas escondidas fica esmaecida (barra.css)
  function beiradaAbas() {
    const sobra = tabs.scrollWidth - tabs.clientWidth;
    tabs.style.setProperty('--cm-int', interruptor.getBoundingClientRect().width + 'px');
    tabs.classList.toggle('cm-mais-e', tabs.scrollLeft > 4);
    tabs.classList.toggle('cm-mais-d', tabs.scrollLeft < sobra - 4);
  }
  tabs.addEventListener('scroll', beiradaAbas, { passive: true });
  // a tela girou, ou uma aba mudou de tamanho (o número de novidades)
  if (window.ResizeObserver) { const ro = new ResizeObserver(beiradaAbas); ro.observe(tabs); for (const t of tabs.children) ro.observe(t); }
  let abaMarcada = null;
  // qual lado da barra aparece e qual aba fica marcada
  function pintarAbas() {
    const ferr = S.sec === 'ferramentas' && S.mestre;
    if (ferr && S.ferrVer !== 'combate') S.ferrAntes = S.ferrVer;
    tabs.hidden = noLobby() || emCombate(); // no combate as abas dão lugar ao Voltar
    const ver = FERR_ABAS.some(([k, , cpr]) => k === S.ferrVer && (!cpr || SISTEMA.geradores)) ? S.ferrVer : 'fichas';
    interruptor.hidden = !S.mestre;
    interruptor.setAttribute('aria-checked', String(ferr)); interruptor.classList.toggle('on', ferr);
    tabs.classList.toggle('cm-tabs-mestre', ferr);
    let marcada = null;
    tabs.querySelectorAll('.cm-tab').forEach((t) => {
      const k = t.dataset.sec, f = t.dataset.ferr;
      const on = f ? (ferr && f === ver) : (!ferr && k === S.sec);
      t.hidden = f ? (!ferr || (t.dataset.cpr && !SISTEMA.geradores)) : ferr;
      t.classList.toggle('on', on); if (t.getAttribute('role') === 'tab') t.setAttribute('aria-selected', on);
      if (on) marcada = t;
    });
    beiradaAbas();
    if (!S.aberto || tabs.hidden) abaMarcada = null; // barra fora da tela perde a rolagem: na volta, leva de novo até a aba
    // a aba que acabou de abrir vai pro meio (as vizinhas aparecem); quem rolou a barra com o dedo não é puxado de volta
    else if (marcada && marcada !== abaMarcada) { abaMarcada = marcada; marcada.scrollIntoView({ block: 'nearest', inline: 'center' }); }
  }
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
  // na entrada da Comunidade (PC) a conta sai da barra de cima e fica no alto da coluna da direita
  const contaBtnE = novaConta(); contaBtnE.classList.add('cm-conta-entrada');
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
  painel.append(h('header', { class: 'cm-top' }, h('div', { class: 'cm-bar' }, appBtn, titulo, h('span', { style: 'flex:1' }), naMesa, sinoBtn, contaBtn), tabs, faixaVez), barraComo, avisoLento, corpo);
  const fecharPops = () => { if (!sinoPainel.hidden) alternarSino(false); if (!contaPainel.hidden) alternarConta(false); };
  document.addEventListener('click', fecharPops);
  aoEsc(60, () => { if (sinoPainel.hidden && contaPainel.hidden) return false; fecharPops(); return true; });
  addEventListener('resize', fecharPops);

  function abrir(sec) {
    if (sec && sec !== S.sec) { S.npcAberto = null; S.chatNpc = null; fecharThread(); S.perfilAberto = null; }
    if (sec === 'mural' || sec === 'mapa') sec = 'historia'; // nomes de antes (links e avisos guardados)
    if (sec === 'pistas') sec = 'chat'; // as Pistas deram lugar ao Chat da mesa
    if (S.resumo) alternarResumo(false);
    S.sec = (sec && SECOES[sec] && NOME_SEC[sec]) ? sec : (SECOES[S.sec] && NOME_SEC[S.sec] ? S.sec : 'historia');
    if (S.sec === 'ferramentas' && !S.mestre) S.sec = 'historia';
    if (S.sec !== 'ferramentas') S.secMesa = S.sec;
    S.aberto = true; S.verLobby = false; S.lob.entrada = false;
    if (S.sess) S.lob.fichas = false; // entrou na sala: saiu da página Fichas
    painel.hidden = false; marca.hidden = !(S.sess && !S.mestre && !marca.hidden);
    document.body.classList.add('comu-on');
    if (typeof openMenu === 'function') openMenu(false);
    pintarAbas();
    montar();
    marcarMenu();
    porAvisos();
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
    S.aberto = false; painel.hidden = true; abaMarcada = null; document.body.classList.remove('comu-on'); fecharThread();
    alternarSino(false);
    marcarMenu();
    pintarMarca();
    porAvisos();
    window.dispatchEvent(new Event('cm-fechou')); // a página da ficha ficou visível agora
  }
  // escolher o RPG (Começar, na tela inicial) cai sempre na entrada (Entrar como, Fichas, Continuar e Suas sessões), nunca
  // direto em Player, Mestre, sala ou ficha. Só a tela muda: a sessão aberta e o papel continuam por baixo (sem o papel,
  // a ficha do player pararia de ir pro mestre), e a ficha que estava aberta termina de salvar
  function irEntrada() {
    if (window.__comuLugar.atual() === 'entrada') return;
    salvarPendente();
    sairRemota(true);
    sairGuardada(true);
    S.lob.editarPerfil = false;
    irLobby(true);
  }
  addEventListener('sk-rpg-escolhido', irEntrada);
  window.__comuAbrir = abrir;
  window.__comuEstado = S;
  // pro voltar do aparelho (nucleo/voltar.js): onde a pessoa está na Comunidade e como voltar pra lá
  window.__comuLugar = {
    atual() {
      if (!S.aberto) return null;
      if (S.sess && !S.verLobby) return 'sala:' + S.sec;
      const p = papelVisto() || '';
      if (S.lob.fichas) return 'fichas';
      if (S.me && S.lob.editarPerfil) return 'perfil:' + p;
      return p ? 'lobby:' + p : 'entrada';
    },
    ir(l) {
      if (!l) { fechar(); return; }
      if (l.startsWith('sala:')) { if (S.sess) abrir(l.slice(5)); return; }
      // entrada, sessões e perfil: a lista (a sessão atual, se tiver, continua ligada por baixo)
      if (l === 'entrada') { irEntrada(); return; }
      if (!S.aberto || (S.sess && !S.verLobby)) irLobby();
      if (l === 'fichas') { voltarPraFichas(); return; }
      S.lob.fichas = S.lob.entrada = false;
      const papel = l.slice(l.indexOf(':') + 1) || null;
      S.lob.editarPerfil = l.startsWith('perfil:');
      if ((S.lob.papel || null) !== papel) trocarPapel(papel); else { atualizarLobby(); pintarTopo(); }
    },
  };

