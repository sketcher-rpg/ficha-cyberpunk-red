  // ---------- CHAT DA MESA ----------
  // Todo mundo da sessão (mestre e players) conversa junto. Só as últimas CHAT_LIM mensagens vêm do banco;
  // cada um apaga as suas e o mestre apaga qualquer uma. Enter manda; Shift+Enter pula linha.
  // Reações (com o servidor da sala): os 5 ícones de reação do artista; cada pessoa deixa uma por mensagem,
  // tocar na mesma de novo tira e tocar em outra troca.
  const CHAT_MAX = 1000, CHAT_LIM = 100;
  const REACOES = [['curtir', 'Curtir'], ['risada', 'Risada'], ['choque', 'Choque'], ['fogo', 'Fogo'], ['caveira', 'Caveira']];
  const nomeReacao = (r) => (REACOES.find(([k]) => k === r) || [r, r])[1];
  SECOES.chat = {
    montar(w) {
      w.append(h('div', { class: 'cm-h' }, h('h2', { text: 'Chat da mesa' })));
      S.ui.chat = h('div', { class: 'cm-chat cm-chat-mesa', role: 'log', 'aria-live': 'polite', 'aria-label': 'Mensagens da mesa' });
      w.append(S.ui.chat);
      S.ui.chatN = -1;
      if (!S.escreve) return;
      // fora do [data-vivo] de propósito: mensagem nova chega enquanto a pessoa escreve
      const ta = h('textarea', { class: 'cm-ta cm-chat-in', rows: 1, maxlength: CHAT_MAX, placeholder: 'Mensagem pra mesa…', 'aria-label': 'Mensagem pra mesa' });
      ta.value = S.rascCom.chat || '';
      const crescer = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 4, 180) + 'px'; };
      ta.addEventListener('input', () => { S.rascCom.chat = ta.value; crescer(); });
      const env = btn('Enviar', async () => {
        const t = ta.value.trim(); if (!t) { ta.focus(); return; }
        env.disabled = true;
        const ok = await salvar(() => (salaAoVivo.ativo()
          ? salaAoVivo.enviar({ t: 'chat', texto: t.slice(0, CHAT_MAX) })
          : col('chat').add({ autor: S.me, texto: t.slice(0, CHAT_MAX), ts: agora() })));
        env.disabled = false;
        if (ok) { ta.value = ''; S.rascCom.chat = ''; crescer(); S.ui.chatFim = true; }
        ta.focus();
      }, 'cm-pri');
      ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); env.click(); } });
      w.append(h('div', { class: 'cm-chat-envio' }, ta, env));
      requestAnimationFrame(crescer);
    },
    atualizar() {
      const box = S.ui.chat; if (!box) return;
      const msgs = S.d.chat || [];
      // segue a conversa quando já estava no fim (ou acabou de mandar); quem subiu pra ler fica onde está
      const rol = corpo, perto = S.ui.chatN < 0 || S.ui.chatFim || rol.scrollHeight - rol.scrollTop - rol.clientHeight < 120;
      S.ui.chatFim = false;
      if (!msgs.length) rc(box, h('div', { class: 'cm-vazio', text: S.escreve ? 'Nenhuma mensagem ainda. Escreva a primeira aí embaixo.' : 'Nenhuma mensagem ainda.' }));
      else {
        let ant = null;
        rc(box, msgs.length >= CHAT_LIM ? h('div', { class: 'cm-sub cm-chat-topo', text: `Mostrando as últimas ${CHAT_LIM} mensagens.` }) : null,
          ...msgs.map((m) => { const b = bolhaMesa(m, ant); ant = m; return b; }));
      }
      if (perto) requestAnimationFrame(() => { rol.scrollTop = rol.scrollHeight; });
      S.ui.chatN = msgs.length;
    },
  };
  function bolhaMesa(m, ant) {
    const eu = m.autor === S.me, gm = S.sess && m.autor === S.sess.gm;
    // a mesma pessoa mandando em seguida (até 5 min) não repete foto e nome
    const segue = ant && ant.autor === m.autor && (m.ts || 0) - (ant.ts || 0) < 5 * 60000;
    const apaga = (eu || S.mestre) ? h('button', { type: 'button', class: 'cm-chat-apagar', title: 'Apagar mensagem', 'aria-label': 'Apagar mensagem', onclick: () => apagar(salaAoVivo.ativo() ? { delete: () => salaAoVivo.enviar({ t: 'chat-', id: m.id }) } : dok('chat', m.id), 'Apagar esta mensagem do chat?') }, icone('remover')) : null;
    const bolha = h('div', { class: 'cm-msg' + (eu ? ' eu' : '') + (gm ? ' cm-msg-mestre' : '') },
      segue ? null : h('div', { class: 'cm-meta' }, eu ? h('b', { text: 'Você' }) : h('b', null, spanNome(m.autor)), gm ? h('span', { class: 'cm-tag cm-red', text: 'Mestre' }) : null, h('span', { text: quando(m.ts) })),
      h('div', { class: 'cm-txt', text: m.texto || '' }), reacoesDe(m));
    // o X de apagar e o botão de reagir ficam do lado da bolha (aparecem passando o mouse), fora dela
    const reage = podeReagir() ? h('button', { type: 'button', class: 'cm-chat-reagir' + (S.ui.reagindo === m.id ? ' on' : ''), title: 'Reagir', 'aria-label': 'Reagir à mensagem', 'aria-expanded': S.ui.reagindo === m.id ? 'true' : 'false', onclick: () => escolherReacao(m.id) }, icone('reacao-curtir')) : null;
    return h('div', { class: 'cm-cmsg' + (eu ? ' eu' : '') + (segue ? ' cm-segue' : '') },
      eu ? apaga : (segue ? h('span', { class: 'cm-av-vago', 'aria-hidden': 'true' }) : avatarDe(m.autor)), eu ? reage : null, bolha, eu ? null : reage, eu ? null : apaga);
  }
  // ---------- reações ----------
  const podeReagir = () => !!(S.escreve && S.me && salaAoVivo.ativo());
  function escolherReacao(id) {
    S.ui.reagindo = S.ui.reagindo === id ? null : id;
    SECOES.chat.atualizar();
    if (S.ui.reagindo) requestAnimationFrame(() => { const b = S.ui.chat && S.ui.chat.querySelector('.cm-reac-nova'); if (b) b.focus(); });
  }
  // embaixo do texto: as reações que a mensagem já tem (ícone e quantos) e, escolhendo, as outras
  function reacoesDe(m) {
    const reac = m.reac || {}, minha = S.me ? reac[S.me] : null, escolhendo = S.ui.reagindo === m.id && podeReagir();
    const usadas = REACOES.map(([r]) => [r, Object.keys(reac).filter((u) => reac[u] === r)]).filter(([, quem]) => quem.length);
    if (!usadas.length && !escolhendo) return null;
    const quemTxt = (quem) => quem.map((u) => (u === S.me ? 'Você' : nome(u))).join(', ');
    const chips = usadas.map(([r, quem]) => h('button', {
      type: 'button', class: 'cm-reac' + (r === minha ? ' on' : ''), disabled: !podeReagir() || null,
      'aria-pressed': r === minha ? 'true' : 'false', title: `${nomeReacao(r)}: ${quemTxt(quem)}`,
      'aria-label': `${nomeReacao(r)}, ${quem.length}: ${quemTxt(quem)}`, onclick: () => reagir(m, r),
    }, icone('reacao-' + r), h('span', { text: String(quem.length) })));
    const novas = escolhendo ? REACOES.filter(([r]) => !usadas.some(([u]) => u === r)).map(([r, n]) => h('button', {
      type: 'button', class: 'cm-reac cm-reac-nova', title: n, 'aria-label': `Reagir com ${n}`, onclick: () => reagir(m, r),
    }, icone('reacao-' + r))) : [];
    const box = h('div', { class: 'cm-reacoes' + (escolhendo ? ' escolhendo' : ''), role: 'group', 'aria-label': 'Reações' }, ...chips, ...novas);
    if (escolhendo) box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); escolherReacao(m.id); } });
    return box;
  }
  // a reação aparece na hora; se o servidor recusar, volta como estava
  async function reagir(m, r) {
    if (!podeReagir()) return;
    S.ui.reagindo = null;
    const antes = m.reac || {}, reac = { ...antes };
    if (reac[S.me] === r) delete reac[S.me]; else reac[S.me] = r;
    const trocar = (v) => salaAoVivo.mexerChat((l) => l.map((x) => (x.id === m.id ? { ...x, reac: v } : x)));
    trocar(reac);
    const ok = await salvar(() => salaAoVivo.enviar({ t: 'reagir', id: m.id, r }));
    if (!ok) trocar(antes);
  }
