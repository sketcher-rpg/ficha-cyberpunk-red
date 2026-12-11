  // ===================== ACESSO DE MESTRE =====================
  // Criar e abrir sessões como mestre é uma permissão da conta: quem tem acesso tem o documento chaves/{uid},
  // e é ele que o servidor confere (mestreOk() no firestore.rules). Ninguém cria esse documento pelo site:
  // o responsável libera a conta no console do Firebase (docs/FIREBASE.md). Quando vier a compra, quem cria
  // é o servidor do pagamento; o resto do site não muda. Não existe mais senha da equipe.
  // S.lob.acessoMestre: true / false, ou undefined enquanto confere.
  async function conferirAcessoMestre() {
    if (!S.me || !S.db) return;
    // a conta do responsável é mestre sempre, mesmo sem o documento (as regras e o servidor da sala conferem igual)
    const dono = ['matheus95533@gmail.com'].includes(((window.__cmConta || {}).email || '').toLowerCase());
    try { const d = dono ? null : await S.db.doc('chaves/' + S.me).get(); S.lob.acessoMestre = dono || !!d.exists; } catch { S.lob.acessoMestre = false; }
    if (S.aberto && noLobby()) atualizarLobby();
  }
  function telaAcessoMestre() {
    const topo = h('div', { class: 'cm-h' }, h('h2', { text: 'Mestre' }), btn('Trocar perfil', () => trocarPapel(null), 'cm-mini'));
    if (S.lob.acessoMestre === undefined) return [topo, h('div', { class: 'cm-vazio', text: 'Conferindo…' })];
    const msg = h('div', { class: 'cm-sub' });
    const conferir = async () => {
      bt.disabled = true; msg.className = 'cm-sub'; msg.textContent = 'Conferindo…';
      S.lob.acessoMestre = undefined; await conferirAcessoMestre();
      if (S.lob.acessoMestre === true) { toast('Mestre', 'Acesso de mestre liberado nesta conta.'); atualizarLobby(); return; }
      toast('Mestre', 'Esta conta ainda não foi liberada.'); atualizarLobby();
    };
    const bt = btn('Já liberaram: conferir de novo', conferir, 'cm-pri');
    const codigo = String(S.me || '');
    return [topo, h('div', { class: 'cm-caixa cm-login cm-acesso' }, h('div', { class: 'cm-faixa', text: 'Acesso de mestre' }),
      h('div', { class: 'cm-txt', text: 'Esta conta ainda não tem acesso de mestre. Com ele você cria e abre sessões. O acesso é liberado pelo responsável pelo Sketcher: mande pra ele o código da sua conta.' }),
      h('div', { class: 'cm-codigo cm-acesso-cod' }, h('span', { text: codigo }), btn('Copiar código', () => copiar(codigo, 'Código da conta copiado.'), 'cm-mini')),
      h('div', { class: 'cm-row' }, bt), msg)];
  }


