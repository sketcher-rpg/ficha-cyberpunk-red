/* ================= Criação rápida: o guia que o player segue pra preencher a ficha =================
   Nada vem pronto: o mestre monta a criação no Configurar (criacao-etapas.js). Cada etapa dele vira um passo
   do guia, na ordem, e no fim o passo Pronto confere e preenche a ficha. Os blocos de uma etapa: texto, roleta
   (tabela com dado), escolha, texto livre, pontos pra dividir, valor fixo e página do livro (mostra a página do
   PDF carregado em Livros). Cada um escreve num campo da ficha.
   Vale pra qualquer RPG do Sketcher. O que for regra de um sistema (contas que a ficha não faz sozinha) vem de
   SISTEMA.criacao.depois, registrado com registrarCriacao() (ex.: sistemas/cpr/criacao-regras.js).
   Os dados (aparelho, arquivo, mesa) e a roleta moram em dados.js; a leitura de tabelas do PDF em pdf.js.
   Sortear (o ícone de sorteio na roleta, na escolha, nos pontos e o "Sortear tudo" da etapa) decide o resultado e
   põe no guia na hora (sem animação).
   Roleta: as linhas pra marcar (ou "Outra coisa", pra escrever a sua). Sem linhas, se o bloco diz onde está a tabela
   no livro (livro: { pag, tab, col }; numa criação de antes ou da mesa, vale a do modelo do sistema com o mesmo id),
   a tabela é lida do PDF que a pessoa pôs na página Livros, na hora, e fica só na memória (nada do livro fica no site);
   sem o PDF, vira um campo pra escrever. Tabela de atributos (livro.campos): cada linha preenche os campos, e
   "Outros números" (ou sem o livro) são os valores à mão. */
