  // ---------- livros da mesa: o mestre envia o PDF pra sessão; só quem está nela consegue baixar ----------
  // Com o servidor da sala ligado, o PDF fica nele (arquivos.js) e a lista dos livros também; senão, no Firestore.
  const PARTE = 600000; // bytes por pedaço (cada documento do banco aceita até 1 MB)
  const paraB64 = (u8) => { let t = ''; for (let i = 0; i < u8.length; i += 0x8000) t += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(t); };
  const deB64 = (s) => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
  function avisarLivros() {
    window.__cmLivrosLista = S.sess ? (S.d.livrosMesa || []).map((l) => ({ ...l, gm: S.sess.gm, sid: S.sess.id })) : (window.__cmLivrosLista || []);
    dispatchEvent(new Event('livros-mesa'));
    levarLivrosAntigos();
  }
  window.__cmLivros = {
    sala: () => (S.sess ? { gm: S.sess.gm, sid: S.sess.id, mestre: S.mestre, nome: S.sess.nome || 'Sessão' } : null),
    // { usado, limite } dos livros do mestre no servidor; null pra player ou sem o servidor da sala
    espaco: async () => (S.sess && S.mestre && arquivos.ligado() ? arquivos.espaco() : null),
    // antes de escolher de novo (logo depois de abrir o site), vale o papel da última vez
    papel: () => S.lob.papel || S.lob.ultimo || null,
    async enviar(meta, bytes, prog) {
      if (!S.sess || !S.mestre) throw { code: 'invalid_argument' };
      // com o servidor da sala ligado, o PDF vai pra ele (arquivos.js) e a lista da mesa guarda o id
      if (arquivos.ligado()) {
        const arquivo = await arquivos.enviar(bytes, 'application/pdf', S.sess.id, prog, meta.id);
        await dok('livros', meta.id).set({ nome: meta.nome, paginas: meta.paginas, dim: meta.dim, arquivo, tamanho: bytes.byteLength, autor: S.me, ts: agora() });
        return;
      }
      const u8 = new Uint8Array(bytes), n = Math.ceil(u8.length / PARTE);
      for (let i = 0; i < n; i++) {
        await dok('livrosPartes', `${meta.id}~${i}`).set({ livro: meta.id, i, d: paraB64(u8.subarray(i * PARTE, (i + 1) * PARTE)) });
        if (prog) prog((i + 1) / n);
      }
      await dok('livros', meta.id).set({ nome: meta.nome, paginas: meta.paginas, dim: meta.dim, partes: n, tamanho: u8.length, autor: S.me, ts: agora() });
    },
    async baixar(m, prog) {
      if (m.arquivo) return arquivos.baixar(m.arquivo, m.sid, prog);
      return baixarAntigo(m, prog);
    },
    async tirar(id) {
      if (!S.sess || !S.mestre) throw { code: 'invalid_argument' };
      const l = (S.d.livrosMesa || []).find((x) => x.id === id);
      await dok('livros', id).delete();
      if (l && l.arquivo) { const sid = S.sess.id, soltar = () => arquivos.soltar(l.arquivo, sid, id); await soltar().catch(soltar).catch(() => {}); return; }
      for (let i = 0; i < ((l && l.partes) || 0); i++) await dok('livrosPartes', `${id}~${i}`).delete();
    },
  };
  // livro enviado antes do servidor da sala: em pedaços no Firestore (livrosPartes)
  async function baixarAntigo(m, prog) {
    const base = `mestres/${m.gm}/sessoes/${m.sid}/livrosPartes/`;
    const out = new Uint8Array(m.tamanho);
    let pos = 0;
    for (let i = 0; i < m.partes; i++) {
      const s = await S.db.doc(base + `${m.id}~${i}`).get();
      if (!s.exists) throw new Error('parte faltando');
      const u = deB64(s.data().d); out.set(u, pos); pos += u.length;
      if (prog) prog((i + 1) / m.partes);
    }
    return out.buffer;
  }
  // o mestre abre a sala com livros ainda no Firestore: leva cada um pro servidor (uma vez; os pedaços antigos
  // continuam no Firestore até serem apagados de propósito)
  const levando = new Set();
  async function levarLivrosAntigos() {
    if (!S.sess || !S.mestre || !arquivos.ligado()) return;
    for (const l of (S.d.livrosMesa || []).filter((x) => !x.arquivo && x.partes && x.tamanho && !levando.has(x.id))) {
      levando.add(l.id);
      try {
        const bytes = await baixarAntigo({ ...l, gm: S.sess.gm, sid: S.sess.id });
        const arquivo = await arquivos.enviar(bytes, 'application/pdf', S.sess.id, null, l.id);
        await dok('livros', l.id).update({ arquivo });
        toast('Livros', `“${l.nome || 'Livro'}” foi pro servidor novo.`);
      } catch (e) { console.warn('livro antigo', l.id, e && (e.code || e.message));
        // não coube no limite do mestre: o livro segue no Firestore, e só tenta de novo ao abrir o site outra vez
        if (e && e.code === 'espaco_livros') toast('Livros', `“${l.nome || 'Livro'}” ficou no servidor antigo: seu espaço pra livros está cheio.`);
        else levando.delete(l.id);
      }
    }
  }
  const SALA_KEY = 'cpr-com-sala', PAPEL_KEY = 'cpr-com-papel', ULTIMA_KEY = 'cpr-com-ultima';
  function entrarSala(gm, sid, dados) {
    if (dados && deOutroSistema(dados)) { trocarPraSessao(gm, sid, dados); return; }
    sairGuardada(true);
    if (S.sess && S.sess.id === sid && S.sess.gm === gm) { S.verLobby = false; abrir(); return; }
    if (S.sess) sairSala();
    limparSala();
    S.sess = { ...(dados || {}), id: sid, gm };
    S.mestre = gm === S.me; S.comoPlayer = false;
    try { localStorage.setItem(SALA_KEY, JSON.stringify({ gm, sid })); localStorage.setItem(ULTIMA_KEY, JSON.stringify({ gm, sid, nome: (dados && dados.nome) || '', papel: gm === S.me ? 'mestre' : 'player', me: S.me, sistema: SISTEMA.id, ts: Date.now() })); } catch { /* ok */ }
    if (!S.assets) claude.use('assets').then((a) => { S.assets = a; }).catch(() => {});
    assinarSala();
    // o player entra e cai na ficha (a sala fica a um toque, pela Comunidade), e o mestre com ficha padrão nela também;
    // o mestre sem ela abre a sala em Perfis
    S.sec = 'perfil';
    if (S.mestre && !fxPadrao(sid)) abrir('perfil');
    else { liberarFicha(); irPraFicha(); porPadrao(); }
  }
  function sairSala() {
    S.verLobby = false;
    sairRemota(true);
    sairGuardada(true);
    limparSala();
    S.sess = null; S.mestre = false; S.comoPlayer = false;
    avisarCriacao();
    avisarLivros();
    try { localStorage.removeItem(SALA_KEY); } catch { /* ok */ }
  }
  // lista de sessões: dá pra olhar sem sair da sessão atual (ela continua ligada por baixo)
  function irLobby(entrada) { S.lob.fichas = false; S.lob.entrada = !!entrada; S.verLobby = !!S.sess; S.aberto = true; painel.hidden = false; document.body.classList.add('comu-on'); liberarFicha(); if (typeof openMenu === 'function') openMenu(false); pintarTopo(); montar(); marcarMenu(); corpo.scrollTop = 0; }
  function sairDaSala() { sairSala(); irLobby(); }
  function expulsar(msg) {
    if (!S.sess) return;
    sairSala(); if (msg) toast('Sessão', msg);
    if (S.aberto) montar();
  }

