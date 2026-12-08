  // ---------- caminhos dos dados (cada sessão tem os seus) ----------
  // conteúdo do mestre: só o mestre da sessão escreve (regra mestres/{self})
  const DO_MESTRE = new Set(['conteudo', 'locais', 'npcs', 'pistas', 'missoes', 'reputacao', 'membros', 'livros', 'livrosPartes']);
  function baseDe(nomeCol) {
    if (nomeCol === 'perfis') return '';
    if (DO_MESTRE.has(nomeCol)) return `mestres/${S.sess.gm}/sessoes/${S.sess.id}/`;
    if (nomeCol === 'rascunhos' || nomeCol === 'fichasMestre' || nomeCol === 'mestreEstado') return `data/users/${S.me}/s-${S.sess.id}/`; // privado do mestre
    return `sessoes/${S.sess.id}/`; // o que a mesa escreve (quadro, conversas, aceites…)
  }
  // o que é ao vivo na mesa vai pelo servidor da sala quando ele está ligado (sala-ao-vivo.js), com o mesmo jeito de
  // usar; o resto, no Firestore
  const NA_SALA = new Set(['fichas', 'fichasMestre', 'mestreEstado', 'alertas', 'ataques', 'vivo', 'livros',
    'conteudo', 'locais', 'npcs', 'missoes', 'reputacao', 'aceites']);
  const naSala = (n) => NA_SALA.has(n) && salaAoVivo.ativo();
  const col = (n) => (naSala(n) ? salaAoVivo.col(S.sess.id, n) : S.db.collection(baseDe(n) + n));
  const dok = (n, id) => col(n).doc(id);
  // a mesma coisa pra uma sessão que não é a aberta (o player manda a ficha pra todas as dele)
  const naSessao = (sid, n) => (naSala(n) ? salaAoVivo.col(sid, n) : S.db.collection(`sessoes/${sid}/${n}`));
  // em qual ficha o mestre está e o campo que ele aponta no modo ajuda: no servidor da sala quando ligado (todo mundo
  // ouvindo o documento da sessão relia ele inteiro a cada troca); senão, no documento da sessão
  const vivoGravar = (campos) => (salaAoVivo.ativo() ? dok('vivo', 'sessao').set(campos, { merge: true }) : sessRef(S.sess.gm, S.sess.id).update(campos));
  const vivo = () => (salaAoVivo.ativo() ? S.vivo || {} : S.sess || {});
  function sessRef(gm, sid) { return S.db.doc(`mestres/${gm}/sessoes/${sid}`); }
  const membroRef = (gm, sid, uid) => sessRef(gm, sid).collection('membros').doc(uid);
  function membrosSala() {
    if (!S.sess) return [];
    const ids = new Set();
    for (const [u, m] of Object.entries(S.lob.membrosSala || {})) if (m.estado === 'aprovado') ids.add(u);
    for (const [u, p] of Object.entries(S.lob.pedidosTodos)) { const it = p.itens && p.itens[S.sess.id]; if (it && !it.cancelado && acesso(S.sess, (S.lob.membrosSala || {})[u], it) === 'ok') ids.add(u); }
    ids.delete(S.sess.gm);
    return [...ids];
  }

