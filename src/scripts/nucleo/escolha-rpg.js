// ---------- tela inicial: o portal do Sketcher (escolher o RPG e entrar na conta) ----------
// Aparece sozinha toda vez que o site abre (html.sk-escolher, decidido em cabeca/sistema.js) e pelo "Trocar de RPG"
// (menu ☰, menu da conta e entrada da Comunidade). É o desenho do Matheus em três tamanhos (computador, tablet e celular):
// o SVG de cada um (src/inicio/arte-*.svg) fica por baixo e os cards, a dica, o Começar, a conta e a engrenagem ficam por
// cima, nas coordenadas do desenho. A composição inteira aumenta ou diminui pra caber (zoom em --ini-z).
// Tocar num card marca o sistema; "Começar" (ou "Bora jogar?") entra. D&D e Ordem Paranormal estão no desenho e ainda
// não existem no site: aparecem e avisam que estão chegando — pra ligar um, basta registrar o mesmo id em SISTEMAS.
// Escolher o RPG que já está aberto fecha a tela e vai pra entrada das sessões; escolher outro chama trocarSistema (recarrega
// e abre na mesma entrada).

// o RPG aberto aparece no título da aba, na barra e no menu ☰
document.title = `Sketcher · ${SISTEMA.nome}`;
for (const id of ['marca-rpg', 'btn-rpg-nome']) { const e = document.getElementById(id); if (e) e.textContent = SISTEMA.nome; }

// a arte de cada tamanho fica fora daqui, em window.__skArte.svg: só a deste aparelho vem na abertura (cabeca/arte.js)
const ARTE_INICIO = {
  pc: { W: 1440, H: 924, moldura: `{{> inicio/moldura-pc.svg}}` },
  tab: { W: 820, H: 1159, moldura: `{{> inicio/moldura-tab.svg}}` },
  cel: { W: 390, H: 1509, moldura: `{{> inicio/moldura-cel.svg}}` },
};
// os sistemas do desenho, na ordem dele (o que não está em SISTEMAS aparece como "chegando")
const CARDS_INICIO = [
  { id: 'cpr', nome: 'Cyberpunk RED', sub: 'Futuro distópico', icone: `{{> inicio/icone-cpr.svg}}` },
  { id: 'dnd', nome: 'Dungeons & Dragons', sub: 'Fantasia épica', icone: `{{> inicio/icone-dnd.svg}}` },
  { id: 'op', nome: 'Ordem Paranormal', sub: 'Horror investigativo', icone: `{{> inicio/icone-op.svg}}` },
];

