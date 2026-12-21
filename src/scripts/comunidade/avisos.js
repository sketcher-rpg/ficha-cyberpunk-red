  // ---------- avisos (toasts) e erros ----------
  const toasts = h('div', { class: 'cm-toasts', 'aria-live': 'polite' });
  function toast(titulo, txt, onclick) {
    const t = h('div', { class: 'cm-toast', role: 'status' }, h('div', null, h('b', { text: titulo }), typeof txt === 'string' ? h('span', { text: txt }) : txt));
    t.addEventListener('click', () => { t.remove(); if (onclick) onclick(); });
    toasts.append(t);
    while (toasts.children.length > 4) toasts.firstChild.remove();
    setTimeout(() => t.remove(), 7000);
  }
  function falhou(e) {
    const c = e && e.code;
    const msg = c === 'quota_exceeded' ? 'O espaço da comunidade encheu. Peça pro mestre apagar coisas antigas.'
      : c === 'invalid_argument' ? 'O servidor recusou: você não tem permissão pra isso.'
      : c === 'resource_exhausted' ? 'Muitas ações seguidas. Espere uns segundos e tente de novo.'
      : c === 'not-found' ? 'Isso já foi apagado.'
      : c === 'cota_imagens' ? 'Você chegou ao limite de imagens de hoje. Amanhã libera de novo.'
      : c === 'tipo_imagem' ? 'Esse arquivo não é uma imagem que o site aceita (JPG, PNG, WebP, GIF ou AVIF).'
      : 'Não deu pra salvar agora. Confira a conexão e tente de novo.';
    toast('Erro', msg);
  }
  async function salvar(fn) {
    // o mestre vendo como player (Ferramentas): é só pra ver, nada é gravado
    if (S.comoPlayer) { toast('Vendo como player', 'Aqui nada é gravado. Toque em “Voltar pro mestre” pra mexer.'); return false; }
    try { await fn(); return true; } catch (e) { falhou(e); return false; }
  }
  // o mestre da sessão, mesmo vendo como player (pra não ser tratado como player de verdade: expulso, ficha enviada…)
  function mestreDeVerdade() { return !!(S.mestre || S.comoPlayer); }
  // pergunta antes de apagar um documento (missão, lugar…)
  async function apagar(ref, pergunta) {
    if (!(await confirmar(pergunta, 'Apagar'))) return;
    await salvar(() => ref.delete());
  }

