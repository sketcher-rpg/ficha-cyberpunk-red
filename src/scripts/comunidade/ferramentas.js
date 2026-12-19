  // as ferramentas do mestre abrem pelo interruptor Mestre da barra de abas (painel.js)
  // o mestre vê a sessão como um player: as telas trocam, nada é gravado (salvar recusa) e a barra de cima volta
  function verComoPlayer(on) {
    if (!S.sess) return;
    if (on && S.mestre) { S.comoPlayer = true; S.mestre = false; }
    else if (!on && S.comoPlayer) { S.comoPlayer = false; S.mestre = true; }
    else return;
    S.qSel = null;
    if (S.sec === 'ferramentas') S.sec = S.secMesa || 'historia';
    pintarTopo();
    if (S.aberto && !S.verLobby) abrir(S.sec); else abrir('historia');
    toast('Sessão', S.comoPlayer ? 'Vendo como player.' : 'De volta como mestre.');
  }

