// ---------- conta por e-mail e senha: janelas de Entrar, Criar conta e Esqueci a senha ----------
// No visual da tela inicial (pergaminho). Servem pra tela inicial (escolha-rpg.js) e pra Comunidade (lobby e menu da
// conta). Quem faz o login de verdade é o fb.js (__cmEntrarEmail, __cmCriarConta, __cmEsqueciSenha); depois de entrar
// ele recarrega a página, igual ao login com Google. contaEmail.abrir(modo, { antes }) — antes() roda logo antes de
// entrar (a Comunidade usa pra voltar pra ela depois de recarregar).

const contaEmail = (() => {
  let fundo = null, janela = null, voltarFoco = null, opcoes = {};

  function el(tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    e.append(...filhos.flat().filter((f) => f != null));
    return e;
  }
  const X = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  // o que o Firebase responde, em português e dizendo o que fazer
  function mensagem(e) {
    const c = String((e && e.code) || '');
    if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return 'E-mail ou senha não conferem. Confira e tente de novo.';
    if (/email-already-in-use/.test(c)) return 'Já existe uma conta com esse e-mail. Toque em Entrar.';
    if (/weak-password/.test(c)) return 'A senha precisa de pelo menos 6 caracteres.';
    if (/invalid-email|missing-email/.test(c)) return 'Esse e-mail não parece certo. Confira se digitou tudo.';
    if (/too-many-requests/.test(c)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
    if (/operation-not-allowed/.test(c)) return 'A conta por e-mail ainda não foi ligada no Sketcher. Por enquanto, entre com o Google.';
    if (/network-request-failed/.test(c)) return 'Sem internet agora. Confira a conexão e tente de novo.';
    if (/user-disabled/.test(c)) return 'Essa conta foi desativada.';
    if (/sem_servidor|sem-config/.test(c)) return 'A conta não está disponível neste endereço.';
    return 'Não deu certo agora. Tente de novo.';
  }

  // carrega o fb.js (só vem quando precisa) e espera ele chegar; sem Firebase configurado, não tem conta
  async function api(nome) {
    const a = await (window.__fbCarregar ? window.__fbCarregar() : window.__fbPronto || Promise.resolve(null));
    if (!a || typeof window[nome] !== 'function') throw { code: 'sem-config' };
    return window[nome];
  }

  function montar() {
    if (fundo) return;
    fundo = el('div', { id: 'sk-conta-email', class: 'ini-janela-fundo', hidden: '' });
    fundo.addEventListener('mousedown', (e) => { if (e.target === fundo) fechar(); });
    fundo.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); return; }
      if (e.key !== 'Tab' || !janela) return;
      const fs = [...janela.querySelectorAll('button:not([disabled]),input,a[href]')].filter((x) => x.getClientRects().length);
      const i = fs.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); fs[fs.length - 1].focus(); }
      else if (!e.shiftKey && i === fs.length - 1) { e.preventDefault(); fs[0].focus(); }
    });
    document.body.append(fundo);
  }

  const campo = (rot, attrs, dica) => el('label', { class: 'ini-campo' }, el('span', { text: rot }), el('input', attrs), dica ? el('small', { text: dica }) : null);

  // monta a janela do modo pedido
  function pintar(modo, email) {
    const erro = el('p', { class: 'ini-erro', role: 'alert' });
    const topo = (rot, tit, txt) => [el('span', { class: 'ini-rot', text: rot }), el('h2', { class: 'ini-tit', id: 'ini-janela-tit', text: tit }), txt ? el('p', { class: 'ini-txt', text: txt }) : null];
    const fechar_ = el('button', { type: 'button', class: 'ini-x', 'aria-label': 'Fechar', title: 'Fechar (Esc)', onclick: () => fechar() });
    fechar_.innerHTML = X;
    const ir = (m, texto) => el('button', { type: 'button', class: 'ini-link', text: texto, onclick: () => trocar(m) });
    let corpo;

    async function enviar(ev, bt, rotulo, trabalho) {
      ev.preventDefault();
      erro.textContent = '';
      bt.disabled = true; const antes = bt.textContent; bt.textContent = rotulo;
      try { await trabalho(); }
      catch (e) { erro.textContent = typeof e === 'string' ? e : mensagem(e); bt.disabled = false; bt.textContent = antes; }
    }

    if (modo === 'entrar') {
      const em = campo('E-mail', { type: 'email', name: 'email', autocomplete: 'email', required: '', inputmode: 'email', value: email || '' });
      const se = campo('Senha', { type: 'password', name: 'senha', autocomplete: 'current-password', required: '' });
      const bt = el('button', { type: 'submit', class: 'ini-bt roxo', text: 'Entrar' });
      corpo = [...topo('Conta', 'Entrar', 'Use o e-mail e a senha da sua conta do Sketcher.'),
        el('form', { novalidate: '', onsubmit: (ev) => enviar(ev, bt, 'Entrando…', async () => {
          const e = em.querySelector('input').value.trim(), s = se.querySelector('input').value;
          if (!/^\S+@\S+\.\S+$/.test(e)) throw 'Digite o e-mail da conta.';
          if (!s) throw 'Digite a senha.';
          const f = await api('__cmEntrarEmail');
          if (opcoes.antes) opcoes.antes();
          await f(e, s);
        }) }, em, se, erro, bt),
        el('div', { class: 'ini-janela-pe' }, ir('esqueci', 'Esqueci a senha'), el('span', null, 'Ainda não tem conta? ', ir('criar', 'Criar conta')))];
    } else if (modo === 'criar') {
      const no = campo('Nome', { type: 'text', name: 'nome', autocomplete: 'nickname', required: '', maxlength: '40' }, 'É o nome que a mesa vê.');
      const em = campo('E-mail', { type: 'email', name: 'email', autocomplete: 'email', required: '', inputmode: 'email', value: email || '' }, 'Só serve pra entrar; ninguém da mesa vê.');
      const se = campo('Senha', { type: 'password', name: 'senha', autocomplete: 'new-password', required: '', minlength: '6' }, 'Pelo menos 6 caracteres.');
      const bt = el('button', { type: 'submit', class: 'ini-bt roxo', text: 'Criar conta' });
      const legal = el('p', { class: 'ini-legal' }, 'Ao criar a conta você aceita os ', el('a', { href: 'termos.html', target: '_blank', rel: 'noopener', text: 'Termos de Uso' }),
        ' e a ', el('a', { href: 'privacidade.html', target: '_blank', rel: 'noopener', text: 'Privacidade' }), '.');
      corpo = [...topo('Conta', 'Criar conta', null),
        el('form', { novalidate: '', onsubmit: (ev) => enviar(ev, bt, 'Criando…', async () => {
          const n = no.querySelector('input').value.trim(), e = em.querySelector('input').value.trim(), s = se.querySelector('input').value;
          if (!n) throw 'Digite o seu nome.';
          if (!/^\S+@\S+\.\S+$/.test(e)) throw 'Esse e-mail não parece certo. Confira se digitou tudo.';
          if (s.length < 6) throw 'A senha precisa de pelo menos 6 caracteres.';
          const f = await api('__cmCriarConta');
          if (opcoes.antes) opcoes.antes();
          await f(n.slice(0, 40), e, s);
        }) }, no, em, se, legal, erro, bt),
        el('div', { class: 'ini-janela-pe centro' }, el('span', null, 'Já tem uma conta? ', ir('entrar', 'Entrar')))];
    } else {
      const em = campo('E-mail', { type: 'email', name: 'email', autocomplete: 'email', required: '', inputmode: 'email', value: email || '' });
      const bt = el('button', { type: 'submit', class: 'ini-bt roxo', text: 'Mandar link' });
      const form = el('form', { novalidate: '', onsubmit: (ev) => enviar(ev, bt, 'Mandando…', async () => {
        const e = em.querySelector('input').value.trim();
        if (!/^\S+@\S+\.\S+$/.test(e)) throw 'Digite o e-mail da conta.';
        const f = await api('__cmEsqueciSenha');
        await f(e).catch((x) => { if (!/user-not-found/.test(String(x && x.code))) throw x; });
        // mesma resposta com ou sem conta: não entrega quem tem cadastro
        form.replaceWith(el('p', { class: 'ini-ok', role: 'status', text: 'Pronto. Se esse e-mail tiver conta, o link chega em alguns minutos. Olhe também a caixa de spam.' }));
      }) }, em, erro, bt);
      corpo = [...topo('Conta', 'Esqueci a senha', 'Digite o e-mail da conta. A gente manda um link pra você criar uma senha nova.'), form,
        el('div', { class: 'ini-janela-pe centro' }, ir('entrar', 'Voltar pra entrar'))];
    }
    janela = el('div', { class: 'ini-janela', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ini-janela-tit', 'data-modo': modo }, fechar_, ...corpo);
    fundo.replaceChildren(janela);
    const primeiro = janela.querySelector('input:not([value]), input[value=""]') || janela.querySelector('input') || janela.querySelector('button');
    if (primeiro) primeiro.focus({ preventScroll: true });
  }

  // troca de janela levando o e-mail digitado
  function trocar(modo) {
    const e = janela && janela.querySelector('input[type=email]');
    pintar(modo, e ? e.value.trim() : '');
  }

  function abrir(modo = 'entrar', op = {}) {
    montar();
    opcoes = op || {};
    if (fundo.hidden) voltarFoco = document.activeElement;
    fundo.hidden = false;
    pintar(modo, '');
  }
  function fechar() {
    if (!fundo || fundo.hidden) return false;
    fundo.hidden = true; fundo.replaceChildren(); janela = null;
    const v = voltarFoco; voltarFoco = null;
    if (v && v.isConnected && v.getClientRects().length) v.focus({ preventScroll: true });
    return true;
  }
  aoEsc(96, () => fechar());
  return { abrir, fechar, aberta: () => !!fundo && !fundo.hidden, mensagem };
})();
