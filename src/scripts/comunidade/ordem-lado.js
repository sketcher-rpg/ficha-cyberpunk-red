  // ===================== ORDEM DE JOGADA À VISTA =====================
  // No combate do mestre, e na sala do player enquanto o combate dura, a ordem fica numa coluna à direita (PC). O X fecha;
  // o botão Ordem de jogada, na faixa embaixo das abas, abre de novo. No celular a coluna não existe: o mesmo botão abre a
  // lista na tela inteira, começando por quem joga agora.
  // A ordem de verdade é só do mestre (mestreEstado/ordem). Pra mesa vai um resumo no "ao vivo" da sessão, só com nome,
  // tipo e a vez: nada de vida nem ficha. Ficha oculta vai sem o nome.
  let ordemJan = null; // a lista em tela cheia, quando está aberta
  const emCombate = () => S.sec === 'ferramentas' && S.mestre && S.ferrVer === 'combate';
  const nomeOrdem = (x) => ((((registroDe(x.tipo, x.id) || {}).dados) || {}).NOME || (x.tipo === 'player' ? nome(x.id) : tituloFicha(x.tipo, x.id)));
  function resumoOrdem() {
    const o = ordem(); if (!o) return { on: false };
    return { on: true, rodada: o.rodada || 1, vez: o.vez, lista: o.lista.map((x) => (x.tipo === 'player' ? { tipo: x.tipo, id: x.id, nome: nomeOrdem(x) } : { tipo: x.tipo, nome: oculta(x.tipo, x.id) ? '???' : nomeOrdem(x) })) };
  }
  const chaveOrdem = (o) => (o && o.on ? JSON.stringify([o.rodada, o.vez, (o.lista || []).map((x) => [x.tipo, x.id || '', x.nome])]) : '');
  // chamada a cada mudança da sala (mudou): só grava quando o resumo mudou de verdade
  function publicarOrdem() {
    if (!S.sess || !S.mestre || !S.carregou.has('ordem') || !S.carregou.has('fichasM') || !S.carregou.has('ocultas') || (salaAoVivo.ativo() && !S.carregou.has('vivo'))) return;
    const r = resumoOrdem(), k = chaveOrdem(r);
    if (S.ordemPub == null) S.ordemPub = chaveOrdem(vivo().ordem);
    if (S.ordemPub === k) return;
    const antes = S.ordemPub; S.ordemPub = k;
    vivoGravar({ ordem: r }).catch(() => { if (S.ordemPub === k) S.ordemPub = antes; });
  }
  // o que mostrar: o mestre vê a dele; o player (e o mestre vendo como player), o resumo
  function ordemMesa() {
    if (S.mestre) { const o = ordem(); return o ? { rodada: o.rodada || 1, vez: o.vez, lista: o.lista.map((x) => ({ ...x, nome: nomeOrdem(x) })) } : null; }
    const o = S.sess && vivo().ordem;
    return o && o.on && Array.isArray(o.lista) && o.lista.length ? o : null;
  }
  function itensOrdem(o, girar) {
    const n = o.lista.length;
    return h('ol', { class: 'cm-oj' }, o.lista.map((_, k) => (girar ? (o.vez + k) % n : k)).map((i) => {
      const x = o.lista[i], agoraJoga = i === o.vez, meu = x.tipo === 'player' && x.id === S.me;
      const d = S.mestre ? ((registroDe(x.tipo, x.id) || {}).dados || {}) : {};
      const foto = d.__img ? h('span', { class: 'cm-av' }, h('img', { src: d.__img, alt: '' })) : x.tipo === 'player' && (S.d.perfis[x.id] || {}).foto ? avatarDe(x.id) : retratoDe(d) ? h('span', { class: 'cm-av' }, h('img', { src: retratoDe(d), alt: '' })) : avatar(x.nome, null);
      foto.classList.add('cm-oj-' + x.tipo); foto.setAttribute('aria-hidden', 'true');
      const dentro = [h('span', { class: 'cm-oj-n', text: i + 1 }), foto, h('span', { class: 'cm-oj-txt' }, h('b', { text: x.nome }),
        h('small', { text: agoraJoga ? (meu ? 'Sua vez' : 'Jogando agora') : i === (o.vez + 1) % n ? 'É o próximo' : meu ? 'Você' : TIPOS_FICHA[x.tipo] || '' }))];
      return h('li', { class: agoraJoga ? 'on' : null, 'aria-current': agoraJoga ? 'true' : null },
        S.mestre ? h('button', { type: 'button', class: 'cm-oj-l', title: `Passar a vez pra ${x.nome}`, onclick: () => porVez(i) }, dentro) : h('div', { class: 'cm-oj-l' }, dentro));
    }));
  }
  const rodadaTxt = (o) => 'Rodada ' + String(o.rodada || 1).padStart(2, '0');
  const temColuna = () => window.matchMedia('(min-width:1081px)').matches;
  function abrirListaOrdem() {
    if (temColuna()) { S.ordemFechada = false; pintarOrdemLado(); const x = painel.querySelector('.cm-oj-fecha'); if (x) x.focus(); return; }
    if (!ordemMesa()) return;
    const corpoJ = h('div', { class: 'cm-oj-jan' });
    const m = modal('Ordem de jogada', corpoJ, [S.mestre ? btn('‹ Anterior', () => passarVez(-1), 'cm-mini') : null, h('span', { style: 'flex:1' }), btn('Fechar', () => fecharListaOrdem(), 'cm-mini'),
      S.mestre ? btn('Próxima vez ›', () => passarVez(1), 'cm-mini cm-pri') : null], 'cm-modal-oj');
    ordemJan = { fechar: m.fechar, corpo: corpoJ, el: m.el, chave: '' };
    pintarOrdemLado();
  }
  function fecharListaOrdem() { const j = ordemJan; ordemJan = null; if (j) j.fechar(); }
  // a coluna, a faixa com Voltar e o botão, e a lista aberta: tudo acompanha a vez
  function pintarOrdemLado() {
    const sala = !!S.sess && !noLobby() && S.aberto, o = sala ? ordemMesa() : null, luta = sala && emCombate();
    if (!o) S.ordemFechada = false; // combate novo começa com a coluna aberta
    const cabe = !!o && (luta || !S.mestre), aberta = cabe && !S.ordemFechada;
    painel.classList.toggle('cm-com-ordem', aberta);
    faixaVez.hidden = !luta && !cabe;
    faixaVez.classList.toggle('cm-so-ordem', !luta);
    voltarVez.hidden = !luta;
    botaoVez.hidden = !cabe;
    if (cabe) {
      const seg = o.lista[(o.vez + 1) % o.lista.length], ag = o.lista[o.vez];
      rc(botaoVez, h('span', null, h('small', { text: 'Ordem de jogada' }), h('b', { text: S.mestre || !ag ? `Depois: ${seg.nome}` : ag.tipo === 'player' && ag.id === S.me ? 'Sua vez' : `Agora: ${ag.nome}` })), icone('proximo'));
    }
    const L = S.ui.ordemLado;
    if (L) {
      const chave = aberta ? chaveOrdem({ ...o, on: true }) + o.lista.map((x) => (S.mestre ? ((d) => String(d.__img || '').length + (d.__boneco || ''))((registroDe(x.tipo, x.id) || {}).dados || {}) : (S.d.perfis[x.id] || {}).foto || '')) : '';
      L.hidden = !aberta;
      if (aberta && L.dataset.chave === chave) { /* nada mudou */ } else if (aberta) {
        L.dataset.chave = chave;
        const foco = L.contains(document.activeElement);
        rc(L, h('div', { class: 'cm-oj-dentro' }, h('div', { class: 'cm-faixa cm-oj-cab' }, h('span', { text: 'Ordem de jogada' }), h('span', { text: rodadaTxt(o) }),
          h('button', { type: 'button', class: 'cm-oj-fecha', title: 'Fechar a ordem de jogada', 'aria-label': 'Fechar a ordem de jogada', onclick: () => { S.ordemFechada = true; pintarOrdemLado(); botaoVez.focus(); } }, icone('remover'))),
        itensOrdem(o)));
        if (foco) { const b = L.querySelector('li.on button') || L.querySelector('button'); if (b) b.focus({ preventScroll: true }); }
      } else { L.replaceChildren(); L.dataset.chave = ''; }
    }
    if (ordemJan) {
      if (!ordemJan.el.isConnected) ordemJan = null; // fechada pelo Esc ou tocando fora
      else if (!o) fecharListaOrdem();
      else if (ordemJan.chave !== chaveOrdem({ ...o, on: true })) { ordemJan.chave = chaveOrdem({ ...o, on: true }); rc(ordemJan.corpo, h('div', { class: 'cm-faixa cm-oj-cab' }, h('span', { text: 'Jogando agora e depois' }), h('span', { text: rodadaTxt(o) })), itensOrdem(o, true)); }
    }
  }
  // sair do combate volta pra ferramenta em que o mestre estava antes
  function sairDoCombate() { S.ferrVer = S.ferrAntes || 'fichas'; abrir('ferramentas'); }

