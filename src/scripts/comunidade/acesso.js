  // ---------- regras de acesso ----------
  // entrada direta: vale o código de agora, pedido antes de ele vencer (o servidor da sala e as regras do banco
  // conferem o mesmo). Quem entrou com um código que já foi trocado está nos membros (registrarEntradas, lobby.js).
  // A sessão guarda só o número do convite (codigoId); o código fica com o mestre (convites.js). Sessão antiga, que
  // ainda não renovou, tem o código nela mesma
  const conviteBate = (sess, pedido) => (sess.codigo ? pedido.codigo === sess.codigo : !!sess.codigoId && pedido.codigoId === sess.codigoId);
  const pedidoVale = (sess, pedido) => conviteBate(sess, pedido) && (!sess.codigoExpira || (pedido.ts || 0) <= sess.codigoExpira);
  function acesso(sess, membro, pedido) {
    if (!sess) return 'inexistente';
    if (sess.encerrada) return 'encerrada';
    const m = membro && membro.estado;
    if (m === 'removido') return 'removido';
    if (m === 'recusado') return 'recusado';
    if (m === 'aprovado') return 'ok';
    if (pedido && !pedido.cancelado) {
      if (sess.aprovacao === 'automatica' && pedidoVale(sess, pedido)) return 'ok';
      return 'pendente';
    }
    return 'nenhum';
  }
  const ESTADO_TXT = { ok: 'Liberado', pendente: 'Aguardando o mestre', recusado: 'Pedido recusado', removido: 'Você foi removido', encerrada: 'Sessão encerrada', inexistente: 'Sessão não existe mais', nenhum: '' };
  function ocupadas(sess, membros, pedidosTodos) {
    const ids = new Set();
    for (const [u, m] of Object.entries(membros || {})) if (m.estado === 'aprovado') ids.add(u);
    for (const [u, p] of Object.entries(pedidosTodos || {})) { const it = p.itens && p.itens[sess.id]; if (it && acesso(sess, (membros || {})[u], it) === 'ok') ids.add(u); }
    ids.delete(sess.gm);
    return ids.size;
  }

