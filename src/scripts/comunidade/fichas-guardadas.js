  // ----- FICHAS GUARDADAS: cópias de ficha neste aparelho, fora de qualquer sessão (página Fichas, lobby.js) -----
  // Ficam numa chave própria (FX_KEY), separadas da ficha do aparelho que vai pras sessões (cpr-ficha-v1):
  // mexer numa cópia não muda a ficha das sessões, e o contrário também não. Nada disso vai pro servidor.
  // Abrir uma cópia usa o mesmo caminho da ficha que o mestre abre (window.__fichaRemota): o que se digita vai pra cópia.
  const FX_KEY = 'sk-fichas-guardadas-v1', FX_ABRIR = 'sk-abrir-guardada';
  const FXG = { id: null };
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
  function fichasGuardadas() {
    const l = fxLer();
    if (l) return l;
    const novas = Object.keys(SISTEMAS).map((sis) => ({ sis, f: window.__backup.lerLocal(chaveDe(sis, 'ficha')) }))
      .filter(({ f }) => !fxVazia(f)).map(({ sis, f }) => ({ id: fxId(), sistema: sis, salvoEm: fxAgora(), dados: f }));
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
  function fxApagar(id) {
    if (FXG.id === id) sairGuardada(true);
    fxGravar(fichasGuardadas().filter((e) => e.id !== id));
  }

  // marca no canto enquanto uma cópia está aberta; clicar volta pra lista
  const barraG = h('button', { type: 'button', class: 'cm-fx-marca', hidden: true, title: 'Voltar pra lista de fichas', onclick: () => voltarPraFichas() });
  document.body.append(barraG);
  function pintarGuardada(nome) {
    barraG.hidden = !FXG.id;
    if (FXG.id) rc(barraG, h('span', { class: 'cm-marca-tag', text: '← Fichas' }),
      h('span', { class: 'cm-marca-txt' }, h('small', { text: 'Ficha guardada, fora das sessões' }), h('b', { text: nome || 'Sem nome' })));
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
    if (typeof saveTimer !== 'undefined') { clearTimeout(saveTimer); if (typeof save === 'function') save(); } // o que faltava salvar vai pra ficha do aparelho
    FXG.id = id;
    window.__fichaRemota = {
      salvou: (d) => {
        try { fxAtualizar(FXG.id, d); } catch (e) { return 'Não consegui salvar (armazenamento cheio?)'; }
        pintarGuardada(window.__backup.nomeDaFicha(d));
        return 'Salvo na ficha guardada';
      },
      sair: () => sairGuardada(true),
    };
    document.body.classList.add('cm-guardada');
    window.__fichaAplicar(x.dados);
    S.lob.fichas = false;
    fechar();
    showPage(0);
    pintarGuardada(window.__backup.nomeDaFicha(x.dados));
    pintarConta(); // o botão da conta deixa de mostrar a sessão de onde saiu
    const st = document.getElementById('savestatus');
    if (st) st.textContent = 'Ficha guardada: o que você muda fica só nesta cópia';
  }
  function sairGuardada(restaurar) {
    if (!FXG.id) return;
    if (typeof saveTimer !== 'undefined') { clearTimeout(saveTimer); if (typeof save === 'function') save(); } // termina de salvar na cópia
    FXG.id = null;
    window.__fichaRemota = null;
    document.body.classList.remove('cm-guardada');
    if (restaurar !== false && window.__fichaVoltarLocal) window.__fichaVoltarLocal();
    pintarGuardada();
  }
  function voltarPraFichas() {
    sairGuardada(true);
    if (!S.aberto) irLobby();
    irFichas(true);
  }
  // a cópia era de outro RPG: o site trocou de RPG e abre ela agora
  setTimeout(() => {
    let id = null;
    try { id = sessionStorage.getItem(FX_ABRIR); sessionStorage.removeItem(FX_ABRIR); } catch { /* ok */ }
    if (id) abrirGuardada(id);
  }, 800);
