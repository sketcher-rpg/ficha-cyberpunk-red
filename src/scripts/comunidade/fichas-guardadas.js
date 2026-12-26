  // ----- FICHAS GUARDADAS: cópias de ficha neste aparelho, fora de qualquer sessão (página Fichas, pagina-fichas.js) -----
  // Ficam numa chave própria (FX_KEY), separadas da ficha do aparelho que vai pras sessões (cpr-ficha-v1):
  // mexer numa cópia não muda a ficha das sessões, e o contrário também não. Nada disso vai pro servidor.
  // Abrir uma cópia usa o mesmo caminho da ficha que o mestre abre (window.__fichaRemota): o que se digita vai pra cópia.
  const FX_KEY = 'sk-fichas-guardadas-v1', FX_ABRIR = 'sk-abrir-guardada';
  // mestre: a cópia aberta é a ficha padrão, dentro de uma sessão em que a pessoa é mestre (porPadrao, mais embaixo)
  const FXG = { id: null, mestre: false };
  const fxVazia = (f) => !f || !Object.entries(f).some(([k, v]) => k !== '__layout' && v !== '' && v !== false && v != null);
  const fxId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const fxAgora = () => new Date().toISOString();
  function fxLer() {
    try {
      const l = JSON.parse(localStorage.getItem(FX_KEY) || 'null');
      return Array.isArray(l) ? l.filter((x) => x && typeof x.id === 'string' && x.dados && typeof x.dados === 'object' && SISTEMAS[x.sistema]) : null;
    } catch { return null; }
  }
  function fxGravar(l) {
    try { localStorage.setItem(FX_KEY, JSON.stringify(l)); } catch { throw new Error('Não coube no armazenamento deste navegador.'); }
  }
  // a lista; na primeira vez começa com uma cópia da ficha de cada RPG deste aparelho, pra pessoa já ver as que tem
  const fxDoAparelho = () => Object.keys(SISTEMAS).map((sis) => ({ sis, f: window.__backup.lerLocal(chaveDe(sis, 'ficha')) }))
    .filter(({ f }) => !fxVazia(f)).map(({ sis, f }) => ({ id: fxId(), sistema: sis, salvoEm: fxAgora(), dados: f }));
  function fichasGuardadas() {
    const l = fxLer();
    if (l) return l;
    const novas = fxDoAparelho();
    try { fxGravar(novas); } catch { /* sem espaço: mostra mesmo assim */ }
    return novas;
  }
  function fxAdicionar(sistema, dados) {
    const l = fichasGuardadas(), x = { id: fxId(), sistema, salvoEm: fxAgora(), dados: dados || {} };
    fxGravar([...l, x]);
    return x;
  }
  function fxAtualizar(id, dados) {
    const l = fichasGuardadas(), x = l.find((e) => e.id === id);
    if (!x) return;
    x.dados = dados || {}; x.salvoEm = fxAgora();
    fxGravar(l);
  }
  function fxApagar(...ids) {
    if (ids.includes(FXG.id)) sairGuardada(true);
    fxGravar(fichasGuardadas().filter((e) => !ids.includes(e.id)));
  }

  // ----- ficha padrão: a que abre sozinha nas sessões em que a pessoa é mestre -----
  // A pessoa escolhe em quais sessões (padraoEm: [ids], na própria cópia; cada sessão tem uma só): apagou a cópia, acabou a
  // padrão. Fica só neste aparelho e não vai pro servidor: os players não veem. Não mexe na ficha com que a pessoa joga como
  // player ("Usar nas sessões"). padrao: true é da primeira versão (valia em todas): continua valendo nas sessões sem uma
  // escolhida, até a pessoa escolher as sessões dela
  const fxPadraoNa = (l, sid, sis) => l.find((e) => e.sistema === sis && (e.padraoEm || []).includes(sid)) || l.find((e) => e.sistema === sis && e.padrao) || null;
  const fxPadrao = (sid) => fxPadraoNa(fxLer() || [], sid, SISTEMA.id);
  // vistas: as sessões que a pessoa tinha na lista ao escolher (as outras, como as encerradas, ficam como estavam)
  function fxEscolherPadrao(id, sids, vistas) {
    const l = fichasGuardadas(), x = l.find((e) => e.id === id);
    if (!x) return;
    x.padraoEm = [...(x.padraoEm || []).filter((s) => !vistas.includes(s)), ...sids];
    delete x.padrao;
    for (const e of l) if (e !== x && e.padraoEm) e.padraoEm = e.padraoEm.filter((s) => !sids.includes(s));
    for (const e of l) if (e.padraoEm && !e.padraoEm.length) delete e.padraoEm;
    fxGravar(l);
  }
  // O mestre, numa sessão e com a ficha na tela: sem a ficha de um player ou NPC aberta, entra a padrão no lugar da
  // escolha de fichas. Só troca a ficha, não a página em que a pessoa está
  function porPadrao() {
    if (!S.sess || !S.mestre || S.aberto || R.id || FXG.id) return;
    const x = fxPadrao(S.sess.id);
    if (!x) return;
    ligarGuardada(x, true);
    estadoFicha();
  }
  addEventListener('cm-fechou', porPadrao);

  // marca no canto enquanto uma cópia está aberta; clicar volta pra lista (a padrão do mestre: pra sala)
  const barraG = h('button', { type: 'button', class: 'cm-fx-marca', hidden: true, onclick: () => { if (FXG.mestre) abrir(); else voltarPraFichas(); } });
  document.body.append(barraG);
  function pintarGuardada(nome) {
    barraG.hidden = !FXG.id;
    barraG.title = FXG.mestre ? 'Voltar pra sala' : 'Voltar pra lista de fichas';
    if (FXG.id) rc(barraG, h('span', { class: 'cm-marca-tag', text: FXG.mestre ? '← Sala' : '← Fichas' }),
      h('span', { class: 'cm-marca-txt' }, h('small', { text: FXG.mestre ? 'Sua ficha padrão, só você vê' : 'Ficha guardada, fora das sessões' }), h('b', { text: nome || 'Sem nome' })));
  }
  // põe a cópia na tela: daqui em diante, o que se digita vai pra ela
  function ligarGuardada(x, mestre) {
    if (typeof saveTimer !== 'undefined') { clearTimeout(saveTimer); saveTimer = null; if (typeof save === 'function') save(); } // o que faltava salvar vai pra ficha do aparelho
    FXG.id = x.id; FXG.mestre = !!mestre;
    window.__fichaRemota = {
      salvou: (d) => {
        try { fxAtualizar(FXG.id, d); avisoCheio('a ficha guardada', null); } catch (e) { avisoCheio('a ficha guardada', true); return 'Não consegui salvar (armazenamento cheio?)'; }
        pintarGuardada(window.__backup.nomeDaFicha(d));
        return FXG.mestre ? 'Salvo na sua ficha padrão' : 'Salvo na ficha guardada';
      },
      sair: () => sairGuardada(true),
    };
    document.body.classList.add(mestre ? 'cm-padrao' : 'cm-guardada');
    rotularAbas();
    window.__fichaAplicar(x.dados);
    pintarGuardada(window.__backup.nomeDaFicha(x.dados));
    const st = document.getElementById('savestatus');
    if (st) st.textContent = mestre ? 'Sua ficha padrão: o que você muda fica nela, e os players não veem' : 'Ficha guardada: o que você muda fica só nesta cópia';
  }
  function abrirGuardada(id) {
    const x = fichasGuardadas().find((e) => e.id === id);
    if (!x) return;
    if (x.sistema !== SISTEMA.id) { try { sessionStorage.setItem(FX_ABRIR, id); } catch { /* ok */ } trocarSistema(x.sistema); return; }
    // fora de tudo: sem ficha de player aberta, sem sessão ligada por baixo e sem papel de mestre (que cobre a ficha)
    sairRemota(true);
    if (S.sess) sairSala();
    if (S.lob.papel) trocarPapel(null);
    sairGuardada(true);
    ligarGuardada(x);
    S.lob.fichas = false;
    fechar();
    showPage(0);
    pintarConta(); // o botão da conta deixa de mostrar a sessão de onde saiu
  }
  function sairGuardada(restaurar) {
    if (!FXG.id) return;
    if (typeof saveTimer !== 'undefined') { clearTimeout(saveTimer); saveTimer = null; if (typeof save === 'function') save(); } // termina de salvar na cópia
    const mestre = FXG.mestre;
    FXG.id = null; FXG.mestre = false;
    window.__fichaRemota = null;
    avisoCheio('a ficha guardada', null); // a cópia fechou: o aviso dela não vale mais
    document.body.classList.remove('cm-guardada', 'cm-padrao');
    rotularAbas();
    if (restaurar !== false && window.__fichaVoltarLocal) window.__fichaVoltarLocal();
    pintarGuardada();
    if (mestre) estadoFicha(); // sem ela, a tela volta pra escolha de fichas
  }
  // vai pra página Fichas de onde a pessoa estiver. Numa sessão, ela continua ligada por baixo e o papel fica como está
  // (sem ele a ficha do player pararia de ir pro mestre). A ficha que o mestre tem aberta termina de salvar e fecha:
  // aberta, "Usar nas sessões" escreveria por cima dela.
  function voltarPraFichas() {
    salvarPendente();
    sairRemota(true);
    sairGuardada(true);
    if (!S.aberto || (S.sess && !S.verLobby)) irLobby();
    S.lob.editarPerfil = false;
    irFichas(true);
  }
  // ----- entre a lista e as sessões -----
  // Como player, a pessoa tem UMA ficha por RPG neste aparelho, e é ela que vai pra todas as sessões em que joga
  // (fichas-players.js). "Usar nas sessões" põe uma ficha guardada no lugar dela; a que estava sai pra lista.
  async function usarNasSessoes(x) {
    const B = window.__backup;
    const atual = B.montarBackup(x.sistema).ficha;
    const nomeX = B.nomeDaFicha(x.dados) || 'sem nome', nomeA = B.nomeDaFicha(atual) || 'sem nome';
    const msg = fxVazia(atual)
      ? `Usar “${nomeX}” como sua ficha nas sessões? O mestre de cada sessão em que você joga vai ver ela quando você entrar.`
      : `Usar “${nomeX}” como sua ficha nas sessões? Ela entra no lugar de “${nomeA}”, que fica guardada aqui na lista. O mestre de cada sessão em que você joga vai ver a nova quando você entrar.`;
    if (!(await confirmar(msg, 'Usar', 'Cancelar'))) return null;
    sairGuardada(true);
    if (typeof saveTimer !== 'undefined') { clearTimeout(saveTimer); saveTimer = null; }
    const k = chaveDe(x.sistema, 'ficha'), antes = localStorage.getItem(k);
    const l = fichasGuardadas();
    const nova = fxVazia(atual) ? l : [...l, { id: fxId(), sistema: x.sistema, salvoEm: fxAgora(), dados: atual }];
    try { localStorage.setItem(k, JSON.stringify(x.dados)); fxGravar(nova); } catch (e) {
      try { if (antes === null) localStorage.removeItem(k); else localStorage.setItem(k, antes); } catch { /* ok */ }
      throw new Error('Não coube no armazenamento deste navegador. Nada foi trocado.');
    }
    if (x.sistema === SISTEMA.id && window.__fichaVoltarLocal) window.__fichaVoltarLocal();
    if (window.__fichaSalvouLocal) window.__fichaSalvouLocal(); // já em sessão como player: manda agora
    return nomeX;
  }
  // as sessões em que a pessoa joga como player (a ficha dela fica lá)
  const sessoesDePlayer = () => (S.me && S.db ? minhasSessoes().filter((x) => x.p === 'player') : []);
  // copia pra lista a ficha que a pessoa tem numa sessão (como está no servidor, também de outro aparelho)
  async function trazerDaSessao(x) {
    const r = await naSessao(x.sid, 'fichas').doc(S.me).get();
    const d = r && r.exists ? (r.data() || {}).dados : null;
    if (fxVazia(d)) return null;
    const sis = sistemaDe(x.dados);
    const b = window.__backup.lerBackup(JSON.stringify({ app: 'cpr-ficha', sistema: sis, ficha: d })); // limpa como um arquivo de fora
    fxAdicionar(b.sistema, b.ficha);
    return window.__backup.nomeDaFicha(b.ficha) || 'A ficha';
  }
  // a cópia era de outro RPG: o site trocou de RPG e abre ela agora
  setTimeout(() => {
    let id = null;
    try { id = sessionStorage.getItem(FX_ABRIR); sessionStorage.removeItem(FX_ABRIR); } catch { /* ok */ }
    if (id) abrirGuardada(id);
  }, 800);
