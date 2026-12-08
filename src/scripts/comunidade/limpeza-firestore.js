  // ---------- limpeza do Firestore: o que já foi pro servidor da sala sai do banco ----------
  // O site do mestre faz, uma vez por sessão, quando abre a sala e o servidor confirma que já trouxe tudo do Firestore.
  // Sai: mensagens antigas do chat, quadro e fundo, cópia das fichas, alertas, ataques, fichas e estado do mestre, e a
  // lista e os pedaços dos livros da mesa. Só sai o que está no servidor (o chat, que só mostrava as 100 últimas, sai
  // inteiro); livro que ainda não foi pro servidor fica. O conteúdo do mestre (cidade, lugares, NPCs, missões) fica
  // no Firestore por enquanto. A marca de "feito" fica no servidor (mestreEstado/limpeza).
  const LIMPEZA_V = 1;
  async function limparFirestoreAntigo(sid, tent = 0) {
    if (!S.sess || S.sess.id !== sid || !S.mestre || !salaAoVivo.ativo()) return;
    const imp = salaAoVivo.importados();
    const pronto = imp && imp.chat && imp.quadro && imp.docs && ['quadro', 'fichas', 'fichasM', 'ataques', 'livros'].every((k) => S.carregou.has(k));
    if (!pronto) { if (tent < 8) setTimeout(() => limparFirestoreAntigo(sid, tent + 1), 5000); return; }
    let marca;
    try { marca = await dok('mestreEstado', 'limpeza').get(); } catch { return; }
    if (marca.exists && (marca.data().versao || 0) >= LIMPEZA_V) return;
    const gm = S.sess.gm, naSessao = `sessoes/${sid}/`, doMestre = `mestres/${gm}/sessoes/${sid}/`, priv = `data/users/${S.me}/s-${sid}/`;
    let n = 0;
    const apagar1 = async (caminho) => { try { await S.db.doc(caminho).delete(); n++; } catch { /* segue */ } };
    const apagarDe = async (caminho, fica = () => false) => {
      let s; try { s = await S.db.collection(caminho).get(); } catch { return []; }
      for (const d of s.docs) if (!fica(d)) await apagar1(caminho + '/' + d.id);
      return s.docs;
    };
    const ids = (l) => new Set((l || []).map((x) => x.id));
    const noQuadro = ids(S.d.quadro), nasFichas = ids(S.d.fichas), doMestreF = ids(S.d.fichasM), nosAtaques = ids(S.d.ataques);
    await apagarDe(naSessao + 'chat');
    await apagarDe(naSessao + 'quadro', (d) => !noQuadro.has(d.id));
    await apagarDe(naSessao + 'fichas', (d) => !nasFichas.has(d.id));
    await apagarDe(naSessao + 'alertas');
    await apagarDe(naSessao + 'ataques', (d) => !nosAtaques.has(d.id));
    await apagarDe(priv + 'fichasMestre', (d) => !doMestreF.has(d.id));
    await apagarDe(priv + 'mestreEstado');
    try { if ((await S.db.doc(doMestre + 'conteudo/quadro').get()).exists) await apagar1(doMestre + 'conteudo/quadro'); } catch { /* segue */ }
    // livros: sai o que já está no servidor (com o arquivo) ou que o mestre já tirou da mesa; os pedaços saem pelo id
    // (ler a coleção dos pedaços seria baixar o PDF inteiro de novo)
    const noServidor = new Map((S.d.livrosMesa || []).map((l) => [l.id, l]));
    const pendente = (id) => noServidor.has(id) && !noServidor.get(id).arquivo;
    const livros = await apagarDe(doMestre + 'livros', (d) => pendente(d.id));
    for (const d of livros) {
      if (pendente(d.id)) continue;
      for (let i = 0; i < ((d.data() || {}).partes || 0); i++) await apagar1(`${doMestre}livrosPartes/${d.id}~${i}`);
    }
    await dok('mestreEstado', 'limpeza').set({ versao: LIMPEZA_V, feito: agora(), apagados: n }).catch(() => {});
    if (n) toast('Banco', `${n} cópia${n === 1 ? '' : 's'} antiga${n === 1 ? '' : 's'} apagada${n === 1 ? '' : 's'} do banco: já está tudo no servidor da sala.`);
  }
