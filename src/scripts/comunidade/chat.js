  // ---------- CHAT DA MESA ----------
  // Todo mundo da sessão (mestre e players) conversa junto. Só as últimas CHAT_LIM mensagens vêm do banco;
  // cada um apaga as suas e o mestre apaga qualquer uma. Enter manda; Shift+Enter pula linha.
  const CHAT_MAX = 1000, CHAT_LIM = 100;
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
      h('div', { class: 'cm-txt', text: m.texto || '' }));
    // o X de apagar fica do lado da bolha (aparece passando o mouse), pra não ocupar espaço dentro dela
    return h('div', { class: 'cm-cmsg' + (eu ? ' eu' : '') + (segue ? ' cm-segue' : '') },
      eu ? apaga : (segue ? h('span', { class: 'cm-av-vago', 'aria-hidden': 'true' }) : avatarDe(m.autor)), bolha, eu ? null : apaga);
  }
