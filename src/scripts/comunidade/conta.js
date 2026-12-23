  // ----- menu da conta: quem está logado, papel, trocar de sessão, modo escuro, trocar de conta -----
  const escuroOn = () => document.documentElement.classList.contains('cpr-escuro');
  const noLobby = () => !S.sess || !!S.verLobby;
  // na entrada (irEntrada, painel.js) a pessoa ainda não escolheu Mestre ou Player, mesmo que o de antes continue valendo por baixo
  const papelVisto = () => (S.lob.entrada ? null : S.lob.papel);
  const papelAtual = () => (S.sess ? (S.mestre ? 'mestre' : 'player') : S.lob.papel);
  function dadosConta() {
    const c = window.__cmConta || {};
    const nome = c.nome || S.meuNome || (S.me && S.d.perfis && S.d.perfis[S.me] && S.d.perfis[S.me].nome) || '';
    return { nome, email: c.email || '', foto: c.foto || '' };
  }
  function avatarConta(grande) {
    const { nome, foto } = dadosConta();
    const el = h('span', { class: 'cm-av' + (grande ? ' cm-av-g' : '') });
    const ini = () => { el.textContent = S.me ? ((nome.trim()[0] || '?').toUpperCase()) : '?'; };
    const minha = S.me && S.d.perfis[S.me] && S.d.perfis[S.me].foto; // a foto que a pessoa escolheu vale mais que a do Google
    if (minha) el.append(h('img', { src: imgSrc(minha), alt: '' }));
    else if (foto && S.me) { const im = h('img', { src: foto, alt: '', referrerpolicy: 'no-referrer' }); im.onerror = () => { im.remove(); ini(); }; el.append(im); } else ini();
    return el;
  }
  function pintarChips() {
    const { nome } = dadosConta(), p = papelAtual();
    contas.forEach((b) => {
      b.querySelector('.cm-av').replaceWith(avatarConta());
      b.querySelector('.cm-conta-nome').textContent = S.me ? (nome.split(/\s+/)[0] || 'Conta') : 'Entrar';
      b.querySelector('.cm-conta-papel').textContent = S.sess ? (S.mestre ? 'Mestre' : 'Player') + ' · ' + (S.sess.nome || 'Sessão') : p === 'mestre' ? 'Mestre' : p === 'player' ? 'Player' : 'Conta';
      b.classList.toggle('cm-conta-mestre', p === 'mestre');
    });
  }
  function mudarPapel(p) { fecharPops(); if (S.sess) sairSala(); trocarPapel(p); abrir(); }
  function entrarComo(p, gm, sid, dados) {
    fecharPops();
    if (S.sess && S.sess.id === sid) { abrir(); return; }
    if (S.sess) sairSala();
    if (S.lob.papel !== p) trocarPapel(p); else liberarFicha();
    if (S.barrado) { abrir(); return; } // o aviso do bloqueador fica no lugar da sala
    if (p === 'mestre' && S.lob.acessoMestre !== true) { abrir(); return; }
    entrarSala(gm, sid, dados);
  }
  function minhasSessoes() {
    const ms = (S.lob.acessoMestre === true || S.lob.papel === 'mestre') ? S.lob.minhas.filter((x) => !x.encerrada).map((x) => ({ p: 'mestre', gm: x.gm, sid: x.id, nome: x.nome, dados: x })) : [];
    const ps = Object.entries(S.lob.meusPedidos || {}).filter(([, it]) => it && !it.cancelado).map(([sid, it]) => {
      const ss = S.lob.sessDe[sid];
      return { p: 'player', gm: it.gm, sid, nome: (ss && ss.nome) || it.nome || 'Sessão', dados: ss, st: ss === undefined ? 'carregando' : acesso(ss, S.lob.meuMembro[sid], it) };
    }).filter((x) => x.st === 'ok');
    return [...ms, ...ps];
  }
  // tamanho dos botões do site (neste aparelho): uma barra com 100% no meio — à esquerda até 50%, à direita até
  // 300% (a metade da direita anda mais rápido). Muda enquanto arrasta; scripts/cabeca/botoes.js guarda e aplica.
  const ZB_MAX = 200; // posições da barra: 0–100 = 50% a 100%, 100–200 = 100% a 300%
  const zbDaBarra = (s) => Math.round((s <= 100 ? 0.5 + (s / 100) * 0.5 : 1 + ((s - 100) / 100) * 2) * 20) / 20;
  const barraDoZb = (z) => Math.round(z <= 1 ? ((z - 0.5) / 0.5) * 100 : 100 + ((z - 1) / 2) * 100);
  const pct = (z) => Math.round(z * 100) + '%';
  function tamanhoBotoes() {
    const z = window.__skBotoesAtual ? window.__skBotoesAtual() : 1.25;
    const valor = h('b', { class: 'cm-conta-tam-v', text: pct(z) });
    const barra = h('input', { type: 'range', class: 'cm-conta-tam-barra', min: '0', max: String(ZB_MAX), step: '1', value: String(barraDoZb(z)), 'aria-label': 'Tamanho dos botões', 'aria-valuetext': pct(z) });
    // a parte pintada vai até o meio do botão de arrastar (22px de largura)
    const pintar = (s) => { barra.style.setProperty('--p', `calc(11px + (100% - 22px) * ${s / ZB_MAX})`); };
    barra.addEventListener('input', () => {
      const v = zbDaBarra(+barra.value);
      valor.textContent = pct(v); barra.setAttribute('aria-valuetext', pct(v)); pintar(+barra.value);
      if (window.__skBotoes) window.__skBotoes(v);
    });
    pintar(barraDoZb(z));
    const padrao = window.__skBotoesPadrao || 1.25;
    const voltar = btn('Padrão', () => { if (window.__skBotoes) window.__skBotoes(padrao); pintarConta(); }, 'cm-mini');
    return h('div', { class: 'cm-conta-tam' },
      h('div', { class: 'cm-conta-tam-topo' }, h('span', { class: 'cm-conta-tam-rot', text: 'Tamanho dos botões' }), valor, voltar),
      barra,
      h('div', { class: 'cm-conta-tam-marcas', 'aria-hidden': 'true' }, h('span', { text: '50%' }), h('span', { text: '100%' }), h('span', { text: '300%' })));
  }
  // as páginas da ficha separadas, uma por vez, ou rolando como num PDF (nucleo/sequencia.js guarda e aplica)
  function jeitoPaginas() {
    const atual = sequencia.modo();
    return h('div', { class: 'cm-cores cm-paginas' }, h('div', { class: 'cm-cores-tit', text: 'Páginas da ficha' }),
      h('div', { class: 'cm-seg', role: 'group', 'aria-label': 'Páginas da ficha' }, [['separadas', 'Separadas'], ['rolar', 'Rolar como PDF']].map(([m, nome]) =>
        h('button', { type: 'button', class: 'cm-seg-b' + (m === atual ? ' on' : ''), 'data-modo': m, 'aria-pressed': String(m === atual), onclick: () => { sequencia.escolher(m); pintarConta(); } }, nome))));
  }
  function chaveEscuro() {
    const on = escuroOn();
    return h('button', { type: 'button', role: 'switch', 'aria-checked': String(on), class: 'cm-switch' + (on ? ' on' : ''), onclick: () => { if (window.__cprEscuro) window.__cprEscuro(!escuroOn()); pintarConta(); } },
      h('span', { text: 'Modo escuro' }), h('i', { 'aria-hidden': 'true' }));
  }
  // tom do modo escuro: Grafite é o principal (sem nada salvo); as cores de cada um ficam em estilos/nucleo/tema-escuro.css
  const TONS_ESCURO = [['grafite', 'Grafite'], ['preto', 'Preto'], ['vinho', 'Vinho']];
  const TOM_KEY = 'sk-escuro-tom';
  function mudarTomEscuro(tom) {
    const d = document.documentElement;
    if (tom === 'grafite') delete d.dataset.escuro; else d.dataset.escuro = tom;
    try { if (tom === 'grafite') localStorage.removeItem(TOM_KEY); else localStorage.setItem(TOM_KEY, tom); } catch { /* ok */ }
    pintarConta();
  }
  function tomEscuro() { // só aparece com o modo escuro ligado
    if (!escuroOn()) return null;
    const atual = document.documentElement.dataset.escuro || 'grafite';
    return h('div', { class: 'cm-seg cm-tons', role: 'group', 'aria-label': 'Tom do modo escuro' }, TONS_ESCURO.map(([t, nome]) =>
      h('button', { type: 'button', class: 'cm-seg-b' + (t === atual ? ' on' : ''), 'data-tom': t, 'aria-pressed': String(t === atual), onclick: () => mudarTomEscuro(t) }, nome)));
  }
