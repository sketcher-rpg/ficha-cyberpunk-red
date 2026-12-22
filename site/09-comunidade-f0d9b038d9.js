
/* ================= COMUNIDADE =================
   Sessões no Firebase (Firestore) entre o mestre e os jogadores.
   O mestre cria o conteúdo (cidade, lugares, NPCs, missões); a mesa escreve e desenha no quadro da
   História, conversa no chat da mesa e com os NPCs (o mestre responde) e aceita missões. */
(function () {
  'use strict';
  const SECS = [['historia', 'História'], ['npcs', 'NPCs'], ['chat', 'Chat'], ['missoes', 'Missões'], ['perfil', 'Perfis'], ['ferramentas', 'Ferramentas']];
  const NOME_SEC = Object.fromEntries(SECS.map((s) => [s[0], s[1]]));
  const TIPOS_LOCAL = { distrito: 'Distrito', local: 'Ponto de interesse', evento: 'Evento' };
  const TIPOS_MISSAO = { individual: 'Individual', comunidade: 'Comunitária', evento: 'Evento temporário' };
  const CORES = ['#ff2a6d', '#05d9e8', '#f2a900', '#3fae5a', '#9b59cf', '#e06c1f', '#ffffff'];
  const REL = [[-3, 'Hostil'], [-2, 'Hostil'], [-1, 'Desconfiado'], [0, 'Neutro'], [1, 'Amigável'], [2, 'Aliado'], [3, 'Aliado fiel']];
  const NIVEIS = [[0, 'Ninguém'], [10, 'Conhecido nas ruas'], [25, 'Respeitado'], [50, 'Nome de peso'], [100, 'Lenda de rua']];

  const S = {
    db: null, user: null, assets: null, me: null, mestre: false, comoPlayer: false, escreve: true, erro: null, lento: false,
    d: { quadro: [], quadroConf: null, mapa: null, locais: [], npcs: [], chat: [], missoes: [], aceites: [], rep: {}, perfis: {}, muralAntigo: null, pistasAntigas: null, conversas: [], minhaConv: null, msgs: [], thread: [], fichas: [], fichasM: [], ataques: [], ordem: null },
    visto: null, nomes: {}, sec: 'historia', aberto: false, carregou: new Set(), conhecidos: null,
    ui: {}, rascCom: {}, npcAberto: null, chatNpc: null, threadDe: null, subThread: null,
    sess: null, subsSala: [], lob: { pedFB: {}, codigos: {}, papel: null, minhas: [], membrosDe: {}, pedidosTodos: {}, meusPedidos: {}, sessDe: {}, meuMembro: {}, ger: null, busca: null, criando: false, conhecidosLob: null }, subsLob: {}, 
    missoesVer: 'abertas', perfilAberto: null,
  };

  // ---------- utilidades ----------
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (k === 'style') e.style.cssText = v;
      else if (k === 'value') e.value = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    // em linhas de detalhes, cada texto vira um item (senão os pedaços grudam)
    const solto = !!(props && props.class && /\bcm-meta\b/.test(props.class));
    for (const c of kids.flat(3)) if (c != null && c !== false) e.append(c.nodeType ? c : solto ? Object.assign(document.createElement('span'), { textContent: String(c) }) : String(c));
    return e;
  }
  // troca o conteúdo ignorando vazios (null/false)
  function rc(el, ...k) { el.replaceChildren(...k.flat(3).filter((x) => x != null && x !== false)); }
  // rótulo de botão: o sinal no começo (＋ ← ‹ × ✕) ou a › no fim viram o ícone do artista
  const SINAIS = { '＋': 'mais', '←': 'voltar', '‹': 'anterior', '×': 'remover', '✕': 'fechar' };
  const NOMES = { mais: 'Adicionar', voltar: 'Voltar', anterior: 'Anterior', remover: 'Remover', fechar: 'Fechar', proximo: 'Próximo' };
  function rotulo(b, txt) {
    txt = String(txt ?? '');
    const ini = /^([＋←‹×✕])\s*/u.exec(txt), fim = /\s*›$/.exec(txt);
    if (!ini && !fim) { b.textContent = txt; return b; }
    const meio = txt.slice(ini ? ini[0].length : 0, fim ? txt.length - fim[0].length : txt.length);
    const nome = ini ? SINAIS[ini[1]] : 'proximo';
    b.replaceChildren(...[ini ? icone(nome) : null, meio ? h('span', { text: meio }) : null, fim ? icone('proximo') : null].filter(Boolean));
    if (!meio) { b.classList.add('cm-so-ic'); if (!b.hasAttribute('aria-label')) b.setAttribute('aria-label', NOMES[nome]); }
    return b;
  }
  const btn = (txt, on, cls = '', desligado = false) => rotulo(h('button', { type: 'button', class: `cm-btn ${cls}`, onclick: on, disabled: !!desligado }), txt);
  const agora = () => Date.now();
  function quando(ts) {
    if (!ts) return '';
    const s = Math.round((agora() - ts) / 1000);
    if (s < 60) return 'agora';
    if (s < 3600) return `há ${Math.round(s / 60)} min`;
    if (s < 86400) return `há ${Math.round(s / 3600)} h`;
    if (s < 86400 * 7) return `há ${Math.round(s / 86400)} d`;
    return new Date(ts).toLocaleDateString('pt-BR');
  }
  const iniciais = (t) => (t || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0] || '').join('').toUpperCase() || '?';
  const imgSrc = (id) => (window.__cmBlob && window.__cmBlob[id]) || (window.__cmCarregarImg ? window.__cmCarregarImg(id) : '/_blob/' + encodeURIComponent(id));
  function avatar(txt, img, cls = 'cm-av') {
    const a = h('div', { class: cls });
    if (img) a.append(h('img', { src: imgSrc(img), alt: '' })); else a.textContent = iniciais(txt);
    return a;
  }
  const norm = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const corte = (t, n) => { t = (t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  const byId = (lista, id) => lista.find((x) => x.id === id);
  const npcDe = (id) => byId(S.d.npcs, id);
  const npcNome = (id) => (npcDe(id) && npcDe(id).nome) || 'NPC';
  const localDe = (id) => byId(S.d.locais, id);

  function nome(uid) {
    if (!uid) return 'Alguém';
    const p = S.d.perfis[uid];
    return (p && p.apelido) || S.nomes[uid] || 'Alguém';
  }
  const spanNome = (uid) => h('span', { class: 'cm-nome', 'data-uid': uid || '', text: nome(uid) });
  let resolvendo = false;
  async function resolverNomes() {
    if (resolvendo || !S.user || !S.user.profiles) return;
    const ids = [...new Set([...document.querySelectorAll('#comu [data-uid], .cm-toasts [data-uid]')].map((e) => e.dataset.uid))].filter((id) => id && !(id in S.nomes));
    if (!ids.length) return;
    resolvendo = true;
    try { const ps = await S.user.profiles(ids); for (const id of ids) S.nomes[id] = (ps && ps[id] && ps[id].name) || ''; } catch { for (const id of ids) S.nomes[id] = ''; }
    resolvendo = false;
    document.querySelectorAll('#comu [data-uid], .cm-toasts [data-uid]').forEach((e) => { e.textContent = nome(e.dataset.uid); });
  }

  // ---------- avisos (toasts) e erros ----------
  const toasts = h('div', { class: 'cm-toasts', 'aria-live': 'polite' });
  // no celular os avisos descem do alto, logo embaixo da barra que está na tela (a da sala ou a da ficha): embaixo eles
  // cobriam o campo do chat e o Enviar. O CSS só usa a medida no celular (folha.css); no PC eles seguem no canto.
  function porAvisos() {
    let y = 0;
    if (S.aberto) y = corpo.getBoundingClientRect().top;
    else { const b = document.querySelector('.toolbar'), r = b && b.getBoundingClientRect(); if (r && r.width > r.height) y = Math.max(0, r.bottom); } // deitado, a barra da ficha fica de lado
    toasts.style.setProperty('--cm-av-topo', Math.round(y) + 'px');
  }
  function toast(titulo, txt, onclick) {
    porAvisos();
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

  // ---------- imagens (mestre) ----------
  async function reduzir(file, max) {
    // GIF e AVIF vão como estão, menos fora da sala (a foto do perfil tem que ser pequena: vira JPEG)
    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type) && (S.sess || file.size <= 512 * 1024)) return file;
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
  }
  async function enviarImagem(file, max = 1600) {
    if (!S.assets && S.me) { try { S.assets = await claude.use('assets'); } catch { /* sem servidor */ } } // fora da sala (foto do perfil)
    if (!S.assets) throw { code: 'invalid_argument' };
    const r = await S.assets.upload(await reduzir(file, max));
    return r.id;
  }
  function campoImagem(atual, rotulo = 'Imagem') {
    let id = atual || null;
    const prev = h('div', { class: 'cm-row' });
    const pinta = () => { rc(prev, id ? h('img', { src: imgSrc(id), alt: '', style: 'max-width:120px;max-height:90px;border:2px solid var(--red)' }) : h('span', { class: 'cm-sub', text: 'sem imagem' }), id ? btn('Tirar', () => { id = null; pinta(); }, 'cm-mini cm-perigo') : null); };
    const inp = h('input', { type: 'file', accept: 'image/*', style: 'display:none' });
    const st = h('span', { class: 'cm-sub' });
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      st.textContent = 'Enviando…';
      try { id = await enviarImagem(f); st.textContent = ''; pinta(); } catch (e) { st.textContent = ''; falhou(e); }
      inp.value = '';
    });
    pinta();
    const el = h('div', { class: 'cm-lbl' }, rotulo, prev, h('div', { class: 'cm-row' }, btn('Escolher imagem', () => inp.click(), 'cm-mini'), st, inp));
    return { el, valor: () => id };
  }

  // ---------- painel e menu ----------
  const painel = h('section', { id: 'comu', hidden: true, 'aria-label': 'Comunidade' });
  const appBtn = h('button', { type: 'button', class: 'cm-app', 'aria-label': 'Menu principal', title: 'Menu principal', onclick: () => openMenu(true) }, icone('menu', 'so'), h('b', { class: 'cm-dot', 'data-total': '' }));
  const papel = h('span', { class: 'cm-papel' });
  const titulo = h('div', { class: 'cm-tit' }, h('small', { text: 'Comunidade' }), h('span', { class: 'cm-cidade', text: 'Cidade' }));
  // a barra de abas tem dois lados: o da mesa (História, NPCs…) e o do mestre (as ferramentas). O interruptor Mestre,
  // no fim da barra, troca um pelo outro; ligado = a seção Ferramentas aberta.
  const FERR_ABAS = [['fichas', 'Fichas'], ['combate', 'Combate'], ['geradores', 'Geradores', true], ['netrun', 'Netrun', true]];
  const interruptor = h('button', { type: 'button', class: 'cm-interruptor', role: 'switch', 'aria-checked': 'false', 'data-sec': 'ferramentas', title: 'Ferramentas do mestre',
    onclick: () => { if (S.sec === 'ferramentas' && S.aberto) abrir(S.secMesa || 'historia'); else abrir('ferramentas'); } },
  h('span', { class: 'cm-int-rot', text: 'Mestre' }), h('span', { class: 'cm-int-trilho', 'aria-hidden': 'true' }, h('span', { class: 'cm-int-bola' })), h('b', { class: 'cm-n', 'data-n': 'ferramentas' }));
  const tabs = h('nav', { class: 'cm-tabs', role: 'tablist', 'aria-label': 'Seções da comunidade' },
    SECS.filter(([k]) => k !== 'ferramentas').map(([k, n]) => h('button', { type: 'button', class: 'cm-tab', role: 'tab', 'data-sec': k, onclick: () => abrir(k) }, n, h('b', { class: 'cm-n', 'data-n': k }))),
    FERR_ABAS.map(([k, n, cpr]) => h('button', { type: 'button', class: 'cm-tab cm-tab-mestre', role: 'tab', 'data-ferr': k, 'data-cpr': cpr ? '1' : null, hidden: true, onclick: () => { S.ferrVer = k; abrir('ferramentas'); } }, n)),
    h('button', { type: 'button', class: 'cm-tab cm-tab-mestre cm-tab-como', 'data-ferr': 'como', hidden: true, onclick: () => verComoPlayer(true) }, 'Ver como player'),
    h('span', { class: 'cm-tabs-fim' }), interruptor);
  // quando as abas não cabem, a beirada com mais abas escondidas fica esmaecida (barra.css)
  function beiradaAbas() {
    const sobra = tabs.scrollWidth - tabs.clientWidth;
    tabs.style.setProperty('--cm-int', interruptor.getBoundingClientRect().width + 'px');
    tabs.classList.toggle('cm-mais-e', tabs.scrollLeft > 4);
    tabs.classList.toggle('cm-mais-d', tabs.scrollLeft < sobra - 4);
  }
  tabs.addEventListener('scroll', beiradaAbas, { passive: true });
  // a tela girou, ou uma aba mudou de tamanho (o número de novidades)
  if (window.ResizeObserver) { const ro = new ResizeObserver(beiradaAbas); ro.observe(tabs); for (const t of tabs.children) ro.observe(t); }
  let abaMarcada = null;
  // qual lado da barra aparece e qual aba fica marcada
  function pintarAbas() {
    const ferr = S.sec === 'ferramentas' && S.mestre;
    const ver = FERR_ABAS.some(([k, , cpr]) => k === S.ferrVer && (!cpr || SISTEMA.geradores)) ? S.ferrVer : 'fichas';
    interruptor.hidden = !S.mestre;
    interruptor.setAttribute('aria-checked', String(ferr)); interruptor.classList.toggle('on', ferr);
    tabs.classList.toggle('cm-tabs-mestre', ferr);
    let marcada = null;
    tabs.querySelectorAll('.cm-tab').forEach((t) => {
      const k = t.dataset.sec, f = t.dataset.ferr;
      const on = f ? (ferr && f === ver) : (!ferr && k === S.sec);
      t.hidden = f ? (!ferr || (t.dataset.cpr && !SISTEMA.geradores)) : ferr;
      t.classList.toggle('on', on); if (t.getAttribute('role') === 'tab') t.setAttribute('aria-selected', on);
      if (on) marcada = t;
    });
    beiradaAbas();
    if (!S.aberto || tabs.hidden) abaMarcada = null; // barra fora da tela perde a rolagem: na volta, leva de novo até a aba
    // a aba que acabou de abrir vai pro meio (as vizinhas aparecem); quem rolou a barra com o dedo não é puxado de volta
    else if (marcada && marcada !== abaMarcada) { abaMarcada = marcada; marcada.scrollIntoView({ block: 'nearest', inline: 'center' }); }
  }
  // novidades: sino na barra, com painel suspenso
  // novidades: sino na barra da Comunidade e na barra da ficha (vai junto pra todo lado), com painel suspenso
  const sinos = [];
  function novoSino() {
    const b = h('button', { type: 'button', class: 'cm-sino', 'aria-label': 'Novidades', title: 'Novidades', 'aria-expanded': 'false', onclick: (e) => { e.stopPropagation(); alternarSino(undefined, b); } });
    b.append(icone('sino'), h('b', { class: 'cm-n', 'data-total': '' }));
    sinos.push(b); return b;
  }
  // conta: avatar + papel; abre o menu com sessões, papel, modo escuro e troca de conta
  const contas = [];
  function novaConta() {
    const b = h('button', { type: 'button', class: 'cm-conta', 'aria-label': 'Conta e sessões', title: 'Conta e sessões', 'aria-expanded': 'false', onclick: (e) => { e.stopPropagation(); alternarConta(undefined, b); } },
      h('span', { class: 'cm-av' }), h('span', { class: 'cm-conta-txt' }, h('b', { class: 'cm-conta-nome' }), h('small', { class: 'cm-conta-papel' })), h('i', { class: 'cm-conta-seta', 'aria-hidden': 'true', text: '▾' }));
    contas.push(b); return b;
  }
  const sinoBtn = novoSino(), contaBtn = novaConta();
  const sinoBtnT = novoSino(), contaBtnT = novaConta();
  // na barra da leitura de livros (que cobre a barra da ficha) a conta também aparece, só com a foto
  const contaBtnL = novaConta(); contaBtnL.classList.add('cm-conta-leitura');
  // na entrada da Comunidade (PC) a conta sai da barra de cima e fica no alto da coluna da direita
  const contaBtnE = novaConta(); contaBtnE.classList.add('cm-conta-entrada');
  // na barra da ficha a conta aparece sempre (antes só depois de escolher Mestre/Player ou entrar numa sessão)
  sinoBtnT.hidden = true;
  const barraT = h('span', { class: 'cm-tb' }, sinoBtnT, contaBtnT);
  const sinoPainel = h('div', { class: 'cm-sino-painel cm-pop', hidden: true, role: 'dialog', 'aria-label': 'Novidades', onclick: (e) => e.stopPropagation() });
  const contaPainel = h('div', { id: 'cm-conta-painel', class: 'cm-sino-painel cm-pop cm-conta-painel', hidden: true, role: 'dialog', 'aria-label': 'Conta e sessões', onclick: (e) => e.stopPropagation() });
  const corpo = h('div', { class: 'cm-body' });
  const avisoLento = h('div', { class: 'cm-aviso cm-lento', hidden: true, text: 'Sem resposta do servidor ainda. Confira a internet.' });
  // o mestre vendo a sessão como um player vê (Ferramentas → Ver como player)
  const barraComo = h('div', { class: 'cm-como', hidden: true, role: 'status' }, h('span', { text: 'Você está vendo a sessão como um player vê. Nada é gravado.' }),
    h('button', { type: 'button', class: 'cm-btn cm-mini cm-pri', text: 'Voltar pro mestre', onclick: () => verComoPlayer(false) }));
  painel.append(h('header', { class: 'cm-top' }, h('div', { class: 'cm-bar' }, appBtn, titulo, h('span', { style: 'flex:1' }), sinoBtn, contaBtn), tabs), barraComo, avisoLento, corpo);
  const fecharPops = () => { if (!sinoPainel.hidden) alternarSino(false); if (!contaPainel.hidden) alternarConta(false); };
  document.addEventListener('click', fecharPops);
  aoEsc(60, () => { if (sinoPainel.hidden && contaPainel.hidden) return false; fecharPops(); return true; });
  addEventListener('resize', fecharPops);

  function abrir(sec) {
    if (sec && sec !== S.sec) { S.npcAberto = null; S.chatNpc = null; fecharThread(); S.perfilAberto = null; }
    if (sec === 'mural' || sec === 'mapa') sec = 'historia'; // nomes de antes (links e avisos guardados)
    if (sec === 'pistas') sec = 'chat'; // as Pistas deram lugar ao Chat da mesa
    S.sec = (sec && SECOES[sec] && NOME_SEC[sec]) ? sec : (SECOES[S.sec] && NOME_SEC[S.sec] ? S.sec : 'historia');
    if (S.sec === 'ferramentas' && !S.mestre) S.sec = 'historia';
    if (S.sec !== 'ferramentas') S.secMesa = S.sec;
    S.aberto = true; S.verLobby = false;
    if (S.sess) S.lob.fichas = false; // entrou na sala: saiu da página Fichas
    painel.hidden = false; marca.hidden = !(S.sess && !S.mestre && !marca.hidden);
    document.body.classList.add('comu-on');
    if (typeof openMenu === 'function') openMenu(false);
    pintarAbas();
    montar();
    marcarMenu();
    porAvisos();
  }
  // menu principal: com a Comunidade aberta, quem fica marcado é ela (e não a página da ficha que está por baixo)
  function marcarMenu() {
    const pags = [...document.querySelectorAll('#menu .tab')];
    const itensC = [...document.querySelectorAll('#menu .cm-go')];
    if (S.aberto) {
      pags.forEach((t) => t.classList.remove('active'));
      itensC.forEach((b) => b.classList.toggle('active', !noLobby() ? b.dataset.sec === S.sec : !b.dataset.sec));
    } else {
      itensC.forEach((b) => b.classList.remove('active'));
      const i = [...document.querySelectorAll('.sheet')].findIndex((x) => x.classList.contains('active'));
      pags.forEach((t, k) => t.classList.toggle('active', k === i));
    }
  }
  // a ficha fica escondida (html.cm-gate) até a pessoa escolher Mestre ou Player
  function liberarFicha() {
    if (!document.documentElement.classList.contains('cm-gate')) return;
    document.documentElement.classList.remove('cm-gate');
    window.dispatchEvent(new Event('cm-gate-fim'));
  }
  function fechar() {
    liberarFicha();
    if (!S.aberto) return;
    S.aberto = false; painel.hidden = true; abaMarcada = null; document.body.classList.remove('comu-on'); fecharThread();
    alternarSino(false);
    marcarMenu();
    pintarMarca();
    porAvisos();
    window.dispatchEvent(new Event('cm-fechou')); // a página da ficha ficou visível agora
  }
  window.__comuAbrir = abrir;
  window.__comuEstado = S;
  // pro voltar do aparelho (nucleo/voltar.js): onde a pessoa está na Comunidade e como voltar pra lá
  window.__comuLugar = {
    atual() {
      if (!S.aberto) return null;
      if (S.sess && !S.verLobby) return 'sala:' + S.sec;
      const p = S.lob.papel || '';
      if (S.lob.fichas) return 'fichas';
      if (S.me && S.lob.editarPerfil) return 'perfil:' + p;
      return p ? 'lobby:' + p : 'entrada';
    },
    ir(l) {
      if (!l) { fechar(); return; }
      if (l.startsWith('sala:')) { if (S.sess) abrir(l.slice(5)); return; }
      // entrada, sessões e perfil: a lista (a sessão atual, se tiver, continua ligada por baixo)
      if (!S.aberto || (S.sess && !S.verLobby)) irLobby();
      if (l === 'fichas') { voltarPraFichas(); return; }
      if (S.lob.fichas) { S.lob.fichas = false; if (l === 'entrada' && !S.lob.papel) { atualizarLobby(); pintarTopo(); return; } }
      const papel = l === 'entrada' ? null : l.slice(l.indexOf(':') + 1) || null;
      S.lob.editarPerfil = l.startsWith('perfil:');
      if ((S.lob.papel || null) !== papel) trocarPapel(papel); else { atualizarLobby(); pintarTopo(); }
    },
  };

  // ---------- montagem das seções ----------
  const moldura = criarMoldura(); // a folha do painel
  let wrap = null;
  function montar() {
    rc(corpo, );
    wrap = h('div', { class: 'cm-wrap' });
    corpo.append(h('div', { class: 'cm-folha' }, moldura.svg, wrap));
    moldura.seguir(wrap.parentNode);
    corpo.scrollTop = 0;
    S.ui = {};
    pintarTopo();
    if (!S.sess && (!S.lob.papel || S.lob.fichas)) { montarLobby(wrap); wrap.append(rodape('00', 'Comunidade')); return; } // a escolha e as Fichas não dependem da conexão
    if (S.erro) { wrap.append(semAcesso(), h('div', { class: 'cm-row', style: 'justify-content:center' }, btn('Abrir a ficha', fechar, 'cm-pri'))); return; }
    if (!S.db && !S.semConta) { wrap.append(h('div', { class: 'cm-vazio', text: 'Conectando…' })); return; }
    pintarTopo();
    if (noLobby()) { montarLobby(wrap); wrap.append(rodape('00', 'Comunidade')); return; }
    // sala: conteúdo da seção + coluna de resumo ao lado (no PC)
    const principal = h('div', { class: 'cm-principal' });
    S.ui.lado = h('aside', { class: 'cm-lado', 'aria-label': 'Resumo da sessão' });
    wrap.classList.add('cm-com-lado');
    wrap.append(principal, S.ui.lado);
    SECOES[S.sec].montar(principal);
    wrap.append(rodape(String(SECS.findIndex(([k]) => k === S.sec) + 1).padStart(2, '0'), S.sess.nome || 'Sessão'));
    atualizar();
  }
  const rodape = (n, txt) => h('footer', { class: 'cm-rodape', 'aria-hidden': 'true' }, h('b', { text: n }), h('span', { class: 'cm-estatica' }), h('small', { text: txt }));
  // coluna lateral: o que está rolando nas outras seções, pra não precisar ficar trocando de aba
  function pintarLado() {
    const L = S.ui.lado; if (!L) return;
    const bloco = (tit, sec, itensB, vazio) => h('div', { class: 'cm-bloco' },
      h('button', { type: 'button', class: 'cm-faixa cm-faixa-link', onclick: () => abrir(sec) }, tit, h('b', { class: 'cm-n', 'data-n': sec })),
      h('div', { class: 'cm-lista cm-mini-lista' }, itensB.length ? itensB : h('div', { class: 'cm-vazio', text: vazio })));
    const lin = (txt, sub, fn) => h('button', { type: 'button', class: 'cm-linha', onclick: fn }, h('span', { class: 'cm-linha-txt' }, h('b', { text: txt }), sub ? h('small', { text: sub }) : null));
    const out = [];
    if (S.sec !== 'missoes') out.push(bloco('Missões abertas', 'missoes', S.d.missoes.filter((m) => m.status !== 'concluida').slice(0, 4).map((m) => lin(m.titulo, TIPOS_MISSAO[m.tipo], () => abrir('missoes'))), 'Nenhuma aberta.'));
    if (S.sec !== 'chat') out.push(bloco('Chat da mesa', 'chat', S.d.chat.slice(-3).map((m) => lin(corte(m.texto, 80), `${m.autor === S.me ? 'Você' : m.autor === S.sess.gm ? 'Mestre' : nome(m.autor)} · ${quando(m.ts)}`, () => abrir('chat'))), 'Nenhuma mensagem ainda.'));
    if (S.sec !== 'npcs') {
      const vis = S.d.npcs.filter((n) => S.mestre || !n.oculto).slice(0, 6);
      out.push(h('div', { class: 'cm-bloco' }, h('button', { type: 'button', class: 'cm-faixa cm-faixa-link', onclick: () => abrir('npcs') }, 'NPCs', h('b', { class: 'cm-n', 'data-n': 'npcs' })),
        vis.length ? h('div', { class: 'cm-mini-npcs' }, vis.map((n) => h('button', { type: 'button', class: 'cm-mini-npc', title: n.nome, onclick: () => { abrir('npcs'); S.npcAberto = n.id; atualizar(); } }, avatar(n.nome, n.img), h('span', { text: n.nome })))) : h('div', { class: 'cm-vazio', text: 'Nenhum ainda.' })));
    }
    const mesa = [S.sess.gm, ...membrosSala()];
    out.push(h('div', { class: 'cm-bloco' }, h('div', { class: 'cm-faixa' }, `Na mesa (${mesa.length})`),
      h('div', { class: 'cm-lista cm-mini-lista' }, mesa.map((u) => h('div', { class: 'cm-linha cm-linha-fixa' }, h('span', { class: 'cm-linha-txt' }, h('b', null, spanNome(u)), u === S.sess.gm ? h('small', { text: 'mestre' }) : (S.d.perfis[u] && S.d.perfis[u].personagem ? h('small', { text: S.d.perfis[u].personagem }) : null)))))));
    rc(L, ...out);
    badges();
  }
  let pendente = false;
  function atualizar() {
    if (!S.aberto || !wrap) return;
    const a = document.activeElement;
    if (a && wrap.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest('[data-vivo]')) { pendente = true; return; }
    if (noLobby()) { atualizarLobby(); return; }
    SECOES[S.sec].atualizar();
    pintarLado();
    marcarVisto(S.sec);
    resolverNomes();
  }
  painel.addEventListener('focusout', () => { if (pendente) setTimeout(() => { if (pendente && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-vivo]'))) { pendente = false; atualizar(); } }, 50); });
  function semAcesso() {
    if (window.__cmSemConfig) return h('div', { class: 'cm-vazio', text: 'A Comunidade ainda não foi configurada neste site (falta o firebase-config.js).' });
    const txt = S.erro === 'fora'
      ? 'A Comunidade só funciona com a ficha aberta pelo site, não como arquivo.'
      : 'Sem conexão com o servidor. Confira a internet e recarregue a página.';
    return h('div', { class: 'cm-vazio', text: txt });
  }

  // ---------- NOVIDADES / notificações ----------
  function itens() {
    const me = S.me, it = [];
    if (!S.sess) return it;
    const add = (sec, id, ts, txt, autor, abrirFn) => { if (!ts || (autor && autor === me)) return; it.push({ sec, id, ts, txt, abrirFn }); };
    (S.d.quadro || []).filter((q) => q.tipo !== 'traco').forEach((q) => add('historia', 'q' + q.id, q.ts, `${q.autor === S.sess.gm ? 'O mestre' : nome(q.autor)} pôs ${q.tipo === 'imagem' ? 'uma imagem' : 'um texto'} na história`, q.autor));
    if (S.d.mapa && S.d.mapa.ts) add('historia', 'mapa', S.d.mapa.ts, 'O mestre atualizou a cidade', S.d.mapa.autor);
    S.d.locais.forEach((l) => add('historia', 'l' + l.id, l.ts, `${TIPOS_LOCAL[l.tipo] || 'Local'}: ${l.nome}`, l.autor));
    S.d.npcs.filter((n) => S.mestre || !n.oculto).forEach((n) => add('npcs', 'n' + n.id, n.ts, `NPC: ${n.nome}`, n.autor, () => { S.npcAberto = n.id; }));
    if (S.mestre) S.d.conversas.forEach((c) => { if (c.ultimoDe === 'jogador') add('npcs', 'cv' + c.id + c.ultimoTs, c.ultimoTs, `${nome(c.id)} → ${npcNome(c.ultimoNpc)}: “${corte(c.ultimoTexto, 50)}”`, null, () => { abrirThread(c.id); }); });
    else S.d.msgs.forEach((m) => { if (m.de === 'npc') add('npcs', 'm' + m.id, m.ts, `${npcNome(m.npc)} respondeu: “${corte(m.texto, 50)}”`, null, () => { S.chatNpc = m.npc; S.npcAberto = m.npc; }); });
    S.d.chat.forEach((m) => add('chat', 'c' + m.id, m.ts, `${m.autor === S.sess.gm ? 'Mestre' : nome(m.autor)}: “${corte(m.texto, 60)}”`, m.autor));
    S.d.missoes.forEach((m) => add('missoes', 'ms' + m.id, m.ts, `Missão${m.status === 'concluida' ? ' concluída' : ''}: ${m.titulo}`, m.autor));
    if (S.mestre) S.d.aceites.forEach((a) => add('missoes', 'a' + a.id + a.ts, a.ts, `${nome(a.autor)} ${a.estado === 'entregue' ? 'entregou' : 'aceitou'} uma missão`, a.autor));
    const r = S.me && S.d.rep[S.me];
    if (r && r.ts) add('perfil', 'rep' + r.ts, r.ts, 'O mestre mexeu na sua reputação', r.autor === me ? null : r.autor);
    return it.sort((a, b) => b.ts - a.ts);
  }
  function irPara(x) { abrir(x.sec); if (x.abrirFn) { x.abrirFn(); atualizar(); } }
  // a História juntou o Mural e o Mapa: o que já tinha sido visto lá continua visto
  const vistoEm = (sec) => (S.visto[sec] || (sec === 'historia' ? Math.max(S.visto.mural || 0, S.visto.mapa || 0) : 0));
  const naoVistos = () => (S.visto ? itens().filter((x) => x.ts > vistoEm(x.sec)) : []);
  function badges() {
    const nv = naoVistos();
    const por = {};
    nv.forEach((x) => { por[x.sec] = (por[x.sec] || 0) + 1; });
    por.novidades = nv.length;
    const lob = contaLobby();
    const fmt = (n) => (n ? (n > 99 ? '99+' : String(n)) : '');
    document.querySelectorAll('[data-n]').forEach((b) => { b.textContent = fmt(por[b.dataset.n] || 0); });
    document.querySelectorAll('[data-lob]').forEach((b) => { b.textContent = fmt(lob); });
    document.querySelectorAll('[data-total]').forEach((b) => { b.textContent = fmt(nv.length + lob); });
    pintarSino(); pintarConta();
    // avisos de coisas que chegaram agora (só depois da primeira carga)
    if (buscandoNomes) return;
    if (!S.conhecidos) { if (S.visto && [...S.carregou].filter((k) => !k.startsWith('lob:')).length >= 6) { S.conhecidos = new Set(itens().map((x) => x.sec + x.id + x.ts)); } return; }
    const novos = nv.filter((x) => !S.conhecidos.has(x.sec + x.id + x.ts));
    itens().forEach((x) => S.conhecidos.add(x.sec + x.id + x.ts));
    const mostrar = novos.filter((x) => !(S.aberto && S.sec === x.sec));
    mostrar.slice(0, 3).forEach((x) => toast(NOME_SEC[x.sec], x.txt, () => irPara(x)));
    if (mostrar.length > 3) toast('Novidades', `Mais ${mostrar.length - 3} coisas novas`, () => { abrir(); alternarSino(true); });
  }
  let tVisto = null;
  function marcarVisto(sec) {
    if (!S.visto || !S.me || sec === 'novidades') return;
    const max = Math.max(0, ...itens().filter((x) => x.sec === sec).map((x) => x.ts));
    if (!max || vistoEm(sec) >= max) return;
    S.visto = { ...S.visto, [sec]: max };
    badges();
    clearTimeout(tVisto);
    tVisto = setTimeout(() => salvarVisto(), 1200);
  }
  let gravandoVisto = false;
  async function salvarVisto() {
    if (gravandoVisto) { tVisto = setTimeout(salvarVisto, 800); return; }
    gravandoVisto = true;
    try { await S.db.doc(`data/users/${S.me}/visto-${S.sess.id}`).set({ ...S.visto }); } catch { /* sem permissão de escrita: os avisos ficam só nesta visita */ }
    gravandoVisto = false;
  }
  function marcarTudo() {
    if (!S.visto) return;
    const v = { ...S.visto };
    for (const x of itens()) v[x.sec] = Math.max(v[x.sec] || 0, x.ts);
    S.visto = v; badges(); salvarVisto(); atualizar();
  }

  const SECOES = {};
  // painel suspenso preso no botão que abriu (barra de cima; na ficha deitada, a barra fica na lateral)
  function ancorar(p, b) {
    const r = b.getBoundingClientRect();
    p.style.left = p.style.right = p.style.top = '';
    if (document.body.classList.contains('land') && b.closest('.toolbar')) { p.style.left = Math.round(r.right + 8) + 'px'; p.style.top = Math.round(Math.max(8, Math.min(r.top, innerHeight - 320))) + 'px'; }
    else { const w = p.offsetWidth || 340; p.style.left = Math.round(Math.max(6, Math.min(r.right - w, innerWidth - w - 6))) + 'px'; p.style.top = Math.round(r.bottom + 8) + 'px'; }
  }
  const visivel = (b) => !!b && !b.hidden && b.getClientRects().length > 0;
  const botaoPadrao = (lista) => lista.find(visivel) || lista[0];
  let ancS = null, ancC = null;
  function alternarSino(abre, b) {
    const quer = abre === undefined ? sinoPainel.hidden : !!abre;
    if (quer) { if (!contaPainel.hidden) alternarConta(false); ancS = visivel(b) ? b : botaoPadrao(sinos); }
    sinoPainel.hidden = !quer;
    sinos.forEach((x) => { const on = quer && x === ancS; x.setAttribute('aria-expanded', String(on)); x.classList.toggle('on', on); });
    if (quer) { ancorar(sinoPainel, ancS); pintarSino(); }
  }
  // o tamanho dos botões mudou: o botão da conta mudou de tamanho, o painel acompanha
  addEventListener('sk-botoes', () => { if (!contaPainel.hidden && ancC) ancorar(contaPainel, ancC); });
  function alternarConta(abre, b) {
    const quer = abre === undefined ? contaPainel.hidden : !!abre;
    if (quer) { if (!sinoPainel.hidden) alternarSino(false); ancC = visivel(b) ? b : botaoPadrao(contas); }
    contaPainel.hidden = !quer;
    contas.forEach((x) => { const on = quer && x === ancC; x.setAttribute('aria-expanded', String(on)); x.classList.toggle('on', on); });
    if (quer) { ancorar(contaPainel, ancC); pintarConta(); ligarVisor(contaPainel); } else desligarVisor(contaPainel);
  }
  // ----- o menu da conta abre como um visor ligando (estilos/comunidade/conta-visor.css) -----
  // uma linha acende embaixo do botão, o vidro desce aos trancos com a linha de varredura na borda, as partes entram
  // uma atrás da outra tremendo e os títulos se decifram de símbolos. Só ao abrir; sem isso pra quem pede menos movimento.
  const SIMB_VISOR = '01<>/\\|[]{}#%&$*+=_?!^~';
  let visorT = 0, visorTx = null;
  function desligarVisor(p) {
    clearTimeout(visorT); p.classList.remove('cv-abre');
    if (visorTx) { visorTx.forEach((x) => { if (x.el.isConnected && x.el.textContent !== x.t) x.el.textContent = x.t; }); visorTx = null; }
  }
  function ligarVisor(p) {
    desligarVisor(p);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const partes = [...p.children];
    partes.forEach((c, i) => c.style.setProperty('--i', i));
    void p.offsetWidth; // recomeça se abrir de novo logo em seguida
    p.classList.add('cv-abre');
    const tx = visorTx = [...p.querySelectorAll('.cm-conta-rot, .cm-conta-id b')].filter((el) => el.childElementCount === 0)
      .map((el) => ({ el, t: el.textContent, i: Math.max(0, partes.indexOf(el.closest('#cm-conta-painel > *'))) }));
    const ini = performance.now();
    let ult = 0;
    const passo = (agora) => {
      if (visorTx !== tx) return;
      if (agora - ult >= 40) { // trancos, não liso
        ult = agora;
        let falta = false;
        for (const x of tx) {
          if (!x.el.isConnected) continue;
          const k = Math.min(1, Math.max(0, (agora - ini - 120 - x.i * 45) / 280));
          if (k < 1) falta = true;
          const n = Math.floor(k * x.t.length);
          x.el.textContent = [...x.t].map((c, j) => (c === ' ' || j < n ? c : SIMB_VISOR[Math.floor(Math.random() * SIMB_VISOR.length)])).join('');
        }
        if (!falta) { visorTx = null; return; }
      }
      requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
    visorT = setTimeout(() => desligarVisor(p), 120 + partes.length * 45 + 520);
  }
  function pintarSino() {
    if (sinoPainel.hidden) return;
    const nv = S.sess ? naoVistos() : [];
    const kNv = new Set(nv.map((x) => x.sec + '|' + x.id + '|' + x.ts));
    const recentes = S.sess ? itens().filter((x) => !kNv.has(x.sec + '|' + x.id + '|' + x.ts)).slice(0, 12) : [];
    const linha = (x, velho) => h('button', { type: 'button', class: 'cm-linha' + (velho ? ' cm-velho' : ''), onclick: () => { alternarSino(false); irPara(x); } },
      h('span', { class: 'cm-rot', text: NOME_SEC[x.sec] || '' }), h('span', { class: 'cm-linha-txt', text: x.txt }), h('span', { class: 'cm-quando', text: quando(x.ts) }));
    // pedidos de entrada nas sessões do mestre aparecem em qualquer tela
    const pedidos = [];
    S.lob.minhas.filter((ss) => !ss.encerrada).forEach((ss) => pendentesDe(ss).filter((x) => x.estado === 'pendente').forEach((x) => pedidos.push(
      h('button', { type: 'button', class: 'cm-linha', onclick: () => { alternarSino(false); irGerenciar(ss.id); } },
        h('span', { class: 'cm-rot', text: 'Pedido' }), h('span', { class: 'cm-linha-txt' }, spanNome(x.uid), ` quer entrar em “${ss.nome}”`), h('span', { class: 'cm-quando', text: x.it && x.it.ts ? quando(x.it.ts) : '' })))));
    rc(sinoPainel,
      h('div', { class: 'cm-sino-hd' }, h('span', { text: S.sess ? 'Novidades · ' + (S.sess.nome || 'Sessão') : 'Novidades' }), nv.length ? btn('Marcar como visto', () => { marcarTudo(); pintarSino(); }, 'cm-mini') : null),
      h('div', { class: 'cm-sino-lista' },
        pedidos.length ? [h('div', { class: 'cm-divisa', text: 'Pedidos de entrada' }), ...pedidos] : null,
        nv.length ? [pedidos.length ? h('div', { class: 'cm-divisa', text: 'Na sessão' }) : null, ...nv.slice(0, 60).map((x) => linha(x))]
          : !pedidos.length ? h('div', { class: 'cm-vazio', text: S.sess ? 'Nada novo.' : 'Nada novo. Quando você estiver numa sessão, as novidades da mesa aparecem aqui.' }) : null,
        recentes.length ? [h('div', { class: 'cm-divisa', text: 'Já visto' }), ...recentes.map((x) => linha(x, true))] : null));
  }
  function irGerenciar(sid) { fecharPops(); if (S.sess && !mestreDeVerdade()) sairSala(); if (S.lob.papel !== 'mestre') trocarPapel('mestre'); S.lob.ger = sid; irLobby(); }

  // ----- menu da conta: quem está logado, papel, trocar de sessão, modo escuro, trocar de conta -----
  const escuroOn = () => document.documentElement.classList.contains('cpr-escuro');
  const noLobby = () => !S.sess || !!S.verLobby;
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
  // ----- cor de destaque (secundária): rara, só no que precisa chamar o olho -----
  const DESTAQUE_KEY = 'cpr-destaque', DESTAQUE_PADRAO = '#fcee0a';
  const DESTAQUES = [['#fcee0a', 'Amarelo (padrão)'], ['#00f0ff', 'Ciano'], ['#ff2a6d', 'Rosa neon'], ['#39ff14', 'Verde'], ['#ff8a00', 'Laranja'], ['#f2f2f2', 'Branco']];
  const tintaDe = (hex) => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#0d0d0d' : '#ffffff'; };
  function destaqueAtual() { try { const v = localStorage.getItem(DESTAQUE_KEY); if (/^#[0-9a-f]{6}$/i.test(v || '')) return v.toLowerCase(); } catch { /* ok */ } return DESTAQUE_PADRAO; }
  function aplicarDestaque(cor) {
    const c = /^#[0-9a-f]{6}$/i.test(cor || '') ? cor.toLowerCase() : DESTAQUE_PADRAO;
    const st = document.documentElement.style; st.setProperty('--acc2', c); st.setProperty('--acc2-ink', tintaDe(c));
    try { if (c === DESTAQUE_PADRAO) localStorage.removeItem(DESTAQUE_KEY); else localStorage.setItem(DESTAQUE_KEY, c); } catch { /* ok */ }
  }
  aplicarDestaque(destaqueAtual());
  window.__cprDestaque = aplicarDestaque;
  function destaqueConta() {
    const atual = destaqueAtual();
    const outra = h('input', { type: 'color', class: 'cm-cor-outra', 'aria-label': 'Outra cor de destaque', title: 'Outra cor', value: atual });
    outra.addEventListener('input', () => aplicarDestaque(outra.value));
    outra.addEventListener('change', () => setTimeout(pintarConta, 0));
    const escolher = (c) => { aplicarDestaque(c); setTimeout(pintarConta, 0); };
    return h('div', { class: 'cm-cores' }, h('div', { class: 'cm-cores-tit' }, 'Cor de destaque', h('small', { text: 'Aparece só no que pede atenção: sua vez, novidades, modo ajuda, onde você está.' })),
      h('div', { class: 'cm-cores-grade' },
        DESTAQUES.map(([c, nome]) => h('button', { type: 'button', class: 'cm-cor' + (c === atual ? ' on' : ''), style: '--c:' + c, title: nome, 'aria-label': nome, 'aria-pressed': String(c === atual), onclick: () => escolher(c) })),
        h('label', { class: 'cm-cor cm-cor-mais', title: 'Outra cor' }, outra)),
      atual !== DESTAQUE_PADRAO ? btn('Voltar ao amarelo', () => escolher(DESTAQUE_PADRAO), 'cm-mini') : null);
  }
  // cor do site (nucleo/cores.js)
  function coresConta() {
    const atual = corDaFicha().toLowerCase();
    const escolher = (c) => { applyTheme(c); setTimeout(pintarConta, 0); };
    const outra = h('input', { type: 'color', class: 'cm-cor-outra', 'aria-label': 'Outra cor', title: 'Outra cor', value: /^#[0-9a-f]{6}$/.test(atual) ? atual : COR_PADRAO });
    outra.addEventListener('input', () => applyTheme(outra.value));
    outra.addEventListener('change', () => setTimeout(pintarConta, 0));
    return h('div', { class: 'cm-cores' }, h('div', { class: 'cm-cores-tit', text: 'Cor do site' }),
      h('div', { class: 'cm-cores-grade' },
        CORES_SITE.map(([c, nome]) => h('button', { type: 'button', class: 'cm-cor' + (c === atual ? ' on' : ''), style: '--c:' + c, title: nome, 'aria-label': nome, 'aria-pressed': String(c === atual), onclick: () => escolher(c) })),
        h('label', { class: 'cm-cor cm-cor-mais', title: 'Outra cor' }, outra)),
      btn('Voltar ao padrão', () => escolher(COR_PADRAO), 'cm-mini'));
  }
  const dica = (b, t) => { b.title = t; b.setAttribute('aria-label', t); return b; };
  const com = (b, ic) => { b.replaceChildren(ic, h('span', { text: b.textContent })); return b; }; // ícone antes do nome
  function pintarConta() {
    pintarChips();
    if (contaPainel.hidden) return;
    const { nome, email } = dadosConta();
    const sec = (tit, ...filhos) => h('div', { class: 'cm-conta-sec' }, tit ? h('div', { class: 'cm-conta-rot', text: tit }) : null, ...filhos);
    const out = [h('div', { class: 'cm-conta-hd' }, avatarConta(true), h('div', { class: 'cm-conta-id' },
      h('b', { text: S.me ? (nome || 'Sua conta') : 'Sem conta' }), h('small', { text: S.me ? (email || (window.__cmLogout ? '' : 'Conta do Claude')) : 'Entre na sua conta pra criar ou entrar em sessões.' })))];
    if (S.me) {
      // Perfil e Sessões (saíram do menu da esquerda), com os contadores de novidade
      const num = (n) => (n ? (n > 99 ? '99+' : String(n)) : '');
      const perfil = btn('Perfil', abrirMeuPerfil, 'cm-mini cm-largo');
      perfil.append(h('b', { class: 'cm-n', 'data-n': 'perfil', text: num(naoVistos().filter((x) => x.sec === 'perfil').length) }));
      const sessoes = btn('Sessões', () => { fecharPops(); S.lob.fichas = false; if (S.sess) irLobby(); else abrir(); }, 'cm-mini cm-largo');
      sessoes.append(h('b', { class: 'cm-n', 'data-lob': '', text: num(contaLobby()) }));
      out.push(sec(null, h('div', { class: 'cm-conta-dupla' }, perfil, sessoes)));
    }
    if (!S.me) {
      const voltar = () => { try { sessionStorage.setItem('cpr-com-poslogin', S.lob.papel || ''); } catch { /* ok */ } };
      if (window.__cmLogin && (S.db || S.erro || S.semConta)) out.push(sec(null, btn('Entrar com Google', () => { voltar(); window.__cmLogin(); }, 'cm-pri cm-largo'),
        btn('Entrar com e-mail', () => { fecharPops(); contaEmail.abrir('entrar', { antes: voltar }); }, 'cm-largo')));
    } else {
      const pa = papelAtual();
      out.push(sec('Entrar como', h('div', { class: 'cm-seg' }, [['mestre', 'Mestre'], ['player', 'Player']].map(([p, n]) =>
        h('button', { type: 'button', class: 'cm-seg-b' + (pa === p ? ' on' : ''), 'aria-pressed': String(pa === p), onclick: () => { if (pa === p && !S.sess) { fecharPops(); S.lob.fichas = false; abrir(); return; } mudarPapel(p); } }, n)))));
      if (S.sess) out.push(sec('Sessão atual', h('div', { class: 'cm-conta-atual' }, h('b', { text: S.sess.nome || 'Sessão' }), h('small', { text: S.mestre ? 'Você é o mestre' : 'Você é player' })),
        h('div', { class: 'cm-row' },
          S.aberto && !S.verLobby ? (!S.mestre ? btn('Ir pra ficha', () => { fecharPops(); fechar(); }, 'cm-mini') : null) : btn('Ir pra sala', () => { fecharPops(); abrir(); }, 'cm-mini cm-pri'),
          btn('Sair da sala', () => { fecharPops(); sairDaSala(); }, 'cm-mini'))));
      const lista = minhasSessoes().filter((x) => !(S.sess && x.sid === S.sess.id));
      out.push(sec(S.sess ? 'Trocar de sessão' : 'Suas sessões',
        lista.length ? h('div', { class: 'cm-conta-lista' }, lista.slice(0, 8).map((x) => h('button', { type: 'button', class: 'cm-conta-item', onclick: () => entrarComo(x.p, x.gm, x.sid, x.dados) },
          h('span', { class: 'cm-ml-tag cm-ml-' + (x.p === 'mestre' ? 'npc' : 'player'), text: x.p === 'mestre' ? 'GM' : 'PJ' }), h('b', { text: x.nome }), h('i', { 'aria-hidden': 'true', text: '›' }))))
          : h('div', { class: 'cm-sub', text: !S.carregou.has('lob:minhas') && !S.carregou.has('lob:meus') ? 'Carregando…' : S.sess ? 'Você só está nesta sessão por enquanto.' : 'Nenhuma sessão ainda.' })));
    }
    out.push(sec('RPG', h('div', { class: 'cm-conta-rpg' }, h('div', { class: 'cm-conta-atual' }, h('b', { text: SISTEMA.nome }), h('small', { text: 'Cada RPG tem a sua ficha neste navegador' })),
      btn('Trocar de RPG', () => { fecharPops(); abrirEscolhaRpg(); }, 'cm-mini'))));
    const fx = resumoFx();
    out.push(sec('Suas fichas', h('div', { class: 'cm-conta-rpg' }, h('div', { class: 'cm-conta-atual' }, h('b', { class: 'cm-conta-ficha', text: fx.nome }), h('small', { text: fx.sub })),
      btn('Abrir fichas', () => { fecharPops(); if (window.__comuLugar.atual() !== 'fichas') voltarPraFichas(); }, 'cm-mini'))));
    out.push(sec('Aparência', chaveEscuro(), tomEscuro(), tamanhoBotoes(), coresConta(), destaqueConta()));
    // Conta: trocar, sair e excluir juntos, com o título (os botões só dizem "Trocar" e "Sair")
    if (S.me && window.__cmLogout) out.push(sec('Conta', h('div', { class: 'cm-row' },
      // "Trocar" com emoji até o artista mandar o ícone; "Sair" com o X na porta que ele fez pra isso
      dica(com(btn('Trocar', () => { try { sessionStorage.setItem('cpr-com-poslogin', S.lob.papel || ''); } catch { /* ok */ } (window.__cmTrocarConta || window.__cmLogout)(); }, 'cm-mini'),
        h('span', { class: 'cm-emoji', 'aria-hidden': 'true', text: '🔄' })), 'Trocar de conta'),
      dica(com(btn('Sair', () => window.__cmLogout(), 'cm-mini cm-perigo'), icone('sair')), 'Sair da conta')),
      window.__cmExcluirConta ? btn('Excluir conta', () => { fecharPops(); excluirConta(); }, 'cm-mini cm-perigo cm-largo') : null));
    out.push(h('div', { class: 'cm-conta-sec sk-legal' }, h('a', { href: 'termos.html', target: '_blank', rel: 'noopener', text: 'Termos de Uso' }),
      h('a', { href: 'privacidade.html', target: '_blank', rel: 'noopener', text: 'Privacidade' })));
    rc(contaPainel, out);
    if (contaPainel.classList.contains('cv-abre')) [...contaPainel.children].forEach((c, i) => c.style.setProperty('--i', i));
  }


  // ---------- HISTÓRIA: o quadro da mesa (texto, imagem e desenho em cima de uma grade) e os lugares da cidade ----------
  // Cada coisa no quadro é texto, imagem, traço ou marca: no servidor da sala (sala-ao-vivo.js) ou, sem ele, um documento
  // em sessoes/{sid}/quadro. Texto, imagem e desenho são do mestre; o player marca pontos (marca) e usa o laser (passa
  // pela sala e não fica guardado). Cada um mexe no que é seu e o mestre mexe em tudo. As imagens ficam ATRÁS da grade;
  // o mestre escolhe o desenho e a cor da grade e do fundo. As ferramentas iguais às do Quadro da ficha (laço, link, nota,
  // desfazer…) e o quadro que cresce ficam em historia-ferramentas.js.
  const QW = 3200, QH = 2000;                    // o quadro do começo (unidades do quadro); ele cresce conforme anda
  const Q_CORES = ['auto', '#111111', '#ffffff', '#cf2b21', '#f2a900', '#05d9e8', '#3fae5a', '#9b59cf', '#ff2a6d'];
  const Q_ESP = [['Fino', 4], ['Médio', 9], ['Grosso', 18], ['Marcador', 32]];
  const Q_TAM = [['P', 28], ['M', 42], ['G', 68]];
  const Q_FUNDOS = [['Rede (padrão)', '#0d1016', 'tema'], ['Claro', '#f4f1ea', '#c9c3b6'], ['Escuro', '#15161a', '#3a3d46'], ['Papel vermelho', '#fbe9e4', '#e3a597'], ['Azul planta', '#0f2238', '#2d5a86']];
  const Q_DESENHOS = [['grade', 'Grade'], ['relevo', 'Relevo'], ['hex', 'Hexágonos'], ['circuito', 'Circuito'], ['liso', 'Liso']];
  const qPode = (it) => !!S.me && S.escreve && (S.mestre || it.autor === S.me);
  const Q_DO_PLAYER = ['mover', 'marca', 'laser']; // as ferramentas do player (as outras são do mestre)
  const qCorMarca = (c) => (!c || c === 'auto' ? 'var(--red)' : c);
  // gravar no quadro: pelo servidor da sala quando ele está ligado (a tela muda na hora e volta atrás se ele
  // recusar); senão, no Firestore
  const qNovoId = () => 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const qTrocar = (fn) => salaAoVivo.mexerQuadro(fn);
  // tudo o que muda no quadro passa aqui: uma lista de { id, antes, depois } (a coisa inteira; null = não existe) ou
  // { id, antes, depois, muda: true } (só os campos). semHist: não entra no Desfazer (ele mesmo, ou coisa sem volta)
  async function qGravar(mud, semHist) {
    const tem = new Set((S.d.quadro || []).map((x) => x.id));
    const tirar = mud.filter((m) => !m.muda && !m.depois && tem.has(m.id)).map((m) => m.id);
    const por = mud.filter((m) => !m.muda && m.depois && !tem.has(m.id)).map((m) => ({ ...m.depois, id: m.id }));
    const mudar = mud.filter((m) => m.muda && tem.has(m.id)).map((m) => ({ id: m.id, campos: m.depois }));
    if (!salaAoVivo.ativo()) {
      for (const id of tirar) await dok('quadro', id).delete();
      for (const { id, ...d } of por) await dok('quadro', id).set(d);
      for (const m of mudar) await dok('quadro', m.id).update(m.campos);
    } else {
      const antes = S.d.quadro || [], toca = new Set(mud.map((m) => m.id)), sai = new Set(tirar), campos = new Map(mudar.map((m) => [m.id, m.campos]));
      qTrocar((l) => l.filter((x) => !sai.has(x.id)).map((x) => (campos.has(x.id) ? { ...x, ...campos.get(x.id) } : x)).concat(por));
      try {
        for (const ids of qLotes(tirar)) await salaAoVivo.enviar({ t: 'quadro-', ids });
        for (const itens of qLotes(por)) await salaAoVivo.enviar({ t: 'quadro+', itens });
        for (const itens of qLotes(mudar)) await salaAoVivo.enviar({ t: 'quadro~', itens });
      } catch (e) { qTrocar((l) => l.filter((x) => !toca.has(x.id)).concat(antes.filter((x) => toca.has(x.id)))); throw e; }
    }
    if (!semHist) qAnotar(mud);
  }
  // até 100 coisas e uns 500 KB por mensagem (um traço comprido tem uns 20 KB)
  function qLotes(l) {
    const out = []; let at = [], tam = 0;
    for (const x of l) { const n = JSON.stringify(x).length; if (at.length && (at.length >= 100 || tam + n > 500000)) { out.push(at); at = []; tam = 0; } at.push(x); tam += n; }
    if (at.length) out.push(at);
    return out;
  }
  const qPor = (itens, semHist) => qGravar((Array.isArray(itens) ? itens : [itens]).map((d) => { const id = d.id || qNovoId(); return { id, antes: null, depois: { ...d, id } }; }), semHist);
  async function qMudar(id, campos) {
    const it = (S.d.quadro || []).find((x) => x.id === id); if (!it) return;
    const VAZIO = { liga: [], cortes: [], cor: 'auto', w: 360 }, antes = {};
    for (const k of Object.keys(campos)) { const v = it[k] === undefined ? VAZIO[k] : it[k]; if (v !== undefined) antes[k] = v; }
    await qGravar([{ id, muda: true, antes, depois: campos }]);
  }
  const qTirar = (ids) => qGravar(ids.map((id) => ({ id, antes: (S.d.quadro || []).find((x) => x.id === id), depois: null })).filter((m) => m.antes));
  async function qConfSalvar(conf) {
    if (!salaAoVivo.ativo()) { await dok('conteudo', 'quadro').set({ ...conf, autor: S.me, ts: agora() }); return; }
    const antes = S.d.quadroConf;
    salaAoVivo.quadroConfLocal({ ...conf });
    try { await salaAoVivo.enviar({ t: 'quadro-conf', conf }); } catch (e) { salaAoVivo.quadroConfLocal(antes); throw e; }
  }
  const qConf = () => ({ fundo: '#0d1016', grade: 'tema', des: 'grade', ...((S.d.quadroConf) || {}) });
  const qGrade = (g) => (!g || g === 'tema' ? 'color-mix(in srgb,var(--red) 45%,transparent)' : g);
  // cor "auto": preto em fundo claro, branco em fundo escuro (continua legível se o mestre trocar o fundo)
  const qTinta = () => { const f = (qConf().fundo || '#ffffff').replace('#', ''); const n = parseInt(f.length === 3 ? f.replace(/./g, '$&$&') : f, 16); const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return l < 0.5 ? '#f2f2f2' : '#111111'; };
  const qCorReal = (c) => (!c || c === 'auto' ? qTinta() : c);
  const qPts = (pts, cortes) => { const c = new Set(cortes || []); let d = ''; for (let i = 0; i < pts.length; i += 2) d += (i && !c.has(i) ? 'L' : 'M') + pts[i] + ' ' + pts[i + 1]; return d; };
  function qCoord(e) {
    const t = S.ui.qMundo.getBoundingClientRect(), z = S.qz || 0.4;
    return { x: Math.round((e.clientX - t.left) / z), y: Math.round((e.clientY - t.top) / z) };
  }
  // mostrar tudo o que tem no quadro. Ao abrir (inicio), se está tudo no quadro do começo, abre nele, como sempre
  function qAjustar(inicio) {
    const v = S.ui.qVista; if (!v || !v.clientWidth) return;
    pintarQuadro();
    const c = qCaixaDeTodos(S.d.quadro || []), f = 60;
    const cabe = !c || (c.x0 >= -f && c.y0 >= -f && c.x1 <= QW + f && c.y1 <= QH + f);
    if (!c || (inicio === true && cabe)) {
      S.qz = Math.max(0.1, Math.min(2, Math.max(v.clientWidth / QW, v.clientHeight / QH)));
      qLayout(); qCanto(0, 0);
    } else {
      S.qz = Math.max(0.1, Math.min(2, Math.min(v.clientWidth / (c.x1 - c.x0), v.clientHeight / (c.y1 - c.y0)) * 0.92));
      const w = v.clientWidth / S.qz, a = v.clientHeight / S.qz, x = (c.x0 + c.x1 - w) / 2, y = (c.y0 + c.y1 - a) / 2;
      qLayout(); qGarantir(x, y, x + w, y + a); qCanto(x, y);
    }
    qDesenharLinks(); qPintarLaco();
  }
  function qZoom(f, cx, cy) {
    const v = S.ui.qVista; if (!v) return;
    const r = v.getBoundingClientRect(), z0 = S.qz || 0.4;
    if (cx == null) { cx = r.left + v.clientWidth / 2; cy = r.top + v.clientHeight / 2; }
    const m = S.ui.qMundo.getBoundingClientRect(), bx = (cx - m.left) / z0, by = (cy - m.top) / z0;
    S.qz = Math.max(0.1, Math.min(3, z0 * f));
    qLayout();
    qCanto(bx - (cx - r.left) / S.qz, by - (cy - r.top) / S.qz); // o ponto debaixo do mouse fica no lugar
  }
  SECOES.historia = {
    montar(w) {
      w.append(h('div', { class: 'cm-h' }, h('h2', { text: 'História' })));
      S.qLaco = null; S.qLinkDe = null; S.qCheia = false;
      if (!S.qFerr) { S.qFerr = 'mover'; S.qCor = 'auto'; S.qEsp = 9; S.qTam = 42; }
      // barra de ferramentas
      const arq = h('input', { type: 'file', accept: 'image/*', style: 'display:none' });
      arq.addEventListener('change', async () => {
        const f = arq.files && arq.files[0]; arq.value = ''; if (!f) return;
        toast('História', 'Enviando a imagem…');
        await salvar(async () => {
          let iw = 800, ih = 600; try { const b = await createImageBitmap(f); iw = b.width; ih = b.height; } catch { /* ok */ }
          const id = await enviarImagem(f, 1800);
          const v = S.ui.qVista, z = S.qz || 0.4, l = qLim();
          const w0 = Math.min(1000, iw), h0 = Math.round(w0 * ih / iw);
          const cx = v ? l.x0 + (v.scrollLeft + v.clientWidth / 2) / z : QW / 2, cy = v ? l.y0 + (v.scrollTop + v.clientHeight / 2) / z : QH / 2; // o meio do que está na tela
          await qPor({ tipo: 'imagem', img: id, x: Math.round(cx - w0 / 2), y: Math.round(cy - h0 / 2), w: w0, h: h0, autor: S.me, ts: agora() });
        });
        S.qFerr = 'mover'; pintarBarraQ();
      });
      const ICO = {
        mover: '<path d="M12 2l3 3h-2v4h4V7l3 3-3 3v-2h-4v4h2l-3 3-3-3h2v-4H7v2l-3-3 3-3v2h4V5H9z"/>',
        texto: '<path d="M5 4h14v4h-2V6h-4v12h2v2H9v-2h2V6H7v2H5z"/>',
        lapis: '<path d="M16.5 3.5l4 4L8 20H4v-4zM14.8 5.2l4 4"/>',
        borracha: '<path d="M15 3l6 6-9.5 9.5H6L3 15.5zM9 9l6 6M12 20h9"/>',
        imagem: '<path d="M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9.5a1.5 1.5 0 1 0 0-.01"/>',
        marca: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="5" fill="none"/><circle cx="12" cy="12" r="1.5"/>',
        mao: '<path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 7-6 7-3 0-4.5-1.5-6-4l-2-3.5c-.8-1.5 1.2-2.6 2.2-1.3L8 15"/>',
        laco: '<path d="M12 4c5 0 9 2.5 9 6s-4 6-9 6-9-2.5-9-6 4-6 9-6z" stroke-dasharray="3.5 3"/><path d="M7 15c-1.5 1.5-1.5 3.5.5 4s3 1 2.5 2.5"/>',
        link: '<circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="6" r="2.5"/><path d="M7 16.5C13 14 11 9 16.8 7.2" stroke-dasharray="3 2.5"/>',
        nota: '<path d="M4 4h12l4 4v12H4zM8 10h8M8 14h5"/>',
        desfazer: '<path d="M9 5L4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3"/>',
        refazer: '<path d="M15 5l5 5-5 5M20 10H10a5 5 0 0 0 0 10h3"/>',
        limpar: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
        cheia: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
        mais: '<path d="M6 12h.01M12 12h.01M18 12h.01"/>',
        laser: '<path d="M4 20l9-9M15 9l2-2M13 4l1 3M20 11l-3-1M17 4l-1.5 2.5M20 7l-2.5 1.5"/>',
      };
      const icoQ = (k) => { const sp = h('span', { class: 'cm-qico', 'aria-hidden': 'true' }); sp.innerHTML = `<svg viewBox="0 0 24 24">${ICO[k]}</svg>`; return sp; };
      const ferrB = (k, t, fn) => h('button', { type: 'button', class: 'cm-qdb' + (S.qFerr === k ? ' on' : ''), 'data-f': k, 'aria-pressed': String(S.qFerr === k), title: t, 'aria-label': t,
        onclick: fn || (() => { S.qFerr = k; S.qSel = null; S.qLaco = null; S.qLinkDe = null; pintarBarraQ(); pintarQuadro(); }) }, icoQ(k), h('span', { class: 'cm-qdl', text: t }));
      S.ui.qDoca = h('div', { class: 'cm-qdoca', role: 'toolbar', 'aria-label': 'Ferramentas do quadro' });
      S.ui.qOpc = h('div', { class: 'cm-qopc' });
      S.ui.qSelB = h('div', { class: 'cm-qselb' });
      S.ui.qMira = h('span', { class: 'cm-qmira', 'aria-hidden': 'true', hidden: true });
      S.ui.qZoomB = h('div', { class: 'cm-qzoomb' });
      const pintarBarraQ = () => {
        const pode = !!S.me && S.escreve;
        if (!S.mestre && !Q_DO_PLAYER.includes(S.qFerr)) S.qFerr = 'mover';
        const sel = S.qSel && (S.d.quadro || []).find((x) => x.id === S.qSel);
        const hist = qHist(), laco = qLacoItens(), acaoB = (k, t, fn, off) => { const b = ferrB(k, t, fn); b.disabled = !!off; b.removeAttribute('aria-pressed'); return b; };
        // a coluna de sempre e, pro mestre, a segunda (no celular ela abre no Mais)
        rc(S.ui.qDoca, h('div', { class: 'cm-qcol' }, ferrB('mover', 'Mover'), pode && S.mestre ? [ferrB('texto', 'Texto'), ferrB('lapis', 'Desenhar'), ferrB('borracha', 'Borracha'), ferrB('imagem', 'Imagem', () => arq.click())] : null,
          pode ? [ferrB('marca', 'Marcar'), ferrB('laser', 'Laser')] : null,
          pode && S.mestre ? h('button', { type: 'button', class: 'cm-qdb cm-qmaisb' + (S.qMais ? ' on' : ''), 'aria-expanded': String(!!S.qMais), 'aria-label': 'Mais ferramentas', onclick: () => { S.qMais = !S.qMais; pintarBarraQ(); } }, icoQ('mais')) : null),
          pode && S.mestre ? h('div', { class: 'cm-qcol cm-qcol2' + (S.qMais ? ' aberta' : '') }, ferrB('mao', 'Mão'), ferrB('laco', 'Laço'), ferrB('link', 'Link'), ferrB('nota', 'Nota'),
            acaoB('desfazer', 'Desfazer', () => qVoltar(false), !hist.desf.length), acaoB('refazer', 'Refazer', () => qVoltar(true), !hist.ref.length),
            acaoB('limpar', 'Limpar tudo', qLimpar, !(S.d.quadro || []).length)) : null, arq);
        const pintaveis = S.qFerr === 'laco' && laco.some((x) => x.tipo !== 'imagem' && !x.nota);
        const mostraOpc = pode && (['texto', 'lapis', 'marca'].includes(S.qFerr) || (S.mestre && ['nota', 'borracha'].includes(S.qFerr)) || pintaveis);
        const temCor = !['nota', 'borracha'].includes(S.qFerr), traco = ['lapis', 'borracha'].includes(S.qFerr);
        const porCor = (c) => { S.qCor = c; if (pintaveis) qLacoPintar(c); pintarBarraQ(); };
        S.ui.qOpc.hidden = !mostraOpc;
        // com o seletor de cor aberto, a barra não é refeita (ele fecharia)
        if (mostraOpc && !(document.activeElement && document.activeElement.type === 'color' && S.ui.qOpc.contains(document.activeElement))) rc(S.ui.qOpc,
          temCor ? h('div', { class: 'cm-qcores' }, Q_CORES.map((c) => h('button', { type: 'button', class: 'cm-qcor' + (S.qCor === c ? ' on' : '') + (c === 'auto' ? ' cm-qauto' : ''), style: `--c:${c === 'auto' ? qTinta() : c}`, 'aria-label': c === 'auto' ? 'Cor automática (contrasta com o fundo)' : `Cor ${c}`, title: c === 'auto' ? 'Automática: contrasta com o fundo' : c, onclick: () => porCor(c) }))) : null,
          temCor && S.mestre ? h('label', { class: 'cm-qoutra' + (Q_CORES.includes(S.qCor) ? '' : ' on'), title: 'Outra cor', style: Q_CORES.includes(S.qCor) ? '' : `--c:${S.qCor}` }, h('i', { 'aria-hidden': 'true' }), h('span', { text: 'Outra' }),
            h('input', { type: 'color', 'aria-label': 'Outra cor', value: /^#[0-9a-f]{6}$/i.test(S.qCor) ? S.qCor : '#ff3b4e', oninput: (e) => { S.qCor = e.target.value; }, onchange: (e) => { e.target.blur(); porCor(e.target.value); } })) : null,
          S.qFerr === 'marca' || S.qFerr === 'laco' ? null : h('div', { class: 'cm-qtams' }, (traco ? Q_ESP : Q_TAM).map(([n, v]) => {
            const on = traco ? S.qEsp === v : S.qTam === v;
            return h('button', { type: 'button', class: 'cm-qtam' + (on ? ' on' : ''), title: n, 'aria-label': n, onclick: () => { if (traco) S.qEsp = v; else S.qTam = v; pintarBarraQ(); } },
              traco ? h('i', { style: `height:${Math.max(2, v / 3)}px` }) : h('b', { text: 'Aa', style: `font-size:${10 + v / 6}px` }));
          })));
        S.ui.qSelB.hidden = !laco.length && !(sel && qPode(sel));
        if (laco.length) rc(S.ui.qSelB, h('span', { class: 'cm-qsb-n', text: `${laco.length} ${laco.length === 1 ? 'item' : 'itens'}` }),
          h('button', { type: 'button', class: 'cm-qsb', text: 'Duplicar', onclick: qLacoDuplicar }),
          h('button', { type: 'button', class: 'cm-qsb cm-qsb-x', text: 'Apagar', onclick: qLacoApagar }),
          h('button', { type: 'button', class: 'cm-qsb', text: 'OK', onclick: () => { S.qLaco = null; pintarQuadro(); pintarBarraQ(); } }));
        else if (sel && qPode(sel)) rc(S.ui.qSelB, sel.tipo === 'texto' ? h('button', { type: 'button', class: 'cm-qsb', text: 'Editar', onclick: () => qEditarTexto(sel) }) : null,
          h('button', { type: 'button', class: 'cm-qsb cm-qsb-x', text: 'Apagar', onclick: () => qApagar(sel.id) }));
        rc(S.ui.qZoomB, h('button', { type: 'button', class: 'cm-qzb', 'aria-label': 'Afastar', text: '−', onclick: () => qZoom(1 / 1.25) }),
          (S.ui.qPct = h('button', { type: 'button', class: 'cm-qzb cm-qzpct', title: 'Mostrar tudo o que tem no quadro', text: Math.round((S.qz || 0.4) * 100) + '%', onclick: () => qAjustar() })),
          h('button', { type: 'button', class: 'cm-qzb', 'aria-label': 'Aproximar', text: '+', onclick: () => qZoom(1.25) }),
          S.mestre ? h('button', { type: 'button', class: 'cm-qzb cm-qzfundo', text: 'Fundo', title: 'Desenho e cor do fundo', onclick: qFundo }) : null,
          S.mestre ? h('button', { type: 'button', class: 'cm-qzb cm-qzcheia', 'aria-pressed': String(!!S.qCheia), 'aria-label': S.qCheia ? 'Sair da tela cheia' : 'Tela cheia', title: S.qCheia ? 'Sair da tela cheia (Esc)' : 'Tela cheia', onclick: () => qCheia(!S.qCheia) }, icoQ('cheia')) : null);
      };
      S.ui.qPintarBarra = pintarBarraQ;
      // o quadro vazio, no celular: o recado do quadro (pintarQuadro) é largo demais e saía cortado, então este fica na tela
      S.ui.qVazioCel = h('div', { class: 'cm-qvazio-cel', hidden: true }, h('b', { text: 'A história começa aqui' }), h('span'));
      S.ui.qVista = h('div', { class: 'cm-qvista', tabindex: '0', 'aria-label': 'Quadro da história' });
      // a tábua tem o tamanho de agora; o mundo, dentro dela, anda pra que o ponto (0, 0) não saia do lugar quando cresce
      S.ui.qMundo = h('div', { class: 'cm-qmundo' });
      S.ui.qTabua = h('div', { class: 'cm-qtabua', style: `width:${QW}px;height:${QH}px` }, h('div', { class: 'cm-qbase' }), S.ui.qMundo);
      S.ui.qVista.append(S.ui.qTabua);
      S.ui.qCena = h('div', { class: 'cm-qcena' }, S.ui.qVista, h('div', { class: 'cm-qvinheta', 'aria-hidden': 'true' }), h('div', { class: 'cm-qlado' }, S.ui.qDoca, S.ui.qOpc), S.ui.qSelB, S.ui.qZoomB, S.ui.qMira, S.ui.qVazioCel);
      w.append(S.ui.qCena);
      qEventos(S.ui.qVista);
      // lugares da cidade: NPCs e missões continuam ligados a eles
      S.ui.lugares = h('div', { class: 'cm-lista' });
      S.ui.lugAcoes = h('span', { class: 'cm-row' });
      w.append(h('div', { class: 'cm-row cm-qlug' }, h('span', { class: 'cm-faixa', text: 'Lugares' }), h('span', { style: 'flex:1' }), S.ui.lugAcoes), S.ui.lugares);
      if (S.mestre && S.d.muralAntigo === null) procurarMuralAntigo();
      if (S.mestre && S.d.pistasAntigas === null) procurarPistasAntigas();
      pintarBarraQ();
      requestAnimationFrame(() => { if (!S.qz) qAjustar(true); else { pintarQuadro(); qCanto(0, 0); } });
    },
    atualizar() {
      if (!S.qArrasto) { pintarQuadro(); if (S.ui.qPintarBarra) S.ui.qPintarBarra(); }
      const ord = [...S.d.locais].sort((a, b) => (a.tipo === 'distrito' ? 0 : 1) - (b.tipo === 'distrito' ? 0 : 1) || (a.nome || '').localeCompare(b.nome || ''));
      const conta = (n, um, varios) => (n ? `${n} ${n === 1 ? um : varios}` : null);
      rc(S.ui.lugares, ...(ord.length ? ord.map((l) => h('button', { type: 'button', class: 'cm-linha cm-lugar', style: `--pc:${l.cor || 'var(--red)'}`, onclick: () => verLocal(l.id) },
        h('span', { class: 'cm-rot', text: TIPOS_LOCAL[l.tipo] || 'Local' }),
        h('span', { class: 'cm-linha-txt' }, h('b', { text: l.nome }), l.descricao ? h('small', { text: corte(l.descricao, 140) }) : null),
        h('span', { class: 'cm-quando', text: conta(npcsEm(l.id).length, 'NPC', 'NPCs') || '' })))
        : [h('div', { class: 'cm-vazio', text: S.mestre ? 'Nenhum lugar ainda. Use “＋ Lugar”.' : 'Nenhum lugar marcado.' })]));
      // mestre: a cidade, lugar novo e o que sobrou das versões antigas (o mapa e os recados do mural vão pro
      // quadro; as pistas, que podem ter segredo, vão pra um arquivo só do mestre)
      if (S.mestre) {
        const ma = S.d.muralAntigo || [], pa = S.d.pistasAntigas || [];
        rc(S.ui.lugAcoes, btn('Editar cidade', editarCidade, 'cm-mini'), btn('＋ Lugar', () => formLocal(null), 'cm-mini'),
          S.d.mapa && S.d.mapa.img ? btn('Pôr o mapa antigo no quadro', mapaProQuadro, 'cm-mini') : null,
          ma.length ? btn(`Pôr os recados antigos no quadro (${ma.length})`, muralProQuadro, 'cm-mini') : null,
          pa.length ? btn(`Baixar as pistas antigas (${pa.length})`, baixarPistasAntigas, 'cm-mini') : null);
      }
    },
  };
  // ----- o que sobrou das versões antigas: o mapa da cidade e os recados do mural viram coisas do quadro -----
  async function mapaProQuadro() {
    const m = S.d.mapa; if (!m || !m.img) return;
    const ok = await salvar(async () => {
      await qPor({ tipo: 'imagem', img: m.img, x: 0, y: 0, w: QW, h: QH, autor: S.me, ts: agora() }, true); // sem Desfazer: o mapa antigo some junto
      await dok('conteudo', 'mapa').set({ ...m, img: null, autor: S.me, ts: agora() });
    });
    if (ok) toast('História', 'Mapa colocado no quadro. Use “Mover” pra ajustar o tamanho.');
  }
  // só o mestre procura (uma vez por sala): o mural não tem mais tela, então ninguém fica ouvindo ele
  async function procurarMuralAntigo() {
    S.d.muralAntigo = [];
    try {
      const s = await col('mural').orderBy('ts').limit(300).get();
      S.d.muralAntigo = s.docs.map((d) => ({ ...d.data(), id: d.id }));
    } catch { /* sem permissão ou sem conexão: fica sem o botão */ }
    if (S.d.muralAntigo.length) atualizar();
  }
  async function muralProQuadro() {
    const posts = S.d.muralAntigo || []; if (!posts.length) return;
    if (!(await confirmar(`Pôr os ${posts.length} recados do mural antigo no quadro da História? Cada um vira um texto (com o nome de quem escreveu e os comentários) e o mural antigo é apagado.`, 'Pôr no quadro'))) return;
    toast('História', 'Levando os recados pro quadro…');
    const ok = await salvar(async () => {
      const coms = (await col('comentarios').get()).docs.map((d) => ({ ...d.data(), id: d.id }));
      const falta = [...new Set([...posts, ...coms].map((x) => x.autor))].filter((u) => u && !(u in S.nomes));
      if (falta.length) { try { const ps = await S.user.profiles(falta); falta.forEach((u) => { S.nomes[u] = (ps && ps[u] && ps[u].name) || ''; }); } catch { /* fica "Alguém" */ } }
      let x = 60, y = 60;
      const novos = [];
      for (const p of posts) {
        const npc = p.npc && npcDe(p.npc);
        let txt = `${npc ? npc.nome : p.mestre ? 'Mestre' : nome(p.autor)}: ${p.texto || ''}`;
        coms.filter((c) => c.post === p.id).sort((a, b) => (a.ts || 0) - (b.ts || 0)).forEach((c) => { txt += `\n— ${nome(c.autor)}: ${c.texto || ''}`; });
        if (txt.length > 1500) txt = txt.slice(0, 1499) + '…';
        const alt = (txt.split('\n').length + Math.ceil(txt.length / 38)) * 36 + 30; // altura aproximada do texto (letra P)
        if (y + alt > QH - 40 && y > 60) { y = 60; x += 780; if (x > QW - 700) x = 90; }
        novos.push({ tipo: 'texto', texto: txt, x, y, w: 720, cor: 'auto', tam: 28, autor: S.me, ts: p.ts || agora() });
        y += alt;
      }
      await qPor(novos, true); // sem Desfazer: o mural antigo é apagado em seguida
      for (const c of coms) await dok('comentarios', c.id).delete();
      for (const p of posts) await dok('mural', p.id).delete();
      for (const d of (await col('denuncias').get()).docs) await dok('denuncias', d.id).delete(); // as denúncias eram dos recados do mural
    });
    if (ok) { S.d.muralAntigo = []; toast('História', 'Recados colocados no quadro.'); atualizar(); }
  }
  // as Pistas saíram (o Chat da mesa ficou no lugar). O que o mestre tinha (publicadas e rascunhos, com
  // respostas e as teorias da mesa) vira um arquivo de texto pra ele guardar, e sai do banco.
  async function procurarPistasAntigas() {
    S.d.pistasAntigas = [];
    try {
      const [pub, ras] = await Promise.all([col('pistas').get(), col('rascunhos').get()]);
      const m = new Map();
      pub.docs.forEach((d) => m.set(d.id, { ...d.data(), id: d.id, publicada: true }));
      ras.docs.forEach((d) => m.set(d.id, { ...(m.get(d.id) || {}), ...d.data(), id: d.id }));
      S.d.pistasAntigas = [...m.values()].sort((a, b) => (a.ts || 0) - (b.ts || 0));
    } catch { /* sem permissão ou sem conexão: fica sem o botão */ }
    if (S.d.pistasAntigas.length) atualizar();
  }
  async function baixarPistasAntigas() {
    const ps = S.d.pistasAntigas || []; if (!ps.length) return;
    if (!(await confirmar(`As Pistas saíram do Sketcher (no lugar entrou o Chat da mesa). Baixar as ${ps.length} pistas desta sessão num arquivo de texto (com as respostas e as teorias da mesa) e apagar do servidor?\n\nO arquivo fica só com você: o que era rascunho ou resposta continua em segredo.`, 'Baixar e apagar'))) return;
    let desc = [];
    try { desc = (await col('descobertas').get()).docs.map((d) => ({ ...d.data(), id: d.id })); } catch { /* sem as teorias */ }
    const falta = [...new Set(desc.map((d) => d.autor))].filter((u) => u && !(u in S.nomes));
    if (falta.length) { try { const ps2 = await S.user.profiles(falta); falta.forEach((u) => { S.nomes[u] = (ps2 && ps2[u] && ps2[u].name) || ''; }); } catch { /* fica "Alguém" */ } }
    const TIPOS = { documento: 'Documento', cifrada: 'Mensagem cifrada', enigma: 'Enigma', arquivo: 'Arquivo', transmissao: 'Transmissão' };
    const linhas = [`Pistas da sessão “${S.sess.nome || 'Sessão'}” — salvas em ${new Date().toLocaleString('pt-BR')}`, ''];
    for (const p of ps) {
      linhas.push('='.repeat(60), `${(p.titulo || 'Sem título').toUpperCase()}`, `${TIPOS[p.tipo] || 'Pista'} · ${p.publicada ? 'publicada' : 'rascunho'}${p.ts ? ' · ' + new Date(p.ts).toLocaleDateString('pt-BR') : ''}`);
      const lugar = p.local && localDe(p.local), npc = p.npc && npcDe(p.npc);
      if (lugar) linhas.push(`Lugar: ${lugar.nome}`);
      if (npc) linhas.push(`NPC: ${npc.nome}`);
      if (p.pergunta) linhas.push(`Pergunta: ${p.pergunta}`);
      if (p.resposta) linhas.push(`Resposta: ${p.resposta}`);
      linhas.push('', p.texto || (p.cifra ? '(conteúdo cifrado — o texto original estava no rascunho, que não existe mais)' : '(sem texto)'));
      const rs = [...new Set(desc.filter((d) => d.pista === p.id && d.tipo === 'resolveu').map((d) => nome(d.autor)))];
      if (rs.length) linhas.push('', `Decifrada por: ${rs.join(', ')}`);
      const ts = desc.filter((d) => d.pista === p.id && d.tipo === 'nota').sort((a, b) => (a.ts || 0) - (b.ts || 0));
      if (ts.length) linhas.push('', 'Teorias da mesa:', ...ts.map((d) => `— ${nome(d.autor)}: ${d.texto || ''}`));
      linhas.push('');
    }
    const a = h('a', { href: URL.createObjectURL(new Blob([linhas.join('\n')], { type: 'text/plain;charset=utf-8' })), download: `pistas-${(S.sess.nome || 'sessao').trim().replace(/[\\/:*?"<>|]+/g, '-')}.txt` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    const ok = await salvar(async () => {
      for (const d of desc) await dok('descobertas', d.id).delete();
      for (const p of ps) { if (p.publicada) await dok('pistas', p.id).delete(); await dok('rascunhos', p.id).delete(); }
    });
    if (ok) { S.d.pistasAntigas = []; toast('Pistas', 'Arquivo baixado e pistas antigas apagadas.'); atualizar(); }
  }
  // desenha o quadro inteiro (é rápido: poucas dezenas de coisas)
  function pintarQuadro() {
    const t = S.ui.qTabua; if (!t || !t.isConnected) return;
    if (t.querySelector('.cm-qeditor')) return; // texto sendo escrito: o quadro espera terminar pra redesenhar
    const c = qConf();
    t.style.setProperty('--q-fundo', c.fundo); t.style.setProperty('--q-grade', qGrade(c.grade));
    if (S.ui.qCena) { S.ui.qCena.style.setProperty('--q-fundo', c.fundo); S.ui.qCena.style.setProperty('--q-grade', qGrade(c.grade)); }
    t.dataset.ferr = S.qFerr;
    if (!S.ui.qGrade) S.ui.qGrade = h('div', { class: 'cm-qgrade', 'aria-hidden': 'true' });
    S.ui.qGrade.dataset.des = c.des || 'grade';
    const its = [...(S.d.quadro || [])].sort((a, b) => (a.ts || 0) - (b.ts || 0));
    if (S.ui.qVazioCel) {
      S.ui.qVazioCel.hidden = !!its.length || S.qFerr !== 'mover'; // com uma ferramenta na mão, sai da frente
      S.ui.qVazioCel.lastChild.textContent = S.escreve && S.mestre ? 'Escreva, desenhe ou ponha uma imagem com as ferramentas aqui embaixo.' : S.escreve ? 'Quando o mestre escrever, aparece aqui. Você pode marcar pontos e usar o laser.' : 'Quando a mesa escrever, aparece aqui.';
    }
    const imgs = its.filter((i) => i.tipo === 'imagem'), tracos = its.filter((i) => i.tipo === 'traco'), textos = its.filter((i) => i.tipo === 'texto'), marcas = its.filter((i) => i.tipo === 'marca');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('class', 'cm-qtracos');
    for (const tr of tracos) {
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', qPts(tr.pts || [], tr.cortes)); p.setAttribute('stroke', qCorReal(tr.cor)); p.setAttribute('stroke-width', tr.esp || 6);
      p.dataset.id = tr.id; if (qPode(tr)) p.classList.add('cm-qmeu'); if (S.qSel === tr.id) p.classList.add('cm-qsel');
      svg.append(p);
    }
    S.ui.qSvg = svg;
    const camada = (cls) => { const s = document.createElementNS(ns, 'svg'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); return s; };
    if (!S.ui.qLinks) S.ui.qLinks = camada('cm-qlinks');
    if (!S.ui.qFx) S.ui.qFx = camada('cm-qfx'); // o contorno do Laço enquanto desenha
    const el = (it, filho) => {
      const d = h('div', { class: `cm-qit cm-q-${it.tipo}` + (it.nota ? ' cm-qnota' : '') + (S.qLinkDe === it.id ? ' cm-qde' : '') + (qPode(it) ? ' cm-qmeu' : '') + (S.qSel === it.id ? ' cm-qsel' : ''), 'data-id': it.id, style: `left:${it.x}px;top:${it.y}px;width:${it.w || 360}px;${it.h && it.tipo === 'imagem' ? `height:${it.h}px;` : ''}` }, filho);
      if (S.qSel === it.id && qPode(it) && it.tipo !== 'traco') d.append(h('span', { class: 'cm-qalca', 'data-alca': it.id, title: 'Arraste pra mudar o tamanho' }));
      return d;
    };
    rc(S.ui.qMundo,
      imgs.map((it) => el(it, h('img', { src: imgSrc(it.img), alt: '', draggable: 'false' }))),
      S.ui.qGrade,
      S.ui.qLinks,
      svg,
      textos.map((it) => el(it, h('div', { class: 'cm-qtexto', style: `${it.nota ? '' : `color:${qCorReal(it.cor)};`}font-size:${it.tam || 42}px`, text: it.texto || '' }),
        h('small', { class: 'cm-qautor', text: it.autor === S.sess.gm ? 'mestre' : nome(it.autor) }))),
      marcas.map((it) => h('div', { class: 'cm-qit cm-q-marca' + (S.qLinkDe === it.id ? ' cm-qde' : '') + (qPode(it) ? ' cm-qmeu' : '') + (S.qSel === it.id ? ' cm-qsel' : ''), 'data-id': it.id, style: `left:${it.x}px;top:${it.y}px;--mc:${qCorMarca(it.cor)}` },
        h('i', { class: 'cm-qmarca-alvo', 'aria-hidden': 'true' }), h('small', { class: 'cm-qautor', text: (it.n ? String(it.n).padStart(2, '0') + ' · ' : '') + (it.autor === S.sess.gm ? 'mestre' : nome(it.autor)) }))),
      !its.length ? h('div', { class: 'cm-qvazio', style: `left:${QW / 2}px;top:${QH * 0.46}px` }, h('b', { text: 'A história começa aqui' }), h('span', { text: S.escreve && S.mestre ? 'Escreva, desenhe ou solte uma imagem — use as ferramentas do lado esquerdo.' : S.escreve ? 'Quando o mestre escrever, aparece aqui. Você pode marcar pontos e usar o laser.' : 'Quando a mesa escrever, aparece aqui.' })) : null,
      S.ui.qFx, qLaserCamada());
    qLayout(); qDesenharLinks(); qPintarLaco();
  }
  async function qApagar(id) {
    S.qSel = null;
    await salvar(() => qTirar([id]));
  }
  function qEditarTexto(it, novo) {
    const t = S.ui.qTabua; if (!t) return;
    const ta = h('textarea', { class: 'cm-qeditor', maxlength: 1500, style: `left:${it.x}px;top:${it.y}px;width:${Math.max(300, it.w || 360)}px;color:${novo ? '#111' : '#111'};font-size:${it.tam || S.qTam}px` });
    ta.value = it.texto || '';
    S.ui.qMundo.append(ta); S.qArrasto = 'editando';
    setTimeout(() => ta.focus(), 0);
    let feito = false;
    const fim = async (salvarTxt) => {
      if (feito) return; feito = true; S.qArrasto = null;
      const txt = ta.value.trim(); ta.remove();
      if (salvarTxt && txt) {
        if (novo) await salvar(() => qPor({ tipo: 'texto', texto: txt, x: it.x, y: it.y, w: Math.max(300, it.w || 360), cor: S.qCor, tam: S.qTam, ...(it.nota ? { nota: true } : {}), autor: S.me, ts: agora() }));
        else if (txt !== it.texto) await salvar(() => qMudar(it.id, { texto: txt }));
      } else if (salvarTxt && !txt && !novo) await qApagar(it.id);
      pintarQuadro();
    };
    ta.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); fim(false); } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); fim(true); } e.stopPropagation(); });
    ta.addEventListener('blur', () => fim(true));
  }
  function qFundo() {
    const c = qConf();
    let fundo = c.fundo, grade = c.grade || 'tema', des = c.des || 'grade';
    const corTema = () => { const v = getComputedStyle(document.documentElement).getPropertyValue('--red').trim(); return /^#[0-9a-f]{6}$/i.test(v) ? v : '#cf2b21'; };
    const prev = h('div', { class: 'cm-qprev' });
    const pinta = () => { prev.style.setProperty('--q-fundo', fundo); prev.style.setProperty('--q-grade', qGrade(grade)); prev.dataset.des = des;
      rc(desB, Q_DESENHOS.map(([v, n]) => h('button', { type: 'button', class: 'cm-btn cm-mini cm-qdes' + (v === des ? ' on' : ''), 'aria-pressed': String(v === des), text: n, onclick: () => { des = v; pinta(); } })));
      rc(opcs, ...Q_FUNDOS.map(([n, f, g]) => h('button', { type: 'button', class: 'cm-qfp' + (f === fundo && g === grade ? ' on' : ''), style: `--f:${f};--g:${qGrade(g)}`, onclick: () => { fundo = f; grade = g; fI.value = f; gI.value = g === 'tema' ? corTema() : g; pinta(); } }, h('i'), h('span', { text: n })))); };
    const opcs = h('div', { class: 'cm-qfps' }), desB = h('div', { class: 'cm-row' });
    const fI = h('input', { type: 'color', value: fundo, oninput: () => { fundo = fI.value; pinta(); } });
    const gI = h('input', { type: 'color', value: grade === 'tema' ? corTema() : grade, oninput: () => { grade = gI.value; pinta(); } });
    const corpoF = h('div', { style: 'display:flex;flex-direction:column;gap:12px;color:var(--ink)' },
      h('div', { class: 'cm-sub', text: 'As imagens ficam atrás da grade. Imagem clara pede grade escura; imagem escura, grade clara.' }),
      h('div', { class: 'cm-lbl' }, 'Desenho do fundo', desB),
      opcs, h('div', { class: 'cm-row' }, h('label', { class: 'cm-lbl' }, 'Cor do fundo', fI), h('label', { class: 'cm-lbl' }, 'Cor da grade', gI),
        btn('Grade na cor do site', () => { grade = 'tema'; gI.value = corTema(); pinta(); }, 'cm-mini')), prev);
    pinta();
    const j = janela('Fundo e grade', corpoF);
    corpoF.append(btn('Salvar', async () => { if (await salvar(() => qConfSalvar({ fundo, grade, des }))) j.fechar(); }, 'cm-pri'));
  }
  // mouse, dedo e caneta no quadro
  function qEventos(v) {
    let ar = null; // arrasto em andamento
    const itemEm = (e) => e.target.closest && e.target.closest('[data-id]');
    // ----- dois dedos: andam e dão zoom (o segundo dedo cancela o que o primeiro começou) -----
    const dedos = new Map(); let gesto = null;
    const doisDedos = () => { const [a, b] = [...dedos.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
    function cancelar() {
      const a = ar; ar = null; if (!a) return;
      if (S.qArrasto !== 'editando') S.qArrasto = null;
      v.classList.remove('cm-qpuxando');
      if (a.modo === 'laser') laserFim();
      if (a.modo === 'laco') rc(S.ui.qFx);
      pintarQuadro();
    }
    v.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || e.target.closest('.cm-qeditor')) return;
      if (e.isPrimary) { dedos.clear(); gesto = null; }
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (dedos.size === 2) { cancelar(); gesto = doisDedos(); try { v.setPointerCapture(e.pointerId); } catch { /* ok */ } }
    }, true);
    v.addEventListener('pointermove', (e) => {
      if (!dedos.has(e.pointerId)) return;
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!gesto || dedos.size < 2) return;
      const g = doisDedos();
      v.scrollLeft -= g.mx - gesto.mx; v.scrollTop -= g.my - gesto.my;
      if (gesto.d > 0 && Math.abs(g.d / gesto.d - 1) > 0.01) qZoom(g.d / gesto.d, g.mx, g.my); else g.d = gesto.d;
      gesto = g;
    });
    const tiraDedo = (e) => { dedos.delete(e.pointerId); if (!dedos.size) gesto = null; };
    v.addEventListener('pointerup', tiraDedo); v.addEventListener('pointercancel', tiraDedo);

    v.addEventListener('scroll', qCrescer);
    v.addEventListener('pointerleave', () => { S.ui.qMira.hidden = true; });
    const vista = (e) => { e.preventDefault(); ar = { modo: 'vista', cx: e.clientX, cy: e.clientY }; v.setPointerCapture(e.pointerId); v.classList.add('cm-qpuxando'); };
    v.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (gesto || e.target.closest('.cm-qeditor')) return;
      // a barra de rolagem é da tela, não do quadro
      if (e.target === v && e.pointerType === 'mouse') { const r = v.getBoundingClientRect(); if (e.clientX - r.left >= v.clientWidth || e.clientY - r.top >= v.clientHeight) return; }
      const f = S.qFerr, p = qCoord(e), mestre = S.escreve && S.mestre;
      if (f === 'mao') { vista(e); return; }
      if (f === 'laco' && mestre) {
        e.preventDefault(); v.setPointerCapture(e.pointerId);
        if (e.target.closest('.cm-qlacobox') || (S.qLaco && itemEm(e) && S.qLaco.includes(itemEm(e).dataset.id))) { ar = { modo: 'laco-mover', p0: p, dx: 0, dy: 0 }; S.qArrasto = 'laco'; return; }
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        rc(S.ui.qFx, path); ar = { modo: 'laco', pts: [p.x, p.y], path }; S.qArrasto = 'laco';
        if (S.qLaco) { S.qLaco = null; S.ui.qMundo.querySelectorAll('.cm-qlac').forEach((x) => x.classList.remove('cm-qlac')); qPintarLaco(); S.ui.qPintarBarra(); }
        return;
      }
      if (f === 'link' && mestre) {
        e.preventDefault();
        const it = itemEm(e) && qItem(itemEm(e).dataset.id), de = S.qLinkDe;
        S.qLinkDe = it && it.tipo !== 'traco' && de !== it.id && !qItem(de) ? it.id : null;
        if (it && it.tipo !== 'traco' && qItem(de) && de !== it.id) qLigar(de, it.id).then(pintarQuadro);
        pintarQuadro(); return;
      }
      const alca = e.target.closest('[data-alca]');
      if (alca) {
        const it = (S.d.quadro || []).find((x) => x.id === alca.dataset.alca); if (!it) return;
        e.preventDefault(); v.setPointerCapture(e.pointerId);
        ar = { modo: 'tam', it, el: alca.parentElement, p0: p, w0: it.w || 360, h0: it.h || 0 }; S.qArrasto = 'tam'; return;
      }
      if (f === 'laser' && S.escreve) { e.preventDefault(); v.setPointerCapture(e.pointerId); ar = { modo: 'laser' }; S.qArrasto = 'laser'; laserComecar(p); return; }
      // marcar: toque numa marca pega ela (como o Mover); em qualquer outro lugar (até em cima de imagem), marca
      // (marca e texto nascem ao soltar: o segundo dedo do zoom não deixa coisa no quadro)
      const naMarca = itemEm(e) && (S.d.quadro || []).some((x) => x.id === itemEm(e).dataset.id && x.tipo === 'marca');
      if (f === 'marca' && S.escreve && !naMarca) { e.preventDefault(); v.setPointerCapture(e.pointerId); ar = { modo: 'marca', p }; return; }
      if (f === 'lapis' && mestre) {
        e.preventDefault(); v.setPointerCapture(e.pointerId);
        const ns = 'http://www.w3.org/2000/svg', path = document.createElementNS(ns, 'path');
        path.setAttribute('stroke', qCorReal(S.qCor)); path.setAttribute('stroke-width', S.qEsp); S.ui.qSvg.append(path);
        ar = { modo: 'lapis', pts: [p.x, p.y], path }; path.setAttribute('d', qPts(ar.pts)); S.qArrasto = 'lapis'; return;
      }
      if (f === 'borracha' && mestre) { e.preventDefault(); v.setPointerCapture(e.pointerId); ar = { modo: 'borracha', mexidos: new Map(), caixas: new Map(), ult: p }; S.qArrasto = 'borracha'; qApagarDe(p, p, ar); return; }
      if ((f === 'texto' || f === 'nota') && mestre) {
        const it = itemEm(e) && (S.d.quadro || []).find((x) => x.id === itemEm(e).dataset.id);
        e.preventDefault(); v.setPointerCapture(e.pointerId);
        ar = { modo: 'texto', it: it && it.tipo === 'texto' && qPode(it) ? it : null, novo: { x: p.x, y: p.y - 10, w: 420, nota: f === 'nota' } }; return;
      }
      // mover: pega a coisa (se for sua) ou arrasta a vista
      const alvo = itemEm(e), it = alvo && (S.d.quadro || []).find((x) => x.id === alvo.dataset.id);
      if (it && qPode(it) && it.tipo !== 'traco') {
        e.preventDefault(); v.setPointerCapture(e.pointerId);
        if (S.qSel !== it.id) { S.qSel = it.id; pintarQuadro(); S.ui.qPintarBarra(); }
        const el = S.ui.qTabua.querySelector(`.cm-qit[data-id="${CSS.escape(it.id)}"]`);
        ar = { modo: 'mover', it, el, p0: p, x0: it.x, y0: it.y, mexeu: false }; S.qArrasto = 'mover'; return;
      }
      if (it && qPode(it) && it.tipo === 'traco') { S.qSel = it.id; pintarQuadro(); S.ui.qPintarBarra(); return; }
      if (S.qSel) { S.qSel = null; pintarQuadro(); S.ui.qPintarBarra(); }
      vista(e);
    });
    v.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        const m = S.ui.qMira, p = qCoord(e), r = S.ui.qCena.getBoundingClientRect();
        m.hidden = !S.mestre || !S.escreve || S.qFerr === 'mover' || S.qFerr === 'mao';
        if (!m.hidden) { m.textContent = `X${p.x} Y${p.y}`; m.style.left = `${e.clientX - r.left + 14}px`; m.style.top = `${e.clientY - r.top + 14}px`; }
      }
      if (!ar) return;
      if (ar.modo === 'vista') { v.scrollLeft -= e.clientX - ar.cx; v.scrollTop -= e.clientY - ar.cy; ar.cx = e.clientX; ar.cy = e.clientY; return; }
      const p = qCoord(e);
      if (ar.modo === 'laser') { laserAndar(p); return; }
      if (ar.modo === 'lapis') { const n = ar.pts.length; if (Math.hypot(p.x - ar.pts[n - 2], p.y - ar.pts[n - 1]) >= 3) { ar.pts.push(p.x, p.y); ar.path.setAttribute('d', qPts(ar.pts)); } return; }
      if (ar.modo === 'borracha') { qApagarDe(ar.ult, p, ar); ar.ult = p; return; }
      if (ar.modo === 'laco') { ar.pts.push(p.x, p.y); ar.path.setAttribute('d', qPts(ar.pts) + 'Z'); return; }
      if (ar.modo === 'laco-mover') { ar.dx = p.x - ar.p0.x; ar.dy = p.y - ar.p0.y; qLacoArrastar(ar.dx, ar.dy); return; }
      if (ar.modo === 'mover') { const dx = p.x - ar.p0.x, dy = p.y - ar.p0.y; if (Math.abs(dx) + Math.abs(dy) > 2) ar.mexeu = true; ar.nx = Math.round(Math.max(Q_X0, Math.min(Q_X1 - 40, ar.x0 + dx))); ar.ny = Math.round(Math.max(Q_Y0, Math.min(Q_Y1 - 40, ar.y0 + dy))); if (ar.el) { ar.el.style.left = ar.nx + 'px'; ar.el.style.top = ar.ny + 'px'; } qDesenharLinks(); return; }
      if (ar.modo === 'tam') {
        const nw = Math.round(Math.max(80, ar.w0 + (p.x - ar.p0.x))); ar.nw = nw;
        if (ar.it.tipo === 'imagem' && ar.h0) { ar.nh = Math.round(nw * ar.h0 / ar.w0); ar.el.style.height = ar.nh + 'px'; }
        ar.el.style.width = nw + 'px';
        qDesenharLinks();
      }
    });
    const solta = async () => {
      const a = ar; ar = null; if (S.qArrasto !== 'editando') S.qArrasto = null; v.classList.remove('cm-qpuxando');
      if (!a) return;
      if (a.modo === 'laser') { laserFim(); return; }
      if (a.modo === 'vista') return;
      if (a.modo === 'texto') { if (a.it) qEditarTexto(a.it); else qEditarTexto(a.novo, true); return; }
      if (a.modo === 'laco') { rc(S.ui.qFx); qFecharLaco(a.pts); S.ui.qPintarBarra(); }
      else if (a.modo === 'laco-mover') { if (Math.abs(a.dx) + Math.abs(a.dy) > 2) await salvar(() => qLacoMover(a.dx, a.dy)); }
      else if (a.modo === 'marca') await salvar(() => qPor({ tipo: 'marca', x: a.p.x, y: a.p.y, cor: S.qCor, ...(salaAoVivo.ativo() ? { n: qNumeroMarca() } : {}), autor: S.me, ts: agora() }));
      else if (a.modo === 'lapis') { const pts = a.pts.length >= 4 ? a.pts.slice(0, 4000) : [...a.pts, a.pts[0] + 1, a.pts[1]]; await salvar(() => qPor({ tipo: 'traco', pts, cor: S.qCor, esp: S.qEsp, autor: S.me, ts: agora() })); }
      else if (a.modo === 'borracha') await qApagarFim(a);
      else if (a.modo === 'mover' && a.mexeu) await salvar(() => qMudar(a.it.id, { x: a.nx, y: a.ny }));
      else if (a.modo === 'tam' && a.nw) await salvar(() => qMudar(a.it.id, a.nh ? { w: a.nw, h: a.nh } : { w: a.nw }));
      pintarQuadro();
    };
    v.addEventListener('pointerup', (e) => { if (!gesto) solta(e); }); v.addEventListener('pointercancel', (e) => { if (ar && ['texto', 'marca'].includes(ar.modo)) cancelar(); else if (!gesto) solta(e); });
    v.addEventListener('dblclick', (e) => { const alvo = itemEm(e), it = alvo && (S.d.quadro || []).find((x) => x.id === alvo.dataset.id); if (it && it.tipo === 'texto' && qPode(it) && S.qFerr === 'mover') qEditarTexto(it); });
    v.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); e.stopPropagation(); qZoom(Math.pow(1.15, Math.max(-1, Math.min(1, -e.deltaY / 100))), e.clientX, e.clientY); }, { passive: false });
    v.addEventListener('keydown', (e) => { if ((e.key === 'Delete' || e.key === 'Backspace') && S.qSel && !e.target.closest('textarea')) { const it = (S.d.quadro || []).find((x) => x.id === S.qSel); if (it && qPode(it)) { e.preventDefault(); qApagar(it.id); } } });
  }
  // ----- laser: um traço que brilha e some; passa pela sala ao vivo (não fica guardado) -----
  const lasers = new Map(); // `${uid}:${k}` → { p (path), pts, t }
  let laserMeu = null; // { k, chave, fila, t }
  function qLaserCamada() {
    if (!S.ui.qLaser) {
      const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      sv.setAttribute('class', 'cm-qlaser'); sv.setAttribute('aria-hidden', 'true');
      S.ui.qLaser = sv;
    }
    return S.ui.qLaser;
  }
  function laserPor(chave, pts, fim) {
    let l = lasers.get(chave);
    if (!l) {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      qLaserCamada().append(p); l = { p, pts: [] }; lasers.set(chave, l);
    }
    if (pts.length) { l.pts.push(...pts); l.p.setAttribute('d', qPts(l.pts.length > 2 ? l.pts : l.pts.concat(l.pts))); }
    clearTimeout(l.t);
    l.t = setTimeout(() => laserSome(chave), fim ? 0 : 4000); // sem notícia: some sozinho
  }
  function laserSome(chave) {
    const l = lasers.get(chave); if (!l) return;
    lasers.delete(chave); clearTimeout(l.t);
    l.p.classList.add('cm-qlz-some'); setTimeout(() => l.p.remove(), 1300);
  }
  // chegou da mesa (sala-ao-vivo.js)
  function laserChegou(d) { if (d && d.uid !== S.me && Array.isArray(d.pts)) laserPor(`${d.uid}:${d.k}`, d.pts, d.fim); }
  function laserMandar(fim) {
    const m = laserMeu; if (!m) return;
    const pts = m.fila.splice(0);
    if ((pts.length || fim) && salaAoVivo.ativo()) salaAoVivo.soltar({ t: 'laser', k: m.k, pts, fim: !!fim });
    if (fim) { clearInterval(m.t); laserMeu = null; }
  }
  function laserComecar(p) {
    if (laserMeu) laserFim();
    const k = Math.random().toString(36).slice(2, 10);
    laserMeu = { k, chave: `eu:${k}`, fila: [p.x, p.y], t: setInterval(() => laserMandar(false), 200) };
    laserPor(laserMeu.chave, [p.x, p.y], false);
  }
  function laserAndar(p) {
    const m = laserMeu; if (!m) return;
    m.fila.push(p.x, p.y);
    if (m.fila.length > 236) m.fila.splice(0, m.fila.length - 236);
    laserPor(m.chave, [p.x, p.y], false);
  }
  function laserFim() { const m = laserMeu; if (!m) return; laserMandar(true); laserSome(m.chave); }

  // ---------- HISTÓRIA: as ferramentas do mestre iguais às do Quadro da ficha (scripts/historia/quadro.js) ----------
  // Laço, Link, Nota, Mão, borracha que apaga só o pedaço, Desfazer/Refazer, Limpar, tela cheia, dois dedos e o quadro
  // que cresce conforme anda. Tudo é guardado onde a História já ficava (servidor da sala; sem ele, sessoes/{sid}/quadro),
  // em campos a mais das mesmas coisas: `nota` (texto com cara de holograma), `liga` (ids ligados por uma linha), `n`
  // (número da marca) e `cortes` (onde o traço recomeça em pts). O Quadro da ficha continua só no navegador.

  // ----- o tamanho: cresce em pedaços; é de cada tela (não é guardado) e sempre cabe o que o servidor aceita -----
  const Q_PED = 800, Q_X0 = -4800, Q_Y0 = -4800, Q_X1 = 9600, Q_Y1 = 9200;
  function qLim() {
    const sid = S.sess && S.sess.id;
    if (!S.qLim || S.qLim.sid !== sid) S.qLim = { sid, x0: 0, y0: 0, x1: QW, y1: QH };
    return S.qLim;
  }
  function qLayout() {
    const t = S.ui.qTabua, m = S.ui.qMundo; if (!t || !m) return;
    const l = qLim(), w = l.x1 - l.x0, a = l.y1 - l.y0, z = S.qz || 0.4;
    Object.assign(t.style, { zoom: z, width: `${w}px`, height: `${a}px` });
    Object.assign(m.style, { left: `${-l.x0}px`, top: `${-l.y0}px` });
    m.style.setProperty('--q-ox', `${-l.x0}px`); m.style.setProperty('--q-oy', `${-l.y0}px`);
    for (const e of [S.ui.qGrade, S.ui.qSvg, S.ui.qLinks, S.ui.qLaser, S.ui.qFx]) {
      if (!e) continue;
      Object.assign(e.style, { left: `${l.x0}px`, top: `${l.y0}px`, width: `${w}px`, height: `${a}px` });
      if (e !== S.ui.qGrade) e.setAttribute('viewBox', `${l.x0} ${l.y0} ${w} ${a}`);
    }
    qRotulos();
    if (S.ui.qPct) S.ui.qPct.textContent = Math.round(z * 100) + '%';
  }
  // letras e números da grade: A1 é sempre o mesmo lugar; pra esquerda e pra cima vão com menos (-A, -1)
  const qLetra = (i) => (i < 0 ? '-' + qLetra(-i - 1) : (i > 25 ? qLetra(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26)));
  function qRotulos() {
    const g = S.ui.qGrade; if (!g) return;
    const l = qLim(), k = [l.x0, l.y0, l.x1, l.y1].join(); if (g.dataset.lim === k) return;
    g.dataset.lim = k;
    const n = (a, b) => Array.from({ length: (b - a) / 200 }, (_, i) => a / 200 + i);
    rc(g, n(l.x0, l.x1).map((i) => h('span', { class: 'cm-qcx', style: `left:${i * 200 - l.x0 + 10}px;top:${8 - l.y0}px`, text: qLetra(i) })),
      n(l.y0, l.y1).map((i) => h('span', { class: 'cm-qcy', style: `top:${i * 200 - l.y0 + 8}px;left:${12 - l.x0}px`, text: String(i < 0 ? i : i + 1) })));
  }
  // garante que o retângulo cabe; se cresceu pra esquerda ou pra cima, a tela não pula
  function qGarantir(x0, y0, x1, y1) {
    const l = qLim(), n = { ...l }, v = S.ui.qVista, z = S.qz || 0.4;
    while (n.x0 > x0 && n.x0 > Q_X0) n.x0 -= Q_PED;
    while (n.y0 > y0 && n.y0 > Q_Y0) n.y0 -= Q_PED;
    while (n.x1 < x1 && n.x1 < Q_X1) n.x1 += Q_PED;
    while (n.y1 < y1 && n.y1 < Q_Y1) n.y1 += Q_PED;
    if (n.x0 === l.x0 && n.y0 === l.y0 && n.x1 === l.x1 && n.y1 === l.y1) return false;
    S.qLim = n; qLayout();
    if (v && n.x0 !== l.x0) v.scrollLeft += (l.x0 - n.x0) * z;
    if (v && n.y0 !== l.y0) v.scrollTop += (l.y0 - n.y0) * z;
    return true;
  }
  // a tela perto da borda: mais quadro daquele lado
  function qCrescer() {
    const v = S.ui.qVista; if (!v || !v.clientWidth || !S.qz) return;
    const mx = v.clientWidth * 0.35, my = v.clientHeight * 0.35;
    for (let i = 0; i < 20; i++) {
      const l = qLim();
      if (!qGarantir(l.x0 - (v.scrollLeft < mx ? 1 : 0), l.y0 - (v.scrollTop < my ? 1 : 0),
        l.x1 + (v.scrollLeft + v.clientWidth > v.scrollWidth - mx ? 1 : 0), l.y1 + (v.scrollTop + v.clientHeight > v.scrollHeight - my ? 1 : 0))) break;
    }
  }
  // põe o ponto (x, y) do quadro no canto da tela
  function qCanto(x, y) {
    const v = S.ui.qVista; if (!v) return;
    const l = qLim(), z = S.qz || 0.4;
    v.scrollLeft = (x - l.x0) * z; v.scrollTop = (y - l.y0) * z;
    qCrescer();
  }
  // a caixa de uma coisa na tela, em pontos do quadro
  function qCaixa(el) {
    const r = el.getBoundingClientRect(), m = S.ui.qMundo.getBoundingClientRect(), z = S.qz || 0.4;
    return { x0: (r.left - m.left) / z, y0: (r.top - m.top) / z, x1: (r.right - m.left) / z, y1: (r.bottom - m.top) / z };
  }
  const qElDe = (id) => S.ui.qMundo && S.ui.qMundo.querySelector(`[data-id="${CSS.escape(id)}"]`);
  const qItem = (id) => (S.d.quadro || []).find((x) => x.id === id);
  function qCaixaDe(it) {
    if (it.tipo !== 'traco') { const el = qElDe(it.id); return el ? qCaixa(el) : null; }
    const p = it.pts || [], r = (it.esp || 6) / 2, c = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (let i = 0; i < p.length; i += 2) { c.x0 = Math.min(c.x0, p[i] - r); c.x1 = Math.max(c.x1, p[i] + r); c.y0 = Math.min(c.y0, p[i + 1] - r); c.y1 = Math.max(c.y1, p[i + 1] + r); }
    return p.length ? c : null;
  }
  function qCaixaDeTodos(its) {
    const cs = its.map(qCaixaDe).filter(Boolean); if (!cs.length) return null;
    return { x0: Math.min(...cs.map((c) => c.x0)), y0: Math.min(...cs.map((c) => c.y0)), x1: Math.max(...cs.map((c) => c.x1)), y1: Math.max(...cs.map((c) => c.y1)) };
  }

  // ----- histórico: o que ESTE mestre fez nesta sala (Desfazer não mexe no que os outros fizeram) -----
  // uma mudança: { id, antes, depois } com a coisa inteira (null = não existia) ou, com muda:true, só os campos mudados
  function qHist() {
    const sid = S.sess && S.sess.id;
    if (!S.qHist || S.qHist.sid !== sid) S.qHist = { sid, desf: [], ref: [], indo: false };
    return S.qHist;
  }
  function qAnotar(mud) {
    if (!mud.length || !S.mestre) return;
    const x = qHist(); x.desf.push(mud); if (x.desf.length > 40) x.desf.shift(); x.ref.length = 0;
    if (S.ui.qPintarBarra) S.ui.qPintarBarra();
  }
  async function qVoltar(refazer) {
    const x = qHist(), de = refazer ? x.ref : x.desf, para = refazer ? x.desf : x.ref;
    if (x.indo || S.qArrasto || !de.length) return;
    x.indo = true; S.qSel = null; S.qLaco = null;
    const op = de.pop(), inv = refazer ? op : op.map((m) => ({ ...m, antes: m.depois, depois: m.antes }));
    const ok = await salvar(() => qGravar(inv, true));
    (ok ? para : de).push(op); x.indo = false;
    pintarQuadro(); if (S.ui.qPintarBarra) S.ui.qPintarBarra();
  }
  // a mesa inteira vê: pergunta antes; dá pra voltar com o Desfazer
  async function qLimpar() {
    const its = S.d.quadro || []; if (!its.length) return;
    if (!(await confirmar('Limpar o quadro da História inteiro (desenhos, textos, notas, imagens e marcas, também as dos players)? Some pra mesa toda. Se for sem querer, o Desfazer traz de volta.', 'Limpar tudo'))) return;
    S.qSel = null; S.qLaco = null;
    await salvar(() => qTirar(its.map((x) => x.id)));
    pintarQuadro();
  }

  // ----- borracha: apaga só o pedaço por onde passa (o traço continua um só, com cortes) -----
  function qPartes(it) {
    const p = it.pts || [], cs = [0, ...(it.cortes || []).filter((c) => c > 0 && c < p.length), p.length];
    return cs.slice(1).map((c, i) => p.slice(cs[i], c)).filter((x) => x.length >= 4);
  }
  function qJuntar(partes) {
    let ps = partes.map((p) => p.map(Math.round));
    // o servidor aceita até 4000 números por traço: passou (muitos cortes), tira pontos do meio dos pedaços compridos
    for (let i = 0; i < 6 && ps.reduce((n, p) => n + p.length, 0) > 4000; i++) ps = ps.map((p) => (p.length <= 8 ? p : p.filter((_, j) => { const k = j >> 1; return k === 0 || k === (p.length >> 1) - 1 || k % 2 === 0; })));
    const pts = [], cortes = [];
    for (const p of ps) { if (pts.length) cortes.push(pts.length); pts.push(...p); }
    return { pts, cortes };
  }
  // tira das partes o que está a até r do ponto (cx, cy); devolve null se não pegou nada
  function qFurar(partes, cx, cy, r) {
    let mudou = false;
    const out = [];
    for (const p of partes) {
      let at = [];
      const fecha = () => { if (at.length >= 4) out.push(at); at = []; };
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i], ay = p[i + 1], dx = p[i + 2] - ax, dy = p[i + 3] - ay, fx = ax - cx, fy = ay - cy;
        const a = dx * dx + dy * dy, b = 2 * (fx * dx + fy * dy), c = fx * fx + fy * fy - r * r, d = b * b - 4 * a * c;
        let t0 = 2, t1 = 2; // o trecho [t0, t1] do segmento está dentro do círculo
        if (a === 0) { if (c <= 0) { t0 = 0; t1 = 1; } } else if (d > 0) { const q = Math.sqrt(d); t0 = (-b - q) / (2 * a); t1 = (-b + q) / (2 * a); }
        if (t0 >= 1 || t1 <= 0) { if (!at.length) at.push(ax, ay); at.push(p[i + 2], p[i + 3]); continue; }
        mudou = true;
        if (t0 > 0) { if (!at.length) at.push(ax, ay); at.push(ax + dx * t0, ay + dy * t0); }
        fecha();
        if (t1 < 1) at.push(ax + dx * t1, ay + dy * t1, p[i + 2], p[i + 3]);
      }
      fecha();
    }
    return mudou ? out : null;
  }
  const qRaio = () => Math.max(30, (S.qEsp || 9) * 1.8);
  // passa a borracha de a até b: muda na tela; o que mudou fica em ar.mexidos (id → partes) pra gravar no fim
  function qApagarDe(a, b, ar) {
    const r = qRaio(), n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (r / 2)));
    for (const it of S.d.quadro || []) {
      if (it.tipo !== 'traco' || !qPode(it)) continue;
      const e = (it.esp || 6) / 2, cx = ar.caixas.get(it.id) || qCaixaDe(it); if (!cx) continue;
      ar.caixas.set(it.id, cx);
      if (Math.max(a.x, b.x) + r < cx.x0 || Math.min(a.x, b.x) - r > cx.x1 || Math.max(a.y, b.y) + r < cx.y0 || Math.min(a.y, b.y) - r > cx.y1) continue;
      let ps = ar.mexidos.get(it.id) || qPartes(it), mudou = false;
      for (let i = 0; i <= n; i++) { const o = qFurar(ps, a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, r + e); if (o) { ps = o; mudou = true; } }
      if (!mudou) continue;
      ar.mexidos.set(it.id, ps);
      const el = qElDe(it.id), j = qJuntar(ps); if (el) el.setAttribute('d', qPts(j.pts, j.cortes));
    }
  }
  async function qApagarFim(ar) {
    const mud = [];
    for (const [id, ps] of ar.mexidos) {
      const it = qItem(id); if (!it) continue;
      if (!ps.length) mud.push({ id, antes: it, depois: null });
      else mud.push({ id, muda: true, antes: { pts: it.pts, cortes: it.cortes || [] }, depois: qJuntar(ps) });
    }
    if (mud.length) await salvar(() => qGravar(mud));
  }

  // ----- link: uma linha de dados entre duas coisas (guardada numa delas); de novo no mesmo par, desliga -----
  async function qLigar(a, b) {
    const x = qItem(a), y = qItem(b); if (!x || !y) return;
    const muda = (it, liga) => salvar(() => qMudar(it.id, { liga }));
    if ((x.liga || []).includes(b)) { await muda(x, x.liga.filter((i) => i !== b)); return; }
    if ((y.liga || []).includes(a)) { await muda(y, y.liga.filter((i) => i !== a)); return; }
    const [de, pra] = x.tipo === 'marca' && y.tipo !== 'marca' ? [y, x] : [x, y];
    await muda(de, [...(de.liga || []).filter(qItem), pra.id].slice(-60));
  }
  function qDesenharLinks() {
    const sv = S.ui.qLinks; if (!sv) return;
    const meio = (it) => { const c = it.tipo === 'marca' && qElDe(it.id) ? qCaixa(qElDe(it.id).firstElementChild) : qCaixaDe(it); return c && { x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2 }; };
    let s = '', i = 0;
    for (const it of S.d.quadro || []) for (const id of it.liga || []) {
      const o = qItem(id), p = o && meio(it), q = o && meio(o); if (!p || !q) continue;
      const mx = (p.x + q.x) / 2 + (q.y - p.y) * 0.15, my = (p.y + q.y) / 2 - (q.x - p.x) * 0.15;
      const d = `M${p.x.toFixed(1)} ${p.y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
      s += `<path class="cm-qlk" d="${d}"/><circle class="cm-qlk-luz" r="9"><animateMotion dur="${(2 + (i++ % 3) * 0.4).toFixed(1)}s" repeatCount="indefinite" path="${d}"/></circle>`;
    }
    sv.innerHTML = s;
  }

  // ----- laço: contorna e pega o que está dentro (o traço inteiro, se metade dele está dentro) -----
  const qLacoItens = () => (S.mestre && S.qLaco ? S.qLaco.map(qItem).filter(Boolean) : []);
  function qDentro(x, y, poly) {
    let d = false;
    for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
      const [ax, ay, bx, by] = [poly[i], poly[i + 1], poly[j], poly[j + 1]];
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) d = !d;
    }
    return d;
  }
  function qFecharLaco(poly) {
    const ids = [];
    if (poly.length >= 6) for (const it of S.d.quadro || []) {
      if (!qPode(it)) continue;
      if (it.tipo === 'traco') {
        const p = it.pts || []; let n = 0;
        for (let i = 0; i < p.length; i += 2) if (qDentro(p[i], p[i + 1], poly)) n++;
        if (n && n >= p.length / 4) ids.push(it.id);
      } else { const c = qCaixaDe(it); if (c && qDentro((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, poly)) ids.push(it.id); }
    }
    S.qLaco = ids.length ? ids : null;
  }
  function qPintarLaco() {
    const m = S.ui.qMundo; if (!m) return;
    m.querySelectorAll('.cm-qlacobox').forEach((e) => e.remove());
    const its = qLacoItens(); if (!its.length) return;
    its.forEach((it) => { const el = qElDe(it.id); if (el) el.classList.add('cm-qlac'); });
    const c = qCaixaDeTodos(its); if (!c) return;
    m.append(h('div', { class: 'cm-qlacobox', style: `left:${c.x0 - 14}px;top:${c.y0 - 14}px;width:${c.x1 - c.x0 + 28}px;height:${c.y1 - c.y0 + 28}px` }));
  }
  function qLacoArrastar(dx, dy) {
    for (const id of S.qLaco || []) { const el = qElDe(id); if (el) el.style.translate = `${dx}px ${dy}px`; }
    const b = S.ui.qMundo.querySelector('.cm-qlacobox'); if (b) b.style.translate = `${dx}px ${dy}px`;
    qDesenharLinks();
  }
  const qAndou = (it, dx, dy) => (it.tipo === 'traco' ? { pts: it.pts.map((v, i) => v + (i % 2 ? dy : dx)), cortes: it.cortes || [] } : { x: it.x + dx, y: it.y + dy });
  const qLacoMover = (dx, dy) => qGravar(qLacoItens().map((it) => ({ id: it.id, muda: true, antes: qAndou(it, 0, 0), depois: qAndou(it, dx, dy) })));
  async function qLacoApagar() {
    const ids = qLacoItens().map((x) => x.id); S.qLaco = null;
    if (ids.length) await salvar(() => qTirar(ids));
    pintarQuadro(); S.ui.qPintarBarra();
  }
  async function qLacoDuplicar() {
    const its = qLacoItens(); if (!its.length) return;
    const novo = new Map(its.map((it) => [it.id, qNovoId()]));
    let n = qNumeroMarca();
    const copias = its.map((it) => {
      const c = { ...it, ...qAndou(it, 40, 40), id: novo.get(it.id), autor: S.me, ts: agora() };
      delete c.liga; const liga = (it.liga || []).filter((i) => novo.has(i)).map((i) => novo.get(i)); if (liga.length) c.liga = liga;
      if (it.tipo === 'marca' && it.n) c.n = n++;
      return c;
    });
    if (await salvar(() => qPor(copias))) S.qLaco = copias.map((c) => c.id); // a cópia fica selecionada
    pintarQuadro(); S.ui.qPintarBarra();
  }
  async function qLacoPintar(cor) {
    const mud = qLacoItens().filter((it) => it.tipo !== 'imagem' && !it.nota && it.cor !== cor).map((it) => ({ id: it.id, muda: true, antes: { cor: it.cor || 'auto' }, depois: { cor } }));
    if (mud.length) { await salvar(() => qGravar(mud)); pintarQuadro(); }
  }
  // o número da próxima marca (as marcas são "01", "02"…, como os pings do Quadro da ficha)
  const qNumeroMarca = () => 1 + (S.d.quadro || []).reduce((m, x) => (x.tipo === 'marca' && x.n > m ? x.n : m), 0);

  // ----- tela cheia (só o quadro) e teclado -----
  function qCheia(on) {
    S.qCheia = on;
    if (S.ui.qCena) S.ui.qCena.classList.toggle('cm-qcheia', on);
    if (S.ui.qPintarBarra) S.ui.qPintarBarra();
    requestAnimationFrame(qCrescer);
  }
  const qNaTela = () => !!(S.ui.qCena && S.ui.qCena.isConnected && S.ui.qCena.getClientRects().length);
  aoEsc(46, () => {
    if (!qNaTela()) return false;
    if (S.qLaco || S.qLinkDe) { S.qLaco = null; S.qLinkDe = null; pintarQuadro(); S.ui.qPintarBarra(); return true; }
    if (S.qCheia) { qCheia(false); return true; }
    return false;
  });
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || !S.mestre || !qNaTela() || document.querySelector('.jn-bg,.cfm-bg,.cm-modal-fundo')) return;
    const alvo = e.target;
    if (alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName))) return; // o campo tem o próprio desfazer
    const ctrl = e.ctrlKey || e.metaKey, tecla = e.key.toLowerCase();
    if (ctrl && tecla === 'z' && !e.shiftKey) { e.preventDefault(); qVoltar(false); }
    else if (ctrl && (tecla === 'y' || (tecla === 'z' && e.shiftKey))) { e.preventDefault(); qVoltar(true); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && qLacoItens().length) { e.preventDefault(); qLacoApagar(); }
  });
  // ---------- LUGARES da cidade (distritos, pontos, eventos): usados pela História ----------
  const npcsEm = (lid) => S.d.npcs.filter((n) => n.local === lid && (S.mestre || !n.oculto));
  const missoesEm = (lid) => S.d.missoes.filter((m) => m.local === lid && m.status !== 'concluida');
  function editarCidade() {
    const m = S.d.mapa || {};
    const nomeI = h('input', { class: 'cm-in', value: m.cidade || '', maxlength: 60, placeholder: 'Nome da cidade' });
    const desc = h('textarea', { class: 'cm-ta', maxlength: 1500, placeholder: 'Uma apresentação curta da cidade' }); desc.value = m.descricao || '';
    const c = h('div', { style: 'display:flex;flex-direction:column;gap:10px;color:var(--ink)' }, h('label', { class: 'cm-lbl' }, 'Cidade', nomeI), h('label', { class: 'cm-lbl' }, 'Descrição', desc));
    const j = janela('Cidade', c);
    c.append(btn('Salvar', async () => { if (await salvar(() => dok('conteudo', 'mapa').set({ ...m, cidade: nomeI.value.trim(), descricao: desc.value.trim(), autor: S.me, ts: agora() }))) j.fechar(); }, 'cm-pri'));
  }
  function formLocal(l) {
    l = l || {};
    const nomeI = h('input', { class: 'cm-in', value: l.nome || '', maxlength: 60 });
    const tipo = h('select', { class: 'cm-sel' }, Object.entries(TIPOS_LOCAL).map(([k, v]) => h('option', { value: k, text: v })));
    tipo.value = l.tipo || 'local';
    let cor = l.cor || CORES[0];
    const cores = h('div', { class: 'cm-row' });
    const pintaCores = () => rc(cores, ...CORES.map((c) => h('button', { type: 'button', 'aria-label': `Cor ${c}`, style: `width:30px;height:30px;background:${c};border:${c === cor ? '3px solid #000' : '1px solid #999'};cursor:pointer`, onclick: () => { cor = c; pintaCores(); } })));
    pintaCores();
    const desc = h('textarea', { class: 'cm-ta', maxlength: 2000 }); desc.value = l.descricao || '';
    const img = campoImagem(l.img);
    const c = h('div', { style: 'display:flex;flex-direction:column;gap:10px;color:var(--ink)' },
      h('label', { class: 'cm-lbl' }, 'Nome', nomeI), h('label', { class: 'cm-lbl' }, 'Tipo', tipo),
      h('div', { class: 'cm-lbl' }, 'Cor (identidade do lugar)', cores), h('label', { class: 'cm-lbl' }, 'Descrição, pontos de interesse, eventos', desc), img.el);
    const j = janela(l.id ? 'Editar lugar' : 'Novo lugar', c);
    c.append(btn('Salvar', async () => {
      const n = nomeI.value.trim(); if (!n) { nomeI.focus(); return; }
      const dados = { nome: n, tipo: tipo.value, cor, descricao: desc.value.trim(), img: img.valor(), autor: S.me, ts: agora() };
      if (await salvar(() => (l.id ? dok('locais', l.id).set(dados) : col('locais').add(dados)))) j.fechar();
    }, 'cm-pri'));
    nomeI.focus();
  }
  function verLocal(id) {
    const l = localDe(id); if (!l) return;
    const c = h('div', { style: 'display:flex;flex-direction:column;gap:10px;color:var(--ink)' },
      h('div', { class: 'cm-meta' }, h('span', { class: 'cm-tag', style: `border-color:${l.cor}`, text: TIPOS_LOCAL[l.tipo] || 'Local' })),
      l.img ? h('img', { src: imgSrc(l.img), alt: '', style: 'max-width:100%;max-height:260px;object-fit:contain' }) : null,
      l.descricao ? h('div', { style: 'white-space:pre-wrap;line-height:1.45', text: l.descricao }) : null);
    const lista = (tit, arr, rot, fn) => { if (arr.length) c.append(h('b', { text: tit }), h('div', { class: 'cm-row' }, arr.map((x) => h('button', { type: 'button', class: 'cm-btn cm-mini', text: rot(x), onclick: () => { j.fechar(); fn(x); } })))); };
    const j = janela(l.nome, c);
    lista('Quem está aqui', npcsEm(l.id), (n) => n.nome, (n) => { abrir('npcs'); S.npcAberto = n.id; atualizar(); });
    lista('Missões daqui', missoesEm(l.id), (m) => m.titulo, () => abrir('missoes'));
    if (S.mestre) c.append(h('div', { class: 'cm-row' },
      btn('Editar', () => { j.fechar(); formLocal(l); }, 'cm-mini'),
      btn('Apagar', async () => { j.fechar(); await apagar(dok('locais', l.id), `Apagar “${l.nome}”?`); }, 'cm-mini cm-perigo')));
  }

  // ---------- NPCs e conversas ----------
  function relDe(uid, npc) { const r = S.d.rep[uid]; return (r && r.npcs && r.npcs[npc]) || 0; }
  function barraRel(v) {
    const nomeR = (REL.find((x) => x[0] === v) || [0, 'Neutro'])[1];
    return h('div', { class: 'cm-rel' }, 'Relação:', h('span', { class: 'cm-relbar', 'aria-hidden': 'true' }, [-3, -2, -1, 0, 1, 2, 3].map((k) => h('i', { class: (v >= 0 ? (k >= 0 && k <= v) : (k <= 0 && k >= v)) ? 'on' : '' }))), h('span', { text: nomeR }));
  }
  SECOES.npcs = {
    montar(w) {
      const top = h('div', { class: 'cm-h' }, h('h2', { text: 'NPCs' }));
      if (S.mestre) top.append(btn('＋ Novo NPC', () => formNpc(), 'cm-mini'), S.ui.caixa = btn('Conversas', () => { S.npcAberto = null; S.chatNpc = null; S.ui.modoCaixa = !S.ui.modoCaixa; if (!S.ui.modoCaixa) fecharThread(); atualizar(); }, 'cm-mini'));
      w.append(top);
      S.ui.area = h('div', { style: 'display:flex;flex-direction:column;gap:10px', 'data-vivo': '' });
      w.append(S.ui.area);
    },
    atualizar() {
      const a = S.ui.area;
      if (S.ui.caixa) { const n = S.d.conversas.filter((c) => c.ultimoDe === 'jogador').length; S.ui.caixa.textContent = `Conversas${n ? ` (${n})` : ''}`; }
      if (S.mestre && (S.ui.modoCaixa || S.threadDe)) { rc(a, ...(S.threadDe ? viewThread() : caixaEntrada())); rolarChat(); return; }
      if (S.chatNpc && npcDe(S.chatNpc)) { rc(a, ...viewChat(npcDe(S.chatNpc))); rolarChat(); return; }
      if (S.npcAberto && npcDe(S.npcAberto)) { rc(a, viewNpc(npcDe(S.npcAberto))); return; }
      const vis = S.d.npcs.filter((n) => S.mestre || !n.oculto);
      if (!vis.length) { rc(a, h('div', { class: 'cm-vazio', text: S.mestre ? 'Nenhum NPC. Os jogadores conversam com eles e você responde.' : 'Nenhum NPC ainda.' })); return; }
      rc(a, h('div', { class: 'cm-fichas' }, vis.map((n) => {
        const naoLidas = S.mestre ? 0 : S.d.msgs.filter((m) => m.npc === n.id && m.de === 'npc' && m.ts > ((S.visto && S.visto.npcs) || 0)).length;
        return h('button', { type: 'button', class: 'cm-ficha' + (n.oculto ? ' cm-oculto' : ''), onclick: () => { S.npcAberto = n.id; atualizar(); corpo.scrollTop = 0; } },
          avatar(n.nome, n.img, 'cm-retrato'), naoLidas ? h('span', { class: 'cm-n cm-n-canto', text: naoLidas }) : null,
          h('span', { class: 'cm-ficha-nome', text: n.nome }),
          h('span', { class: 'cm-ficha-sub', text: [n.papel, n.local && localDe(n.local) ? localDe(n.local).nome : null, n.oculto ? 'oculto' : null].filter(Boolean).join(' · ') }));
      })));
    },
  };
  function viewNpc(n) {
    const box = h('div', { class: 'cm-card' },
      btn('← NPCs', () => { S.npcAberto = null; atualizar(); }, 'cm-mini cm-voltar'),
      h('div', { class: 'cm-row', style: 'align-items:flex-start;gap:14px' }, S.mestre ? fotoNpc(n) : avatar(n.nome, n.img, 'cm-npc-big'),
        h('div', { style: 'display:flex;flex-direction:column;gap:6px;flex:1 1 220px;min-width:0' },
          h('div', { class: 'cm-nome', style: 'font-size:24px;letter-spacing:1px', text: n.nome }),
          n.papel ? h('span', { class: 'cm-tag cm-red', style: 'align-self:flex-start', text: n.papel }) : null,
          n.local && localDe(n.local) ? h('div', { class: 'cm-sub', text: localDe(n.local).nome }) : null,
          !S.mestre && S.me ? barraRel(relDe(S.me, n.id)) : null,
          n.personalidade ? h('div', null, h('b', { text: 'Personalidade: ' }), h('span', { class: 'cm-txt', text: n.personalidade })) : null)),
      n.bio ? h('div', { class: 'cm-txt', text: n.bio }) : null);
    const ac = h('div', { class: 'cm-row' });
    if (!S.mestre && S.me) ac.append(btn('Conversar', () => { S.chatNpc = n.id; atualizar(); }, 'cm-pri'));
    if (S.mestre) ac.append(btn('Editar', () => formNpc(n), 'cm-mini'), btn(n.oculto ? 'Mostrar aos jogadores' : 'Ocultar dos jogadores', () => salvar(() => dok('npcs', n.id).update({ oculto: !n.oculto, ts: agora() })), 'cm-mini'),
      btn('Apagar', async () => { if (await confirmar(`Apagar ${n.nome}?`, 'Apagar')) { S.npcAberto = null; await salvar(() => dok('npcs', n.id).delete()); } }, 'cm-mini cm-perigo'));
    box.append(ac);
    return box;
  }
  // mestre: toca no retrato pra enviar ou trocar a foto do NPC
  function fotoNpc(n) {
    const inp = h('input', { type: 'file', accept: 'image/*', hidden: true });
    const st = h('span', { class: 'cm-foto-txt', text: n.img ? 'Trocar foto' : 'Enviar foto' });
    const b = h('button', { type: 'button', class: 'cm-foto', title: 'Enviar ou trocar a foto', onclick: () => inp.click() }, avatar(n.nome, n.img, 'cm-npc-big'), st);
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
      st.textContent = 'Enviando…'; b.disabled = true;
      const ok = await salvar(async () => { const id = await enviarImagem(f, 900); await dok('npcs', n.id).update({ img: id, ts: agora() }); });
      b.disabled = false; st.textContent = ok ? 'Trocar foto' : (n.img ? 'Trocar foto' : 'Enviar foto');
    });
    return h('div', { class: 'cm-foto-box' }, b, inp);
  }
  function formNpc(n) {
    n = n || {};
    const campos = {
      nome: h('input', { class: 'cm-in', value: n.nome || '', maxlength: 60 }),
      papel: h('input', { class: 'cm-in', value: n.papel || '', maxlength: 60, placeholder: 'Comerciante, informante, jornalista…' }),
      personalidade: h('input', { class: 'cm-in', value: n.personalidade || '', maxlength: 200, placeholder: 'Desconfiado, fala rápido, adora gírias…' }),
    };
    const bio = h('textarea', { class: 'cm-ta', maxlength: 3000, placeholder: 'Quem é, o que faz e o que a mesa sabe dele. Os players leem isto quando o NPC está visível.' }); bio.value = n.bio || '';
    const local = h('select', { class: 'cm-sel' }, h('option', { value: '', text: 'Sem local' }), S.d.locais.map((l) => h('option', { value: l.id, text: l.nome })));
    local.value = n.local || '';
    const oculto = h('input', { type: 'checkbox' }); oculto.checked = !!n.oculto;
    const img = campoImagem(n.img, 'Foto do NPC');
    const lbl = (t, e) => h('label', { class: 'cm-lbl' }, t, e);
    
    const c = h('div', { style: 'display:flex;flex-direction:column;gap:10px;color:var(--ink)' }, lbl('Nome', campos.nome), lbl('Papel', campos.papel), lbl('Personalidade', campos.personalidade), lbl('Biografia', bio), lbl('Onde encontrar', local), img.el,
      h('label', { class: 'cm-row', style: 'font-weight:700' }, oculto, 'Ocultar dos jogadores por enquanto'));
    const j = janela(n.id ? 'Editar NPC' : 'Novo NPC', c);
    c.append(btn('Salvar', async () => {
      const nm = campos.nome.value.trim(); if (!nm) { campos.nome.focus(); return; }
      const dados = { nome: nm, papel: campos.papel.value.trim(), personalidade: campos.personalidade.value.trim(), bio: bio.value.trim(), local: local.value || null, img: img.valor(), oculto: oculto.checked, autor: S.me, ts: agora() };
      if (await salvar(() => (n.id ? dok('npcs', n.id).set(dados) : col('npcs').add(dados)))) j.fechar();
    }, 'cm-pri'));
    campos.nome.focus();
  }
  function bolha(m, eu, rotulo) {
    return h('div', { class: 'cm-msg' + (eu ? ' eu' : '') }, h('div', { class: 'cm-meta' }, rotulo, quando(m.ts)), h('div', { class: 'cm-txt', text: m.texto }));
  }
  function rolarChat() { const c = wrap && wrap.querySelector('.cm-chat'); if (c) c.scrollTop = c.scrollHeight; }
  function viewChat(n) {
    const msgs = S.d.msgs.filter((m) => m.npc === n.id).sort((a, b) => a.ts - b.ts);
    const chat = h('div', { class: 'cm-chat', 'aria-live': 'polite' }, msgs.length ? msgs.map((m) => bolha(m, m.de === 'jogador', m.de === 'jogador' ? 'Você' : h('b', { text: n.nome })))
      : h('div', { class: 'cm-vazio', text: 'Nenhuma mensagem ainda.' }));
    const out = [h('div', { class: 'cm-card' }, h('div', { class: 'cm-row' }, btn('← Voltar', () => { S.chatNpc = null; atualizar(); }, 'cm-mini'), avatar(n.nome, n.img), h('div', { class: 'cm-nome', text: n.nome }), h('span', { style: 'flex:1' }), barraRel(relDe(S.me, n.id))), chat)];
    if (S.escreve) {
      const ta = h('textarea', { class: 'cm-ta', style: 'min-height:60px', placeholder: `Mensagem para ${n.nome}…`, maxlength: 1500, 'aria-label': 'Mensagem' });
      ta.value = S.rascCom['npc' + n.id] || '';
      ta.addEventListener('input', () => { S.rascCom['npc' + n.id] = ta.value; });
      const env = btn('Enviar', async () => {
        const t = ta.value.trim(); if (!t) return;
        env.disabled = true;
        const ok = await salvar(async () => {
          const ts = agora();
          await dok('conversas', S.me).collection('msgs').add({ npc: n.id, de: 'jogador', autor: S.me, texto: t, ts });
          await dok('conversas', S.me).set({ ultimoTs: ts, ultimoTexto: corte(t, 140), ultimoNpc: n.id, ultimoDe: 'jogador' });
        });
        env.disabled = false;
        if (ok) { ta.value = ''; S.rascCom['npc' + n.id] = ''; }
      }, 'cm-pri');
      ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) env.click(); });
      out[0].append(ta, h('div', { class: 'cm-row', style: 'justify-content:flex-end' }, env));
    }
    return out;
  }
  function caixaEntrada() {
    const lst = [...S.d.conversas].sort((a, b) => (b.ultimoTs || 0) - (a.ultimoTs || 0));
    const out = [h('div', { class: 'cm-row' }, btn('← NPCs', () => { S.ui.modoCaixa = false; atualizar(); }, 'cm-mini'))];
    if (!lst.length) { out.push(h('div', { class: 'cm-vazio', text: 'Nenhuma conversa ainda.' })); return out; }
    out.push(h('div', { class: 'cm-lista' }, lst.map((c) => h('button', { type: 'button', class: 'cm-linha' + (c.ultimoDe === 'jogador' ? '' : ' cm-velho'), onclick: () => abrirThread(c.id) },
      h('span', { class: 'cm-rot', text: c.ultimoDe === 'jogador' ? 'Responder' : 'Respondida' }),
      h('span', { class: 'cm-linha-txt' }, h('b', null, spanNome(c.id), ` → ${npcNome(c.ultimoNpc)}`), h('small', { text: c.ultimoTexto || '' })),
      h('span', { class: 'cm-quando', text: quando(c.ultimoTs) })))));
    return out;
  }
  function abrirThread(uid) {
    fecharThread();
    S.threadDe = uid; S.d.thread = [];
    S.subThread = dok('conversas', uid).collection('msgs').orderBy('ts').onSnapshot((s) => { S.d.thread = s.docs.map((d) => ({ id: d.id, ...d.data() })); if (S.sec === 'npcs') atualizar(); }, () => {});
  }
  function fecharThread() { if (S.subThread) { S.subThread(); S.subThread = null; } S.threadDe = null; S.d.thread = []; }
  function viewThread() {
    const uid = S.threadDe, conv = S.d.conversas.find((c) => c.id === uid) || {};
    const chat = h('div', { class: 'cm-chat' }, S.d.thread.map((m) => bolha(m, m.de === 'npc', m.de === 'npc' ? h('b', { text: `${npcNome(m.npc)} (você)` }) : h('span', null, spanNome(uid), ` → ${npcNome(m.npc)}`))));
    const npcSel = h('select', { class: 'cm-sel', style: 'width:auto', 'aria-label': 'Responder como' }, S.d.npcs.map((n) => h('option', { value: n.id, text: `Responder como ${n.nome}` })));
    npcSel.value = conv.ultimoNpc || (S.d.npcs[0] && S.d.npcs[0].id) || '';
    const relBox = h('div', { class: 'cm-row' });
    const pintaRel = () => { const v = relDe(uid, npcSel.value); rc(relBox, barraRel(v), btn('−', () => mudaRel(uid, npcSel.value, v - 1), 'cm-mini'), btn('+', () => mudaRel(uid, npcSel.value, v + 1), 'cm-mini')); };
    npcSel.addEventListener('change', pintaRel); pintaRel();
    const ta = h('textarea', { class: 'cm-ta', style: 'min-height:60px', placeholder: 'Resposta do NPC…', maxlength: 1500 });
    ta.value = S.rascCom['th' + uid] || ''; ta.addEventListener('input', () => { S.rascCom['th' + uid] = ta.value; });
    const env = btn('Responder', async () => {
      const t = ta.value.trim(); if (!t || !npcSel.value) return;
      env.disabled = true;
      const ok = await salvar(async () => {
        const ts = agora();
        await dok('conversas', uid).collection('msgs').add({ npc: npcSel.value, de: 'npc', autor: S.me, texto: t, ts });
        const { id: _i, ...convSemId } = conv;
        await dok('conversas', uid).set({ ...convSemId, ultimoTs: ts, ultimoTexto: corte(t, 140), ultimoNpc: npcSel.value, ultimoDe: 'npc' });
      });
      env.disabled = false;
      if (ok) { ta.value = ''; S.rascCom['th' + uid] = ''; }
    }, 'cm-pri');
    return [h('div', { class: 'cm-card' }, h('div', { class: 'cm-row' }, btn('← Conversas', () => { fecharThread(); S.ui.modoCaixa = true; atualizar(); }, 'cm-mini'), h('span', null, 'Conversa com ', spanNome(uid))), chat, npcSel, relBox, ta, h('div', { class: 'cm-row', style: 'justify-content:flex-end' }, env))];
  }
  async function mudaRel(uid, npc, v) {
    v = Math.max(-3, Math.min(3, v));
    const r = S.d.rep[uid] || {};
    await salvar(() => dok('reputacao', uid).set({ ...r, npcs: { ...(r.npcs || {}), [npc]: v }, hist: [{ txt: `Relação com ${(npcDe(npc) || {}).oculto ? 'alguém' : npcNome(npc)}: ${(REL.find((x) => x[0] === v) || [0, ''])[1]}`, pts: 0, ts: agora() }, ...(r.hist || [])].slice(0, 40), autor: S.me, ts: agora() }));
  }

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
  // ---------- MISSÕES ----------
  SECOES.missoes = {
    montar(w) {
      const top = h('div', { class: 'cm-h' }, h('h2', { text: 'Missões' }));
      if (S.mestre) top.append(btn('＋ Nova missão', () => formMissao(), 'cm-mini'));
      w.append(top);
      S.ui.filtro = h('div', { class: 'cm-row' });
      S.ui.area = h('div', { class: 'cm-docs' });
      w.append(S.ui.filtro, S.ui.area);
    },
    atualizar() {
      rc(S.ui.filtro, ...[['abertas', 'Abertas'], ['concluidas', 'Concluídas']].map(([k, t]) => btn(t, () => { S.missoesVer = k; atualizar(); }, 'cm-mini cm-aba' + (S.missoesVer === k ? ' on' : ''))));
      const lst = S.d.missoes.filter((m) => (S.missoesVer === 'abertas') === (m.status !== 'concluida'));
      if (!lst.length) { rc(S.ui.area, h('div', { class: 'cm-vazio', text: S.missoesVer === 'abertas' ? 'Nenhuma missão aberta.' : 'Nenhuma missão concluída.' })); return; }
      rc(S.ui.area, ...lst.map(cartaoMissao));
    },
  };
  function cartaoMissao(m) {
    const ac = S.d.aceites.filter((a) => a.missao === m.id);
    const meu = ac.find((a) => a.autor === S.me);
    const venceu = m.prazo && Date.parse(m.prazo + 'T23:59:59') < agora();
    const prazo = m.prazo ? `${venceu ? 'encerrou' : 'até'} ${new Date(m.prazo + 'T12:00:00').toLocaleDateString('pt-BR')}` : '';
    const card = h('article', { class: 'cm-doc' + (m.status === 'concluida' ? ' cm-feita' : '') },
      h('div', { class: 'cm-doc-hd' }, h('span', { text: `${TIPOS_MISSAO[m.tipo] || 'Missão'}${m.status === 'concluida' ? ' · concluída' : ''}` }), h('span', { class: venceu ? 'cm-venceu' : '', text: prazo })),
      h('div', { class: 'cm-doc-tit', text: m.titulo }),
      (m.local && localDe(m.local)) || (m.npc && npcDe(m.npc) && !npcDe(m.npc).oculto) ? h('div', { class: 'cm-meta' }, m.local && localDe(m.local) ? localDe(m.local).nome : null, m.npc && npcDe(m.npc) && !npcDe(m.npc).oculto ? `NPC: ${npcNome(m.npc)}` : null) : null,
      m.desc ? h('div', { class: 'cm-txt', text: m.desc }) : null,
      h('div', { class: 'cm-campos' }, h('div', { class: 'cm-campo' }, h('small', { text: 'Reputação' }), h('b', { text: `+${m.pontos || 0}` })), m.premio ? h('div', { class: 'cm-campo cm-largo' }, h('small', { text: 'Prêmio' }), h('b', { text: m.premio })) : null));
    if (m.tipo === 'comunidade' && m.meta) {
      const pct = Math.min(100, Math.round(ac.length / m.meta * 100));
      card.append(h('div', { class: 'cm-meta' }, `Participantes ${ac.length}/${m.meta}`), h('div', { class: 'cm-prog', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: `width:${pct}%` })));
    }
    if (ac.length) card.append(h('div', { class: 'cm-meta' }, 'Na missão', ac.map((a) => h('span', null, spanNome(a.autor), a.estado === 'entregue' ? [' ', icone('concluido')] : ''))));
    const row = h('div', { class: 'cm-row' });
    if (!S.mestre && S.me && S.escreve && m.status !== 'concluida' && !venceu) {
      if (!meu) row.append(btn('Aceitar missão', () => salvar(() => dok('aceites', `${m.id}_${S.me}`).set({ missao: m.id, autor: S.me, estado: 'aceita', ts: agora() })), 'cm-pri'));
      else {
        if (meu.estado !== 'entregue') row.append(btn('Marcar como feita', () => salvar(() => dok('aceites', `${m.id}_${S.me}`).set({ missao: m.id, autor: S.me, estado: 'entregue', ts: agora() })), 'cm-pri'));
        row.append(btn('Desistir', async () => { if (await confirmar('Desistir desta missão?', 'Desistir')) salvar(() => dok('aceites', `${m.id}_${S.me}`).delete()); }, 'cm-mini cm-perigo'));
      }
    }
    if (S.mestre) {
      row.append(btn('Editar', () => formMissao(m), 'cm-mini'));
      if (m.status !== 'concluida') row.append(btn('Concluir e recompensar', () => concluir(m, ac), 'cm-mini cm-pri'));
      else row.append(btn('Reabrir', () => salvar(() => dok('missoes', m.id).update({ status: 'aberta', ts: agora() })), 'cm-mini'));
      row.append(btn('Apagar', () => apagar(dok('missoes', m.id), `Apagar a missão “${m.titulo}”?`), 'cm-mini cm-perigo'));
    }
    card.append(row);
    return card;
  }
  function formMissao(m) {
    m = m || {};
    const tit = h('input', { class: 'cm-in', value: m.titulo || '', maxlength: 80 });
    const tipo = h('select', { class: 'cm-sel' }, Object.entries(TIPOS_MISSAO).map(([k, v]) => h('option', { value: k, text: v }))); tipo.value = m.tipo || 'individual';
    const desc = h('textarea', { class: 'cm-ta', maxlength: 3000 }); desc.value = m.desc || '';
    const pts = h('input', { class: 'cm-in', type: 'number', min: 0, max: 100, value: m.pontos != null ? m.pontos : 5 });
    const premio = h('input', { class: 'cm-in', value: m.premio || '', maxlength: 120, placeholder: 'Eddies, item, contato… (opcional)' });
    const meta = h('input', { class: 'cm-in', type: 'number', min: 0, max: 50, value: m.meta || '', placeholder: 'Quantas pessoas pra completar (comunitária)' });
    const prazo = h('input', { class: 'cm-in', type: 'date', value: m.prazo || '' });
    const local = h('select', { class: 'cm-sel' }, h('option', { value: '', text: 'Sem local' }), S.d.locais.map((l) => h('option', { value: l.id, text: l.nome }))); local.value = m.local || '';
    const npc = h('select', { class: 'cm-sel' }, h('option', { value: '', text: 'Sem NPC' }), S.d.npcs.map((n) => h('option', { value: n.id, text: n.nome }))); npc.value = m.npc || '';
    const lbl = (t, e) => h('label', { class: 'cm-lbl' }, t, e);
    const c = h('div', { style: 'display:flex;flex-direction:column;gap:10px;color:var(--ink)' }, lbl('Título', tit), lbl('Tipo', tipo), lbl('Descrição', desc), lbl('Reputação ao concluir', pts), lbl('Prêmio extra', premio), lbl('Meta de participantes', meta), lbl('Prazo (eventos)', prazo), lbl('Lugar', local), lbl('NPC que deu a missão', npc));
    const j = janela(m.id ? 'Editar missão' : 'Nova missão', c);
    c.append(btn('Salvar', async () => {
      const t = tit.value.trim(); if (!t) { tit.focus(); return; }
      const d = { titulo: t, tipo: tipo.value, desc: desc.value.trim(), pontos: Math.max(0, Math.min(100, +pts.value || 0)), premio: premio.value.trim(), meta: +meta.value || null, prazo: prazo.value || null, local: local.value || null, npc: npc.value || null, status: m.status || 'aberta', autor: S.me, ts: agora() };
      if (await salvar(() => (m.id ? dok('missoes', m.id).set(d) : col('missoes').add(d)))) j.fechar();
    }, 'cm-pri'));
    tit.focus();
  }
  function concluir(m, ac) {
    const marcados = new Set(ac.map((a) => a.autor));
    const pessoas = [...new Set([...ac.map((a) => a.autor), ...membrosSala()])];
    const pts = h('input', { class: 'cm-in', type: 'number', min: 0, max: 100, value: m.pontos || 0 });
    const lista = h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, pessoas.length ? pessoas.map((u) => { const c = h('input', { type: 'checkbox' }); c.checked = marcados.has(u); c.addEventListener('change', () => { c.checked ? marcados.add(u) : marcados.delete(u); }); return h('label', { class: 'cm-row', style: 'gap:6px;font-weight:700' }, c, spanNome(u)); }) : h('div', { class: 'cm-sub', text: 'Ninguém aceitou ou tem perfil ainda.' }));
    const c = h('div', { style: 'display:flex;flex-direction:column;gap:10px;color:var(--ink)' }, h('div', { text: 'Quem recebe a recompensa?' }), lista, h('label', { class: 'cm-lbl' }, 'Reputação pra cada um', pts));
    const j = janela('Concluir missão', c);
    resolverNomesEm(c);
    c.append(btn('Concluir', async () => {
      const p = Math.max(0, Math.min(100, +pts.value || 0));
      for (const u of marcados) await darRep(u, p, `Missão: ${m.titulo}`);
      if (await salvar(() => dok('missoes', m.id).update({ status: 'concluida', ts: agora() }))) j.fechar();
    }, 'cm-pri'));
  }
  async function resolverNomesEm(raiz) {
    if (!S.user || !S.user.profiles) return;
    const ids = [...raiz.querySelectorAll('[data-uid]')].map((e) => e.dataset.uid).filter((id) => id && !(id in S.nomes));
    if (ids.length) { try { const ps = await S.user.profiles(ids); ids.forEach((id) => { S.nomes[id] = (ps && ps[id] && ps[id].name) || ''; }); } catch { /* ok */ } }
    raiz.querySelectorAll('[data-uid]').forEach((e) => { e.textContent = nome(e.dataset.uid); });
  }
  async function darRep(uid, pts, motivo, conquista) {
    const r = S.d.rep[uid] || {};
    const novo = { ...r, pontos: Math.max(0, (r.pontos || 0) + pts), hist: [{ txt: motivo, pts, ts: agora() }, ...(r.hist || [])].slice(0, 40), autor: S.me, ts: agora() };
    if (conquista) novo.conquistas = [...(r.conquistas || []), conquista];
    return salvar(() => dok('reputacao', uid).set(novo));
  }

  // ---------- PERFIS ----------
  const nivel = (p) => NIVEIS.filter((n) => p >= n[0]).pop()[1];
  SECOES.perfil = {
    montar(w) {
      w.append(h('div', { class: 'cm-h' }, h('h2', { text: 'Perfis' })));
      S.ui.meu = h('div', { 'data-vivo': '' });
      S.ui.area = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
      w.append(S.ui.meu, S.ui.area);
      if (S.me && S.escreve) S.ui.meu.append(formPerfil());
    },
    atualizar() {
      if (S.perfilAberto) { rc(S.ui.area, btn('← Todos', () => { S.perfilAberto = null; atualizar(); }, 'cm-mini cm-voltar'), viewPerfil(S.perfilAberto)); return; }
      const ids = [...new Set([...membrosSala(), ...Object.keys(S.d.rep)])];
      ids.sort((a, b) => ((S.d.rep[b] || {}).pontos || 0) - ((S.d.rep[a] || {}).pontos || 0));
      rc(S.ui.area, h('div', { class: 'cm-faixa', text: 'Jogadores' }),
        ids.length ? h('div', { class: 'cm-lista' }, ids.map((u) => { const r = S.d.rep[u] || {}; const p = S.d.perfis[u] || {};
          return h('button', { type: 'button', class: 'cm-linha', onclick: () => { S.perfilAberto = u; atualizar(); } }, h('span', { class: 'cm-rot', text: `${r.pontos || 0} rep` }),
            h('span', { class: 'cm-linha-txt' }, h('b', null, spanNome(u)), p.personagem ? h('small', { text: `${p.personagem}${p.papelPj ? ' · ' + p.papelPj : ''}` }) : null), h('span', { class: 'cm-quando', text: nivel(r.pontos || 0) })); }))
          : h('div', { class: 'cm-vazio', text: 'Ninguém na mesa ainda.' }));
    },
  };
  // ----- meu perfil: apelido, foto, personagem. É a primeira aba ao entrar na sala, e fora dela abre pelo menu
  // da conta. A foto é escolhida pela pessoa (imagem no banco, em assets); sem ela vale a do Google, e sem as
  // duas, as iniciais.
  function avatarDe(uid, cls = 'cm-av', foto) {
    const p = (uid && S.d.perfis[uid]) || {};
    const f = foto === undefined ? p.foto : foto;
    if (f) return avatar(nome(uid), f, cls);
    const a = avatar(nome(uid), null, cls);
    const g = uid && uid === S.me && window.__cmConta && window.__cmConta.foto;
    if (g) { const im = h('img', { src: g, alt: '', referrerpolicy: 'no-referrer' }); im.onerror = () => { im.remove(); a.textContent = iniciais(nome(uid)); }; a.textContent = ''; a.append(im); }
    return a;
  }
  // op.inicio: a tela "Seu perfil" fora da sala (salva e volta)
  function formPerfil(op = {}) {
    const p = (S.me && S.d.perfis[S.me]) || {};
    const ap = h('input', { class: 'cm-in', value: p.apelido || '', maxlength: 40, placeholder: 'Seu apelido na comunidade' });
    const pj = h('input', { class: 'cm-in', value: p.personagem || '', maxlength: 60, placeholder: 'Nome do personagem' });
    const pp = h('input', { class: 'cm-in', value: p.papelPj || '', maxlength: 40, placeholder: SISTEMA.id === 'cpr' ? 'Papel (Solo, Netrunner…)' : 'Papel / classe' });
    const bio = h('textarea', { class: 'cm-ta', maxlength: 1000, placeholder: 'Quem é o seu personagem' }); bio.value = p.bio || '';
    // foto
    let foto = p.foto || null;
    const arq = h('input', { type: 'file', accept: 'image/*', hidden: true });
    const stFoto = h('span', { class: 'cm-sub' });
    const caixaFoto = h('div', { class: 'cm-perfil-foto' });
    const pintaFoto = () => rc(caixaFoto, avatarDe(S.me, 'cm-npc-big', foto),
      h('div', { class: 'cm-perfil-foto-bts' },
        btn(foto ? 'Trocar foto' : 'Escolher foto', () => arq.click(), 'cm-mini'),
        foto ? btn((window.__cmConta && window.__cmConta.foto) ? 'Usar a do Google' : 'Remover foto', () => { foto = null; pintaFoto(); }, 'cm-mini') : null,
        stFoto, arq));
    arq.addEventListener('change', async () => {
      const f = arq.files && arq.files[0]; arq.value = ''; if (!f) return;
      stFoto.textContent = 'Enviando…';
      try { foto = await enviarImagem(f, 400); stFoto.textContent = ''; pintaFoto(); } catch (e) { stFoto.textContent = ''; falhou(e); }
    });
    pintaFoto();
    const puxar = btn('Puxar da ficha', () => {
      const v = (sel) => { const e = document.querySelector(sel); return e ? (e.value || '').trim() : ''; };
      const n = v('[data-f="NOME"]'), r = v('[data-f="PAPEL"]');
      if (n) pj.value = n; if (r) pp.value = r;
      if (!n && !r) toast('Perfil', 'O nome do personagem na ficha está vazio.');
    }, 'cm-mini');
    const lbl = (t, e) => h('label', { class: 'cm-lbl' }, t, e);
    const gravar = () => salvar(() => dok('perfis', S.me).set({ apelido: ap.value.trim(), personagem: pj.value.trim(), papelPj: pp.value.trim(), bio: bio.value.trim(), foto: foto || null, ts: agora() }));
    const sair = () => { S.lob.editarPerfil = false; S.lob.perfilForm = null; atualizarLobby(); corpo.scrollTop = 0; };
    const acoes = op.inicio
      ? [btn('Voltar', sair, 'cm-mini'), h('span', { style: 'flex:1' }),
        btn('Salvar perfil', async () => { if (await gravar()) { toast('Perfil', 'Perfil salvo.'); sair(); } }, 'cm-pri')]
      : [puxar, h('span', { style: 'flex:1' }), btn('Salvar perfil', () => gravar().then((ok) => ok && toast('Perfil', 'Perfil salvo.')), 'cm-pri')];
    return h('div', { class: 'cm-caixa' }, h('div', { class: 'cm-faixa', text: 'Meu perfil' }),
      lbl('Foto', caixaFoto),
      h('div', { class: 'cm-grid', style: 'grid-template-columns:repeat(auto-fill,minmax(200px,1fr))' }, lbl('Apelido', ap), lbl('Personagem', pj), lbl('Papel', pp)), lbl('Bio', bio),
      h('div', { class: 'cm-sub', text: 'Todo mundo das suas mesas vê o seu perfil.' }),
      h('div', { class: 'cm-row' }, acoes));
  }
  // fora da sala: a tela "Seu perfil" (o formulário fica guardado pra não perder o que já foi digitado quando a tela se refaz)
  function telaPerfil() {
    if (!S.lob.perfilForm) S.lob.perfilForm = formPerfil({ inicio: true });
    return [h('div', { class: 'cm-h' }, h('h2', { text: 'Seu perfil' })), h('div', { class: 'cm-txt', text: 'É assim que a mesa te vê.' }), S.lob.perfilForm];
  }
  function abrirMeuPerfil() {
    fecharPops();
    if (S.sess) { abrir('perfil'); return; }
    S.lob.editarPerfil = true; S.lob.perfilForm = null; irLobby();
  }
  function viewPerfil(u) {
    const p = S.d.perfis[u] || {}, r = S.d.rep[u] || {};
    const minhas = S.d.aceites.filter((a) => a.autor === u).map((a) => byId(S.d.missoes, a.missao)).filter(Boolean);
    const card = h('div', { class: 'cm-caixa' },
      h('div', { class: 'cm-npc' }, avatarDe(u, 'cm-npc-big'), h('div', { style: 'display:flex;flex-direction:column;gap:6px;min-width:0' },
        h('div', { class: 'cm-nome', style: 'font-size:22px' }, spanNome(u)), p.personagem ? h('div', { class: 'cm-sub', text: `${p.personagem}${p.papelPj ? ' · ' + p.papelPj : ''}` }) : null,
        h('div', null, h('span', { class: 'cm-num', text: r.pontos || 0 }), h('span', { class: 'cm-sub', text: ` reputação · ${nivel(r.pontos || 0)}` })))),
      p.bio ? h('div', { class: 'cm-txt', text: p.bio }) : null);
    if ((r.conquistas || []).length) card.append(h('b', { text: 'Conquistas' }), h('div', { class: 'cm-row' }, r.conquistas.map((c, i) => h('span', { class: 'cm-conq', title: c.desc || '' }, c.nome, S.mestre ? h('button', { type: 'button', class: 'cm-link', 'aria-label': 'Remover conquista', text: '✕', onclick: () => salvar(() => dok('reputacao', u).set({ ...r, conquistas: r.conquistas.filter((_, k) => k !== i), ts: agora(), autor: S.me })) }) : null))));
    const rels = Object.entries(r.npcs || {}).filter(([id]) => npcDe(id) && (S.mestre || !npcDe(id).oculto));
    if (rels.length) card.append(h('b', { text: 'Relações' }), ...rels.map(([id, v]) => h('div', { class: 'cm-row' }, h('span', { class: 'cm-nome', text: npcNome(id) }), barraRel(v))));
    if (minhas.length) card.append(h('b', { text: 'Missões' }), h('div', { class: 'cm-row' }, minhas.map((m) => h('span', { class: 'cm-tag' }, m.status === 'concluida' ? icone('concluido') : null, h('span', { text: m.titulo })))));
    if ((r.hist || []).length) card.append(h('b', { text: 'Histórico' }), ...r.hist.slice(0, 15).map((x) => h('div', { class: 'cm-meta' }, quando(x.ts), h('span', { class: 'cm-txt', text: x.txt }), x.pts ? h('b', { text: `${x.pts > 0 ? '+' : ''}${x.pts}` }) : null)));
    if (S.mestre) {
      const q = h('input', { class: 'cm-in', type: 'number', value: 1, style: 'width:90px' });
      const mot = h('input', { class: 'cm-in', placeholder: 'Motivo', maxlength: 100, style: 'flex:1 1 160px;width:auto' });
      const cn = h('input', { class: 'cm-in', placeholder: 'Nome da conquista', maxlength: 50, style: 'flex:1 1 160px;width:auto' });
      card.append(h('div', { class: 'cm-coms', 'data-vivo': '' }, h('b', { text: 'Mestre' }),
        h('div', { class: 'cm-row' }, q, mot, btn('Dar/tirar reputação', () => { const v = +q.value || 0; if (v) darRep(u, v, mot.value.trim() || 'Ajuste do mestre'); }, 'cm-mini')),
        h('div', { class: 'cm-row' }, cn, btn('Dar conquista', () => { const n = cn.value.trim(); if (n) darRep(u, 0, `Conquista: ${n}`, { nome: n, ts: agora() }); }, 'cm-mini'))));
    }
    return card;
  }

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

  // ---------- códigos de convite ----------
  const ALFA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem 0/O, 1/I/L
  function sortearCodigo() {
    const out = [];
    while (out.length < 8) { const b = crypto.getRandomValues(new Uint8Array(16)); for (const x of b) { if (x < 248 && out.length < 8) out.push(ALFA[x % 31]); } }
    return out.slice(0, 4).join('') + '-' + out.slice(4).join('');
  }
  const limparCodigo = (t) => { const c = (t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[01ILO]/g, (x) => ({ 0: 'O', 1: 'I', I: 'I', L: 'L', O: 'O' })[x]); return c.length === 8 ? c.slice(0, 4) + '-' + c.slice(4) : c; };
  const codigoValido = (c) => /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/.test(c);
  async function novoCodigo() {
    for (let i = 0; i < 6; i++) { const c = sortearCodigo(); const s = await S.db.doc('convites/' + c).get(); if (!s.exists) return c; }
    throw { code: 'unavailable' };
  }
  // o código de cada sessão fica no espaço particular do mestre; no documento da sessão, que os players leem, vai só o
  // número do convite (codigoId), que muda a cada código novo e não serve pra entrar
  const conviteRef = (sid) => S.db.doc(`data/users/${S.me}/s-${sid}/convite/atual`);
  function codigoDe(sess) {
    if (sess.codigo) return sess.codigo; // sessão antiga
    const c = S.lob.codigos[sess.id];
    return c && c.codigoId === sess.codigoId ? c.codigo : '';
  }
  async function criarConvite(sid) {
    const codigo = await novoCodigo(), codigoId = agora().toString(36);
    await conviteRef(sid).set({ codigo, codigoId, ts: agora() });
    await S.db.doc('convites/' + codigo).set({ gm: S.me, sid, codigoId, ts: agora() });
    return { codigo, codigoId };
  }
  const expiraEm = (dias) => (dias ? agora() + dias * 86400000 : null);
  async function copiar(t, rot = 'Copiado!') {
    try { await navigator.clipboard.writeText(t); toast('Copiado', rot); return; } catch { /* tenta o jeito antigo */ }
    const i = h('textarea', { style: 'position:fixed;left:-9999px;opacity:0' }); i.value = t; document.body.append(i); i.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; }
    i.remove();
    toast('Copiar', ok ? rot : `Copie à mão: ${t}`);
  }
  async function compartilhar(sess) {
    const sis = sistemaDe(sess);
    const txt = `Sessão “${sess.nome}” de ${SISTEMAS[sis].nome} no Sketcher. Abra o Sketcher, escolha Player e use o código ${codigoDe(sess)} — ${location.origin}${location.pathname}#rpg=${sis}`;
    if (navigator.share) { try { await navigator.share({ title: sess.nome, text: txt }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    copiar(txt, 'Convite copiado.');
  }

  // ---------- SALA AO VIVO (servidor da sala, na Cloudflare: pasta servidor/) ----------
  // Com FIREBASE_CONFIG.salaUrl preenchido, o que é ao vivo na sessão passa pelo servidor da sala, em vez de ler e
  // gravar no Firestore: o chat da mesa, o quadro da História e os "documentos" da mesa (cópia da ficha de cada
  // player, fichas e estado do mestre, alertas, ataques e o "ao vivo": em qual ficha o mestre está, o campo que ele
  // aponta). Chega na hora pra todo mundo e não gasta leitura do banco. Vazio = tudo no Firestore.
  // O servidor confere o login (token do Firebase) e se a pessoa está liberada na mesa, igual às regras do banco.
  //
  // Uma conexão por sessão: a da sala aberta e, pro player, as das outras sessões em que ele está (a ficha dele vai
  // pra todas, e alertas e ataques chegam de todas). Uma conexão fica aberta enquanto alguém usa (a sala aberta ou
  // um ouvinte). Os documentos imitam o jeito do Firestore — doc(id).onSnapshot/get/set/update/delete e
  // where/orderBy/limit/add na coleção —, então o resto do site usa igual (dados.js escolhe um ou outro).
  const salaAoVivo = (() => {
    const RELIGAR_S = [1, 2, 5, 10, 20, 30, 60];
    const PING_MS = 45000, RENOVAR_MS = 40 * 60000, ESPERA_MS = 8000;
    const base = () => String((window.FIREBASE_CONFIG || {}).salaUrl || '').trim().replace(/\/+$/, '');
    const ativo = () => !!base() && !!(S.user && S.user.token);
    const erroDe = (codigo) => ({ code: codigo === 'sem-permissao' || codigo === 'sem-acesso' ? 'invalid_argument' : codigo === 'devagar' ? 'resource_exhausted' : codigo === 'cheio' ? 'quota_exceeded' : codigo === 'nao-existe' ? 'not-found' : 'unavailable', sala: codigo });
    const token = async (forcar) => { try { return await S.user.token(forcar); } catch { return null; } };
    // sinal do App Check: o servidor repassa ao Firestore quando lê em nome da pessoa (null quando está desligado)
    const appCheck = async () => { try { return S.user.appCheck ? await S.user.appCheck() : null; } catch { return null; } };
    const comAppCheck = async (h) => { const ac = await appCheck(); return ac ? { ...h, 'X-Firebase-AppCheck': ac } : h; };
    const copia = (x) => (x === undefined || x === null ? x : typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));
    const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
    const conexoes = new Map(); // sid → Conexao
    let salaSid = null; // a sessão aberta: o chat e o quadro dela vão pro S.d
    let refN = 0;

    // ---------- leitura dos documentos, no formato do Firestore ----------
    const snapDoc = (id, d) => ({ id, exists: d !== undefined, data: () => copia(d), metadata: { hasPendingWrites: false, fromCache: false } });
    function snapCol(cx, c, q) {
      const pre = c + '/';
      let l = [];
      for (const [k, d] of cx.docs) if (k.startsWith(pre)) l.push([k.slice(pre.length), d]);
      for (const [campo, v] of q.filtros || []) l = l.filter(([, d]) => d && d[campo] === v);
      if (q.ordem) {
        const [campo, s] = q.ordem, val = (x) => (x[1] && x[1][campo] !== undefined ? x[1][campo] : 0);
        l.sort((a, b) => (val(a) > val(b) ? s : val(a) < val(b) ? -s : 0));
      }
      if (q.limite) l = l.slice(0, q.limite);
      const docs = l.map(([id, d]) => snapDoc(id, d));
      return { docs, size: docs.length, empty: !docs.length, forEach: (f) => docs.forEach(f) };
    }
    const disparar = (cx, o) => { try { o.fn(o.id !== undefined ? snapDoc(o.id, cx.docs.get(o.c + '/' + o.id)) : snapCol(cx, o.c, o.q || {})); } catch (e) { console.error('sala', e); } };

    class Conexao {
      constructor(sid) {
        Object.assign(this, { sid, ws: null, pronto: false, parado: false, tent: 0, semAcesso: 0, usos: 0, tRe: 0, tPing: 0, tRen: 0 });
        this.pendentes = new Map(); // ref → { ok, falha, t }
        this.esperando = []; // quem quer mandar enquanto a conexão volta
        this.chat = []; this.quadro = []; this.quadroConf = null; this.carregou = false; this.chegando = null;
        this.docs = new Map(); this.docsProntos = false; this.chegandoDocs = null; // "col/id" → dados
        this.ouvintes = new Set();
      }
      ehSala() { return this.sid === salaSid; }
      usar() { this.usos++; this.parado = false; if (!this.ws) { clearTimeout(this.tRe); this.conectar(); } }
      soltar() { this.usos = Math.max(0, this.usos - 1); if (!this.usos) this.fechar(); }
      fechar() {
        this.parado = true; this.limparTimers(); this.falharTudo('conexao');
        if (this.ws) { const w = this.ws; this.ws = null; try { w.onclose = null; w.close(1000, 'saiu'); } catch { /* ok */ } }
        if (conexoes.get(this.sid) === this) conexoes.delete(this.sid);
      }
      limparTimers() { clearTimeout(this.tRe); clearInterval(this.tPing); clearInterval(this.tRen); this.tRe = this.tPing = this.tRen = 0; }
      falharTudo(codigo) {
        for (const p of this.pendentes.values()) { clearTimeout(p.t); p.falha(erroDe(codigo)); }
        this.pendentes.clear();
        this.esperando.splice(0).forEach((w) => w(false));
      }
      religar(espera) {
        clearTimeout(this.tRe);
        if (this.parado) return;
        this.tRe = setTimeout(() => this.conectar(), (espera !== undefined ? espera : RELIGAR_S[Math.min(this.tent++, RELIGAR_S.length - 1)]) * 1000);
      }
      mandar(obj) { try { this.ws.send(JSON.stringify(obj)); return true; } catch { return false; } }
      conectar() {
        if (this.parado || !ativo()) return;
        if (this.ws) { try { this.ws.onclose = null; this.ws.close(1000, 'religar'); } catch { /* ok */ } }
        let w;
        try { w = new WebSocket(base() + '/sala/' + encodeURIComponent(this.sid)); } catch { this.religar(); return; }
        this.ws = w; this.pronto = false;
        w.onopen = async () => {
          const tk = await token(this.tent > 2);
          if (this.ws !== w) return;
          if (!tk) { try { w.close(1000, 'sem-login'); } catch { /* ok */ } return; }
          const ac = await appCheck();
          if (this.ws !== w) return;
          this.mandar(ac ? { t: 'oi', token: tk, ac } : { t: 'oi', token: tk });
        };
        w.onmessage = (ev) => { if (this.ws === w) this.receber(ev.data); };
        w.onclose = (ev) => {
          if (this.ws !== w) return;
          this.ws = null; this.pronto = false; this.chegando = null; this.chegandoDocs = null; this.limparTimers();
          this.falharTudo('conexao');
          if (ev.code === 4004) { this.parado = true; return; } // a sala foi apagada
          if (ev.code === 4003) { if (this.semAcesso++ < 3) this.religar(65); return; } // ainda sem acesso: o mestre pode aprovar já já
          this.religar();
        };
      }
      // o chat e o quadro da sala aberta vão pro S.d (os de uma conexão de fundo ficam guardados aqui)
      publicar() {
        if (!this.ehSala() || !this.carregou) return;
        S.d.chat = this.chat; S.d.quadro = this.quadro; S.d.quadroConf = this.quadroConf;
        ['chat', 'quadro', 'quadroConf'].forEach((k) => S.carregou.add(k));
        S.lento = false;
        mudou();
      }
      avisarDocs(c, id) {
        if (!this.docsProntos) return;
        for (const o of this.ouvintes) if (o.c === c && (o.id === undefined || o.id === id)) disparar(this, o);
      }
      receber(bruto) {
        let d; try { d = JSON.parse(bruto); } catch { return; }
        if (!d || typeof d.t !== 'string') return;
        switch (d.t) {
          case 'ok':
            this.pronto = true; this.tent = 0; this.semAcesso = 0;
            this.chat = Array.isArray(d.chat) ? d.chat : [];
            this.quadroConf = d.quadroConf || null;
            this.importados = d.importados || null; // o que o servidor já trouxe do Firestore
            this.chegando = []; this.chegandoDocs = [];
            clearInterval(this.tPing); this.tPing = setInterval(() => { if (this.ws && this.ws.readyState === 1) this.ws.send('{"t":"ping"}'); }, PING_MS);
            clearInterval(this.tRen); this.tRen = setInterval(() => this.renovar(), RENOVAR_MS);
            this.esperando.splice(0).forEach((w) => w(true));
            break;
          case 'chat': {
            const m = d.msg; if (!m || !m.id) return;
            const l = this.chat.filter((x) => x.id !== m.id);
            l.push(m); l.sort((a, b) => (a.ts || 0) - (b.ts || 0));
            this.chat = l.slice(-CHAT_LIM); this.publicar();
            break;
          }
          case 'chat-':
            this.chat = this.chat.filter((x) => x.id !== d.id); this.publicar();
            break;
          case 'chat~': // reações de uma mensagem ({ uid: ícone })
            this.chat = this.chat.map((x) => (x.id === d.id ? { ...x, reac: d.reac || {} } : x)); this.publicar();
            break;
          // quadro da História: chega em pedaços ao entrar; depois, cada coisa nova, mexida ou apagada
          case 'quadro':
            if (!this.chegando) this.chegando = [];
            this.chegando.push(...(Array.isArray(d.itens) ? d.itens : []));
            if (d.fim) { this.quadro = this.chegando; this.chegando = null; this.carregou = true; this.publicar(); }
            break;
          case 'quadro+':
            if (d.item && d.item.id) { this.quadro = this.quadro.filter((x) => x.id !== d.item.id).concat(d.item); this.publicar(); }
            break;
          case 'quadro~':
            this.quadro = this.quadro.map((x) => (x.id === d.id ? { ...x, ...(d.campos || {}) } : x)); this.publicar();
            break;
          case 'quadro-':
            this.quadro = this.quadro.filter((x) => x.id !== d.id); this.publicar();
            break;
          case 'laser': // não fica guardado: só desenha (historia.js)
            if (this.ehSala()) laserChegou(d);
            break;
          case 'quadro-conf':
            this.quadroConf = d.conf || null; this.publicar();
            break;
          // documentos: chegam em pedaços ao entrar (só o que a pessoa pode ler); depois, cada mudança
          case 'docs':
            if (!this.chegandoDocs) this.chegandoDocs = [];
            this.chegandoDocs.push(...(Array.isArray(d.itens) ? d.itens : []));
            if (d.fim) {
              this.docs = new Map(this.chegandoDocs.map((x) => [x.c + '/' + x.id, x.d]));
              this.chegandoDocs = null; this.docsProntos = true;
              for (const o of this.ouvintes) disparar(this, o);
            }
            break;
          case 'doc':
            if (!d.c || !d.id) return;
            if (d.d === null || d.d === undefined) this.docs.delete(d.c + '/' + d.id); else this.docs.set(d.c + '/' + d.id, d.d);
            this.avisarDocs(d.c, d.id);
            break;
          case 'feito': {
            const p = this.pendentes.get(d.ref); if (!p) return;
            this.pendentes.delete(d.ref); clearTimeout(p.t); p.ok(d);
            break;
          }
          case 'erro': {
            if (d.codigo === 'renovar') this.renovar();
            const p = d.ref && this.pendentes.get(d.ref);
            if (p) { this.pendentes.delete(d.ref); clearTimeout(p.t); p.falha(erroDe(d.codigo)); }
            break;
          }
          case 'sala-apagada': this.parado = true; break;
          default: break;
        }
      }
      // o token do login vale 1 hora: manda um novo antes de vencer
      async renovar() {
        const tk = await token(false);
        const ac = tk ? await appCheck() : null;
        if (tk && this.ws && this.pronto) this.mandar(ac ? { t: 'oi', token: tk, ac } : { t: 'oi', token: tk });
      }
      // espera a conexão (que pode estar voltando) por alguns segundos
      conectada() {
        if (this.pronto && this.ws && this.ws.readyState === 1) return Promise.resolve(true);
        if (this.parado) return Promise.resolve(false);
        if (!this.ws) { clearTimeout(this.tRe); this.conectar(); }
        return new Promise((res) => {
          const t = setTimeout(() => { const i = this.esperando.indexOf(f); if (i >= 0) this.esperando.splice(i, 1); res(false); }, ESPERA_MS);
          const f = (ok) => { clearTimeout(t); res(ok); };
          this.esperando.push(f);
        });
      }
      // manda e espera a confirmação; falha vira o mesmo erro do Firestore (o salvar() mostra o aviso certo)
      async enviar(d) {
        if (!(await this.conectada())) throw erroDe('conexao');
        const ref = 'r' + (++refN);
        return new Promise((ok, falha) => {
          const t = setTimeout(() => { this.pendentes.delete(ref); falha(erroDe('conexao')); }, ESPERA_MS);
          this.pendentes.set(ref, { ok, falha, t });
          if (!this.mandar({ ...d, ref })) { this.pendentes.delete(ref); clearTimeout(t); falha(erroDe('conexao')); }
        });
      }
      // grava um documento: a tela muda na hora e volta atrás se o servidor recusar
      async gravar(op, c, id, d, novo) {
        const k = c + '/' + id, antes = this.docs.get(k);
        if (op === 'update' && antes === undefined && this.docsProntos) throw { code: 'not-found' };
        const depois = op === 'delete' ? undefined : op === 'set' ? copia(d) : { ...(antes || {}), ...copia(d) };
        const por = (v) => { if (v === undefined) this.docs.delete(k); else this.docs.set(k, v); this.avisarDocs(c, id); };
        por(depois);
        try { await this.enviar({ t: 'doc', op, c, id, d: op === 'delete' ? undefined : d, novo: novo || undefined }); } catch (e) { por(antes); throw e; }
      }
    }
    const conexao = (sid) => { let cx = conexoes.get(sid); if (!cx) { cx = new Conexao(sid); conexoes.set(sid, cx); } return cx; };

    // ---------- documentos: o mesmo jeito do Firestore ----------
    function ouvir(sid, o) {
      const cx = conexao(sid);
      cx.ouvintes.add(o); cx.usar();
      if (cx.docsProntos) disparar(cx, o);
      let ativoOuv = true;
      return () => { if (!ativoOuv) return; ativoOuv = false; cx.ouvintes.delete(o); cx.soltar(); };
    }
    function lerUmaVez(sid, o) {
      return new Promise((ok, falha) => {
        let un = null;
        const t = setTimeout(() => { if (un) un(); falha(erroDe('conexao')); }, ESPERA_MS);
        un = ouvir(sid, { ...o, fn: (s) => { clearTimeout(t); setTimeout(() => un && un(), 0); ok(s); } });
      });
    }
    async function gravar(sid, op, c, id, d, novo) {
      const cx = conexao(sid); cx.usar();
      try { await cx.gravar(op, c, id, d, novo); } finally { cx.soltar(); }
    }
    function doc(sid, c, id) {
      return {
        id,
        onSnapshot: (fn, erro) => ouvir(sid, { c, id, fn, erro }),
        get: () => lerUmaVez(sid, { c, id }),
        set: (d, op) => gravar(sid, op && op.merge ? 'merge' : 'set', c, id, d),
        update: (d) => gravar(sid, 'update', c, id, d),
        delete: () => gravar(sid, 'delete', c, id),
      };
    }
    function col(sid, c, q = {}) {
      return {
        // só "==" (é o que o site usa)
        where: (campo, _op, v) => col(sid, c, { ...q, filtros: [...(q.filtros || []), [campo, v]] }),
        orderBy: (campo, dir) => col(sid, c, { ...q, ordem: [campo, dir === 'desc' ? -1 : 1] }),
        limit: (n) => col(sid, c, { ...q, limite: n }),
        doc: (id) => doc(sid, c, id),
        onSnapshot: (fn, erro) => ouvir(sid, { c, q, fn, erro }),
        get: () => lerUmaVez(sid, { c, q }),
        add: async (d) => { const id = novoId(); await gravar(sid, 'set', c, id, d, true); return doc(sid, c, id); },
      };
    }

    // ---------- a sala aberta ----------
    function entrar(id) {
      if (!ativo()) return false;
      if (salaSid === id) return true;
      sair();
      salaSid = id;
      const cx = conexao(id); cx.usar(); cx.publicar();
      return true;
    }
    function sair() {
      const cx = salaSid && conexoes.get(salaSid);
      salaSid = null;
      if (cx) cx.soltar();
    }
    const daSala = () => (salaSid ? conexao(salaSid) : null);
    async function enviar(d) { const cx = daSala(); if (!cx) throw erroDe('conexao'); return cx.enviar(d); }
    // manda sem esperar resposta (o laser): se a conexão não está pronta, é jogado fora
    function soltar(d) { const cx = daSala(); if (cx && cx.pronto) cx.mandar(d); }
    // o quadro mexido aqui na tela (antes de o servidor confirmar)
    function mexerQuadro(fn) { const cx = daSala(); if (cx) { cx.quadro = fn(cx.quadro); cx.publicar(); } }
    function quadroConfLocal(conf) { const cx = daSala(); if (cx) { cx.quadroConf = conf; cx.publicar(); } }
    // o chat mexido aqui na tela (a reação aparece na hora; o servidor confirma ou corrige)
    function mexerChat(fn) { const cx = daSala(); if (cx) { cx.chat = fn(cx.chat); cx.publicar(); } }

    // excluir conta: o servidor apaga o que a pessoa escreveu (ou a sala inteira, se for o mestre dono)
    async function apagar(qual, id) {
      if (!base() || !S.user || !S.user.token) return;
      const tk = await token(false); if (!tk) return;
      const url = base().replace(/^ws/, 'http') + '/sala/' + encodeURIComponent(id) + '/' + qual;
      try { await fetch(url, { method: 'POST', headers: await comAppCheck({ Authorization: 'Bearer ' + tk }) }); } catch { /* segue */ }
    }

    // o mestre tirou alguém da mesa (já gravado no Firestore): o servidor fecha as conexões dessa pessoa na hora.
    // Usa a conexão da sessão (abre uma se o mestre não está na sala) e não trava a tela se falhar
    async function expulsar(sid, uid) {
      if (!ativo() || !sid || !uid) return false;
      const cx = conexao(sid); cx.usar();
      try { await cx.enviar({ t: 'expulsar', uid }); return true; } catch { return false; } finally { cx.soltar(); }
    }

    // a aba volta do segundo plano (celular dormiu) ou a internet volta: reconecta na hora
    const reconectar = () => { for (const cx of conexoes.values()) if (!cx.parado && !cx.ws) { clearTimeout(cx.tRe); cx.conectar(); } };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reconectar(); });
    addEventListener('online', reconectar);

    return {
      ativo, entrar, sair, enviar, soltar, doc, col, mexerQuadro, quadroConfLocal, mexerChat, expulsar,
      apagarMeus: (id) => apagar('apagar-meus', id), apagarSala: (id) => apagar('apagar-sala', id),
      pronto: () => { const cx = daSala(); return !!(cx && cx.pronto); },
      importados: () => { const cx = daSala(); return (cx && cx.importados) || null; },
      conexoes: () => [...conexoes.keys()],
    };
  })();
  window.__cmSala = salaAoVivo; // testes
  // ---------- arquivos no servidor da sala: PDFs dos livros da mesa e imagens (servidor/src/arquivos.js) ----------
  // Com o servidor ligado (salaUrl), os livros e as imagens vão pra ele em vez do Firestore. Cada arquivo vai em pedaços
  // de 1 MB; o id é o SHA-256 da lista dos SHA-256 dos pedaços, então o mesmo livro enviado por outro mestre não sobe
  // de novo, e um envio que parou continua de onde estava. Livro: só quem é da mesa baixa, em blocos de 8 MB, 3 por vez.
  // Imagem nova tem id "i_<sha>"; as antigas (id do Firestore) o servidor traz do Firestore na primeira vez.
  const arquivos = (() => {
    const PEDACO = 1024 * 1024;
    const base = () => String((window.FIREBASE_CONFIG || {}).salaUrl || '').trim().replace(/\/+$/, '').replace(/^ws/, 'http');
    const ligado = () => salaAoVivo.ativo();
    const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const sha256 = async (d) => hex(await crypto.subtle.digest('SHA-256', d));
    const erroDe = (status) => ({ code: status === 429 ? 'cota_imagens' : status === 415 ? 'tipo_imagem' : status === 403 || status === 401 || status === 400 || status === 413 ? 'invalid_argument' : status === 404 ? 'not-found' : 'unavailable', status });
    async function pedir(caminho, op = {}) {
      let tk = null; try { tk = await S.user.token(); } catch { /* sem login */ }
      if (!tk) throw erroDe(401);
      // sinal do App Check: o servidor repassa ao Firestore quando lê algo antigo em nome da pessoa
      let ac = null; try { ac = S.user.appCheck ? await S.user.appCheck() : null; } catch { /* desligado */ }
      let r;
      try { r = await fetch(base() + caminho, { ...op, headers: { ...(op.headers || {}), Authorization: 'Bearer ' + tk, ...(ac ? { 'X-Firebase-AppCheck': ac } : {}) } }); } catch { throw erroDe(0); }
      if (!r.ok) throw erroDe(r.status);
      return r;
    }

    // envia (ou descobre que já está lá) e devolve o id; prog(0..1)
    // livro da mesa: sid e livro (o id na lista da sessão); imagem: sem os dois
    // imagem: com sid e sem livro (dentro da sala, só quem é da mesa envia; fora, a foto do perfil, só pequena)
    async function enviar(bytes, tipo, sid, prog, livro) {
      const u8 = new Uint8Array(bytes), n = Math.max(1, Math.ceil(u8.length / PEDACO));
      const pedacos = Array.from({ length: n }, (_, i) => u8.subarray(i * PEDACO, (i + 1) * PEDACO));
      const hashes = await Promise.all(pedacos.map((p) => sha256(p)));
      const id = await sha256(new TextEncoder().encode(hashes.join('')));
      const r = await pedir(`/arquivo/${id}/inicio${sid ? `?sala=${encodeURIComponent(sid)}${livro ? `&livro=${encodeURIComponent(livro)}` : ''}` : ''}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hashes, tamanho: u8.length, tipo }),
      });
      const { falta } = await r.json();
      let feitos = n - falta.length;
      if (prog) prog(feitos / n);
      for (const i of falta) {
        await pedir(`/arquivo/${id}/${i}`, { method: 'POST', body: pedacos[i].slice() });
        feitos++; if (prog) prog(feitos / n);
      }
      return id;
    }
    // os blocos vêm 3 por vez (o primeiro diz quantos são); um bloco que falhou tenta mais uma vez
    async function baixar(id, sid, prog) {
      const caminho = (b) => `/arquivo/${id}/bloco/${b}?sala=${encodeURIComponent(sid)}`;
      const pegar = async (b) => {
        try { return new Uint8Array(await (await pedir(caminho(b))).arrayBuffer()); } catch (e) {
          if (e && e.code !== 'unavailable') throw e;
          return new Uint8Array(await (await pedir(caminho(b))).arrayBuffer());
        }
      };
      const r0 = await pedir(caminho(0));
      const blocos = Number(r0.headers.get('X-Blocos')) || 1;
      const partes = new Array(blocos);
      partes[0] = new Uint8Array(await r0.arrayBuffer());
      let feitos = 1, prox = 1;
      if (prog) prog(feitos / blocos);
      const trabalhar = async () => {
        while (prox < blocos) { const b = prox++; partes[b] = await pegar(b); feitos++; if (prog) prog(feitos / blocos); }
      };
      await Promise.all(Array.from({ length: Math.min(3, blocos - 1) }, trabalhar));
      const out = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
      let pos = 0; for (const p of partes) { out.set(p, pos); pos += p.length; }
      return out.buffer;
    }
    // o mestre tirou o livro da sessão: o servidor apaga se nenhuma outra sessão usa
    const soltar = (id, sid, livro) => pedir(`/arquivo/${id}?sala=${encodeURIComponent(sid)}&livro=${encodeURIComponent(livro)}`, { method: 'DELETE' });

    async function enviarImagem(blob) {
      const tipo = /^image\/(jpeg|png|webp|gif|avif)$/.test(blob.type) ? blob.type : 'image/jpeg';
      return 'i_' + await enviar(await blob.arrayBuffer(), tipo, (S.sess && S.sess.id) || null);
    }
    // a imagem (nova ou antiga) como endereço pra <img>
    async function imagem(id) {
      const r = await pedir(/^i_[0-9a-f]{64}$/.test(id) ? `/img/${id.slice(2)}` : `/img/legado/${encodeURIComponent(id)}`);
      return URL.createObjectURL(await r.blob());
    }
    // excluir conta: tudo o que a pessoa enviou (imagens e livros) perde ela como dona
    const apagarMeus = () => pedir('/apagar-arquivos', { method: 'POST' }).catch(() => {});

    return { ligado, enviar, baixar, soltar, enviarImagem, imagem, apagarMeus };
  })();
  window.__cmArquivos = arquivos;
  // ---------- assinaturas ----------
  const lista = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  // Se o servidor recusar (regras recém-publicadas, acesso que acabou de ser liberado…), o Firebase encerra o
  // ouvinte; aqui ele é ligado de novo depois de um tempo, algumas vezes, enquanto ainda for preciso.
  const RELIGAR_S = [5, 15, 30, 60, 120, 300];
  function sub(q, fn, chave, guarda = S.subsSala) {
    const t = setTimeout(() => { S.lento = true; mudou(); }, 10000);
    let un = null, acabou = false, tent = 0, tRe = 0;
    const ligar = () => {
      if (acabou) return;
      un = q.onSnapshot((snap) => {
        // qualquer resposta (do servidor ou da memória do aparelho) já conta como carregado
        clearTimeout(t); S.carregou.add(chave); S.lento = false; tent = 0;
        fn(snap); mudou();
      }, (e) => {
        clearTimeout(t); S.carregou.add(chave); S.lento = false; console.warn('comunidade', chave, e && e.code); mudou();
        un = null;
        if (!acabou && tent < RELIGAR_S.length) tRe = setTimeout(ligar, RELIGAR_S[tent++] * 1000);
      });
    };
    ligar();
    const fim = () => { acabou = true; clearTimeout(t); clearTimeout(tRe); if (un) un(); un = null; };
    if (guarda) guarda.push(fim);
    return fim;
  }
  // busca os nomes (usuarios/{uid}.nome) de quem aparece nos dados, pra avisos e listas
  let buscandoNomes = false;
  async function preNomes() {
    if (buscandoNomes || !S.user || !S.user.profiles) return;
    const ids = new Set();
    S.d.chat.forEach((x) => ids.add(x.autor)); S.d.aceites.forEach((x) => ids.add(x.autor)); S.d.conversas.forEach((x) => ids.add(x.id));
    Object.keys(S.d.rep).forEach((x) => ids.add(x)); Object.keys(S.lob.pedidosTodos).forEach((x) => ids.add(x));
    S.lob.minhas.forEach((x) => ids.add(x.gm)); Object.values(S.lob.sessDe).forEach((x) => x && ids.add(x.gm));
    const falta = [...ids].filter((id) => id && !(id in S.nomes)).slice(0, 100);
    if (!falta.length) return;
    buscandoNomes = true;
    try { const ps = await S.user.profiles(falta); falta.forEach((id) => { S.nomes[id] = (ps && ps[id] && ps[id].name) || ''; }); } catch { falta.forEach((id) => { S.nomes[id] = ''; }); }
    buscandoNomes = false;
    mudou();
  }
  // perfis (apelido, foto, bio): só de quem aparece pra você — você, a mesa da sessão aberta, quem escreveu
  // no quadro e os players das suas sessões. Um por vez (a regra não deixa listar o perfil de todo mundo).
  const perfisAssinados = new Set();
  function garantirPerfis() {
    if (!S.db || !S.me) return;
    const ids = new Set([S.me]);
    if (S.sess) { ids.add(S.sess.gm); Object.keys(S.lob.membrosSala || {}).forEach((u) => ids.add(u)); }
    Object.values(S.lob.membrosDe || {}).forEach((m) => Object.keys(m || {}).forEach((u) => ids.add(u)));
    Object.keys(S.lob.pedidosTodos || {}).forEach((u) => ids.add(u)); Object.keys(S.d.rep || {}).forEach((u) => ids.add(u));
    for (const l of [S.d.quadro, S.d.chat, S.d.aceites]) (l || []).forEach((x) => x && ids.add(x.autor));
    (S.d.conversas || []).forEach((x) => ids.add(x.id));
    for (const u of ids) {
      if (!u || typeof u !== 'string' || perfisAssinados.has(u) || perfisAssinados.size > 400) continue;
      perfisAssinados.add(u);
      sub(S.db.doc('perfis/' + u), (s) => { if (s.exists) S.d.perfis[u] = s.data(); else delete S.d.perfis[u]; pintarChips(); }, 'perfil', null);
    }
  }
  let tMudou = 0;
  let tSinc = 0;
  function mudou() {
    // a ficha sincroniza mesmo com a aba em segundo plano (lá o requestAnimationFrame não roda)
    clearTimeout(tSinc); tSinc = setTimeout(sincFichas, 30);
    if (tMudou) return;
    tMudou = requestAnimationFrame(() => { tMudou = 0; preNomes(); garantirPerfis(); verificarLobby(); badges(); atualizar(); pintarTopo(); pintarSino(); pintarMarca(); pintarAjuda(); pintarSemFicha(); pintarNetFlut(); pintarRapida(); });
  }
  function pintarTopo() {
    avisoLento.hidden = !(S.lento && S.aberto);
    const c = painel.querySelector('.cm-cidade'), sm = painel.querySelector('.cm-tit small');
    painel.classList.toggle('cm-l-mestre', noLobby() && S.lob.papel === 'mestre');
    painel.classList.toggle('cm-l-player', noLobby() && S.lob.papel === 'player');
    tabs.hidden = noLobby();
    const passou = !!(S.lob.papel || S.sess);
    sinoBtn.hidden = !passou;
    sinoBtnT.hidden = !passou;
    pintarConta(); pintarSino();
    document.querySelectorAll('[data-sec="ferramentas"]').forEach((b) => { b.hidden = !S.mestre; });
    pintarAbas();
    barraComo.hidden = !(S.comoPlayer && S.sess && !noLobby());
    appBtn.hidden = !S.lob.papel && !S.sess;
    if (!noLobby()) {
      sm.textContent = (S.d.mapa && S.d.mapa.cidade) || 'Comunidade';
      c.textContent = S.sess.nome || 'Sessão';
      papel.textContent = S.mestre ? 'Mestre' : (S.escreve ? 'Player' : 'Leitor');
    } else {
      sm.textContent = 'Comunidade';
      c.textContent = S.lob.fichas ? 'Fichas' : S.lob.papel ? 'Sessões' : 'Entrar';
      papel.textContent = S.lob.papel === 'mestre' ? 'Mestre' : S.lob.papel === 'player' ? 'Player' : '';
    }
    papel.hidden = !papel.textContent;
    papel.classList.toggle('mestre', papel.textContent === 'Mestre');
  }

  function limparSala() {
    S.subsSala.splice(0).forEach((f) => f());
    salaAoVivo.sair();
    fecharThread();
    S.d = { quadro: [], quadroConf: null, mapa: null, locais: [], npcs: [], chat: [], missoes: [], aceites: [], rep: {}, perfis: S.d.perfis || {}, muralAntigo: null, pistasAntigas: null, conversas: [], minhaConv: null, msgs: [], thread: [], fichas: [], fichasM: [], ataques: [], ordem: null };
    S.visto = null; S.conhecidos = null; S.vivo = null; S.carregou = new Set([...S.carregou].filter((k) => k.startsWith('lob:'))); S.lob.membrosSala = {}; S.lento = false;
    S.npcAberto = null; S.chatNpc = null; S.perfilAberto = null; S.ui = {};
  }
  // Criação rápida (scripts/criacao/dados.js): a criação que o mestre montou; o mestre manda, todos leem
  const avisarCriacao = () => window.dispatchEvent(new Event('sk-criacao-mesa'));
  window.__cmCriacao = {
    naSala: () => !!S.sess,
    mestre: () => !!(S.sess && S.mestre),
    nome: () => (S.sess && S.sess.nome) || '',
    tabelas: () => (S.sess && S.d.criacao) || null,
    salvar: (o) => dok('conteudo', 'criacao').set({ dados: String(o.dados || ''), autor: S.me, ts: agora() }),
  };
  function assinarSala() {
    const g = S.sess;
    sub(sessRef(g.gm, g.id), (s) => {
      if (!s.exists) { expulsar('Essa sessão não existe mais.'); return; }
      S.sess = { ...s.data(), id: g.id, gm: g.gm };
      try { const u = JSON.parse(localStorage.getItem(ULTIMA_KEY) || 'null'); if (u && u.sid === g.id && (u.nome !== S.sess.nome || u.sistema !== sistemaDe(S.sess))) localStorage.setItem(ULTIMA_KEY, JSON.stringify({ ...u, nome: S.sess.nome || '', sistema: sistemaDe(S.sess) })); } catch { /* ok */ }
      // entrou sem saber o sistema (pelo "Continuar", por exemplo) e a sessão é de outro: troca e volta pra ela
      if (deOutroSistema(S.sess)) { const sess = S.sess; sairSala(); trocarPraSessao(sess.gm, sess.id, sess); return; }
      pintarChips();
      if (S.sess.encerrada && !mestreDeVerdade()) expulsar('O mestre encerrou essa sessão.');
    }, 'sessao');
    sub(sessRef(g.gm, g.id).collection('membros'), (s) => {
      S.lob.membrosSala = Object.fromEntries(s.docs.map((d) => [d.id, d.data()]));
      if (!mestreDeVerdade()) { const st = acesso(S.sess, S.lob.membrosSala[S.me], (S.lob.meusPedidos || {})[g.id]); if (st === 'removido' || st === 'recusado') expulsar(null); }
    }, 'membros');
    sub(dok('conteudo', 'mapa'), (s) => { S.d.mapa = s.exists ? s.data() : null; }, 'mapa');
    // a Criação rápida que o mestre mandou (scripts/criacao/dados.js)
    sub(dok('conteudo', 'criacao'), (s) => { S.d.criacao = s.exists ? s.data() : null; avisarCriacao(); }, 'criacao');
    // chat e quadro: pelo servidor da sala quando ele está configurado (sala-ao-vivo.js); senão, no Firestore
    const aoVivo = salaAoVivo.entrar(g.id);
    if (!aoVivo) {
      sub(dok('conteudo', 'quadro'), (s) => { S.d.quadroConf = s.exists ? s.data() : null; }, 'quadroConf');
      sub(col('quadro').orderBy('ts').limit(800), (s) => { S.d.quadro = lista(s); }, 'quadro');
    }
    sub(col('locais'), (s) => { S.d.locais = lista(s); }, 'locais');
    // o NPC oculto só vem pro mestre: o servidor da sala já não manda; no Firestore, as regras só deixam o player pedir os visíveis
    sub(naSala('npcs') || mestreDeVerdade() ? col('npcs') : col('npcs').where('oculto', '==', false), (s) => { S.d.npcs = lista(s).sort((a, b) => (a.nome || '').localeCompare(b.nome || '')); }, 'npcs');
    sub(col('missoes').orderBy('ts', 'desc'), (s) => { S.d.missoes = lista(s); }, 'missoes');
    sub(col('aceites'), (s) => { S.d.aceites = lista(s); }, 'aceites');
    sub(col('reputacao'), (s) => { S.d.rep = Object.fromEntries(s.docs.map((d) => [d.id, d.data()])); }, 'rep');
    // em qual ficha o mestre está e o campo do modo ajuda (no servidor; sem ele, vêm no documento da sessão)
    if (aoVivo) sub(dok('vivo', 'sessao'), (s) => { S.vivo = s.exists ? s.data() : {}; }, 'vivo');
    // o que já foi pro servidor sai do Firestore (o site do mestre, uma vez por sessão: limpeza-firestore.js)
    if (aoVivo && S.mestre) setTimeout(() => limparFirestoreAntigo(g.id), 3000);
    if (!aoVivo) sub(col('chat').orderBy('ts', 'desc').limit(CHAT_LIM), (s) => { S.d.chat = lista(s).reverse(); }, 'chat');
    sub(col('livros'), (s) => { S.d.livrosMesa = lista(s); avisarLivros(); }, 'livros');
    if (S.mestre) {
      sub(col('fichas'), (s) => { S.d.fichas = lista(s); if (R.id) pintarRemota(); }, 'fichas');
      sub(col('fichasMestre'), (s) => { S.d.fichasM = lista(s); if (R.id) pintarRemota(); }, 'fichasM');
      sub(col('ataques'), (s) => { S.d.ataques = lista(s).sort((a, b) => (b.ts || 0) - (a.ts || 0)); checarContestados(); if (R.id) pintarRemota(); }, 'ataques');
      sub(dok('mestreEstado', 'ordem'), (s) => { S.d.ordem = s.exists ? s.data() : null; if (R.id) pintarRemota(); }, 'ordem');
      sub(dok('mestreEstado', 'netrun'), (s) => { S.d.netrun = s.exists ? s.data() : null; }, 'netrun');
      for (const doc of ['ocultas', 'mortas', 'favoritas']) sub(dok('mestreEstado', doc), (s) => { S.d[doc] = s.exists ? s.data() : {}; if (R.id) pintarRemota(); }, doc);
      sub(col('conversas'), (s) => { S.d.conversas = lista(s); }, 'conversas');
    } else {
      sub(dok('conversas', S.me).collection('msgs').orderBy('ts'), (s) => { S.d.msgs = lista(s); }, 'msgs');
    }
    sub(S.db.doc(`data/users/${S.me}/visto-${g.id}`), (s) => { if (!S.visto || !s.metadata || !s.metadata.hasPendingWrites) S.visto = s.exists ? { ...s.data() } : {}; }, 'visto');
  }
  // ---------- livros da mesa: o mestre envia o PDF pra sessão; só quem está nela consegue baixar ----------
  // Com o servidor da sala ligado, o PDF fica nele (arquivos.js) e a lista dos livros também; senão, no Firestore.
  const PARTE = 600000; // bytes por pedaço (cada documento do banco aceita até 1 MB)
  const paraB64 = (u8) => { let t = ''; for (let i = 0; i < u8.length; i += 0x8000) t += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(t); };
  const deB64 = (s) => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
  function avisarLivros() {
    window.__cmLivrosLista = S.sess ? (S.d.livrosMesa || []).map((l) => ({ ...l, gm: S.sess.gm, sid: S.sess.id })) : (window.__cmLivrosLista || []);
    dispatchEvent(new Event('livros-mesa'));
    levarLivrosAntigos();
  }
  window.__cmLivros = {
    sala: () => (S.sess ? { gm: S.sess.gm, sid: S.sess.id, mestre: S.mestre, nome: S.sess.nome || 'Sessão' } : null),
    // antes de escolher de novo (logo depois de abrir o site), vale o papel da última vez
    papel: () => S.lob.papel || S.lob.ultimo || null,
    async enviar(meta, bytes, prog) {
      if (!S.sess || !S.mestre) throw { code: 'invalid_argument' };
      // com o servidor da sala ligado, o PDF vai pra ele (arquivos.js) e a lista da mesa guarda o id
      if (arquivos.ligado()) {
        const arquivo = await arquivos.enviar(bytes, 'application/pdf', S.sess.id, prog, meta.id);
        await dok('livros', meta.id).set({ nome: meta.nome, paginas: meta.paginas, dim: meta.dim, arquivo, tamanho: bytes.byteLength, autor: S.me, ts: agora() });
        return;
      }
      const u8 = new Uint8Array(bytes), n = Math.ceil(u8.length / PARTE);
      for (let i = 0; i < n; i++) {
        await dok('livrosPartes', `${meta.id}~${i}`).set({ livro: meta.id, i, d: paraB64(u8.subarray(i * PARTE, (i + 1) * PARTE)) });
        if (prog) prog((i + 1) / n);
      }
      await dok('livros', meta.id).set({ nome: meta.nome, paginas: meta.paginas, dim: meta.dim, partes: n, tamanho: u8.length, autor: S.me, ts: agora() });
    },
    async baixar(m, prog) {
      if (m.arquivo) return arquivos.baixar(m.arquivo, m.sid, prog);
      return baixarAntigo(m, prog);
    },
    async tirar(id) {
      if (!S.sess || !S.mestre) throw { code: 'invalid_argument' };
      const l = (S.d.livrosMesa || []).find((x) => x.id === id);
      await dok('livros', id).delete();
      if (l && l.arquivo) { await arquivos.soltar(l.arquivo, S.sess.id, id).catch(() => {}); return; }
      for (let i = 0; i < ((l && l.partes) || 0); i++) await dok('livrosPartes', `${id}~${i}`).delete();
    },
  };
  // livro enviado antes do servidor da sala: em pedaços no Firestore (livrosPartes)
  async function baixarAntigo(m, prog) {
    const base = `mestres/${m.gm}/sessoes/${m.sid}/livrosPartes/`;
    const out = new Uint8Array(m.tamanho);
    let pos = 0;
    for (let i = 0; i < m.partes; i++) {
      const s = await S.db.doc(base + `${m.id}~${i}`).get();
      if (!s.exists) throw new Error('parte faltando');
      const u = deB64(s.data().d); out.set(u, pos); pos += u.length;
      if (prog) prog((i + 1) / m.partes);
    }
    return out.buffer;
  }
  // o mestre abre a sala com livros ainda no Firestore: leva cada um pro servidor (uma vez; os pedaços antigos
  // continuam no Firestore até serem apagados de propósito)
  const levando = new Set();
  async function levarLivrosAntigos() {
    if (!S.sess || !S.mestre || !arquivos.ligado()) return;
    for (const l of (S.d.livrosMesa || []).filter((x) => !x.arquivo && x.partes && x.tamanho && !levando.has(x.id))) {
      levando.add(l.id);
      try {
        const bytes = await baixarAntigo({ ...l, gm: S.sess.gm, sid: S.sess.id });
        const arquivo = await arquivos.enviar(bytes, 'application/pdf', S.sess.id, null, l.id);
        await dok('livros', l.id).update({ arquivo });
        toast('Livros', `“${l.nome || 'Livro'}” foi pro servidor novo.`);
      } catch (e) { console.warn('livro antigo', l.id, e && (e.code || e.message)); levando.delete(l.id); }
    }
  }
  const SALA_KEY = 'cpr-com-sala', PAPEL_KEY = 'cpr-com-papel', ULTIMA_KEY = 'cpr-com-ultima';
  function entrarSala(gm, sid, dados) {
    if (dados && deOutroSistema(dados)) { trocarPraSessao(gm, sid, dados); return; }
    sairGuardada(true);
    if (S.sess && S.sess.id === sid && S.sess.gm === gm) { S.verLobby = false; abrir(); return; }
    if (S.sess) sairSala();
    limparSala();
    S.sess = { ...(dados || {}), id: sid, gm };
    S.mestre = gm === S.me; S.comoPlayer = false;
    try { localStorage.setItem(SALA_KEY, JSON.stringify({ gm, sid })); localStorage.setItem(ULTIMA_KEY, JSON.stringify({ gm, sid, nome: (dados && dados.nome) || '', papel: gm === S.me ? 'mestre' : 'player', me: S.me, sistema: SISTEMA.id, ts: Date.now() })); } catch { /* ok */ }
    if (!S.assets) claude.use('assets').then((a) => { S.assets = a; }).catch(() => {});
    assinarSala();
    // o player entra e cai na ficha (a sala fica a um toque, pela Comunidade); o mestre, que não tem ficha
    // própria, abre a sala em Perfis
    S.sec = 'perfil';
    if (S.mestre) abrir('perfil');
    else { liberarFicha(); irPraFicha(); }
  }
  function sairSala() {
    S.verLobby = false;
    sairRemota(true);
    limparSala();
    S.sess = null; S.mestre = false; S.comoPlayer = false;
    avisarCriacao();
    avisarLivros();
    try { localStorage.removeItem(SALA_KEY); } catch { /* ok */ }
  }
  // lista de sessões: dá pra olhar sem sair da sessão atual (ela continua ligada por baixo)
  function irLobby() { S.lob.fichas = false; S.verLobby = !!S.sess; S.aberto = true; painel.hidden = false; document.body.classList.add('comu-on'); liberarFicha(); if (typeof openMenu === 'function') openMenu(false); pintarTopo(); montar(); marcarMenu(); corpo.scrollTop = 0; }
  function sairDaSala() { sairSala(); irLobby(); }
  function expulsar(msg) {
    if (!S.sess) return;
    sairSala(); if (msg) toast('Sessão', msg);
    if (S.aberto) montar();
  }

  // ---------- limpeza do Firestore: o que já foi pro servidor da sala sai do banco ----------
  // O site do mestre faz, uma vez por sessão, quando abre a sala e o servidor confirma que já trouxe tudo do Firestore.
  // Sai: mensagens antigas do chat, quadro e fundo, cópia das fichas, alertas, ataques, fichas e estado do mestre, e a
  // lista e os pedaços dos livros da mesa. Só sai o que está no servidor (o chat, que só mostrava as 100 últimas, sai
  // inteiro); livro que ainda não foi pro servidor fica. O conteúdo do mestre (cidade, lugares, NPCs, missões) fica
  // no Firestore por enquanto. A marca de "feito" fica no servidor (mestreEstado/limpeza).
  const LIMPEZA_V = 1;
  async function limparFirestoreAntigo(sid, tent = 0) {
    if (!S.sess || S.sess.id !== sid || !S.mestre || !salaAoVivo.ativo()) return;
    const imp = salaAoVivo.importados();
    const pronto = imp && imp.chat && imp.quadro && imp.docs && ['quadro', 'fichas', 'fichasM', 'ataques', 'livros'].every((k) => S.carregou.has(k));
    if (!pronto) { if (tent < 8) setTimeout(() => limparFirestoreAntigo(sid, tent + 1), 5000); return; }
    let marca;
    try { marca = await dok('mestreEstado', 'limpeza').get(); } catch { return; }
    if (marca.exists && (marca.data().versao || 0) >= LIMPEZA_V) return;
    const gm = S.sess.gm, naSessao = `sessoes/${sid}/`, doMestre = `mestres/${gm}/sessoes/${sid}/`, priv = `data/users/${S.me}/s-${sid}/`;
    let n = 0;
    const apagar1 = async (caminho) => { try { await S.db.doc(caminho).delete(); n++; } catch { /* segue */ } };
    const apagarDe = async (caminho, fica = () => false) => {
      let s; try { s = await S.db.collection(caminho).get(); } catch { return []; }
      for (const d of s.docs) if (!fica(d)) await apagar1(caminho + '/' + d.id);
      return s.docs;
    };
    const ids = (l) => new Set((l || []).map((x) => x.id));
    const noQuadro = ids(S.d.quadro), nasFichas = ids(S.d.fichas), doMestreF = ids(S.d.fichasM), nosAtaques = ids(S.d.ataques);
    await apagarDe(naSessao + 'chat');
    await apagarDe(naSessao + 'quadro', (d) => !noQuadro.has(d.id));
    await apagarDe(naSessao + 'fichas', (d) => !nasFichas.has(d.id));
    await apagarDe(naSessao + 'alertas');
    await apagarDe(naSessao + 'ataques', (d) => !nosAtaques.has(d.id));
    await apagarDe(priv + 'fichasMestre', (d) => !doMestreF.has(d.id));
    await apagarDe(priv + 'mestreEstado');
    try { if ((await S.db.doc(doMestre + 'conteudo/quadro').get()).exists) await apagar1(doMestre + 'conteudo/quadro'); } catch { /* segue */ }
    // livros: sai o que já está no servidor (com o arquivo) ou que o mestre já tirou da mesa; os pedaços saem pelo id
    // (ler a coleção dos pedaços seria baixar o PDF inteiro de novo)
    const noServidor = new Map((S.d.livrosMesa || []).map((l) => [l.id, l]));
    const pendente = (id) => noServidor.has(id) && !noServidor.get(id).arquivo;
    const livros = await apagarDe(doMestre + 'livros', (d) => pendente(d.id));
    for (const d of livros) {
      if (pendente(d.id)) continue;
      for (let i = 0; i < ((d.data() || {}).partes || 0); i++) await apagar1(`${doMestre}livrosPartes/${d.id}~${i}`);
    }
    await dok('mestreEstado', 'limpeza').set({ versao: LIMPEZA_V, feito: agora(), apagados: n }).catch(() => {});
    if (n) toast('Banco', `${n} cópia${n === 1 ? '' : 's'} antiga${n === 1 ? '' : 's'} apagada${n === 1 ? '' : 's'} do banco: já está tudo no servidor da sala.`);
  }
  // ---------- o RPG de cada sessão ----------
  // A sessão guarda o sistema em que o mestre a criou (as de antes do Sketcher são do Cyberpunk RED).
  // Entrar numa sessão de outro sistema troca o Sketcher pra ele: a entrada fica anotada (sessionStorage)
  // e continua sozinha depois de recarregar.
  const ENTRAR_KEY = 'sk-entrar';
  const sistemaDe = (s) => (s && SISTEMAS[s.sistema] ? s.sistema : 'cpr');
  const deOutroSistema = (s) => sistemaDe(s) !== SISTEMA.id;
  // etiqueta com o nome do RPG, só nas sessões que não são do RPG aberto
  const tagSistema = (s) => (deOutroSistema(s) ? h('span', { class: 'cm-tag cm-tag-sis', text: SISTEMAS[sistemaDe(s)].nome }) : null);
  function trocarPraSessao(gm, sid, s) {
    const sis = sistemaDe(s);
    try { sessionStorage.setItem(ENTRAR_KEY, JSON.stringify({ papel: gm === S.me ? 'mestre' : 'player', gm, sid, me: S.me })); } catch { /* ok */ }
    toast('Sessão', `“${(s && s.nome) || 'Sessão'}” é de ${SISTEMAS[sis].nome}: abrindo o ${SISTEMAS[sis].nome}…`);
    setTimeout(() => trocarSistema(sis), 400);
  }
  // já no sistema da sessão (depois de recarregar): entra nela
  async function retomarEntrada() {
    let p = null;
    try { p = JSON.parse(sessionStorage.getItem(ENTRAR_KEY) || 'null'); sessionStorage.removeItem(ENTRAR_KEY); } catch { /* ok */ }
    if (!p || p.me !== S.me || !p.gm || !p.sid) return;
    if (p.papel === 'mestre') await conferirAcessoMestre();
    entrarComo(p.papel, p.gm, p.sid, null);
  }
  // ----- FICHAS GUARDADAS: cópias de ficha neste aparelho, fora de qualquer sessão (página Fichas, pagina-fichas.js) -----
  // Ficam numa chave própria (FX_KEY), separadas da ficha do aparelho que vai pras sessões (cpr-ficha-v1):
  // mexer numa cópia não muda a ficha das sessões, e o contrário também não. Nada disso vai pro servidor.
  // Abrir uma cópia usa o mesmo caminho da ficha que o mestre abre (window.__fichaRemota): o que se digita vai pra cópia.
  const FX_KEY = 'sk-fichas-guardadas-v1', FX_ABRIR = 'sk-abrir-guardada';
  const FXG = { id: null };
  const fxVazia = (f) => !f || !Object.entries(f).some(([k, v]) => k !== '__layout' && v !== '' && v !== false && v != null);
  const fxId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const fxAgora = () => new Date().toISOString();
  function fxLer() {
    try {
      const l = JSON.parse(localStorage.getItem(FX_KEY) || 'null');
      return Array.isArray(l) ? l.filter((x) => x && typeof x.id === 'string' && x.dados && typeof x.dados === 'object' && SISTEMAS[x.sistema]) : null;
    } catch { return null; }
  }
  function fxGravar(l) {
    try { localStorage.setItem(FX_KEY, JSON.stringify(l)); } catch { throw new Error('Não coube no armazenamento deste navegador.'); }
  }
  // a lista; na primeira vez começa com uma cópia da ficha de cada RPG deste aparelho, pra pessoa já ver as que tem
  const fxDoAparelho = () => Object.keys(SISTEMAS).map((sis) => ({ sis, f: window.__backup.lerLocal(chaveDe(sis, 'ficha')) }))
    .filter(({ f }) => !fxVazia(f)).map(({ sis, f }) => ({ id: fxId(), sistema: sis, salvoEm: fxAgora(), dados: f }));
  function fichasGuardadas() {
    const l = fxLer();
    if (l) return l;
    const novas = fxDoAparelho();
    try { fxGravar(novas); } catch { /* sem espaço: mostra mesmo assim */ }
    return novas;
  }
  function fxAdicionar(sistema, dados) {
    const l = fichasGuardadas(), x = { id: fxId(), sistema, salvoEm: fxAgora(), dados: dados || {} };
    fxGravar([...l, x]);
    return x;
  }
  function fxAtualizar(id, dados) {
    const l = fichasGuardadas(), x = l.find((e) => e.id === id);
    if (!x) return;
    x.dados = dados || {}; x.salvoEm = fxAgora();
    fxGravar(l);
  }
  function fxApagar(...ids) {
    if (ids.includes(FXG.id)) sairGuardada(true);
    fxGravar(fichasGuardadas().filter((e) => !ids.includes(e.id)));
  }

  // marca no canto enquanto uma cópia está aberta; clicar volta pra lista
  const barraG = h('button', { type: 'button', class: 'cm-fx-marca', hidden: true, title: 'Voltar pra lista de fichas', onclick: () => voltarPraFichas() });
  document.body.append(barraG);
  function pintarGuardada(nome) {
    barraG.hidden = !FXG.id;
    if (FXG.id) rc(barraG, h('span', { class: 'cm-marca-tag', text: '← Fichas' }),
      h('span', { class: 'cm-marca-txt' }, h('small', { text: 'Ficha guardada, fora das sessões' }), h('b', { text: nome || 'Sem nome' })));
  }
  function abrirGuardada(id) {
    const x = fichasGuardadas().find((e) => e.id === id);
    if (!x) return;
    if (x.sistema !== SISTEMA.id) { try { sessionStorage.setItem(FX_ABRIR, id); } catch { /* ok */ } trocarSistema(x.sistema); return; }
    // fora de tudo: sem ficha de player aberta, sem sessão ligada por baixo e sem papel de mestre (que cobre a ficha)
    sairRemota(true);
    if (S.sess) sairSala();
    if (S.lob.papel) trocarPapel(null);
    sairGuardada(true);
    if (typeof saveTimer !== 'undefined') { clearTimeout(saveTimer); saveTimer = null; if (typeof save === 'function') save(); } // o que faltava salvar vai pra ficha do aparelho
    FXG.id = id;
    window.__fichaRemota = {
      salvou: (d) => {
        try { fxAtualizar(FXG.id, d); } catch (e) { return 'Não consegui salvar (armazenamento cheio?)'; }
        pintarGuardada(window.__backup.nomeDaFicha(d));
        return 'Salvo na ficha guardada';
      },
      sair: () => sairGuardada(true),
    };
    document.body.classList.add('cm-guardada');
    window.__fichaAplicar(x.dados);
    S.lob.fichas = false;
    fechar();
    showPage(0);
    pintarGuardada(window.__backup.nomeDaFicha(x.dados));
    pintarConta(); // o botão da conta deixa de mostrar a sessão de onde saiu
    const st = document.getElementById('savestatus');
    if (st) st.textContent = 'Ficha guardada: o que você muda fica só nesta cópia';
  }
  function sairGuardada(restaurar) {
    if (!FXG.id) return;
    if (typeof saveTimer !== 'undefined') { clearTimeout(saveTimer); saveTimer = null; if (typeof save === 'function') save(); } // termina de salvar na cópia
    FXG.id = null;
    window.__fichaRemota = null;
    document.body.classList.remove('cm-guardada');
    if (restaurar !== false && window.__fichaVoltarLocal) window.__fichaVoltarLocal();
    pintarGuardada();
  }
  // vai pra página Fichas de onde a pessoa estiver. Numa sessão, ela continua ligada por baixo e o papel fica como está
  // (sem ele a ficha do player pararia de ir pro mestre). A ficha que o mestre tem aberta termina de salvar e fecha:
  // aberta, "Usar nas sessões" escreveria por cima dela.
  function voltarPraFichas() {
    salvarPendente();
    sairRemota(true);
    sairGuardada(true);
    if (!S.aberto || (S.sess && !S.verLobby)) irLobby();
    S.lob.editarPerfil = false;
    irFichas(true);
  }
  // ----- entre a lista e as sessões -----
  // Como player, a pessoa tem UMA ficha por RPG neste aparelho, e é ela que vai pra todas as sessões em que joga
  // (fichas-players.js). "Usar nas sessões" põe uma ficha guardada no lugar dela; a que estava sai pra lista.
  async function usarNasSessoes(x) {
    const B = window.__backup;
    const atual = B.montarBackup(x.sistema).ficha;
    const nomeX = B.nomeDaFicha(x.dados) || 'sem nome', nomeA = B.nomeDaFicha(atual) || 'sem nome';
    const msg = fxVazia(atual)
      ? `Usar “${nomeX}” como sua ficha nas sessões? O mestre de cada sessão em que você joga vai ver ela quando você entrar.`
      : `Usar “${nomeX}” como sua ficha nas sessões? Ela entra no lugar de “${nomeA}”, que fica guardada aqui na lista. O mestre de cada sessão em que você joga vai ver a nova quando você entrar.`;
    if (!(await confirmar(msg, 'Usar', 'Cancelar'))) return null;
    sairGuardada(true);
    if (typeof saveTimer !== 'undefined') { clearTimeout(saveTimer); saveTimer = null; }
    const k = chaveDe(x.sistema, 'ficha'), antes = localStorage.getItem(k);
    const l = fichasGuardadas();
    const nova = fxVazia(atual) ? l : [...l, { id: fxId(), sistema: x.sistema, salvoEm: fxAgora(), dados: atual }];
    try { localStorage.setItem(k, JSON.stringify(x.dados)); fxGravar(nova); } catch (e) {
      try { if (antes === null) localStorage.removeItem(k); else localStorage.setItem(k, antes); } catch { /* ok */ }
      throw new Error('Não coube no armazenamento deste navegador. Nada foi trocado.');
    }
    if (x.sistema === SISTEMA.id && window.__fichaVoltarLocal) window.__fichaVoltarLocal();
    if (window.__fichaSalvouLocal) window.__fichaSalvouLocal(); // já em sessão como player: manda agora
    return nomeX;
  }
  // as sessões em que a pessoa joga como player (a ficha dela fica lá)
  const sessoesDePlayer = () => (S.me && S.db ? minhasSessoes().filter((x) => x.p === 'player') : []);
  // copia pra lista a ficha que a pessoa tem numa sessão (como está no servidor, também de outro aparelho)
  async function trazerDaSessao(x) {
    const r = await naSessao(x.sid, 'fichas').doc(S.me).get();
    const d = r && r.exists ? (r.data() || {}).dados : null;
    if (fxVazia(d)) return null;
    const sis = sistemaDe(x.dados);
    const b = window.__backup.lerBackup(JSON.stringify({ app: 'cpr-ficha', sistema: sis, ficha: d })); // limpa como um arquivo de fora
    fxAdicionar(b.sistema, b.ficha);
    return window.__backup.nomeDaFicha(b.ficha) || 'A ficha';
  }
  // a cópia era de outro RPG: o site trocou de RPG e abre ela agora
  setTimeout(() => {
    let id = null;
    try { id = sessionStorage.getItem(FX_ABRIR); sessionStorage.removeItem(FX_ABRIR); } catch { /* ok */ }
    if (id) abrirGuardada(id);
  }, 800);
  // ---------- lobby: mestre e player ----------
  function assinarLobby() {
    const me = S.me;
    // mestre: as minhas sessões e os pedidos de entrada
    subLob('minhas', S.db.collection(`mestres/${me}/sessoes`), (s) => {
      S.lob.minhas = s.docs.map((d) => ({ ...d.data(), id: d.id, gm: me })).sort((a, b) => (b.criada || 0) - (a.criada || 0));
      for (const ss of S.lob.minhas) subLob('m:' + ss.id, sessRef(me, ss.id).collection('membros'), (q) => { S.lob.membrosDe[ss.id] = Object.fromEntries(q.docs.map((d) => [d.id, d.data()])); });
      for (const ss of S.lob.minhas) if (!ss.codigo && ss.codigoId) subLob('c:' + ss.id, conviteRef(ss.id), (q) => { S.lob.codigos[ss.id] = q.exists ? q.data() : null; });
      S.carregou.add('lob:pedidos');
      for (const ss of S.lob.minhas) subLob('p:' + ss.id, sessRef(me, ss.id).collection('pedidos'), (q) => { S.lob.pedFB[ss.id] = Object.fromEntries(q.docs.map((d) => [d.id, d.data()])); juntarPedidos(); });
    });
    // player: os meus pedidos, e a sessão + situação de cada um
    subLob('meus', S.db.doc('pedidos/' + me), (s) => {
      S.lob.meusPedidos = (s.exists && s.data().itens) || {};
      for (const [sid, it] of Object.entries(S.lob.meusPedidos)) {
        if (!it || it.cancelado || !it.gm) continue;
        subLob('s:' + sid, sessRef(it.gm, sid), (q) => { S.lob.sessDe[sid] = q.exists ? { ...q.data(), id: sid, gm: it.gm } : null; });
        subLob('mm:' + sid, membroRef(it.gm, sid, me), (q) => { S.lob.meuMembro[sid] = q.exists ? q.data() : null; });
      }
    });
  }
  function juntarPedidos() {
    const todos = {};
    for (const [sid, ps] of Object.entries(S.lob.pedFB)) for (const [u, it] of Object.entries(ps)) (todos[u] || (todos[u] = { itens: {} })).itens[sid] = it;
    S.lob.pedidosTodos = todos;
  }
  // cópia do pedido dentro da sessão: é por ela que o servidor confere a entrada direta. Vai sem o código, que fica só
  // na lista particular (pedidos/{eu}); as regras do banco conferem o código por lá
  const espelhar = (gm, sid, it) => { const { codigo, ...resto } = it; return sessRef(gm, sid).collection('pedidos').doc(S.me).set(it.codigoId ? resto : it); };
  function subLob(chave, q, fn) {
    if (S.subsLob[chave]) return;
    S.subsLob[chave] = sub(q, fn, 'lob:' + chave, null);
  }
  function pendentesDe(sess) {
    const out = [];
    const mem = S.lob.membrosDe[sess.id] || {};
    for (const [u, p] of Object.entries(S.lob.pedidosTodos)) {
      const it = p.itens && p.itens[sess.id];
      if (u === sess.gm || !it || it.cancelado) continue;
      out.push({ uid: u, it, membro: mem[u], estado: acesso(sess, mem[u], it) });
    }
    for (const [u, m] of Object.entries(mem)) if (!out.find((x) => x.uid === u)) out.push({ uid: u, it: null, membro: m, estado: acesso(sess, m, null) });
    return out;
  }
  // antes de trocar o código (ou encerrar): quem entrou direto com o código atual e ainda não está nos membros é
  // registrado, senão perderia a entrada junto com o código
  async function registrarEntradas(s) {
    const aberta = { ...s, encerrada: false }, mem = S.lob.membrosDe[s.id];
    if (!mem || !S.lob.pedFB[s.id]) throw { code: 'unavailable' }; // sem a lista carregada, um removido passaria por novo
    for (const [u, p] of Object.entries(S.lob.pedidosTodos)) {
      const it = p.itens && p.itens[s.id];
      if (u !== s.gm && it && !mem[u] && acesso(aberta, null, it) === 'ok') await membroRef(S.me, s.id, u).set({ estado: 'aprovado', ts: agora(), auto: true });
    }
  }
  // código novo (renovar ou reabrir): o velho para de valer pra novas entradas
  async function trocarCodigo(s, mais) {
    const velho = codigoDe(s);
    await registrarEntradas(s);
    const { codigo, codigoId } = await criarConvite(s.id);
    await sessRef(S.me, s.id).update({ ...mais, codigo: null, codigosAceitos: null, codigoId, codigoExpira: expiraEm(s.validadeDias), ts: agora() });
    if (velho) try { await S.db.doc('convites/' + velho).delete(); } catch { /* ok */ }
    return codigo;
  }
  const contaLobby = () => (S.lob.papel === 'mestre' || !S.sess ? S.lob.minhas.filter((s) => !s.encerrada).reduce((a, s) => a + pendentesDe(s).filter((x) => x.estado === 'pendente').length, 0) : 0);
  // avisos do lobby: pedidos novos (mestre) e respostas aos meus pedidos (player); entrada automática
  function verificarLobby() {
    if (!S.me) return;
    const chaves = new Map();
    S.lob.minhas.filter((s) => !s.encerrada).forEach((s) => pendentesDe(s).forEach((x) => {
      if (x.estado === 'pendente') chaves.set(`p|${s.id}|${x.uid}`, () => toast('Pedido de entrada', h('span', null, spanNome(x.uid), ` quer entrar em “${s.nome}”`), () => { S.lob.papel = 'mestre'; S.lob.ger = s.id; irLobby(); }));
      // aprovação automática registrada pelo mestre quando ele está online
      if (s.aprovacao === 'automatica' && x.estado === 'ok' && !x.membro && S.lob.membrosDe[s.id] && !S.lob.gravando) {
        S.lob.gravando = true;
        membroRef(S.me, s.id, x.uid).set({ estado: 'aprovado', ts: agora(), auto: true }).catch(() => {}).finally(() => { S.lob.gravando = false; });
      }
    }));
    for (const [sid, it] of Object.entries(S.lob.meusPedidos)) {
      if (!it || it.cancelado) continue;
      const st = acesso(S.lob.sessDe[sid], S.lob.meuMembro[sid], it);
      if (S.lob.sessDe[sid] !== undefined && st !== 'pendente') chaves.set(`e|${sid}|${st}`, () => toast(it.nome || 'Sessão', st === 'ok' ? 'Entrada liberada. Toque pra entrar.' : ESTADO_TXT[st] + '.', st === 'ok' ? () => entrarSala(it.gm, sid, S.lob.sessDe[sid]) : () => { S.lob.papel = 'player'; irLobby(); }));
    }
    if (!S.lob.conhecidosLob) { if (S.carregou.has('lob:minhas') && S.carregou.has('lob:meus') && S.carregou.has('lob:pedidos')) S.lob.conhecidosLob = new Set(chaves.keys()); return; }
    for (const [k, f] of chaves) if (!S.lob.conhecidosLob.has(k)) { S.lob.conhecidosLob.add(k); f(); }
  }

  function montarLobby(w) {
    S.ui.lob = h('div', { style: 'display:flex;flex-direction:column;gap:12px', 'data-vivo': '' });
    if (S.sess && S.verLobby) w.append(h('div', { class: 'cm-volta' }, h('span', { class: 'cm-volta-txt' }, h('small', { text: 'Você continua na sessão' }), h('b', { text: S.sess.nome || 'Sessão' })),
      btn('Voltar pra sala', () => abrir(), 'cm-mini cm-pri'), btn('Sair dela', () => sairDaSala(), 'cm-mini')));
    w.append(S.ui.lob);
    atualizarLobby();
  }
  const voltarAqui = () => { try { sessionStorage.setItem('cpr-com-poslogin', S.lob.papel || ''); } catch { /* ok */ } };
  function atualizarLobby() {
    const L = S.ui.lob; if (!L) return;
    if (S.lob.fichas) { rc(L, telaFichas()); return; } // "Fichas" (pagina-fichas.js): as fichas deste aparelho, sem sessão nem conta
    if (S.me && S.lob.editarPerfil) { rc(L, telaPerfil()); return; } // "Perfil" (menu da conta) fora da sala
    if (!S.lob.papel) { rc(L, telaEscolha()); return; }
    if (!S.me) {
      if (window.__cmLogin && (S.db || S.erro || S.semConta)) { rc(L, h('div', { class: 'cm-h' }, h('h2', { text: S.lob.papel === 'mestre' ? 'Mestre' : 'Player' }), btn('Trocar', () => trocarPapel(null), 'cm-mini')), h('div', { class: 'cm-caixa cm-login' }, h('div', { class: 'cm-txt', text: 'Entre na sua conta pra ' + (S.lob.papel === 'mestre' ? 'criar sessões.' : 'entrar numa sessão.') }), h('div', { class: 'cm-row cm-login-bts' }, btn('Entrar com Google', () => { voltarAqui(); window.__cmLogin(); }, 'cm-pri'), btn('Entrar com e-mail', () => contaEmail.abrir('entrar', { antes: voltarAqui }))))); return; }
      rc(L, h('div', { class: 'cm-vazio', text: S.db ? 'Entre na sua conta pra usar a Comunidade.' : 'Conectando…' })); return;
    }
    rc(L, S.lob.papel === 'mestre' ? (S.lob.acessoMestre !== true ? telaAcessoMestre() : S.lob.ger ? painelSessao() : telaMestre()) : telaPlayer());
    resolverNomes();
  }
  function trocarPapel(p) { S.lob.fichas = false; sairRemota(true); sairGuardada(true); if (p) liberarFicha(); if (p === 'mestre' && S.lob.acessoMestre === undefined) conferirAcessoMestre(); if (S.aberto && !S.db && !S.erro && p) { /* ainda conectando: monta de novo quando chegar */ } S.lob.papel = p; S.lob.ger = null; S.lob.busca = null; try { p ? localStorage.setItem(PAPEL_KEY, p) : localStorage.removeItem(PAPEL_KEY); } catch { /* ok */ } dispatchEvent(new Event('cm-papel')); estadoFicha(); pintarTopo(); montar(); corpo.scrollTop = 0; mudou(); }
  function telaEscolha() {
    // entrada da Comunidade no estilo do livro (igual à sala): nome grande, régua com degrau, etiquetas de margem
    // e uma lista numerada (01 Mestre, 02 Player, 03 Fichas e, por último, 04 Continuar a última sessão)
    const linha = (cls, n, tit, sub, onclick) => h('button', { type: 'button', class: `cm-esc-op ${cls}`, onclick },
      h('b', { class: 'cm-esc-n', 'aria-hidden': 'true', text: n }),
      h('span', { class: 'cm-esc-txt' }, h('span', { class: 'sk-esc-tit', text: tit }), h('span', { class: 'cm-esc-sub' }, sub)),
      h('span', { class: 'cm-esc-seta', 'aria-hidden': 'true' }, icone('proximo')));
    const cartao = (cls, tit, sub, p) => linha(`sk-escolha ${cls}`, p === 'mestre' ? '01' : '02', tit, S.lob.ultimo === p ? [sub, h('em', { text: ' · última vez' })] : sub, () => trocarPapel(p));
    let u = null; try { u = JSON.parse(localStorage.getItem(ULTIMA_KEY) || 'null'); } catch { /* ok */ }
    const cont = S.me && u && u.sid && u.me === S.me && (u.papel === 'player' || S.lob.acessoMestre === true)
      ? linha('cm-continuar', '04', 'Continuar', [h('b', { text: u.nome || 'Última sessão' }), ' · como ' + (u.papel === 'mestre' ? 'Mestre' : 'Player'),
        u.sistema && u.sistema !== SISTEMA.id && SISTEMAS[u.sistema] ? ' · ' + SISTEMAS[u.sistema].nome : '', u.ts ? ' · ' + quando(u.ts) : ''],
      () => entrarComo(u.papel, u.gm, u.sid, u.sistema ? { nome: u.nome, sistema: u.sistema } : null))
      : null;
    // no PC a entrada fica encostada à esquerda e a direita lista as sessões da pessoa (painel some no celular)
    return h('div', { class: 'cm-entrada' },
      h('div', { class: 'cm-esc-cab' },
        h('div', { class: 'cm-esc-topo' },
          h('button', { type: 'button', class: 'cm-esc-trocar', onclick: () => abrirEscolhaRpg(), title: 'Trocar de RPG', 'aria-label': 'Trocar de RPG' },
            h('span', { class: 'cm-esc-trocar-txt', text: 'Trocar de RPG' }), h('span', { class: 'cm-esc-trocar-ic', 'aria-hidden': 'true' }, icone('voltar'))),
          h('div', { class: 'sk-esc-logo' }, h('span', { text: 'Sketcher' }), h('b', { text: SISTEMA.nome }))),
        h('div', { class: 'cm-esc-regua', 'aria-hidden': 'true' })),
      h('div', { class: 'cm-esc-conta' }, h('div', { class: 'cm-esc-conta-bt' }, contaBtnE), h('div', { class: 'cm-esc-regua cm-esc-regua-dir', 'aria-hidden': 'true' })),
      h('div', { class: 'cm-esc-col' },
        h('div', { class: 'cm-faixa', text: 'Entrar como' }),
        h('div', { class: 'sk-esc-grid cm-esc-lista' },
          cartao('mestre', 'Mestre', 'Cria a sessão e cuida da mesa', 'mestre'),
          cartao('player', 'Player', 'Entra com o código do mestre', 'player')),
        h('div', { class: 'cm-faixa', text: 'Sem sessão' }),
        h('div', { class: 'cm-esc-lista' }, linha('cm-fichas-op', '03', 'Fichas', 'Suas fichas guardadas, fora das sessões', () => irFichas(true))),
        cont ? h('div', { class: 'cm-esc-cont' }, h('div', { class: 'cm-faixa', text: 'Última sessão' }), h('div', { class: 'cm-esc-lista' }, cont)) : null),
      h('aside', { class: 'cm-esc-lado', 'aria-label': 'Suas sessões' }, ladoSessoes()));
  }
  // painel da direita (PC): as sessões em que a pessoa está, pra entrar direto
  function ladoSessoes() {
    const lista = S.me ? minhasSessoes() : [];
    const carregando = !S.carregou.has('lob:minhas') && !S.carregou.has('lob:meus');
    return h('div', { class: 'cm-lado-sessoes' }, h('div', { class: 'cm-faixa' }, 'Suas sessões', h('span', { class: 'cm-sf-conta', text: String(lista.length).padStart(2, '0') })),
      h('div', { class: 'cm-esc-lista' }, lista.length ? lista.slice(0, 6).map((x) => h('button', { type: 'button', class: 'cm-esc-op cm-ss-op', onclick: () => entrarComo(x.p, x.gm, x.sid, x.dados) },
        h('b', { class: 'cm-esc-n cm-ss-tag', 'aria-hidden': 'true', text: x.p === 'mestre' ? 'GM' : 'PJ' }),
        h('span', { class: 'cm-esc-txt' }, h('span', { class: 'sk-esc-tit', text: x.nome }), h('span', { class: 'cm-esc-sub', text: x.p === 'mestre' ? 'como Mestre' : 'como Player' })),
        h('span', { class: 'cm-esc-seta', 'aria-hidden': 'true' }, icone('proximo'))))
        : h('div', { class: 'cm-sf-vazio', text: carregando ? 'Carregando…' : 'Nenhuma sessão ainda. Entre como Mestre pra criar uma ou como Player com o código do mestre.' })));
  }

  // ----- MESTRE -----
  function telaMestre() {
    const out = [h('div', { class: 'cm-h' }, h('h2', { text: 'Suas sessões' }), !S.lob.criando && S.escreve ? btn('＋ Nova sessão', () => { S.lob.criando = true; atualizarLobby(); }, 'cm-mini cm-pri') : null)];
    if (S.lob.criando) out.push(formSessao());
    const ss = S.lob.minhas;
    if (!S.carregou.has('lob:minhas')) out.push(h('div', { class: 'cm-vazio', text: 'Carregando…' }));
    else if (!ss.length) { if (!S.lob.criando) out.push(h('div', { class: 'cm-vazio', text: 'Nenhuma sessão ainda.' })); }
    else out.push(h('div', { class: 'cm-lista' }, ss.map(cartaoSessaoMestre)));
    return out;
  }
  function cartaoSessaoMestre(s) {
    const ps = pendentesDe(s);
    const pend = ps.filter((x) => x.estado === 'pendente').length;
    const ocup = ocupadas(s, S.lob.membrosDe[s.id], S.lob.pedidosTodos);
    const venc = s.codigoExpira && s.codigoExpira < agora();
    return h('div', { class: 'cm-sessao' + (s.encerrada ? ' cm-off' : '') },
      h('div', { class: 'cm-sessao-info' },
        h('b', { class: 'cm-sessao-nome', text: s.nome }),
        h('span', { class: 'cm-sub' }, tagSistema(s), s.encerrada ? 'Encerrada' : `${ocup}/${s.limite} jogadores`, pend ? h('span', { class: 'cm-n', text: pend }) : null, pend ? ` pedido${pend === 1 ? '' : 's'}` : null, !s.encerrada && venc ? h('span', { class: 'cm-err', text: ' · código vencido' }) : null)),
      !s.encerrada ? h('span', { class: 'cm-codigo' + (venc ? ' venc' : '') }, h('span', { text: codigoDe(s) || '…' })) : null,
      h('div', { class: 'cm-row' }, btn('Gerenciar', () => { S.lob.ger = s.id; atualizarLobby(); corpo.scrollTop = 0; }, 'cm-mini'), !s.encerrada ? btn('Abrir sala', () => entrarSala(s.gm, s.id, s), 'cm-mini cm-pri') : null));
  }
  function formSessao(s) {
    s = s || {};
    const nomeI = h('input', { class: 'cm-in', value: s.nome || '', maxlength: 60, placeholder: 'Ex.: Noites de Cromo' });
    const desc = h('textarea', { class: 'cm-ta', maxlength: 1500, placeholder: 'Do que se trata a campanha, tom, horário da mesa…' }); desc.value = s.descricao || '';
    const lim = h('input', { class: 'cm-in', type: 'number', min: 1, max: 20, value: s.limite || 5 });
    const apr = h('select', { class: 'cm-sel' }, h('option', { value: 'manual', text: 'Eu aprovo cada pedido' }), h('option', { value: 'automatica', text: 'Entra direto com o código' })); apr.value = s.aprovacao || 'manual';
    const val = h('select', { class: 'cm-sel' }, [[1, '1 dia'], [7, '7 dias'], [30, '30 dias'], [0, 'Sem validade']].map(([v, t]) => h('option', { value: v, text: t }))); val.value = String(s.validadeDias != null ? s.validadeDias : 7);
    const ex = SISTEMA.recursos.exemplo ? h('input', { type: 'checkbox' }) : null; // a cidade de exemplo é do Cyberpunk RED
    const lbl = (t, e) => h('label', { class: 'cm-lbl' }, t, e);
    const st = h('span', { class: 'cm-sub' });
    const salvarB = btn(s.id ? 'Salvar' : 'Criar sessão', async () => {
      const nm = nomeI.value.trim(); if (!nm) { nomeI.focus(); return; }
      const limite = Math.max(1, Math.min(20, +lim.value || 5));
      salvarB.disabled = true; st.textContent = 'Salvando…';
      const ok = await salvar(async () => {
        if (s.id) {
          await sessRef(S.me, s.id).update({ nome: nm, descricao: desc.value.trim(), limite, aprovacao: apr.value, validadeDias: +val.value, ts: agora() });
          return;
        }
        const ref = S.db.collection(`mestres/${S.me}/sessoes`).doc();
        const { codigoId } = await criarConvite(ref.id);
        await ref.set({ nome: nm, descricao: desc.value.trim(), limite, aprovacao: apr.value, validadeDias: +val.value, codigoId, codigoExpira: expiraEm(+val.value), encerrada: false, gm: S.me, sistema: SISTEMA.id, criada: agora(), ts: agora() });
        await S.db.doc('sessoes/' + ref.id).set({ gm: S.me, ts: agora() });
        if (ex && ex.checked) await criarExemplo(ref.id);
        S.lob.ger = ref.id;
      });
      salvarB.disabled = false; st.textContent = '';
      if (ok) { S.lob.criando = false; S.lob.editando = false; toast('Sessão', s.id ? 'Salvo.' : 'Sessão criada.'); atualizarLobby(); }
    }, 'cm-pri');
    return h('div', { class: 'cm-caixa' }, h('div', { class: 'cm-faixa', text: s.id ? 'Editar sessão' : 'Nova sessão' }),
      lbl('Nome da campanha', nomeI), lbl('Descrição', desc),
      h('div', { class: 'cm-grid', style: 'grid-template-columns:repeat(auto-fill,minmax(180px,1fr))' }, lbl('Limite de jogadores', lim), lbl('Entrada', apr), lbl('Validade do código', val)),
      !s.id && ex ? h('label', { class: 'cm-row cm-check' }, ex, 'Incluir cidade de exemplo') : null,
      h('div', { class: 'cm-row' }, salvarB, st, h('span', { style: 'flex:1' }), btn('Cancelar', () => { S.lob.criando = false; S.lob.editando = false; atualizarLobby(); }, 'cm-mini')));
  }
  function painelSessao() {
    const s = S.lob.minhas.find((x) => x.id === S.lob.ger);
    if (!s) { S.lob.ger = null; return telaMestre(); }
    const ps = pendentesDe(s);
    const ocup = ocupadas(s, S.lob.membrosDe[s.id], S.lob.pedidosTodos);
    const lotada = ocup >= s.limite;
    const venc = s.codigoExpira && s.codigoExpira < agora();
    const out = [h('div', { class: 'cm-row' }, btn('← Suas sessões', () => { S.lob.ger = null; S.lob.editando = false; atualizarLobby(); }, 'cm-mini')),
      h('div', { class: 'cm-h' }, h('h2', { text: s.nome }), tagSistema(s), s.encerrada ? h('span', { class: 'cm-tag', text: 'Encerrada' }) : null, !s.encerrada ? btn('Abrir sala', () => entrarSala(S.me, s.id, s), 'cm-mini cm-pri') : null)];
    if (s.descricao) out.push(h('div', { class: 'cm-txt', text: s.descricao }));
    // convite
    if (!s.encerrada) out.push(h('div', { class: 'cm-caixa' }, h('div', { class: 'cm-faixa', text: 'Código de convite' }),
      h('div', { class: 'cm-codigo grande' + (venc ? ' venc' : '') }, h('span', { text: codigoDe(s) || '…' })),
      h('div', { class: 'cm-meta' }, s.codigoExpira ? (venc ? h('span', { class: 'cm-err', text: 'Vencido' }) : h('span', { text: `Vale até ${new Date(s.codigoExpira).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` })) : h('span', { text: 'Sem validade' }), h('span', { text: '·' }), h('span', { text: s.aprovacao === 'automatica' ? 'Entra direto' : 'Você aprova cada pedido' })),
      h('div', { class: 'cm-row' }, btn('Copiar código', () => copiar(codigoDe(s), 'Código copiado.'), 'cm-mini cm-pri', !codigoDe(s)), btn('Compartilhar', () => compartilhar(s), 'cm-mini', !codigoDe(s)),
        btn('Renovar código', async () => {
          if (!(await confirmar('Gerar um código novo? O atual para de valer pra novas entradas (quem já está na sessão continua).', 'Renovar'))) return;
          await salvar(async () => { toast('Convite', `Código novo: ${await trocarCodigo(s)}`); });
        }, 'cm-mini'))));
    // jogadores
    const pend = ps.filter((x) => x.estado === 'pendente');
    const dentro = ps.filter((x) => x.estado === 'ok');
    const fora = ps.filter((x) => x.estado === 'removido' || x.estado === 'recusado');
    const linha = (x, ...acoes) => h('div', { class: 'cm-jog' }, avatarDe(x.uid), h('div', { style: 'flex:1;min-width:0;display:flex;flex-direction:column' }, spanNome(x.uid), h('span', { class: 'cm-sub', text: (S.d.perfis[x.uid] && S.d.perfis[x.uid].personagem) || (x.it ? `pediu ${quando(x.it.ts)}` : '') })), ...acoes);
    // removido ou recusado: depois de gravar, o servidor da sala fecha as conexões dessa pessoa na hora
    const marca = async (x, estado) => {
      const ok = await salvar(() => membroRef(S.me, s.id, x.uid).set({ estado, ts: agora() }));
      if (ok && (estado === 'removido' || estado === 'recusado')) salaAoVivo.expulsar(s.id, x.uid);
      return ok;
    };
    if (pend.length) out.push(h('div', { class: 'cm-caixa' }, h('div', { class: 'cm-faixa', text: `Pedidos de entrada (${pend.length})` }),
      lotada ? h('div', { class: 'cm-err', text: `Lotada (${ocup}/${s.limite}). Aumente o limite ou remova alguém.` }) : null,
      pend.map((x) => linha(x, btn('Aprovar', () => marca(x, 'aprovado'), 'cm-mini cm-pri', lotada), btn('Recusar', () => marca(x, 'recusado'), 'cm-mini cm-perigo')))));
    out.push(h('div', { class: 'cm-caixa' }, h('div', { class: 'cm-faixa', text: `Jogadores ${ocup}/${s.limite}` }),
      dentro.length ? dentro.map((x) => linha(x, btn('Remover', async () => { if (await confirmar(`Remover ${nome(x.uid)} da sessão?`, 'Remover')) marca(x, 'removido'); }, 'cm-mini cm-perigo'))) : h('div', { class: 'cm-sub', text: 'Ninguém entrou ainda.' }),
      fora.length ? [h('div', { class: 'cm-divisa', text: 'Removidos e recusados' }), ...fora.map((x) => linha(x, h('span', { class: 'cm-tag', text: x.estado === 'removido' ? 'Removido' : 'Recusado' }), btn('Readmitir', () => marca(x, 'aprovado'), 'cm-mini', lotada)))] : null));
    // dados da sessão
    out.push(S.lob.editando ? formSessao(s) : h('div', { class: 'cm-caixa' }, h('div', { class: 'cm-faixa', text: 'Configuração' }),
      h('div', { class: 'cm-campos' },
        h('div', { class: 'cm-campo' }, h('small', { text: 'Limite' }), h('b', { text: `${s.limite} jogador${s.limite === 1 ? '' : 'es'}` })),
        h('div', { class: 'cm-campo' }, h('small', { text: 'Entrada' }), h('b', { text: s.aprovacao === 'automatica' ? 'Direta' : 'Com aprovação' })),
        h('div', { class: 'cm-campo' }, h('small', { text: 'Código vale' }), h('b', { text: s.validadeDias ? `${s.validadeDias} dia${s.validadeDias === 1 ? '' : 's'}` : 'Sempre' }))),
      h('div', { class: 'cm-row' }, btn('Editar', () => { S.lob.editando = true; atualizarLobby(); }, 'cm-mini'))));
    out.push(h('div', { class: 'cm-row', style: 'justify-content:flex-end' }, s.encerrada
      ? btn('Reabrir sessão', () => salvar(() => trocarCodigo(s, { encerrada: false })), 'cm-mini')
      : btn('Encerrar sessão', async () => {
        if (!(await confirmar(`Encerrar “${s.nome}”? Os jogadores saem da sala e o código para de valer. Dá pra reabrir depois.`, 'Encerrar'))) return;
        await salvar(async () => { await sessRef(S.me, s.id).update({ encerrada: true, ts: agora() }); const c = codigoDe(s); if (c) try { await S.db.doc('convites/' + c).delete(); } catch { /* ok */ } });
      }, 'cm-mini cm-perigo')));
    return out;
  }

  // ----- PLAYER -----
  function telaPlayer() {
    const out = [h('div', { class: 'cm-h' }, h('h2', { text: 'Entrar numa sessão' }))];
    const inp = h('input', { class: 'cm-in cm-in-codigo', placeholder: 'XXXX-XXXX', maxlength: 12, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Código da sessão', value: (S.lob.busca && S.lob.busca.codigo) || '' });
    inp.addEventListener('input', () => { const p = inp.selectionStart; inp.value = inp.value.toUpperCase(); inp.setSelectionRange(p, p); });
    const ir = btn('Buscar sessão', () => buscarCodigo(inp.value), 'cm-pri');
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ir.click(); });
    out.push(h('div', { class: 'cm-caixa' }, h('div', { class: 'cm-faixa', text: 'Código do mestre' }),
      h('div', { class: 'cm-row', style: 'flex-wrap:nowrap' }, inp, ir), S.lob.busca && S.lob.busca.msg ? h('div', { class: S.lob.busca.erro ? 'cm-err' : 'cm-sub', role: 'status', text: S.lob.busca.msg }) : null));
    if (S.lob.busca && S.lob.busca.sess) out.push(cartaoEncontrada(S.lob.busca));
    const minhas = Object.entries(S.lob.meusPedidos).filter(([, it]) => it && !it.cancelado);
    if (!S.carregou.has('lob:meus')) out.push(h('div', { class: 'cm-vazio', text: 'Carregando…' }));
    else if (minhas.length) out.push(h('div', { class: 'cm-faixa', text: 'Minhas sessões' }), h('div', { class: 'cm-lista' }, minhas.map(([sid, it]) => {
      const ss = S.lob.sessDe[sid];
      const st = ss === undefined ? 'carregando' : acesso(ss, S.lob.meuMembro[sid], it);
      return h('div', { class: 'cm-sessao' + (st === 'ok' ? '' : ' cm-off') },
        h('div', { class: 'cm-sessao-info' }, h('b', { class: 'cm-sessao-nome', text: (ss && ss.nome) || it.nome || 'Sessão' }),
          h('span', { class: 'cm-sub' }, tagSistema(ss), st === 'carregando' ? '…' : ESTADO_TXT[st], ' · mestre ', spanNome(it.gm))),
        h('div', { class: 'cm-row' }, st === 'ok' ? btn('Entrar na sala', () => entrarSala(it.gm, sid, ss), 'cm-mini cm-pri') : null,
          btn(st === 'pendente' ? 'Cancelar pedido' : 'Tirar', () => cancelarPedido(sid), 'cm-mini')));
    })));
    return out;
  }
  async function buscarCodigo(txt) {
    const codigo = limparCodigo(txt);
    const fim = (msg, erro = true, extra = {}) => { S.lob.busca = { codigo, msg, erro, ...extra }; atualizarLobby(); };
    if (!codigoValido(codigo)) return fim('Código inválido. São 8 letras e números, tipo ABCD-2345.');
    S.lob.busca = { codigo, msg: 'Procurando…', erro: false }; atualizarLobby();
    try {
      const cv = await S.db.doc('convites/' + codigo).get();
      if (!cv.exists) return fim('Nenhuma sessão com esse código. Confira com o mestre: ele pode ter renovado ou encerrado.');
      const { gm, sid, codigoId } = cv.data() || {};
      if (!gm || !sid) return fim('Esse convite está quebrado. Peça um código novo ao mestre.');
      const ss = await sessRef(gm, sid).get();
      if (!ss.exists) return fim('A sessão desse código não existe mais.');
      const sess = { ...ss.data(), id: sid, gm };
      if (sess.codigo ? sess.codigo !== codigo : !sess.codigoId || sess.codigoId !== codigoId) return fim('Esse código foi trocado pelo mestre. Peça o novo.');
      if (sess.encerrada) return fim('Essa sessão foi encerrada.');
      if (sess.codigoExpira && sess.codigoExpira < agora()) return fim('Esse código expirou. Peça ao mestre pra renovar.');
      if (gm === S.me) return fim('Essa sessão é sua: entre por Mestre.', true);
      const [mem, ped] = await Promise.all([sessRef(gm, sid).collection('membros').get(), sessRef(gm, sid).collection('pedidos').get()]);
      const membros = Object.fromEntries(mem.docs.map((d) => [d.id, d.data()]));
      const pedidos = Object.fromEntries(ped.docs.map((d) => [d.id, { itens: { [sid]: d.data() } }]));
      const ocup = ocupadas(sess, membros, pedidos);
      fim('', false, { sess, ocup, meuMembro: membros[S.me] || null });
    } catch (e) { fim('Não deu pra validar agora. Confira a conexão e tente de novo.'); }
  }
  function cartaoEncontrada(b) {
    const s = b.sess, it = S.lob.meusPedidos[s.id];
    const st = acesso(s, S.lob.meuMembro[s.id] !== undefined ? S.lob.meuMembro[s.id] : b.meuMembro, it);
    const lotada = b.ocup >= s.limite && st !== 'ok';
    const acao = st === 'ok' ? btn('Entrar na sala', () => entrarSala(s.gm, s.id, s), 'cm-pri')
      : st === 'pendente' ? h('div', { class: 'cm-sub', text: 'Pedido enviado. Aparece um aviso quando o mestre aprovar.' })
      : st === 'removido' || st === 'recusado' ? h('div', { class: 'cm-err', text: ESTADO_TXT[st] + ' nesta sessão.' })
      : lotada ? h('div', { class: 'cm-err', text: `Sessão lotada (${b.ocup}/${s.limite}).` })
      : btn(s.aprovacao === 'automatica' ? 'Confirmar entrada' : 'Solicitar entrada', () => pedirEntrada(s, b.codigo), 'cm-pri');
    return h('div', { class: 'cm-caixa cm-entra' }, h('div', { class: 'cm-faixa', text: 'Sessão encontrada' }),
      h('div', { class: 'cm-sessao-nome cm-nome', text: s.nome }),
      deOutroSistema(s) ? h('div', { class: 'cm-aviso', text: `Essa sessão é de ${SISTEMAS[sistemaDe(s)].nome}. Ao entrar, o Sketcher abre o ${SISTEMAS[sistemaDe(s)].nome} (a sua ficha de ${SISTEMA.nome} continua guardada).` }) : null,
      h('div', { class: 'cm-meta' }, h('span', null, tagSistema(s), 'Mestre ', spanNome(s.gm)), h('span', { text: `${b.ocup}/${s.limite} jogadores` }), h('span', { text: s.aprovacao === 'automatica' ? 'entrada direta' : 'o mestre aprova' })),
      s.descricao ? h('div', { class: 'cm-txt', text: s.descricao }) : null, acao);
  }
  async function pedirEntrada(sess, codigo) {
    const atual = { ...S.lob.meusPedidos };
    const it = atual[sess.id] = { gm: sess.gm, codigo, nome: sess.nome, ts: agora() };
    if (!sess.codigo) it.codigoId = sess.codigoId;
    const minha = S.db.doc('pedidos/' + S.me), antes = { ...S.lob.meusPedidos };
    const ok = await salvar(async () => {
      if (!it.codigoId) { await espelhar(sess.gm, sess.id, it); await minha.set({ itens: atual, ts: agora() }); return; } // sessão antiga
      // a lista particular vai primeiro: é nela que as regras conferem o código. Recusado, a lista volta como estava
      await minha.set({ itens: atual, ts: agora() });
      try { await espelhar(sess.gm, sess.id, it); } catch (e) { try { await minha.set({ itens: antes, ts: agora() }); } catch { /* segue */ } throw e; }
    });
    if (!ok) return;
    S.lob.meusPedidos = atual;
    if (acesso(sess, null, atual[sess.id]) === 'ok') { toast('Sessão', 'Entrada liberada.'); entrarSala(sess.gm, sess.id, sess); }
    else { toast('Sessão', 'Pedido enviado ao mestre.'); atualizarLobby(); }
  }
  async function cancelarPedido(sid) {
    if (!(await confirmar('Tirar essa sessão da sua lista?', 'Tirar'))) return;
    const atual = { ...S.lob.meusPedidos };
    if (atual[sid]) atual[sid] = { ...atual[sid], cancelado: true, ts: agora() };
    if (await salvar(async () => { if (atual[sid] && atual[sid].gm) { try { await espelhar(atual[sid].gm, sid, atual[sid]); } catch { /* sessão apagada */ } } await S.db.doc('pedidos/' + S.me).set({ itens: atual, ts: agora() }); })) { S.lob.meusPedidos = atual; atualizarLobby(); }
  }

  // ----- PÁGINA FICHAS: as cópias guardadas neste aparelho (fichas-guardadas.js), fora das sessões e sem precisar de conta -----
  // A última ficha mexida é a capa; as outras vêm embaixo e, no fim, de onde trazer mais uma.
  // Segurar uma ficha (dedo ou mouse) marca ela, que muda de cor. Com alguma marcada, um toque marca ou desmarca as
  // outras e a barra de ações entra no lugar do título "Outras fichas". Pelo teclado, "Marcar" está no menu ⋮ de cada uma.
  const FX = { marc: new Set(), menu: null, seg: null, engolir: false, toque: false, tMsg: 0 };
  const FX_SEGURAR = 450, FX_FOLGA = 10; // quanto tempo segura (ms) e quanto o dedo pode tremer (px) sem virar rolagem
  const B = () => window.__backup;
  function irFichas(sim) { if (sim) { sairGuardada(true); fecharRapida(false); } FX.marc.clear(); FX.menu = null; S.lob.fichas = !!sim; S.lob.fxMsg = ''; if (sim) liberarFicha(); pintarTopo(); atualizarLobby(); corpo.scrollTop = 0; }
  // recado do que aconteceu, preso embaixo da tela; some sozinho
  function avisoFx(t) {
    S.lob.fxMsg = t || '';
    const st = corpo.querySelector('.cm-fx-status'); if (st) st.textContent = S.lob.fxMsg;
    clearTimeout(FX.tMsg);
    if (t) FX.tMsg = setTimeout(() => avisoFx(''), 9000);
  }
  const refazerFx = (t) => { avisoFx(t); atualizarLobby(); };
  const tentaFx = (fn) => { try { return fn(); } catch (e) { avisoFx(e.message); return null; } };
  const nomeFx = (x) => B().nomeDaFicha(x.dados) || 'Sem nome';
  const quandoFx = (x) => { const d = new Date(x.salvoEm); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
  const papelFx = (x) => [x.sistema !== SISTEMA.id ? SISTEMAS[x.sistema].nome : '', [x.dados.PAPEL, x.dados.NIVEL].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  // a mais nova primeiro
  const novasPrimeiroFx = (l) => l.slice().sort((a, b) => String(b.salvoEm || '').localeCompare(String(a.salvoEm || '')));
  const listaFx = () => novasPrimeiroFx(fichasGuardadas());
  const contaFx = (n) => `${n} ficha${n === 1 ? '' : 's'}`;
  // "Suas fichas" no menu da conta (destaque.js): a última que a pessoa mexeu e quantas tem. Só olha, não cria a lista
  function resumoFx() {
    const l = novasPrimeiroFx(fxLer() || fxDoAparelho());
    return l.length ? { nome: nomeFx(l[0]), sub: `Última mexida. Você tem ${contaFx(l.length).replace(' ', '\u00a0')}` }
      : { nome: 'Nenhuma ainda', sub: 'Dá pra criar uma sem sessão' };
  }

  // ----- o que dá pra fazer com uma ficha ou com as marcadas -----
  // fichas com o mesmo nome no mesmo pedido: da segunda em diante o arquivo ganha um número, senão uma ficaria por cima da outra
  function arquivosFx(xs) {
    const usados = {};
    return xs.map((x) => {
      const nome = B().nomeArquivo(x.sistema, x.dados, 'ficha'), n = usados[nome] = (usados[nome] || 0) + 1;
      return [n > 1 ? B().nomeArquivo(x.sistema, x.dados, 'ficha-' + n) : nome, B().backupSoFicha(x.dados, x.sistema)];
    });
  }
  async function baixarFx(xs) {
    for (const [i, a] of arquivosFx(xs).entries()) {
      if (i) await new Promise((ok) => setTimeout(ok, 250)); // o navegador engole downloads disparados juntos
      B().baixarArquivo(...a);
    }
    avisoFx(xs.length === 1 ? `Arquivo de ${nomeFx(xs[0])} baixado.` : `${xs.length} arquivos baixados.`);
  }
  async function driveFx(xs) {
    let n = 0;
    for (const a of arquivosFx(xs)) {
      if (!(await B().enviarProDrive(...a, avisoFx))) break; // desistiu ou deu erro: o motivo já está no recado
      n++;
    }
    if (xs.length === 1) return;
    if (n === xs.length) avisoFx(`${n} fichas salvas no seu Google Drive, na pasta Sketcher.`);
    else if (n) avisoFx([S.lob.fxMsg, `Só ${n} de ${xs.length} fichas foram salvas no Drive.`].filter(Boolean).join(' '));
  }
  async function apagarFx(xs) {
    const quais = xs.slice(0, 6).map((x) => `${nomeFx(x)} (${quandoFx(x)})`), resto = xs.length - quais.length;
    const msg = xs.length === 1 ? `Apagar a ficha guardada “${nomeFx(xs[0])}”? A ficha das suas sessões não muda.`
      : `Apagar ${xs.length} fichas guardadas? ${resto ? quais.join(', ') + ` e mais ${resto}` : quais.slice(0, -1).join(', ') + ' e ' + quais[quais.length - 1]}. A ficha das suas sessões não muda.`;
    if (!(await confirmar(msg, xs.length === 1 ? 'Apagar' : `Apagar ${xs.length}`, 'Cancelar'))) return;
    if (!tentaFx(() => { fxApagar(...xs.map((x) => x.id)); return true; })) return;
    xs.forEach((x) => FX.marc.delete(x.id));
    refazerFx(xs.length === 1 ? `${nomeFx(xs[0])} saiu da lista.` : `${xs.length} fichas saíram da lista.`);
  }
  async function usarFx(x) {
    let n = null;
    try { n = await usarNasSessoes(x); } catch (e) { avisoFx(e.message); return; }
    if (n) { FX.marc.clear(); refazerFx(`${n} agora é sua ficha nas sessões.`); }
  }

  // ----- marcar -----
  function marcarFx(id) {
    if (!FX.marc.delete(id)) FX.marc.add(id);
    pintarMarcasFx(id);
  }
  // muda só as cores e a barra (sem refazer a página: o dedo ainda está em cima da ficha)
  function pintarMarcasFx(ref) {
    const raiz = corpo.querySelector('.cm-fx'); if (!raiz) return;
    const fichas = [...raiz.querySelectorAll('[data-fx]')], alvo = fichas.find((e) => e.dataset.fx === ref);
    const antes = alvo ? alvo.getBoundingClientRect().top : 0;
    const vaga = raiz.querySelector('.cm-fx-vaga'), foco = vaga.contains(document.activeElement);
    for (const e of fichas) {
      const sim = FX.marc.has(e.dataset.fx), abre = e.querySelector('.cm-fx-abre');
      e.classList.toggle('cm-fx-on', sim);
      if (abre) { if (FX.marc.size) abre.setAttribute('aria-pressed', String(sim)); else abre.removeAttribute('aria-pressed'); }
    }
    rc(vaga, conteudoVagaFx(listaFx()));
    // a barra é mais alta que o título: a ficha que a pessoa está segurando não pode fugir do dedo
    if (alvo) corpo.scrollTop += alvo.getBoundingClientRect().top - antes;
    if (foco && !vaga.contains(document.activeElement)) { const b = vaga.querySelector('.cm-fx-desmarcar, .cm-fx-todas') || raiz.querySelector('.cm-fx-pts'); if (b) b.focus({ preventScroll: true }); }
    const n = FX.marc.size;
    raiz.querySelector('.cm-fx-fala').textContent = n ? `${contaFx(n)} marcada${n === 1 ? '' : 's'}` : 'Nenhuma ficha marcada';
  }
  const desmarcarFx = () => { FX.marc.clear(); pintarMarcasFx(); };
  const todasFx = () => h('button', { type: 'button', class: 'cm-fx-todas', text: 'Marcar todas', onclick: () => { listaFx().forEach((x) => FX.marc.add(x.id)); pintarMarcasFx(); } });
  // no lugar do título: a barra de ações das marcadas
  function conteudoVagaFx(lista) {
    const xs = lista.filter((x) => FX.marc.has(x.id)), um = xs.length === 1 ? xs[0] : null;
    if (!xs.length) return lista.length > 1 ? [faixaFx('Outras fichas', lista.length - 1, [h('small', { class: 'cm-fx-dica', text: 'Segure pra marcar' }), todasFx()])] : [];
    return [h('div', { class: 'cm-fx-barra', role: 'group', 'aria-label': 'Fichas marcadas' },
      h('span', { class: 'cm-fx-quais' }, um ? [h('b', { text: nomeFx(um) }), ' ', h('span', { text: quandoFx(um) })] : [h('b', { text: contaFx(xs.length) }), ' marcadas']),
      um ? btn('Abrir', () => abrirGuardada(um.id), 'cm-pri') : null,
      um ? btn('Usar nas sessões', () => usarFx(um)) : null,
      btn('Baixar', () => baixarFx(xs)),
      prepararDrive(btn('Salvar no Drive', () => driveFx(xs))),
      btn('Apagar', () => apagarFx(xs)),
      xs.length < lista.length ? todasFx() : null,
      h('button', { type: 'button', class: 'cm-fx-desmarcar', onclick: desmarcarFx, text: 'Desmarcar' }))];
  }

  // ----- segurar: vale pra dedo, caneta e botão esquerdo do mouse -----
  const soltarFx = () => { if (FX.seg) { clearTimeout(FX.seg.t); FX.seg = null; } };
  corpo.addEventListener('scroll', soltarFx, { passive: true }); // rolou: não era pra marcar
  function ouvirSegurar(raiz) {
    raiz.addEventListener('pointerdown', (e) => {
      soltarFx(); // um segundo dedo (zoom de pinça) também cancela
      FX.engolir = false; FX.toque = e.pointerType !== 'mouse';
      const f = e.target.closest('[data-fx]'), b = e.target.closest('button, .cm-fx-menu');
      if (!f || !e.isPrimary || e.button || (b && !b.classList.contains('cm-fx-abre'))) return;
      const id = f.dataset.fx;
      FX.seg = { x: e.clientX, y: e.clientY, t: setTimeout(() => { FX.seg = null; FX.engolir = true; fecharMenuFx(); marcarFx(id); }, FX_SEGURAR) };
    });
    raiz.addEventListener('pointermove', (e) => { if (FX.seg && Math.hypot(e.clientX - FX.seg.x, e.clientY - FX.seg.y) > FX_FOLGA) soltarFx(); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) raiz.addEventListener(ev, soltarFx);
    // o clique que vem ao soltar já foi usado pra marcar (o do teclado, detail 0, passa sempre)
    raiz.addEventListener('click', (e) => { if (FX.engolir && e.detail) { FX.engolir = false; e.stopPropagation(); e.preventDefault(); } }, true);
    // segurar o dedo não abre o menu do navegador; o botão direito do mouse continua abrindo
    raiz.addEventListener('contextmenu', (e) => { if (FX.toque && e.target.closest('[data-fx]')) e.preventDefault(); });
    raiz.addEventListener('dragstart', (e) => e.preventDefault());
  }

  // ----- menu ⋮ de cada ficha -----
  function fecharMenuFx(focar) {
    const m = corpo.querySelector('.cm-fx-menu'); FX.menu = null;
    if (!m) return false;
    const b = m.parentNode.querySelector('.cm-fx-pts'); m.remove();
    b.setAttribute('aria-expanded', 'false'); if (focar) b.focus();
    return true;
  }
  function abrirMenuFx(x, capa, bt) {
    fecharMenuFx(); FX.menu = x.id;
    const item = (t, fn, cls = '') => h('button', { type: 'button', class: cls, text: t, onclick: () => { fecharMenuFx(true); fn(); } });
    const m = h('div', { class: 'cm-fx-menu', role: 'group', 'aria-label': `Ações de ${nomeFx(x)}` },
      h('p', null, h('b', { text: nomeFx(x) }), ' ' + quandoFx(x)),
      capa ? null : [item('Abrir', () => abrirGuardada(x.id)), item('Usar nas sessões', () => usarFx(x))],
      item('Baixar', () => baixarFx([x])),
      prepararDrive(item('Salvar no Drive', () => driveFx([x]))),
      item(FX.marc.has(x.id) ? 'Desmarcar' : 'Marcar', () => marcarFx(x.id)),
      item('Apagar', () => apagarFx([x]), 'cm-fx-sep'));
    bt.after(m); bt.setAttribute('aria-expanded', 'true');
    if (!capa && m.getBoundingClientRect().bottom > corpo.getBoundingClientRect().bottom) {
      m.classList.add('cm-fx-cima');
      if (m.getBoundingClientRect().top < corpo.getBoundingClientRect().top) { m.classList.remove('cm-fx-cima'); m.scrollIntoView({ block: 'nearest' }); } // tela baixa: desce até caber
    }
    m.querySelector('button').focus({ preventScroll: true });
  }
  const pontosFx = (x, capa) => {
    const b = h('button', { type: 'button', class: 'cm-fx-pts', 'aria-label': `Mais ações de ${nomeFx(x)}`, 'aria-expanded': 'false', onclick: () => { if (FX.menu === x.id) fecharMenuFx(true); else abrirMenuFx(x, capa, b); } }, h('i'), h('i'), h('i'));
    return h('span', { class: 'cm-fx-mais' }, b);
  };
  document.addEventListener('pointerdown', (e) => { if (FX.menu && !e.target.closest('.cm-fx-mais')) fecharMenuFx(); });
  aoEsc(58, () => fecharMenuFx(true));
  aoEsc(47, () => { if (!S.aberto || !FX.marc.size || !corpo.querySelector('.cm-fx-barra')) return false; desmarcarFx(); return true; });

  // ----- peças -----
  const fotoFx = (x, cls = '') => {
    const f = x.dados.__img, tem = typeof f === 'string' && f.startsWith('data:image/');
    return h('span', { class: `cm-fx-foto ${cls}${tem ? '' : ' cm-fx-sem'}`, 'aria-hidden': 'true' }, tem ? h('img', { src: f, alt: '', draggable: 'false' }) : h('b', { text: iniciais(nomeFx(x)) }));
  };
  const faixaFx = (t, n, fim) => h('div', { class: 'cm-fx-faixa' }, h('h3', { text: t }), n == null ? null : h('i', { text: String(n).padStart(2, '0') }), fim || null);
  // nome grande na capa: o tamanho cai com o comprimento, pra caber em duas linhas
  const tamanhoFx = (n) => (n.length <= 8 ? 1 : n.length <= 14 && Math.max(...n.split(/\s+/).map((p) => p.length)) <= 12 ? 2 : 3);

  function telaFichas() {
    const lista = listaFx(), ult = lista[0];
    for (const id of FX.marc) if (!lista.some((x) => x.id === id)) FX.marc.delete(id);
    const nova = () => { const x = tentaFx(() => fxAdicionar(SISTEMA.id, {})); if (x) abrirGuardada(x.id); };
    // um arquivo (do aparelho ou do Drive) entra como ficha nova na lista: não troca nada
    const trazer = (texto) => {
      if (texto == null) return;
      let b;
      try { b = B().lerBackup(texto); } catch (e) { avisoFx(e.message); return; }
      if (tentaFx(() => fxAdicionar(b.sistema, b.ficha))) refazerFx(`${B().nomeDaFicha(b.ficha) || 'A ficha'} entrou na lista.`);
    };
    const entrar = h('button', { type: 'button', class: 'cm-fx-volta', onclick: () => irFichas(false) }, icone('voltar'), h('span', { text: S.lob.papel ? 'Sessões' : 'Entrar' }));
    const capa = !ult
      ? h('section', { class: 'cm-fx-capa cm-fx-vazia' }, h('div', { class: 'cm-fx-topo' }, entrar),
        h('div', { class: 'cm-fx-tit' }, h('h2', { class: 'cm-fx-t2', text: 'Sua primeira ficha' }), h('p', { text: 'Começa em branco, sem sessão nenhuma' }),
          h('div', { class: 'cm-fx-acoes' }, btn('＋ Criar ficha', nova, 'cm-pri'))))
      : h('section', { class: 'cm-fx-capa cm-fx-ficha' + (FX.marc.has(ult.id) ? ' cm-fx-on' : ''), 'data-fx': ult.id, onclick: (e) => { if (FX.marc.size && !e.target.closest('button, .cm-fx-menu')) marcarFx(ult.id); } },
        fotoFx(ult), h('div', { class: 'cm-fx-veu' }),
        h('div', { class: 'cm-fx-topo' }, entrar, btn('＋ Criar ficha', nova)),
        h('div', { class: 'cm-fx-tit' }, h('small', { text: `Última que você mexeu, ${quandoFx(ult)}` }), h('h2', { class: 'cm-fx-t' + tamanhoFx(nomeFx(ult)), text: nomeFx(ult) }), h('p', { text: papelFx(ult) }),
          h('div', { class: 'cm-fx-acoes' }, btn('Abrir ficha', () => abrirGuardada(ult.id), 'cm-pri'), btn('Usar nas sessões', () => usarFx(ult)), pontosFx(ult, true))));
    const cartao = (x) => h('article', { class: 'cm-fx-card cm-fx-ficha' + (FX.marc.has(x.id) ? ' cm-fx-on' : ''), 'data-fx': x.id },
      h('button', { type: 'button', class: 'cm-fx-abre', 'aria-pressed': FX.marc.size ? String(FX.marc.has(x.id)) : null, onclick: () => { if (FX.marc.size) marcarFx(x.id); else abrirGuardada(x.id); } },
        fotoFx(x), h('span', { class: 'cm-fx-txt' }, h('b', { text: nomeFx(x) }), papelFx(x) ? h('small', { text: papelFx(x) }) : null, h('small', { text: quandoFx(x) }))),
      pontosFx(x));

    // de onde trazer: a ficha das sessões (a deste aparelho e a de cada sessão como player), um arquivo e o Drive
    const doAparelho = B().montarBackup(SISTEMA.id).ficha, sess = sessoesDePlayer();
    const origem = (tit, sub, acao, fn) => h('button', { type: 'button', class: 'cm-fx-origem', onclick: fn },
      h('span', { class: 'cm-fx-txt' }, h('b', { text: tit }), h('small', { text: sub })), h('em', { text: acao }));
    const origens = [
      fxVazia(doAparelho) ? null : origem(B().nomeDaFicha(doAparelho) || 'Sem nome', 'Sua ficha nas sessões, neste aparelho', 'Copiar',
        () => { if (tentaFx(() => fxAdicionar(SISTEMA.id, doAparelho))) refazerFx('Cópia guardada na lista.'); }),
      ...sess.map((x) => origem(x.nome, 'Sua ficha nesta sessão, como o mestre vê', 'Copiar', async () => {
        avisoFx(`Buscando sua ficha em ${x.nome}…`);
        let n = null;
        try { n = await trazerDaSessao(x); } catch (e) { avisoFx(e && e.message ? e.message : 'Não deu pra buscar a ficha dessa sessão.'); return; }
        if (n) refazerFx(`${n} entrou na lista (cópia de ${x.nome}).`); else avisoFx(`Você ainda não tem ficha em ${x.nome}.`);
      })),
      origem('Arquivo', 'Uma ficha que você baixou antes', 'Carregar', async () => trazer(await B().escolherTexto(avisoFx))),
      prepararDrive(origem('Google Drive', 'Uma ficha salva no seu Drive', 'Carregar', async () => trazer(await B().textoDoDrive(avisoFx)))),
    ].filter(Boolean);
    const semSess = !S.me ? 'Entre na sua conta pra trazer a ficha que está numa sessão.' : !sess.length ? 'Você ainda não joga em nenhuma sessão como player.' : '';

    const raiz = h('div', { class: 'cm-fx' }, capa,
      h('div', { class: 'cm-fx-parte' }, h('div', { class: 'cm-fx-vaga' }, conteudoVagaFx(lista)),
        lista.length > 1 ? h('div', { class: 'cm-fx-grade' }, lista.slice(1).map(cartao)) : null),
      h('div', { class: 'cm-fx-parte' }, faixaFx('Trazer uma ficha', null, semSess ? h('small', { class: 'cm-fx-recado', text: semSess }) : null), h('div', { class: 'cm-fx-origens' }, origens),
        semSess ? h('div', { class: 'cm-sub cm-fx-recado', text: semSess }) : null),
      h('div', { class: 'cm-fx-status', role: 'status', 'aria-live': 'polite', text: S.lob.fxMsg || '' }),
      h('div', { class: 'cm-fx-fala', role: 'status', 'aria-live': 'polite' }));
    ouvirSegurar(raiz);
    FX.menu = null; // a página foi refeita: o menu que estava aberto foi junto
    return raiz;
  }

  // ----- cidade de exemplo pra uma sessão nova -----
  async function criarExemplo(sid) {
    const base = `mestres/${S.me}/sessoes/${sid}/`;
    const t = agora();
    const w = (p, d) => S.db.doc(base + p).set({ ...d, autor: S.me });
    await w('conteudo/mapa', { cidade: 'Porto Sombrio (exemplo)', descricao: 'Cidade de exemplo: uma metrópole portuária dividida em seis distritos, onde corporações mandam de dia e gangues mandam de noite. Edite ou apague à vontade.', ts: t });
    // o mapa da cidade vai direto pro quadro da História (atrás da grade)
    await S.db.doc(`sessoes/${sid}/quadro/ex-mapa`).set({ tipo: 'imagem', img: 'd047cb35c00e6aebc7ce5a6dd96966ae', x: 0, y: 0, w: QW, h: QH, autor: S.me, ts: t });
    const L = [['ex-neon', 'Distrito Neon', 'distrito', '#ff2a6d', 'Bares, clubes e letreiros que nunca apagam.'], ['ex-corp', 'Centro Corporativo', 'distrito', '#05d9e8', 'Torres de vidro, seguranças privados e notícias oficiais.'],
      ['ex-mercado', 'Mercado Underground', 'distrito', '#f2a900', 'Peças, cromo usado e personalizações sem nota fiscal.'], ['ex-resid', 'Distrito Residencial', 'distrito', '#3fae5a', 'Conjuntos apertados e vizinhos que sabem de tudo.'],
      ['ex-sub', 'Submundo Digital', 'distrito', '#9b59cf', 'Servidores piratas, arquivos vazados e enigmas.'], ['ex-ind', 'Zona Industrial', 'distrito', '#e06c1f', 'Fábricas, oficinas e projetos que ninguém devia construir.'],
      ['ex-bar', 'Bar Curto-Circuito', 'local', '#ff2a6d', 'Balcão de metal, música alta e a melhor rede de fofoca do distrito.']];
    for (const [id, nomeL, tipo, cor, descricao] of L) await w('locais/' + id, { nome: nomeL, tipo, cor, descricao, img: null, ts: t });
    await w('npcs/ex-kira', { nome: 'Kira Volt', papel: 'Informante', personalidade: 'Desconfiada, fala rápido, cobra adiantado.', bio: 'Vende informação nos fundos do Bar Curto-Circuito e sabe quem entra e sai do cais.', local: 'ex-bar', img: '1a34a15bc70349e8ef3f881527c06630', oculto: false, ts: t });
    await criarDemos(sid);
    await w('missoes/ex-m1', { titulo: 'Rastrear a carga', tipo: 'comunidade', desc: 'Descubram de onde vem e pra onde vai a carga do Píer 7.', pontos: 5, premio: '', meta: 3, prazo: null, local: 'ex-ind', npc: 'ex-kira', status: 'aberta', ts: t });
    // primeira mensagem do chat da mesa, pra mesa ver onde se conversa
    await S.db.doc(`sessoes/${sid}/chat/ex-oi`).set({ autor: S.me, texto: 'Bem-vindos a Porto Sombrio! Aqui é o chat da mesa: todo mundo da sessão conversa junto.', ts: t });
  }

  async function iniciar() {
    document.body.append(painel, toasts, barraR, abaLado, sinoPainel, contaPainel, marca, legenda);
    { const tb = document.querySelector('.toolbar'); if (tb) { tb.append(barraT); const br = tb.querySelector('.brand'); if (br) br.after(tituloT); } }
    { const lvb = document.getElementById('lvbar'); if (lvb) lvb.insertBefore(contaBtnL, document.getElementById('lvb-sair')); }
    addEventListener('cpr-escuro', () => pintarConta()); // o modo escuro também muda por fora do menu da conta
    caixasSemFicha();
    pintarConta();
    try { S.lob.ultimo = localStorage.getItem(PAPEL_KEY) || null; } catch { S.lob.ultimo = null; }
    S.lob.papel = null;
    dispatchEvent(new Event('cm-papel')); // os livros já mostram o que é do papel da última vez
    abrir();
    // voltando do login: continua no perfil que tinha escolhido
    let pl = null; try { pl = sessionStorage.getItem('cpr-com-poslogin'); sessionStorage.removeItem('cpr-com-poslogin'); } catch { /* ok */ }
    if (pl === 'mestre' || pl === 'player') trocarPapel(pl);
    const c = window.claude;
    if (!c || typeof c.use !== 'function') { S.erro = 'fora'; if (S.aberto) montar(); return; }
    // sem conta neste aparelho: não baixa o Firebase agora; as telas mostram o Entrar (que carrega e recarrega)
    if (window.__fbPrecisa && !(await window.__fbPrecisa)) { S.semConta = true; pintarConta(); if (S.aberto) montar(); return; }
    let db = null, user = null;
    try { [db, user] = await Promise.all([c.use('db'), c.use('user')]); } catch { /* sem db */ }
    if (!db) { S.erro = 'semdb'; if (S.aberto) montar(); return; }
    S.db = db; S.user = user;
    try { S.me = user ? await user.id() : null; } catch { S.me = null; }
    try { const eu = S.me ? await user.me() : null; S.meuNome = (eu && eu.name) || ''; } catch { S.meuNome = ''; }
    pintarConta();
    try { const w = user ? await user.can('data.write') : null; S.escreve = w !== false && !!S.me; } catch { S.escreve = !!S.me; }
    if (!S.me) { if (S.aberto) montar(); return; }
    retomarEntrada(); // veio de outro sistema pra entrar numa sessão deste
    mudou(); // os perfis vêm um por vez (garantirPerfis)
    assinarLobby();
    conferirAcessoMestre();
    if (S.aberto) montar();
    mudou();
  }

  // ---------- menu principal: seção Comunidade ----------
  function ligarMenu() {
    const fichaSec = document.querySelector('#menu [data-fold="fold-ficha"]');
    if (!fichaSec) return;
    const secBtn = h('button', { class: 'm-sec fold', type: 'button', 'data-fold': 'fold-comu', 'aria-expanded': 'true' }, 'Comunidade', h('b', { class: 'cm-n', 'data-n': 'novidades' }), h('span', { class: 'chev', text: '▾' }));
    // Sessões e Perfil ficam no menu da conta (botão do nome, no alto)
    const corpoM = h('div', { class: 'fold-body', id: 'fold-comu' }, SECS.filter(([k]) => k !== 'perfil').map(([k, n]) => h('button', { class: 'm-item cm-go', type: 'button', 'data-sec': k, onclick: () => abrir(k) }, n, k === 'novidades' ? null : h('b', { class: 'cm-n', 'data-n': k }))));
    fichaSec.before(secBtn, corpoM);
    secBtn.addEventListener('click', () => dobrar(secBtn, corpoM, !secBtn.classList.contains('closed'))); // com o glitch (nucleo/dobra.js)
    // contador no botão ☰ da ficha e no ☰ do leitor de livros
    ['#btn-menu', '#lvb-app'].forEach((s) => { const b = document.querySelector(s); if (b) b.append(h('b', { class: 'cm-dot', 'data-total': '' })); });
    // trocar de página da ficha fecha a comunidade
    addEventListener('sk:trocando-pagina', () => fechar());
  }

  // ===================== ACESSO DE MESTRE =====================
  // Criar e abrir sessões como mestre é uma permissão da conta: quem tem acesso tem o documento chaves/{uid},
  // e é ele que o servidor confere (mestreOk() no firestore.rules). Ninguém cria esse documento pelo site:
  // o responsável libera a conta no console do Firebase (docs/FIREBASE.md). Quando vier a compra, quem cria
  // é o servidor do pagamento; o resto do site não muda. Não existe mais senha da equipe.
  // S.lob.acessoMestre: true / false, ou undefined enquanto confere.
  async function conferirAcessoMestre() {
    if (!S.me || !S.db) return;
    // a conta do responsável é mestre sempre, mesmo sem o documento (as regras e o servidor da sala conferem igual)
    const dono = ehDonoDoSite();
    try { const d = dono ? null : await S.db.doc('chaves/' + S.me).get(); S.lob.acessoMestre = dono || !!d.exists; } catch { S.lob.acessoMestre = false; }
    if (S.aberto && noLobby()) atualizarLobby();
  }
  function telaAcessoMestre() {
    const topo = h('div', { class: 'cm-h' }, h('h2', { text: 'Mestre' }), btn('Trocar perfil', () => trocarPapel(null), 'cm-mini'));
    if (S.lob.acessoMestre === undefined) return [topo, h('div', { class: 'cm-vazio', text: 'Conferindo…' })];
    const msg = h('div', { class: 'cm-sub' });
    const conferir = async () => {
      bt.disabled = true; msg.className = 'cm-sub'; msg.textContent = 'Conferindo…';
      S.lob.acessoMestre = undefined; await conferirAcessoMestre();
      if (S.lob.acessoMestre === true) { toast('Mestre', 'Acesso de mestre liberado nesta conta.'); atualizarLobby(); return; }
      toast('Mestre', 'Esta conta ainda não foi liberada.'); atualizarLobby();
    };
    const bt = btn('Já liberaram: conferir de novo', conferir, 'cm-pri');
    const codigo = String(S.me || '');
    return [topo, h('div', { class: 'cm-caixa cm-login cm-acesso' }, h('div', { class: 'cm-faixa', text: 'Acesso de mestre' }),
      h('div', { class: 'cm-txt', text: 'Esta conta ainda não tem acesso de mestre. Com ele você cria e abre sessões. O acesso é liberado pelo responsável pelo Sketcher: mande pra ele o código da sua conta.' }),
      h('div', { class: 'cm-codigo cm-acesso-cod' }, h('span', { text: codigo }), btn('Copiar código', () => copiar(codigo, 'Código da conta copiado.'), 'cm-mini')),
      h('div', { class: 'cm-row' }, bt), msg)];
  }


  // ===================== EXCLUIR CONTA (LGPD, art. 18) =====================
  // Apaga o que é da pessoa no banco e depois a conta do login. Mestre: as sessões dele vão junto, com tudo
  // dentro. Player: a ficha, a conversa, a denúncia e o que ele escreveu nas sessões em que entrou. A ficha e
  // as anotações deste aparelho continuam (não são da conta; o backup e o "Limpar ficha" cuidam delas).
  // Cada passo é "tenta e segue": um documento que já não existe ou sem permissão não trava o resto.
  const COLS_MESTRE = ['conteudo', 'locais', 'npcs', 'pistas', 'missoes', 'reputacao', 'membros', 'livros', 'livrosPartes', 'pedidos'];
  const COLS_SALA = ['mural', 'quadro', 'chat', 'comentarios', 'descobertas', 'aceites', 'fichas', 'alertas', 'ataques', 'denuncias'];
  const COLS_RASCUNHO = ['rascunhos', 'fichasMestre', 'mestreEstado', 'convite'];
  async function apagarColecao(c, filtro) {
    let q = S.db.collection(c); if (filtro) q = q.where(filtro[0], '==', filtro[1]);
    let n = 0;
    try { const s = await q.get(); for (const d of s.docs) { try { await S.db.doc(c + '/' + d.id).delete(); n++; } catch { /* segue */ } } } catch { /* sem a coleção ou sem permissão */ }
    return n;
  }
  const apagarDoc = async (p) => { try { await S.db.doc(p).delete(); } catch { /* segue */ } };
  async function apagarConversa(sid, uid) {
    await apagarColecao(`sessoes/${sid}/conversas/${uid}/msgs`);
    await apagarDoc(`sessoes/${sid}/conversas/${uid}`);
  }
  async function apagarSessaoDoMestre(s) {
    const sid = s.id, me = S.me;
    let codigo = codigoDe(s);
    if (!codigo) try { const c = await conviteRef(sid).get(); codigo = c.exists && c.data().codigo; } catch { /* segue */ }
    await salaAoVivo.apagarSala(sid); // antes do Firestore: o servidor confere lá que a sessão é dele
    for (const c of COLS_SALA) await apagarColecao(`sessoes/${sid}/${c}`);
    try { const cv = await S.db.collection(`sessoes/${sid}/conversas`).get(); for (const d of cv.docs) await apagarConversa(sid, d.id); } catch { /* segue */ }
    for (const c of COLS_MESTRE) await apagarColecao(`mestres/${me}/sessoes/${sid}/${c}`);
    for (const c of COLS_RASCUNHO) await apagarColecao(`data/users/${me}/s-${sid}/${c}`);
    if (codigo) await apagarDoc('convites/' + codigo);
    await apagarDoc('sessoes/' + sid);
    await apagarDoc(`mestres/${me}/sessoes/${sid}`);
  }
  async function apagarRastrosDoPlayer(gm, sid) {
    const me = S.me;
    await salaAoVivo.apagarMeus(sid);
    await apagarDoc(`sessoes/${sid}/fichas/${me}`);
    await apagarDoc(`sessoes/${sid}/denuncias/${me}`);
    await apagarConversa(sid, me);
    for (const c of ['mural', 'quadro', 'chat', 'comentarios', 'descobertas', 'aceites']) await apagarColecao(`sessoes/${sid}/${c}`, ['autor', me]);
    await apagarDoc(`mestres/${gm}/sessoes/${sid}/pedidos/${me}`);
  }
  async function excluirConta() {
    if (!S.me || !window.__cmExcluirConta) return;
    const mestre = (S.lob.minhas || []).length;
    const ok = await confirmar(`Excluir a sua conta do Sketcher? Isso apaga o seu perfil, a sua foto, o que você escreveu nas sessões e a sua conta.${mestre ? `\n\nVocê é mestre de ${mestre} sessão${mestre === 1 ? '' : 'ões'}: elas também serão apagadas, com tudo dentro.` : ''}\n\nNão tem volta. A ficha e as anotações deste aparelho continuam aqui.`, 'Excluir conta');
    if (!ok) return;
    // conta de e-mail confirma com a senha; a do Google, na janela do Google
    const deSenha = window.__cmConta && window.__cmConta.provedor === 'senha';
    let senha = null;
    if (deSenha) { senha = await pedirTexto('Pra confirmar, digite a senha da sua conta.', { tipo: 'password', sim: 'Excluir', auto: 'current-password' }); if (!senha) return; }
    else if (!(await confirmar('Tem certeza? O Google vai pedir pra você confirmar a conta antes.', 'Sim, excluir'))) return;
    try { await window.__cmReautenticar(senha); } catch { toast('Conta', deSenha ? 'A senha não confere. Nada foi apagado.' : 'Não deu pra confirmar a conta. Nada foi apagado.'); return; }
    toast('Conta', 'Apagando os seus dados… não feche a página.');
    const me = S.me, salaAtual = S.sess && !mestreDeVerdade() ? { id: S.sess.id, gm: S.sess.gm } : null;
    await arquivos.apagarMeus(); // imagens e livros enviados ao servidor da sala
    // a ficha para de ir pras sessões antes de apagar (ela se reenvia sozinha quando some do banco)
    if (S.sess) sairSala(); else sairRemota(true);
    S.lob.papel = null; sincFichas();
    for (const s of (S.lob.minhas || [])) await apagarSessaoDoMestre(s);
    // sessões em que entrou como player: a lista particular (pedidos/{eu}), a da tela e a sala aberta agora
    const itens = { ...(S.lob.meusPedidos || {}) };
    try { const pd = await S.db.doc('pedidos/' + me).get(); if (pd.exists) Object.assign(itens, pd.data().itens || {}); } catch { /* segue */ }
    if (salaAtual) itens[salaAtual.id] = { ...(itens[salaAtual.id] || {}), gm: salaAtual.gm };
    for (const [sid, it] of Object.entries(itens)) if (it && it.gm) await apagarRastrosDoPlayer(it.gm, sid);
    // um envio da ficha que já estava a caminho chega depois: apaga de novo no fim
    await new Promise((r) => setTimeout(r, 800));
    for (const sid of Object.keys(itens)) await apagarDoc(`sessoes/${sid}/fichas/${me}`);
    await apagarColecao(`data/users/${me}`);
    await apagarDoc('pedidos/' + me);
    await apagarDoc('perfis/' + me);
    await apagarDoc('usuarios/' + me);
    try { for (const k of Object.keys(localStorage)) if (k.startsWith('cpr-com')) localStorage.removeItem(k); } catch { /* ok */ }
    try { sessionStorage.setItem('sk-conta-excluida', '1'); } catch { /* ok */ }
    try { await window.__cmExcluirConta(); } catch { toast('Conta', 'Os dados foram apagados, mas o login não. Saia, entre de novo e tente outra vez.'); return; }
    location.reload();
  }
  // depois de recarregar, avisa que deu certo
  try { if (sessionStorage.getItem('sk-conta-excluida') === '1') { sessionStorage.removeItem('sk-conta-excluida'); setTimeout(() => toast('Conta', 'Sua conta e os seus dados foram excluídos.'), 1200); } } catch { /* ok */ }
  // ===================== FICHAS DOS PLAYERS =====================
  // O player manda a ficha dele pra cada sessão em que está (sessoes/{sid}/fichas/{uid}, ou o servidor da sala).
  // O mestre abre a ficha de qualquer player pelas Ferramentas e mexe à vontade: a mudança chega no player na hora.
  const IMG_MAX = 600000; // retrato maior que isso não cabe no documento: fica só no aparelho
  const limparDados = (d) => { const o = { ...(d || {}) }; if (o.__img && o.__img.length > IMG_MAX) delete o.__img; return o; };
  const nv = (k, v) => (v === undefined || v === null || v === false ? '' : k === '__img' && v && !/^\d+:/.test(v) ? v.length + ':' + v.slice(-48) : v); // (retrato já resumido fica como está)
  const difere = (a, b) => { a = a || {}; b = b || {}; return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(nv(k, a[k])) !== JSON.stringify(nv(k, b[k]))); };
  const assinatura = (d) => { const o = { ...(d || {}) }; if (o.__img) o.__img = nv('__img', o.__img); return o; };
  const fichaLocal = () => limparDados(window.__fichaLocal ? window.__fichaLocal() : {});
  const fichaDe = (u) => (S.d.fichas || []).find((f) => f.id === u);

  // ----- player: manda a própria ficha e recebe o que o mestre mudou -----
  // A pessoa pode ter a mesma conta em dois aparelhos, cada um com a ficha no navegador dele. `base` é a última ficha que
  // este aparelho e o servidor tinham igual: comparando com ela dá pra saber o que mudou aqui e o que mudou lá, e juntar
  // os dois. Ficha vazia nunca vai por cima de uma preenchida; quando uma preenchida ia ser trocada por outra, a daqui
  // vai antes pra lista da página Fichas (fichas-guardadas.js).
  const PS = {}; // sid -> { ref, base, unsub, leu, indo, ... }
  const TROCA_GRANDE = 8; // campos preenchidos que mudam de uma vez: já é outra ficha, guarda a daqui antes
  const meusTs = new Set(); // o que esta aba mandou (o servidor devolve pra ela também)
  let tPush = 0, ultimoTs = 0, aplicando = false, adotada = null;
  const cheio = (v) => v !== '' && v !== false && v !== undefined && v !== null;
  const BASE_KEY = (sid) => `cpr-ficha-base-${sid}-${S.me}`;
  function sessoesOk() {
    if (S.lob.papel !== 'player' || !S.me || !S.db) return [];
    const out = new Set();
    for (const [sid, it] of Object.entries(S.lob.meusPedidos || {})) {
      if (!it || it.cancelado) continue;
      const ss = S.lob.sessDe[sid];
      if (ss && acesso(ss, S.lob.meuMembro[sid], it) === 'ok') out.add(sid);
    }
    if (S.sess && !mestreDeVerdade()) out.add(S.sess.id);
    return [...out];
  }
  function sincFichas() {
    const quer = new Set(sessoesOk());
    for (const sid of Object.keys(PS)) if (!quer.has(sid)) { PS[sid].unsub(); delete PS[sid]; }
    for (const sid of quer) {
      if (PS[sid]) continue;
      let base = null; try { base = JSON.parse(localStorage.getItem(BASE_KEY(sid)) || 'null'); } catch { /* ok */ }
      const st = PS[sid] = { ref: naSessao(sid, 'fichas').doc(S.me), base, unsub: () => {}, leu: false, indo: 0, vistos: new Set(), ultimo: '', reenvios: 0, falhas: 0 };
      const us = [st.ref.onSnapshot((s) => recebeuMinha(sid, s), () => {}),
        naSessao(sid, 'alertas').orderBy('ts', 'desc').limit(3).onSnapshot((q) => recebeuAlertas(sid, q), () => {}),
        naSessao(sid, 'ataques').where('alvo', '==', S.me).onSnapshot((q) => recebeuAtaques(sid, q), () => {})];
      st.unsub = () => us.forEach((f) => f());
    }
  }
  function guardarBase(sid, d) {
    const st = PS[sid]; if (!st) return;
    st.base = assinatura(d);
    try { localStorage.setItem(BASE_KEY(sid), JSON.stringify(st.base)); } catch { /* cheio: fica só na memória */ }
  }
  function recebeuMinha(sid, s) {
    const st = PS[sid]; if (!st) return;
    if (!s.exists) { st.leu = true; enviarMinha(sid, fichaLocal(), true); return; }
    const d = s.data() || {}, remoto = d.dados || {}, meu = d.por === S.me || !d.por, chave = `${d.por}:${d.ts}`;
    if (meu && st.indo && d.ts === st.indo) return; // a minha, ainda indo: vale quando o servidor confirmar
    if (d.ts && st.vistos.has(chave) && st.ultimo !== chave) return; // uma antiga que voltou porque um envio falhou
    if (window.__fichaRemota || !window.__fichaAplicar) { st.adiado = s; return; } // outra ficha na tela: junta depois
    Object.assign(st, { leu: true, adiado: null, travado: false, ultimo: chave }); st.vistos.add(chave);
    const local = fichaLocal(), difs = difere(local, remoto);
    if (!difs.length || (meu && meusTs.has(d.ts))) {
      guardarBase(sid, remoto);
      if (difs.length) agendarEnvio();
      return;
    }
    const vazia = fxVazia(local);
    if (vazia && st.base && !fxVazia(st.base)) return; // limpou a ficha aqui: a do servidor fica até escrever uma nova
    if (meu && !vazia && fxVazia(remoto)) { guardarBase(sid, remoto); reenviar(sid, local); return; } // aparelho vazio apagou a de lá
    let mud = difs, copiar = false;
    if (!vazia && !st.base) {
      // primeira vez deste aparelho na sessão e as duas preenchidas. Se a daqui acabou de chegar de outra sessão e é mais
      // nova, ela vale; senão vale a do servidor, que é a que o mestre vê
      if (adotada && (d.ts || 0) <= adotada.ts && !difere(adotada.dados, local).length) {
        if (difs.filter((k) => cheio(remoto[k])).length >= TROCA_GRANDE && !guardarCopia(sid, remoto)) return;
        guardarBase(sid, remoto); reenviar(sid, local); return;
      }
      copiar = true;
    } else if (!vazia) {
      const aqui = new Set(difere(st.base, local)), la = new Set(difere(st.base, remoto));
      const choque = naoDigitando(difs.filter((k) => aqui.has(k) && la.has(k)));
      copiar = meu && choque.length > 0; // o mesmo campo mudou nos dois aparelhos
      if (!(copiar && choque.includes('NOME'))) mud = difs.filter((k) => la.has(k)); // nome diferente nos dois = duas fichas: não mistura
    }
    const troca = naoDigitando(mud), some = troca.filter((k) => cheio(local[k])).length;
    if (some >= (copiar ? 1 : TROCA_GRANDE) && !guardarCopia(sid, window.__fichaLocal())) return;
    if (troca.length) {
      aplicarNaMinha(remoto, troca, sid, vazia ? 'nova' : meu ? 'minha' : 'mestre');
      if (!difere(local, fichaLocal()).length) { travar(sid); return; } // não coube no navegador
    }
    if (mud === difs) adotada = { dados: assinatura(fichaLocal()), ts: d.ts || 0 };
    guardarBase(sid, remoto);
    const agoraLocal = fichaLocal();
    if (difere(agoraLocal, remoto).length) reenviar(sid, agoraLocal); // o que mudei aqui e o servidor ainda não tem
  }
  // resposta automática ao que chegou: poucas seguidas, pra dois aparelhos nunca ficarem regravando um por cima do outro
  // (a página antiga aberta em outro aparelho ainda faz isso). Mexer na ficha zera a conta.
  function reenviar(sid, dados) { if (++PS[sid].reenvios <= 4) enviarMinha(sid, dados); }
  function travar(sid) {
    PS[sid].travado = true;
    toast('Ficha', 'A sua ficha mudou em outro lugar e não coube no armazenamento deste navegador. Nada foi trocado aqui.');
  }
  // a ficha que ia ser trocada vai pra lista da página Fichas. false = não coube: aí nada muda
  function guardarCopia(sid, dados) {
    try {
      if (fichasGuardadas().some((x) => x.sistema === SISTEMA.id && !difere(x.dados, dados).length)) return true;
      fxAdicionar(SISTEMA.id, dados);
    } catch { travar(sid); return false; }
    toast('Ficha', 'Havia duas versões da sua ficha. Uma ficou na sessão e a outra está guardada na página Fichas.');
    return true;
  }
  // o campo que a pessoa acabou de digitar não é sobrescrito (o que ela digitou vai pro servidor logo depois)
  const digitado = {};
  document.addEventListener('input', (e) => { const k = e.target && e.target.dataset && e.target.dataset.f; if (k) digitado[k] = Date.now(); }, true);
  const naoDigitando = (ks) => ks.filter((k) => !(digitado[k] > Date.now() - 2500));
  // a ficha do aparelho é a mesma em todas as mesas do player: o que um mestre muda vai pras outras, e o aviso diz isso
  function avisoMestreMudou(sid, n) {
    const ss = S.lob.sessDe[sid] || (S.sess && S.sess.id === sid ? S.sess : null), outras = Object.keys(PS).length - 1;
    const campos = n === 1 ? '1 campo' : `${n} campos`;
    if (outras < 1) return `O mestre mudou ${campos} da sua ficha.`;
    return `O mestre de ${ss && ss.nome ? `“${ss.nome}”` : 'uma das suas mesas'} mudou ${campos} da sua ficha. Ela é a mesma em todas as suas mesas: a mudança vale também ${outras === 1 ? 'na outra' : `nas outras ${outras}`}.`;
  }
  function aplicarNaMinha(remoto, chaves, sid, de) {
    window.__fichaAplicar(remoto, chaves);
    aplicando = true;
    try { if (typeof save === 'function') save(); } finally { aplicando = false; }
    if (de === 'mestre') toast('Ficha', avisoMestreMudou(sid, chaves.length));
    else if (de === 'nova') toast('Ficha', 'A sua ficha da sessão chegou neste aparelho.');
  }
  function enviarMinha(sid, dados, forca) {
    const st = PS[sid]; if (!st || !st.leu || st.indo || st.travado) return; // antes de ler a do servidor, não manda nada
    if (!forca && st.base && (!difere(st.base, dados).length || (fxVazia(dados) && !fxVazia(st.base)))) return;
    const ts = ultimoTs = Math.max(agora(), ultimoTs + 1);
    meusTs.add(ts); st.indo = ts;
    st.ref.set({ dados, ts, por: S.me, nome: dados.NOME || '' }).then(() => {
      st.indo = 0; st.falhas = 0;
      if (PS[sid] === st) { guardarBase(sid, dados); if (difere(fichaLocal(), dados).length) agendarEnvio(); }
      const k = `cpr-com-ficha-enviada-${sid}`;
      let ja = null; try { ja = localStorage.getItem(k); localStorage.setItem(k, '1'); } catch { /* ok */ }
      if (!ja) toast('Ficha', 'Sua ficha agora aparece pro mestre da sessão. O que ele mudar chega aqui na hora.');
    }).catch((e) => {
      st.indo = 0; console.warn('ficha', e && e.code);
      if (!st.avisouErro) { st.avisouErro = true; toast('Ficha', 'Não consegui mandar sua ficha pro mestre. Confira a internet e recarregue a página.'); }
      if (++st.falhas <= 5) setTimeout(agendarEnvio, 5000 * st.falhas);
    });
  }
  function agendarEnvio() {
    clearTimeout(tPush);
    tPush = setTimeout(() => {
      const d = fichaLocal();
      for (const [sid, st] of Object.entries(PS)) if (st.adiado) recebeuMinha(sid, st.adiado); else enviarMinha(sid, d);
    }, 1200);
  }
  window.__cmFichasSync = () => Object.fromEntries(Object.entries(PS).map(([k, v]) => [k, !!v.base]));
  window.__fichaSalvouLocal = () => {
    const l = Object.values(PS); if (!l.length) return;
    if (!aplicando) for (const st of l) st.reenvios = 0;
    agendarEnvio();
  };

  // ----- mestre: abre uma ficha (de player, NPC ou monstro) na própria tela da ficha -----
  // As de player ficam na sessão (o player recebe as mudanças); as de NPC e monstro são só do mestre.
  const TIPOS_FICHA = { player: 'Player', demo: 'Player demo', npc: 'NPC', monstro: 'Monstro' };
  const fichaM = (id) => (S.d.fichasM || []).find((f) => f.id === id);
  const registroDe = (tipo, id) => (tipo === 'player' ? fichaDe(id) : fichaM(id));
  const refFicha = (tipo, id) => (tipo === 'player' ? dok('fichas', id) : dok('fichasMestre', id));
  function tituloFicha(tipo, id) {
    const d = ((registroDe(tipo, id) || {}).dados) || {};
    if (tipo === 'player') return d.NOME ? `${d.NOME} (${nome(id)})` : nome(id);
    return d.NOME || `${TIPOS_FICHA[tipo]} sem nome`;
  }
  const R = { tipo: null, id: null, ref: null, unsub: null, base: null, pend: null, t: 0 };
  // ----- marca no canto da tela: em qual ficha o mestre está -----
  // o mestre vê o nome da ficha aberta; o player vê um aviso quando o mestre está na ficha dele
  const OLHO_MARCA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/></svg>';
  const marca = h('div', { class: 'cm-marca', hidden: true, role: 'status', 'aria-live': 'polite' });
  const tituloT = h('button', { type: 'button', class: 'cm-tb-ficha', hidden: true, title: 'Abrir o painel de fichas', onclick: () => { S.ladoFechado = false; pintarRemota(); } });
  const VENDO_VALE = 180000; // o aviso do player some se o mestre parar de dar sinal por 3 min
  let vendoEnviado = null, tVendo = 0;
  function avisarVendo() {
    clearTimeout(tVendo);
    if (!S.sess || !S.mestre || !S.db) return;
    const v = R.id && R.tipo === 'player' ? R.id : null;
    if (v || vendoEnviado) vivoGravar({ vendo: v, vendoTs: v ? agora() : 0 }).catch(() => {});
    vendoEnviado = v;
    if (v) tVendo = setTimeout(avisarVendo, 60000);
  }
  addEventListener('pagehide', () => { if (vendoEnviado && S.sess && S.mestre) { try { vivoGravar({ vendo: null, vendoTs: 0 }).catch(() => {}); } catch { /* ok */ } } });
  function pintarMarca() {
    let conteudo = null, cls = '';
    if (R.id && S.mestre && !S.aberto) {
      cls = 'cm-marca-mestre';
      conteudo = [h('span', { class: 'cm-marca-tag cm-ml-' + R.tipo, text: SIGLA[R.tipo] }),
        h('span', { class: 'cm-marca-txt' }, h('small', { text: R.tipo === 'player' ? 'Você está na ficha do player' : 'Você está na ficha de ' + TIPOS_FICHA[R.tipo].toLowerCase() }), h('b', { text: tituloFicha(R.tipo, R.id) }))];
    } else if (S.sess && !S.mestre && vivo().vendo === S.me && agora() - (vivo().vendoTs || 0) < VENDO_VALE) {
      cls = 'cm-marca-player';
      conteudo = [(() => { const o = h('span', { class: 'cm-marca-olho' }); o.innerHTML = OLHO_MARCA; return o; })(), h('span', { class: 'cm-marca-txt' }, h('small', { text: 'Ao vivo' }), h('b', { text: 'O mestre está na sua ficha' }))];
    }
    marca.hidden = !conteudo;
    marca.className = 'cm-marca ' + cls;
    marca.onclick = cls === 'cm-marca-mestre' ? () => { S.ladoFechado = false; pintarRemota(); } : null;
    marca.title = cls === 'cm-marca-mestre' ? 'Abrir o painel de fichas' : '';
    if (conteudo) rc(marca, conteudo);
    // na barra de cima, no lugar do nome do site: a ficha que o mestre está mexendo
    const naFicha = !!(R.id && S.mestre);
    tituloT.hidden = !naFicha;
    document.body.classList.toggle('cm-tb-remota', naFicha);
    if (naFicha) rc(tituloT, h('span', { class: 'cm-marca-tag cm-ml-' + R.tipo, text: SIGLA[R.tipo] }),
      h('span', { class: 'cm-tb-ficha-txt' }, h('small', { text: 'Ficha de ' + TIPOS_FICHA[R.tipo].toLowerCase() + (morta(R.tipo, R.id) ? ' · morta' : '') }), h('b', { text: tituloFicha(R.tipo, R.id) })));
  }
  setInterval(pintarMarca, 20000);
  const barraR = h('div', { id: 'cm-remota', hidden: true, role: 'region', 'aria-label': 'Ficha aberta pelo mestre' });
  function abrirFicha(tipo, id, nova) {
    if (!S.sess || !S.mestre || (!nova && !registroDe(tipo, id))) return;
    sairGuardada(false);
    sairRemota(false);
    R.tipo = tipo; R.id = id; R.base = null;
    R.ref = refFicha(tipo, id);
    window.__fichaRemota = {
      salvou: (d) => { R.pend = limparDados(d); clearTimeout(R.t); R.t = setTimeout(enviarRemota, 600); },
      sair: () => sairRemota(true),
    };
    document.body.classList.add('cm-remota');
    R.unsub = R.ref.onSnapshot((s) => {
      if (!s.exists) { if (R.base === null && nova) return; toast('Ficha', 'Essa ficha não existe mais.'); sairRemota(true); return; }
      const d = s.data() || {}, remoto = d.dados || {};
      if (R.base === null) { window.__fichaAplicar(remoto); R.base = assinatura(remoto); return; }
      if (d.por === S.me) { R.base = assinatura(remoto); return; }
      const mud = difere(R.base, remoto); R.base = assinatura(remoto);
      const ks = naoDigitando(mud); if (ks.length) window.__fichaAplicar(remoto, ks); // o player mexeu ao mesmo tempo
    }, () => { toast('Ficha', 'Não deu pra abrir essa ficha.'); sairRemota(true); });
    fechar();
    if (typeof showPage === 'function') showPage(0);
    estadoFicha(); pintarRemota();
    avisarVendo(); pintarMarca();
    { const st = document.getElementById('savestatus'); if (st) st.textContent = tipo === 'player' ? 'O que você muda vai pro player' : 'Só você vê esta ficha'; }
  }
  function enviarRemota() {
    const d = R.pend; R.pend = null;
    if (!d || !R.ref) return;
    R.base = assinatura(d);
    const reg = { dados: d, ts: agora(), por: S.me, nome: d.NOME || '' };
    if (R.tipo !== 'player') { reg.tipo = R.tipo; const f = fichaM(R.id); if (f && f.lado) reg.lado = f.lado; if (f && f.demo) reg.demo = true; }
    R.ref.set(reg).catch(falhou);
  }
  async function novaFicha(tipo) {
    let ref = null;
    const ok = await salvar(async () => { ref = await col('fichasMestre').add({ tipo, dados: {}, ts: agora(), por: S.me, nome: '' }); });
    if (ok && ref && ref.id) abrirFicha(tipo, ref.id, true);
  }
  async function apagarFicha(tipo, id) {
    if (!(await confirmar(`Apagar a ficha “${tituloFicha(tipo, id)}”? Isso não tem volta.`, 'Apagar'))) return;
    if (R.id === id) sairRemota(true);
    await salvar(() => dok('fichasMestre', id).delete());
  }
  function sairRemota(restaurar) {
    if (!R.id) return;
    clearTimeout(R.t); if (R.pend) enviarRemota();
    if (R.unsub) R.unsub();
    Object.assign(R, { tipo: null, id: null, ref: null, unsub: null, base: null, pend: null });
    window.__fichaRemota = null;
    document.body.classList.remove('cm-remota');
    if (restaurar !== false && window.__fichaVoltarLocal) window.__fichaVoltarLocal();
    pintarRemota(); estadoFicha();
    if (restaurar !== false) avisarVendo();
    pintarMarca();
    focoLimpar();
    if (ajudaEnviada && S.sess) { ajudaEnviada = null; vivoGravar({ ajuda: null }).catch(() => {}); }
  }
  // o mestre não tem ficha própria: no lugar das páginas da ficha ele escolhe ali mesmo a ficha de um
  // jogador ou, numa parte separada, de um NPC/monstro
  function estadoFicha() {
    const sem = S.lob.papel === 'mestre' && !R.id;
    document.body.classList.toggle('cm-semficha', sem);
    // os campos ficam fora de alcance
    document.querySelectorAll('.sheet.sk-ficha > :not(.cm-semficha-box)').forEach((l) => { l.inert = sem; });
    pintarSemFicha();
  }
  const escolhaF = h('section', { id: 'cm-escolha-ficha', class: 'cm-escolha-ficha', hidden: true, 'aria-label': 'Escolher uma ficha' });
  function caixasSemFicha() {
    // a folha some por baixo (só o fundo); a escolha fica numa camada no tamanho da tela, legível até no celular
    document.querySelectorAll('.sheet.sk-ficha').forEach((sh) => {
      if (!sh.querySelector(':scope > .cm-semficha-box')) sh.append(h('div', { class: 'cm-semficha-box' }));
    });
    if (!escolhaF.isConnected) document.body.append(escolhaF);
    addEventListener('sk:pagina', pintarSemFicha);
    addEventListener('resize', posEscolha);
  }
  // fica entre a barra de cima (ou a coluna da esquerda, com o celular deitado) e o fim da tela
  function posEscolha() {
    if (escolhaF.hidden) return;
    const tb = document.querySelector('.toolbar'), r = tb ? tb.getBoundingClientRect() : { bottom: 0, right: 0 };
    const deitado = document.body.classList.contains('land');
    escolhaF.style.top = (deitado ? 0 : Math.max(0, r.bottom)) + 'px';
    escolhaF.style.left = (deitado ? Math.max(0, r.right) : 0) + 'px';
  }
  let chaveEscolha = '';
  function pintarSemFicha() {
    const ativa = document.querySelector('.sheet.active');
    escolhaF.hidden = !(document.body.classList.contains('cm-semficha') && ativa && ativa.classList.contains('sk-ficha'));
    if (escolhaF.hidden) return;
    posEscolha();
    const naSala = !!(S.sess && S.mestre);
    const players = naSala ? [...membrosSala().map((u) => ['player', u]), ...(S.d.fichasM || []).filter((f) => f.tipo === 'demo').map((f) => ['demo', f.id])] : [];
    const outros = naSala ? (S.d.fichasM || []).filter((f) => f.tipo === 'npc' || f.tipo === 'monstro')
      .sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === 'npc' ? -1 : 1) || (a.nome || '').localeCompare(b.nome || '')).map((f) => [f.tipo, f.id]) : [];
    const chave = JSON.stringify([naSala, S.sess && S.sess.nome, [...players, ...outros].map(([t, i]) => [t, i, tituloFicha(t, i), !!registroDe(t, i), morta(t, i)])]);
    if (chave === chaveEscolha && escolhaF.childElementCount) return;
    chaveEscolha = chave;
    // cada ficha é uma linha da lista, como na entrada: retrato (ou iniciais), nome, o que é e a seta
    const op = ([tipo, id]) => {
      const tem = !!registroDe(tipo, id), d = ((registroDe(tipo, id) || {}).dados) || {};
      const nomeF = tipo === 'player' ? (d.NOME || nome(id)) : (d.NOME || `${TIPOS_FICHA[tipo]} sem nome`);
      const sub = !tem ? 'a ficha ainda não chegou' : tipo === 'player' ? (d.NOME ? nome(id) : 'ficha do jogador') + (d.PAPEL ? ' · ' + d.PAPEL : '') : TIPOS_FICHA[tipo] + (d.PAPEL ? ' · ' + d.PAPEL : '');
      return h('button', { type: 'button', class: 'cm-esc-op cm-sf-op cm-sf-' + tipo + (morta(tipo, id) ? ' cm-sf-morta' : ''), disabled: !tem,
        title: tem ? 'Abrir esta ficha' : 'A ficha ainda não chegou: peça pro jogador abrir o site de novo', onclick: () => abrirFicha(tipo, id) },
      avatar(nomeF, null, 'cm-av cm-esc-n'),
      h('span', { class: 'cm-esc-txt' }, h('span', { class: 'sk-esc-tit', text: nomeF }), h('span', { class: 'cm-esc-sub', text: sub })),
      h('span', { class: 'cm-esc-seta', 'aria-hidden': 'true' }, icone('proximo')));
    };
    const parte = (tit, itens, vazio, extra) => h('div', { class: 'cm-sf-parte' }, h('div', { class: 'cm-faixa' }, tit, h('span', { class: 'cm-sf-conta', text: String(itens.length).padStart(2, '0') })),
      h('div', { class: 'cm-sf-lista cm-esc-lista' }, itens.length ? itens.map(op) : h('div', { class: 'cm-sf-vazio', text: vazio })), extra || null);
    rc(escolhaF, h('div', { class: 'cm-sf-caixa' },
      h('div', { class: 'cm-sf-topo' }, h('small', { class: 'cm-sf-kicker', text: naSala ? 'Mestre · ' + (S.sess.nome || 'Sessão') : 'Mestre' }),
        h('div', { class: 'cm-h' }, h('h2', { text: 'Escolha uma ficha' }))),
      naSala
        ? [h('p', { class: 'cm-sub', text: 'O que você muda na ficha de um jogador chega pra ele na hora. As de NPC e monstro só você vê.' }),
          h('div', { class: 'cm-sf-partes' },
            parte('Jogadores', players, 'Ninguém na mesa ainda.'),
            parte('NPCs e monstros', outros, 'Nenhuma ficha de NPC ou monstro ainda.',
              h('div', { class: 'cm-sf-novos' }, btn('＋ Ficha de NPC', () => novaFicha('npc'), 'cm-mini'), btn('＋ Ficha de monstro', () => novaFicha('monstro'), 'cm-mini'))))]
        : [h('p', { class: 'cm-sub', text: 'Abra a sala de uma sessão pra escolher a ficha de um jogador ou de um NPC.' }),
          h('div', { class: 'cm-row' }, btn('Sessões', () => abrir(), 'cm-pri'))]));
  }


  // ===================== MESA EM JOGO: painel do mestre, ataques, alertas, ordem de jogada =====================
  const SIGLA = { player: 'PJ', demo: 'PJ', npc: 'NPC', monstro: 'MON' };
  const ordem = () => (S.d.ordem && Array.isArray(S.d.ordem.lista) && S.d.ordem.lista.length ? S.d.ordem : null);
  const naVez = (tipo, id) => { const o = ordem(); const v = o && o.lista[o.vez]; return !!v && v.tipo === tipo && v.id === id; };
  function todasFichas() {
    const players = membrosSala().map((u) => ({ tipo: 'player', id: u }));
    const inimigos = (S.d.fichasM || []).slice().sort((a, b) => (a.tipo || '').localeCompare(b.tipo || '') || (a.nome || '').localeCompare(b.nome || '')).map((f) => ({ tipo: f.tipo, id: f.id }));
    const fav = (x) => (typeof favorita === 'function' && favorita(x.tipo, x.id) ? 0 : 1);
    inimigos.sort((a, b) => fav(a) - fav(b));
    return { players, inimigos };
  }
  const PV = 'PONTOS DE VIDA';
  const ladoDe = (tipo, id) => { if (tipo === 'player') return 'aliado'; const l = (fichaM(id) || {}).lado; return l === 'aliado' || l === 'inimigo' ? l : (tipo === 'demo' ? 'aliado' : 'inimigo'); };
  function porLado() {
    const { players, inimigos } = todasFichas();
    const todos = [...players, ...inimigos];
    return { aliados: todos.filter((x) => ladoDe(x.tipo, x.id) === 'aliado'), inimigos: todos.filter((x) => ladoDe(x.tipo, x.id) === 'inimigo') };
  }
  async function trocarLado(id) {
    const f = fichaM(id); if (!f) return;
    const { id: _id, ...resto } = f;
    await salvar(() => dok('fichasMestre', id).set({ ...resto, lado: ladoDe(f.tipo, id) === 'aliado' ? 'inimigo' : 'aliado' }));
  }

  // janela simples por cima de tudo (ficha, livros ou comunidade)
  function modal(tit, conteudo, rodape, cls = '') {
    const fundo = h('div', { class: 'cm-modal-fundo ' + cls });
    const caixa = h('div', { class: 'cm-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': tit },
      h('div', { class: 'cm-modal-tit', text: tit }), h('div', { class: 'cm-modal-corpo' }, conteudo), h('div', { class: 'cm-modal-pe' }, rodape));
    fundo.append(caixa); document.body.append(fundo);
    const fecharM = () => fundo.remove();
    if (!/cm-modal-fixo/.test(cls)) {
      fundo.addEventListener('click', (e) => { if (e.target === fundo) fecharM(); });
      fundo.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); fecharM(); } });
    }
    return { fechar: fecharM, el: caixa };
  }

  // ----- painel da direita (mestre com uma ficha aberta) -----
  const abaLado = h('button', { type: 'button', id: 'cm-aba-lado', hidden: true, title: 'Abrir o painel de fichas', onclick: () => { S.ladoFechado = false; pintarRemota(); } }, icone('anterior'), h('b', { text: 'Fichas' }));
  S.ladoFechado = window.innerWidth < 1000;
  function ajustarLado() {
    const aberto = !!R.id && !S.ladoFechado;
    document.body.classList.toggle('cm-lado-on', aberto);
    abaLado.hidden = !R.id || aberto;
    const tb = document.querySelector('.toolbar');
    const topo = tb && !document.body.classList.contains('land') ? Math.max(0, Math.round(tb.getBoundingClientRect().bottom)) : 0;
    barraR.style.top = topo + 'px';
    const largo = window.innerWidth >= 1000;
    const w = aberto && largo ? 290 : 0;
    if (window.__ladoW !== w) { window.__ladoW = w; if (typeof applyScale === 'function') applyScale(); }
  }
  addEventListener('resize', () => { if (R.id) ajustarLado(); });
  function itemFicha(x, fechaAntes) {
    const reg = registroDe(x.tipo, x.id), d = (reg && reg.dados) || {};
    const atual = x.tipo === R.tipo && x.id === R.id;
    return h('button', { type: 'button', class: 'cm-ml-item' + (atual ? ' on' : '') + (naVez(x.tipo, x.id) ? ' cm-vez' : '') + (oculta(x.tipo, x.id) ? ' cm-ml-oculta' : ''), disabled: !reg && !atual,
      onclick: () => { if (fechaAntes) fechaAntes(); if (window.innerWidth < 1000) S.ladoFechado = true; abrirFicha(x.tipo, x.id); } },
      h('span', { class: `cm-ml-tag cm-ml-${x.tipo}`, text: SIGLA[x.tipo] }),
      favorita(x.tipo, x.id) ? h('span', { class: 'cm-ml-fav', title: 'Sempre na frente' }, icone('estrela')) : null,
      h('span', { class: 'cm-ml-nome', text: tituloFicha(x.tipo, x.id) }),
      morta(x.tipo, x.id) ? caveira('cm-caveira cm-ml-cav') : null,
      d[PV] ? h('span', { class: 'cm-ml-pv', text: d[PV] }) : null);
  }
  function blocoVez(fechaAntes) {
    const o = ordem();
    if (!o) return h('div', { class: 'cm-ml-vez' }, h('div', { class: 'cm-ml-vez-tit' }, h('small', { text: 'Ninguém no combate' })), h('div', { class: 'cm-row' }, btn('+ Aliado', () => { if (fechaAntes) fechaAntes(); abrirAddCombate('aliado'); }, 'cm-mini'), btn('+ Inimigo', () => { if (fechaAntes) fechaAntes(); abrirAddCombate('inimigo'); }, 'cm-mini cm-pri')));
    const v = o.lista[o.vez];
    return h('div', { class: 'cm-ml-vez' },
      h('div', { class: 'cm-ml-vez-tit' }, h('small', { text: `Rodada ${o.rodada || 1} · ${o.vez + 1} de ${o.lista.length}` }), h('b', { text: v ? 'Vez de ' + tituloFicha(v.tipo, v.id) : '' })),
      h('div', { class: 'cm-row' }, btn('‹', () => passarVez(-1), 'cm-mini'), btn('Próxima vez ›', () => passarVez(1), 'cm-mini cm-pri'), btn('Ordem', () => { if (fechaAntes) fechaAntes(); abrirOrdem(); }, 'cm-mini')),
      h('div', { class: 'cm-row' }, btn('+ Aliado', () => { if (fechaAntes) fechaAntes(); abrirAddCombate('aliado'); }, 'cm-mini'), btn('+ Inimigo', () => { if (fechaAntes) fechaAntes(); abrirAddCombate('inimigo'); }, 'cm-mini')));
  }
  function blocoContestados(fechaAntes) {
    const cont = (S.d.ataques || []).filter((a) => a.estado === 'contestado');
    if (!cont.length) return null;
    return h('div', { class: 'cm-ml-cont' }, h('div', { class: 'cm-faixa', text: 'Não aceitaram' }),
      cont.map((a) => h('button', { type: 'button', class: 'cm-ml-item', onclick: () => { if (fechaAntes) fechaAntes(); decidir(a); } },
        h('span', { class: 'cm-ml-tag cm-ml-player', text: '!' }), h('span', { class: 'cm-ml-nome', text: `${nome(a.alvo)} × ${a.de}` }), h('span', { class: 'cm-ml-pv', text: a.dano }))));
  }
  function pintarRemota() {
    barraR.hidden = !R.id || S.ladoFechado;
    ajustarLado(); estadoVez();
    if (!R.id) { barraR.replaceChildren(); return; }
    const lados = porLado();
    const inimigo = R.tipo !== 'player';
    rc(barraR,
      h('div', { class: 'cm-ml-topo' },
        h('div', { class: 'cm-ml-tit' }, h('small', { text: TIPOS_FICHA[R.tipo] + (morta(R.tipo, R.id) ? ' · morta' : '') }), h('b', null, morta(R.tipo, R.id) ? caveira('cm-caveira cm-ml-cav') : null, tituloFicha(R.tipo, R.id))),
        h('button', { type: 'button', class: 'cm-ml-recolher', title: 'Recolher o painel', 'aria-label': 'Recolher o painel', onclick: () => { S.ladoFechado = true; pintarRemota(); } }, icone('proximo'))),
      h('div', { class: 'cm-ml-corpo' },
        h('div', { class: 'cm-ml-acoes' },
          SISTEMA.recursos.ataque ? btn(inimigo ? 'Atacar' : 'Aplicar dano', () => abrirAtaque(inimigo ? null : R.id), 'cm-mini cm-pri') : null,
          btn('Alertar players', abrirAlerta, 'cm-mini'),
          btn('Combate', () => { sairRemota(true); S.ferrVer = 'combate'; abrir('ferramentas'); }, 'cm-mini'),
          btn('Fichas', () => { sairRemota(true); S.ferrVer = 'fichas'; abrir('ferramentas'); }, 'cm-mini')),
        h('div', { class: 'cm-sub cm-ml-dica', text: R.tipo === 'player' ? 'O que você muda vai direto pra ficha do player, em todas as mesas em que ele usa ela.' : 'Só você vê esta ficha.' }),
        h('button', { type: 'button', class: 'cm-switch cm-ml-ajuda' + (ajudaOn() ? ' on' : ''), role: 'switch', 'aria-checked': String(ajudaOn()),
          title: R.tipo === 'player' ? 'Ao abrir um campo, a ficha escurece e só ele fica aceso — na sua tela e na do player' : 'Ao abrir um campo, a ficha escurece e só ele fica aceso',
          onclick: () => { try { localStorage.setItem('cpr-ajuda', ajudaOn() ? '0' : '1'); } catch { /* ok */ } if (!ajudaOn()) focoLimpar(); pintarRemota(); } },
          h('span', { text: R.tipo === 'player' ? 'Modo ajuda (destaca o campo pro player)' : 'Modo ajuda (destaca o campo)' }), h('i', { 'aria-hidden': 'true' })),
        blocoVez(), blocoContestados(),
        h('div', { class: 'cm-faixa cm-faixa-aliado', text: `Aliados (${lados.aliados.length})` }),
        h('div', { class: 'cm-ml-lista' }, lados.aliados.length ? lados.aliados.map((x) => itemFicha(x)) : h('div', { class: 'cm-vazio', text: 'Ninguém ainda.' })),
        h('div', { class: 'cm-faixa cm-faixa-inimigo', text: `Inimigos (${lados.inimigos.length})` }),
        h('div', { class: 'cm-ml-lista' }, lados.inimigos.length ? lados.inimigos.map((x) => itemFicha(x)) : h('div', { class: 'cm-vazio', text: 'Nenhum ainda.' })),
        h('div', { class: 'cm-row' }, btn('+ NPC', () => novaFicha('npc'), 'cm-mini'), btn('+ Monstro', () => novaFicha('monstro'), 'cm-mini'))));
  }
  // ----- MODO AJUDA: abrir um campo escurece a ficha e só ele fica aceso -----
  // No mestre vale pra qualquer ficha aberta. Se for a ficha de um player, a tela dele mostra o mesmo destaque
  // (o mestre "aponta" o campo pro player), com o nome do campo embaixo.
  const ajudaOn = () => { try { return localStorage.getItem('cpr-ajuda') !== '0'; } catch { return true; } };
  const AJUDA_VALE = 120000;
  let focoAtual = null, ajudaEnviada = null, tAjuda = 0;
  const legenda = h('div', { class: 'cm-foco-leg', hidden: true, role: 'status', 'aria-live': 'polite' });
  function focoLimpar() {
    if (focoAtual) {
      cancelAnimationFrame(focoAtual.raf);
      focoAtual.els.forEach((e) => e.classList.remove('cm-foco-alvo'));
      if (focoAtual.marca) focoAtual.marca.remove();
      if (focoAtual.layer) focoAtual.layer.classList.remove('cm-foco-on');
      focoAtual.moldura.remove();
    }
    focoAtual = null; legenda.hidden = true;
  }
  const caixa = (e) => ({ el: e, x: parseFloat(e.style.left) || 0, y: parseFloat(e.style.top) || 0, w: parseFloat(e.style.width) || 0, h: parseFloat(e.style.height) || 0 });
  // posição dos rótulos do desenho (fixos): mede uma vez por folha, quando ela está visível
  let textosCache = new WeakMap();
  try { document.fonts.addEventListener('loadingdone', () => { textosCache = new WeakMap(); }); } catch { /* ok */ }
  function textosDa(sheet) {
    if (!sheet) return null;
    if (textosCache.has(sheet)) return textosCache.get(sheet);
    const l = [...sheet.querySelectorAll('.pdfart text')].map((t) => { try { const b = t.getBBox(); return { x: b.x, y: b.y, w: b.width, h: b.height }; } catch { return null; } }).filter((b) => b && b.w > 0);
    if (!l.length) return null; // folha escondida: mede de novo depois
    textosCache.set(sheet, l); return l;
  }
  // a área acesa: a linha inteira (perícia com NVL, ATR e BASE; linha de arma ou armadura) e o rótulo do campo
  function areaDoCampo(fx) {
    const layer = fx.closest('.pdflayer'), alvo = caixa(fx);
    const todos = [...layer.querySelectorAll(':scope > .fx, :scope > .calc')].map(caixa).filter((c) => c.w > 0);
    const naLinha = todos.filter((c) => Math.abs(c.y - alvo.y) < 4 && Math.abs(c.h - alvo.h) < 8).sort((a, b) => a.x - b.x);
    // junta os vizinhos colados (até a próxima coluna, que fica longe)
    let ini = naLinha.indexOf(naLinha.find((c) => c.el === fx)), fim = ini;
    while (ini > 0 && naLinha[ini].x - (naLinha[ini - 1].x + naLinha[ini - 1].w) < 24) ini--;
    while (fim < naLinha.length - 1 && naLinha[fim + 1].x - (naLinha[fim].x + naLinha[fim].w) < 24) fim++;
    let linha = naLinha.slice(ini, fim + 1);
    let x0 = Math.min(...linha.map((c) => c.x)), x1 = Math.max(...linha.map((c) => c.x + c.w));
    let y0 = alvo.y, y1 = alvo.y + alvo.h;
    const antes = ini > 0 ? naLinha[ini - 1].x + naLinha[ini - 1].w : 0;
    // textos do desenho (rótulos): à esquerda na mesma linha (nome da perícia) ou logo acima (NOME, PAPEL...)
    const sheet = fx.closest('.sheet');
    const textos = textosDa(sheet) || [];
    const fora = todos.filter((c) => !linha.includes(c));
    const bloqueado = (t) => fora.some((c) => c.x + c.w > t.x + t.w - 2 && c.x + c.w <= x0 + 2 && c.y < y1 && c.y + c.h > y0); // outra caixa no meio (ex.: Vícios)
    const cabecalho = (t) => fora.some((c) => c.x <= t.x + 1 && c.x + c.w >= t.x + t.w - 1 && c.y >= t.y + t.h - 6 && c.y - (t.y + t.h) < 20); // título de coluna de outra tabela (PB, PENALIDADE…)
    // texto dentro da faixa de uma coluna de outra tabela, logo acima ou abaixo dela (PB, PENALIDADE, "Penalidade aplicada…")
    const emColuna = (t) => fora.some((c) => c.x <= t.x + 2 && c.x + c.w >= t.x + Math.min(t.w, 20) && Math.abs((c.y + c.h / 2) - (t.y + t.h / 2)) < 60 && !(c.y + c.h / 2 > y0 && c.y + c.h / 2 < y1));
    const rodape = (t) => fora.some((c) => c.x <= t.x + 1 && c.x + c.w > t.x && c.y + c.h <= t.y + 6 && t.y - (c.y + c.h) < 20); // texto embaixo de outra tabela (Penalidade aplicada…)
    const esq = textos.filter((t) => t.y + t.h > y0 + 2 && t.y < y1 - 2 && t.x + t.w <= x0 + 2 && t.x >= antes - 2 && x0 - t.x <= 320 && !bloqueado(t) && !cabecalho(t) && !rodape(t) && !emColuna(t));
    const acima = (t) => t.y + t.h <= y0 + 2 && y0 - t.y < 260;
    const maeDe = () => textos.filter((t) => acima(t) && t.x >= antes - 2 && t.x < x0 - 12 && t.x >= x0 - 50 && !bloqueado(t) && !emColuna(t)); // perícia mãe: só um recuo à esquerda
    // tabela (armadura, armas): fica só a tabela do campo, com o título e o cabeçalho de cada coluna
    let tabela = false;
    if (!esq.length && linha.length >= 2 && !maeDe().length) {
      const cab = textos.filter((t) => acima(t) && t.x >= x0 - 12 && t.x < x1);
      const cabDe = (c) => cab.filter((t) => t.x < c.x + c.w && t.x + t.w > c.x).sort((a, b) => b.y - a.y)[0];
      const hAlvo = cabDe(alvo);
      // só vale se entre o cabeçalho e o campo só tiver linhas da mesma coluna
      const limpo = hAlvo && todos.filter((c) => c.x < alvo.x + alvo.w && c.x + c.w > alvo.x && c.y > hAlvo.y && c.y < alvo.y)
        .every((c) => Math.abs(c.x - alvo.x) < 3 && Math.abs(c.w - alvo.w) < 3);
      if (limpo) {
        const grupo = linha.filter((c) => { const hc = cabDe(c); return hc && Math.abs(hc.y - hAlvo.y) < 6; });
        if (grupo.length) linha = grupo;
        x0 = Math.min(...linha.map((c) => c.x)); x1 = Math.max(...linha.map((c) => c.x + c.w)); y0 = hAlvo.y;
        const titulo = cab.filter((t) => t.y < hAlvo.y - 4 && hAlvo.y - t.y < 42 && t.x >= x0 - 4 && t.x + t.w <= x1 + 4);
        if (titulo.length) y0 = Math.min(y0, ...titulo.map((t) => t.y));
        tabela = true;
      }
    }
    if (tabela) { /* pronto */ }
    else if (esq.length) x0 = Math.min(x0, ...esq.map((t) => t.x));
    else {
      const cima = textos.filter((t) => t.y < y0 - 2 && t.y + t.h <= y0 + 12 && t.y + t.h >= y0 - 26 && t.x < x1 && t.x + t.w > x0 - 2);
      if (cima.length) { y0 = Math.min(y0, ...cima.map((t) => t.y)); x0 = Math.min(x0, ...cima.map((t) => t.x)); }
      const dentro = textos.filter((t) => t.y >= y0 - 2 && t.y + t.h <= y1 + 2 && t.x >= x0 - 4 && t.x < x1); // rótulo dentro da caixa (INT, REF…)
      if (dentro.length) y0 = Math.min(y0, ...dentro.map((t) => t.y));
    }
    // linha sem nada escrito (sublinha de Idioma, Especialista Local, Artes Marciais…): sobe até a perícia mãe
    const toca = (t) => t.x < x1 && t.x + t.w > x0 && t.y < y1 && t.y + t.h > y0;
    if (!tabela && !textos.some(toca)) {
      const mae = maeDe();
      const cab = textos.filter((t) => acima(t) && t.x >= x0 - 12 && t.x < x1);
      const m = (mae.length ? mae : cab).sort((a, b) => b.y - a.y)[0];
      if (m) { y0 = m.y; x0 = Math.min(x0, m.x); }
    }
    // tudo que ficou dentro da área acesa não escurece
    const els = todos.filter((c) => c.x >= x0 - 8 && c.x + c.w <= x1 + 8 && c.y >= y0 - 8 && c.y + c.h <= y1 + 8).map((c) => c.el);
    linha.forEach((c) => { if (!els.includes(c.el)) els.push(c.el); });
    return { layer, els, parcial: !textosDa(sheet), x0: x0 - 6, y0: y0 - 5, x1: x1 + 6, y1: y1 + 5 };
  }
  // ----- o holofote: uma camada fixa na tela que segue o campo a cada quadro -----
  // ao aparecer, o escuro fecha devagar das bordas da tela até o campo (com zoom ou no celular, o player acha onde ir)
  // o campo numa folha de ficha de qualquer sistema; a caixa dele é quem tem data-label (CPR: .fx)
  const FOCO_SEL = (c) => `.sheet.sk-ficha [data-f="${CSS.escape(c)}"]`;
  const naFicha = (t) => t instanceof HTMLElement && !!t.dataset.f && !!t.closest('.sheet.sk-ficha');
  const suave = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function recorte(f) { // área onde o escuro aparece: a ficha (não cobre barra nem painéis)
    const vw = innerWidth, vh = innerHeight;
    let r = { x: 0, y: 0, r: vw, b: vh };
    const st = f.stage && f.stage.getBoundingClientRect();
    if (st && st.width) r = { x: Math.max(0, st.left), y: Math.max(0, st.top), r: Math.min(vw, st.right), b: Math.min(vh, st.bottom) };
    const tb = document.querySelector('.toolbar'); const tr = tb && tb.getBoundingClientRect();
    if (tr && tr.height && tr.top < 4 && tr.width > innerWidth * 0.6 && tr.bottom < innerHeight * 0.4 && getComputedStyle(tb).position !== 'static') r.y = Math.max(r.y, tr.bottom); // só barra de cima
    return r;
  }
  function alvoNaTela(f) {
    const b = f.alvoEl.getBoundingClientRect();
    if (!b.width && !b.height) return null;
    const p = f.marca ? 0 : 6;
    return { x: b.left - p, y: b.top - p, w: b.width + 2 * p, h: b.height + 2 * p };
  }
  function quadroFoco() {
    const f = focoAtual; if (!f) return;
    if (f.parcial && textosDa(f.fx.closest('.sheet'))) { // a folha apareceu: refaz a área com os rótulos
      f.parcial = false;
      const a = areaDoCampo(f.fx);
      f.els.forEach((e) => e.classList.remove('cm-foco-alvo')); f.els = a.els; f.els.forEach((e) => e.classList.add('cm-foco-alvo'));
      f.marca.style.cssText = `left:${a.x0}px;top:${a.y0}px;width:${a.x1 - a.x0}px;height:${a.y1 - a.y0}px`;
    }
    const c = recorte(f), alvo = alvoNaTela(f);
    const m = f.moldura.style;
    m.left = c.x + 'px'; m.top = c.y + 'px'; m.width = Math.max(0, c.r - c.x) + 'px'; m.height = Math.max(0, c.b - c.y) + 'px';
    if (!alvo) { f.luz.hidden = true; f.raf = requestAnimationFrame(quadroFoco); return; }
    f.luz.hidden = false;
    let q = alvo;
    const t = Math.min(1, (performance.now() - f.t0) / f.dur);
    if (t < 1) {
      // de: a tela inteira (um pouco pra fora, pra borda escura entrar de fora) ou o lugar do destaque anterior
      const de = f.de || { x: c.x - 40, y: c.y - 40, w: c.r - c.x + 80, h: c.b - c.y + 80 };
      const k = suave(t);
      q = { x: de.x + (alvo.x - de.x) * k, y: de.y + (alvo.y - de.y) * k, w: de.w + (alvo.w - de.w) * k, h: de.h + (alvo.h - de.h) * k };
    }
    f.ultimo = q;
    if (t >= 1 && f.depois) { const d = f.depois; f.depois = null; d(); }
    const l = f.luz.style;
    l.left = (q.x - c.x) + 'px'; l.top = (q.y - c.y) + 'px'; l.width = q.w + 'px'; l.height = q.h + 'px';
    f.raf = requestAnimationFrame(quadroFoco);
  }
  function focoEm(campo, texto, lento) {
    const inp = document.querySelector(FOCO_SEL(campo));
    const fx = inp && inp.closest('[data-label]');
    if (!fx) { focoLimpar(); return null; }
    if (focoAtual && focoAtual.campo === campo && focoAtual.inp === inp) { if (texto) { legenda.textContent = texto; legenda.hidden = false; } return fx; }
    const anterior = focoAtual && focoAtual.ultimo;
    focoLimpar();
    // no desenho do PDF a área é a linha inteira com o rótulo (modo-ajuda.js); na ficha em HTML, a própria caixa
    let a = { layer: null, els: [fx], parcial: false }, marca = null;
    if (fx.closest('.pdflayer')) {
      a = areaDoCampo(fx);
      marca = h('div', { class: 'cm-foco-marca', 'aria-hidden': 'true' });
      marca.style.cssText = `left:${a.x0}px;top:${a.y0}px;width:${a.x1 - a.x0}px;height:${a.y1 - a.y0}px`;
      a.layer.append(marca); a.layer.classList.add('cm-foco-on');
    }
    const layer = a.layer, els = a.els, alvoEl = marca || fx;
    els.forEach((e) => e.classList.add('cm-foco-alvo'));
    const luz = h('div', { class: 'cm-foco-luz', 'aria-hidden': 'true' });
    const moldura = h('div', { class: 'cm-foco-moldura', 'aria-hidden': 'true' }, luz);
    document.body.append(moldura);
    focoAtual = { campo, inp, fx, alvoEl, marca, layer, els, luz, moldura, stage: inp.closest('.stage'), parcial: a.parcial,
      t0: performance.now(), dur: anterior ? (lento ? 700 : 260) : (lento ? 1700 : 420), de: anterior, raf: 0, ultimo: null };
    quadroFoco();
    if (texto) { legenda.textContent = texto; legenda.hidden = false; }
    return fx;
  }
  // mestre: entrou num campo
  document.addEventListener('focusin', (e) => {
    const t = e.target; if (!naFicha(t)) return;
    if (!S.mestre || !R.id || !ajudaOn()) return;
    clearTimeout(tAjuda);
    const fx = focoEm(t.dataset.f, null);
    if (R.tipo === 'player' && S.sess) {
      const rot = (fx && fx.dataset && fx.dataset.label) || t.dataset.f;
      if (!ajudaEnviada || ajudaEnviada.campo !== t.dataset.f || ajudaEnviada.uid !== R.id) {
        ajudaEnviada = { uid: R.id, campo: t.dataset.f, rotulo: rot, ts: agora() };
        vivoGravar({ ajuda: ajudaEnviada }).catch(() => {});
      }
    }
  });
  document.addEventListener('focusout', (e) => {
    const t = e.target; if (!naFicha(t) || !S.mestre) return;
    clearTimeout(tAjuda);
    tAjuda = setTimeout(() => {
      const a = document.activeElement;
      if (naFicha(a)) return; // foi pra outro campo: o focusin cuida
      focoLimpar();
      if (ajudaEnviada && S.sess) { ajudaEnviada = null; vivoGravar({ ajuda: null }).catch(() => {}); }
    }, 250);
  });
  // player: o mestre está apontando um campo da ficha dele
  let ajudaVista = null;
  function pintarAjuda() {
    if (S.mestre) return;
    const a = S.sess && vivo().ajuda;
    const vale = a && a.uid === S.me && a.campo && agora() - (a.ts || 0) < AJUDA_VALE;
    const chave = vale ? a.campo + '|' + a.ts : null;
    if (chave === ajudaVista) return;
    ajudaVista = chave;
    if (!vale) { focoLimpar(); return; }
    const inp = document.querySelector(FOCO_SEL(a.campo));
    const sheet = inp && inp.closest('.sheet');
    const idx = sheet ? [...document.querySelectorAll('.sheet')].indexOf(sheet) : -1;
    if (idx >= 0 && !sheet.classList.contains('active') && typeof showPage === 'function' && !S.aberto) showPage(idx);
    // no celular: página inteira primeiro (pro player ver onde fica), o escuro fecha, depois amplia no campo
    const cel = !S.aberto && inp && inp.closest('.pdflayer') && window.__cprAjudaCel && window.__cprAjudaCel(inp, 'inteira');
    const fx = focoEm(a.campo, `O mestre está te mostrando: ${a.rotulo || a.campo}`, true);
    if (!fx || S.aberto) return;
    if (cel) { const alvo = focoAtual.alvoEl; focoAtual.depois = () => setTimeout(() => window.__cprAjudaCel(alvo), 250); }
    else (focoAtual.alvoEl || fx).scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
  }
  window.__cmArea = (c) => { const i = document.querySelector(FOCO_SEL(c)); const a = areaDoCampo(i.closest('.fx')); return [a.x0, a.y0, a.x1, a.y1, a.els.length]; };
  window.__cmAjuda = () => ({ foco: focoAtual && focoAtual.campo, legenda: legenda.hidden ? null : legenda.textContent });

  // brilho na ficha aberta quando é a vez dela
  function estadoVez() { document.body.classList.toggle('cm-vez-ficha', !!R.id && naVez(R.tipo, R.id)); }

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

  // ----- ataque: o mestre manda, o player aceita ou não aceita -----
  // 1º passo: mirar no player (um toque) — ou marcar vários; 2º passo: o dano
  const MIRA = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5" stroke="currentColor" stroke-width="2"/></svg>';
  function atacantePadrao() { return R.id && R.tipo !== 'player' ? `${R.tipo}:${R.id}` : ''; }
  function abrirAtaque(alvoFixo) {
    if (alvoFixo) { abrirDano([alvoFixo]); return; }
    const players = membrosSala();
    if (!players.length) { toast('Ataque', 'Nenhum player na mesa ainda. O ataque só chega em quem entrou na sessão.'); return; }
    const o = ordem();
    const noComb = (u) => !!o && o.lista.some((x) => x.tipo === 'player' && x.id === u);
    players.sort((a, b) => noComb(b) - noComb(a) || morta('player', a) - morta('player', b));
    const quem = atacantePadrao();
    const titulo = quem ? tituloFicha(...quem.split(':')) : 'Ataque';
    let varios = false; const marc = new Set();
    const area = h('div', { class: 'cm-mira' });
    const pinta = () => rc(area, players.map((u) => {
      const f = fichaDe(u), d = (f && f.dados) || {};
      const alvo = h('button', { type: 'button', class: 'cm-mira-alvo' + (marc.has(u) ? ' on' : '') + (morta('player', u) ? ' cm-mira-morto' : '') + (naVez('player', u) ? ' cm-vez' : ''),
        onclick: () => { if (!varios) { m.fechar(); abrirDano([u]); } else { if (marc.has(u)) marc.delete(u); else marc.add(u); pinta(); conta(); } } },
        h('span', { class: 'cm-mira-foto' }, d.__img ? h('img', { src: d.__img, alt: '' }) : iniciais(d.NOME || nome(u))),
        h('span', { class: 'cm-mira-txt' }, h('b', { text: tituloFicha('player', u) }),
          h('small', { text: [d[PV] ? `PV ${d[PV]}` : 'PV —', morta('player', u) ? 'morta' : null, noComb(u) ? 'no combate' : null, f ? null : 'ficha ainda não chegou'].filter(Boolean).join(' · ') })));
      const ic = h('span', { class: 'cm-mira-ic' }); ic.innerHTML = MIRA; alvo.append(ic);
      return alvo;
    }));
    const btCont = btn('Continuar', () => { if (!marc.size) { toast('Ataque', 'Toque nos players que vão ser atacados.'); return; } m.fechar(); abrirDano([...marc]); }, 'cm-mini cm-pri');
    const conta = () => { btCont.textContent = marc.size ? `Continuar (${marc.size})` : 'Continuar'; };
    const btVarios = btn('Atacar vários', () => { varios = !varios; btVarios.textContent = varios ? 'Atacar um só' : 'Atacar vários'; btCont.hidden = !varios; dica.textContent = varios ? 'Toque nos players que vão ser atacados e depois em Continuar.' : 'Toque no player que vai ser atacado.'; marc.clear(); pinta(); conta(); }, 'cm-mini');
    btCont.hidden = true;
    const dica = h('div', { class: 'cm-sub', text: 'Toque no player que vai ser atacado.' });
    const m = modal(quem ? `${titulo}: escolha o alvo` : 'Escolha o alvo', [dica, area], [btVarios, h('span', { style: 'flex:1' }), btn('Cancelar', () => m.fechar(), 'cm-mini'), btCont], 'cm-modal-mira');
    pinta();
  }
  // ----- a conta do dano (livro, Combate): o que passa da armadura é dano − PB; na cabeça, o que passa dobra; quando
  // o dano passa da armadura, ela perde 1 de PB. A armadura é uma das 4 linhas de ARMAS E ARMADURA da ficha
  // ("PB 1"…"PB 4"); ataque antigo (sem `local`/`arm`) é o dano direto. Com `meia`
  // (arma branca, artes marciais), a armadura segura só metade do PB, arredondada pra cima; o desgaste segue no PB
  // inteiro. A lesão crítica vai pra LESÕES CRÍTICAS.
  const LESOES = 'LESÕES CRÍTICAS';
  const CABECA = /cabe|capacete|elmo|head|helm/i;
  function armadurasDe(dados) {
    return [1, 2, 3, 4].map((n) => ({ campo: `PB ${n}`, nome: String((dados || {})[`ARMADURA ${n}`] || '').trim(), pb: parseInt((dados || {})[`PB ${n}`], 10) }))
      .filter((a) => !isNaN(a.pb));
  }
  function armaduraPadrao(dados, local) {
    const l = armadurasDe(dados); if (!l.length) return '';
    const cab = l.find((a) => CABECA.test(a.nome));
    return local === 'cabeca' ? (cab || l[0]).campo : (l.find((a) => !CABECA.test(a.nome)) || l[0]).campo;
  }
  function contaDano(dados, a, danoN) {
    const dano = Math.max(0, parseInt(danoN == null ? a.dano : danoN, 10) || 0);
    const r = { dano, passa: dano, pv0: parseInt((dados || {})[PV], 10), arm: '', nomeArm: '', meia: false, pbVale: 0, pb0: null, pb1: null, cabeca: a.local === 'cabeca' };
    const pb = a.arm ? parseInt((dados || {})[a.arm], 10) : NaN;
    if (!isNaN(pb)) {
      r.arm = a.arm; r.nomeArm = String(dados[a.arm.replace('PB', 'ARMADURA')] || '').trim();
      r.meia = !!a.meia; r.pbVale = r.meia ? Math.ceil(pb / 2) : pb;
      r.pb0 = pb; r.passa = Math.max(0, dano - r.pbVale); r.pb1 = dano > r.pbVale && pb > 0 ? pb - 1 : pb;
    }
    if (r.cabeca) r.passa *= 2;
    r.pv1 = isNaN(r.pv0) ? null : Math.max(0, r.pv0 - r.passa);
    return r;
  }
  // a ficha depois do dano: PV, PB da armadura e a lesão; devolve também os campos que mudaram
  function fichaComDano(dados, a, r) {
    const d = { ...dados }, mud = [];
    if (r.pv1 != null) { d[PV] = String(r.pv1); mud.push(PV); }
    if (r.arm && r.pb1 !== r.pb0) { d[r.arm] = String(r.pb1); mud.push(r.arm); }
    if (a.lesao) { d[LESOES] = [String(d[LESOES] || '').trim(), a.lesao].filter(Boolean).join('\n'); mud.push(LESOES); }
    return { dados: d, mud };
  }
  function textoConta(r, lesao) {
    const partes = [];
    const sobra = Math.max(0, r.dano - r.pbVale);
    if (r.arm && r.meia) partes.push(`${r.dano} − ${r.pbVale} (metade do PB ${r.pb0}${r.nomeArm ? `, ${r.nomeArm}` : ''}) = ${sobra}`);
    else if (r.arm) partes.push(`${r.dano} − PB ${r.pb0}${r.nomeArm ? ` (${r.nomeArm})` : ''} = ${sobra}`);
    else partes.push(`${r.dano} de dano`);
    if (r.cabeca) partes.push('×2 na cabeça');
    let t = partes.join(' · ') + ` → −${r.passa} PV`;
    if (r.pv1 != null) t += ` (${r.pv0} → ${r.pv1})`;
    if (r.arm && r.pb1 !== r.pb0) t += ` · PB ${r.pb0} → ${r.pb1}`;
    if (lesao) t += ` · Lesão: ${lesao}`;
    return t;
  }
  // o resultado desenhado, igual na janela do mestre e no aviso do player: rolado → o que segurou → final, a vida
  // caindo, a armadura e a lesão. A conta por extenso fica no rótulo, pra leitor de tela (e pros testes)
  const DN_IC = {
    escudo: '<svg viewBox="0 0 18 20" aria-hidden="true"><path d="M9 0l9 3v7c0 5-4 8.500-9 10-5-1.500-9-5-9-10V3z" fill="currentColor"/></svg>',
    lesao: '<svg viewBox="0 0 18 20" aria-hidden="true"><path d="M9 1l9 17H0z" fill="currentColor"/><path d="M8 7h2v5H8zM8 14h2v2H8z" fill="#101014"/></svg>',
    corpo: '<svg viewBox="0 0 28 32" aria-hidden="true"><path d="M9 1h10l8 5v11h-5v14H6V17H1V6z" fill="currentColor"/></svg>',
    cabeca: '<svg viewBox="0 0 28 32" aria-hidden="true"><path d="M7 2h14l5 6v11l-6 5v7H8v-7l-6-5V8zM6 11v4h16v-4z" fill="currentColor" fill-rule="evenodd"/></svg>',
  };
  const comIcone = (el, ic) => { el.insertAdjacentHTML('afterbegin', DN_IC[ic]); return el; };
  function painelDano(dados, a, r, nomeAlvo, comNome) {
    const semPv = r.pv1 == null, partes = 20;
    const max = Math.max(r.pv0 || 0, parseInt((dados || {})[`${PV} 1`], 10) || 0, 1);
    const seg = (v) => (v > 0 ? Math.max(1, Math.round((v / max) * partes)) : 0);
    const fica = semPv ? 0 : seg(r.pv1), tinha = semPv ? 0 : Math.max(seg(r.pv0), fica + (r.pv0 > r.pv1 && fica < partes ? 1 : 0));
    const via = [r.arm ? comIcone(h('em', { text: `−${r.pbVale}` }), 'escudo') : null, r.cabeca ? h('em', { text: '×2' }) : null];
    return h('div', { class: 'cm-dn' + (!semPv && r.pv1 <= 0 ? ' cm-dn-zero' : ''), role: 'group', 'aria-label': `${nomeAlvo ? nomeAlvo + ': ' : ''}${textoConta(r, a.lesao)}${semPv ? ' (PV em branco)' : ''}` },
      comNome ? h('div', { class: 'cm-dn-nome', text: nomeAlvo }) : null,
      h('div', { class: 'cm-at-dano' },
        h('span', { class: 'cm-dn-num' }, h('small', { text: r.cabeca ? 'Na cabeça' : 'Dano' }), h('b', { text: String(r.dano) })),
        h('span', { class: 'cm-dn-via', 'aria-hidden': 'true' }, h('span', null, via), h('i')),
        h('span', { class: 'cm-dn-num cm-at-final' }, h('small', { text: 'Final' }), h('b', { text: String(r.passa) }))),
      h('div', { class: 'cm-dn-vida' },
        h('span', null, h('small', { text: 'Pontos de vida' }), semPv ? h('s', { text: 'em branco na ficha' }) : h('b', null, h('s', { text: `${r.pv0} → ` }), String(r.pv1))),
        semPv ? null : h('div', { class: 'cm-dn-barra', 'aria-hidden': 'true' }, Array.from({ length: partes }, (_, i) => h('i', { class: i < fica ? 'on' : i < tinha ? 'sai' : '' })))),
      r.arm ? comIcone(h('div', { class: 'cm-dn-linha' },
        h('span', null, h('b', { text: r.nomeArm || 'Armadura' }), r.meia ? `Segura ${r.pbVale}, metade do PB ${r.pb0}` : `Segura ${r.pbVale}`),
        h('strong', { text: r.pb1 !== r.pb0 ? `PB ${r.pb0} → ${r.pb1}` : `PB ${r.pb0}` })), 'escudo')
        : comIcone(h('div', { class: 'cm-dn-linha' }, h('span', { text: armadurasDe(dados).length ? 'A armadura não conta neste golpe' : 'Sem armadura' })), 'escudo'),
      a.lesao ? comIcone(h('div', { class: 'cm-dn-linha cm-dn-lesao' }, h('span', null, 'Lesão crítica', h('b', { text: a.lesao }))), 'lesao') : null);
  }
  // as tabelas de lesão crítica do livro (pág. 187 corpo, 188 cabeça), lidas do PDF do mestre, se ele carregou
  const LESAO_PAG = { corpo: 187, cabeca: 188 };
  async function lesoesDoLivro(local) {
    const cr = window.__criacaoRapida;
    if (!cr || !cr.tabelaDoLivro) return [];
    try {
      const t = await cr.tabelaDoLivro(LESAO_PAG[local] || 187, 0);
      return t ? t.linhas.map((l) => ({ n: l.de, nome: String(l.cols[0] || '').trim(), efeito: String(l.cols[1] || '').trim() })).filter((l) => l.nome) : [];
    } catch { return []; }
  }

  function abrirDano(alvos) {
    const { inimigos } = todasFichas();
    const padrao = atacantePadrao();
    const quem = h('select', { class: 'cm-in' }, h('option', { value: '', text: 'Mestre (sem ficha)' }),
      inimigos.map((x) => h('option', { value: `${x.tipo}:${x.id}`, selected: `${x.tipo}:${x.id}` === padrao, text: `${TIPOS_FICHA[x.tipo]} · ${tituloFicha(x.tipo, x.id)}` })));
    const dano = h('input', { class: 'cm-in cm-dano-in', type: 'number', min: '0', max: '999', inputmode: 'numeric', placeholder: '0' });
    const dadosDe = (u) => (fichaDe(u) || {}).dados || {};
    const nomeCurto = (u) => tituloFicha('player', u).replace(/ \(.*\)$/, '');
    // onde acertou e a armadura (uma por alvo)
    let local = 'corpo';
    let usa = 'toda'; // da armadura: 'toda', 'metade' ou 'nada'
    const segArm = h('div', { class: 'cm-seg cm-dano-ign', role: 'group', 'aria-label': 'Armadura' });
    const segLocal = h('div', { class: 'cm-seg cm-dano-local', role: 'group', 'aria-label': 'Onde acertou' });
    const armSel = {};
    const armadura = h('div', { class: 'cm-dano-arms' });
    const pintaArmas = () => {
      rc(armadura, usa === 'nada' ? null : alvos.map((u) => {
        const l = armadurasDe(dadosDe(u));
        const sel = armSel[u] = h('select', { class: 'cm-in', 'aria-label': `Armadura de ${nomeCurto(u)}` },
          l.length ? l.map((a) => h('option', { value: a.campo, text: `${a.nome || a.campo.replace('PB', 'Armadura')} (PB ${a.pb})` })) : h('option', { value: '', text: 'Sem armadura na ficha' }));
        sel.value = armaduraPadrao(dadosDe(u), local);
        sel.addEventListener('change', () => pintaConta());
        return h('label', { class: 'cm-lbl' }, alvos.length > 1 ? `Armadura de ${nomeCurto(u)}` : 'Qual armadura', sel);
      }));
    };
    const pintaLocal = () => rc(segLocal, [['corpo', 'Corpo'], ['cabeca', 'Cabeça']].map(([k, n]) => h('button', { type: 'button', class: 'cm-seg-b' + (local === k ? ' on' : ''), 'aria-pressed': String(local === k),
      onclick: () => { if (local === k) return; local = k; pintaLocal(); pintaArmas(); pintaConta(); lerLesoes(); } }, comIcone(h('span', { style: 'display:contents' }), k), n)));
    const pintaUsa = () => rc(segArm, [['toda', 'Usar toda'], ['metade', 'Ignorar metade'], ['nada', 'Ignorar toda']].map(([k, n]) => h('button', { type: 'button', class: 'cm-seg-b' + (usa === k ? ' on' : ''), 'aria-pressed': String(usa === k),
      onclick: () => { if (usa === k) return; const some = usa === 'nada' || k === 'nada'; usa = k; pintaUsa(); if (some) pintaArmas(); pintaConta(); } }, n)));
    const ataqueDe = (u) => ({ dano: dano.value, local, arm: usa === 'nada' ? '' : ((armSel[u] && armSel[u].value) || ''), meia: usa === 'metade', lesao: lesaoAtual() });
    // lesão crítica: as linhas da tabela do livro (do local), "Outra coisa" pra escrever, ou nenhuma
    const lesaoSel = h('select', { class: 'cm-in', 'aria-label': 'Lesão crítica' });
    const lesaoOutra = h('input', { class: 'cm-in', maxlength: 120, placeholder: 'Qual lesão', hidden: true, 'aria-label': 'Outra lesão' });
    const lesaoDica = h('div', { class: 'cm-sub' });
    let lesoes = [];
    const lesaoAtual = () => (lesaoSel.value === '+' ? lesaoOutra.value.trim() : lesaoSel.value);
    const pintaLesoes = () => {
      const antes = lesaoSel.value;
      rc(lesaoSel, h('option', { value: '', text: 'Nenhuma' }), lesoes.map((l) => h('option', { value: l.nome, text: `${l.n} · ${l.nome}` })), h('option', { value: '+', text: 'Outra coisa…' }));
      lesaoSel.value = [...lesaoSel.options].some((o) => o.value === antes) ? antes : '';
      lesaoOutra.hidden = lesaoSel.value !== '+';
      const l = lesoes.find((x) => x.nome === lesaoSel.value);
      lesaoDica.textContent = l ? l.efeito : (lesoes.length ? '' : 'Pra escolher da tabela do livro, carregue o PDF do livro em Livros.');
    };
    lesaoSel.addEventListener('change', () => { pintaLesoes(); pintaConta(); if (lesaoSel.value === '+') lesaoOutra.focus(); });
    lesaoOutra.addEventListener('input', () => pintaConta());
    const sorteia = btn('2d6', () => {
      if (!lesoes.length) return;
      const n = 2 + Math.floor(Math.random() * 6) + Math.floor(Math.random() * 6);
      const l = lesoes.find((x) => x.n === n) || lesoes[0];
      lesaoSel.value = l.nome; pintaLesoes(); pintaConta();
    }, 'cm-mini');
    sorteia.title = 'Sortear na tabela (2d6)';
    let lendo = 0;
    const lerLesoes = async () => {
      const eu = ++lendo;
      const l = await lesoesDoLivro(local);
      if (eu !== lendo) return;
      lesoes = l; sorteia.hidden = !l.length; pintaLesoes();
    };
    const enviar = async () => {
      const n = parseInt(dano.value, 10);
      if (!(n >= 0)) { dano.focus(); return; }
      const [t, i] = quem.value ? quem.value.split(':') : [null, null];
      const de = t ? tituloFicha(t, i) : 'Mestre';
      const ok = await salvar(async () => { for (const u of alvos) { const a = ataqueDe(u); await col('ataques').add({ alvo: u, de, deTipo: t || 'mestre', dano: n, local: a.local, arm: a.arm, ...(a.arm && a.meia ? { meia: true } : {}), ...(a.lesao ? { lesao: a.lesao } : {}), estado: 'pendente', ts: agora() }); } });
      if (ok) { m.fechar(); toast('Ataque', alvos.length === 1 ? `Ataque enviado pra ${nome(alvos[0])}. Agora é com o player: aceitar ou não aceitar.` : `Ataque enviado pra ${alvos.length} players.`); }
    };
    dano.addEventListener('keydown', (e) => { if (e.key === 'Enter') enviar(); });
    const conta = h('div', { class: 'cm-dano-conta' + (alvos.length > 1 ? ' cm-dano-curta' : '') });
    const pintaConta = () => rc(conta, alvos.map((u) => {
      const d = dadosDe(u), a = ataqueDe(u);
      return painelDano(d, a, contaDano(d, a), nomeCurto(u), alvos.length > 1);
    }));
    dano.addEventListener('input', pintaConta);
    pintaLocal(); pintaUsa(); pintaArmas(); pintaLesoes(); pintaConta(); lerLesoes();
    sorteia.hidden = true;
    const foto = (u) => { const d = dadosDe(u); return h('span', { class: 'cm-dano-foto' }, d.__img ? h('img', { src: d.__img, alt: '' }) : iniciais(d.NOME || nome(u))); };
    // com vários alvos os resultados ficam compridos: quem ataca e a lesão vão pra coluna do golpe
    const varios = alvos.length > 1;
    const resto = [h('label', { class: 'cm-lbl' }, 'Quem ataca', quem),
      h('div', { class: 'cm-dano-col', style: 'gap:6px' }, h('div', { class: 'cm-lbl' }, 'Lesão crítica', h('div', { class: 'cm-row cm-dano-lesao' }, lesaoSel, sorteia), lesaoOutra), lesaoDica)];
    const m = modal('Dano', [
      h('div', { class: 'cm-dano-alvo' }, h('span', { class: 'cm-dano-fotos', 'aria-hidden': 'true' }, alvos.slice(0, 4).map(foto)),
        h('span', { class: 'cm-dano-quem' }, h('small', { text: alvos.length > 1 ? `${alvos.length} alvos` : 'Alvo' }), h('b', { text: alvos.map((u) => tituloFicha('player', u)).join(', ') }))),
      h('div', { class: 'cm-dano-grade' },
        h('div', { class: 'cm-dano-col' },
          h('div', { class: 'cm-dano-golpe' },
            h('label', { class: 'cm-lbl' }, 'Dano', dano),
            h('div', { class: 'cm-lbl' }, 'Onde acertou', segLocal)),
          h('div', { class: 'cm-lbl' }, 'Armadura', segArm),
          armadura, varios ? resto : null),
        conta),
      varios ? null : h('div', { class: 'cm-dano-grade' }, resto),
      h('div', { class: 'cm-sub', text: 'O player vê o ataque na tela e escolhe aceitar ou não aceitar o dano. Se não aceitar, você decide se ele conseguiu se defender.' })],
    [btn('Voltar', () => { m.fechar(); abrirAtaque(); }, 'cm-mini'), h('span', { style: 'flex:1' }), btn('Cancelar', () => m.fechar(), 'cm-mini'), btn('Atacar', enviar, 'cm-mini cm-pri')], 'cm-modal-dano');
    setTimeout(() => dano.focus(), 50);
  }
  const decidindo = new Set();
  function checarContestados() {
    if (!S.mestre) return;
    for (const a of (S.d.ataques || [])) if (a.estado === 'contestado' && !decidindo.has(a.id)) { decidindo.add(a.id); decidir(a); }
  }
  function decidir(a) {
    decidindo.add(a.id);
    const d = (fichaDe(a.alvo) || {}).dados || {};
    const dano = h('input', { class: 'cm-in', type: 'number', min: '0', inputmode: 'numeric', value: String(a.dano) });
    const conta = h('div', { class: 'cm-formula' });
    const pintaConta = () => { const r = contaDano(d, a, dano.value); conta.textContent = r.pv1 == null ? `${textoConta(r, a.lesao)} (PV em branco na ficha)` : textoConta(r, a.lesao); };
    dano.addEventListener('input', pintaConta); pintaConta();
    const m = modal(`${nome(a.alvo)} não aceitou`, [
      h('div', { class: 'cm-txt', text: `${a.de} atacou ${tituloFicha('player', a.alvo)} com ${a.dano} de dano${a.local === 'cabeca' ? ' na cabeça' : ''}.` }),
      a.texto ? h('div', { class: 'cm-alerta-txt cm-mini-txt', text: a.texto }) : null,
      h('div', { class: 'cm-txt' }, h('b', { text: 'Ele conseguiu se defender?' })),
      h('label', { class: 'cm-lbl' }, 'Dano que ele leva se não conseguiu', dano),
      conta],
    [btn('Depois', () => m.fechar(), 'cm-mini'),
      btn('Conseguiu', async () => { if (await salvar(() => dok('ataques', a.id).update({ estado: 'defendeu', danoFinal: 0, fimTs: agora() }))) m.fechar(); }, 'cm-mini'),
      btn('Não conseguiu', async () => {
        const n = Math.max(0, parseInt(dano.value, 10) || 0);
        const pv = await aplicarDanoPlayer(a.alvo, a, n);
        if (await salvar(() => dok('ataques', a.id).update({ estado: 'falhou', danoFinal: pv == null ? n : pv, fimTs: agora() }))) m.fechar();
      }, 'cm-mini cm-pri')], 'cm-modal-fixo');
  }
  // devolve os PV que ele perdeu (null se não deu pra aplicar)
  async function aplicarDanoPlayer(uid, a, n) {
    const f = fichaDe(uid); if (!f) return null;
    const r = contaDano(f.dados || {}, a, n);
    if (r.pv1 == null) { toast('Dano', `A ficha de ${nome(uid)} está sem Pontos de Vida. Ajuste na mão.`); return null; }
    if (!r.passa && !a.lesao && r.pb1 === r.pb0) return 0;
    const { dados, mud } = fichaComDano(f.dados || {}, a, r);
    if (R.tipo === 'player' && R.id === uid) { window.__fichaAplicar(dados, mud); R.base = assinatura(dados); }
    await salvar(() => dok('fichas', uid).set({ dados, ts: agora(), por: S.me, nome: dados.NOME || '' }));
    return r.passa;
  }
  // ----- alerta pra mesa -----
  function abrirAlerta() {
    const txt = h('textarea', { class: 'cm-ta', maxlength: 300, placeholder: 'Ex.: Combate começou! Todo mundo na ficha.' });
    const m = modal('Alertar players', [h('label', { class: 'cm-lbl' }, 'Mensagem', txt),
      h('div', { class: 'cm-sub', text: 'Aparece na tela de todos os players da sessão, por cima de tudo, e leva eles pra ficha.' })],
    [btn('Cancelar', () => m.fechar(), 'cm-mini'), btn('Alertar', async () => {
      if (await salvar(() => col('alertas').add({ texto: txt.value.trim(), ts: agora(), autor: S.me }))) { m.fechar(); toast('Alerta', 'Alerta enviado pra mesa.'); }
    }, 'cm-mini cm-pri')]);
    setTimeout(() => txt.focus(), 50);
  }

  // ----- ordem de jogada (só o mestre vê; a ficha da vez brilha) -----
  function abrirOrdem() {
    const o = ordem() || { lista: [], vez: 0, rodada: 1 };
    const atual = o.lista[o.vez];
    const lista = o.lista.filter((x) => x.tipo === 'player' || registroDe(x.tipo, x.id));
    const area = h('div', { class: 'cm-ordem' });
    const pinta = () => {
      const { players, inimigos } = todasFichas();
      const fora = [...players, ...inimigos].filter((x) => !lista.some((y) => y.tipo === x.tipo && y.id === x.id));
      const sel = h('select', { class: 'cm-in', 'aria-label': 'Adicionar ficha na ordem' }, h('option', { value: '', text: 'Adicionar ficha…' }),
        fora.map((x) => h('option', { value: `${x.tipo}:${x.id}`, text: `${TIPOS_FICHA[x.tipo]} · ${tituloFicha(x.tipo, x.id)}` })));
      sel.addEventListener('change', () => { if (!sel.value) return; const [t, i] = sel.value.split(':'); lista.push({ tipo: t, id: i }); pinta(); });
      rc(area,
        lista.length ? h('ol', { class: 'cm-ordem-lista' }, lista.map((x, k) => h('li', null,
          h('span', { class: 'cm-ordem-n', text: k + 1 }), h('span', { class: `cm-ml-tag cm-ml-${x.tipo}`, text: SIGLA[x.tipo] }),
          h('span', { class: 'cm-ordem-nome', text: tituloFicha(x.tipo, x.id) }),
          btn('↑', () => { [lista[k - 1], lista[k]] = [lista[k], lista[k - 1]]; pinta(); }, 'cm-mini', !k),
          btn('↓', () => { [lista[k + 1], lista[k]] = [lista[k], lista[k + 1]]; pinta(); }, 'cm-mini', k === lista.length - 1),
          btn('×', () => { lista.splice(k, 1); pinta(); }, 'cm-mini cm-perigo'))))
          : h('div', { class: 'cm-vazio', text: 'Ninguém na ordem ainda.' }),
        h('div', { class: 'cm-sub', text: 'Pra colocar mais fichas no combate, use “Adicionar aliado” ou “Adicionar inimigo”.' }));
    };
    pinta();
    const m = modal('Ordem de jogada', [h('div', { class: 'cm-sub', text: 'Coloque na ordem em que cada um joga. Na vez de alguém, a ficha dele brilha pra você.' }), area],
      [ordem() ? btn('Encerrar', async () => { if (await salvar(() => dok('mestreEstado', 'ordem').delete())) m.fechar(); }, 'cm-mini cm-perigo') : null,
        btn('Cancelar', () => m.fechar(), 'cm-mini'),
        btn('Salvar ordem', async () => {
          if (!lista.length) { toast('Ordem', 'Coloque pelo menos uma ficha.'); return; }
          const i = atual ? lista.findIndex((x) => x.tipo === atual.tipo && x.id === atual.id) : -1;
          if (await salvar(() => dok('mestreEstado', 'ordem').set({ lista, vez: Math.max(0, i), rodada: o.rodada || 1, ts: agora() }))) m.fechar();
        }, 'cm-mini cm-pri')]);
  }
  async function passarVez(d) {
    const o = ordem(); if (!o) return;
    let vez = o.vez + d, rodada = o.rodada || 1;
    if (vez >= o.lista.length) { vez = 0; rodada++; }
    if (vez < 0) { vez = o.lista.length - 1; rodada = Math.max(1, rodada - 1); }
    const novo = { ...o, vez, rodada, ts: agora() };
    S.d.ordem = novo; mudou();
    const x = o.lista[vez];
    if (R.id && registroDe(x.tipo, x.id)) abrirFicha(x.tipo, x.id); else if (R.id) pintarRemota();
    await salvar(() => dok('mestreEstado', 'ordem').set(novo));
  }

  // ----- lado do player: alertas e ataques chegam em qualquer tela -----
  function irPraFicha() {
    if (S.aberto) fechar();
    if (typeof openMenu === 'function') openMenu(false);
    const i = [...document.querySelectorAll('.sheet')].findIndex((x) => x.classList.contains('active'));
    if (i > 2 && typeof showPage === 'function') showPage(0);
  }
  function recebeuAlertas(sid, q) {
    const k = `cpr-com-alerta-${sid}`;
    let visto = 0; try { visto = +localStorage.getItem(k) || 0; } catch { /* ok */ }
    const novos = q.docs.map((d) => ({ id: d.id, ...d.data() })).filter((a) => a.ts > visto && a.ts > agora() - 15 * 60000).sort((a, b) => a.ts - b.ts);
    if (!novos.length) return;
    const ult = novos[novos.length - 1];
    try { localStorage.setItem(k, String(ult.ts)); } catch { /* ok */ }
    irPraFicha();
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch { /* ok */ }
    const m = modal('Aviso do mestre', h('div', { class: 'cm-alerta-txt', text: ult.texto || 'O mestre está chamando a mesa.' }), [btn('Ok', () => m.fechar(), 'cm-pri')], 'cm-modal-alerta cm-modal-fixo');
  }
  const ataqueAberto = new Set();
  function recebeuAtaques(sid, q) {
    const k = 'cpr-com-ataques';
    let vistos = {}; try { vistos = JSON.parse(localStorage.getItem(k) || '{}'); } catch { /* ok */ }
    for (const d of q.docs) {
      const a = { id: d.id, sid, ...d.data() };
      if (a.estado === 'pendente' && !ataqueAberto.has(a.id)) { ataqueAberto.add(a.id); mostrarAtaque(a); }
      else if ((a.estado === 'falhou' || a.estado === 'defendeu') && vistos[a.id] !== a.estado) {
        vistos[a.id] = a.estado;
        if ((a.fimTs || 0) > agora() - 15 * 60000) toast('Ataque', a.estado === 'defendeu' ? `O mestre decidiu: você se defendeu de ${a.de}. Sem dano.` : `O mestre decidiu: você não se defendeu de ${a.de}. −${a.danoFinal} PV${a.lesao ? ` e ${a.lesao}` : ''}.`);
      }
    }
    try { localStorage.setItem(k, JSON.stringify(vistos)); } catch { /* ok */ }
  }
  function mostrarAtaque(a) {
    irPraFicha();
    try { if (navigator.vibrate) navigator.vibrate(300); } catch { /* ok */ }
    const ref = naSessao(a.sid, 'ataques').doc(a.id);
    const ficha = window.__fichaLocal ? window.__fichaLocal() : {};
    const m = modal(`${a.de} ataca você`, [
      a.texto ? h('div', { class: 'cm-alerta-txt', text: a.texto }) : null,
      painelDano(ficha, a, contaDano(ficha, a)),
      h('div', { class: 'cm-sub', text: 'Se não aceitar, esta janela fecha pra você conferir as suas habilidades na ficha, e o mestre decide se você conseguiu se defender.' })],
    [btn('Não aceitar', async () => {
      if (await salvar(() => ref.update({ estado: 'contestado', respTs: agora() }))) { m.fechar(); irPraFicha(); if (typeof showPage === 'function') showPage(0); toast('Ataque', 'Você não aceitou. O mestre vai decidir se você conseguiu se defender.'); }
    }),
    btn('Aceitar', async () => {
      if (await salvar(() => ref.update({ estado: 'aceito', respTs: agora() }))) { m.fechar(); tomarDano(a); }
    }, 'cm-pri')], 'cm-modal-ataque cm-modal-fixo');
  }
  // o dano que o player aceitou: tira o que passou da armadura, gasta a armadura e anota a lesão
  function tomarDano(a) {
    const local = window.__fichaLocal ? window.__fichaLocal() : {};
    const r = contaDano(local, a);
    if (r.pv1 == null) { toast('Ataque', 'Seus Pontos de Vida estão em branco na ficha. Ajuste na mão.'); return; }
    const { dados, mud } = fichaComDano(local, a, r);
    window.__fichaAplicar(dados, mud);
    if (typeof save === 'function') save();
    toast('Ataque', textoConta(r, a.lesao));
  }

  // ===================== FICHAS DE DEMONSTRAÇÃO =====================
  // 3 players de exemplo, 3 NPCs e 3 monstros já preenchidos, pra ver como fica a mesa em combate.
  const PERICIA = {
    concentracao: 'NVL 1 ATENÇÃO', ocultar: 'NVL 2 ATENÇÃO', leitura: 'NVL 3 ATENÇÃO', percepcao: 'NVL 4 ATENÇÃO', rastrear: 'NVL 5 ATENÇÃO',
    atletismo: 'NVL 6 CORPORAIS', contorcionismo: 'NVL 7 CORPORAIS', resistencia: 'NVL 9 CORPORAIS', tortura: 'NVL 10 CORPORAIS', furtividade: 'NVL 11 CORPORAIS',
    dirigir: 'NVL 12 CONDUÇÃO', moto: 'NVL 15 CONDUÇÃO', burocracia: 'NVL 18 EDUCAÇÃO A', negocios: 'NVL 19 EDUCAÇÃO A', criminologia: 'NVL 21 EDUCAÇÃO A',
    criptografia: 'NVL 22 EDUCAÇÃO A', deducao: 'NVL 23 EDUCAÇÃO A', educacao: 'NVL 24 EDUCAÇÃO A', apostar: 'NVL 25 EDUCAÇÃO A', idiomaRuas: 'NVL SUB IDIOMA DAS RUAS',
    biblioteca: 'NVL 29 EDUCAÇÃO B', suaCasa: 'NVL SUB SUA CASA', estrategia: 'NVL 35 EDUCAÇÃO B', sobrevivencia: 'NVL 36 EDUCAÇÃO B',
    briga: 'NVL 37 LUTA', evasao: 'NVL 38 LUTA', artesMarciais: 'NVL 39 LUTA', armasBrancas: 'NVL 40 LUTA',
    automatica: 'NVL 45 ARMAS A', armasCurtas: 'NVL 46 ARMAS A', armasPesadas: 'NVL 47 ARMAS B', fuzil: 'NVL 48 ARMAS B',
    suborno: 'NVL 49 SOCIAIS', percepcaoHumana: 'NVL 51 SOCIAIS', interrogatorio: 'NVL 52 SOCIAIS', persuasao: 'NVL 53 SOCIAIS', malandragem: 'NVL 55 SOCIAIS', negociacao: 'NVL 56 SOCIAIS',
    tecBasica: 'NVL 59 TÉCNICAS', cibertec: 'NVL 60 TÉCNICAS', demolicoes: 'NVL 61 TÉCNICAS', eletronica: 'NVL 62 TÉCNICAS', primeirosSocorros: 'NVL 63 TÉCNICAS',
    falsificacao: 'NVL 64 TÉCNICAS', tecTerrestre: 'NVL 65 TÉCNICAS', medicamentos: 'NVL 67 TÉCNICAS', arrombamento: 'NVL 69 TÉCNICAS', furto: 'NVL 70 TÉCNICAS', tecArmas: 'NVL 72 TÉCNICAS',
  };
  // monta os dados de uma ficha: atributos, vida calculada como no livro (10 + 5 × metade de TCO+FVO, arredondada pra cima), perícias, armas, armadura e cyberware
  function fichaDemo(b) {
    const [INT, REF, DES, TEC, COOL, FVO, SOR, MOV, TCO, EMP] = b.atr;
    const pv = 10 + 5 * Math.ceil((TCO + FVO) / 2);
    const hum = b.humanidade != null ? b.humanidade : EMP * 10;
    const d = { NOME: b.nome, PAPEL: b.papel, 'HABILIDADE DO PAPEL': b.habilidade || '', NIVEL: String(b.nivel || ''), NOTAS: b.notas || '',
      INT, REF, DES, TEC, COOL, FVO, SOR, 'SOR TOTAL': SOR, MOV, TCO, EMP, 'EMP TOTAL': Math.floor(hum / 10),
      [PV]: b.pv != null ? b.pv : pv, 'PONTOS DE VIDA 1': pv, 'GRAVEMENTE FERIDO': Math.ceil(pv / 2), 'RESISTÊNCIA A MORTE': TCO,
      HUMANIDADE: hum, 'HUMANIDADE TOTAL': EMP * 10 };
    for (const [k, v] of Object.entries(b.pericias || {})) d[PERICIA[k]] = v;
    (b.armas || []).forEach(([arma, dano, mun, cdt, notas], i) => Object.assign(d, { [`ARMA ${i + 1}`]: arma, [`DANO ${i + 1}`]: dano, [`MUNIÇÃO ${i + 1}`]: mun, [`CDT ${i + 1}`]: cdt, [`NOTAS ${i + 1}`]: notas || '' }));
    (b.armadura || []).forEach(([parte, pb, pen], i) => Object.assign(d, { [`ARMADURA ${i + 1}`]: parte, [`PB ${i + 1}`]: pb, [`PENALIDADE ${i + 1}`]: pen || '' }));
    (b.equip || []).forEach((e, i) => { d[`EQUIPAMENTO ${i + 1}`] = e; });
    for (const [lugar, itens] of Object.entries(b.cyber || {})) {
      const caixa = `CAIXA DE SELEÇÃO ${lugar}`;
      itens.forEach(([nomeC, dados], i) => { d[`${lugar} ${i + 1}`] = nomeC; d[`DADOS ${lugar} ${i + 1}`] = dados; });
      if (/^(CIBERÁUDIO|CIBERÓPTICO|CIBERBRAÇO|CIBERPERNA|EQUIPAMENTO NEURAL)/.test(lugar)) d[caixa] = true;
    }
    Object.assign(d, b.extra || {});
    for (const k of Object.keys(d)) if (typeof d[k] === 'number') d[k] = String(d[k]);
    return d;
  }
  const DEMOS = [
    // ----- players de exemplo -----
    ['demo', 'aliado', { nome: 'Vex', papel: 'Solo', habilidade: 'Consciência de Combate', nivel: 4, atr: [5, 8, 6, 4, 6, 5, 4, 6, 7, 4],
      notas: 'Ex-segurança corporativa. Fala pouco, atira primeiro.',
      pericias: { concentracao: 2, percepcao: 4, atletismo: 4, resistencia: 4, furtividade: 3, idiomaRuas: 2, suaCasa: 2, briga: 4, evasao: 6, armasBrancas: 4, armasCurtas: 6, fuzil: 6, interrogatorio: 2, primeirosSocorros: 2 },
      armas: [['Pistola pesada', '3d6', '8', '2'], ['Fuzil de assalto', '5d6', '25', '1', 'Mira teleóptica'], ['Faca de combate', '1d6', '—', '2']],
      armadura: [['Corpo — jaqueta blindada leve', 11, '0'], ['Cabeça — capacete leve', 11, '0']],
      equip: ['Agenda (celular)', 'Lanterna', 'Kit de munição extra'],
      cyber: { 'CIBERÓPTICO DIREITO': [['Cibervisão', 'Base pro olho']], 'CIBERÓPTICO ESQUERDO': [['Mira teleóptica', '+1 em ataques a distância']], 'CYBERWARE INTERNO': [['Biomonitor', 'Mostra a própria vida']] },
      extra: { DINHEIRO: '1.200 eb', 'ORIGENS CULTURAIS': 'Norte-americana', PERSONALIDADE: 'Fria e calculista', 'OBJETIVO DE VIDA': 'Pagar a dívida com quem salvou a vida dela' } }],
    ['demo', 'aliado', { nome: 'Pixel', papel: 'Netrunner', habilidade: 'Interface', nivel: 4, atr: [8, 6, 6, 6, 4, 6, 5, 5, 4, 5],
      notas: 'Hacker de dezenove anos que nunca saiu do bairro.',
      pericias: { concentracao: 4, percepcao: 4, atletismo: 2, furtividade: 4, criptografia: 4, deducao: 2, educacao: 4, idiomaRuas: 2, biblioteca: 4, suaCasa: 4, evasao: 4, armasCurtas: 4, tecBasica: 6, cibertec: 4, eletronica: 6 },
      armas: [['Pistola média', '2d6', '12', '2']],
      armadura: [['Corpo — roupa blindada', 7, '0']],
      equip: ['Deck de cyberdeck', 'Óculos de RV', 'Agenda (celular)', 'Ferramentas de técnico'],
      cyber: { 'EQUIPAMENTO NEURAL': [['Plugue neural', 'Liga no cyberdeck'], ['Porta de interface', '+2 vias de dados']], 'CYBERWARE INTERNO': [['Filtro tóxico', 'Ignora venenos no ar']] },
      extra: { DINHEIRO: '800 eb', PERSONALIDADE: 'Curiosa e impulsiva', 'OBJETIVO DE VIDA': 'Entrar na rede da corporação que despejou a família' } }],
    ['demo', 'aliado', { nome: 'Doc Brasa', papel: 'Medtech', habilidade: 'Medicina', nivel: 4, atr: [7, 5, 6, 8, 5, 6, 5, 6, 5, 7],
      notas: 'Médico de rua. Atende qualquer um que pagar, e alguns que não podem.',
      pericias: { concentracao: 2, percepcao: 4, resistencia: 2, educacao: 4, idiomaRuas: 2, biblioteca: 4, suaCasa: 4, evasao: 2, armasCurtas: 4, percepcaoHumana: 4, persuasao: 2, tecBasica: 4, cibertec: 6, primeirosSocorros: 6, medicamentos: 6 },
      armas: [['Pistola leve', '1d6', '12', '2'], ['Bisturi', '1d6', '—', '2']],
      armadura: [['Corpo — jaqueta blindada leve', 11, '0']],
      equip: ['Maleta de medtech', 'Spray de cura (4 doses)', 'Criobolsa', 'Agenda (celular)'],
      cyber: { 'CIBERBRAÇO DIREITO': [['Ciberbraço', 'Mão firme pra cirurgia'], ['Ferramenta médica embutida', '+2 em Primeiros Socorros']] },
      extra: { DINHEIRO: '2.000 eb', PERSONALIDADE: 'Calmo e irônico', 'OBJETIVO DE VIDA': 'Abrir uma clínica de verdade no bairro' } }],
    // ----- NPCs -----
    ['npc', 'aliado', { nome: 'Kira Volt', papel: 'Informante', habilidade: 'Operação', nivel: 3, atr: [7, 5, 6, 5, 7, 5, 6, 5, 4, 7],
      notas: 'Atende nos fundos do Bar Curto-Circuito. Cobra adiantado e nunca diz quem contou.',
      pericias: { percepcao: 6, furtividade: 4, idiomaRuas: 4, suaCasa: 6, negocios: 4, evasao: 4, armasCurtas: 4, suborno: 6, percepcaoHumana: 6, persuasao: 6, malandragem: 4, negociacao: 6 },
      armas: [['Pistola média', '2d6', '12', '2']], armadura: [['Corpo — roupa blindada', 7, '0']], extra: { DINHEIRO: 'Bastante, mas nunca no bolso' } }],
    ['npc', 'inimigo', { nome: 'Sargento Okada', papel: 'Policial', habilidade: 'Autoridade', nivel: 4, atr: [6, 7, 6, 4, 7, 7, 4, 6, 7, 4],
      notas: 'Comanda a patrulha do cais. Aceita propina, mas nunca a mesma duas vezes.',
      pericias: { percepcao: 6, atletismo: 4, resistencia: 4, dirigir: 6, criminologia: 6, briga: 4, evasao: 4, armasCurtas: 6, fuzil: 4, interrogatorio: 6, suborno: 2 },
      armas: [['Pistola pesada', '3d6', '8', '2'], ['Escopeta', '5d6', '4', '1'], ['Cassetete', '1d6', '—', '2']],
      armadura: [['Corpo — colete blindado médio', 12, '-2'], ['Cabeça — capacete', 12, '-2']] }],
    ['npc', 'aliado', { nome: 'Tio Zé da Oficina', papel: 'Techie', habilidade: 'Fabricar', nivel: 3, atr: [7, 4, 7, 8, 5, 6, 5, 4, 6, 5],
      notas: 'Conserta qualquer coisa com fita, solda e paciência. Gosta de quem traz café.',
      pericias: { percepcao: 4, idiomaRuas: 2, suaCasa: 6, armasCurtas: 2, negociacao: 4, tecBasica: 6, cibertec: 4, eletronica: 6, tecTerrestre: 6, tecArmas: 6, demolicoes: 2 },
      armas: [['Chave inglesa', '2d6', '—', '1'], ['Escopeta de cano serrado', '5d6', '2', '1']], armadura: [['Corpo — avental de couro', 4, '0']] }],
    // ----- monstros -----
    ['monstro', 'inimigo', { nome: 'Navalha', papel: 'Ciberpsicopata', habilidade: '', nivel: 6, atr: [4, 8, 8, 3, 6, 8, 3, 7, 10, 2], humanidade: 4,
      notas: 'Perdeu o controle depois do quinto implante. Ataca qualquer coisa que se mexe.',
      pericias: { percepcao: 6, atletismo: 6, resistencia: 6, furtividade: 4, briga: 8, evasao: 6, artesMarciais: 6, armasBrancas: 8, automatica: 4 },
      armas: [['Lâminas de ciberbraço (x2)', '3d6', '—', '2', 'Ignora metade da armadura'], ['Submetralhadora', '2d6', '40', '1', 'Rajada 3d6']],
      armadura: [['Pele blindada subdérmica', 11, '0']],
      cyber: { 'CIBERBRAÇO ESQUERDO': [['Ciberbraço', 'Força bruta'], ['Lâminas retráteis', '3d6']], 'CIBERBRAÇO DIREITO': [['Ciberbraço', 'Força bruta'], ['Lâminas retráteis', '3d6']], 'CYBERWARE INTERNO': [['Reforço de reflexos', '+1 iniciativa'], ['Pele subdérmica', 'PB 11']], BORGWARE: [['Estrutura óssea reforçada', '+2 em Resistência']] } }],
    ['monstro', 'inimigo', { nome: 'Capanga dos Ossos de Cromo', papel: 'Gangue', nivel: 2, atr: [3, 6, 5, 3, 4, 4, 3, 5, 6, 3],
      notas: 'Gangue de rua do Mercado Underground. Andam em grupos de três a cinco.',
      pericias: { percepcao: 2, atletismo: 4, briga: 6, evasao: 4, armasBrancas: 4, armasCurtas: 6, automatica: 4, malandragem: 4 },
      armas: [['Pistola média', '2d6', '12', '2'], ['Taco com pregos', '2d6', '—', '2']], armadura: [['Corpo — jaqueta blindada leve', 11, '0']] }],
    ['monstro', 'inimigo', { nome: 'Drone de segurança', papel: 'Máquina', nivel: 3, atr: [3, 7, 6, 0, 0, 0, 0, 8, 4, 0], pv: 25, humanidade: 0,
      notas: 'Patrulha os prédios do Centro Corporativo. Dispara um aviso antes de atirar.',
      pericias: { percepcao: 6, evasao: 4, automatica: 6 },
      armas: [['Submetralhadora acoplada', '2d6', '30', '1', 'Rajada 3d6']], armadura: [['Carcaça', 11, '0']], extra: { 'PONTOS DE VIDA 1': '25' } }],
  ];
  async function criarDemos(sidNova) {
    // ids fixos: criar de novo só refaz as fichas de demonstração. Na sessão que acabou de ser criada (sidNova, ainda
    // no lobby) elas vão pro Firestore e o servidor da sala traz quando o mestre abrir; dentro da sala, pelo dok()
    const ref = (id) => (sidNova ? S.db.doc(`data/users/${S.me}/s-${sidNova}/fichasMestre/${id}`) : dok('fichasMestre', id));
    const t = agora();
    for (const [i, [tipo, lado, b]] of DEMOS.entries()) {
      const dados = fichaDemo(b);
      await ref(`demo-${i + 1}`).set({ tipo, lado, demo: true, dados, ts: t + i, por: S.me, nome: dados.NOME });
    }
  }

  SECOES.ferramentas = {
    montar(w) {
      const ver = S.ferrVer === 'combate' || ((S.ferrVer === 'geradores' || S.ferrVer === 'netrun') && SISTEMA.geradores) ? S.ferrVer : 'fichas';
      S.ferrVer = ver;
      w.append(h('div', { class: 'cm-h' }, h('h2', { text: { combate: 'Combate', geradores: 'Geradores', netrun: 'Netrun' }[ver] || 'Fichas' })));
      S.ui.area = h('div', { class: 'cm-fb-area' });
      w.append(S.ui.area);
    },
    atualizar() {
      if (!S.mestre) { rc(S.ui.area, h('div', { class: 'cm-vazio', text: 'Só o mestre vê esta parte.' })); return; }
      if (S.ferrVer === 'combate') { pintarCombate(); return; }
      if (S.ferrVer === 'geradores' && SISTEMA.geradores) { pintarGeradores(); return; }
      if (S.ferrVer === 'netrun' && SISTEMA.geradores) { pintarNetrun(); return; }
      const players = membrosSala();
      const doTipo = (t) => (S.d.fichasM || []).filter((f) => f.tipo === t).sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
      const real = (t) => (t === 'player' ? 0 : 1);
      const blocos = (xs, pjPrimeiro) => xs.filter(([t, i]) => !morta(t, i))
        .sort((a, b) => (pjPrimeiro ? real(a[0]) - real(b[0]) : 0) || pesoF(a[0], a[1]) - pesoF(b[0], b[1])).map(([t, i]) => blocoFicha(t, i, { olho: true }));
      const todasT = [...players.map((u) => ['player', u]), ...(S.d.fichasM || []).slice().sort((a, b) => (a.nome || '').localeCompare(b.nome || '')).map((f) => [f.tipo, f.id])];
      const mortos = todasT.filter(([t, i]) => morta(t, i)).sort((a, b) => pesoF(a[0], a[1]) - pesoF(b[0], b[1])).map(([t, i]) => blocoFicha(t, i, { olho: true }));
      const vivos = (t) => doTipo(t).filter((f) => !morta(f.tipo, f.id)).length;
      const grupo = (tit, itens, vazio) => h('div', { class: 'cm-fb-grupo' },
        h('div', { class: 'cm-faixa', text: tit }),
        h('div', { class: 'cm-fb-grade' }, itens.length ? itens : h('div', { class: 'cm-vazio', text: vazio })));
      rc(S.ui.area,
        nota('Fichas na mesa', (SISTEMA.fichaRapida ? 'Um clique abre a ficha rápida; dois cliques abrem a completa. ' : 'Toque numa ficha pra abrir e mexer à vontade. ') + 'O que você muda na de player chega nele na hora; as de NPC e monstro só você vê.'),
        !SISTEMA.recursos.demonstracao ? null : h('div', { class: 'cm-row' }, (S.d.fichasM || []).some((f) => f.demo)
          ? btn('Apagar as fichas de demonstração', async () => { if (await confirmar('Apagar as 9 fichas de demonstração?', 'Apagar')) await salvar(async () => { for (const f of S.d.fichasM.filter((x) => x.demo)) { if (R.id === f.id) sairRemota(true); await dok('fichasMestre', f.id).delete(); } }); }, 'cm-mini')
          : btn('Criar fichas de demonstração', async () => { if (await salvar(() => criarDemos())) toast('Fichas', '3 players, 3 NPCs e 3 monstros de demonstração criados.'); }, 'cm-mini cm-pri')),
        grupo(`Players (${players.filter((u) => !morta('player', u)).length + vivos('demo')})`, blocos([...players.map((u) => ['player', u]), ...doTipo('demo').map((f) => ['demo', f.id])], true), 'Ninguém na mesa ainda.'),
        grupo(`NPCs (${vivos('npc')})`, [...blocos(doTipo('npc').map((f) => ['npc', f.id])), blocoNovo('npc')]),
        grupo(`Monstros (${vivos('monstro')})`, [...blocos(doTipo('monstro').map((f) => ['monstro', f.id])), blocoNovo('monstro')]),
        h('div', { class: 'cm-fb-grupo cm-fb-mortos' }, h('div', { class: 'cm-faixa cm-faixa-mortos' }, caveira(), ` Mortos (${mortos.length})`),
          h('div', { class: 'cm-fb-grade' }, mortos.length ? mortos : h('div', { class: 'cm-vazio', text: 'Ninguém morreu ainda. Use a caveira no canto de uma ficha pra marcar como morta (ou zere os Pontos de Vida).' }))));
    },
  };
  // ----- fichas ocultas (o mestre esconde da lista de fichas; ficam transparentes) -----
  // ficha morta: Pontos de Vida em 0 (ou menos)
  const pvZerado = (tipo, id) => { const d = ((registroDe(tipo, id) || {}).dados) || {}; const pv = parseInt(d[PV], 10); return !isNaN(pv) && pv <= 0; };
  const morta = (tipo, id) => marcada('mortas', tipo, id) || pvZerado(tipo, id);
  const favorita = (tipo, id) => marcada('favoritas', tipo, id);
  const CAVEIRA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c-4.7 0-8 3.2-8 7.6 0 2.6 1.2 4.4 2.8 5.5V19a1 1 0 0 0 1 1h1.4v1.5h1.6V20h2.4v1.5h1.6V20h1.4a1 1 0 0 0 1-1v-3.4c1.6-1.1 2.8-2.9 2.8-5.5 0-4.4-3.3-7.6-8-7.6z" fill="currentColor"/><circle cx="8.7" cy="11" r="2.1" fill="#fff"/><circle cx="15.3" cy="11" r="2.1" fill="#fff"/><path d="M12 13.6l-1.3 2.4h2.6z" fill="#fff"/></svg>';
  const caveira = (cls = 'cm-caveira') => { const e = h('span', { class: cls, title: 'Morta', 'aria-label': 'Morta' }); e.innerHTML = CAVEIRA; return e; };
  const chaveF = (tipo, id) => `${tipo}:${id}`;
  const marcada = (doc, tipo, id) => !!(S.d[doc] || {})[chaveF(tipo, id)];
  const oculta = (tipo, id) => marcada('ocultas', tipo, id);
  async function alternarMarca(doc, tipo, id) {
    const o = { ...(S.d[doc] || {}) }, k = chaveF(tipo, id);
    if (o[k]) delete o[k]; else o[k] = true;
    S.d[doc] = o; mudou();
    await salvar(() => dok('mestreEstado', doc).set(o));
  }
  const alternarOculta = (tipo, id) => alternarMarca('ocultas', tipo, id);
  // ordem dentro de um grupo: estrelinha na frente, ocultas no fim
  const pesoF = (tipo, id) => (favorita(tipo, id) ? 0 : 1) + (oculta(tipo, id) ? 2 : 0);
  const ESTRELA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" fill="FILL" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  const OLHO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const OLHO_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 3l18 18" stroke="currentColor" stroke-width="2"/></svg>';

  // ----- quem está no combate: só o que o mestre coloca (a ordem de jogada) -----
  async function salvarOrdem(lista, vez, rodada) {
    if (!lista.length) { S.d.ordem = null; mudou(); await salvar(() => dok('mestreEstado', 'ordem').delete()); return; }
    const novo = { lista, vez: Math.min(Math.max(0, vez), lista.length - 1), rodada: rodada || 1, ts: agora() };
    S.d.ordem = novo; mudou();
    await salvar(() => dok('mestreEstado', 'ordem').set(novo));
  }
  async function tirarDoCombate(x) {
    const o = ordem(); if (!o) return;
    const i = o.lista.findIndex((y) => y.tipo === x.tipo && y.id === x.id); if (i < 0) return;
    const lista = o.lista.filter((_, k) => k !== i);
    await salvarOrdem(lista, i < o.vez ? o.vez - 1 : (o.vez >= lista.length ? 0 : o.vez), o.rodada);
  }
  async function colocarNoCombate(itens, lado) {
    const o = ordem();
    const lista = [...(o ? o.lista : []), ...itens.map((x) => ({ tipo: x.tipo, id: x.id }))];
    // NPC e monstro entram no lado de onde o mestre adicionou
    for (const x of itens) {
      const f = x.tipo !== 'player' && fichaM(x.id);
      if (f && ladoDe(x.tipo, x.id) !== lado) { const { id: _i, ...resto } = f; await salvar(() => dok('fichasMestre', x.id).set({ ...resto, lado })); }
    }
    await salvarOrdem(lista, o ? o.vez : 0, o ? o.rodada : 1);
  }
  function abrirAddCombate(lado) {
    const o = ordem();
    const dentro = new Set((o ? o.lista : []).map((x) => chaveF(x.tipo, x.id)));
    const { players, inimigos } = todasFichas();
    const todos = [...players, ...inimigos].filter((x) => !dentro.has(chaveF(x.tipo, x.id)));
    const F = { q: '', tipo: lado === 'aliado' ? 'todos' : 'inimigos', min: '', max: '', quando: 'qualquer', ordem: 'recente', ocultas: false };
    const marcados = new Set();
    const nivelDe = (x) => parseInt((((registroDe(x.tipo, x.id) || {}).dados) || {}).NIVEL, 10);
    const lista = h('div', { class: 'cm-add-lista' });
    const cont = h('span', { class: 'cm-sub' });
    const botao = btn('Adicionar ao combate', async () => {
      const it = todos.filter((x) => marcados.has(chaveF(x.tipo, x.id)));
      if (!it.length) { toast('Combate', 'Marque pelo menos uma ficha.'); return; }
      m.fechar(); await colocarNoCombate(it, lado);
      toast('Combate', it.length === 1 ? `${tituloFicha(it[0].tipo, it[0].id)} entrou no combate.` : `${it.length} fichas entraram no combate.`);
    }, 'cm-mini cm-pri');
    const pinta = () => {
      let it = todos.filter((x) => {
        const reg = registroDe(x.tipo, x.id);
        if (!F.ocultas && oculta(x.tipo, x.id)) return false;
        const pj = x.tipo === 'player' || x.tipo === 'demo';
        if (F.tipo === 'player' && !pj) return false;
        if (F.tipo === 'inimigos' && pj) return false;
        if ((F.tipo === 'npc' || F.tipo === 'monstro') && x.tipo !== F.tipo) return false;
        if (F.q && !norm(tituloFicha(x.tipo, x.id)).includes(norm(F.q))) return false;
        const n = nivelDe(x);
        if (F.min !== '' && !(n >= +F.min)) return false;
        if (F.max !== '' && !(n <= +F.max)) return false;
        const ts = (reg && reg.ts) || 0;
        if (F.quando === 'dia' && ts < agora() - 864e5) return false;
        if (F.quando === 'semana' && ts < agora() - 7 * 864e5) return false;
        return true;
      });
      const ts = (x) => ((registroDe(x.tipo, x.id) || {}).ts || 0);
      const fv = (x) => (favorita(x.tipo, x.id) ? 0 : 1);
      it.sort(F.ordem === 'nome' ? (a, b) => fv(a) - fv(b) || tituloFicha(a.tipo, a.id).localeCompare(tituloFicha(b.tipo, b.id))
        : F.ordem === 'nivel' ? (a, b) => fv(a) - fv(b) || (nivelDe(b) || 0) - (nivelDe(a) || 0) : (a, b) => fv(a) - fv(b) || ts(b) - ts(a));
      rc(lista, it.length ? it.map((x) => {
        const reg = registroDe(x.tipo, x.id), d = (reg && reg.dados) || {}, k = chaveF(x.tipo, x.id);
        const cb = h('input', { type: 'checkbox' }); cb.checked = marcados.has(k);
        cb.addEventListener('change', () => { if (cb.checked) marcados.add(k); else marcados.delete(k); conta(); });
        return h('label', { class: 'cm-add-item' + (oculta(x.tipo, x.id) ? ' cm-add-oculta' : '') }, cb,
          h('span', { class: `cm-ml-tag cm-ml-${x.tipo}`, text: SIGLA[x.tipo] }),
          favorita(x.tipo, x.id) ? h('span', { class: 'cm-add-fav', title: 'Sempre na frente' }, icone('estrela')) : null,
          morta(x.tipo, x.id) ? caveira('cm-caveira cm-add-cav') : null,
          h('span', { class: 'cm-add-txt' }, h('b', { text: tituloFicha(x.tipo, x.id) + (morta(x.tipo, x.id) ? ' (morta)' : '') }),
            h('small', { text: [d.PAPEL, d.NIVEL ? `nível ${d.NIVEL}` : null, d[PV] ? `PV ${d[PV]}` : null, reg ? `alterada ${quando(reg.ts)}` : 'ficha ainda não chegou'].filter(Boolean).join(' · ') })));
      }) : h('div', { class: 'cm-vazio', text: todos.length ? 'Nenhuma ficha com esses filtros.' : 'Todas as fichas já estão no combate.' }));
      conta();
    };
    const conta = () => { cont.textContent = marcados.size ? `${marcados.size} marcada${marcados.size === 1 ? '' : 's'}` : ''; botao.textContent = marcados.size ? `Adicionar ao combate (${marcados.size})` : 'Adicionar ao combate'; };
    const campo = (rot, el, chave, ev = 'input') => { el.addEventListener(ev, () => { F[chave] = el.type === 'checkbox' ? el.checked : el.value; pinta(); }); return h('label', { class: 'cm-lbl' }, rot, el); };
    const sel = (ops, v) => { const s = h('select', { class: 'cm-in' }, ops.map(([val, txt]) => h('option', { value: val, text: txt, selected: val === v }))); return s; };
    const busca = h('input', { class: 'cm-in', type: 'search', placeholder: 'Nome da ficha' });
    const minI = h('input', { class: 'cm-in', type: 'number', min: '0', inputmode: 'numeric', placeholder: 'de' });
    const maxI = h('input', { class: 'cm-in', type: 'number', min: '0', inputmode: 'numeric', placeholder: 'até' });
    const ocI = h('input', { type: 'checkbox' });
    const m = modal(lado === 'aliado' ? 'Adicionar aliado ao combate' : 'Adicionar inimigo ao combate', [
      h('div', { class: 'cm-add-filtros' },
        campo('Buscar', busca, 'q'),
        campo('Tipo', sel([['todos', 'Todos'], ['player', 'Players'], ['inimigos', 'NPCs e monstros'], ['npc', 'Só NPCs'], ['monstro', 'Só monstros']], F.tipo), 'tipo', 'change'),
        h('div', { class: 'cm-lbl' }, 'Nível', h('div', { class: 'cm-add-nivel' }, minI, h('span', { text: 'a' }), maxI)),
        campo('Alteração', sel([['qualquer', 'Qualquer data'], ['dia', 'Últimas 24 horas'], ['semana', 'Últimos 7 dias']], F.quando), 'quando', 'change'),
        campo('Ordenar', sel([['recente', 'Mais recente'], ['nome', 'Nome'], ['nivel', 'Nível']], F.ordem), 'ordem', 'change')),
      h('label', { class: 'cm-row cm-check' }, ocI, 'Mostrar fichas ocultas'),
      lista],
    [cont, h('span', { style: 'flex:1' }), btn('Cancelar', () => m.fechar(), 'cm-mini'), botao], 'cm-modal-add');
    minI.addEventListener('input', () => { F.min = minI.value; pinta(); });
    maxI.addEventListener('input', () => { F.max = maxI.value; pinta(); });
    ocI.addEventListener('change', () => { F.ocultas = ocI.checked; pinta(); });
    pinta();
    setTimeout(() => busca.focus(), 50);
  }

  // ===================== GERADORES DO MESTRE (Ferramentas › Geradores) =====================
  // Inimigos (as fichas prontas do livro, por nível), encontro (as tabelas de d100) e Arquitetura NET (andares, galhos e
  // o que tem em cada andar). Tudo sai do PDF do livro que o mestre pôs em Livros, na hora, e fica só na memória: nada
  // do livro vai pro site nem pro banco. O que é do sistema (páginas, como um inimigo vira ficha) está em
  // SISTEMA.geradores (sistemas/<id>/geradores.js); a leitura do PDF, em scripts/geradores/ler.js.
  const G = { aba: 'inimigos', nivel: null, quantos: '', como: 'npc', sorteados: [], tabela: 0, encontro: null, dif: null, arq: null, lidos: {} };
  const gerCfg = () => SISTEMA.geradores || null;
  const dado = (n) => 1 + Math.floor(Math.random() * n);
  // o livro: o Livro Básico, se estiver no aparelho; senão o escolhido na Criação rápida
  function livroGer() {
    const cfg = gerCfg(), cr = window.__criacaoRapida;
    if (cfg && cfg.livro && typeof LIVROS !== 'undefined' && LIVROS[cfg.livro] && LIVROS[cfg.livro].local) return cfg.livro;
    return cr && cr.livroEscolhido ? cr.livroEscolhido() : null;
  }
  async function paginasDoLivro(L, de, ate) {
    const cr = window.__criacaoRapida, out = [];
    for (let p = de; p <= ate; p++) out.push({ pag: p, itens: await window.__livroItensPag(L, cr && cr.paginaNoPdf ? await cr.paginaNoPdf(L, p) : p) });
    return out;
  }
  // lê uma vez por livro (inimigos, encontros, net) e guarda na memória
  function lerGer(qual) {
    const L = livroGer(), cfg = gerCfg();
    if (!L || !cfg || !window.__livroItensPag) return Promise.resolve(null);
    const k = `${L}:${qual}`;
    if (G.lidos[k]) return G.lidos[k];
    const ler = async () => {
      if (qual === 'inimigos') return npcsDasPaginas(await paginasDoLivro(L, cfg.inimigos.de, cfg.inimigos.ate));
      if (qual === 'encontros') return encontrosDasPaginas(await paginasDoLivro(L, cfg.encontros.de, cfg.encontros.ate));
      const [pg] = await paginasDoLivro(L, cfg.net.pag, cfg.net.pag), tabs = tabelasDaPagina(pg.itens);
      const lobby = tabs.find((t) => t.linhas.length && t.linhas[0].de === 1 && t.colunas.length === 1);
      const outros = tabs.find((t) => t.linhas.length && (t.rolagem === '3d6' || t.linhas[0].de === 3) && t.colunas.length >= 2);
      return lobby && outros ? { lobby, outros } : null;
    };
    G.lidos[k] = ler().catch(() => null);
    return G.lidos[k];
  }

  // ---------- tela ----------
  function pintarGeradores() {
    if (S.ui.ger && S.ui.ger.isConnected) return; // os dados da sessão mudam o tempo todo; aqui nada depende deles
    S.ui.ger = h('div', { class: 'cm-ger' });
    rc(S.ui.area, S.ui.ger);
    desenharGer();
  }
  function desenharGer() {
    const raiz = S.ui.ger; if (!raiz) return;
    const L = livroGer();
    const abas = [['inimigos', 'Inimigos'], ['encontro', 'Encontro'], ['net', 'Arquitetura NET']];
    const seg = h('div', { class: 'cm-ger-seg', role: 'tablist' }, abas.map(([k, n]) => h('button', { type: 'button', role: 'tab', class: 'cm-ger-seg-b' + (G.aba === k ? ' on' : ''), 'aria-selected': String(G.aba === k),
      onclick: () => { G.aba = k; desenharGer(); } }, n)));
    const corpoG = h('div', { class: 'cm-ger-corpo' });
    rc(raiz, nota('Do livro, na hora', 'Sorteia das tabelas do livro: inimigos prontos por nível, o encontro da hora e a Arquitetura NET. Tudo sai do PDF do livro no seu aparelho.'), seg, corpoG);
    if (!L) {
      rc(corpoG, h('div', { class: 'cm-vazio cm-ger-sem', text: 'Pra usar os geradores, adicione o PDF do Livro Básico em Livros (na ficha). O arquivo fica só no seu aparelho.' }));
      return;
    }
    if (G.aba === 'encontro') pintarEncontro(corpoG);
    else if (G.aba === 'net') pintarNet(corpoG);
    else pintarInimigos(corpoG);
  }
  const lendo = (box) => rc(box, h('div', { class: 'cm-vazio', text: 'Lendo o livro…' }));
  const segDe = (opcoes, atual, mudar, rot) => h('div', { class: 'cm-ger-seg cm-ger-seg-mini', role: 'group', 'aria-label': rot },
    opcoes.map(([k, n]) => h('button', { type: 'button', class: 'cm-ger-seg-b' + (atual === k ? ' on' : ''), 'aria-pressed': String(atual === k), onclick: () => mudar(k) }, n)));
  // campo com nome em cima (div, não label: um label com botões dentro aperta o primeiro quando tocam no nome)
  const campoG = (rot, el) => h(el.tagName === 'INPUT' ? 'label' : 'div', { class: 'cm-ger-campo' }, h('span', { text: rot }), el);

  // ---------- inimigos ----------
  const NIVEIS_G = () => gerCfg().niveis || {};
  const players = () => Math.max(1, membrosSala().length);
  // quantos o livro sugere pro nível com os players da mesa
  function sugestao(nivel) {
    const n = NIVEIS_G()[nivel];
    if (!n) return 1;
    return n.total || Math.max(1, Math.floor(players() * n.porPlayer));
  }
  async function pintarInimigos(box) {
    lendo(box);
    const npcs = await lerGer('inimigos');
    if (G.aba !== 'inimigos' || !box.isConnected) return;
    if (!npcs || !npcs.length) {
      const c = gerCfg().inimigos;
      rc(box, h('div', { class: 'cm-vazio', text: `Não achei as fichas prontas de inimigos nas páginas ${c.de} a ${c.ate} do livro.` }));
      return;
    }
    const niveis = Object.entries(NIVEIS_G()).filter(([k]) => npcs.some((n) => n.nivel === k));
    if (G.nivel == null) G.nivel = niveis.length ? niveis[0][0] : 'todos';
    const qt = h('input', { type: 'number', min: '1', max: '20', class: 'cm-ger-num', 'aria-label': 'Quantos inimigos', value: G.quantos || String(sugestao(G.nivel)) });
    qt.addEventListener('input', () => { G.quantos = qt.value; });
    const dica = () => {
      const n = NIVEIS_G()[G.nivel];
      return n ? `O livro sugere ${sugestao(G.nivel)} ${sugestao(G.nivel) === 1 ? n.um.toLowerCase() : n.nome.toLowerCase()} pra ${players()} ${players() === 1 ? 'player' : 'players'}.` : '';
    };
    const doNivel = (k) => npcs.filter((n) => k === 'todos' || n.nivel === k);
    const sortear = () => {
      const lista = doNivel(G.nivel), n = Math.max(1, Math.min(20, parseInt(qt.value, 10) || 1));
      G.sorteados = lista.length ? Array.from({ length: n }, () => lista[dado(lista.length) - 1]) : [];
      pintarInimigos(box);
    };
    const cartoes = G.sorteados.map((npc, i) => cartaoNpc(npc, () => { const lista = doNivel(G.nivel); G.sorteados[i] = lista[dado(lista.length) - 1]; pintarInimigos(box); }));
    rc(box,
      h('div', { class: 'cm-ger-ctrl' },
        campoG('Nível', segDe([...niveis.map(([k, n]) => [k, n.nome]), ['todos', 'Qualquer']], G.nivel, (k) => { G.nivel = k; G.quantos = ''; G.sorteados = []; pintarInimigos(box); }, 'Nível dos inimigos')),
        campoG('Quantos', qt),
        campoG('Criar a ficha como', segDe([['npc', 'NPC'], ['monstro', 'Monstro']], G.como, (k) => { G.como = k; pintarInimigos(box); }, 'Criar a ficha como'))),
      h('p', { class: 'cm-ger-dica', text: dica() }),
      h('div', { class: 'cm-row' }, btn(G.sorteados.length ? 'Sortear de novo' : 'Sortear', sortear, 'cm-pri'),
        G.sorteados.length > 1 ? btn(`Criar as ${G.sorteados.length} fichas`, () => criarFichas(G.sorteados)) : null),
      cartoes.length ? h('div', { class: 'cm-ger-grade' }, cartoes) : h('div', { class: 'cm-vazio', text: `${doNivel(G.nivel).length} fichas prontas nesse nível. Toque em Sortear.` }));
  }
  const ROT_ATR = [['INT', 'INT'], ['REF', 'REF'], ['DES', 'DES'], ['TEC', 'TEC'], ['COOL', 'CAR'], ['FVO', 'VON'], ['SOR', 'SOR'], ['MOV', 'MOV'], ['TCO', 'BODY'], ['EMP', 'EMP']];
  const tituloNpc = (t) => String(t || '').replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase());
  function cartaoNpc(npc, trocar) {
    const nv = NIVEIS_G()[npc.nivel], a = npc.armadura || {};
    const linhaG = (rot, txt) => (txt ? h('p', { class: 'cm-ger-lin' }, h('b', { text: rot }), ' ', txt) : null);
    const arm = a.tipo || a.corpo != null ? `${a.tipo || '—'} · PB ${a.cabeca ?? '—'} cabeça, ${a.corpo ?? '—'} corpo${npc.penalidade ? ` · −${npc.penalidade} REF/DES/MOV` : ''}` : '';
    return h('article', { class: 'cm-ger-npc', 'aria-label': tituloNpc(npc.nome) },
      h('div', { class: 'cm-ger-npc-topo' }, h('b', { text: tituloNpc(npc.nome) }), nv ? h('small', { text: nv.um }) : null),
      h('div', { class: 'cm-ger-atr' }, ROT_ATR.map(([k, r]) => h('span', null, h('small', { text: r }), h('b', { text: npc.stats[k] == null ? '—' : String(npc.stats[k]) })))),
      h('div', { class: 'cm-ger-vida' }, h('span', null, h('small', { text: 'PV' }), h('b', { text: String(npc.hp ?? '—') })),
        h('span', null, h('small', { text: 'Grav. ferido' }), h('b', { text: String(npc.ferido ?? '—') })),
        h('span', null, h('small', { text: 'Res. à morte' }), h('b', { text: String(npc.morte ?? '—') }))),
      h('div', { class: 'cm-ger-txt' },
        linhaG('Armadura:', arm),
        linhaG('Armas:', (npc.armas || []).map(([n, d]) => `${n} ${d}`).join(' · ')),
        linhaG('Perícias:', (npc.pericias || []).map(([n, v]) => `${n} ${v}`).join(', ')),
        linhaG('Cyberware e equipamento:', npc.equipamento),
        linhaG('Programas:', npc.programas)),
      h('div', { class: 'cm-ger-npc-pe' },
        btn('＋ Criar ficha', () => criarFichas([npc]), 'cm-mini cm-pri'),
        trocar ? btn('Trocar', trocar, 'cm-mini') : null));
  }
  // o nome de cada ficha nova: "Bodyguard", ou numerado quando já tem (ou vão várias iguais)
  function nomesNovos(lista) {
    const base = lista.map((n) => tituloNpc(n.nome)), existentes = (S.d.fichasM || []).map((f) => f.nome || '');
    const total = {}, usados = {};
    for (const b of base) total[b] = (total[b] || 0) + 1;
    return base.map((b) => {
      const re = new RegExp(`^${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?: (\\d+))?$`);
      const ja = existentes.filter((x) => re.test(x));
      if (!ja.length && total[b] === 1) return b;
      const maior = Math.max(0, ...ja.map((x) => +((re.exec(x) || [])[1] || 1)));
      usados[b] = (usados[b] || maior) + 1;
      return `${b} ${usados[b]}`;
    });
  }
  async function criarFichas(lista) {
    const cfg = gerCfg();
    if (!cfg || !cfg.ficha || !lista.length) return;
    const nomes = nomesNovos(lista), tipo = G.como === 'monstro' ? 'monstro' : 'npc';
    const ok = await salvar(async () => {
      for (const [i, npc] of lista.entries()) {
        const dados = cfg.ficha(npc, nomes[i]);
        await col('fichasMestre').add({ tipo, lado: 'inimigo', dados, ts: agora() + i, por: S.me, nome: dados.NOME });
      }
    });
    if (ok) toast('Fichas', lista.length === 1 ? `${nomes[0]} foi pras fichas de ${tipo === 'npc' ? 'NPCs' : 'monstros'}.` : `${lista.length} fichas criadas em ${tipo === 'npc' ? 'NPCs' : 'Monstros'}.`);
  }

  // ---------- encontro ----------
  const NOME_TABELA = [[/^dayt|^dia|diurn/i, 'Dia'], [/^even|^noite|noturn|^tarde/i, 'Noite'], [/^midn|^madrug|meia.?noite/i, 'Madrugada']];
  const curtoTabela = (t, i) => { const m = NOME_TABELA.find(([re]) => re.test(t.titulo || '')); return m ? m[1] : t.titulo || `Tabela ${i + 1}`; };
  async function pintarEncontro(box) {
    lendo(box);
    const [tabs, npcs] = await Promise.all([lerGer('encontros'), lerGer('inimigos')]);
    if (G.aba !== 'encontro' || !box.isConnected) return;
    if (!tabs || !tabs.length) {
      const c = gerCfg().encontros;
      rc(box, h('div', { class: 'cm-vazio', text: `Não achei as tabelas de encontro nas páginas ${c.de} a ${c.ate} do livro.` }));
      return;
    }
    if (G.tabela >= tabs.length) G.tabela = 0;
    const t = tabs[G.tabela];
    const escolher = (e, r) => { G.encontro = { tabela: G.tabela, e, r }; pintarEncontro(box); };
    const rolar = () => {
      const r = dado(100);
      const e = t.entradas.find((x) => r >= x.de && r <= x.ate) || t.entradas.filter((x) => x.de <= r).pop() || t.entradas[0];
      escolher(e, r);
    };
    const atual = G.encontro && G.encontro.tabela === G.tabela ? G.encontro : null;
    const citados = atual && npcs ? npcsDoEncontro(atual.e.texto, npcs).map((nome) => npcs.find((n) => n.nome === nome)).filter(Boolean) : [];
    const dd = (n) => (n === 100 ? '00' : String(n).padStart(2, '0'));
    const faixa = (e) => (e.de === e.ate ? dd(e.de) : `${dd(e.de)}–${dd(e.ate)}`);
    rc(box,
      h('div', { class: 'cm-ger-ctrl' },
        tabs.length > 1 ? campoG('Hora', segDe(tabs.map((x, i) => [i, curtoTabela(x, i)]), G.tabela, (i) => { G.tabela = i; pintarEncontro(box); }, 'Tabela de encontro')) : null),
      t.titulo ? h('p', { class: 'cm-ger-dica', text: t.titulo }) : null,
      h('div', { class: 'cm-row' }, btn(atual ? 'Rolar de novo' : 'Rolar d100', rolar, 'cm-pri')),
      atual ? h('article', { class: 'cm-ger-enc', 'aria-label': 'Encontro sorteado' },
        h('div', { class: 'cm-ger-enc-topo' }, atual.r ? h('b', { class: 'cm-ger-rolagem', text: dd(atual.r) }) : null,
          h('span', null, h('b', { text: atual.e.nome }), h('small', { text: faixa(atual.e) }))),
        h('p', { class: 'cm-ger-enc-txt', text: atual.e.texto })) : null,
      citados.length ? h('div', { class: 'cm-ger-grupo' }, h('div', { class: 'cm-faixa', text: 'Quem aparece' }),
        h('div', { class: 'cm-ger-grade' }, citados.map((n) => cartaoNpc(n)))) : null,
      h('details', { class: 'cm-ger-tabela' }, h('summary', { text: `A tabela toda (${t.entradas.length})` }),
        h('div', { class: 'cm-ger-lista' }, t.entradas.map((e) => h('button', { type: 'button', class: 'cm-ger-ent' + (atual && atual.e === e ? ' on' : ''), onclick: () => escolher(e, null) },
          h('small', { text: faixa(e) }), h('span', { text: e.nome }))))));
  }

  // ---------- Arquitetura NET ----------
  // os andares (3d6), os galhos (D10: 7 ou mais é um galho, rola de novo até não dar), os dois primeiros andares do
  // galho principal na tabela do lobby e o resto na coluna da dificuldade; Programa ou Senha repetido rola de novo
  const PODE_REPETIR = /arquivo|file|n[óo] de controle|control node/i;
  // formatos: 'livro' segue a regra do livro (D10 pros galhos); 'garfo' abre em 2 caminhos, 'tridente' em 3 (os dois
  // galhos saem do mesmo andar) e 'h' tem duas torres saindo do lobby, ligadas por uma ponte no meio. O total continua
  // 3d6 (com um mínimo pra caber o formato); o principal é sempre o mais comprido (tem o último andar).
  const ARQ_MIN = { garfo: 5, tridente: 6, h: 6 };
  function formaArquitetura(formato, andares) {
    if (formato === 'garfo' || formato === 'tridente') {
      const T = Math.max(andares, ARQ_MIN[formato]), k = T >= 9 && formato === 'garfo' ? 3 : 2, resto = T - k, n = formato === 'garfo' ? 1 : 2;
      const g = Math.max(1, Math.floor((resto - 1) / (n + 1)));
      const ramos = Array.from({ length: n }, () => g);
      let P = T - g * n;
      if (formato === 'tridente' && P - k > g + 2 && Math.random() < 0.5) { ramos[1]++; P--; } // um dos galhos às vezes um andar maior
      return { total: T, P, ramos, des: ramos.map(() => k), liga: null };
    }
    if (formato === 'h') {
      const T = Math.max(andares, ARQ_MIN.h), b = Math.floor((T - 2) / 2), P = T - b; // torre A = principal (lobby + a), torre B = galho do andar 2
      const linha = 2 + Math.ceil(b / 2); // a ponte fica na altura do meio da torre B
      return { total: T, P, ramos: [b], des: [2], liga: { a: [-1, linha - 1], b: [0, linha - 3] } };
    }
    let galhos = 0;
    while (dado(10) >= 7 && galhos < 6) galhos++;
    let P = andares;
    const ramos = [];
    for (let g = 0; g < galhos; g++) if (P - 1 >= 4) { P--; ramos.push(1); }
    for (let k = 0; k < 60 && ramos.length; k++) {
      const i = dado(ramos.length) - 1;
      if (P - 1 - 3 >= Math.max(...ramos.map((r, j) => (j === i ? r + 1 : r))) && Math.random() < 0.5) { P--; ramos[i]++; }
    }
    return { total: andares, P, ramos, des: ramos.map((len) => 2 + dado(Math.max(1, P - len - 2)) - 1), liga: null }; // 2 ≤ de, de + len < P
  }
  function gerarArquitetura(t, col, formato = 'livro') {
    if (formato === 'surpresa') formato = ['livro', 'garfo', 'tridente', 'h'][dado(4) - 1];
    const forma = formaArquitetura(formato, dado(6) + dado(6) + dado(6));
    const { P, ramos } = forma;
    const usados = new Set();
    const rolar = (tab, coluna, n, f) => {
      let txt = '';
      for (let k = 0; k < 40; k++) {
        const r = n === 1 ? dado(f) : dado(6) + dado(6) + dado(6);
        const l = tab.linhas.find((x) => r >= x.de && r <= x.ate);
        txt = l ? (l.cols[coluna] || '').trim() : '';
        if (!txt || PODE_REPETIR.test(txt) || !usados.has(txt)) break;
      }
      if (txt && !PODE_REPETIR.test(txt)) usados.add(txt);
      return txt || '—';
    };
    const ultLobby = t.lobby.linhas[t.lobby.linhas.length - 1].ate;
    const principal = Array.from({ length: P }, (_, i) => ({ andar: i + 1, lobby: i < 2, o: i < 2 ? rolar(t.lobby, 0, 1, ultLobby) : rolar(t.outros, col, 3) }));
    const outros = ramos.map((len, k) => {
      const de = forma.des[k]; // pendura embaixo do andar "de"
      return { de, andares: Array.from({ length: len }, (_, i) => ({ andar: de + 1 + i, o: rolar(t.outros, col, 3) })) };
    });
    return { total: forma.total, principal, galhos: outros, ligacoes: forma.liga ? [forma.liga] : [], formato, dif: t.outros.colunas[col] };
  }
  const textoArq = (a) => [`Arquitetura NET${a.dif ? ` (${a.dif})` : ''}: ${a.total} andares, ${a.galhos.length} ${a.galhos.length === 1 ? 'galho' : 'galhos'}`,
    ...a.principal.map((x) => `Andar ${x.andar}${x.lobby ? ' (lobby)' : ''}: ${x.o}`),
    ...a.galhos.flatMap((g, i) => [`Galho ${i + 2}, embaixo do andar ${g.de}:`, ...g.andares.map((x) => `  Andar ${x.andar}: ${x.o}`)]),
    ...(a.ligacoes || []).map((l) => `Ponte: andar ${l.a[0] < 0 ? a.principal[l.a[1]].andar : a.galhos[l.a[0]].andares[l.a[1]].andar} do principal ↔ andar ${a.galhos[l.b[0]].andares[l.b[1]].andar} do galho ${l.b[0] + 2}`)].join('\n');
  // botões de formato, com o desenho de cada um
  const ARQ_FORMATOS = [['livro', 'Do livro', 'galhos no D10'], ['garfo', 'Garfo', 'abre em 2'], ['tridente', 'Tridente', 'abre em 3'], ['h', 'H', '2 torres e ponte'], ['surpresa', 'Surpresa', 'qualquer um']];
  const ARQ_DESENHO = {
    livro: [[40, 8, 40, 72], [40, 36, 62, 48], [62, 48, 62, 64]], garfo: [[40, 8, 40, 36], [40, 36, 20, 50], [40, 36, 60, 50], [20, 50, 20, 72], [60, 50, 60, 72]],
    tridente: [[40, 8, 40, 72], [40, 30, 14, 44], [40, 30, 66, 44], [14, 44, 14, 72], [66, 44, 66, 72]], h: [[40, 8, 40, 20], [18, 20, 62, 20], [18, 20, 18, 72], [62, 20, 62, 72], [18, 46, 62, 46]],
    surpresa: [[40, 8, 40, 40], [40, 40, 16, 54], [40, 24, 64, 38], [64, 38, 64, 72], [16, 54, 16, 70]],
  };
  function desenhoFormato(k) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 80 80'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'cm-net-fmt-svg');
    svg.innerHTML = ARQ_DESENHO[k].map(([a, b, c, d]) => `<path d="M${a} ${b}L${c} ${d}"/>`).join('');
    return svg;
  }
  async function pintarNet(box) {
    lendo(box);
    const t = await lerGer('net');
    if (G.aba !== 'net' || !box.isConnected) return;
    if (!t) { rc(box, h('div', { class: 'cm-vazio', text: `Não achei as tabelas da Arquitetura NET na página ${gerCfg().net.pag} do livro.` })); return; }
    const difs = t.outros.colunas.map((c, i) => [i, c.replace(/^(piso|andar|floor)\s+/i, '')]);
    if (G.dif == null || G.dif >= difs.length) G.dif = Math.min(1, difs.length - 1);
    G.netBox = box;
    if (!G.formato) G.formato = 'livro';
    const gerar = () => { G.arq = gerarArquitetura(t, G.dif, G.formato); pintarNet(box); };
    const a = G.arq;
    let mapa = null;
    if (a) {
      // o mesmo mapa da Netrun, com as linhas: o andar mostra o que saiu na tabela
      const arq = netDoGerador(a), lobby = new Set(arq.principal.slice(0, 2).map((x) => x.id)), txt = new Map();
      arq.principal.forEach((x, i) => txt.set(x.id, a.principal[i].o)); arq.ramos.forEach((r, k) => r.andares.forEach((x, j) => txt.set(x.id, a.galhos[k].andares[j].o)));
      mapa = netMapa(netCelulas(arq), (c) => h('div', { class: 'cm-ger-andar' + (lobby.has(c.a.id) ? ' lobby' : '') + (c.col ? ' galho' : '') },
        h('small', { text: `Andar ${c.n}${lobby.has(c.a.id) ? ' · lobby' : c.col ? ' · galho' : ''}` }), h('b', { text: txt.get(c.a.id) })), netLigacoes(arq));
    }
    const formatos = h('div', { class: 'cm-net-fmts', role: 'group', 'aria-label': 'Formato da Arquitetura' }, ARQ_FORMATOS.map(([k, n, sub]) => h('button', { type: 'button', class: 'cm-net-fmt' + (G.formato === k ? ' on' : ''), 'aria-pressed': String(G.formato === k), onclick: () => { G.formato = k; pintarNet(box); } },
      desenhoFormato(k), h('b', { text: n }), h('small', { text: sub }))));
    const copiar = async () => {
      try { await navigator.clipboard.writeText(textoArq(a)); toast('Arquitetura NET', 'Copiada. Cole nas Anotações ou no chat.'); } catch { toast('Arquitetura NET', 'Não deu pra copiar aqui.'); }
    };
    rc(box,
      campoG('Formato', formatos),
      h('div', { class: 'cm-ger-ctrl' }, campoG('Dificuldade', segDe(difs, G.dif, (i) => { G.dif = i; pintarNet(box); }, 'Dificuldade da Arquitetura'))),
      h('div', { class: 'cm-row' }, btn(a ? 'Gerar outra' : 'Gerar', gerar, 'cm-pri'), a ? btn('Copiar', copiar) : null, a ? btn('Levar pra Netrun ›', () => netAbrirDoGerador(a)) : null),
      a ? h('p', { class: 'cm-ger-dica cm-ger-resumo', text: `${{ garfo: 'Garfo · ', tridente: 'Tridente · ', h: 'H · ' }[a.formato] || ''}${a.total} andares · ${a.galhos.length ? `${a.galhos.length} ${a.galhos.length === 1 ? 'galho' : 'galhos'} além do principal` : 'sem galhos'}${(a.ligacoes || []).length ? ' · 1 ponte' : ''}${a.dif ? ` · ${a.dif}` : ''}` }) : null,
      mapa);
  }
  // pros testes: gerar várias Arquiteturas e conferir as regras, e o que foi lido do livro
  window.__geradoresTeste = { arquitetura: async (dif, formato) => { const t = await lerGer('net'); return t ? gerarArquitetura(t, dif, formato) : null; }, ler: lerGer };
  // ===================== NETRUN (Ferramentas › Netrun) =====================
  // O mestre monta Arquiteturas NET (andares do principal e galhos que saem de um andar dele), guarda no aparelho e
  // usa na mesa: escolhe o Netrunner, mostra os andares conforme ele avança, marca o que foi vencido e o REZ dos
  // Black ICE e Demônios. A mesa só recebe os andares que o mestre mostrou (vivo.netrun); o mapa inteiro fica no
  // aparelho do mestre e em mestreEstado/netrun (só o mestre lê). O Netrunner rola as Ações NET pelo painel que
  // aparece por cima da ficha, e a rolagem cai no chat da mesa. Nada do texto do livro vem no site: o mestre escreve
  // os andares (ou leva do gerador, que lê o PDF dele) e pode anotar a página do livro de cada um.
  const NET_TIPOS = [['senha', 'Senha'], ['arquivo', 'Arquivo'], ['no', 'Nó de Controle'], ['ice', 'Black ICE'], ['demonio', 'Demon'], ['outro', 'Outro']];
  const netTipoNome = (t) => (NET_TIPOS.find((x) => x[0] === t) || NET_TIPOS[5])[1];
  const NET_ACOES = [['Desbravar', 'revela os andares à frente'], ['Backdoor', 'contra a DV da Senha'], ['Controle', 'assume um Nó de Controle'],
    ['Identificar', 'lê um Arquivo (Eye-Dee)'], ['Scanner', 'acha Arquiteturas por perto'], ['Slide', 'foge de um Black ICE'], ['Zap', 'ataque simples'],
    ['Programa', 'ataque ou efeito de um programa'], ['Desconectar', 'sai da Arquitetura']];
  const N = { modo: 'lista', edit: null, sel: null, ligando: null, runner: null, arqMesa: null, chave: '', aberto: false, interface: null, rolando: false, chaveFlut: '' };
  const netId = () => Math.random().toString(36).slice(2, 10);

  // ---------- Arquiteturas guardadas no aparelho do mestre ----------
  const NET_KEY = () => chaveLocal('net-arquiteturas');
  function netLista() { try { const v = JSON.parse(localStorage.getItem(NET_KEY()) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
  function netGuardar(lista) { try { localStorage.setItem(NET_KEY(), JSON.stringify(lista)); return true; } catch { toast('Arquitetura NET', 'Não coube no aparelho. Apague alguma Arquitetura antiga.'); return false; } }
  function netSalvarArq(a) {
    const l = netLista(), i = l.findIndex((x) => x.id === a.id);
    a.ts = agora();
    if (i >= 0) l[i] = a; else l.unshift(a);
    const ok = netGuardar(l), r = netRun();
    // editando durante a Netrun: a da mesa também muda (o que já foi visto e vencido continua)
    if (ok && r && N.modo === 'editar' && r.arq.id === a.id) netGravar({ ...limpo(r), arq: limpo(a) });
    return ok;
  }
  const andarNovo = (tipo = 'senha') => ({ id: netId(), tipo, nome: '', dv: tipo === 'ice' || tipo === 'demonio' ? null : 6, rez: null, txt: '', pag: null });
  const arqNova = () => ({ id: netId(), nome: 'Nova Arquitetura', local: '', principal: [andarNovo('senha')], ramos: [], ligacoes: [] });
  // todos os andares com onde ficam no mapa: coluna 0 é o principal; cada galho tem a sua coluna e começa na linha de
  // baixo do andar de onde sai (que pode ser do principal ou de outro galho). `pai` é o andar de cima no caminho.
  function netCelulas(a) {
    const out = [], onde = new Map();
    (a.principal || []).forEach((x, i) => { const c = { a: x, col: 0, lin: i + 1, ramo: null, n: i + 1, pai: i ? a.principal[i - 1].id : null }; out.push(c); onde.set(x.id, c); });
    let falta = (a.ramos || []).slice(), col = 1;
    for (let volta = 0; falta.length && volta <= (a.ramos || []).length; volta++) {
      falta = falta.filter((r) => {
        const de = onde.get(r.de); if (!de) return true;
        const c0 = col++;
        r.andares.forEach((x, j) => { const c = { a: x, col: c0, lin: de.lin + 1 + j, ramo: r, n: de.lin + 1 + j, pai: j ? r.andares[j - 1].id : r.de }; out.push(c); onde.set(x.id, c); });
        return false;
      });
    }
    return out;
  }
  // ligações (pontes) entre dois andares de caminhos diferentes: o H
  const netLigacoes = (a) => { const ids = new Set(netCelulas(a).map((c) => c.a.id)); return (a.ligacoes || []).filter((l) => ids.has(l.a) && ids.has(l.b)); };
  // depois de apagar: galho sem andar ou pendurado num andar que sumiu sai junto; ligação de andar que sumiu também
  function netArrumar(a) {
    a.ramos = a.ramos || []; a.ligacoes = a.ligacoes || [];
    for (let k = 0; k < 20; k++) {
      const ids = new Set([...a.principal, ...a.ramos.flatMap((r) => r.andares)].map((x) => x.id));
      const antes = a.ramos.length;
      a.ramos = a.ramos.filter((r) => r.andares.length && ids.has(r.de));
      if (a.ramos.length === antes) break;
    }
    const ids = new Set(netCelulas(a).map((c) => c.a.id));
    a.ligacoes = a.ligacoes.filter((l) => ids.has(l.a) && ids.has(l.b) && l.a !== l.b);
  }
  const netTotal = (a) => netCelulas(a).length;
  const netAndar = (a, id) => netCelulas(a).find((c) => c.a.id === id) || null;
  // do gerador (Geradores › Arquitetura NET, lido do livro) pro editor
  function netTipoDe(t) {
    if (/senha|password/i.test(t)) return 'senha';
    if (/arquivo|file/i.test(t)) return 'arquivo';
    if (/n[óo] de controle|control node/i.test(t)) return 'no';
    if (/dem[ôo]nio|demon|\bimp\b|efreet|balron/i.test(t)) return 'demonio';
    return t && t !== '—' ? 'ice' : 'outro';
  }
  function netDoGerador(g) {
    const andar = (o) => { const m = /DV\s*(\d+)/i.exec(o || ''); const tipo = netTipoDe(o || ''); return { ...andarNovo(tipo), nome: (o || '').trim(), dv: m ? +m[1] : (tipo === 'ice' || tipo === 'demonio' ? null : 6) }; };
    const principal = g.principal.map((x) => andar(x.o));
    const ramos = g.galhos.map((r) => ({ id: netId(), de: (principal[r.de - 1] || principal[principal.length - 1]).id, andares: r.andares.map((x) => andar(x.o)) }));
    const pega = ([gi, i]) => (gi < 0 ? principal[i] : (ramos[gi] || { andares: [] }).andares[i]);
    const ligacoes = (g.ligacoes || []).map((l) => ({ a: (pega(l.a) || {}).id, b: (pega(l.b) || {}).id })).filter((l) => l.a && l.b);
    const nomes = { garfo: 'Garfo', tridente: 'Tridente', h: 'H' };
    return { id: netId(), nome: ['Arquitetura', nomes[g.formato], g.dif].filter(Boolean).join(' '), local: '', principal, ramos, ligacoes };
  }
  function netAbrirDoGerador(g) {
    const a = netDoGerador(g);
    netSalvarArq(a);
    N.edit = JSON.parse(JSON.stringify(a)); N.modo = 'editar'; N.sel = null; N.chave = '';
    S.ferrVer = 'netrun';
    if (S.aberto && S.sec === 'ferramentas') montar(); else abrir('ferramentas');
    toast('Arquitetura NET', 'Foi pro editor da Netrun e ficou salva no aparelho.');
  }

  // ---------- a Netrun na mesa ----------
  const netRun = () => (S.d.netrun && S.d.netrun.on ? S.d.netrun : null);
  const netPub = () => { const n = S.sess && vivo().netrun; return n && n.on ? n : null; };
  // o que a mesa recebe: só os andares mostrados (sem DV nem anotações do mestre)
  function netPublico(r) {
    const cels = netCelulas(r.arq), vistos = new Set(r.vistos || []), feitos = new Set(r.feitos || []);
    return {
      on: true, nome: r.arq.nome || 'Arquitetura', runner: r.runner || null, pos: r.pos || null, ts: agora(),
      andares: cels.filter((c) => vistos.has(c.a.id)).map((c) => ({ id: c.a.id, col: c.col, lin: c.lin, pai: vistos.has(c.pai) ? c.pai : null, tipo: c.a.tipo, nome: c.a.nome || '', rez: c.a.tipo === 'ice' || c.a.tipo === 'demonio' ? ((r.rez || {})[c.a.id] ?? c.a.rez ?? null) : null, feito: feitos.has(c.a.id) })),
      ligacoes: netLigacoes(r.arq).filter((l) => vistos.has(l.a) && vistos.has(l.b)).map((l) => ({ a: l.a, b: l.b })),
      // o caminho que continua depois de um andar visto aparece como "?", sem dizer o que é
      ocultos: cels.filter((c) => !vistos.has(c.a.id) && vistos.has(c.pai)).map((c, k) => ({ id: `q${k}`, col: c.col, lin: c.lin, pai: c.pai })),
    };
  }
  const limpo = (o) => JSON.parse(JSON.stringify(o));
  async function netGravar(r) {
    S.d.netrun = r; N.chave = '';
    const ok = await salvar(() => Promise.all([dok('mestreEstado', 'netrun').set(limpo(r)), vivoGravar({ netrun: r.on ? limpo(netPublico(r)) : { on: false, ts: agora() } })]));
    mudou();
    return ok;
  }
  async function netChat(texto) {
    const t = texto.slice(0, CHAT_MAX);
    return salvar(() => (salaAoVivo.ativo() ? salaAoVivo.enviar({ t: 'chat', texto: t }) : col('chat').add({ autor: S.me, texto: t, ts: agora() })));
  }
  // Interface do Netrunner: o Nível da Habilidade do Papel, quando o Papel é Netrunner
  function interfaceDe(dados) {
    if (!dados) return null;
    if (!/net\s*runner/i.test(dados.PAPEL || '') && !/interface/i.test(dados['HABILIDADE DO PAPEL'] || '')) return null;
    const n = parseInt(dados.NIVEL, 10);
    return Number.isFinite(n) ? n : null;
  }
  // Ações NET por Turno pela Interface (1–3: 2; 4–6: 3; 7–9: 4; 10: 5)
  const acoesPorTurno = (i) => (i >= 10 ? 5 : i >= 7 ? 4 : i >= 4 ? 3 : 2);
  const nomeRunner = (u) => (((fichaDe(u) || {}).dados || {}).NOME || '').trim() || nome(u);
  async function netComecar(a, runner) {
    if (!a || !runner) { toast('Netrun', 'Escolha a Arquitetura e o Netrunner.'); return; }
    const cels = netCelulas(a);
    const r = { on: true, arq: limpo(a), runner, pos: null, vistos: cels.length ? [cels[0].a.id] : [], feitos: [], rez: {}, ini: agora() };
    if (await netGravar(r)) netChat(`NET · ${nomeRunner(runner)} conectou em “${a.nome || 'Arquitetura'}”.`);
  }
  async function netEncerrar() {
    const r = netRun(); if (!r) return;
    if (!(await confirmar('Encerrar a Netrun? O mapa some da tela da mesa.', 'Encerrar'))) return;
    const feitos = (r.feitos || []).length;
    if (await netGravar({ ...r, on: false })) netChat(`NET · Netrun encerrada: ${feitos} ${feitos === 1 ? 'andar vencido' : 'andares vencidos'} de ${netTotal(r.arq)}.`);
    N.sel = null;
  }
  async function netMudar(fn, aviso) {
    const r = netRun(); if (!r) return;
    const novo = limpo(r); fn(novo);
    if (await netGravar(novo) && aviso) netChat(aviso);
  }
  // abre a página no leitor de Livros (o livro do mestre; o da Criação rápida, se não tiver o Livro Básico)
  async function netVerLivro(p) {
    const L = livroGer();
    if (!L || !window.__livroAbrir) { toast('Livros', 'Adicione o PDF do livro em Livros pra abrir a página.'); return; }
    const cr = window.__criacaoRapida;
    const pdf = cr && cr.paginaNoPdf ? await cr.paginaNoPdf(L, p) : p;
    if (S.aberto) fechar();
    if (typeof showPage === 'function') showPage(5);
    window.__livroAbrir(L, pdf);
  }

  // ---------- tela do mestre ----------
  function pintarNetrun() {
    const r = netRun();
    if (r && N.modo === 'lista') N.modo = 'mesa';
    if (!r && N.modo === 'mesa') N.modo = 'lista';
    const fichaR = r && fichaDe(r.runner);
    const chave = JSON.stringify([N.modo, N.sel, N.ligando, N.runner, N.arqMesa, r && r.ini, r && JSON.stringify([r.pos, r.vistos, r.feitos, r.rez]), fichaR && fichaR.dados && fichaR.dados.NIVEL, membrosSala().join()]);
    if (S.ui.net && S.ui.net.isConnected && N.chave === chave && N.modo !== 'editar') return;
    if (S.ui.net && S.ui.net.isConnected && N.modo === 'editar' && N.chave.startsWith('["editar"')) return; // o editor se pinta sozinho
    N.chave = chave;
    S.ui.net = h('div', { class: 'cm-net' });
    rc(S.ui.area, S.ui.net);
    if (N.modo === 'editar' && N.edit) netEditor(S.ui.net);
    else if (N.modo === 'mesa' && r) netMesa(S.ui.net, r);
    else netInicio(S.ui.net);
  }
  const repintarNet = () => { N.chave = ''; pintarNetrun(); };

  function netInicio(box) {
    const lista = netLista(), players = membrosSala();
    if (!N.runner || !players.includes(N.runner)) N.runner = players.find((u) => interfaceDe((fichaDe(u) || {}).dados) != null) || players[0] || null;
    if (!lista.some((a) => a.id === N.arqMesa)) N.arqMesa = lista[0] ? lista[0].id : null;
    const sel = h('select', { class: 'cm-net-sel', 'aria-label': 'Netrunner', onchange: (e) => { N.runner = e.target.value; } },
      players.length ? players.map((u) => h('option', { value: u, selected: u === N.runner, text: `${tituloFicha('player', u)}${interfaceDe((fichaDe(u) || {}).dados) != null ? ` · Interface ${interfaceDe(fichaDe(u).dados)}` : ''}` })) : h('option', { value: '', text: 'Nenhum player na mesa' }));
    const arqSel = h('select', { class: 'cm-net-sel', 'aria-label': 'Arquitetura', onchange: (e) => { N.arqMesa = e.target.value; } },
      lista.length ? lista.map((a) => h('option', { value: a.id, selected: a.id === N.arqMesa, text: `${a.nome || 'Arquitetura'} · ${netTotal(a)} andares` })) : h('option', { value: '', text: 'Nenhuma Arquitetura salva' }));
    const editar = (a) => { N.edit = limpo(a); N.modo = 'editar'; N.sel = null; N.ligando = null; repintarNet(); };
    const apagarArq = async (a) => { if (!(await confirmar(`Apagar “${a.nome || 'Arquitetura'}” deste aparelho?`, 'Apagar'))) return; netGuardar(netLista().filter((x) => x.id !== a.id)); repintarNet(); };
    const copiar = (a) => { netSalvarArq({ ...limpo(a), id: netId(), nome: `${a.nome || 'Arquitetura'} (cópia)` }); repintarNet(); };
    rc(box,
      nota('Netrun', 'Monte a Arquitetura NET aqui ou leve uma do gerador. Na mesa, a tela dos players mostra só os andares que você liberar; o Netrunner rola as Ações NET pela ficha e o resultado cai no chat.'),
      h('section', { class: 'cm-net-bloco' },
        h('div', { class: 'cm-faixa', text: 'Começar na mesa' }),
        h('div', { class: 'cm-ger-ctrl' }, campoG('Arquitetura', arqSel), campoG('Netrunner', sel)),
        h('div', { class: 'cm-row' }, btn('Começar Netrun', () => netComecar(netLista().find((a) => a.id === N.arqMesa), N.runner), 'cm-pri', !lista.length || !players.length))),
      h('section', { class: 'cm-net-bloco' },
        h('div', { class: 'cm-faixa', text: 'Arquiteturas neste aparelho' }),
        h('div', { class: 'cm-row' }, btn('＋ Nova Arquitetura', () => editar(arqNova())), SISTEMA.geradores ? btn('Gerar pelo livro ›', () => { S.ferrVer = 'geradores'; G.aba = 'net'; montar(); }) : null),
        lista.length ? h('div', { class: 'cm-net-lista' }, lista.map((a) => h('div', { class: 'cm-net-item' },
          h('div', { class: 'cm-net-item-txt' }, h('b', { text: a.nome || 'Arquitetura' }), h('small', { text: [a.local, `${netTotal(a)} andares`, a.ramos && a.ramos.length ? `${a.ramos.length} ${a.ramos.length === 1 ? 'galho' : 'galhos'}` : ''].filter(Boolean).join(' · ') })),
          h('div', { class: 'cm-row' }, btn('Editar', () => editar(a), 'cm-mini'), btn('Copiar', () => copiar(a), 'cm-mini'), btn('Apagar', () => apagarArq(a), 'cm-mini')))))
          : h('div', { class: 'cm-vazio', text: 'Nenhuma Arquitetura ainda. Crie uma ou gere pelo livro.' })));
  }

  // o mapa: o principal na primeira coluna, um galho por coluna, uma linha ligando cada andar ao de cima e as pontes
  // entre caminhos. No celular vira uma lista em árvore: cada galho entra com recuo logo depois do andar de onde sai.
  const netEstreito = () => window.matchMedia('(max-width: 640px)').matches;
  function netMapa(cels, celula, ligacoes = [], fantasmas = []) {
    const todas = [...cels, ...fantasmas.map((f) => ({ ...f, fantasma: true }))];
    const el = (c) => (c.fantasma ? h('div', { class: 'cm-ger-andar cm-net-andar cm-net-q', 'aria-label': 'Caminho ainda escondido' }, h('b', { text: '?' })) : celula(c));
    const ligasDe = (id) => ligacoes.filter((l) => l.a === id || l.b === id).map((l) => (l.a === id ? l.b : l.a));
    const nomeLin = new Map(cels.map((c) => [c.a.id, c.n || c.lin]));
    if (netEstreito()) {
      const filhos = new Map();
      todas.forEach((c) => { const k = c.pai || ''; if (!filhos.has(k)) filhos.set(k, []); filhos.get(k).push(c); });
      const out = [];
      const andar = (c, nivel) => {
        const pontes = c.fantasma ? [] : ligasDe(c.a.id);
        out.push(h('div', { class: `cm-net-li${nivel ? ' recuo' : ''}`, style: `--nivel:${nivel}`, role: 'listitem' }, el(c),
          pontes.length ? h('small', { class: 'cm-net-ponte-txt', text: `ponte com o andar ${pontes.map((p) => nomeLin.get(p)).join(', ')}` }) : null));
        const fs = (filhos.get(c.fantasma ? '-' : c.a.id) || []).slice().sort((x, y) => x.col - y.col);
        // o mesmo caminho segue no mesmo nível; quem abre outra coluna entra com recuo
        const segue = fs.find((f) => f.col === c.col), outros = fs.filter((f) => f !== segue);
        outros.forEach((f) => andar(f, nivel + 1));
        if (segue) andar(segue, nivel);
      };
      (filhos.get('') || []).forEach((c) => andar(c, 0));
      return h('div', { class: 'cm-net-lista-mapa', role: 'list', 'aria-label': 'Andares da Arquitetura' }, out);
    }
    const cols = Math.max(1, ...todas.map((c) => c.col + 1)), lins = Math.max(1, ...todas.map((c) => c.lin));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'cm-net-linhas'); svg.setAttribute('aria-hidden', 'true');
    const grade = h('div', { class: 'cm-ger-mapa cm-net-mapa', style: `grid-template-columns:repeat(${cols},minmax(140px,220px));grid-template-rows:repeat(${lins},auto)`, role: 'list', 'aria-label': 'Andares da Arquitetura' },
      todas.map((c) => h('div', { style: `grid-row:${c.lin};grid-column:${c.col + 1}`, role: 'listitem', class: 'cm-net-cel', 'data-id': c.fantasma ? c.id : c.a.id }, el(c))));
    const box = h('div', { class: 'cm-net-mapa-box' }, svg, grade);
    const desenhar = () => {
      if (!box.isConnected) return;
      const r = {};
      grade.querySelectorAll('.cm-net-cel').forEach((e) => { r[e.dataset.id] = { x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight }; });
      svg.setAttribute('width', grade.scrollWidth); svg.setAttribute('height', grade.scrollHeight);
      const caminhos = [];
      const linha = (d, cls) => caminhos.push(`<path class="${cls}" d="${d}"/>`);
      todas.forEach((c) => {
        const id = c.fantasma ? c.id : c.a.id, p = r[c.pai], f = r[id];
        if (!p || !f) return;
        const px = p.x + p.w / 2, pb = p.y + p.h, fx = f.x + f.w / 2, ft = f.y;
        if (Math.abs(px - fx) < 1) linha(`M${px} ${pb}V${ft}`, c.fantasma ? 'q' : '');
        else { const ym = (pb + ft) / 2; linha(`M${px} ${pb}V${ym}H${fx}V${ft}`, c.fantasma ? 'q' : ''); }
      });
      ligacoes.forEach((l) => {
        let A = r[l.a], B = r[l.b]; if (!A || !B) return;
        if (A.x > B.x) [A, B] = [B, A];
        const ya = A.y + A.h / 2, yb = B.y + B.h / 2, xa = A.x + A.w, xb = B.x;
        if (Math.abs(ya - yb) < 1) linha(`M${xa} ${ya}H${xb}`, 'ponte');
        else { const xm = (xa + xb) / 2; linha(`M${xa} ${ya}H${xm}V${yb}H${xb}`, 'ponte'); }
      });
      svg.innerHTML = caminhos.join('');
    };
    requestAnimationFrame(desenhar); setTimeout(desenhar, 40); // a aba em segundo plano não roda requestAnimationFrame
    if (window.ResizeObserver) new ResizeObserver(() => desenhar()).observe(grade);
    return box;
  }
  // passar de celular pra tela larga (ou o contrário) desenha o mapa de novo
  let netEstreitoAntes = netEstreito();
  window.addEventListener('resize', () => {
    const agoraE = netEstreito(); if (agoraE === netEstreitoAntes) return;
    netEstreitoAntes = agoraE;
    if (S.ui.net && S.ui.net.isConnected) { if (N.modo === 'editar') { N.chave = ''; S.ui.net.replaceChildren(); netEditor(S.ui.net); } else repintarNet(); }
    if (G.netBox && G.netBox.isConnected && G.aba === 'net') pintarNet(G.netBox);
    N.chaveFlut = ''; pintarNetFlut();
  });
  const rotAndar = (c) => `Andar ${c.n}${c.col ? ' · galho' : ''}`;
  const rotId = (a, id) => { const c = netAndar(a, id); return c ? `${rotAndar(c)} · ${c.a.nome || netTipoNome(c.a.tipo)}` : '—'; };

  function netEditor(box) {
    const a = N.edit, cels = netCelulas(a);
    const salvarEd = () => { if (netSalvarArq(limpo(a))) toast('Arquitetura NET', 'Salva neste aparelho.'); };
    const voltar = async () => {
      const salva = netLista().find((x) => x.id === a.id);
      const igual = (x) => JSON.stringify({ ...x, ramos: x.ramos || [], ligacoes: x.ligacoes || [], ts: 0 });
      if (!salva || igual(salva) !== igual(a)) {
        if (!(await confirmar('Sair sem salvar as mudanças?', 'Sair'))) return;
      }
      N.modo = netRun() ? 'mesa' : 'lista'; N.edit = null; N.sel = null; N.ligando = null; repintarNet();
    };
    const pinta = () => { box.replaceChildren(); netEditor(box); };
    const selC = N.sel && netAndar(a, N.sel);
    const nomeI = h('input', { class: 'cm-in', value: a.nome || '', maxlength: 60, 'aria-label': 'Nome da Arquitetura', oninput: (e) => { a.nome = e.target.value; } });
    const localI = h('input', { class: 'cm-in', value: a.local || '', maxlength: 80, placeholder: 'Ex.: escritório da corpo, 20º andar', 'aria-label': 'Onde fica', oninput: (e) => { a.local = e.target.value; } });
    a.ligacoes = a.ligacoes || [];
    const ligados = (x, y) => a.ligacoes.some((l) => (l.a === x && l.b === y) || (l.a === y && l.b === x));
    const alvo = (c) => N.ligando && c.a.id !== N.ligando && !ligados(N.ligando, c.a.id) && c.pai !== N.ligando && (netAndar(a, N.ligando) || {}).pai !== c.a.id;
    const tocar = (c) => {
      if (N.ligando) {
        if (!alvo(c)) return;
        a.ligacoes.push({ a: N.ligando, b: c.a.id }); N.sel = N.ligando; N.ligando = null;
        toast('Arquitetura NET', 'Ponte criada. Salve pra guardar.'); pinta(); return;
      }
      N.sel = N.sel === c.a.id ? null : c.a.id; pinta();
    };
    const mapa = netMapa(cels, (c) => h('button', { type: 'button', class: `cm-ger-andar cm-net-andar t-${c.a.tipo}${c.col ? ' galho' : ''}${N.sel === c.a.id ? ' sel' : ''}${alvo(c) ? ' alvo' : ''}`, 'aria-pressed': String(N.sel === c.a.id), onclick: () => tocar(c) },
      h('small', { text: `${rotAndar(c)} · ${netTipoNome(c.a.tipo)}${alvo(c) ? ' · toque pra ligar' : ''}` }), h('b', { text: c.a.nome || netTipoNome(c.a.tipo) }),
      h('span', { class: 'cm-net-dv', text: [c.a.dv ? `DV ${c.a.dv}` : '', c.a.rez ? `REZ ${c.a.rez}` : ''].filter(Boolean).join(' · ') })), netLigacoes(a));
    rc(box,
      h('div', { class: 'cm-row cm-net-topo' }, btn('← Voltar', voltar), btn('Salvar', salvarEd, 'cm-pri')),
      h('div', { class: 'cm-ger-ctrl' }, campoG('Nome', nomeI), campoG('Onde fica', localI)),
      h('p', { class: 'cm-ger-dica cm-ger-resumo', text: `${cels.length} andares · ${a.ramos.length ? `${a.ramos.length} ${a.ramos.length === 1 ? 'galho' : 'galhos'}` : 'sem galhos'}${a.ligacoes.length ? ` · ${a.ligacoes.length} ${a.ligacoes.length === 1 ? 'ponte' : 'pontes'}` : ''} · ${N.ligando ? 'toque no andar de destino da ponte' : 'toque num andar pra mexer'}` }),
      mapa,
      selC ? netPainelAndar(a, selC, pinta) : h('div', { class: 'cm-row' }, btn('＋ Andar no fim', () => { const x = andarNovo('ice'); a.principal.push(x); N.sel = x.id; pinta(); })));
  }
  function netPainelAndar(a, c, pinta) {
    const x = c.a, lista = c.ramo ? c.ramo.andares : a.principal, i = lista.indexOf(x);
    const num = (rot, k, max) => campoG(rot, h('input', { class: 'cm-ger-num', type: 'number', min: 0, max, value: x[k] ?? '', inputmode: 'numeric', oninput: (e) => { const v = parseInt(e.target.value, 10); x[k] = Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : null; } }));
    const tipoSeg = segDe(NET_TIPOS, x.tipo, (t) => { x.tipo = t; if ((t === 'ice' || t === 'demonio') && x.dv === 6) x.dv = null; pinta(); }, 'Tipo do andar');
    const mover = (d) => { const j = i + d; if (j < 0 || j >= lista.length) return; [lista[i], lista[j]] = [lista[j], lista[i]]; pinta(); };
    const abaixo = () => { const n = andarNovo(x.tipo === 'senha' ? 'arquivo' : 'senha'); lista.splice(i + 1, 0, n); N.sel = n.id; pinta(); };
    const galho = () => { const n = andarNovo('ice'); a.ramos.push({ id: netId(), de: x.id, andares: [n] }); N.sel = n.id; pinta(); };
    const tirar = () => {
      if (!c.ramo && a.principal.length === 1) { toast('Arquitetura NET', 'A Arquitetura precisa de pelo menos um andar.'); return; }
      // galhos que saíam daqui passam pro andar de cima no mesmo caminho (ou somem, se não tem)
      const cima = c.pai;
      lista.splice(i, 1);
      a.ramos.forEach((r) => { if (r.de === x.id && cima) r.de = cima; });
      netArrumar(a);
      N.sel = null; pinta();
    };
    const ligar = () => { N.ligando = N.ligando === x.id ? null : x.id; pinta(); };
    const desligar = (l) => { a.ligacoes = a.ligacoes.filter((y) => y !== l); pinta(); };
    const minhas = (a.ligacoes || []).filter((l) => l.a === x.id || l.b === x.id);
    const sai = c.pai ? `Sai do ${rotId(a, c.pai).toLowerCase()}.` : 'Primeiro andar: é onde o Netrunner entra.';
    return h('section', { class: 'cm-net-painel', 'aria-label': `Andar ${c.n}` },
      h('div', { class: 'cm-faixa', text: `${rotAndar(c)} · ${netTipoNome(x.tipo)}` }),
      campoG('Tipo', tipoSeg),
      h('div', { class: 'cm-ger-ctrl' },
        campoG('Nome', h('input', { class: 'cm-in', value: x.nome || '', maxlength: 60, placeholder: x.tipo === 'ice' ? 'Ex.: Hellhound' : x.tipo === 'demonio' ? 'Ex.: Imp' : '', oninput: (e) => { x.nome = e.target.value; } })),
        num('DV', 'dv', 30), x.tipo === 'ice' || x.tipo === 'demonio' ? num('REZ', 'rez', 99) : null, num('Página no livro', 'pag', 999)),
      campoG(x.tipo === 'arquivo' ? 'O que tem no Arquivo' : x.tipo === 'no' ? 'O que ele controla' : 'Anotações (só você vê)',
        h('textarea', { class: 'cm-ta', rows: 3, maxlength: 1500, oninput: (e) => { x.txt = e.target.value; } }, x.txt || '')),
      h('p', { class: 'cm-ger-dica', text: sai }),
      N.ligando === x.id ? h('div', { class: 'cm-net-aviso', role: 'status' }, 'Toque no andar de destino, em outro caminho. Os que podem receber a ponte estão tracejados. ', btn('Cancelar', ligar, 'cm-mini')) : null,
      minhas.length ? h('div', { class: 'cm-net-ligas' }, h('b', { text: 'Pontes' }), minhas.map((l) => h('div', { class: 'cm-row' },
        h('span', { text: `↔ ${rotId(a, l.a === x.id ? l.b : l.a)}` }), btn('Desfazer ponte', () => desligar(l), 'cm-mini')))) : null,
      h('div', { class: 'cm-row' },
        btn('Andar abaixo', abaixo, 'cm-mini'), btn('Galho daqui', galho, 'cm-mini'), btn(N.ligando === x.id ? 'Cancelar ponte' : 'Ligar a outro andar', ligar, 'cm-mini'),
        btn('Subir', () => mover(-1), 'cm-mini', i === 0), btn('Descer', () => mover(1), 'cm-mini', i === lista.length - 1),
        x.pag ? btn('Ver no livro', () => netVerLivro(x.pag), 'cm-mini') : null,
        btn('Apagar andar', tirar, 'cm-mini')));
  }

  function netMesa(box, r) {
    const cels = netCelulas(r.arq), vistos = new Set(r.vistos || []), feitos = new Set(r.feitos || []);
    const iface = interfaceDe((fichaDe(r.runner) || {}).dados);
    const selC = N.sel && netAndar(r.arq, N.sel);
    const mapa = netMapa(cels, (c) => {
      const rez = (r.rez || {})[c.a.id] ?? c.a.rez;
      return h('button', { type: 'button', class: `cm-ger-andar cm-net-andar t-${c.a.tipo}${c.col ? ' galho' : ''}${vistos.has(c.a.id) ? ' visto' : ' oculto'}${feitos.has(c.a.id) ? ' feito' : ''}${r.pos === c.a.id ? ' aqui' : ''}${N.sel === c.a.id ? ' sel' : ''}`,
        'aria-pressed': String(N.sel === c.a.id), onclick: () => { N.sel = N.sel === c.a.id ? null : c.a.id; repintarNet(); } },
      h('small', { text: `${rotAndar(c)}${r.pos === c.a.id ? ' · Netrunner aqui' : ''}${vistos.has(c.a.id) ? '' : ' · escondido'}` }),
      h('b', { text: c.a.nome || netTipoNome(c.a.tipo) }),
      h('span', { class: 'cm-net-dv', text: [netTipoNome(c.a.tipo), c.a.dv ? `DV ${c.a.dv}` : '', rez != null ? `REZ ${rez}` : '', feitos.has(c.a.id) ? 'vencido' : ''].filter(Boolean).join(' · ') }));
    }, netLigacoes(r.arq));
    let painel = null;
    if (selC) {
      const x = selC.a, id = x.id, rez = (r.rez || {})[id] ?? x.rez, temRez = x.tipo === 'ice' || x.tipo === 'demonio';
      const nomeA = x.nome || netTipoNome(x.tipo);
      painel = h('section', { class: 'cm-net-painel', 'aria-label': rotAndar(selC) },
        h('div', { class: 'cm-faixa', text: `${rotAndar(selC)} · ${nomeA}` }),
        x.txt ? h('p', { class: 'cm-net-txt', text: x.txt }) : null,
        h('div', { class: 'cm-row' },
          btn(r.pos === id ? 'Netrunner está aqui' : 'Netrunner aqui', () => netMudar((n) => { n.pos = id; if (!n.vistos.includes(id)) n.vistos.push(id); }, `NET · ${nomeRunner(r.runner)} chegou no ${rotAndar(selC).toLowerCase()}: ${nomeA}.`), 'cm-pri', r.pos === id),
          btn(vistos.has(id) ? 'Esconder da mesa' : 'Mostrar pra mesa', () => netMudar((n) => { n.vistos = vistos.has(id) ? n.vistos.filter((v) => v !== id) : [...n.vistos, id]; })),
          btn(feitos.has(id) ? 'Desfazer vencido' : 'Vencido', () => netMudar((n) => { n.feitos = feitos.has(id) ? n.feitos.filter((v) => v !== id) : [...n.feitos, id]; if (!n.vistos.includes(id)) n.vistos.push(id); },
            feitos.has(id) ? null : `NET · ${nomeA} (${rotAndar(selC).toLowerCase()}) vencido.`)),
          x.pag ? btn('Ver no livro', () => netVerLivro(x.pag)) : null),
        temRez ? h('div', { class: 'cm-row cm-net-rez' }, h('b', { text: `REZ ${rez ?? '—'}` }),
          btn('−1', () => netMudar((n) => { n.rez = { ...(n.rez || {}), [id]: Math.max(0, (rez || 0) - 1) }; }), 'cm-mini'),
          btn('−5', () => netMudar((n) => { n.rez = { ...(n.rez || {}), [id]: Math.max(0, (rez || 0) - 5) }; }), 'cm-mini'),
          btn('+1', () => netMudar((n) => { n.rez = { ...(n.rez || {}), [id]: (rez || 0) + 1 }; }), 'cm-mini')) : null);
    }
    rc(box,
      h('div', { class: 'cm-net-vivo' },
        h('div', { class: 'cm-net-vivo-txt' }, h('b', { text: r.arq.nome || 'Arquitetura' }),
          h('small', { text: `Netrunner: ${tituloFicha('player', r.runner)}${iface != null ? ` · Interface ${iface} · ${acoesPorTurno(iface)} Ações NET por Turno` : ''} · ${vistos.size} de ${cels.length} andares na tela da mesa · ${feitos.size} vencidos` })),
        h('div', { class: 'cm-row' },
          btn('Mostrar tudo', () => netMudar((n) => { n.vistos = cels.map((c) => c.a.id); }), 'cm-mini'),
          btn('Editar Arquitetura', () => { N.edit = limpo(r.arq); N.modo = 'editar'; N.sel = null; repintarNet(); }, 'cm-mini'),
          btn('Encerrar Netrun', netEncerrar, 'cm-mini'))),
      h('p', { class: 'cm-ger-dica', text: 'Andares tracejados estão escondidos da mesa. Toque num andar pra pôr o Netrunner nele, mostrar, marcar como vencido ou mexer no REZ.' }),
      mapa, painel);
  }
  // ---------- painel do player (por cima da ficha e da Comunidade) ----------
  const netFlut = h('div', { class: 'cm-net-flut', hidden: true });
  document.body.append(netFlut);
  async function netRolar(acao) {
    if (N.rolando) return;
    const i = N.interface;
    if (i == null || !Number.isFinite(i)) { toast('Netrun', 'Preencha a sua Interface.'); return; }
    N.rolando = true;
    const d = () => 1 + Math.floor(Math.random() * 10);
    const r1 = d(); let extra = 0, obs = '';
    if (r1 === 10) { extra = d(); obs = ` · crítico: +${extra}`; }
    else if (r1 === 1) { extra = -d(); obs = ` · falha crítica: ${extra}`; }
    const total = r1 + extra + i;
    await netChat(`NET · ${acao}: 1d10 (${r1})${obs} + Interface ${i} = ${total}`);
    N.rolando = false;
    toast(acao, `Total ${total}. O mestre decide o resultado.`);
  }
  function pintarNetFlut() {
    const n = (!S.mestre || S.comoPlayer) ? netPub() : null;
    if (!n) { netFlut.hidden = true; N.chaveFlut = ''; return; }
    const sou = n.runner === S.me;
    if (sou && N.interface == null) { try { N.interface = interfaceDe(window.__fichaColetar && window.__fichaColetar()); } catch { /* ok */ } }
    const chave = JSON.stringify([n, N.aberto, sou]);
    if (!netFlut.hidden && N.chaveFlut === chave) return;
    N.chaveFlut = chave; netFlut.hidden = false;
    const alternar = () => { N.aberto = !N.aberto; N.chaveFlut = ''; pintarNetFlut(); };
    const cab = h('button', { type: 'button', class: 'cm-net-flut-cab', 'aria-expanded': String(N.aberto), onclick: alternar },
      h('span', { class: 'cm-net-led' }), h('b', { text: 'NET ao vivo' }), h('small', { text: sou ? 'você está conectado' : `${nome(n.runner)} na rede` }), icone(N.aberto ? 'seta-baixo' : 'proximo'));
    if (!N.aberto) { rc(netFlut, cab); return; }
    const cels = (n.andares || []).map((x) => ({ a: x, col: x.col, lin: x.lin, n: x.lin, pai: x.pai }));
    const mapa = cels.length ? netMapa(cels, (c) => h('div', { class: `cm-ger-andar cm-net-andar t-${c.a.tipo}${c.col ? ' galho' : ''}${c.a.feito ? ' feito' : ''}${n.pos === c.a.id ? ' aqui' : ''}` },
      h('small', { text: `${rotAndar(c)}${n.pos === c.a.id ? ' · você está aqui' : ''}` }), h('b', { text: c.a.nome || netTipoNome(c.a.tipo) }),
      h('span', { class: 'cm-net-dv', text: [netTipoNome(c.a.tipo), c.a.rez != null ? `REZ ${c.a.rez}` : '', c.a.feito ? 'vencido' : ''].filter(Boolean).join(' · ') })), n.ligacoes || [], n.ocultos || [])
      : h('div', { class: 'cm-vazio', text: 'Nenhum andar à vista ainda.' });
    const aqui = cels.find((c) => c.a.id === n.pos), qs = (n.ocultos || []).length;
    const onde = h('p', { class: 'cm-ger-dica cm-net-onde', text: [aqui ? `Você está no andar ${aqui.lin}: ${aqui.a.nome || netTipoNome(aqui.a.tipo)}.` : '', qs ? `${qs} ${qs === 1 ? 'caminho escondido' : 'caminhos escondidos'} à frente (?). Desbravar revela.` : ''].filter(Boolean).join(' ') });
    let acoes = null;
    if (sou) {
      const ifc = h('input', { class: 'cm-ger-num', type: 'number', min: 1, max: 10, value: N.interface ?? '', inputmode: 'numeric', 'aria-label': 'Interface', oninput: (e) => { const v = parseInt(e.target.value, 10); N.interface = Number.isFinite(v) ? v : null; } });
      acoes = h('div', { class: 'cm-net-acoes' },
        h('div', { class: 'cm-ger-ctrl' }, campoG('Interface', ifc), h('p', { class: 'cm-ger-dica', text: N.interface ? `${acoesPorTurno(N.interface)} Ações NET por Turno` : 'Nível da Habilidade do Papel' })),
        h('div', { class: 'cm-net-bts' }, NET_ACOES.map(([a, dica]) => h('button', { type: 'button', class: 'cm-btn cm-net-acao', title: dica, onclick: () => netRolar(a) }, h('b', { text: a }), h('small', { text: dica })))));
    }
    rc(netFlut, cab, h('div', { class: 'cm-net-flut-corpo' }, h('div', { class: 'cm-faixa', text: n.nome || 'Arquitetura' }), onde.textContent ? onde : null, mapa, acoes));
  }
  aoEsc(52, () => { if (!N.ligando || N.modo !== 'editar' || !S.ui.net || !S.ui.net.isConnected) return false; N.ligando = null; S.ui.net.replaceChildren(); netEditor(S.ui.net); return true; });
  aoEsc(50, () => { if (netFlut.hidden || !N.aberto) return false; N.aberto = false; N.chaveFlut = ''; pintarNetFlut(); return true; });
  window.__netrunTeste = { lista: netLista, doGerador: netDoGerador, celulas: netCelulas, publico: netPublico, arrumar: netArrumar, interfaceDe, acoesPorTurno };
  // ===================== FICHA RÁPIDA =====================
  // Um clique num card de Fichas ou Combate abre esta janela curta ao lado dele, sem sair da tela; dois cliques (ou o
  // botão) abrem a ficha completa. O que aparece vem do sistema (SISTEMA.fichaRapida.resumo); sistema sem ela abre
  // direto a completa. Aqui só a vida muda; o resto é na completa.
  const FR = { tipo: null, id: null, el: null, x: 0, y: 0, t: 0, chave: '', pv: null, tPv: 0, foco: null };
  const FR_DUPLO = 450; // o 2º clique cai na janela que acabou de abrir por cima do card: até aqui ele conta como duplo
  const FR_CARD = (tipo, id) => [...document.querySelectorAll('#comu .cm-fb[data-ficha]')].find((c) => c.dataset.ficha === `${tipo}:${id}`);

  function abrirRapida(tipo, id, e) {
    if (!SISTEMA.fichaRapida) { abrirFicha(tipo, id); return; }
    if (!S.sess || !S.mestre || !registroDe(tipo, id)) return;
    fecharRapida(false);
    const rato = !!(e && e.detail);
    Object.assign(FR, { tipo, id, x: rato ? e.clientX : -999, y: rato ? e.clientY : -999, t: rato ? Date.now() : 0, chave: '', pv: null });
    const mira = h('div', { class: 'cm-fr-mira', 'aria-hidden': 'true' });
    const fio = h('div', { class: 'cm-fr-fio', 'aria-hidden': 'true' });
    const caixa = h('div', { class: 'cm-fr', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Ficha rápida de ${tituloFicha(tipo, id)}`, tabindex: '-1' },
      h('div', { class: 'cm-fr-moldura', 'aria-hidden': 'true' }), h('div', { class: 'cm-fr-dentro' }));
    FR.el = h('div', { class: 'cm-fr-fundo' }, mira, fio, caixa);
    const duplo = (ev) => ev.detail && Date.now() - FR.t < FR_DUPLO && Math.hypot(ev.clientX - FR.x, ev.clientY - FR.y) < 30;
    FR.el.addEventListener('click', (ev) => {
      if (duplo(ev)) { ev.preventDefault(); ev.stopPropagation(); completaRapida(); return; }
      if (ev.target === FR.el) fecharRapida();
    }, true);
    FR.el.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') { ev.preventDefault(); fecharRapida(); return; }
      if (ev.key !== 'Tab') return;
      const b = [...caixa.querySelectorAll('button:not(:disabled)')], i = b.indexOf(document.activeElement);
      if (ev.shiftKey ? i <= 0 : i === b.length - 1) { ev.preventDefault(); (ev.shiftKey ? b[b.length - 1] : b[0]).focus(); }
    });
    document.body.append(FR.el);
    pintarRapida();
    caixa.focus({ preventScroll: true });
  }
  function fecharRapida(volta) {
    if (!FR.el) return;
    gravarPvRapida();
    const { tipo, id } = FR;
    FR.el.remove(); FR.el = null; FR.tipo = FR.id = null;
    if (volta !== false) { const c = FR_CARD(tipo, id); if (c) c.focus({ preventScroll: true }); }
  }
  function completaRapida() { const { tipo, id } = FR; fecharRapida(false); abrirFicha(tipo, id); }

  // ----- vida: soma os toques e grava uma vez só, em cima da ficha mais nova que chegou -----
  function mudarPvRapida(q) {
    const reg = registroDe(FR.tipo, FR.id); if (!reg) return;
    const r = SISTEMA.fichaRapida.resumo(reg.dados), atual = FR.pv != null ? FR.pv : r.pv;
    if (atual == null) return;
    const novo = Math.max(0, r.max != null && q > 0 ? Math.max(atual, Math.min(r.max, atual + q)) : atual + q);
    if (novo === atual) return;
    FR.pv = novo;
    clearTimeout(FR.tPv); FR.tPv = setTimeout(gravarPvRapida, 700);
    pintarRapida();
  }
  function gravarPvRapida() {
    clearTimeout(FR.tPv);
    const { tipo, id, pv } = FR, reg = pv != null && registroDe(tipo, id);
    FR.pv = null;
    if (!reg || !S.sess || !S.mestre) return;
    const campo = SISTEMA.fichaRapida.vida, { id: _i, ...resto } = reg, dados = { ...(reg.dados || {}), [campo]: String(pv) };
    const novo = { ...resto, dados, ts: agora(), por: S.me, nome: dados.NOME || '' };
    const antes = { dados: reg.dados, ts: reg.ts, por: reg.por };
    Object.assign(reg, { dados, ts: novo.ts, por: novo.por });
    salvar(() => refFicha(tipo, id).set(novo)).then((ok) => { if (!ok && reg.dados === dados) { Object.assign(reg, antes); mudou(); } });
    mudou();
  }

  // ----- arquivo: baixar, salvar no Google Drive e trocar pela ficha de um arquivo do Drive -----
  function arquivoRapida(acao) {
    const reg = registroDe(FR.tipo, FR.id); if (!reg) return;
    const B = window.__backup, d = reg.dados || {}, nomeF = d.NOME || tituloFicha(FR.tipo, FR.id);
    const nomeArq = B.nomeArquivo(SISTEMA.id, { NOME: nomeF }, 'ficha');
    if (acao === 'baixar') { B.baixarArquivo(nomeArq, B.backupSoFicha(d)); toast('Ficha', `Arquivo de ${nomeF} baixado.`); return; }
    if (acao === 'salvar') { B.enviarProDrive(nomeArq, B.backupSoFicha(d), (t) => { if (t && !/^Abrindo/.test(t)) toast('Google Drive', t); }); return; }
    carregarRapida();
  }
  async function carregarRapida() {
    const { tipo, id } = FR;
    let texto;
    try { texto = await driveSketcher.abrir(); } catch (e) { toast('Google Drive', e.message || 'Não deu pra abrir o Drive.'); return; }
    if (texto == null) return;
    let b;
    try { b = window.__backup.lerBackup(texto); } catch (e) { toast('Ficha', e.message); return; }
    if (b.sistema !== SISTEMA.id) { toast('Ficha', `Essa ficha é de ${SISTEMAS[b.sistema].nome}, e a sessão é de ${SISTEMA.nome}.`); return; }
    let reg = registroDe(tipo, id);
    if (!reg || !S.sess || !S.mestre) return;
    const atual = (reg.dados && reg.dados.NOME) || tituloFicha(tipo, id), novoNome = b.ficha.NOME || 'sem nome';
    if (!(await confirmar(`Trocar a ficha de ${atual} pela do arquivo (${novoNome})?${tipo === 'player' ? ' O player vê a ficha nova na hora.' : ''}`, 'Trocar', 'Cancelar'))) return;
    reg = registroDe(tipo, id);
    if (!reg || !S.sess || !S.mestre) return;
    const { id: _i, ...resto } = reg, dados = b.ficha;
    const novo = { ...resto, dados, ts: agora(), por: S.me, nome: dados.NOME || '' };
    if (await salvar(() => refFicha(tipo, id).set(novo))) { Object.assign(reg, { dados, ts: novo.ts, por: novo.por }); toast('Ficha', 'Ficha trocada pela do arquivo.'); mudou(); }
  }

  // ----- desenho -----
  function pintarRapida() {
    if (!FR.el) return;
    const reg = registroDe(FR.tipo, FR.id);
    if (!reg || !S.sess || !S.mestre || !S.aberto || S.sec !== 'ferramentas') { fecharRapida(false); return; }
    const d = reg.dados || {}, r = SISTEMA.fichaRapida.resumo(d);
    if (FR.pv != null) r.pv = FR.pv;
    const morreu = r.pv === 0 || marcada('mortas', FR.tipo, FR.id), chave = JSON.stringify([r, morreu, d.NOME, d.PAPEL, d.NIVEL, (d.__img || '').length]);
    if (chave !== FR.chave) {
      FR.chave = chave;
      const dentro = FR.el.querySelector('.cm-fr-dentro'), foco = dentro.contains(document.activeElement) && document.activeElement.dataset.fr;
      const ferido = !morreu && r.pv != null && r.ferido != null && r.pv < r.ferido;
      const tit = d.NOME || tituloFicha(FR.tipo, FR.id), quem = [TIPOS_FICHA[FR.tipo], FR.tipo === 'player' && d.NOME ? nome(FR.id) : null, d.PAPEL ? d.PAPEL + (d.NIVEL ? ` ${d.NIVEL}` : '') : null].filter(Boolean).join(' · ');
      const bt = (fr, rot, conteudo, onclick, off) => h('button', { type: 'button', class: 'cm-fr-bt', 'data-fr': fr, 'aria-label': rot, disabled: off ? 'disabled' : null, onclick }, conteudo);
      const v = (x) => (x == null ? '–' : String(x));
      const rot = (t, x) => h('div', { class: 'cm-fr-rot' }, h('span', { text: t }), x ? h('span', { text: x }) : null);
      const cheios = r.pv == null ? 0 : r.max ? Math.ceil((r.pv / r.max) * 7) : 7;
      const TOPO = 8;
      FR.el.querySelector('.cm-fr').className = 'cm-fr' + (morreu ? ' cm-fr-morta' : ferido ? ' cm-fr-ferida' : '');
      rc(dentro,
        h('div', { class: 'cm-fr-topo' },
          h('span', { class: 'cm-fr-foto' }, d.__img ? h('img', { src: d.__img, alt: '' }) : iniciais(tit)),
          h('div', { class: 'cm-fr-quem' }, h('h2', { text: tit }), h('span', { text: quem })),
          bt('x', 'Fechar', h('span', { class: 'cm-fr-x', 'aria-hidden': 'true' }), () => fecharRapida())),
        h('div', { class: 'cm-fr-vida' },
          h('div', { class: 'cm-fr-rot' }, h('span', { text: 'Vida' }), h('span', { class: 'cm-fr-estado', role: 'status', text: morreu ? 'Morta' : ferido ? 'Gravemente ferido' : r.pv == null ? 'Sem vida marcada' : 'De pé' })),
          h('div', { class: 'cm-fr-pv' }, bt('menos', 'Tirar 1 de vida', '−', () => mudarPvRapida(-1), r.pv == null || r.pv <= 0),
            h('b', {}, v(r.pv), r.max != null ? h('small', { text: '/' + r.max }) : null),
            bt('mais', 'Dar 1 de vida', '+', () => mudarPvRapida(1), r.pv == null || (r.max != null && r.pv >= r.max))),
          h('div', { class: 'cm-fr-barra', 'aria-hidden': 'true' }, Array.from({ length: 7 }, (_, i) => h('i', { class: i < cheios ? 'on' : null }))),
          h('div', { class: 'cm-fr-caixas' }, r.caixas.map(([t, x]) => h('div', {}, h('b', { text: v(x) }), h('span', { text: t }))))),
        h('div', { class: 'cm-fr-acao' },
          rot('Ataques', r.ataques.length ? 'Dano' : null),
          r.ataques.length ? r.ataques.map((a) => h('div', { class: 'cm-fr-at' }, h('span', { text: a.nome }), a.bonus != null ? h('b', { text: '+' + a.bonus }) : null, h('em', { text: a.dano || '–' }))) : h('p', { class: 'cm-fr-vazio', text: 'Nenhuma arma na ficha.' }),
          rot('Melhores perícias', r.pericias.length > TOPO ? `${TOPO} de ${r.pericias.length}` : null),
          r.pericias.length ? h('div', { class: 'cm-fr-per' }, r.pericias.slice(0, TOPO).map((p) => h('div', {}, h('span', { text: p.nome }), h('b', { text: p.total })))) : h('p', { class: 'cm-fr-vazio', text: 'Nenhuma perícia na ficha.' })),
        h('div', { class: 'cm-fr-atr' }, r.atributos.map(([t, x]) => h('div', {}, h('span', { text: t }), h('b', { text: v(x) })))),
        h('div', { class: 'cm-fr-arq' }, rot('Arquivo'), h('div', { class: 'cm-fr-arq-bts' },
          bt('baixar', 'Baixar a ficha em arquivo', 'Baixar', () => arquivoRapida('baixar')),
          prepararDrive(bt('drive-salvar', 'Salvar a ficha no Google Drive', 'Salvar no Drive', () => arquivoRapida('salvar'))),
          prepararDrive(bt('drive-abrir', 'Trocar pela ficha de um arquivo do Google Drive', 'Carregar do Drive', () => arquivoRapida('carregar'))))),
        h('div', { class: 'cm-fr-pe' }, h('p', { text: r.extra.join(', ') }), h('button', { type: 'button', class: 'cm-fr-bt cm-fr-completa', 'data-fr': 'completa', onclick: completaRapida, text: 'Ficha completa' })));
      if (foco) { const b = dentro.querySelector(`[data-fr="${foco}"]:not(:disabled)`); (b || FR.el.querySelector('.cm-fr')).focus({ preventScroll: true }); }
    }
    posRapida();
  }
  // do lado do card, onde couber; sem espaço dos lados (celular), no meio da largura, embaixo
  function posRapida() {
    if (!FR.el) return;
    const caixa = FR.el.querySelector('.cm-fr'), mira = FR.el.querySelector('.cm-fr-mira'), fio = FR.el.querySelector('.cm-fr-fio');
    const card = FR_CARD(FR.tipo, FR.id), c = card && card.getBoundingClientRect(), W = innerWidth, H = innerHeight, L = caixa.offsetWidth, A = caixa.offsetHeight;
    const some = !c || !c.width;
    mira.classList.toggle('cm-fr-sem', some);
    if (!some) Object.assign(mira.style, { left: c.left + 'px', top: c.top + 'px', width: c.width + 'px', height: c.height + 'px' });
    const V = 42; // o vão onde passa o fio
    const dir = !some && c.right + V + L <= W - 8, esq = !some && !dir && c.left - V - L >= 8;
    const x = dir ? c.right + V : esq ? c.left - V - L : (W - L) / 2;
    const y = Math.max(8, Math.min(H - A - 8, dir || esq ? c.top + c.height / 2 - A / 2 : H));
    Object.assign(caixa.style, { left: Math.max(0, x) + 'px', top: y + 'px' });
    fio.hidden = !(dir || esq);
    if (!fio.hidden) Object.assign(fio.style, { left: (dir ? c.right : c.left - V) + 'px', top: Math.max(y + 40, Math.min(y + A - 50, c.top + c.height / 2)) + 'px', width: V + 'px' });
    molduraRapida(caixa.querySelector('.cm-fr-moldura'), L, A);
  }
  function molduraRapida(el, L, A) {
    if (el.dataset.t === `${L}x${A}`) return;
    el.dataset.t = `${L}x${A}`;
    const m = Math.min(270, L * 0.68), listras = [];
    for (let x = m + 28; x < Math.min(m + 142, L - 22); x += 14) listras.push(`M${x} 9l7-8h7l-7 8z`);
    el.innerHTML = `<svg width="${L}" height="${A}" viewBox="0 0 ${L} ${A}">`
      + `<path class="cm-fr-m1" d="M24 1.5H${m}l12 12H${L - 1.5}V${A - 34}l-32 32.5H190l-9-9H60l-9 9H1.5V24z"/>`
      + `<path class="cm-fr-m2" d="M1.5 24L24 1.5H120M${L - 1.5} ${A - 34}l-32 32.5H${L - 150}M3 96V210"/>`
      + `<path class="cm-fr-m3" d="${listras.join('')}"/>${L > 560 ? `<path class="cm-fr-m4" d="M${L - 130} 6H${L - 2}"/>` : ''}</svg>`;
  }
  addEventListener('resize', posRapida);
  // ----- menu de combate -----
  // blocos de um lado: quem está na ordem vem primeiro, com o número; quem não está fica apagado no fim
  function grupoCombate(tit, lado, o) {
    const dentro = (o ? o.lista.map((x, n) => ({ x, n })) : []).filter(({ x }) => ladoDe(x.tipo, x.id) === lado);
    return h('div', { class: 'cm-fb-grupo cm-lado-' + lado },
      h('div', { class: 'cm-faixa cm-faixa-' + lado, text: `${tit} (${dentro.length})` }),
      h('div', { class: 'cm-fb-grade' },
        dentro.map(({ x, n }) => blocoFicha(x.tipo, x.id, { num: n + 1, lado: true, tirar: true })),
        h('button', { type: 'button', class: 'cm-fb cm-fb-novo cm-fb-add', onclick: () => abrirAddCombate(lado) },
          h('b', { text: '+' }), h('span', { text: lado === 'aliado' ? 'Adicionar aliado' : 'Adicionar inimigo' }))));
  }
  const ESTADO_AT = { pendente: 'esperando resposta', aceito: 'aceitou o dano', contestado: 'não aceitou o dano', defendeu: 'se defendeu', falhou: 'não se defendeu' };
  function pintarCombate() {
    const o = ordem();
    const cont = (S.d.ataques || []).filter((a) => a.estado === 'contestado');
    const ult = (S.d.ataques || []).slice(0, 12);
    const resolvidos = (S.d.ataques || []).filter((a) => a.estado !== 'pendente' && a.estado !== 'contestado');
    rc(S.ui.area,
      h('div', { class: 'cm-cb-acoes' },
        SISTEMA.recursos.ataque ? btn('Atacar / aplicar dano', () => abrirAtaque(), 'cm-pri') : null,
        btn('Alertar players', abrirAlerta),
        o ? btn('Editar ordem', abrirOrdem) : null),
      cont.length ? h('div', { class: 'cm-fb-grupo' }, h('div', { class: 'cm-faixa', text: `Não aceitaram (${cont.length})` }),
        h('div', { class: 'cm-lista' }, cont.map((a) => h('div', { class: 'cm-linha cm-linha-fixa' },
          h('span', { class: 'cm-rot', text: `${a.dano} dano` }),
          h('span', { class: 'cm-linha-txt' }, h('b', { text: `${nome(a.alvo)} não aceitou` }), h('small', { text: `${a.de}${a.texto ? ': ' + corte(a.texto, 60) : ''}` })),
          btn('Decidir', () => decidir(a), 'cm-mini cm-pri'))))) : null,
      o ? h('div', { class: 'cm-cb-vezbar' },
        h('div', { class: 'cm-ml-vez-tit' }, h('small', { text: `Rodada ${o.rodada || 1} · ${o.vez + 1} de ${o.lista.length}` }), h('b', { text: o.lista[o.vez] ? 'Vez de ' + tituloFicha(o.lista[o.vez].tipo, o.lista[o.vez].id) : '' })),
        h('div', { class: 'cm-row' }, btn('‹ Anterior', () => passarVez(-1), 'cm-mini'), btn('Próxima vez ›', () => passarVez(1), 'cm-pri'),
          btn('Encerrar combate', async () => { if (await confirmar('Encerrar o combate e apagar a ordem de jogada?', 'Encerrar')) await salvar(() => dok('mestreEstado', 'ordem').delete()); }, 'cm-mini cm-perigo')))
        : nota('Tiroteio de sexta à noite', 'Ninguém no combate ainda. Toque em “Adicionar aliado” ou “Adicionar inimigo” pra escolher quem entra. A ordem em que você adiciona vira a ordem de jogada.'),
      grupoCombate('Aliados', 'aliado', o),
      grupoCombate('Inimigos', 'inimigo', o),
      h('div', { class: 'cm-fb-grupo' }, h('div', { class: 'cm-faixa', text: 'Últimos ataques' }),
        ult.length ? h('div', { class: 'cm-lista' }, ult.map((a) => h('div', { class: 'cm-linha cm-linha-fixa cm-at-' + a.estado },
          h('span', { class: 'cm-rot', text: a.estado === 'falhou' ? `−${a.danoFinal} PV` : a.estado === 'aceito' ? `−${a.dano} PV` : `${a.dano} dano` }),
          h('span', { class: 'cm-linha-txt' }, h('b', { text: `${a.de} → ${nome(a.alvo)}` }), h('small', { text: ESTADO_AT[a.estado] || a.estado })),
          h('span', { class: 'cm-quando', text: quando(a.fimTs || a.respTs || a.ts) }))))
          : h('div', { class: 'cm-vazio', text: 'Nenhum ataque ainda.' }),
        resolvidos.length ? h('div', { class: 'cm-row' }, btn('Limpar os resolvidos', async () => { await salvar(async () => { for (const a of resolvidos) await dok('ataques', a.id).delete(); }); }, 'cm-mini')) : null));
  }
  const nota = (tit, txt) => h('aside', { class: 'cm-nota' }, h('b', { text: tit }), h('p', { text: txt }));
  function blocoFicha(tipo, id, op = {}) {
    const f = registroDe(tipo, id), d = (f && f.dados) || {};
    const tit = d.NOME || (tipo === 'player' ? nome(id) : `${TIPOS_FICHA[tipo]} sem nome`);
    const linhas = [tipo === 'player' && d.NOME ? nome(id) : null, d.PAPEL || null].filter(Boolean);
    const stats = [['REF', d.REF], ['DES', d.DES], ['BODY', d.TCO], ['PB', d['PB 1']]].filter(([, v]) => v !== undefined && v !== '');
    const pv = d['PONTOS DE VIDA'];
    const abrirEste = (e) => { if (f) abrirRapida(tipo, id, e); }; // 1 clique: ficha rápida; 2: a completa (ficha-rapida.js)
    const morreu = morta(tipo, id);
    return h('div', { class: 'cm-fb-w' + (naVez(tipo, id) ? ' cm-vez' : '') + (op.fora ? ' cm-fb-fora' : '') + (op.olho && oculta(tipo, id) ? ' cm-fb-oculta' : '') + (morreu ? ' cm-fb-morta' : '') }, h('div', { class: `cm-fb cm-fb-${tipo}` + (f ? '' : ' cm-fb-off'), role: 'button', 'data-ficha': `${tipo}:${id}`, tabindex: f ? '0' : '-1', 'aria-disabled': f ? null : 'true',
      onclick: abrirEste, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirEste(e); } } },
      h('div', { class: 'cm-fb-topo' }, op.num ? h('span', { class: 'cm-fb-num', text: op.num + 'º' }) : null, h('span', { text: TIPOS_FICHA[tipo] }),
        op.lado && tipo !== 'player' && tipo !== 'demo' ? h('button', { type: 'button', class: 'cm-fb-lado', title: 'Trocar de lado', text: ladoDe(tipo, id) === 'aliado' ? '→ inimigo' : '→ aliado', onclick: (e) => { e.stopPropagation(); trocarLado(id); } }) : null,
        op.olho ? (() => { const fav = favorita(tipo, id); const b = h('button', { type: 'button', class: 'cm-fb-olho cm-fb-estrela' + (fav ? ' on' : ''), title: fav ? 'Tirar da frente' : 'Deixar sempre na frente', 'aria-label': fav ? 'Tirar a estrela' : 'Marcar com estrela', onclick: (e) => { e.stopPropagation(); alternarMarca('favoritas', tipo, id); } }); b.innerHTML = ESTRELA.replace('FILL', fav ? 'currentColor' : 'none'); return b; })() : null,
        op.olho ? (() => { const mm = marcada('mortas', tipo, id), pz = pvZerado(tipo, id); const b = h('button', { type: 'button', class: 'cm-fb-olho cm-fb-matar' + (mm || pz ? ' on' : ''), title: pz && !mm ? 'Morta (PV 0)' : mm ? 'Marcar como viva' : 'Marcar como morta', 'aria-label': mm ? 'Marcar como viva' : 'Marcar como morta', onclick: (e) => { e.stopPropagation(); if (pz && !mm) { toast('Ficha', 'Ela está morta porque os Pontos de Vida estão em 0. Pra voltar, aumente a vida na ficha.'); return; } alternarMarca('mortas', tipo, id); } }); b.innerHTML = CAVEIRA; return b; })() : null,
        op.olho ? (() => { const b = h('button', { type: 'button', class: 'cm-fb-olho', title: oculta(tipo, id) ? 'Mostrar ficha' : 'Ocultar ficha', 'aria-label': oculta(tipo, id) ? 'Mostrar ficha' : 'Ocultar ficha', onclick: (e) => { e.stopPropagation(); alternarOculta(tipo, id); } }); b.innerHTML = oculta(tipo, id) ? OLHO_X : OLHO; return b; })() : null,
        op.tirar ? h('button', { type: 'button', class: 'cm-fb-x', title: 'Tirar do combate', 'aria-label': 'Tirar do combate', onclick: (e) => { e.stopPropagation(); tirarDoCombate({ tipo, id }); } }, icone('remover')) : null,
        !op.lado && tipo !== 'player' ? h('button', { type: 'button', class: 'cm-fb-x', title: 'Apagar ficha', 'aria-label': 'Apagar ficha', onclick: (e) => { e.stopPropagation(); apagarFicha(tipo, id); } }, icone('remover')) : null),
      h('div', { class: 'cm-fb-corpo' },
        h('div', { class: 'cm-fb-foto' }, d.__img ? h('img', { src: d.__img, alt: '' }) : iniciais(tit), morreu ? caveira('cm-caveira cm-fb-cav') : null),
        h('div', { class: 'cm-fb-txt' }, h('b', { text: tit }), linhas.map((l) => h('small', { text: l })),
          stats.length ? h('span', { class: 'cm-fb-stats' }, stats.map(([k, v], i) => [i ? h('i', { text: ' • ' }) : null, h('span', {}, h('em', { text: k }), ' ' + v)])) : null)),
      favorita(tipo, id) ? h('span', { class: 'cm-fb-fav', title: 'Sempre na frente' }, icone('estrela')) : null,
      h('div', { class: 'cm-fb-pe' },
        morreu ? h('span', { class: 'cm-fb-pv cm-fb-morto' }, caveira(), 'Morta') : pv ? h('span', { class: 'cm-fb-pv', text: `PV ${pv}` }) : null,
        h('span', { text: !f ? 'a ficha ainda não chegou: peça pro player abrir o site de novo' : (f.por === S.me ? 'você mexeu ' : 'atualizada ') + quando(f.ts) }))));
  }
  const blocoNovo = (tipo) => h('button', { type: 'button', class: 'cm-fb cm-fb-novo', onclick: () => novaFicha(tipo) },
    h('b', { text: '+' }), h('span', { text: tipo === 'npc' ? 'Nova ficha de NPC' : 'Nova ficha de monstro' }));

  ligarMenu();
  addEventListener('cm-asset', () => mudou());
  iniciar();
})();

/* ===== ficha nítida no celular =====
   Em pé, a ficha inteira cabe em ~20% do tamanho e o texto vira borrão. Aqui:
   - tocar na ficha (página inteira) amplia no ponto tocado, num tamanho que dá pra ler e editar;
   - botões − / + / "Página inteira" no canto; tocar duas vezes num espaço vazio volta pra página inteira.
   A ampliação muda o tamanho de verdade (zoom do CSS), então o navegador redesenha tudo nítido. */
(() => {
  const PASSOS = [0.35, 0.45, 0.6, 0.8, 1, 1.25];
  const PADRAO = 0.45;
  const stage = document.querySelector('.stage');
  if (!stage || typeof applyScale !== 'function') return;
  const emPe = () => celular() && !document.body.classList.contains('land');
  const folha = () => document.querySelector('.sheet.active');
  const ehPdf = () => { const s = folha(); return !!(s && s.classList.contains('pdfpage')); };
  const ampliada = () => zoomMode === 'manual';

  const b = (txt, tit, fn, cls) => { const e = document.createElement('button'); e.type = 'button'; e.className = 'zmc-b' + (cls ? ' ' + cls : ''); e.textContent = txt; e.title = tit; e.setAttribute('aria-label', tit); e.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); }); return e; };
  const ctl = document.createElement('div'); ctl.className = 'zmc'; ctl.hidden = true;
  const menos = b('−', 'Diminuir', () => passo(-1));
  const pct = document.createElement('span'); pct.className = 'zmc-pct';
  const mais = b('+', 'Aumentar', () => passo(1));
  const inteira = b('Página inteira', 'Ver a página inteira', () => aplicar(null), 'zmc-largo');
  const ampliar = b('Ampliar', 'Ampliar a ficha', () => aplicar(PADRAO, centro()), 'zmc-largo zmc-pri');
  const dica = document.createElement('span'); dica.className = 'zmc-dica'; dica.textContent = 'ou toque na ficha';
  ctl.append(ampliar, dica, menos, pct, mais, inteira);
  document.body.append(ctl);

  const centro = () => ({ x: innerWidth / 2, y: Math.min(innerHeight / 2, (folha() ? folha().getBoundingClientRect().bottom : innerHeight) - 40) });
  function aplicar(v, ancora) {
    const sh = folha();
    let rel = null;
    if (ancora && sh) { const r = sh.getBoundingClientRect(); rel = { x: (ancora.x - r.left) / r.width, y: (ancora.y - r.top) / r.height, cx: ancora.x, cy: ancora.y }; }
    if (v == null) zoomMode = 'fit'; else { zoomMode = 'manual'; zoomVal = v; }
    applyScale();
    if (rel && sh) {
      const r = sh.getBoundingClientRect();
      stage.scrollLeft += (r.left + rel.x * r.width) - rel.cx;
      window.scrollBy(0, (r.top + rel.y * r.height) - rel.cy);
    } else if (v == null) { stage.scrollLeft = 0; }
    pintar();
  }
  // modo ajuda (celular): 1) página inteira pro player ver onde fica; 2) amplia no campo num tamanho que dá pra ler
  window.__cprAjudaCel = (el, etapa) => {
    if (!el || !celular() || !ehPdf()) return false;
    const sh = folha(); if (!sh || !sh.contains(el)) return false;
    if (etapa === 'inteira') { if (ampliada()) aplicar(null); window.scrollTo({ top: 0, behavior: 'instant' }); return true; }
    const r = el.getBoundingClientRect(), esc = sh.getBoundingClientRect().width / 1920;
    if (!r.width || !esc) return false;
    const v = Math.max(0.35, Math.min(1, (innerWidth - 28) / (r.width / esc)));
    if (!ampliada() || r.width > innerWidth - 12) aplicar(v, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    const r2 = el.getBoundingClientRect();
    stage.scrollLeft += (r2.left + r2.width / 2) - innerWidth / 2;
    window.scrollBy({ left: 0, top: (r2.top + r2.height / 2) - innerHeight * 0.42, behavior: 'smooth' });
    return true;
  };
  function passo(d) {
    const atual = ampliada() ? zoomVal : 0;
    let i = PASSOS.findIndex((x) => x > atual + 0.001);
    if (d < 0) { i = PASSOS.slice().reverse().findIndex((x) => x < atual - 0.001); i = i < 0 ? -1 : PASSOS.length - 1 - i; }
    if (i < 0) { aplicar(null); return; }
    aplicar(PASSOS[i], centro());
  }
  function pintar() {
    const mostra = celular() && ehPdf() && !document.body.classList.contains('comu-on') && !(document.getElementById('menu') || {}).classList?.contains('open');
    ctl.hidden = !mostra;
    document.body.classList.toggle('zm-ctl', mostra);
    const amp = ampliada();
    document.body.classList.toggle('zm-ampliada', amp && celular());
    document.body.classList.toggle('zm-toca', !amp && emPe() && ehPdf());
    ampliar.hidden = dica.hidden = amp;
    dica.hidden = amp || !emPe();
    menos.hidden = pct.hidden = mais.hidden = inteira.hidden = !amp;
    pct.textContent = Math.round(zoomVal * 100) + '%';
  }
  // página inteira (em pé): tocar amplia ali; os campos só recebem toque depois de ampliar
  stage.addEventListener('click', (e) => {
    if (ampliada() || !emPe() || !ehPdf()) return;
    const sh = folha(); if (!sh || !sh.contains(e.target)) return;
    e.preventDefault();
    aplicar(PADRAO, { x: e.clientX, y: e.clientY });
  });
  // ampliada: dois toques num espaço sem campo voltam pra página inteira
  stage.addEventListener('dblclick', (e) => {
    if (!ampliada() || !celular() || !ehPdf()) return;
    if (e.target.closest('input,textarea,select,button,label,[contenteditable]')) return;
    aplicar(null);
  });
  // girou o celular ou mudou de página: volta pro encaixe automático
  let larg = innerWidth;
  addEventListener('resize', () => { if (Math.abs(innerWidth - larg) > 80 && ampliada() && celular()) { larg = innerWidth; aplicar(null); } else { larg = innerWidth; pintar(); } });
  addEventListener('sk:pagina', () => setTimeout(pintar, 0));
  new MutationObserver(pintar).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  const mn = document.getElementById('menu'); if (mn) new MutationObserver(pintar).observe(mn, { attributes: true, attributeFilter: ['class'] });
  pintar();
})();

(() => {
  if (typeof applyScale !== 'function') return;
  /* ===== zoom na ficha com Ctrl + rodinha (ou pinça do touchpad) e Ctrl + / Ctrl −, aproximando onde está o mouse =====
     Só a ficha aumenta (a barra de cima fica do tamanho normal) e o ponto embaixo do mouse continua no lugar. */
  const toque = () => matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
  const fichaAberta = () => { const sh = document.querySelector('.sheet.active'); return sh && sh.classList.contains('pdfpage') && !document.body.classList.contains('comu-on') && !document.body.classList.contains('cartoes') ? sh : null; };
  let mx = innerWidth / 2, my = innerHeight / 2;
  addEventListener('mousemove', (e) => { mx = e.clientX; my = e.clientY; }, { passive: true });
  let ancora = null;
  function zoomEm(fator, cx, cy) {
    const sh = fichaAberta(); if (!sh) return false;
    const r = sh.getBoundingClientRect();
    const atual = r.width / 1920;
    const fit = encaixe();
    let novo = Math.min(ZMAX, Math.max(ZMIN, atual * fator));
    // ponto da ficha embaixo do mouse (em px da ficha sem escala). Durante um mesmo gesto o ponto fica guardado:
    // enquanto a ficha ainda é mais estreita que a tela ela fica centralizada e não dá pra segurar o ponto,
    // mas assim que der pra rolar ele volta pra baixo do mouse.
    let px, py;
    if (ancora && Math.abs(ancora.cx - cx) < 4 && Math.abs(ancora.cy - cy) < 4 && Date.now() - ancora.t < 1500) { px = ancora.px; py = ancora.py; }
    else { px = Math.min(1920, Math.max(0, (cx - r.left) / atual)); py = Math.min(1080, Math.max(0, (cy - r.top) / atual)); }
    ancora = { px, py, cx, cy, t: Date.now() };
    // passando pelo tamanho que cabe na tela, ele "gruda" ali um instante; dá pra continuar afastando até 20%
    if (Math.abs(novo - fit) < 0.015) { zoomMode = 'fit'; } else { zoomMode = 'manual'; zoomVal = novo; }
    applyScale();
    const r2 = sh.getBoundingClientRect(), s2 = r2.width / 1920;
    const st = document.querySelector('.stage');
    if (st) st.scrollLeft += (r2.left + px * s2) - cx;
    window.scrollBy({ left: 0, top: (r2.top + py * s2) - cy, behavior: 'instant' });
    selo(Math.round(s2 * 100));
    return true;
  }
  // mostra o tamanho por um instante, perto do mouse
  const badge = document.createElement('div'); badge.className = 'zm-selo'; badge.hidden = true; document.body.append(badge);
  let tSelo = 0;
  function selo(pct) {
    badge.textContent = pct + '%'; badge.hidden = false;
    badge.style.left = Math.min(innerWidth - 70, mx + 14) + 'px'; badge.style.top = Math.min(innerHeight - 40, my + 14) + 'px';
    clearTimeout(tSelo); tSelo = setTimeout(() => { badge.hidden = true; }, 900);
  }
  addEventListener('wheel', (e) => {
    if (!e.ctrlKey || toque() || !fichaAberta()) return;
    e.preventDefault();
    // rodinha: ~10% por clique; pinça do touchpad manda passos pequenos
    const passo = Math.max(-1, Math.min(1, -e.deltaY / (e.deltaMode === 1 ? 3 : 100)));
    zoomEm(Math.pow(1.12, passo), e.clientX, e.clientY);
  }, { passive: false });
  addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || toque() || !fichaAberta()) return;
    const k = e.key;
    if (k === '+' || k === '=' || k === 'Add') { e.preventDefault(); zoomEm(1.15, mx, my); }
    else if (k === '-' || k === '_' || k === 'Subtract') { e.preventDefault(); zoomEm(1 / 1.15, mx, my); }
    else if (k === '0' && zoomMode === 'manual') { e.preventDefault(); zoomMode = 'fit'; applyScale(); window.scrollTo(0, 0); const st = document.querySelector('.stage'); if (st) st.scrollLeft = 0; selo(Math.round((document.querySelector('.sheet.active').getBoundingClientRect().width / 1920) * 100)); }
  });

  /* ===== mãozinha: segurar o botão direito e arrastar move a ficha, como num leitor de PDF =====
     Só no PC (mouse) e só quando a ficha não cabe na tela (com zoom). Um clique direito sem arrastar continua
     abrindo o menu do navegador (no Windows ele aparece ao soltar o botão). No Mac/Linux o menu abre ao apertar,
     então ali ele só fica de fora em cima de um campo, pra copiar e colar continuar funcionando. */
  const MEXEU = 4; // px até virar arrasto
  let mao = null, arrastou = false;
  const editavel = (el) => !!(el && el.closest && el.closest('input,textarea,select,[contenteditable]'));
  const rola = (st) => st.scrollWidth > st.clientWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1;
  function soltar() {
    if (!mao) return;
    if (mao.capa) mao.capa.remove();
    arrastou = mao.mexeu;
    mao = null;
    setTimeout(() => { arrastou = false; }, 400); // o menu do Windows chega logo depois de soltar
  }
  addEventListener('pointerdown', (e) => {
    if (e.button !== 2 || e.pointerType !== 'mouse' || toque() || !fichaAberta()) return;
    const st = e.target.closest && e.target.closest('.stage');
    if (!st || !rola(st)) return;
    mao = { id: e.pointerId, x: e.clientX, y: e.clientY, sl: st.scrollLeft, sy: scrollY, st, mexeu: false, capa: null };
  }, true);
  addEventListener('pointermove', (e) => {
    if (!mao || e.pointerId !== mao.id) return;
    if (!(e.buttons & 2)) { soltar(); return; }
    const dx = e.clientX - mao.x, dy = e.clientY - mao.y;
    if (!mao.mexeu) {
      if (Math.abs(dx) < MEXEU && Math.abs(dy) < MEXEU) return;
      mao.mexeu = true;
      // capa invisível por cima de tudo: mostra a mão fechada e não deixa o arrasto passar por cima dos campos
      const c = document.createElement('div');
      c.className = 'zm-mao';
      c.style.cssText = 'position:fixed;inset:0;z-index:2147483646;cursor:grabbing;background:transparent';
      document.body.append(c); mao.capa = c;
      try { c.setPointerCapture(e.pointerId); } catch (_) { /* sem captura: os eventos ainda chegam pela janela */ }
    }
    e.preventDefault();
    mao.st.scrollLeft = mao.sl - dx;
    window.scrollTo({ left: scrollX, top: mao.sy - dy, behavior: 'instant' });
  }, true);
  addEventListener('pointerup', (e) => { if (mao && e.pointerId === mao.id && !(e.buttons & 2)) soltar(); }, true);
  addEventListener('pointercancel', (e) => { if (mao && e.pointerId === mao.id) soltar(); }, true);
  addEventListener('blur', soltar);
  addEventListener('contextmenu', (e) => {
    if (arrastou) { e.preventDefault(); arrastou = false; return; }      // Windows: soltou depois de arrastar
    if (mao && !mao.mexeu && !editavel(e.target)) e.preventDefault();  // Mac/Linux: o menu viria antes do arrasto
  }, true);
})();