const escolhaRpg = (() => {
  const raiz = document.documentElement;
  const primeiraVez = () => raiz.classList.contains('sk-escolher');
  const EFEITOS = 'sk-inicio-efeitos', CONTA_VISTA = 'sk-conta-vista';
  let tela = null, palco = null, modo = null, voltarFoco = null, marcado = null, conta, cfg = null;

  function el(tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'onclick') e.addEventListener('click', v);
      else e.setAttribute(k, v);
    }
    e.append(...filhos.flat().filter((f) => f != null));
    return e;
  }
  const svg = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const ler = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const pronto = (id) => !!SISTEMAS[id];
  const efeitosLigados = () => { const v = ler(EFEITOS); return v ? v === '1' : !matchMedia('(prefers-reduced-motion: reduce)').matches; };

  // ícones pequenos do desenho (contorno roxo)
  const IC_INFO = '<svg viewBox="116 739 13 13" aria-hidden="true" fill="none"><path d="M122.5 744.875V748M122.5 743V743.063M128.75 745.5A6.25 6.25 0 1 1 116.25 745.5A6.25 6.25 0 1 1 128.75 745.5Z" stroke="currentColor" stroke-width=".97" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const IC_MAIS = '<svg viewBox="776 632 13.6 12.6" aria-hidden="true" fill="none"><path d="M782.8 632.167V643.833M776.967 638H788.633" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
  const IC_OK = '<svg viewBox="0 0 15.6 15.6" aria-hidden="true"><circle cx="7.8" cy="7.8" r="7.8" fill="var(--ini-check)"/><path d="M4.26 7.8l2.13 2.13 4.96-4.96" fill="none" stroke="var(--ini-check-ink)" stroke-width="1.42" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const IC_GOOGLE = '<svg viewBox="1114.7 614.4 14.4 14.2" width="14.4" height="14.2" aria-hidden="true"><path d="M1129.08 621.642C1129.08 621.146 1129.01 620.65 1128.94 620.154H1122V622.988H1125.97C1125.88 623.435 1125.7 623.859 1125.45 624.236C1125.19 624.614 1124.86 624.936 1124.48 625.183V627.025H1126.89C1128.3 625.75 1129.08 623.838 1129.08 621.642Z" fill="#4285F4"/><path d="M1122 628.583C1123.98 628.583 1125.68 627.946 1126.89 626.812L1124.48 624.971C1123.84 625.396 1122.99 625.679 1122 625.679C1120.09 625.679 1118.46 624.404 1117.89 622.633H1115.41V624.546C1116.03 625.763 1116.97 626.785 1118.13 627.498C1119.3 628.21 1120.64 628.586 1122 628.583Z" fill="#34A853"/><path d="M1117.89 622.633C1117.69 621.892 1117.69 621.108 1117.89 620.367V618.454H1115.41C1114.96 619.406 1114.72 620.446 1114.72 621.5C1114.72 622.554 1114.96 623.594 1115.41 624.546L1117.89 622.633Z" fill="#FBBC05"/><path d="M1122 617.321C1123.06 617.321 1123.98 617.675 1124.69 618.383L1126.75 616.329C1125.47 615.104 1123.77 614.419 1122 614.417C1120.64 614.414 1119.3 614.79 1118.13 615.502C1116.97 616.215 1116.03 617.237 1115.41 618.454L1117.89 620.367C1118.46 618.596 1120.09 617.321 1122 617.321Z" fill="#EA4335"/></svg>';
  const IC_X = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  // ---------- conta: o que o fb.js sabe (e, até ele chegar, a última vista neste aparelho) ----------
  try { conta = JSON.parse(ler(CONTA_VISTA) || 'null'); } catch { conta = null; }
  let semConta = false;
  (window.__fbPronto || Promise.resolve(null)).then((a) => {
    semConta = !a;
    conta = a ? window.__cmConta || null : null;
    if (tela && !tela.hidden) pintarConta();
  });

  // ---------- montagem ----------
  function cartao(c) {
    const b = el('button', { type: 'button', class: `ini-card ${c.id} sk-rpg-cartao`, 'data-rpg': c.id, 'aria-pressed': 'false',
      'aria-label': `${c.nome}, ${c.sub}${pronto(c.id) ? '' : ' (chegando em breve)'}`, onclick: () => marcar(c.id) },
    el('span', { class: 'ini-card-ic', html: c.icone }), el('span', { class: 'ini-card-nome', text: c.nome }),
    el('span', { class: 'ini-card-sub', text: c.sub }), el('span', { class: 'ini-card-ok', html: IC_OK }));
    b.addEventListener('dblclick', () => { if (pronto(c.id)) comecar(); });
    return b;
  }

  function montar() {
    if (tela) return;
    palco = el('div', { class: 'ini-palco' },
      ['lema', 'sist', 'conta', 'pe', 'bora'].map((f) => el('div', { class: `ini-folha ${f}`, 'aria-hidden': 'true' })), // os papéis, embaixo do desenho
      el('h1', { class: 'ini-sr', id: 'sk-rpg-tit', text: 'Sketcher, seu hub de RPG' }),
      el('p', { class: 'ini-sr', text: 'Organize sua campanha, reúna seu grupo e jogue sem limites.' }),
      el('button', { type: 'button', class: 'ini-engrenagem', 'aria-label': 'Configurações', title: 'Configurações', 'aria-expanded': 'false', 'aria-controls': 'ini-config', onclick: () => alternarConfig() }),
      el('section', { class: 'ini-sist', 'aria-labelledby': 'ini-sist-tit' },
        el('h2', { class: 'ini-sr', id: 'ini-sist-tit', text: 'Escolha seu sistema' }),
        el('div', { class: 'ini-cards' }, CARDS_INICIO.map(cartao),
          el('div', { class: 'ini-card breve', role: 'note', 'aria-label': 'Em breve: novos mundos' },
            el('span', { class: 'ini-card-ic', html: IC_MAIS }), el('span', { class: 'ini-card-nome', text: 'Em breve' }), el('span', { class: 'ini-card-sub', text: 'Novos mundos' }))),
        el('p', { class: 'ini-dica', role: 'status', 'aria-live': 'polite', html: IC_INFO }, el('span', { class: 'ini-dica-txt' })),
        el('button', { type: 'button', class: 'ini-bt roxo ini-comecar', text: 'Começar', onclick: () => comecar() })),
      el('section', { class: 'ini-conta', 'aria-labelledby': 'ini-conta-tit' }),
      el('button', { type: 'button', class: 'ini-bora', 'aria-label': 'Bora jogar? Começar', title: 'Começar', onclick: () => comecar() }),
      el('div', { class: 'ini-config', id: 'ini-config', role: 'dialog', 'aria-labelledby': 'ini-config-tit', hidden: '' }));
    const pagina = el('div', { class: 'ini-pagina' });
    tela = el('div', { id: 'sk-rpg', class: 'sk-rpg ini', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sk-rpg-tit', tabindex: '-1', hidden: '' }, pagina);
    for (const c of ['c1', 'c2', 'c3', 'c4']) { const s = svg(`{{> inicio/canto.svg}}`); s.classList.add(c); pagina.append(s); }
    pagina.append(palco);
    cfg = palco.querySelector('.ini-config');
    // Tab não sai da tela enquanto ela está aberta (com as configurações abertas, fica nelas)
    tela.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const caixa = cfg && !cfg.hidden ? cfg : tela;
      const fs = [...caixa.querySelectorAll('button:not([disabled]),a[href],input')].filter((x) => x.getClientRects().length);
      const i = fs.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); fs[fs.length - 1].focus(); }
      else if (!e.shiftKey && i === fs.length - 1) { e.preventDefault(); fs[0].focus(); }
    });
    document.body.append(tela);
    new ResizeObserver(() => ajustar()).observe(tela);
  }

  // a arte de outro tamanho (girou o celular, mudou a janela) só é baixada quando precisa
  const ARTE = window.__skArte, baixando = {};
  function baixarArte(m) {
    if (baixando[m]) return;
    baixando[m] = true;
    const s = el('script', { src: ARTE.arquivos[m] });
    const fim = () => { baixando[m] = false; s.remove(); if (ARTE.svg[m]) ajustar(); };
    s.onload = s.onerror = fim;
    document.head.append(s);
  }
  addEventListener('online', () => ajustar()); // ficou sem a arte por falta de internet: tenta de novo

  // escolhe a composição (computador, tablet ou celular) e o zoom pra caber na tela
  function ajustar() {
    if (!tela || tela.hidden) return;
    const vw = tela.clientWidth, vh = tela.clientHeight;
    const ideal = vw >= 1100 ? 'pc' : vw >= 600 ? 'tab' : 'cel';
    if (!ARTE.svg[ideal]) baixarArte(ideal);
    // enquanto a arte certa não chega (ou sem internet), fica a composição da que já tem, inteira e ajustada na tela
    const m = [ideal, modo, ...Object.keys(ARTE_INICIO)].find((x) => ARTE.svg[x]) || ideal;
    const { W, H } = ARTE_INICIO[m];
    // celular: ocupa a largura; maiores: cabe na largura e, sobrando altura, cresce até caber em pé
    const z = m === 'cel' ? vw / W : Math.min(vw / W, Math.max(vh / H, 1));
    if (m !== modo || (ARTE.svg[m] && !palco.querySelector('.ini-arte'))) {
      modo = m;
      tela.dataset.modo = m;
      const pagina = tela.querySelector('.ini-pagina');
      pagina.querySelector('.ini-moldura')?.remove();
      pagina.prepend(svg(ARTE_INICIO[m].moldura));
      palco.querySelector('.ini-arte')?.remove();
      if (ARTE.svg[m]) palco.prepend(svg(ARTE.svg[m]));
    }
    tela.style.setProperty('--ini-z', String(Math.round(z * 10000) / 10000));
    tela.querySelector('.ini-pagina').style.height = Math.max(vh, Math.ceil(H * z)) + 'px';
  }

  // ---------- sistemas ----------
  function marcar(id, quieto) {
    marcado = id;
    for (const b of tela.querySelectorAll('button.ini-card')) {
      const on = b.dataset.rpg === id;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    }
    const c = CARDS_INICIO.find((x) => x.id === id);
    const dica = tela.querySelector('.ini-dica'), txt = dica.querySelector('.ini-dica-txt');
    const bt = tela.querySelector('.ini-comecar');
    dica.classList.remove('aviso', 'pisca');
    if (!c) { txt.textContent = 'Escolha um sistema para começar.'; bt.setAttribute('aria-disabled', 'true'); return; }
    if (!pronto(id)) {
      txt.textContent = `${c.nome}: em breve no Sketcher.`;
      dica.classList.add('aviso'); bt.setAttribute('aria-disabled', 'true');
    } else {
      txt.textContent = id === SISTEMA.id && !primeiraVez() ? `Você já está no ${c.nome}.` : `${c.nome} escolhido.`;
      bt.removeAttribute('aria-disabled');
    }
    if (!quieto) tela.querySelector(`button.ini-card[data-rpg="${id}"]`)?.focus({ preventScroll: true });
  }

  function comecar() {
    if (!marcado || !pronto(marcado)) {
      const dica = tela.querySelector('.ini-dica');
      dica.classList.remove('pisca'); void dica.offsetWidth; dica.classList.add('pisca');
      (tela.querySelector('button.ini-card.on') || tela.querySelector('button.ini-card')).focus({ preventScroll: true });
      return;
    }
    escolher(marcado);
  }

  // ---------- conta ----------
  function pintarConta() {
    const sec = tela.querySelector('.ini-conta');
    const tit = el('h2', { class: 'ini-sr', id: 'ini-conta-tit', text: 'Bem-vindo ao Sketcher!' });
    if (semConta) { sec.replaceChildren(tit, el('p', { class: 'ini-conta-msg', text: 'A conta não está disponível neste endereço. A ficha funciona normalmente neste aparelho.' })); return; }
    if (conta) {
      const ini = (conta.nome || conta.email || '?').trim().charAt(0).toUpperCase();
      const av = el('span', { class: 'ini-avatar', 'aria-hidden': 'true' }, conta.foto ? el('img', { src: conta.foto, alt: '', referrerpolicy: 'no-referrer' }) : ini);
      sec.replaceChildren(tit,
        el('div', { class: 'ini-perfil' }, av, el('div', { class: 'ini-perfil-txt' }, el('b', { text: conta.nome || 'Sua conta' }), el('small', { text: conta.email || '' }))),
        el('p', { class: 'ini-conta-nota', text: 'Suas sessões te esperam depois de Começar.' }),
        el('button', { type: 'button', class: 'ini-bt claro', text: 'Sair da conta', onclick: () => sair() }));
      return;
    }
    const google = el('button', { type: 'button', class: 'ini-bt claro ini-google', html: IC_GOOGLE, onclick: () => entrarGoogle() }, 'Entrar com Google');
    sec.replaceChildren(tit, google, el('div', { class: 'ini-ou', text: 'ou' }),
      el('button', { type: 'button', class: 'ini-bt roxo', text: 'Criar conta', onclick: () => contaEmail.abrir('criar') }),
      el('p', { class: 'ini-ja' }, 'Já tem uma conta?', el('button', { type: 'button', class: 'ini-link', text: 'Entrar', onclick: () => contaEmail.abrir('entrar') })));
  }
  // o __cmLogin já existe antes do Firebase chegar (scripts/cabeca/firebase.js): ele carrega e entra
  function entrarGoogle() { if (window.__cmLogin) window.__cmLogin(); }
  async function sair() {
    if (!(await confirmar('Sair da conta neste aparelho? A ficha continua aqui.', 'Sair'))) return;
    if (window.__cmLogout) window.__cmLogout();
  }

  // ---------- configurações (engrenagem) ----------
  function pintarConfig() {
    const lig = efeitosLigados();
    const x = el('button', { type: 'button', class: 'ini-x', 'aria-label': 'Fechar', title: 'Fechar (Esc)', html: IC_X, onclick: () => alternarConfig(false) });
    const contaG = conta
      ? [el('p', { text: `Conectado como ${conta.nome || conta.email || 'você'}.` }), el('button', { type: 'button', class: 'ini-bt claro', text: 'Sair da conta', onclick: () => sair() })]
      : semConta ? [el('p', { text: 'A conta não está disponível neste endereço.' })]
        : [el('p', { text: 'Você está navegando como visitante.' }), el('button', { type: 'button', class: 'ini-bt roxo', text: 'Entrar na conta', onclick: () => { alternarConfig(false); contaEmail.abrir('entrar'); } })];
    cfg.replaceChildren(x, el('span', { class: 'ini-rot', text: 'Preferências gerais' }), el('h2', { class: 'ini-tit', id: 'ini-config-tit', text: 'Configurações' }),
      el('p', { class: 'ini-txt', text: 'Personalize a aparência da tela inicial e gerencie sua conta.' }),
      el('div', { class: 'ini-grupo' }, el('span', { class: 'ini-rot', text: 'Aparência' }),
        el('button', { type: 'button', class: 'ini-bt claro ini-efeitos', 'aria-pressed': String(lig), text: `Efeitos arcanos: ${lig ? 'ligados' : 'desligados'}`,
          onclick: () => { try { localStorage.setItem(EFEITOS, lig ? '0' : '1'); } catch { /* ok */ } aplicarEfeitos(); pintarConfig(); cfg.querySelector('.ini-efeitos').focus(); } })),
      el('div', { class: 'ini-grupo' }, el('span', { class: 'ini-rot', text: 'Conta' }), ...contaG));
  }
  function alternarConfig(abrir) {
    const bt = tela.querySelector('.ini-engrenagem');
    const abre = abrir === undefined ? cfg.hidden : abrir;
    if (abre) { pintarConfig(); cfg.hidden = false; bt.setAttribute('aria-expanded', 'true'); cfg.querySelector('.ini-efeitos').focus({ preventScroll: true }); }
    else if (!cfg.hidden) { cfg.hidden = true; bt.setAttribute('aria-expanded', 'false'); bt.focus({ preventScroll: true }); }
  }
  const aplicarEfeitos = () => tela.classList.toggle('efeitos', efeitosLigados());

  // ---------- abrir e fechar ----------
  function barraDoCelular(c, aberta) { const m = document.querySelector('meta[name="theme-color"]'); if (m && c) m.content = c; document.documentElement.classList.toggle('ini-aberta', !!aberta); }
  function abrir() {
    montar();
    if (typeof openMenu === 'function') openMenu(false);
    if (tela.hidden) voltarFoco = document.activeElement;
    cfg.hidden = true; tela.querySelector('.ini-engrenagem').setAttribute('aria-expanded', 'false');
    tela.hidden = false;
    barraDoCelular('#24132B', true); // a barra de cima do celular no roxo do fundo, não na cor do site
    modo = null; ajustar();
    aplicarEfeitos();
    pintarConta();
    // já deixa marcado o RPG aberto (quem volta só toca em Começar); primeira vez de todas, nada marcado
    const ultimo = primeiraVez() ? ler('sk-sistema') : SISTEMA.id;
    marcar(ultimo && pronto(ultimo) ? ultimo : null, true);
    tela.scrollTop = 0;
    (marcado ? tela.querySelector('.ini-comecar') : tela).focus({ preventScroll: true });
  }

  // na primeira visita não tem pra onde voltar: só fecha escolhendo
  function fechar() {
    if (!tela || tela.hidden || primeiraVez()) return false;
    tela.hidden = true;
    barraDoCelular(typeof corDaFicha === 'function' ? corDaFicha() : null);
    const v = voltarFoco; voltarFoco = null;
    if (v && v.isConnected && v.getClientRects().length && !v.closest('#menu:not(.open)')) v.focus({ preventScroll: true });
    return true;
  }

  function escolher(id) {
    if (id !== SISTEMA.id) { trocarSistema(id); return; }
    // o RPG que já está carregado: só anota a escolha e segue
    try { localStorage.setItem('sk-sistema', id); } catch { /* sem armazenamento */ }
    raiz.classList.remove('sk-escolher');
    fechar();
    // depois do RPG vem sempre a entrada da Comunidade (sessões; irEntrada em comunidade/painel.js), de onde quer que a
    // pessoa tenha aberto esta tela. Fechar com o Esc ou o voltar, sem escolher, continua onde ela estava
    dispatchEvent(new Event('sk-rpg-escolhido'));
  }

  aoEsc(90, () => {
    if (!tela || tela.hidden) return false;
    if (!cfg.hidden) { alternarConfig(false); return true; }
    fechar();
    return true; // na primeira visita o Esc não passa pra trás da tela
  });
  // clicar fora das configurações fecha
  document.addEventListener('pointerdown', (e) => {
    if (cfg && !cfg.hidden && !cfg.contains(e.target) && !e.target.closest('.ini-engrenagem')) alternarConfig(false);
  });

  for (const b of document.querySelectorAll('#btn-rpg')) b.addEventListener('click', abrir);
  // os Termos abrem por cima desta tela; aceitos, o foco volta pra ela (Começar, se já tem RPG marcado)
  addEventListener('sk-termos-aceito', () => { if (tela && !tela.hidden) (marcado ? tela.querySelector('.ini-comecar') : tela).focus({ preventScroll: true }); });
  if (primeiraVez()) abrir();
  return { abrir, fechar, aberta: () => !!tela && !tela.hidden };
})();
function abrirEscolhaRpg() { escolhaRpg.abrir(); }