(function criacaoRapida() {
  const D = window.__criacaoDados;
  if (!$('#btn-criar') || !D) return; // o botão "Criar personagem" fica no grupo Ficha do menu

  // ---------- estado (fechar e abrir, ou recarregar a página, continua de onde parou) ----------
  // as respostas ficam no sessionStorage da aba: o celular recarrega a página sozinho quando a pessoa troca de app
  const ANDAMENTO = `sk-cria-andamento-${SISTEMA.id}`, GUARDA = ['passo', 'lp', 'lpN', 'lpR', 'ex', 'desgaste', 'boneco'];
  let est, hudMoldura = null;
  // desgaste: a cada passo passado a infraestrutura fica mais avariada (passagem.js e a cicatriz na moldura, hud.js)
  function zerar() { est = { passo: 0, lp: {}, lpN: {}, lpR: {}, ex: {}, editando: false, desgaste: 0, boneco: '' }; if (hudMoldura) hudMoldura.desgaste(0); }
  zerar();
  try {
    const g = JSON.parse(sessionStorage.getItem(ANDAMENTO) || 'null');
    if (g && typeof g === 'object') for (const k of GUARDA) if (typeof g[k] === typeof est[k] && g[k] !== null) est[k] = g[k];
  } catch { /* nada guardado: começa do zero */ }
  // mestre: cada criação começa em branco e sai numa ficha nova (comunidade/marca-canto.js); a que está aberta não entra na conta
  const fichaNova = () => !!(window.__cmCriacao && window.__cmCriacao.fichaNova());
  const fichaBase = () => (fichaNova() ? Object.fromEntries(fields.map((f) => [f.dataset.f, f.type === 'checkbox' ? false : ''])) : collect());
  const respondeu = () => [est.lp, est.lpN, est.ex].some((o) => Object.values(o).some((v) => v != null && v !== '' && v !== false));
  const comecou = () => est.passo > 0 || respondeu();
  let retomar = comecou(); // a página recarregou no meio: a primeira abertura continua de onde parou
  function lembrar() {
    try {
      if (comecou()) sessionStorage.setItem(ANDAMENTO, JSON.stringify(Object.fromEntries(GUARDA.map((k) => [k, est[k]]))));
      else sessionStorage.removeItem(ANDAMENTO);
    } catch { /* sem espaço: fica só na memória */ }
  }
  const cfg = () => D.atual();
  const chaveBl = (e, b) => `${e.id}:${b.id}`;
  const semMais = (c) => String(c || '').replace(/\+$/, '');
  const acharCampo = (k) => (window.__criacaoEtapas ? window.__criacaoEtapas.acharCampo(k) : String(k || '').trim().toUpperCase());
  const rotuloCampo = (k) => (window.__criacaoEtapas ? window.__criacaoEtapas.rotulo(semMais(k)) : semMais(k));
  // opção de escolha: "Elfo | NOTAS = Visão no escuro | NIVEL = 2 | SOBRE = texto" (o texto e, depois das barras,
  // outros campos; SOBRE não vai pra ficha: é o que aparece embaixo da opção quando ela é marcada)
  function opcao(s) {
    const [txt, ...resto] = String(s).split('|').map((x) => x.trim());
    const pares = resto.map((r) => { const m = /^(.+?)\s*=\s*([\s\S]*)$/.exec(r); return m ? [m[1].trim(), m[2].trim()] : null; }).filter(Boolean);
    const sobre = pares.filter(([c]) => /^sobre$/i.test(c)).map(([, v]) => v).join('\n');
    return { txt, sobre, extras: pares.filter(([c]) => !/^sobre$/i.test(c)) };
  }
  const montarOpcao = (txt, extras, sobre) => [String(txt).replace(/\|/g, '/').trim(), ...extras.map(([c, v]) => `${c} = ${v}`),
    ...(String(sobre || '').trim() ? [`SOBRE = ${String(sobre).replace(/\|/g, '/').trim()}`] : [])].join(' | ');
  // uma etapa (ou um bloco) só aparece quando todas as condições dela valem: a resposta da escolha é um dos valores
  // (condição sem valores, ou de uma escolha que foi apagada, não conta). Bloco escondido não vai pra ficha.
  // a resposta de uma escolha escondida (a etapa dela não vale, ou o bloco não aparece) não conta
  function condVale() {
    const lugar = new Map(cfg().etapas.flatMap((e) => e.blocos.filter((b) => b.tipo === 'escolha').map((b) => [chaveBl(e, b), [e, b]])));
    const memo = new Map(), dentro = new Set();
    const aparece = (chave) => {
      if (memo.has(chave)) return memo.get(chave);
      if (dentro.has(chave)) return true; // condições em roda: não esconde
      dentro.add(chave);
      const [e, b] = lugar.get(chave), r = e.conds.every(vale) && (!b.conds || b.conds.every(vale));
      dentro.delete(chave); memo.set(chave, r);
      return r;
    };
    const vale = (c) => !c.valores.length || !lugar.has(c.bloco) || (aparece(c.bloco) && c.valores.includes(String(est.ex[c.bloco] || '')));
    return vale;
  }
  function etapasValendo() {
    const vale = condVale();
    return cfg().etapas.filter((e) => e.conds.every(vale));
  }
  function blocosValendo(e) {
    const vale = condVale();
    const bs = e.blocos.filter((b) => !b.conds || b.conds.every(vale));
    // o que "segue" uma roleta vem depois dela (as criações antigas tinham a língua antes da região cultural)
    for (let i = 0; i < bs.length; i++) {
      const ref = bs[i].tipo === 'livre' ? refDe(e, bs[i]) : null;
      const j = ref && ref.segue ? bs.findIndex((x) => x.id === ref.segue && x.tipo === 'roleta') : -1;
      if (j > i) { bs.splice(i, 0, bs.splice(j, 1)[0]); i++; }
    }
    return bs;
  }
  function passos() {
    const ex = etapasValendo();
    return ex.length ? [...ex.map((e) => ({ id: e.id, nome: e.nome || 'Etapa', fn: () => passoEtapa(e) })), { id: 'pronto', nome: 'Pronto', fn: passoPronto }] : [];
  }
  const numDo = (id) => passos().findIndex((p) => p.id === id) + 1;

  // ---------- montar a tela ----------
  let raiz = null, corpo = null, vidro = null, passosNav = null, btVoltar = null, btSeguir = null, livroBox = null, volta = null, avisoTopo = null;
  function h(tag, props, ...kids) { return D.h(tag, props, ...kids); }
  function montar() {
    raiz = h('div', { class: 'sk-cria', id: 'sk-cria', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sk-cria-tit', hidden: true });
    passosNav = h('ol', { class: 'sk-cria-passos' });
    corpo = h('div', { class: 'sk-cria-corpo' });
    // a tela de HUD: a moldura (hud.js) e a luz do mouse ficam nela; o corpo dentro é o que rola
    vidro = h('div', { class: 'sk-cria-vidro' }, corpo);
    if (window.__criacaoHud) hudMoldura = window.__criacaoHud.moldura(vidro);
    btVoltar = h('button', { type: 'button', class: 'sk-cria-bt', onclick: () => { if (est.editando) { est.editando = false; pintar(); focarTitulo(); } else ir(est.passo - 1); } });
    btSeguir = h('button', { type: 'button', class: 'sk-cria-bt pri', onclick: () => (est.passo === passos().length - 1 ? aplicar() : ir(est.passo + 1)) });
    avisoTopo = h('p', { class: 'sk-cria-aviso', role: 'status', hidden: true });
    raiz.append(h('div', { class: 'sk-cria-folha' },
      h('div', { class: 'sk-cria-topo' },
        h('h2', { id: 'sk-cria-tit' }, h('small', { text: 'Criação rápida' }), h('span', { text: 'Criar personagem' })),
        h('div', { class: 'sk-cria-topo-bts' },
          h('button', { type: 'button', class: 'sk-cria-x', 'aria-label': 'Fechar a criação rápida', title: 'Fechar', onclick: () => { fechar(); if (fichaNova()) { zerar(); lembrar(); } } }, icone('fechar')))),
      passosNav, avisoTopo, vidro,
      h('div', { class: 'sk-cria-rodape' }, btVoltar, btSeguir)));
    // a luz acompanha o mouse: no fundo e, mais forte, dentro da tela (acendendo a grade); no toque fica parada em cima
    let luzQuadro = 0, luzX = 0, luzY = 0;
    raiz.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      luzX = e.clientX; luzY = e.clientY;
      if (luzQuadro) return;
      luzQuadro = requestAnimationFrame(() => {
        luzQuadro = 0;
        const r = vidro.getBoundingClientRect();
        raiz.style.setProperty('--fx', `${Math.round(luzX)}px`);
        raiz.style.setProperty('--fy', `${Math.round(luzY)}px`);
        vidro.style.setProperty('--mx', `${Math.round(luzX - r.left)}px`);
        vidro.style.setProperty('--my', `${Math.round(luzY - r.top)}px`);
      });
    });
    vidro.addEventListener('animationend', () => vidro.classList.remove('liga'));
    document.body.append(raiz);
    volta = h('button', { type: 'button', class: 'sk-cria-volta', hidden: true, onclick: () => abrir() }, icone('anterior'), h('span', { text: 'Voltar pra criação' }));
    document.body.append(volta);
    // Esc (e o voltar do celular) fecha sem querer com facilidade: no meio da criação, deixa o "Voltar pra criação"
    aoEsc(45, () => { if (!raiz || raiz.hidden) return false; fechar(comecou()); return true; });
    raiz.addEventListener('input', lembrar);
    // a mesa mandou (ou trocou) a criação: repinta
    window.addEventListener('sk-criacao-mesa', () => { if (raiz && !raiz.hidden) pintar(); });
  }
  let avisoT = 0;
  function avisar(t) { if (!avisoTopo) return; avisoTopo.textContent = t; avisoTopo.hidden = false; clearTimeout(avisoT); avisoT = setTimeout(() => { avisoTopo.hidden = true; }, 9000); }
  const focarTitulo = () => { const t = corpo.querySelector('h3'); if (t) t.focus(); };

  function abrir() {
    if (!raiz) montar();
    openMenu(false);
    retomar = false;
    volta.hidden = true;
    raiz.hidden = false;
    document.body.classList.add('sk-criando');
    pintar();
    varrer();
    requestAnimationFrame(() => { const f = raiz.querySelector('.sk-cria-corpo button, .sk-cria-corpo input'); if (f) f.focus(); });
  }
  function fechar(manter = false) {
    if (!raiz) return;
    raiz.hidden = true;
    document.body.classList.remove('sk-criando');
    if (manter) volta.hidden = false;
  }
  // trocar de passo atravessa o túnel (passagem.js); tocar de novo enquanto passa pula direto
  function ir(n) {
    const P = window.__criacaoPassagem, pulou = !!(P && P.ativa());
    if (pulou) P.pular();
    const de = est.passo, novo = Math.max(0, Math.min(passos().length - 1, n));
    const anima = !!(P && raiz && !raiz.hidden && !est.editando && novo !== de && !pulou);
    const velho = anima ? [...corpo.childNodes].map((c) => c.cloneNode(true)) : null, rolou = corpo.scrollTop;
    est.editando = false; est.passo = novo; pintar(); corpo.scrollTop = 0;
    if (anima) {
      if (novo > de) est.desgaste = Math.min(8, est.desgaste + 1);
      if (hudMoldura) hudMoldura.desgaste(est.desgaste);
      P.tocar({ raiz, vidro, corpo, velho, rolou, de: de + 1, para: novo + 1, total: passos().length, desgaste: est.desgaste });
    } else varrer();
    focarTitulo();
  }
  // trocou de passo (ou abriu): a moldura pisca como tela ligando
  function varrer() { vidro.classList.remove('liga'); void vidro.offsetWidth; vidro.classList.add('liga'); }

  // os passos devolvem listas com buracos (null quando uma parte não aparece)
  const limpos = (l) => l.flat(Infinity).filter((x) => x != null && x !== false);
  function pintar() {
    pintarTela();
    lembrar();
    if (D.naoCoube()) avisar('A mudança não coube neste aparelho e some quando a página recarregar. Libere espaço (fotos das Anotações e do quadro ocupam mais) ou toque no + dos passos → Salvar arquivo.');
  }
  function pintarTela() {
    livroBox = null;
    const pode = D.podeEditar() && !!window.__criacaoEtapas;
    if (est.editando && !pode) est.editando = false;
    btVoltar.hidden = false;
    if (est.editando) {
      passosNav.hidden = true;
      corpo.replaceChildren(...limpos(window.__criacaoEtapas.editor({ repintar: pintarMantendo, livro: livroEscolhido, verLivro: visor, avisar })));
      btVoltar.replaceChildren(icone('anterior'), h('span', { text: 'Voltar pra criação' }));
      btVoltar.disabled = false; btSeguir.hidden = true;
      return;
    }
    const ps = passos();
    if (!ps.length) {
      passosNav.hidden = true; btVoltar.hidden = true; btSeguir.hidden = true;
      corpo.replaceChildren(...limpos(criacaoVazia(pode)));
      return;
    }
    passosNav.hidden = false; btSeguir.hidden = false;
    btVoltar.replaceChildren(icone('anterior'), h('span', { text: 'Voltar' }));
    est.passo = Math.max(0, Math.min(est.passo, ps.length - 1));
    passosNav.style.setProperty('--n', ps.length);
    passosNav.style.setProperty('--prog', ((est.passo + 1) / ps.length).toFixed(4));
    // pro mestre, um + no fim dos passos: etapa nova dele, que já abre no Configurar pra montar
    const mais = mestreAqui();
    passosNav.classList.toggle('com-mais', mais);
    passosNav.replaceChildren(...limpos([ps.map((p, i) => h('li', { class: i === est.passo ? 'on' : i < est.passo ? 'feito' : null },
      h('button', { type: 'button', 'aria-current': i === est.passo ? 'step' : null, title: p.nome, onclick: () => ir(i) }, h('b', { text: String(i + 1) }), h('span', { text: p.nome })))),
      mais ? h('li', { class: 'sk-cria-passo-mais' }, h('button', { type: 'button', title: 'Montar uma etapa sua (só o mestre vê)', 'aria-label': 'Pôr uma etapa nova', onclick: etapaNova }, h('b', { text: '+' }))) : null]));
    // só etapas em branco no aparelho: em vez da tela vazia, o caminho pra criação pronta
    const soBranco = pode && D.vazia() && D.faltando() && D.origem().startsWith('local');
    corpo.replaceChildren(...limpos([ps[est.passo].fn(), soBranco ? [h('p', { class: 'sk-cria-txt', text: 'Esta criação só tem etapas em branco.' }), h('div', { class: 'sk-cria-linha' }, botaoPronta())] : null]));
    btVoltar.disabled = est.passo === 0;
    const fim = est.passo === ps.length - 1;
    btSeguir.replaceChildren(h('span', { text: fim ? 'Preencher a ficha' : 'Próximo' }), icone(fim ? 'concluido' : 'proximo'));
  }
  // etapa nova do mestre: entra na criação deste aparelho (antes do Pronto) e abre no Configurar, já aberta pra pôr os
  // blocos; numa sessão, vai pra mesa quando ele mandar (Mandar pra mesa, ali no Configurar)
  function etapaNova() {
    const c = D.local(), e = { id: `e${Date.now().toString(36)}`, nome: 'Nova etapa', texto: '', conds: [], blocos: [] };
    c.etapas.push(e); D.mudou();
    window.__criacaoEtapas.abrir(e.id);
    est.editando = true; window.__criacaoEtapas.sortearTema();
    pintar(); varrer();
    // vai direto pro nome da etapa nova, pra já dar o nome
    const det = [...corpo.querySelectorAll('details.sk-cria-et[open]')].pop(), nome = det && det.querySelector('[aria-label="Nome da etapa"]');
    if (nome) { nome.focus({ preventScroll: true }); nome.select(); det.scrollIntoView({ block: 'center' }); } else focarTitulo();
  }
  // traz a criação pronta do sistema de volta; as etapas da pessoa ficam
  const botaoPronta = () => h('button', { type: 'button', class: 'sk-cria-bt pri', onclick: () => { if (D.repor()) { est.passo = 0; pintar(); focarTitulo(); } } }, h('span', { text: 'Trazer a criação pronta' }));
  function pintarMantendo() { const y = corpo.scrollTop; pintar(); corpo.scrollTop = y; }
  const titulo = (t, txt) => [h('h3', { tabindex: '-1', text: t }), txt ? h('p', { class: 'sk-cria-txt', text: txt }) : null];
  function criacaoVazia(pode) {
    const daMesa = D.origem() === 'mesa';
    return [...titulo('Criação vazia', daMesa ? 'O mestre da mesa ainda não montou a criação de personagem.'
      : (D.faltando() ? 'Esta criação está sem nenhuma etapa. Traga a criação pronta de volta ou monte a sua.' : 'Nada vem pronto: quem monta a criação é o mestre.') + ' Cada etapa criada no Configurar vira um passo pro player, com roleta, escolha, texto livre, pontos pra dividir, valor fixo e página do livro. No fim, o passo Pronto preenche a ficha.'),
    pode ? h('div', { class: 'sk-cria-linha' }, D.faltando() ? botaoPronta() : null, h('button', { type: 'button', class: D.faltando() ? 'sk-cria-bt' : 'sk-cria-bt pri', onclick: () => { est.editando = true; window.__criacaoEtapas.sortearTema(); pintar(); focarTitulo(); } }, h('span', { text: 'Montar no Configurar' }))) : null];
  }
  // referências ao livro: cada botão mostra a página aqui mesmo (do PDF carregado em Livros)
  function noLivro(refs) {
    livroBox = h('div', { class: 'sk-cria-livro', 'aria-live': 'polite' });
    return h('div', { class: 'sk-cria-refs' },
      h('p', { class: 'sk-cria-refs-tit', text: 'No livro de regras' }),
      h('div', { class: 'sk-cria-refs-bts' }, refs.map(([nome, pag]) => h('button', { type: 'button', class: 'sk-cria-ref', onclick: (e) => verPagina(pag, e.currentTarget) }, h('span', { text: nome }), h('b', { text: 'pág. ' + pag })))),
      livroBox);
  }

  // ---------- sortear: decide e põe no guia na hora ----------
  function botaoSorte(rot, txt, fn, mini = true) {
    return h('button', { type: 'button', class: `sk-cria-bt pri sk-sorte-bt${mini ? ' mini' : ''}`, 'aria-label': rot, title: 'Sortear', onclick: fn },
      icone('sortear'), h('span', { text: txt }));
  }
  // cada coisa sorteável: { sortear() → s, aplicar(s) } (o botão clicado continua com o foco)
  function sortear(lista) {
    if (!lista.length) return;
    const ativo = document.activeElement, rot = ativo && ativo.getAttribute && ativo.getAttribute('aria-label');
    lista.forEach((f) => f.aplicar(f.sortear()));
    if (raiz && !raiz.hidden && !est.editando) {
      pintarMantendo();
      const alvo = rot && corpo.querySelector(`.sk-sorte-bt[aria-label="${CSS.escape(rot)}"]`);
      if (alvo) alvo.focus({ preventScroll: true });
    }
  }

  // ---------- as tabelas do livro (do PDF da pessoa, lidas na hora e guardadas só na memória) ----------
  const lidas = {}; // `${livro}:${página impressa}` → tabelas da página · 'lendo' · null (não deu)
  // o bloco igual no modelo do sistema (mesma etapa, mesmo id e tipo): as criações guardadas e as da mesa de antes de
  // uma mudança no modelo pegam dele o que não têm (a página do livro, o "Sobre" das opções, as linhas de uma roleta)
  function blocoDoModelo(e, b) {
    const m = SISTEMA.criacao && SISTEMA.criacao.modelo, me = m && (m.etapas || []).find((x) => x.id === e.id);
    return (me && (me.blocos || []).find((x) => x.id === b.id && x.tipo === b.tipo)) || null;
  }
  function refDe(e, b) {
    if (b.livro) return b.livro;
    const mb = blocoDoModelo(e, b);
    return (mb && mb.livro) || null;
  }
  // opção sem "Sobre": o da mesma opção no modelo (pelo nome)
  function comSobre(e, b, op) {
    if (op.sobre) return op;
    const mb = blocoDoModelo(e, b), o = mb && (mb.opcoes || []).map(opcao).find((x) => x.txt === op.txt);
    return o && o.sobre ? { ...op, sobre: o.sobre } : op;
  }
  // a tabela (objeto) · 'lendo' · 'falta' (ainda não leu) · null (sem livro ou não achou)
  function tabelaDe(ref) {
    const L = ref && livroEscolhido();
    if (!L) return null;
    const t = lidas[`${L}:${ref.pag}`];
    if (t === undefined) return 'falta';
    return Array.isArray(t) ? t[ref.tab] || null : t;
  }
  function linhasDoLivro(ref) {
    const t = ref && tabelaDe(ref);
    if (!t || typeof t !== 'object') return [];
    return t.linhas.map((l) => {
      let txt;
      if (ref.campos) {
        const ps = ref.campos.map((c, k) => [c, String(l.cols[k] || '').trim()]).filter(([c, v]) => c && v);
        txt = [ps.map(([c, v]) => `${curtoCampo(c)} ${v}`).join(' · '), ...ps.map(([c, v]) => `${c} = ${v}`)].join(' | ');
      } else txt = ref.col < 0 ? l.cols.filter(Boolean).join(' — ') : String(l.cols[ref.col] || '');
      return { de: l.de, ate: l.ate, txt: txt.trim() };
    }).filter((l) => l.txt);
  }
  const curtoCampo = (c) => rotuloCampo(c).replace(/\s*\(.*\)$/, ''); // "CAR (COOL)" → "CAR"
  // as linhas da roleta: as dela, as do modelo (quando ele traz) ou as lidas do PDF
  const linhasDe = (e, b) => {
    if (b.linhas.length) return b.linhas;
    const mb = blocoDoModelo(e, b);
    return mb && mb.linhas && mb.linhas.length ? mb.linhas : linhasDoLivro(refDe(e, b));
  };
  async function lerDoLivro(refs) {
    const L = livroEscolhido();
    if (!L || !window.__livroItensPag || typeof tabelasDaPagina !== 'function') return;
    const pags = [...new Set(refs.map((r) => r.pag))].filter((p) => lidas[`${L}:${p}`] === undefined);
    if (!pags.length) return;
    pags.forEach((p) => { lidas[`${L}:${p}`] = 'lendo'; });
    await Promise.all(pags.map(async (p) => {
      try { lidas[`${L}:${p}`] = tabelasDaPagina(await window.__livroItensPag(L, await paginaNoPdf(L, p))); } catch { lidas[`${L}:${p}`] = null; }
    }));
    if (raiz && !raiz.hidden && !est.editando) pintarMantendo();
  }

  // ---------- peças dos blocos ----------
  // os valores à mão de uma tabela de atributos (um número por campo)
  function numeros(chave, campos, rotulo) {
    const v = (est.ex[`${chave}#n`] = est.ex[`${chave}#n`] || {});
    return h('div', { class: 'sk-cria-nums', role: 'group', 'aria-label': rotulo }, campos.map((c) => {
      const i = h('input', { class: 'sk-cria-in mini num', type: 'number', min: 0, max: 20, inputmode: 'numeric', value: v[c] == null ? '' : String(v[c]), 'aria-label': `${rotulo}: ${curtoCampo(c)}` });
      i.addEventListener('input', () => { v[c] = i.value; });
      return h('label', { class: 'sk-cria-num' }, h('span', { text: curtoCampo(c) }), i);
    }));
  }
  // roleta: nome, Girar, as linhas pra marcar e "Outra coisa" (o texto da pessoa); sem linhas, um campo pra escrever
  function cartaoRoleta(e, t, chave, sorteaveis) {
    const nome = t.nome || 'Roleta', ref = refDe(e, t), ls = linhasDe(e, t), campos = ref && ref.campos;
    const itens = ls.map((l) => ({ n: l.de === l.ate ? String(l.de) : `${l.de}-${l.ate}`, txt: opcao(l.txt).txt }));
    // o que a pessoa escreveu antes de a tabela aparecer vira "Outra coisa"
    if (est.lpN[chave] == null && est.lp[chave] && itens.length) { est.lpN[chave] = -1; est.ex[`${chave}#o`] = est.lp[chave]; }
    if (est.lpN[chave] == null && campos && itens.length && Object.values(est.ex[`${chave}#n`] || {}).some((x) => String(x).trim())) est.lpN[chave] = -1;
    const escrever = (ph) => {
      if (campos) return numeros(chave, campos, nome);
      const i = h('input', { class: 'sk-cria-in sk-cria-res', type: 'text', maxlength: 400, placeholder: ph, 'aria-label': itens.length ? `${nome}: outra coisa` : nome,
        value: (itens.length ? est.ex[`${chave}#o`] : est.lp[chave]) || '' });
      i.addEventListener('input', () => { est.lp[chave] = i.value; if (itens.length) est.ex[`${chave}#o`] = i.value; });
      return i;
    };
    if (!itens.length) {
      const st = ref ? tabelaDe(ref) : null;
      const nota = !ref ? 'sem tabela' : !livroEscolhido() ? 'sem o livro' : st === 'lendo' || st === 'falta' ? 'lendo o livro…' : 'tabela não achada';
      return h('div', { class: 'sk-cria-rcard vazio' }, h('div', { class: 'sk-cria-rtopo' }, h('b', { text: nome }), h('small', { text: nota })), escrever('Escreva aqui'));
    }
    // o dado: o do bloco; na tabela lida do livro, o da própria tabela (a última linha)
    const lado = t.linhas.length ? D.ladoMax(t) : Math.max(...ls.map((l) => l.ate)), atual = est.lpN[chave], outra = atual === -1;
    const saiu = est.lpR[chave];
    const res = h('span', { class: 'sk-cria-sr', 'aria-live': 'polite', text: !saiu ? '' : atual >= 0 ? `Saiu ${saiu} no 1d${lado}` : atual == null ? `Saiu ${saiu} no 1d${lado}: nenhuma linha tem esse número` : '' });
    const sorte = {
      sortear: () => { const r = D.d(lado), l = D.linhaDo({ linhas: ls }, r); return { r, i: l ? ls.indexOf(l) : -1 }; },
      aplicar: ({ r, i }) => {
        est.lpR[chave] = r;
        if (i < 0) { delete est.lpN[chave]; est.lp[chave] = ''; return; }
        est.lpN[chave] = i; est.lp[chave] = itens[i].txt;
      },
    };
    sorteaveis.push(sorte);
    const marcar = (i) => {
      if (est.lpN[chave] === i) { delete est.lpN[chave]; est.lp[chave] = ''; }
      else { est.lpN[chave] = i; est.lp[chave] = i >= 0 ? itens[i].txt : est.ex[`${chave}#o`] || ''; }
      delete est.lpR[chave];
      repintarFoco('.sk-cria-opc');
    };
    const rotOutra = campos ? 'Outros números' : 'Outra coisa';
    // linhas do mestre: lápis e + (as do livro não: são lidas do PDF de cada um)
    const doMestre = t.linhas.length > 0, mestre = mestreAqui() && doMestre;
    const ops = h('div', { class: 'sk-cria-opcs sk-cria-linhas', role: 'radiogroup', 'aria-label': nome },
      itens.flatMap((it, i) => {
        const on = atual === i, rot = `${nome}: ${it.n} · ${it.txt}`, ch = `${chave}#${i}`, op = opcao(ls[i].txt);
        const botao = h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc sk-cria-lin' + (on ? ' on' : ''), 'aria-checked': String(on), 'aria-label': rot, onclick: () => marcar(i) },
          h('b', { text: it.n }), op.sobre && on ? h('span', { class: 'sk-cria-lin-txt' }, ...nomeESobre({ ...op, txt: it.txt })) : h('span', { text: it.txt }));
        const mais = on && temMais({ ...op, sobre: '' });
        return [opcaoComMais(ch, botao, rot, mestre, mais), editandoOp(ch) || mais ? painelOpcao({ ...op, sobre: editandoOp(ch) ? op.sobre : '', livro: null }, mestre && {
          salvar: (n, ex, sobre) => gravarOpcao(e.id, t.id, (bl) => {
            if (!bl.linhas[i]) return;
            bl.linhas[i].txt = montarOpcao(n, ex, sobre);
            if (est.lpN[chave] === i) est.lp[chave] = n;
          }),
          apagar: () => gravarOpcao(e.id, t.id, (bl) => {
            bl.linhas.splice(i, 1);
            if (est.lpN[chave] === i) { delete est.lpN[chave]; est.lp[chave] = ''; } else if (est.lpN[chave] > i) est.lpN[chave]--;
          }),
        }, editandoOp(ch)) : null];
      }),
      h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc sk-cria-lin sk-cria-outra' + (outra ? ' on' : ''), 'aria-checked': String(outra), 'aria-label': `${nome}: ${rotOutra}`, onclick: () => marcar(-1) },
        h('b', { text: '+' }), h('span', { text: rotOutra })),
      mestre ? portalMais(nome, () => {
        abertaOp.k = `${chave}#${t.linhas.length}`; abertaOp.editando = true; abertaOp.nova = true;
        gravarOpcao(e.id, t.id, (bl) => { const u = bl.linhas[bl.linhas.length - 1], de = u ? u.ate + 1 : 1; bl.linhas.push({ de, ate: de, txt: 'Nova linha' }); });
      }) : null);
    return h('div', { class: 'sk-cria-rcard' }, h('div', { class: 'sk-cria-rtopo' }, h('b', { text: nome }), botaoSorte(`Girar: ${nome}`, `Girar 1d${lado}`, () => sortear([sorte]))),
      ops, outra ? escrever('Escreva a sua') : null, res);
  }
  // texto livre que segue uma roleta (ex.: a língua, das línguas da região que saiu): as opções pra marcar + "Outra coisa"
  function livreSegue(e, b, k, ref) {
    const nome = b.nome || 'Escreva';
    const rb = e.blocos.find((x) => x.id === ref.segue && x.tipo === 'roleta'), kr = rb && chaveBl(e, rb), i = kr != null ? est.lpN[kr] : null;
    const linha = rb && i != null && i >= 0 && linhasDe(e, rb)[i], t = tabelaDe(ref);
    const cel = linha && t && typeof t === 'object' && t.linhas.find((l) => l.de === linha.de);
    const ops = cel ? String(cel.cols[ref.col] || '').split(/\s*[,;]\s*/).map((x) => x.trim()).filter(Boolean) : [];
    const campo = (ph) => {
      const inp = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 400, placeholder: ph, 'aria-label': ops.length ? `${nome}: outra coisa` : nome, value: (ops.length ? est.ex[`${k}#o`] : est.ex[k]) || '' });
      inp.addEventListener('input', () => { est.ex[k] = inp.value; if (ops.length) est.ex[`${k}#o`] = inp.value; });
      return inp;
    };
    if (!ops.length) return h('label', { class: 'sk-cria-campo' }, h('span', { text: nome }), campo(t && livroEscolhido() && rb ? `Marque a ${rb.nome || 'linha'} primeiro, ou escreva` : b.dica || 'Escreva aqui'));
    const v = est.ex[k] || '', outra = est.ex[`${k}#outra`] === true || (!!v && !ops.includes(v));
    const marcar = (x) => {
      if (x == null) { const on = !outra; est.ex[`${k}#outra`] = on; est.ex[k] = on ? est.ex[`${k}#o`] || '' : ''; }
      else { est.ex[`${k}#outra`] = false; est.ex[k] = v === x && !outra ? '' : x; }
      repintarFoco('.sk-cria-opc');
    };
    return h('section', { class: 'sk-cria-grupo' }, h('div', { class: 'sk-cria-gtopo' }, h('h4', { text: nome })),
      h('div', { class: 'sk-cria-opcs', role: 'radiogroup', 'aria-label': nome },
        ops.map((o) => { const on = !outra && v === o; return h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc' + (on ? ' on' : ''), 'aria-checked': String(on), 'aria-label': `${nome}: ${o}`, onclick: () => marcar(o) }, o); }),
        h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc sk-cria-outra' + (outra ? ' on' : ''), 'aria-checked': String(outra), 'aria-label': `${nome}: Outra coisa`, onclick: () => marcar(null) }, 'Outra coisa')),
      outra ? campo('Escreva a sua') : null);
  }
  function stepper(valor, min, max, podeMais, mudar, rotulo) {
    const v = h('output', { class: 'sk-cria-v', text: String(valor) });
    const menos = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': `Diminuir ${rotulo}`, disabled: valor <= min || null, onclick: () => mudar(-1) }, icone('menos'));
    const mais = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': `Aumentar ${rotulo}`, disabled: valor >= max || !podeMais || null, onclick: () => mudar(1) }, icone('mais'));
    return h('span', { class: 'sk-cria-stepper' }, menos, v, mais);
  }
  // repinta mantendo o foco no mesmo botão (os botões são refeitos)
  function repintarFoco(sel) {
    const ativo = document.activeElement, rot = ativo && ativo.getAttribute('aria-label');
    pintarMantendo();
    const alvo = rot && corpo.querySelector(`${sel}[aria-label="${CSS.escape(rot)}"]`);
    if (alvo && !alvo.disabled) { alvo.focus(); return; }
    // chegou no limite: o foco vai pro botão do outro lado
    const oposto = rot && (rot.startsWith('Aumentar') ? rot.replace(/^Aumentar/, 'Diminuir') : rot.replace(/^Diminuir/, 'Aumentar'));
    const outro = oposto && corpo.querySelector(`${sel}[aria-label="${CSS.escape(oposto)}"]`);
    if (outro) outro.focus();
  }
  function contador(usados, total, oque) {
    const sobra = total - usados;
    return h('p', { class: 'sk-cria-cont' + (sobra < 0 ? ' passou' : sobra === 0 ? ' certo' : ''), role: 'status' },
      h('b', { text: `${usados} de ${total}` }), ` ${oque} · `, h('span', { text: sobra === 0 ? 'todos usados' : sobra > 0 ? `faltam ${sobra}` : `passou ${-sobra}` }),
      h('i', { class: 'sk-cria-medidor', 'aria-hidden': 'true', style: `--p:${total > 0 ? Math.max(0, usados / total).toFixed(4) : 0}` }));
  }
  // perícias aparecem em ordem alfabética (o sistema diz quais campos são: SISTEMA.criacao.alfabetica); os atributos
  // ficam na ordem da ficha. Só muda o que se vê: a criação guardada e as respostas (por campo) não mudam de ordem
  const porNome = (a, b) => (a.nome || rotuloCampo(a.campo)).localeCompare(b.nome || rotuloCampo(b.campo), 'pt');
  const emOrdem = (itens) => { const alf = SISTEMA.criacao && SISTEMA.criacao.alfabetica; return alf && itens.every((it) => alf(it.campo)) ? itens.slice().sort(porNome) : itens; };
  // pontos: cada campo de min a max; gasta valor × custo
  // o mínimo pode ser do item (ex.: as perícias básicas começam em 2)
  const ptsLim = (b, it) => { const min = Math.max(0, it && it.min != null ? +it.min : +b.min || 0); return [min, Math.max(min, +b.max || 0)]; };
  const ptsVal = (e, b) => { const v = est.ex[chaveBl(e, b)] || {}; return (it) => { const [min, max] = ptsLim(b, it); return Math.max(min, Math.min(max, v[it.campo] == null ? min : +v[it.campo])); }; };
  const ptsUsados = (e, b) => { const val = ptsVal(e, b); return b.itens.filter((it) => it.campo).reduce((s, it) => s + val(it) * (it.custo || 1), 0); };
  // pontos ao acaso: cada item começa no mínimo e ganha um ponto por vez (uns com mais sorte que outros) até acabar
  // o total ou todos chegarem no máximo
  function ptsSortear(b) {
    const itens = b.itens.filter((it) => it.campo), v = {}, peso = new Map();
    let resta = b.total;
    for (const it of itens) { v[it.campo] = ptsLim(b, it)[0]; resta -= v[it.campo] * (it.custo || 1); peso.set(it, 0.3 + Math.random()); }
    for (let n = 0; n < 10000; n++) {
      const cands = itens.filter((it) => v[it.campo] < ptsLim(b, it)[1] && (it.custo || 1) <= resta);
      if (!cands.length) break;
      let x = Math.random() * cands.reduce((s, it) => s + peso.get(it), 0);
      const it = cands.find((c) => (x -= peso.get(c)) <= 0) || cands[cands.length - 1];
      v[it.campo]++; resta -= it.custo || 1;
    }
    return v;
  }

  // ---------- as opções: o complemento, o lápis e o + do mestre ----------
  // Marcar uma opção abre embaixo o complemento dela: o "Sobre" (SOBRE = …) e o que mais ela põe na ficha (sem nada
  // disso, não abre). Quem pode mexer na criação (o mestre; sozinho, o dono dela) vê o lápis em cada opção e um + no
  // fim da lista: muda ali mesmo, sem abrir o Configurar (na sessão, a mesa recebe na hora: dados.js editar).
  const mestreAqui = () => D.podeEditar() && !!window.__criacaoEtapas;
  const abertaOp = { k: null, editando: false, nova: false }; // nova: veio do + (Cancelar tira)
  // o bloco certo (pelos ids), na criação que for: a deste aparelho ou a cópia da mesa
  const acharBl = (c, eid, bid) => { const e = c.etapas.find((x) => x.id === eid); return e && e.blocos.find((x) => x.id === bid); };
  async function gravarOpcao(eid, bid, fn) {
    const ok = await D.editar((c) => { const b = acharBl(c, eid, bid); if (b) fn(b, c); });
    if (!ok) avisar('Não deu pra mandar a mudança pra mesa. Toque no + dos passos → Mandar pra mesa.');
    if (raiz && !raiz.hidden && !est.editando) pintarMantendo();
  }
  // um quadradinho de opção: o botão (marcar) e, pro mestre, o lápis
  const editandoOp = (chave) => abertaOp.k === chave && abertaOp.editando;
  // a opção marcada mostra o complemento quando tem algum
  const temMais = (op) => !!String(op.sobre || '').trim() || op.extras.some(([c]) => acharCampo(c));
  // o nome da opção e, embaixo em letra menor, o "Sobre" dela (fica sempre à vista: a pessoa lê antes de escolher)
  const nomeESobre = (op) => (op.sobre ? [h('span', { class: 'sk-cria-opc-nome', text: op.txt }), h('small', { class: 'sk-cria-opc-sobre', text: op.sobre })] : [op.txt]);
  function opcaoComMais(chave, botao, rot, temLapis, aberta) {
    const ed = editandoOp(chave);
    return h('div', { class: 'sk-cria-opcw' + (ed ? ' aberta editando' : aberta ? ' aberta' : '') }, botao,
      temLapis ? h('span', { class: 'sk-cria-opcmais' },
        h('button', { type: 'button', class: 'sk-cria-mini lapis', title: 'Editar (só o mestre vê)', 'aria-label': `Editar: ${rot}`, 'aria-expanded': String(ed),
          onclick: () => { abertaOp.k = ed ? null : chave; abertaOp.editando = !ed; repintarFoco('.sk-cria-mini'); } }, icone('editar'))) : null);
  }
  // o painel embaixo da opção aberta (ocupa a linha toda da grade)
  function painelOpcao({ txt, sobre, extras, livro }, edicao, ed) {
    if (ed && edicao) {
      const nome = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 200, value: txt, 'aria-label': 'Nome da opção' });
      const desc = h('textarea', { class: 'sk-cria-in sk-cria-area', rows: 3, maxlength: 500, 'aria-label': 'Sobre a opção' }); desc.value = sobre || '';
      const ficha = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 300, value: extras.map(([c, v]) => `${c} = ${v}`).join(' | '),
        placeholder: 'CAMPO = valor | OUTRO CAMPO = valor', 'aria-label': 'O que mais vai pra ficha' });
      const fechar = () => { const nova = abertaOp.nova; abertaOp.k = null; abertaOp.editando = false; abertaOp.nova = false; if (nova) edicao.apagar(); else pintarMantendo(); };
      return h('div', { class: 'sk-cria-mais editar', role: 'group', 'aria-label': `Editar: ${txt}` },
        h('label', { class: 'sk-cria-campo' }, h('span', { text: 'Nome' }), nome),
        h('label', { class: 'sk-cria-campo' }, h('span', { text: 'Sobre (aparece embaixo do nome da opção)' }), desc),
        edicao.semFicha ? null : h('label', { class: 'sk-cria-campo' }, h('span', { text: 'O que mais vai pra ficha (opcional)' }), ficha),
        h('div', { class: 'sk-cria-linha' },
          h('button', { type: 'button', class: 'sk-cria-bt mini pri', onclick: () => {
            const n = nome.value.trim();
            if (!n) { nome.focus(); return; }
            const ex = ficha.value.split('|').map((r) => /^(.+?)\s*=\s*(.*)$/.exec(r.trim())).filter(Boolean).map((m) => [m[1].trim(), m[2].trim()]);
            abertaOp.editando = false; abertaOp.nova = false;
            edicao.salvar(n, edicao.semFicha ? extras : ex, desc.value);
          } }, h('span', { text: 'Salvar' })),
          h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: async () => {
            if (!(await confirmar(`Tirar a opção "${txt}"?`, 'Tirar'))) return;
            abertaOp.k = null; abertaOp.editando = false; abertaOp.nova = false; edicao.apagar();
          } }, h('span', { text: 'Tirar a opção' })),
          h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: fechar }, h('span', { text: 'Cancelar' }))));
    }
    const vai = extras.filter(([c]) => acharCampo(c)).map(([c, v]) => `${rotuloCampo(acharCampo(c))}: ${v}`);
    return h('div', { class: 'sk-cria-mais', role: 'note' },
      sobre ? h('p', { class: 'sk-cria-txt sk-cria-bltxt', text: sobre }) : null,
      vai.length ? h('p', { class: 'sk-cria-mais-ficha' }, h('b', { text: 'Vai pra ficha: ' }), vai.join(' · ')) : null,
      livro ? h('p', { class: 'sk-cria-mais-ficha', text: `Da tabela do livro, pág. ${livro}.` }) : null,
      !sobre && !vai.length && !livro ? h('p', { class: 'sk-cria-mais-ficha' }, mestreAqui() ? ['Ainda sem mais nada. No lápis ', icone('editar'), ' dá pra escrever sobre esta opção.'] : 'Sem mais nada sobre esta opção.') : null);
  }
  // o + do mestre no fim da lista
  const portalMais = (rot, fn) => h('button', { type: 'button', class: 'sk-cria-opc sk-cria-novo', title: 'Pôr mais uma opção (só o mestre vê)', 'aria-label': `Pôr opção: ${rot}`, onclick: fn }, '+');
  // condições de etapa que olham esta escolha: trocar o nome da opção (ou tirar) acompanha
  function trocarNasConds(c, chave, de, para) {
    for (const e of c.etapas) for (const cd of e.conds) if (cd.bloco === chave) cd.valores = cd.valores.flatMap((v) => (v === de ? (para ? [para] : []) : [v]));
  }

  // ---------- uma etapa do mestre ----------
  function passoEtapa(e) {
    const sorteaveis = [], refs = [];
    const partes = blocosValendo(e).map((b) => {
      const k = chaveBl(e, b);
      switch (b.tipo) {
        case 'texto': return b.txt.trim() ? h('p', { class: 'sk-cria-txt sk-cria-bltxt', text: b.txt }) : null;
        case 'roleta': return cartaoRoleta(e, b, k, sorteaveis);
        case 'escolha': {
          const v = est.ex[k] || '', nome = b.nome || 'Escolha';
          let bt = null;
          if (b.opcoes.length > 1) {
            const sorte = { sortear: () => opcao(b.opcoes[D.d(b.opcoes.length) - 1]), aplicar: (o) => { est.ex[k] = o.txt; } };
            sorteaveis.push(sorte);
            bt = botaoSorte(`Sortear: ${nome}`, 'Sortear', () => sortear([sorte]));
          }
          const mestre = mestreAqui() && k !== 'papel:jeito'; // o Jeito de criar não tem lápis nem +
          const grade = b.opcoes.flatMap((o, i) => {
            const op = comSobre(e, b, opcao(o)), on = v === op.txt, ch = `${k}#${i}`;
            const botao = h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc' + (on ? ' on' : ''), 'aria-checked': on ? 'true' : 'false', 'aria-label': op.txt,
              onclick: () => { est.ex[k] = on ? '' : op.txt; repintarFoco('.sk-cria-opc'); } }, ...nomeESobre(on ? op : { ...op, sobre: '' }));
            const mais = on && temMais({ ...op, sobre: '' });
            return [opcaoComMais(ch, botao, op.txt, mestre, mais), editandoOp(ch) || mais ? painelOpcao(editandoOp(ch) ? op : { ...op, sobre: '' }, mestre && {
              salvar: (n, ex, sobre) => gravarOpcao(e.id, b.id, (bl, c) => {
                const velho = opcao(bl.opcoes[i] || '').txt;
                if (bl.opcoes[i] == null) return;
                bl.opcoes[i] = montarOpcao(n, ex, sobre);
                if (velho !== n) { trocarNasConds(c, k, velho, n); if (est.ex[k] === velho) est.ex[k] = n; }
              }),
              apagar: () => gravarOpcao(e.id, b.id, (bl, c) => {
                const velho = opcao(bl.opcoes[i] || '').txt;
                bl.opcoes.splice(i, 1); trocarNasConds(c, k, velho, null); if (est.ex[k] === velho) est.ex[k] = '';
              }),
            }, editandoOp(ch)) : null];
          });
          const comResumo = b.opcoes.some((o) => comSobre(e, b, opcao(o)).sobre);
          if (mestre) grade.push(portalMais(nome, () => {
            abertaOp.k = `${k}#${b.opcoes.length}`; abertaOp.editando = true; abertaOp.nova = true;
            gravarOpcao(e.id, b.id, (bl) => { bl.opcoes.push('Nova opção'); });
          }));
          return h('section', { class: 'sk-cria-grupo' }, h('div', { class: 'sk-cria-gtopo' }, h('h4', { text: nome }), bt),
            grade.filter(Boolean).length ? h('div', { class: 'sk-cria-opcs' + (comResumo ? ' com-resumo' : ''), role: 'radiogroup', 'aria-label': b.nome || 'Escolha' }, grade) : null,
            !b.opcoes.length && !mestre ? h('p', { class: 'sk-cria-txt', text: 'O mestre ainda não pôs as opções.' }) : null);
        }
        case 'livre': {
          const ref = refDe(e, b);
          if (ref && ref.segue) return livreSegue(e, b, k, ref);
          const i = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 400, placeholder: b.dica || 'Escreva aqui', 'aria-label': b.nome || 'Texto livre', value: est.ex[k] || '' });
          i.addEventListener('input', () => { est.ex[k] = i.value; });
          return h('label', { class: 'sk-cria-campo' }, h('span', { text: b.nome || 'Escreva' }), i);
        }
        case 'pontos': return cartaoPontos(e, b, k, sorteaveis);
        case 'porOpcao': return cartaoPorOpcao(e, b, k, sorteaveis);
        case 'valor': return b.campo && String(b.valor).trim() ? h('p', { class: 'sk-cria-val' }, h('span', { text: `Vai pra ficha: ${rotuloCampo(b.campo)} ${b.modo === 'somar' ? '+' : '='} ${b.valor}` })) : null;
        case 'pagina': refs.push([b.nome || 'Página', b.pag]); return null;
        default: return null;
      }
    });
    // mais de uma coisa pra sortear: um botão pra todas
    const tudo = sorteaveis.length > 1 ? h('div', { class: 'sk-cria-linha' }, botaoSorte('Sortear tudo', 'Sortear tudo', () => sortear(sorteaveis), false)) : null;
    // as tabelas que vêm do livro: lê as que faltam; sem o PDF, um aviso só (não um por tabela)
    const semLinhas = (b) => !b.linhas.length && !((blocoDoModelo(e, b) || {}).linhas || []).length;
    const doLivro = blocosValendo(e).map((b) => ((b.tipo === 'roleta' && semLinhas(b)) || b.tipo === 'livre' ? refDe(e, b) : null)).filter(Boolean);
    if (doLivro.some((r) => tabelaDe(r) === 'falta')) lerDoLivro(doLivro);
    const semLivro = (doLivro.length || blocosValendo(e).some((b) => b.tipo === 'porOpcao')) && !livroEscolhido()
      ? h('p', { class: 'sk-cria-txt sk-cria-semlivro', text: 'Pondo o PDF do livro na página 6 · Livros, as tabelas aparecem aqui pra marcar. Ele fica só no seu aparelho.' }) : null;
    return [...titulo(e.nome || 'Etapa', e.texto.trim() || null), semLivro, tudo, ...juntarKits(partes), refs.length ? noLivro(refs) : null];
  }
  function cartaoPontos(e, b, k, sorteaveis) {
    const itens = b.itens.filter((it) => it.campo), val = ptsVal(e, b), sobra = b.total - ptsUsados(e, b), nome = b.nome || 'Pontos';
    let bt = null;
    if (itens.length) {
      const sorte = { sortear: () => ptsSortear(b), aplicar: (v) => { est.ex[k] = v; } };
      sorteaveis.push(sorte);
      bt = botaoSorte(`Sortear: ${nome}`, 'Sortear', () => sortear([sorte]));
    }
    return h('section', { class: 'sk-cria-grupo' }, h('div', { class: 'sk-cria-gtopo' }, b.nome ? h('h4', { text: b.nome }) : h('span'), bt),
      contador(ptsUsados(e, b), b.total, 'pontos'),
      emOrdem(itens).map((it) => {
        const nv = val(it), custo = it.custo || 1, rot = it.nome || rotuloCampo(it.campo), [min, max] = ptsLim(b, it);
        return h('div', { class: 'sk-cria-per' + (nv > min ? ' tem' : '') },
          h('span', { class: 'sk-cria-pn' }, rot, custo > 1 ? h('i', { class: 'x2', text: 'x' + custo }) : null),
          h('span', { class: 'sk-cria-base', text: b.modo === 'somar' ? `soma ${nv}` : '' }),
          stepper(nv, min, max, sobra >= custo, (dd) => { (est.ex[k] = est.ex[k] || {})[it.campo] = Math.max(min, Math.min(max, nv + dd)); repintarFoco('.sk-cria-st'); }, rot));
      }));
  }

  // ---------- tabela do livro por opção (as perícias, armas, equipamento e cyberware de cada Papel) ----------
  // Lida do PDF da pessoa na hora (gradeDaPagina, pdf.js), da página livro.pag até livro.ate; a coluna é a da opção
  // que a pessoa marcou na escolha (b.escolha = 'etapa:bloco'). O sistema diz em que campo cada coisa cai
  // (SISTEMA.criacao.porOpcao: pericia, custo, seguir, itens).
  const grades = {}; // `${livro}:${página impressa}` → grade da página · 'lendo' · null
  const porOp = () => (SISTEMA.criacao && SISTEMA.criacao.porOpcao) || {};
  function escolhaDe(chave) {
    const [eid, bid] = String(chave || '').split(':'), e = cfg().etapas.find((x) => x.id === eid);
    return (e && e.blocos.find((x) => x.id === bid && x.tipo === 'escolha')) || null;
  }
  const pagsDe = (r) => Array.from({ length: Math.max(1, (r.ate || r.pag) - r.pag + 1) }, (_, i) => r.pag + i);
  // o que a tabela tem pra opção marcada: { itens, niveis, perda } · 'lendo' · 'falta' · null (sem livro, sem a coluna)
  function colunaDe(b) {
    const L = livroEscolhido(), op = est.ex[b.escolha];
    if (!L || !b.livro || !op) return null;
    for (const p of pagsDe(b.livro)) {
      const g = grades[`${L}:${p}`];
      if (g === undefined) return 'falta';
      if (g === 'lendo') return 'lendo';
      if (g && g[op]) return g[op];
    }
    return null;
  }
  async function lerGrades(b) {
    const L = livroEscolhido(), es = escolhaDe(b.escolha);
    if (!L || !b.livro || !es || !window.__livroItensPag || typeof gradeDaPagina !== 'function') return;
    const nomes = es.opcoes.map((o) => opcao(o).txt), pags = pagsDe(b.livro).filter((p) => grades[`${L}:${p}`] === undefined);
    if (!pags.length) return;
    pags.forEach((p) => { grades[`${L}:${p}`] = 'lendo'; });
    await Promise.all(pags.map(async (p) => {
      try { grades[`${L}:${p}`] = gradeDaPagina(await window.__livroItensPag(L, await paginaNoPdf(L, p)), nomes, porOp().seguir); } catch { grades[`${L}:${p}`] = null; }
    }));
    if (raiz && !raiz.hidden && !est.editando) pintarMantendo();
  }
  // o bloco de pontos que a coluna vira (perícias do Papel, no Edgerunners)
  function pontosDaColuna(b, col) {
    const P = porOp(), vistos = new Set();
    const itens = (col.itens.length ? col.itens : col.niveis.map((x) => x.nome)).map((nome) => {
      const campo = P.pericia ? P.pericia(nome) : null;
      if (!campo || vistos.has(campo)) return null;
      vistos.add(campo);
      return { campo, nome: nome.replace(/\s*\(x\d\)\s*/i, '').trim(), custo: P.custo ? P.custo(campo) : (/\(x2\)/i.test(nome) ? 2 : 1), min: null };
    }).filter(Boolean);
    return { ...b, tipo: 'pontos', modo: 'definir', itens };
  }
  // os itens com o "ou" resolvido (o que a pessoa marcou); null onde falta marcar
  const partesOu = (t) => t.split(/\s+ou\s+/i).map((x) => x.trim()).filter(Boolean);
  const itensMarcados = (k, col) => col.itens.map((t, i) => { const ps = partesOu(t); if (ps.length < 2) return t; const m = est.ex[`${k}#${i}`]; return m == null ? null : ps[m]; });
  function cartaoPorOpcao(e, b, k, sorteaveis) {
    const nome = b.nome || 'Tabela do livro', es = escolhaDe(b.escolha), op = est.ex[b.escolha];
    const caixa = (...kids) => h('section', { class: 'sk-cria-grupo sk-cria-porop' }, h('div', { class: 'sk-cria-gtopo' }, h('h4', { text: nome })), ...kids);
    const aviso = (t) => caixa(h('p', { class: 'sk-cria-txt', text: t }));
    if (!es) return mestreAqui() ? aviso('Falta dizer no Configurar de qual escolha é esta tabela.') : null;
    if (!op) return aviso(`Escolha ${es.nome || 'a opção'} primeiro.`);
    if (!livroEscolhido()) return null; // o aviso de pôr o PDF fica no topo da etapa
    const col = colunaDe(b);
    if (col === 'falta') { lerGrades(b); return aviso('Lendo o livro…'); }
    if (col === 'lendo') return aviso('Lendo o livro…');
    if (!col) return aviso(`Não achei ${op} na tabela da pág. ${b.livro.pag} do livro. Preencha direto na ficha.`);
    if (b.modo === 'pontos') return cartaoPontos(e, pontosDaColuna(b, col), k, sorteaveis);
    if (b.modo === 'niveis') {
      const P = porOp();
      return caixa(h('ul', { class: 'sk-cria-kit' }, col.niveis.slice().sort(porNome).map((x) => {
        const campo = P.pericia ? P.pericia(x.nome) : null;
        return h('li', { class: campo ? null : 'fora' }, h('span', { text: x.nome }), h('b', { text: String(x.nivel) }), campo ? null : h('small', { text: 'não tem na ficha' }));
      })), h('p', { class: 'sk-cria-mais-ficha', text: 'Vai pra ficha com esses níveis.' }));
    }
    // itens: o que tem "ou" vira escolha (sortear escolhe ao acaso); o resto já vem com a opção
    const fixos = [];
    const linhas = col.itens.map((t, i) => {
      const ps = partesOu(t);
      if (ps.length < 2) { fixos.push(h('li', null, h('span', { text: t }))); return null; }
      const ch = `${k}#${i}`, m = est.ex[ch];
      sorteaveis.push({ sortear: () => D.d(ps.length) - 1, aplicar: (v) => { est.ex[ch] = v; } });
      return h('li', { class: 'escolha' + (m == null ? ' falta' : '') }, h('div', { class: 'sk-cria-opcs', role: 'radiogroup', 'aria-label': `${nome}: ${ps.join(' ou ')}` },
        ps.map((p, j) => h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc' + (m === j ? ' on' : ''), 'aria-checked': String(m === j), 'aria-label': p,
          onclick: () => { est.ex[ch] = m === j ? null : j; repintarFoco('.sk-cria-opc'); } }, p))));
    });
    const sec = caixa(h('ul', { class: 'sk-cria-kit' }, linhas.filter(Boolean), fixos));
    // juntarKits junta as tabelas de itens da etapa: as escolhas em cima, o que já vem num grupo fechado
    sec.__kit = { nome, escolhas: linhas.filter(Boolean), fixos,
      perda: col.perda ? h('p', { class: 'sk-cria-mais-ficha', text: `Perda de Humanidade: ${col.perda.hum} (EMP −${col.perda.emp}).` }) : null };
    return sec;
  }
  // as tabelas de itens de uma etapa (armas, equipamento, cyberware do Papel): as escolhas de todas juntas em cima e o
  // que já vem sem escolher num grupo só, fechado até a pessoa abrir (fica aberto entre um toque e outro)
  let ganhosAbertos = false;
  function juntarKits(partes) {
    const kits = partes.filter((x) => x && x.__kit);
    if (!kits.length) return partes;
    const sub = (t) => h('h5', { class: 'sk-cria-sub', text: t });
    const comEsc = kits.filter((x) => x.__kit.escolhas.length);
    const esc = comEsc.length ? h('section', { class: 'sk-cria-grupo sk-cria-porop' }, h('div', { class: 'sk-cria-gtopo' }, h('h4', { text: 'Suas escolhas' })),
      comEsc.map((x) => [comEsc.length > 1 ? sub(x.__kit.nome) : null, h('ul', { class: 'sk-cria-kit' }, x.__kit.escolhas)])) : null;
    const comFixo = kits.filter((x) => x.__kit.fixos.length || x.__kit.perda);
    let ganhos = null;
    if (comFixo.length) {
      ganhos = h('details', { class: 'sk-cria-grupo sk-cria-porop sk-cria-ganhos' }, h('summary', null, h('h4', { text: 'O que já vem com o Papel' })),
        comFixo.map((x) => [sub(x.__kit.nome), x.__kit.fixos.length ? h('ul', { class: 'sk-cria-kit' }, x.__kit.fixos) : null, x.__kit.perda]));
      ganhos.open = ganhosAbertos;
      ganhos.addEventListener('toggle', () => { ganhosAbertos = ganhos.open; });
    }
    const i = partes.indexOf(kits[0]);
    const out = partes.filter((x) => !kits.includes(x));
    out.splice(i, 0, esc, ganhos);
    return out;
  }

  // o que uma etapa manda pra ficha: [{ campo, nome, v, soma }]
  function valoresEtapa(e) {
    const out = [];
    for (const b of blocosValendo(e)) {
      const k = chaveBl(e, b);
      if (b.tipo === 'roleta') {
        const ref = refDe(e, b), ls = linhasDe(e, b), i = est.lpN[k];
        // tabela de atributos à mão ("Outros números", ou sem a tabela): um valor por campo
        if (ref && ref.campos && (i === -1 || !ls.length)) {
          const v = est.ex[`${k}#n`] || {};
          for (const c of ref.campos) if (String(v[c] == null ? '' : v[c]).trim()) out.push({ campo: c, nome: '', v: String(v[c]).trim() });
          continue;
        }
        out.push({ campo: b.campo, nome: b.nome, v: est.lp[k] });
        const l = i != null && i >= 0 && ls[i];
        if (l) for (const [c, v] of opcao(l.txt).extras) { const kk = acharCampo(c); if (kk) out.push({ campo: kk, nome: '', v }); }
      }
      else if (b.tipo === 'livre') out.push({ campo: b.campo, nome: b.nome, v: est.ex[k] });
      else if (b.tipo === 'escolha') {
        out.push({ campo: b.campo, nome: b.nome, v: est.ex[k] });
        const o = est.ex[k] && b.opcoes.map(opcao).find((x) => x.txt === est.ex[k]);
        if (o) for (const [c, v] of o.extras) { const kk = acharCampo(c); if (kk) out.push({ campo: kk, nome: '', v }); }
      } else if (b.tipo === 'porOpcao') {
        const col = colunaDe(b);
        if (!col || typeof col !== 'object') continue;
        const P = porOp();
        if (b.modo === 'pontos') {
          const vb = pontosDaColuna(b, col), val = ptsVal(e, vb);
          for (const it of vb.itens) out.push({ campo: it.campo, nome: it.nome, v: val(it) || '', vazio: true });
        } else if (b.modo === 'niveis') {
          for (const x of col.niveis) { const c = P.pericia ? P.pericia(x.nome) : null; if (c) out.push({ campo: c, nome: x.nome, v: x.nivel }); }
        } else if (P.itens) out.push(...P.itens(b.destino, itensMarcados(chaveBl(e, b), col).filter(Boolean), col.perda));
      } else if (b.tipo === 'pontos') {
        const val = ptsVal(e, b);
        // "o valor vai pro campo": zero apaga o campo (como no papel: perícia sem nível fica em branco)
        for (const it of b.itens) if (it.campo && !(b.modo === 'somar' && !val(it))) out.push({ campo: it.campo, nome: it.nome || rotuloCampo(it.campo), v: val(it) || '', soma: b.modo === 'somar', vazio: b.modo !== 'somar' });
      } else if (b.tipo === 'valor') out.push({ campo: b.campo, nome: '', v: b.valor, soma: b.modo === 'somar' });
    }
    return out.filter((x) => x.campo && (x.vazio || String(x.v == null ? '' : x.v).trim() !== ''));
  }
  function avisosEtapas() {
    const out = [];
    for (const e of etapasValendo()) for (const b of blocosValendo(e)) {
      const n = numDo(e.id);
      if (b.tipo === 'pontos' && b.itens.some((it) => it.campo)) {
        const sobra = b.total - ptsUsados(e, b);
        if (sobra > 0) out.push(`${sobra === 1 ? 'Sobrou 1 ponto' : `Sobraram ${sobra} pontos`} em ${b.nome || e.nome || 'pontos'} (passo ${n}).`);
      } else if (b.tipo === 'escolha' && b.opcoes.length && !est.ex[chaveBl(e, b)]) out.push(`Falta escolher: ${b.nome || 'escolha'} (passo ${n}).`);
      else if (b.tipo === 'porOpcao') {
        const col = colunaDe(b);
        if (!col || typeof col !== 'object') continue;
        if (b.modo === 'pontos') {
          const vb = pontosDaColuna(b, col), sobra = vb.total - ptsUsados(e, vb);
          if (sobra > 0) out.push(`${sobra === 1 ? 'Sobrou 1 ponto' : `Sobraram ${sobra} pontos`} em ${b.nome || e.nome || 'pontos'} (passo ${n}).`);
        } else if (b.modo === 'itens') {
          const faltam = itensMarcados(chaveBl(e, b), col).filter((x) => x === null).length;
          if (faltam) out.push(`Falta marcar ${faltam === 1 ? '1 opção' : `${faltam} opções`} em ${b.nome || 'itens'} (passo ${n}).`);
        }
      }
    }
    return out;
  }

  // ---------- Pronto ----------
  // o personagem já vem com um boneco (nucleo/bonecos.js) no lugar da foto, e a pessoa vai trocando. Ficha que já tem
  // foto fica com ela; preenchendo de novo uma ficha com boneco, começa pelo dela
  const levaBoneco = () => fichaNova() || !collect().__img;
  function boneco() {
    if (!levaBoneco()) return null;
    if (!est.boneco) est.boneco = (!fichaNova() && collect().__boneco) || sortearBoneco();
    const img = h('img', { alt: '', width: '120', height: '120' }), nome = h('b', { role: 'status' });
    const mostrar = () => { img.src = bonecoUrl(est.boneco); nome.textContent = (BONECOS.find((b) => b.id === est.boneco) || { nome: 'Boneco' }).nome; };
    mostrar();
    return h('div', { class: 'sk-cria-boneco' }, img, h('div', null, nome,
      h('button', { type: 'button', class: 'sk-cria-bt mini', 'aria-label': 'Trocar o boneco', onclick: () => { est.boneco = trocarBoneco(est.boneco); mostrar(); lembrar(); } }, icone('sortear'), h('span', { text: 'Trocar' })),
      h('small', { text: 'Vai no retrato da ficha. Lá dá pra pôr a sua foto no lugar.' })));
  }
  function passoPronto() {
    const avisos = avisosEtapas(), curto = (x) => (x.length > 60 ? x.slice(0, 58) + '…' : x);
    const resumo = etapasValendo().flatMap((e) => {
      const v = valoresEtapa(e);
      const cheios = emOrdem(v.filter((x) => String(x.v).trim() !== ''));
      return [h('dt', { text: e.nome || 'Etapa' }), h('dd', { text: cheios.length ? cheios.map((x) => `${x.nome || rotuloCampo(x.campo)}: ${x.soma ? '+' : ''}${curto(String(x.v))}`).join(' · ') : 'nada pra ficha' })];
    });
    return [...titulo('Pronto', fichaNova() ? 'Confira e preencha. Sai numa ficha nova, e a que estava aberta não muda.' : 'Confira e preencha a ficha. Depois dá pra mexer em tudo direto nela.'),
      boneco(),
      avisos.length ? h('ul', { class: 'sk-cria-avisos' }, avisos.map((a) => h('li', { text: a }))) : null,
      h('dl', { class: 'sk-cria-resumo' }, resumo)];
  }

  // ---------- preencher a ficha ----------
  // troca; junta (campo com + no fim, Fluxo de Vida e Notas) com os outros blocos do mesmo campo; ou soma (números,
  // sobre o que já está na ficha quando a criação não pôs nada no campo). Devolve os campos mexidos.
  function dadosEtapas(o) {
    const mexeu = new Set();
    let ficha = null;
    const numero = (x) => /^\s*-?\d+([.,]\d+)?\s*$/.test(String(x));
    const n = (t) => parseFloat(String(t || 0).replace(',', '.'));
    for (const e of etapasValendo()) for (const x of valoresEtapa(e)) {
      const junta = x.campo.endsWith('+'), k = semMais(x.campo), lista = k === 'FLUXO DE VIDA' || k === 'NOTAS';
      const v = String(x.v).trim(), txt = lista && x.nome ? `${x.nome}: ${v}` : v;
      let antes = o[k];
      if (antes == null && x.soma) { ficha = ficha || fichaBase(); antes = ficha[k]; }
      antes = String(antes == null ? '' : antes).trim();
      if (x.soma && numero(v) && (!antes || numero(antes))) o[k] = String(Math.round((n(antes) + n(v)) * 100) / 100);
      else if ((x.soma || junta || lista) && antes) o[k] = antes + (lista ? '\n' : ' · ') + txt;
      else o[k] = txt;
      mexeu.add(k);
    }
    return mexeu;
  }
  function dados() {
    const o = {}, mexeu = dadosEtapas(o), regras = SISTEMA.criacao;
    // as contas do sistema que a ficha não faz sozinha (ex.: Pontos de Vida a partir do BODY no Cyberpunk RED)
    if (regras && regras.depois && mexeu.size) regras.depois(o, mexeu, fichaBase);
    for (const k of Object.keys(o)) if (k.startsWith('__')) delete o[k]; // contas do sistema (ex.: a Humanidade perdida)
    return o;
  }
  async function aplicar() {
    const novos = dados(), atual = collect(), nova = fichaNova();
    if (!Object.keys(novos).length) { avisar('Nada pra preencher ainda: as etapas não mandaram nenhum valor pra ficha.'); return; }
    if (est.boneco && levaBoneco()) novos.__boneco = est.boneco;
    if (nova) {
      btSeguir.disabled = true; // tocar duas vezes não cria duas fichas
      const ok = await window.__cmCriacao.criarFicha(novos);
      btSeguir.disabled = false;
      if (!ok) { avisar('Não deu pra criar a ficha nova agora. Suas respostas continuam aqui: tente de novo.'); return; }
    }
    const troca = !nova && Object.keys(novos).some((k) => k !== '__boneco' && String(atual[k] == null ? '' : atual[k]).trim() !== '' && String(atual[k]) !== novos[k]);
    if (troca && !(await confirmar('A ficha já tem coisas preenchidas. Trocar pelos valores da criação?', 'Preencher'))) return;
    if (!nova) { window.__fichaAplicar({ ...atual, ...novos }, Object.keys(novos)); save(); }
    fechar();
    zerar();
    lembrar();
    showPage(0);
    status.textContent = 'Ficha preenchida pela Criação rápida';
  }

  // ---------- a página do livro aqui dentro ----------
  // o número impresso no rodapé quase nunca é o número da página no PDF (capa, sumário…): procura perto a página
  // que começa ou termina com o número impresso e guarda o achado
  const achadas = {};
  // a página do PDF com o número impresso n: o deslocamento (PDF − impresso) que mais aparece nas páginas em volta,
  // pelo número no começo ou no fim do texto da página ("Página 54" no fim é chamada pra outra página: não conta).
  // Sem nenhum número por perto, a página n mesmo.
  const textos = {};
  async function paginaNoPdf(b, n) {
    const L = LIVROS[b], memo = (achadas[b] = achadas[b] || {});
    if (memo[n]) return memo[n];
    if (!L || !L.local || !window.__livroTextoPag) return n;
    const tx = (textos[b] = textos[b] || {});
    const ler = async (i) => (tx[i] = tx[i] || window.__livroTextoPag(b, i).then((t) => t.split(' ')));
    try {
      const votos = new Map();
      const de = Math.max(1, n - 6), ate = Math.min(L.paginas || n + 20, n + 20);
      await Promise.all(Array.from({ length: ate - de + 1 }, (_, k) => de + k).map(async (i) => {
        const t = await ler(i), num = (x) => (/^\d{1,4}$/.test(x || '') ? +x : null);
        const ini = num(t[0]), fim = /^p?á?gina$/i.test(t[t.length - 2] || '') || /^ágina$/i.test(t[t.length - 2] || '') ? null : num(t[t.length - 1]);
        for (const v of new Set([ini, fim])) if (v != null && Math.abs(v - n) <= 20 && i - v >= -5 && i - v <= 40) votos.set(i - v, (votos.get(i - v) || 0) + 1 / (1 + Math.abs(v - n) / 4));
      }));
      let off = null, melhor = 0;
      for (const [o, p] of votos) if (p > melhor) { melhor = p; off = o; }
      const i = off == null ? n : n + off;
      return (memo[n] = i >= 1 && (!L.paginas || i <= L.paginas) ? i : n);
    } catch { return n; }
  }
  // só os livros com o PDF no aparelho; o padrão é o maior que o sistema conhece (o livro básico, quase sempre)
  const livrosComPdf = () => Object.keys(LIVROS).filter((id) => LIVROS[id].local);
  function livroEscolhido() {
    const ids = livrosComPdf();
    if (!ids.length) return null;
    let b = null;
    try { b = localStorage.getItem('sk-cria-livro'); } catch { /* ok */ }
    if (b && ids.includes(b)) return b;
    const doSistema = ids.filter((id) => SISTEMA.livros && SISTEMA.livros[id]), pag = (id) => LIVROS[id].paginas || 0;
    return (doSistema.length ? doSistema : ids).slice().sort((x, y) => pag(y) - pag(x))[0];
  }
  function verPagina(n, bt) {
    if (!livroBox) return;
    corpo.querySelectorAll('.sk-cria-ref.on').forEach((x) => x.classList.remove('on'));
    if (bt) bt.classList.add('on');
    visor(livroBox, n);
  }
  // a página n (impressa) do livro escolhido dentro de box, com troca de livro, anterior/próxima e "Abrir no leitor"
  async function visor(box, n) {
    const b = livroEscolhido();
    if (!b) {
      box.replaceChildren(h('p', { class: 'sk-cria-sem', text: `Pra ver a página ${n} aqui, adicione o PDF do livro na página 6 · Livros da ficha. O arquivo fica só no seu aparelho.` }));
      return;
    }
    const ids = livrosComPdf();
    const sel = ids.length > 1 ? h('select', { class: 'sk-cria-sel', 'aria-label': 'Livro' }, ids.map((id) => h('option', { value: id, selected: id === b || null, text: LIVROS[id].nome }))) : h('b', { text: LIVROS[b].nome });
    if (ids.length > 1) sel.addEventListener('change', () => { try { localStorage.setItem('sk-cria-livro', sel.value); } catch { /* ok */ } visor(box, n); });
    const img = h('img', { class: 'sk-cria-pag', alt: `Página ${n} do livro` });
    const info = h('span', { class: 'sk-cria-pinfo', text: 'Procurando a página…' });
    let atual = n;
    const mostrar = (p) => { atual = Math.max(1, Math.min(LIVROS[b].paginas || p, p)); info.textContent = `pág. ${atual} do PDF`; setLivroSrc(img, b, atual); };
    const ant = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': 'Página anterior', onclick: () => mostrar(atual - 1) }, icone('anterior'));
    const prox = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': 'Próxima página', onclick: () => mostrar(atual + 1) }, icone('proximo'));
    const leitor = h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: () => { if (!window.__livroAbrir) return; fechar(true); window.__livroAbrir(b, atual); } }, icone('livro'), h('span', { text: 'Abrir no leitor' }));
    box.replaceChildren(h('div', { class: 'sk-cria-lbar' }, sel, ant, info, prox, leitor), img);
    mostrar(await paginaNoPdf(b, n));
  }

  // ---------- menu ----------
  $('#btn-criar').addEventListener('click', () => { if (fichaNova() && !retomar) zerar(); abrir(); });
  // uma tabela do livro (página impressa e qual tabela dela), lida do PDF da pessoa; null sem o livro ou se não achou.
  // A Comunidade usa pras lesões críticas no Dano.
  async function tabelaDoLivro(pag, tab = 0) {
    if (!livroEscolhido()) return null;
    await lerDoLivro([{ pag }]);
    for (let i = 0; i < 150 && tabelaDe({ pag, tab }) === 'lendo'; i++) await new Promise((ok) => setTimeout(ok, 100)); // outro pedido lendo a mesma página
    const t = tabelaDe({ pag, tab });
    return t && typeof t === 'object' ? t : null;
  }
  window.__criacaoRapida = { abrir, fechar, pintar, estado: () => est, paginaNoPdf, livroEscolhido, dados, tabelaDoLivro };
})();
