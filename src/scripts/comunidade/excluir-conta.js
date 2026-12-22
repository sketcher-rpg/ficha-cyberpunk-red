  // ===================== EXCLUIR CONTA (LGPD, art. 18) =====================
  // Apaga o que é da pessoa no banco e depois a conta do login. Mestre: as sessões dele vão junto, com tudo
  // dentro. Player: a ficha, a conversa, a denúncia e o que ele escreveu nas sessões em que entrou. A ficha e
  // as anotações deste aparelho continuam (não são da conta; o backup e o "Limpar ficha" cuidam delas).
  // Cada passo é "tenta e segue": um documento que já não existe ou sem permissão não trava o resto.
  const COLS_MESTRE = ['conteudo', 'locais', 'npcs', 'pistas', 'missoes', 'reputacao', 'membros', 'livros', 'livrosPartes', 'pedidos'];
  const COLS_SALA = ['mural', 'quadro', 'chat', 'comentarios', 'descobertas', 'aceites', 'fichas', 'alertas', 'ataques', 'denuncias'];
  const COLS_RASCUNHO = ['rascunhos', 'fichasMestre', 'mestreEstado', 'convite'];
  async function apagarColecao(c, filtro) {
    let q = S.db.collection(c); if (filtro) q = q.where(filtro[0], '==', filtro[1]);
    let n = 0;
    try { const s = await q.get(); for (const d of s.docs) { try { await S.db.doc(c + '/' + d.id).delete(); n++; } catch { /* segue */ } } } catch { /* sem a coleção ou sem permissão */ }
    return n;
  }
  const apagarDoc = async (p) => { try { await S.db.doc(p).delete(); } catch { /* segue */ } };
  async function apagarConversa(sid, uid) {
    await apagarColecao(`sessoes/${sid}/conversas/${uid}/msgs`);
    await apagarDoc(`sessoes/${sid}/conversas/${uid}`);
  }
  async function apagarSessaoDoMestre(s) {
    const sid = s.id, me = S.me;
    let codigo = codigoDe(s);
    if (!codigo) try { const c = await conviteRef(sid).get(); codigo = c.exists && c.data().codigo; } catch { /* segue */ }
    await salaAoVivo.apagarSala(sid); // antes do Firestore: o servidor confere lá que a sessão é dele
    for (const c of COLS_SALA) await apagarColecao(`sessoes/${sid}/${c}`);
    try { const cv = await S.db.collection(`sessoes/${sid}/conversas`).get(); for (const d of cv.docs) await apagarConversa(sid, d.id); } catch { /* segue */ }
    for (const c of COLS_MESTRE) await apagarColecao(`mestres/${me}/sessoes/${sid}/${c}`);
    for (const c of COLS_RASCUNHO) await apagarColecao(`data/users/${me}/s-${sid}/${c}`);
    if (codigo) await apagarDoc('convites/' + codigo);
    await apagarDoc('sessoes/' + sid);
    await apagarDoc(`mestres/${me}/sessoes/${sid}`);
  }
  async function apagarRastrosDoPlayer(gm, sid) {
    const me = S.me;
    await salaAoVivo.apagarMeus(sid);
    await apagarDoc(`sessoes/${sid}/fichas/${me}`);
    await apagarDoc(`sessoes/${sid}/denuncias/${me}`);
    await apagarConversa(sid, me);
    for (const c of ['mural', 'quadro', 'chat', 'comentarios', 'descobertas', 'aceites']) await apagarColecao(`sessoes/${sid}/${c}`, ['autor', me]);
    await apagarDoc(`mestres/${gm}/sessoes/${sid}/pedidos/${me}`);
  }
  async function excluirConta() {
    if (!S.me || !window.__cmExcluirConta) return;
    const mestre = (S.lob.minhas || []).length;
    const ok = await confirmar(`Excluir a sua conta do Sketcher? Isso apaga o seu perfil, a sua foto, o que você escreveu nas sessões e a sua conta.${mestre ? `\n\nVocê é mestre de ${mestre} sessão${mestre === 1 ? '' : 'ões'}: elas também serão apagadas, com tudo dentro.` : ''}\n\nNão tem volta. A ficha e as anotações deste aparelho continuam aqui.`, 'Excluir conta');
    if (!ok) return;
    // conta de e-mail confirma com a senha; a do Google, na janela do Google
    const deSenha = window.__cmConta && window.__cmConta.provedor === 'senha';
    let senha = null;
    if (deSenha) { senha = await pedirTexto('Pra confirmar, digite a senha da sua conta.', { tipo: 'password', sim: 'Excluir', auto: 'current-password' }); if (!senha) return; }
    else if (!(await confirmar('Tem certeza? O Google vai pedir pra você confirmar a conta antes.', 'Sim, excluir'))) return;
    try { await window.__cmReautenticar(senha); } catch { toast('Conta', deSenha ? 'A senha não confere. Nada foi apagado.' : 'Não deu pra confirmar a conta. Nada foi apagado.'); return; }
    toast('Conta', 'Apagando os seus dados… não feche a página.');
    const me = S.me, salaAtual = S.sess && !mestreDeVerdade() ? { id: S.sess.id, gm: S.sess.gm } : null;
    await arquivos.apagarMeus(); // imagens e livros enviados ao servidor da sala
    // a ficha para de ir pras sessões antes de apagar (ela se reenvia sozinha quando some do banco)
    if (S.sess) sairSala(); else sairRemota(true);
    S.lob.papel = null; sincFichas();
    for (const s of (S.lob.minhas || [])) await apagarSessaoDoMestre(s);
    // sessões em que entrou como player: a lista particular (pedidos/{eu}), a da tela e a sala aberta agora
    const itens = { ...(S.lob.meusPedidos || {}) };
    try { const pd = await S.db.doc('pedidos/' + me).get(); if (pd.exists) Object.assign(itens, pd.data().itens || {}); } catch { /* segue */ }
    if (salaAtual) itens[salaAtual.id] = { ...(itens[salaAtual.id] || {}), gm: salaAtual.gm };
    for (const [sid, it] of Object.entries(itens)) if (it && it.gm) await apagarRastrosDoPlayer(it.gm, sid);
    // um envio da ficha que já estava a caminho chega depois: apaga de novo no fim
    await new Promise((r) => setTimeout(r, 800));
    for (const sid of Object.keys(itens)) await apagarDoc(`sessoes/${sid}/fichas/${me}`);
    await apagarColecao(`data/users/${me}`);
    await apagarDoc('pedidos/' + me);
    await apagarDoc('perfis/' + me);
    await apagarDoc('usuarios/' + me);
    try { for (const k of Object.keys(localStorage)) if (k.startsWith('cpr-com')) localStorage.removeItem(k); } catch { /* ok */ }
    try { sessionStorage.setItem('sk-conta-excluida', '1'); } catch { /* ok */ }
    try { await window.__cmExcluirConta(); } catch { toast('Conta', 'Os dados foram apagados, mas o login não. Saia, entre de novo e tente outra vez.'); return; }
    location.reload();
  }
  // depois de recarregar, avisa que deu certo
  try { if (sessionStorage.getItem('sk-conta-excluida') === '1') { sessionStorage.removeItem('sk-conta-excluida'); setTimeout(() => toast('Conta', 'Sua conta e os seus dados foram excluídos.'), 1200); } } catch { /* ok */ }
