/* ================= Criação rápida (Cyberpunk RED): os 3 jeitos de criar do livro =================
   Guia em 6 passos (Papel, Lifepath, Atributos, Perícias, Compras/Equipamento, Pronto) aberto pelo grupo
   "Criação rápida" do menu ☰, em três métodos:
   - Ratos de Rua (Modelos): roleta de uma linha da tabela de atributos do Papel; perícias e equipamento já vêm prontos;
   - Edgerunners (Rápido e Sujo): roleta de cada atributo; 86 pontos nas perícias do Papel; equipamento pronto;
   - Pacote Completo (Calculado): o site faz as contas e confere os limites (pontos de atributo, 86 de perícia,
     perícia x2 custa dobrado, básicas no mínimo 2) e as compras são com dinheiro.
   O Lifepath tem uma roleta por tabela. As tabelas (texto do livro) NÃO vêm no site: o mestre configura
   (criacao-tabelas.js: lê do PDF que ele carregou, ou digita) e manda pra mesa. Cada passo mostra a página do livro,
   tirada do PDF que a pessoa carregou em Livros. No fim, "Preencher a ficha" grava tudo de uma vez (pergunta antes
   de trocar o que já estava preenchido). */
(function criacaoRapida() {
  const grupo = $('#menu [data-fold="fold-criacao"]'), corpoMenu = $('#fold-criacao');
  if (!grupo) return;
  if (SISTEMA.id !== 'cpr') { grupo.hidden = true; corpoMenu.hidden = true; return; }
  const T = window.__criacaoTab;

  // ---------- regras e nomes (página impressa do livro de regras em cada referência) ----------
  const ATRS = [['INT', 'INT'], ['REF', 'REF'], ['DES', 'DES'], ['TEC', 'TEC'], ['COOL', 'CAR'], ['FVO', 'VON'], ['SOR', 'SOR'], ['MOV', 'MOV'], ['TCO', 'BODY'], ['EMP', 'EMP']];
  const ROT = Object.fromEntries(ATRS);
  const NIVEIS = [[50, 'Coadjuvante'], [62, 'Iniciante (padrão)'], [70, 'Coadjuvante maior'], [75, 'Herói menor'], [80, 'Herói maior']];
  const ATR_MIN = 2, ATR_MAX = 8, PER_PONTOS = 86, PER_MAX = 6, PER_BASICA = 2, PAPEL_NIVEL = 4, LINGUA_NIVEL = 4;
  const DINHEIRO = 2550, MODA = 800, DINHEIRO_RAPIDO = 500;
  const METODOS = { rr: 'Ratos de Rua', er: 'Edgerunners', pc: 'Pacote Completo' };
  // [Papel, habilidade do Papel, página do Lifepath do Papel]
  const PAPEIS = [
    ['Rockerboy', 'Impacto Carismático', 54], ['Solo', 'Consciência de Combate', 55], ['Netrunner', 'Interface', 56],
    ['Tech', 'Artífice', 58], ['Medtech', 'Medicina', 60], ['Mídia', 'Credibilidade', 62], ['Exec', 'Trabalho em Equipe', 63],
    ['Lawman', 'Reforços', 65], ['Fixer', 'Operador', 66], ['Nômade', 'Moto', 68],
  ];
  // [campo do nível, nome, atributo, marca] — marca: 'b' básica (mínimo 2), 'x2' custa dobrado, 'n:<campo do nome>'
  // perícia com nome escrito pela pessoa; 'lingua' é a língua de origem (4 níveis de graça, do Lifepath)
  const PERICIAS = [
    ['Atenção', [['NVL 1 ATENÇÃO', 'Concentração', 'FVO', 'b'], ['NVL 2 ATENÇÃO', 'Ocultar/Revelar Objeto', 'INT'], ['NVL 3 ATENÇÃO', 'Leitura Labial', 'INT'], ['NVL 4 ATENÇÃO', 'Percepção', 'INT', 'b'], ['NVL 5 ATENÇÃO', 'Rastrear', 'INT']]],
    ['Corporais', [['NVL 6 CORPORAIS', 'Atletismo', 'DES', 'b'], ['NVL 7 CORPORAIS', 'Contorcionismo', 'DES'], ['NVL 8 CORPORAIS', 'Dançar', 'DES'], ['NVL 9 CORPORAIS', 'Resistência', 'FVO'], ['NVL 10 CORPORAIS', 'Resistência à Tortura/Drogas', 'FVO'], ['NVL 11 CORPORAIS', 'Furtividade', 'DES', 'b']]],
    ['Condução', [['NVL 12 CONDUÇÃO', 'Dirigir Veículo Terrestre', 'REF'], ['NVL 13 CONDUÇÃO', 'Pilotar Veículo Aéreo', 'REF', 'x2'], ['NVL 14 CONDUÇÃO', 'Pilotar Veículo Marítimo', 'REF'], ['NVL 15 CONDUÇÃO', 'Motocicleta', 'REF']]],
    ['Educação', [['NVL 16 EDUCAÇÃO A', 'Contabilidade', 'INT'], ['NVL 17 EDUCAÇÃO A', 'Lidar com Animais', 'INT'], ['NVL 18 EDUCAÇÃO A', 'Burocracia', 'INT'], ['NVL 19 EDUCAÇÃO A', 'Negócios', 'INT'], ['NVL 20 EDUCAÇÃO A', 'Composição', 'INT'], ['NVL 21 EDUCAÇÃO A', 'Criminologia', 'INT'], ['NVL 22 EDUCAÇÃO A', 'Criptografia', 'INT'], ['NVL 23 EDUCAÇÃO A', 'Dedução', 'INT'], ['NVL 24 EDUCAÇÃO A', 'Educação', 'INT', 'b'], ['NVL 25 EDUCAÇÃO A', 'Apostar', 'INT'],
      ['NVL SUB IDIOMA DAS RUAS', 'Idioma: Idioma das Ruas', 'INT', 'b'], ['NVL SUB IDIOMA 1', 'Idioma de origem', 'INT', 'lingua'], ['NVL SUB IDIOMA 2', 'Idioma', 'INT', 'n:IDIOMA 2'],
      ['NVL 29 EDUCAÇÃO B', 'Pesquisa em Biblioteca', 'INT'], ['NVL SUB SUA CASA', 'Especialista Local: Sua casa', 'INT', 'b'], ['NVL SUB ESPECIALISTA LOCAL 1', 'Especialista Local', 'INT', 'n:ESPECIALISTA LOCAL 1'], ['NVL SUB ESPECIALISTA LOCAL 2', 'Especialista Local', 'INT', 'n:ESPECIALISTA LOCAL 2'],
      ['NVL SUB CIÊNCIA 1', 'Ciência', 'INT', 'n:CIÊNCIA 1'], ['NVL SUB CIÊNCIA 2', 'Ciência', 'INT', 'n:CIÊNCIA 2'], ['NVL 35 EDUCAÇÃO B', 'Estratégia', 'INT'], ['NVL 36 EDUCAÇÃO B', 'Sobrevivência', 'INT']]],
    ['Luta', [['NVL 37 LUTA', 'Briga', 'DES', 'b'], ['NVL 38 LUTA', 'Evasão', 'DES', 'b'], ['NVL 39 LUTA', 'Artes Marciais', 'DES', 'x2'], ['NVL 40 LUTA', 'Armas Brancas', 'DES']]],
    ['Performance', [['NVL 41 PERFORMANCE', 'Atuação', 'COOL'], ['NVL SUB INSTRUMENTO 1', 'Tocar Instrumento', 'TEC', 'n:INSTRUMENTO 1'], ['NVL SUB INSTRUMENTO 2', 'Tocar Instrumento', 'TEC', 'n:INSTRUMENTO 2']]],
    ['Armas', [['NVL 44 ARMAS A', 'Arqueirismo', 'REF'], ['NVL 45 ARMAS A', 'Automática', 'REF', 'x2'], ['NVL 46 ARMAS A', 'Armas Curtas', 'REF'], ['NVL 47 ARMAS B', 'Armas Pesadas', 'REF', 'x2'], ['NVL 48 ARMAS B', 'Fuzil', 'REF']]],
    ['Sociais', [['NVL 49 SOCIAIS', 'Suborno', 'COOL'], ['NVL 50 SOCIAIS', 'Oratória', 'EMP', 'b'], ['NVL 51 SOCIAIS', 'Percepção Humana', 'EMP', 'b'], ['NVL 52 SOCIAIS', 'Interrogatório', 'COOL'], ['NVL 53 SOCIAIS', 'Persuasão', 'COOL', 'b'], ['NVL 54 SOCIAIS', 'Cuidados Pessoais', 'COOL'], ['NVL 55 SOCIAIS', 'Malandragem', 'COOL'], ['NVL 56 SOCIAIS', 'Negociação', 'COOL'], ['NVL 57 SOCIAIS', 'Roupa e Estilo', 'COOL']]],
    ['Técnicas', [['NVL 58 TÉCNICAS', 'Tecnologia de Veículos Aéreos', 'TEC'], ['NVL 59 TÉCNICAS', 'Tecnologia Básica', 'TEC'], ['NVL 60 TÉCNICAS', 'Cibertecnologia', 'TEC'], ['NVL 61 TÉCNICAS', 'Demolições', 'TEC', 'x2'], ['NVL 62 TÉCNICAS', 'Eletrônica/Tec. de Segurança', 'TEC', 'x2'], ['NVL 63 TÉCNICAS', 'Primeiros Socorros', 'TEC', 'b'], ['NVL 64 TÉCNICAS', 'Falsificação', 'TEC'], ['NVL 65 TÉCNICAS', 'Tecnologia de Veículo Terrestre', 'TEC'], ['NVL 66 TÉCNICAS', 'Pintar/Desenhar/Esculpir', 'TEC'], ['NVL 67 TÉCNICAS', 'Medicamentos', 'TEC', 'x2'], ['NVL 68 TÉCNICAS', 'Fotografia e Filmagem', 'TEC'], ['NVL 69 TÉCNICAS', 'Arrombamento', 'TEC'], ['NVL 70 TÉCNICAS', 'Furto', 'TEC'], ['NVL 71 TÉCNICAS', 'Tecnologia de Veículo Marítimo', 'TEC'], ['NVL 72 TÉCNICAS', 'Tecnologia de Armas/Armeiro', 'TEC']]],
  ];
  const TODAS = PERICIAS.flatMap(([, l]) => l);
  const POR_CAMPO = Object.fromEntries(TODAS.map((p) => [p[0], p]));
  const ehBasica = (p) => p[3] === 'b', custoDe = (p) => (p[3] === 'x2' ? 2 : 1), nomeDe = (p) => (p[3] && p[3].startsWith('n:') ? p[3].slice(2) : null);
  // os passos prontos e, depois de cada um, as etapas do mestre que valem pro jeito e o Papel escolhidos
  const PRONTOS = [['papel', 'Papel', () => passoPapel()], ['lifepath', 'Lifepath', () => passoLifepath()], ['atributos', 'Atributos', () => passoAtributos()],
    ['pericias', 'Perícias', () => passoPericias()], ['equip', null, () => passoCompras()], ['pronto', 'Pronto', () => passoPronto()]];
  const etapasValendo = () => (cfg().etapas || []).filter((e) => (!e.metodos.length || e.metodos.includes(est.metodo)) && (!e.papeis.length || e.papeis.includes(est.papel)));
  function passos() {
    const ex = etapasValendo(), out = [];
    for (const [id, nome, fn] of PRONTOS) {
      out.push({ id, nome: nome || (est.metodo === 'pc' ? 'Compras' : 'Equipamento'), fn });
      for (const e of ex) if (e.onde === id) out.push({ id: 'e:' + e.id, nome: e.nome || 'Etapa', fn: () => passoExtra(e), etapa: e });
    }
    return out;
  }
  // número do passo na barra (muda quando o mestre põe etapas no meio)
  const numDo = (id) => passos().findIndex((p) => p.id === id) + 1;
  const fmt = (n) => n.toLocaleString('pt-BR');

  // ---------- estado (fica guardado enquanto a página está aberta: fechar e abrir continua de onde parou) ----------
  let est;
  function zerarAtrPer() {
    est.pool = 62; est.atr = {}; est.per = {}; est.nomes = {}; est.rrLinha = 0; est.erRol = {}; est.erDe = null; est.troca = {};
    for (const [k] of ATRS) est.atr[k] = 6;
    if (est.metodo === 'pc') for (const p of TODAS) if (ehBasica(p)) est.per[p[0]] = PER_BASICA;
  }
  function zerar(metodo = 'pc') {
    est = { metodo, passo: 0, nome: '', papel: null, lingua: '', dinheiro: true, lp: {}, lpN: {}, qtd: { amigos: 0, inimigos: 0, amores: 0 }, ex: {}, editando: false };
    zerarAtrPer();
  }
  zerar();
  const atrUsados = () => ATRS.reduce((s, [k]) => s + est.atr[k], 0);
  const perUsados = () => TODAS.reduce((s, p) => (p[3] === 'lingua' ? s : s + (est.per[p[0]] || 0) * custoDe(p)), 0);
  function derivados(atr = est.atr) {
    const pv = 10 + 5 * Math.ceil((atr.TCO + atr.FVO) / 2);
    return { pv, ferido: Math.ceil(pv / 2), morte: atr.TCO, hum: atr.EMP * 10 };
  }
  const cfg = () => T.atual();
  const doPapel = () => (est.papel ? cfg().papeis[est.papel] : null);
  const linhasAtr = () => { const p = doPapel(); return p ? p.atributos.map(T.numsAtr).filter(Boolean) : []; };

  // perícias do Papel escritas pelo mestre → [{ linha, nome, det, nivel, p (perícia da ficha) }], cada uma num campo só
  function periciasDoPapel() {
    const p = doPapel();
    if (!p) return [];
    const usados = new Set(), out = [];
    T.listaTxt(p.pericias).forEach((linha, i) => {
      const it = T.lerPericia(linha);
      const troca = est.troca[`${est.papel}:${i}`];
      let alvo = troca ? POR_CAMPO[troca] : T.acharPericia(TODAS, it.nome, it.det);
      if (alvo && alvo[3] === 'lingua') alvo = POR_CAMPO['NVL SUB IDIOMA 2'];
      // perícia com nome (Ciência, Especialista Local, Instrumento, Idioma): vai pro próximo campo livre dela
      if (alvo && usados.has(alvo[0]) && nomeDe(alvo)) alvo = TODAS.find((q) => q[1] === alvo[1] && nomeDe(q) && !usados.has(q[0])) || null;
      if (alvo && usados.has(alvo[0])) alvo = null;
      if (alvo) usados.add(alvo[0]);
      out.push({ i, linha, ...it, p: alvo, dup: !alvo && !!(troca || T.acharPericia(TODAS, it.nome, it.det)) });
    });
    return out;
  }
  // as perícias que vão pra ficha, em cada método: { per: {campo: nível}, nomes: {campo do nome: texto} }
  function periciasFinais() {
    if (est.metodo === 'pc') return { per: est.per, nomes: est.nomes };
    const per = {}, nomes = {};
    for (const it of periciasDoPapel()) {
      if (!it.p) continue;
      per[it.p[0]] = est.metodo === 'rr' ? it.nivel : (est.per[it.p[0]] || PER_BASICA);
      const cn = nomeDe(it.p);
      if (cn) nomes[cn] = (est.nomes[cn] != null && est.nomes[cn] !== '' ? est.nomes[cn] : it.det) || '';
    }
    return { per, nomes };
  }
  // Edgerunners: as perícias do Papel começam no 2 (o mínimo) toda vez que o Papel muda
  function prepararEr() {
    if (est.metodo !== 'er' || est.erDe === est.papel) return;
    est.erDe = est.papel; est.per = {};
    for (const it of periciasDoPapel()) if (it.p) est.per[it.p[0]] = PER_BASICA;
  }

  // ---------- DOM ----------
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'value') e.value = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
    return e;
  }
  let raiz = null, corpo = null, passosNav = null, btVoltar = null, btSeguir = null, btTabelas = null, btConfig = null, livroBox = null, volta = null, tituloMetodo = null, avisoTopo = null;

  function montar() {
    raiz = h('div', { class: 'sk-cria', id: 'sk-cria', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sk-cria-tit', hidden: true });
    passosNav = h('ol', { class: 'sk-cria-passos' });
    corpo = h('div', { class: 'sk-cria-corpo' });
    btVoltar = h('button', { type: 'button', class: 'sk-cria-bt', onclick: () => { if (est.editando) { est.editando = false; pintar(); focarTitulo(); } else ir(est.passo - 1); } });
    const editar = (qual) => { est.editando = est.editando === qual ? false : qual; pintar(); corpo.scrollTop = 0; focarTitulo(); };
    btSeguir = h('button', { type: 'button', class: 'sk-cria-bt pri', onclick: () => (est.passo === passos().length - 1 ? aplicar() : ir(est.passo + 1)) });
    tituloMetodo = h('span');
    btTabelas = h('button', { type: 'button', class: 'sk-cria-bt mini sk-cria-tabs', title: 'As tabelas que a roleta sorteia', 'aria-label': 'Tabelas da Criação rápida', onclick: () => editar('tabelas') }, h('span', { text: 'Tabelas' }));
    btConfig = h('button', { type: 'button', class: 'sk-cria-bt mini sk-cria-tabs', title: 'Etapas do mestre: crie as suas e encaixe entre as prontas', 'aria-label': 'Configurar: etapas do mestre', onclick: () => editar('etapas') }, h('span', { text: 'Configurar' }));
    avisoTopo = h('p', { class: 'sk-cria-aviso', role: 'status', hidden: true });
    raiz.append(h('div', { class: 'sk-cria-folha' },
      h('div', { class: 'sk-cria-topo' },
        h('h2', { id: 'sk-cria-tit' }, h('small', { text: 'Criação rápida' }), tituloMetodo),
        h('div', { class: 'sk-cria-topo-bts' }, btTabelas, btConfig,
          h('button', { type: 'button', class: 'sk-cria-x', 'aria-label': 'Fechar a criação rápida', title: 'Fechar', onclick: () => fechar() }, icone('fechar')))),
      passosNav, avisoTopo, corpo,
      h('div', { class: 'sk-cria-rodape' }, btVoltar, btSeguir)));
    document.body.append(raiz);
    volta = h('button', { type: 'button', class: 'sk-cria-volta', hidden: true, onclick: () => abrir() }, icone('anterior'), h('span', { text: 'Voltar pra criação' }));
    document.body.append(volta);
    aoEsc(45, () => { if (!raiz || raiz.hidden) return false; fechar(); return true; });
    // a mesa mandou (ou trocou) as tabelas: repinta se não estiver girando nada
    window.addEventListener('sk-criacao-mesa', () => { if (raiz && !raiz.hidden && !corpo.querySelector('.sk-rol.girando')) pintar(); });
  }
  let avisoT = 0;
  function avisar(t) { if (!avisoTopo) return; avisoTopo.textContent = t; avisoTopo.hidden = false; clearTimeout(avisoT); avisoT = setTimeout(() => { avisoTopo.hidden = true; }, 9000); }
  const focarTitulo = () => { const t = corpo.querySelector('h3'); if (t) t.focus(); };

  function abrir(metodo) {
    if (!raiz) montar();
    if (metodo && metodo !== est.metodo) { est.metodo = metodo; est.passo = Math.min(est.passo, 1); zerarAtrPer(); }
    openMenu(false);
    volta.hidden = true;
    raiz.hidden = false;
    document.body.classList.add('sk-criando');
    pintar();
    requestAnimationFrame(() => { const f = raiz.querySelector('.sk-cria-corpo button, .sk-cria-corpo input'); if (f) f.focus(); });
  }
  function fechar(manter = false) {
    if (!raiz) return;
    raiz.hidden = true;
    document.body.classList.remove('sk-criando');
    if (manter) volta.hidden = false;
  }
  function ir(n) { est.editando = false; est.passo = Math.max(0, Math.min(passos().length - 1, n)); pintar(); corpo.scrollTop = 0; focarTitulo(); }

  // ---------- os passos ----------
  // os passos devolvem listas com buracos (null quando uma parte não aparece)
  const limpos = (l) => l.flat().filter((x) => x != null && x !== false);
  function pintar() {
    tituloMetodo.textContent = METODOS[est.metodo];
    livroBox = null;
    if (est.editando === true) est.editando = 'tabelas';
    btTabelas.classList.toggle('on', est.editando === 'tabelas');
    btTabelas.setAttribute('aria-pressed', est.editando === 'tabelas' ? 'true' : 'false');
    // as etapas são do mestre: o player que usa as da mesa não vê o Configurar
    const podeConfig = T.podeEditar() && !!window.__criacaoEtapas;
    if (est.editando === 'etapas' && !podeConfig) est.editando = false;
    btConfig.hidden = !podeConfig;
    btConfig.classList.toggle('on', est.editando === 'etapas');
    btConfig.setAttribute('aria-pressed', est.editando === 'etapas' ? 'true' : 'false');
    if (est.editando) {
      passosNav.hidden = true;
      const ctx = { repintar: () => { const y = corpo.scrollTop; pintar(); corpo.scrollTop = y; }, livro: livroEscolhido, avisar };
      corpo.replaceChildren(...limpos(est.editando === 'etapas' ? window.__criacaoEtapas.editor(ctx) : T.editor(ctx)));
      btVoltar.replaceChildren(icone('anterior'), h('span', { text: 'Voltar pra criação' }));
      btVoltar.disabled = false; btSeguir.hidden = true;
      return;
    }
    passosNav.hidden = false; btSeguir.hidden = false;
    btVoltar.replaceChildren(icone('anterior'), h('span', { text: 'Voltar' }));
    const ps = passos();
    est.passo = Math.max(0, Math.min(est.passo, ps.length - 1));
    passosNav.style.setProperty('--n', ps.length);
    passosNav.replaceChildren(...ps.map((p, i) => h('li', { class: [i === est.passo ? 'on' : i < est.passo ? 'feito' : '', p.etapa ? 'mestre' : ''].filter(Boolean).join(' ') || null },
      h('button', { type: 'button', 'aria-current': i === est.passo ? 'step' : null, disabled: (i > 0 && !est.papel) || null, title: p.etapa ? `${p.nome} (etapa do mestre)` : null, onclick: () => ir(i) }, h('b', { text: String(i + 1) }), h('span', { text: p.nome })))));
    corpo.replaceChildren(...limpos(ps[est.passo].fn()));
    btVoltar.disabled = est.passo === 0;
    const fim = est.passo === ps.length - 1;
    btSeguir.replaceChildren(h('span', { text: fim ? 'Preencher a ficha' : 'Próximo' }), icone(fim ? 'concluido' : 'proximo'));
    btSeguir.disabled = !est.papel;
  }
  const titulo = (t, txt) => [h('h3', { tabindex: '-1', text: t }), txt ? h('p', { class: 'sk-cria-txt', text: txt }) : null];
  // referências ao livro: cada botão mostra a página aqui mesmo (do PDF carregado em Livros)
  function noLivro(refs) {
    livroBox = h('div', { class: 'sk-cria-livro', 'aria-live': 'polite' });
    return h('div', { class: 'sk-cria-refs' },
      h('p', { class: 'sk-cria-refs-tit', text: 'No livro de regras' }),
      h('div', { class: 'sk-cria-refs-bts' }, refs.map(([nome, pag]) => h('button', { type: 'button', class: 'sk-cria-ref', onclick: (e) => verPagina(pag, e.currentTarget) }, h('span', { text: nome }), h('b', { text: 'pág. ' + pag })))),
      livroBox);
  }
  // de onde vêm as tabelas, e o caminho pro editor quando faltam
  function fonteTabelas(falta) {
    const o = T.origem(), txt = { mesa: 'Tabelas do mestre da mesa.', 'mesa-mestre': 'Tabelas que você mandou pra mesa.', local: 'Tabelas deste aparelho.', 'local-mestre': 'Tabelas deste aparelho (ainda não mandadas pra mesa).' }[o];
    const editar = T.podeEditar() ? h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: () => { est.editando = 'tabelas'; pintar(); focarTitulo(); } }, h('span', { text: falta ? 'Configurar tabelas' : 'Editar tabelas' })) : null;
    return h('div', { class: 'sk-cria-fonte' + (falta ? ' falta' : '') },
      h('p', { text: falta ? (o === 'mesa' ? falta + ' Peça pro mestre configurar.' : falta + ' Toque em Configurar tabelas: dá pra ler do PDF do livro que você carregou em Livros, ou digitar.') : txt }), editar);
  }

  function passoPapel() {
    const nome = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 60, placeholder: 'Nome do personagem (dá pra deixar pra depois)', 'aria-label': 'Nome do personagem', value: est.nome });
    nome.addEventListener('input', () => { est.nome = nome.value; });
    const metodos = h('div', { class: 'sk-cria-metodos', role: 'radiogroup', 'aria-label': 'Jeito de criar' }, Object.entries(METODOS).map(([k, n]) => h('button', {
      type: 'button', role: 'radio', class: 'sk-cria-met' + (est.metodo === k ? ' on' : ''), 'aria-checked': est.metodo === k ? 'true' : 'false',
      onclick: () => { if (est.metodo === k) return; est.metodo = k; zerarAtrPer(); pintar(); requestAnimationFrame(() => { const b = corpo.querySelector('.sk-cria-met.on'); if (b) b.focus(); }); },
    }, h('b', { text: n }), h('small', { text: { rr: 'Modelos: rola tudo', er: 'Rápido e Sujo: rola e divide', pc: 'Calculado: divide os pontos' }[k] }))));
    const grade = h('div', { class: 'sk-cria-papeis', role: 'radiogroup', 'aria-label': 'Papel' }, PAPEIS.map(([p, hab]) => h('button', {
      type: 'button', role: 'radio', class: 'sk-cria-papel' + (est.papel === p ? ' on' : ''), 'aria-checked': est.papel === p ? 'true' : 'false',
      onclick: () => { if (est.papel !== p) { est.papel = p; est.rrLinha = 0; est.erRol = {}; } pintar(); requestAnimationFrame(() => { const b = corpo.querySelector('.sk-cria-papel.on'); if (b) b.focus(); }); },
    }, h('b', { text: p }), h('small', { text: hab }))));
    return [...titulo('Escolha o Papel', `O Papel é a profissão do personagem em Night City. A habilidade do Papel começa no nível ${PAPEL_NIVEL}.`),
      nome, h('h4', { text: 'Jeito de criar' }), metodos, h('h4', { text: 'Papel' }), grade, noLivro([['Os 3 jeitos de criar', 40], ['Os Papéis', 29]])];
  }

  // ---------- Lifepath: uma roleta por tabela ----------
  // cartão de uma tabela: nome, roleta, "escolher" e o texto (editável) que vai pra ficha
  function cartaoRoleta(t, chave, rodas, aoSair) {
    const itens = t.linhas.map((l) => ({ n: l.de === l.ate ? String(l.de) : `${l.de}-${l.ate}`, txt: l.txt }));
    const valor = h('input', { class: 'sk-cria-in sk-cria-res', type: 'text', maxlength: 400, value: est.lp[chave] || '', placeholder: itens.length ? 'Gire ou escolha' : 'Escreva aqui', 'aria-label': t.nome });
    valor.addEventListener('input', () => { est.lp[chave] = valor.value; });
    if (!itens.length) return h('div', { class: 'sk-cria-rcard vazio' }, h('div', { class: 'sk-cria-rtopo' }, h('b', { text: t.nome }), h('small', { text: 'sem linhas' })), valor);
    const rol = T.roleta(itens, t.nome);
    const escolha = h('select', { class: 'sk-cria-sel mini', 'aria-label': `Escolher: ${t.nome}` },
      h('option', { value: '', text: 'Escolher…' }), itens.map((it, i) => h('option', { value: String(i), selected: est.lpN[chave] === i || null, text: `${it.n} · ${it.txt.length > 60 ? it.txt.slice(0, 58) + '…' : it.txt}` })));
    const lado = T.ladoMax(t);
    const bt = h('button', { type: 'button', class: 'sk-cria-bt mini pri', 'aria-label': `Girar: ${t.nome}` }, h('span', { text: `Girar 1d${lado}` }));
    const por = (i, r) => {
      est.lpN[chave] = i; est.lp[chave] = itens[i].txt; valor.value = itens[i].txt; escolha.value = String(i);
      res.textContent = r ? `Saiu ${r}: ${itens[i].txt}` : `${itens[i].txt}`;
      if (aoSair) aoSair(i, r);
    };
    const res = h('span', { class: 'sk-cria-sr', 'aria-live': 'polite' });
    async function girar() {
      const r = T.d(lado), l = T.linhaDo(t, r), i = l ? t.linhas.indexOf(l) : -1;
      if (i < 0) { res.textContent = `Saiu ${r}: nenhuma linha da tabela tem esse número.`; return; }
      bt.disabled = true;
      await rol.girar(i);
      bt.disabled = false;
      por(i, r);
    }
    bt.addEventListener('click', girar);
    escolha.addEventListener('change', () => { if (escolha.value === '') return; const i = +escolha.value; rol.mostrar(i); por(i, 0); });
    if (est.lpN[chave] != null && itens[est.lpN[chave]]) rol.mostrar(est.lpN[chave]);
    rodas.push(girar);
    return h('div', { class: 'sk-cria-rcard' },
      h('div', { class: 'sk-cria-rtopo' }, h('b', { text: t.nome }), bt, escolha), rol.el, valor, res);
  }

  function passoLifepath() {
    const c = cfg(), pp = PAPEIS.find(([p]) => p === est.papel), dp = doPapel();
    const simples = c.lifepath.filter((t) => !t.grupo && t.id !== 'idiomas');
    const idiomas = c.lifepath.find((t) => t.id === 'idiomas');
    const algum = c.lifepath.some(T.temLinhas) || (dp && dp.lifepath.some(T.temLinhas));
    const rodas = [];
    // língua da origem: os idiomas da região saem na mesma rolagem da Região cultural
    const lingua = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 40, placeholder: 'Ex.: Inglês, Japonês, Espanhol…', 'aria-label': 'Língua da sua origem cultural', value: est.lingua });
    lingua.addEventListener('input', () => { est.lingua = lingua.value; });
    const dica = h('p', { class: 'sk-cria-dica' });
    const pintarDica = () => {
      const txt = est.lp.idiomas || '';
      dica.replaceChildren(...(txt ? [h('span', { text: 'Idiomas da região: ' }), ...txt.split(/\s*[,;/]\s*|\s+e\s+|\s+ou\s+/).filter(Boolean).map((l) => h('button', { type: 'button', class: 'sk-cria-chip', onclick: () => { est.lingua = l.replace(/[.]$/, ''); lingua.value = est.lingua; } }, l.replace(/[.]$/, '')))] : []));
    };
    pintarDica();
    const aoSairOrigem = (i) => {
      const lo = c.lifepath.find((t) => t.id === 'origem'), l = lo && lo.linhas[i];
      const li = idiomas && l ? T.linhaDo(idiomas, l.de) : null;
      est.lp.idiomas = li ? li.txt : '';
      pintarDica();
    };
    const cartoes = simples.map((t) => cartaoRoleta(t, t.id, rodas, t.id === 'origem' ? aoSairOrigem : null));
    // amigos, inimigos e amores: 1d10 − 7 (mínimo 0) de quantidade, até 3 (o que cabe na ficha)
    const grupos = Object.entries(T.GRUPOS).map(([g, nome]) => {
      const tabs = c.lifepath.filter((t) => t.grupo === g);
      if (!tabs.length) return null;
      const qtd = h('select', { class: 'sk-cria-sel mini', 'aria-label': `Quantos ${nome.toLowerCase()}` }, Array.from({ length: T.GRUPO_MAX + 1 }, (_, n) => h('option', { value: String(n), selected: est.qtd[g] === n || null, text: String(n) })));
      qtd.addEventListener('change', () => { est.qtd[g] = +qtd.value; pintarMantendo(); });
      const bt = h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: () => { const r = T.d(10); est.qtd[g] = Math.min(T.GRUPO_MAX, Math.max(0, r - 7)); avisar(`${nome}: 1d10 deu ${r}, menos 7 = ${est.qtd[g]}.`); pintarMantendo(); } }, h('span', { text: 'Rolar 1d10 − 7' }));
      const itens = [];
      for (let i = 0; i < est.qtd[g]; i++) itens.push(h('div', { class: 'sk-cria-gitem' }, h('p', { class: 'sk-cria-gnum', text: `${{ amigos: 'Amigo', inimigos: 'Inimigo', amores: 'Amor' }[g]} ${i + 1}` }), tabs.map((t) => cartaoRoleta(t, `${t.id}#${i}`, rodas))));
      return h('section', { class: 'sk-cria-grupo' }, h('h4', { text: nome }), h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Quantos?' }), qtd, bt), itens);
    });
    const doPp = dp && dp.lifepath.length ? h('section', { class: 'sk-cria-grupo' }, h('h4', { text: `Lifepath do ${est.papel}` }), h('p', { class: 'sk-cria-txt', text: 'Vai no Fluxo de Vida da ficha.' }), dp.lifepath.map((t) => cartaoRoleta(t, `p:${est.papel}:${t.id}`, rodas))) : null;
    const tudo = h('button', { type: 'button', class: 'sk-cria-bt pri', disabled: !algum || null, onclick: async () => {
      tudo.disabled = true;
      // as quantidades primeiro (elas fazem aparecer os cartões), depois todas as roletas juntas
      for (const g of Object.keys(T.GRUPOS)) if (c.lifepath.some((t) => t.grupo === g && T.temLinhas(t))) est.qtd[g] = Math.min(T.GRUPO_MAX, Math.max(0, T.d(10) - 7));
      pintarMantendo();
      const novas = rodasAtuais;
      await Promise.all(novas.map((f) => f()));
      avisar('Lifepath sorteado. Confira e mude o que quiser.');
    } }, h('span', { text: 'Girar tudo' }));
    rodasAtuais = rodas;
    return [...titulo('Lifepath', 'A história do personagem: gire a roleta de cada tabela ou escolha a linha. Dá pra mudar o texto antes de ir pra ficha. Vai pros campos da página 2.'),
      fonteTabelas(algum ? null : 'Ainda não tem tabelas de Lifepath.'),
      // sem nenhuma tabela, só a língua (os cartões vazios só atrapalham)
      algum ? h('div', { class: 'sk-cria-linha' }, tudo) : null,
      algum ? cartoes.slice(0, 1) : null,
      h('label', { class: 'sk-cria-campo' }, h('span', { text: `Língua da sua origem cultural (entra como Idioma no nível ${LINGUA_NIVEL}, de graça)` }), lingua), dica,
      algum ? [...cartoes.slice(1), ...grupos, doPp] : null,
      noLivro([['Lifepath', 43], ...(pp ? [[`Lifepath de ${pp[0]}`, pp[2]]] : [])])];
  }
  let rodasAtuais = [];
  function pintarMantendo() { const y = corpo.scrollTop; pintar(); corpo.scrollTop = y; }

  function stepper(valor, min, max, podeMais, mudar, rotulo) {
    const v = h('output', { class: 'sk-cria-v', text: String(valor) });
    const menos = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': `Diminuir ${rotulo}`, disabled: valor <= min || null, onclick: () => mudar(-1) }, icone('menos'));
    const mais = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': `Aumentar ${rotulo}`, disabled: valor >= max || !podeMais || null, onclick: () => mudar(1) }, icone('mais'));
    return h('span', { class: 'sk-cria-stepper' }, menos, v, mais);
  }
  // repinta o passo mantendo o foco no mesmo botão (os botões de + e − são refeitos)
  function repintarFoco(sel) {
    const ativo = document.activeElement, rot = ativo && ativo.getAttribute('aria-label'), y = corpo.scrollTop;
    pintar();
    corpo.scrollTop = y;
    const alvo = rot && corpo.querySelector(`${sel}[aria-label="${CSS.escape(rot)}"]`);
    if (alvo && !alvo.disabled) { alvo.focus(); return; }
    // chegou no limite: o foco vai pro botão do outro lado (o de diminuir, se não dá mais pra aumentar)
    const oposto = rot && (rot.startsWith('Aumentar') ? rot.replace(/^Aumentar/, 'Diminuir') : rot.replace(/^Diminuir/, 'Aumentar'));
    const outro = oposto && corpo.querySelector(`${sel}[aria-label="${CSS.escape(oposto)}"]`);
    if (outro) outro.focus();
  }

  // ---------- Atributos ----------
  const blocoDerivados = () => {
    const d = derivados();
    return h('div', { class: 'sk-cria-deriv', 'aria-label': 'Calculados a partir dos atributos' },
      deriv('Pontos de Vida', d.pv, '10 + 5 × (BODY + VON) ÷ 2, arredondado pra cima'), deriv('Gravemente Ferido', d.ferido, 'metade dos Pontos de Vida'),
      deriv('Resistência à Morte', d.morte, 'igual ao BODY'), deriv('Humanidade', d.hum, 'EMP × 10'));
  };
  // atributos digitados à mão (sem tabela configurada): só os limites de 2 a 8
  const gradeLivre = () => h('div', { class: 'sk-cria-atrs' }, ATRS.map(([k, rot]) => h('div', { class: 'sk-cria-atr' }, h('b', { text: rot }),
    stepper(est.atr[k], ATR_MIN, ATR_MAX, true, (dd) => { est.atr[k] = Math.max(ATR_MIN, Math.min(ATR_MAX, est.atr[k] + dd)); repintarFoco('.sk-cria-st'); }, rot))));

  function passoAtributos() {
    if (est.metodo === 'rr') return atributosRatos();
    if (est.metodo === 'er') return atributosEdgerunners();
    const usados = atrUsados(), sobra = est.pool - usados;
    const nivel = h('select', { class: 'sk-cria-sel', 'aria-label': 'Pontos de atributo (o mestre decide)' }, NIVEIS.map(([n, nome]) => h('option', { value: String(n), selected: n === est.pool || null, text: `${n} pontos · ${nome}` })));
    nivel.addEventListener('change', () => { est.pool = +nivel.value; pintar(); });
    const lista = h('div', { class: 'sk-cria-atrs' }, ATRS.map(([k, rot]) => h('div', { class: 'sk-cria-atr' },
      h('b', { text: rot }),
      stepper(est.atr[k], ATR_MIN, ATR_MAX, sobra > 0, (dd) => { est.atr[k] = Math.max(ATR_MIN, Math.min(ATR_MAX, est.atr[k] + dd)); repintarFoco('.sk-cria-st'); }, rot))));
    return [...titulo('Atributos', `Divida os pontos entre os 10 atributos. Cada um fica entre ${ATR_MIN} e ${ATR_MAX}.`),
      h('div', { class: 'sk-cria-linha' }, nivel, h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: () => { const base = Math.max(ATR_MIN, Math.min(ATR_MAX, Math.floor(est.pool / ATRS.length))); for (const [k] of ATRS) est.atr[k] = base; pintar(); } }, h('span', { text: 'Igual em todos' }))),
      contador(usados, est.pool, 'pontos de atributo'),
      lista, blocoDerivados(),
      noLivro([['O que é cada atributo', 72], ['Pacote Completo', 78], ['Atributos derivados', 79]])];
  }
  // Ratos de Rua: 1d10 escolhe uma linha inteira da tabela do Papel
  function atributosRatos() {
    const linhas = linhasAtr(), refs = noLivro([['Ratos de Rua', 73], ['Tabelas dos Papéis', 74], ['Atributos derivados', 79]]);
    const txt = `Role 1d10 e copie a linha inteira da tabela do ${est.papel}.`;
    if (linhas.length !== 10) return [...titulo('Atributos', txt), fonteTabelas(`A tabela de atributos do ${est.papel} não está configurada.`), h('p', { class: 'sk-cria-txt', text: 'Enquanto isso, ponha os números à mão:' }), gradeLivre(), blocoDerivados(), refs];
    const itens = linhas.map((nums, i) => ({ n: String(i + 1), txt: ATRS.map(([, r], j) => `${r} ${nums[j]}`).join(' · ') }));
    const rol = T.roleta(itens, 'Atributos');
    const por = (i) => { est.rrLinha = i + 1; linhas[i].forEach((v, j) => { est.atr[ATRS[j][0]] = v; }); };
    const bt = h('button', { type: 'button', class: 'sk-cria-bt pri', onclick: async () => { bt.disabled = true; const r = T.d(10); await rol.girar(r - 1); por(r - 1); avisar(`Saiu ${r}.`); pintarMantendo(); } }, h('span', { text: 'Girar 1d10' }));
    const escolha = h('select', { class: 'sk-cria-sel mini', 'aria-label': 'Escolher a linha' }, h('option', { value: '', text: 'Escolher a linha…' }), itens.map((it, i) => h('option', { value: String(i), selected: est.rrLinha === i + 1 || null, text: `${it.n} · ${it.txt}` })));
    escolha.addEventListener('change', () => { if (escolha.value === '') return; por(+escolha.value); pintarMantendo(); });
    if (est.rrLinha) rol.mostrar(est.rrLinha - 1);
    return [...titulo('Atributos', txt), h('div', { class: 'sk-cria-rcard larga' }, h('div', { class: 'sk-cria-rtopo' }, h('b', { text: `Tabela do ${est.papel}` }), bt, escolha), rol.el),
      est.rrLinha ? h('div', { class: 'sk-cria-atrs' }, ATRS.map(([k, rot]) => h('div', { class: 'sk-cria-atr' }, h('b', { text: rot }), h('output', { class: 'sk-cria-v', text: String(est.atr[k]) })))) : null,
      est.rrLinha ? blocoDerivados() : null, refs];
  }
  // Edgerunners: 1d10 pra cada atributo, na coluna dele da tabela do Papel
  function atributosEdgerunners() {
    const linhas = linhasAtr(), refs = noLivro([['Edgerunners', 77], ['Tabelas dos Papéis', 74], ['Atributos derivados', 79]]);
    const txt = `Role 1d10 pra cada atributo e pegue o número da coluna dele na tabela do ${est.papel}.`;
    if (linhas.length !== 10) return [...titulo('Atributos', txt), fonteTabelas(`A tabela de atributos do ${est.papel} não está configurada.`), h('p', { class: 'sk-cria-txt', text: 'Enquanto isso, ponha os números à mão:' }), gradeLivre(), blocoDerivados(), refs];
    const rodas = [];
    const cards = ATRS.map(([k, rot], j) => {
      const itens = linhas.map((nums, i) => ({ n: String(i + 1), txt: String(nums[j]) }));
      const rol = T.roleta(itens, rot);
      const v = h('output', { class: 'sk-cria-v', text: est.erRol[k] ? String(est.atr[k]) : '–' });
      const bt = h('button', { type: 'button', class: 'sk-cria-bt mini pri', 'aria-label': `Girar ${rot}` }, h('span', { text: 'Girar' }));
      const girar = async () => { bt.disabled = true; const r = T.d(10); await rol.girar(r - 1); est.erRol[k] = r; est.atr[k] = linhas[r - 1][j]; v.textContent = String(est.atr[k]); bt.disabled = false; derivBox.replaceChildren(blocoDerivados()); };
      bt.addEventListener('click', girar);
      rodas.push(girar);
      if (est.erRol[k]) rol.mostrar(est.erRol[k] - 1);
      return h('div', { class: 'sk-cria-atr sk-cria-ratr' }, h('b', { text: rot }), rol.el, v, bt);
    });
    const derivBox = h('div', null, blocoDerivados());
    const todos = h('button', { type: 'button', class: 'sk-cria-bt pri', onclick: async () => { todos.disabled = true; await Promise.all(rodas.map((f) => f())); todos.disabled = false; avisar('Atributos sorteados.'); } }, h('span', { text: 'Girar todos' }));
    return [...titulo('Atributos', txt), h('div', { class: 'sk-cria-linha' }, todos), h('div', { class: 'sk-cria-atrs' }, cards), derivBox, refs];
  }
  const deriv = (nome, v, como) => h('div', { class: 'sk-cria-d', title: como }, h('small', { text: nome }), h('b', { text: String(v) }), h('span', { text: como }));
  function contador(usados, total, oque) {
    const sobra = total - usados;
    return h('p', { class: 'sk-cria-cont' + (sobra < 0 ? ' passou' : sobra === 0 ? ' certo' : ''), role: 'status' },
      h('b', { text: `${usados} de ${total}` }), ` ${oque} · `, h('span', { text: sobra === 0 ? 'todos usados' : sobra > 0 ? `faltam ${sobra}` : `passou ${-sobra}` }));
  }

  // ---------- Perícias ----------
  const linhaLingua = (atr) => h('div', { class: 'sk-cria-per fixa' }, h('span', { class: 'sk-cria-pn' }, `Idioma: ${est.lingua || 'língua de origem'}`, h('i', { text: 'de graça, do Lifepath' })),
    h('span', { class: 'sk-cria-base', text: `${ROT[atr]} ${est.atr[atr]} + ${LINGUA_NIVEL} = ${est.atr[atr] + LINGUA_NIVEL}` }), h('span', { class: 'sk-cria-stepper' }, h('output', { class: 'sk-cria-v', text: String(LINGUA_NIVEL) })));
  function entradaNome(p, valorPadrao) {
    const campoNome = nomeDe(p);
    if (!campoNome) return null;
    const e = h('input', { class: 'sk-cria-in mini', type: 'text', maxlength: 30, placeholder: 'qual?', 'aria-label': `${p[1]}: qual`, value: est.nomes[campoNome] != null && est.nomes[campoNome] !== '' ? est.nomes[campoNome] : (valorPadrao || '') });
    e.addEventListener('input', () => { est.nomes[campoNome] = e.value; });
    return e;
  }
  function passoPericias() {
    if (est.metodo !== 'pc') return periciasRapidas();
    const usados = perUsados(), sobra = PER_PONTOS - usados;
    const grupos = PERICIAS.map(([cat, lista]) => h('section', { class: 'sk-cria-cat' }, h('h4', { text: cat }), lista.map((p) => {
      const [k, nome, atr, marca] = p, campoNome = nomeDe(p);
      if (marca === 'lingua') return linhaLingua(atr);
      const nv = est.per[k] || 0, min = ehBasica(p) ? PER_BASICA : 0, custo = custoDe(p);
      const rot = campoNome ? `${nome} (${campoNome.slice(-1)})` : nome;
      return h('div', { class: 'sk-cria-per' + (nv ? ' tem' : '') },
        h('span', { class: 'sk-cria-pn' }, nome, entradaNome(p), ehBasica(p) ? h('i', { class: 'bas', text: 'básica' }) : null, custo === 2 ? h('i', { class: 'x2', text: 'x2' }) : null),
        h('span', { class: 'sk-cria-base', text: nv ? `${ROT[atr]} ${est.atr[atr]} + ${nv} = ${est.atr[atr] + nv}` : ROT[atr] }),
        stepper(nv, min, PER_MAX, sobra >= custo, (dd) => { est.per[k] = Math.max(min, Math.min(PER_MAX, nv + dd)); repintarFoco('.sk-cria-st'); }, rot));
    })));
    return [...titulo('Perícias', `Você tem ${PER_PONTOS} pontos. Cada nível custa 1 ponto (as marcadas x2 custam 2). As 13 básicas começam no nível ${PER_BASICA}, que é o mínimo delas; nenhuma passa de ${PER_MAX}.`),
      h('div', { class: 'sk-cria-fixo' }, contador(usados, PER_PONTOS, 'pontos de perícia')),
      ...grupos, noLivro([['Lista de perícias', 81], ['Perícias no Pacote Completo', 90]])];
  }
  // Ratos de Rua (níveis prontos) e Edgerunners (86 pontos nas perícias do Papel, de 2 a 6)
  function periciasRapidas() {
    const rr = est.metodo === 'rr', lista = periciasDoPapel(), refs = noLivro(rr ? [['Perícias dos Ratos de Rua', 86], ['Lista de perícias', 81]] : [['Perícias dos Edgerunners', 88], ['Lista de perícias', 81]]);
    const txt = rr ? `As perícias do ${est.papel} já vêm com o nível.` : `Divida ${PER_PONTOS} pontos entre as perícias do ${est.papel}. Cada uma fica entre ${PER_BASICA} e ${PER_MAX}; as marcadas x2 custam 2 por nível.`;
    if (!lista.length) return [...titulo('Perícias', txt), fonteTabelas(`As perícias do ${est.papel} não estão configuradas.`), h('p', { class: 'sk-cria-txt', text: 'Dá pra seguir e preencher as perícias direto na ficha depois.' }), refs];
    prepararEr();
    const usados = rr ? 0 : lista.reduce((s, it) => (it.p ? s + (est.per[it.p[0]] || PER_BASICA) * custoDe(it.p) : s), 0), sobra = PER_PONTOS - usados;
    const opcoes = (sel) => [h('option', { value: '', text: 'Qual perícia da ficha?' }), ...TODAS.filter((p) => p[3] !== 'lingua').map((p) => h('option', { value: p[0], selected: p[0] === sel || null, text: p[1] }))];
    const linhas = lista.map((it) => {
      if (!it.p) {
        const sel = h('select', { class: 'sk-cria-sel mini', 'aria-label': `Perícia da ficha para ${it.linha}` }, opcoes(''));
        sel.addEventListener('change', () => { est.troca[`${est.papel}:${it.i}`] = sel.value; if (sel.value && !est.per[sel.value]) est.per[sel.value] = PER_BASICA; pintarMantendo(); });
        return h('div', { class: 'sk-cria-per falta' }, h('span', { class: 'sk-cria-pn' }, it.linha, h('i', { text: it.dup ? 'repetida' : 'não achei na ficha' })), sel);
      }
      const p = it.p, nv = rr ? it.nivel : (est.per[p[0]] || PER_BASICA), custo = custoDe(p), atr = p[2];
      const nomeLivro = it.nome + (it.det ? ` (${it.det})` : '');
      const rot = nomeDe(p) ? `${p[1]} (${nomeDe(p).slice(-1)})` : p[1];
      return h('div', { class: 'sk-cria-per tem' },
        h('span', { class: 'sk-cria-pn' }, p[1], entradaNome(p, it.det), custo === 2 ? h('i', { class: 'x2', text: 'x2' }) : null, it.nome.toLowerCase() !== p[1].toLowerCase() && !nomeDe(p) ? h('i', { text: `no livro: ${nomeLivro}` }) : null),
        h('span', { class: 'sk-cria-base', text: `${ROT[atr]} ${est.atr[atr]} + ${nv} = ${est.atr[atr] + nv}` }),
        rr ? h('span', { class: 'sk-cria-stepper' }, h('output', { class: 'sk-cria-v', text: String(nv) }))
          : stepper(nv, PER_BASICA, PER_MAX, sobra >= custo, (dd) => { est.per[p[0]] = Math.max(PER_BASICA, Math.min(PER_MAX, nv + dd)); repintarFoco('.sk-cria-st'); }, rot));
    });
    return [...titulo('Perícias', txt),
      rr ? null : h('div', { class: 'sk-cria-fixo' }, contador(usados, PER_PONTOS, 'pontos de perícia')),
      linhaLingua('INT'), ...linhas, refs];
  }

  // ---------- Compras (Pacote Completo) e Equipamento (Ratos de Rua e Edgerunners) ----------
  function passoCompras() {
    const din = h('input', { type: 'checkbox', checked: est.dinheiro || null });
    din.addEventListener('change', () => { est.dinheiro = din.checked; });
    if (est.metodo !== 'pc') {
      const p = doPapel(), lst = (k) => T.listaTxt(p && p[k]);
      const blocos = [['armas', 'Armas'], ['armaduras', 'Armaduras'], ['equipamento', 'Equipamento'], ['moda', 'Moda'], ['cyber', 'Cyberware']].map(([k, nome]) => {
        const l = lst(k);
        return l.length ? h('section', { class: 'sk-cria-cat' }, h('h4', { text: nome }), h('ul', { class: 'sk-cria-dicas' }, l.map((x) => h('li', { text: x })))) : null;
      }).filter(Boolean);
      return [...titulo('Equipamento', `O ${est.papel} já começa com o equipamento dele, e mais ${DINHEIRO_RAPIDO} eb.`),
        blocos.length ? null : fonteTabelas(`O equipamento do ${est.papel} não está configurado.`), ...blocos,
        h('label', { class: 'sk-cria-check' }, din, h('span', { text: `Pôr ${DINHEIRO_RAPIDO} eb no campo Dinheiro da ficha` })),
        noLivro([['Armas e armaduras', 98], ['Roupas e equipamento', 103], ['Cyberware', 117]])];
    }
    return [...titulo('Compras', 'No Pacote Completo você compra tudo com dinheiro, na lista do livro, e anota na ficha.'),
      h('div', { class: 'sk-cria-grana' },
        h('div', null, h('b', { text: `${fmt(DINHEIRO)} eb` }), h('span', { text: 'pra armas, armadura, equipamento e cyberware. O que sobrar fica com você.' })),
        h('div', null, h('b', { text: `${MODA} eb` }), h('span', { text: 'só pra roupas e fashionware. O que não gastar desses some.' }))),
      h('ul', { class: 'sk-cria-dicas' },
        h('li', { text: 'Cada cyberware custa Humanidade: a cada 10 pontos perdidos, a EMP cai 1.' }),
        h('li', { text: 'Deixe dinheiro pro cyberware: ele vem por último no livro, mas sai do mesmo dinheiro.' })),
      h('label', { class: 'sk-cria-check' }, din, h('span', { text: `Pôr ${fmt(DINHEIRO)} eb no campo Dinheiro da ficha (você desconta o que comprar)` })),
      noLivro([['Compras no Pacote Completo', 104], ['Moda grátis', 105], ['Armas', 91], ['Armaduras', 96], ['Equipamento', 99], ['Moda', 102], ['Cyberware', 110], ['Perda de Humanidade', 111]])];
  }

  // ---------- Pronto ----------
  function lifepathFeito() { const v = Object.entries(est.lp).filter(([k, x]) => k !== 'idiomas' && !k.startsWith('e:') && String(x || '').trim()); return v.length; }
  function passoPronto() {
    const d = derivados(), pp = PAPEIS.find(([p]) => p === est.papel), pc = est.metodo === 'pc';
    const sa = pc ? est.pool - atrUsados() : 0, sp = pc ? PER_PONTOS - perUsados() : 0;
    const lista = pc ? [] : periciasDoPapel();
    const spEr = est.metodo === 'er' && lista.length ? PER_PONTOS - lista.reduce((s, it) => (it.p ? s + (est.per[it.p[0]] || PER_BASICA) * custoDe(it.p) : s), 0) : 0;
    const semAtr = est.metodo === 'rr' ? !est.rrLinha && linhasAtr().length === 10 : est.metodo === 'er' ? linhasAtr().length === 10 && ATRS.some(([k]) => !est.erRol[k]) : false;
    const avisos = [
      !est.papel ? 'Falta escolher o Papel (passo 1).' : null,
      sa > 0 ? (sa === 1 ? 'Sobrou 1 ponto de atributo.' : `Sobraram ${sa} pontos de atributo.`) : null,
      sp > 0 ? (sp === 1 ? 'Sobrou 1 ponto de perícia.' : `Sobraram ${sp} pontos de perícia.`) : null,
      spEr > 0 ? `Sobraram ${spEr} pontos de perícia.` : spEr < 0 ? `Passou ${-spEr} pontos de perícia.` : null,
      semAtr ? `Falta girar os atributos (passo ${numDo('atributos')}).` : null,
      lista.some((it) => !it.p) ? `Tem perícia do livro sem par na ficha (passo ${numDo('pericias')}): ela fica de fora.` : null,
      !est.lingua.trim() ? `A língua de origem ficou sem nome (passo ${numDo('lifepath')}).` : null,
      ...avisosEtapas(),
    ].filter(Boolean);
    const { per, nomes } = periciasFinais();
    const perTxt = TODAS.filter((p) => p[3] !== 'lingua' && (per[p[0]] || 0) > (pc && ehBasica(p) ? PER_BASICA : 0))
      .map((p) => `${nomeDe(p) && nomes[nomeDe(p)] ? `${p[1]} (${nomes[nomeDe(p)]})` : p[1]} ${per[p[0]]}`);
    const din = pc ? `${fmt(DINHEIRO)} eb no campo Dinheiro (+ ${MODA} eb pra moda)` : `${DINHEIRO_RAPIDO} eb no campo Dinheiro`;
    const eq = pc ? null : ['armas', 'armaduras', 'equipamento', 'moda', 'cyber'].reduce((s, k) => s + T.listaTxt(doPapel() && doPapel()[k]).length, 0);
    return [...titulo('Pronto', 'Confira e preencha a ficha. Depois dá pra mexer em tudo direto nela.'),
      avisos.length ? h('ul', { class: 'sk-cria-avisos' }, avisos.map((a) => h('li', { text: a }))) : null,
      h('dl', { class: 'sk-cria-resumo' },
        h('dt', { text: 'Personagem' }), h('dd', { text: [est.nome.trim() || 'sem nome', pp ? `${pp[0]} (${pp[1]} ${PAPEL_NIVEL})` : null, METODOS[est.metodo]].filter(Boolean).join(' · ') }),
        h('dt', { text: 'Lifepath' }), h('dd', { text: lifepathFeito() ? `${lifepathFeito()} resultado(s) pros campos da página 2` : 'nada sorteado' }),
        h('dt', { text: 'Atributos' }), h('dd', { text: ATRS.map(([k, r]) => `${r} ${est.atr[k]}`).join(' · ') }),
        h('dt', { text: 'Calculados' }), h('dd', { text: `Vida ${d.pv} · Gravemente Ferido ${d.ferido} · Resistência à Morte ${d.morte} · Humanidade ${d.hum}` }),
        h('dt', { text: 'Perícias' }), h('dd', { text: `${pc ? `Básicas no ${PER_BASICA}` : ''}${perTxt.length ? (pc ? ' · ' : '') + perTxt.join(' · ') : ''}${est.lingua.trim() ? ` · Idioma ${est.lingua.trim()} ${LINGUA_NIVEL}` : ''}`.replace(/^ · /, '') || 'nenhuma' }),
        eq != null ? h('dt', { text: 'Equipamento' }) : null, eq != null ? h('dd', { text: eq ? `${eq} item(ns) do ${est.papel}` : 'nada configurado' }) : null,
        h('dt', { text: 'Dinheiro' }), h('dd', { text: est.dinheiro ? din : 'não mexe no campo Dinheiro' }),
        etapasValendo().flatMap((e) => {
          const v = valoresEtapa(e), curto = (x) => (x.length > 50 ? x.slice(0, 48) + '…' : x);
          return [h('dt', { text: e.nome || 'Etapa do mestre' }), h('dd', { text: v.length ? v.map((x) => `${x.nome || rotuloCampo(x.campo)}: ${x.soma ? '+' : ''}${curto(String(x.v))}`).join(' · ') : 'nada pra ficha' })];
        }))];
  }

  // ---------- etapas do mestre (criadas no Configurar) ----------
  const chaveBl = (e, b) => `e:${e.id}:${b.id}`;
  const rotuloCampo = (k) => (window.__criacaoEtapas ? window.__criacaoEtapas.rotulo(k.replace(/\+$/, '')) : k);
  // pontos: cada campo de min a max; gasta valor × custo
  const ptsLim = (b) => { const min = Math.max(0, +b.min || 0); return [min, Math.max(min, +b.max || 0)]; };
  const ptsVal = (e, b) => { const v = est.ex[chaveBl(e, b)] || {}, [min, max] = ptsLim(b); return (it) => Math.max(min, Math.min(max, v[it.campo] == null ? min : +v[it.campo])); };
  const ptsUsados = (e, b) => { const val = ptsVal(e, b); return b.itens.filter((it) => it.campo).reduce((s, it) => s + val(it) * (it.custo || 1), 0); };
  function passoExtra(e) {
    const rodas = [], refs = [];
    const partes = e.blocos.map((b) => {
      const k = chaveBl(e, b);
      switch (b.tipo) {
        case 'texto': return b.txt.trim() ? h('p', { class: 'sk-cria-txt', text: b.txt }) : null;
        case 'roleta': return cartaoRoleta(b, k, rodas);
        case 'escolha': {
          const v = est.ex[k] || '';
          return h('section', { class: 'sk-cria-grupo' }, h('h4', { text: b.nome || 'Escolha' }),
            b.opcoes.length ? h('div', { class: 'sk-cria-opcs', role: 'radiogroup', 'aria-label': b.nome || 'Escolha' }, b.opcoes.map((o) => h('button', {
              type: 'button', role: 'radio', class: 'sk-cria-opc' + (v === o ? ' on' : ''), 'aria-checked': v === o ? 'true' : 'false', 'aria-label': o,
              onclick: () => { est.ex[k] = v === o ? '' : o; repintarFoco('.sk-cria-opc'); },
            }, o))) : h('p', { class: 'sk-cria-txt', text: 'O mestre ainda não pôs as opções.' }));
        }
        case 'livre': {
          const i = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 400, placeholder: b.dica || 'Escreva aqui', 'aria-label': b.nome || 'Texto livre', value: est.ex[k] || '' });
          i.addEventListener('input', () => { est.ex[k] = i.value; });
          return h('label', { class: 'sk-cria-campo' }, h('span', { text: b.nome || 'Escreva' }), i);
        }
        case 'pontos': {
          const itens = b.itens.filter((it) => it.campo), val = ptsVal(e, b), [min, max] = ptsLim(b), sobra = b.total - ptsUsados(e, b);
          return h('section', { class: 'sk-cria-grupo' }, b.nome ? h('h4', { text: b.nome }) : null,
            contador(ptsUsados(e, b), b.total, 'pontos'),
            itens.map((it) => {
              const nv = val(it), custo = it.custo || 1, rot = it.nome || rotuloCampo(it.campo);
              return h('div', { class: 'sk-cria-per' + (nv > min ? ' tem' : '') },
                h('span', { class: 'sk-cria-pn' }, rot, custo > 1 ? h('i', { class: 'x2', text: 'x' + custo }) : null),
                h('span', { class: 'sk-cria-base', text: b.modo === 'somar' ? `soma ${nv}` : '' }),
                stepper(nv, min, max, sobra >= custo, (dd) => { (est.ex[k] = est.ex[k] || {})[it.campo] = Math.max(min, Math.min(max, nv + dd)); repintarFoco('.sk-cria-st'); }, rot));
            }));
        }
        case 'valor': return b.campo && String(b.valor).trim() ? h('p', { class: 'sk-cria-val' }, h('span', { text: `Vai pra ficha: ${rotuloCampo(b.campo)} ${b.modo === 'somar' ? '+' : '='} ${b.valor}` })) : null;
        case 'pagina': refs.push([b.nome || 'Página', b.pag]); return null;
        default: return null;
      }
    });
    rodasAtuais = rodas;
    const tudo = rodas.length > 1 ? h('div', { class: 'sk-cria-linha' }, h('button', { type: 'button', class: 'sk-cria-bt pri', onclick: async (ev) => {
      const b = ev.currentTarget; b.disabled = true;
      await Promise.all(rodasAtuais.map((f) => f()));
      b.disabled = false;
    } }, h('span', { text: 'Girar tudo' }))) : null;
    return [...titulo(e.nome || 'Etapa do mestre', e.texto.trim() || null), h('p', { class: 'sk-cria-mestre', text: 'Etapa do mestre' }), tudo, ...partes, refs.length ? noLivro(refs) : null];
  }
  // o que cada etapa manda pra ficha: [{ campo, nome, v, soma }]
  function valoresEtapa(e) {
    const out = [];
    for (const b of e.blocos) {
      const k = chaveBl(e, b);
      if (b.tipo === 'roleta') out.push({ campo: b.campo, nome: b.nome, v: est.lp[k] });
      else if (b.tipo === 'escolha' || b.tipo === 'livre') out.push({ campo: b.campo, nome: b.nome, v: est.ex[k] });
      else if (b.tipo === 'pontos') {
        const val = ptsVal(e, b);
        for (const it of b.itens) if (it.campo && !(b.modo === 'somar' && !val(it))) out.push({ campo: it.campo, nome: it.nome || rotuloCampo(it.campo), v: val(it), soma: b.modo === 'somar' });
      } else if (b.tipo === 'valor') out.push({ campo: b.campo, nome: '', v: b.valor, soma: b.modo === 'somar' });
    }
    return out.filter((x) => x.campo && String(x.v == null ? '' : x.v).trim() !== '');
  }
  function avisosEtapas() {
    const out = [];
    for (const e of etapasValendo()) for (const b of e.blocos) {
      if (b.tipo !== 'pontos' || !b.itens.some((it) => it.campo)) continue;
      const sobra = b.total - ptsUsados(e, b);
      if (sobra > 0) out.push(`${sobra === 1 ? 'Sobrou 1 ponto' : `Sobraram ${sobra} pontos`} em ${b.nome || e.nome || 'pontos'} (passo ${numDo('e:' + e.id)}).`);
    }
    return out;
  }
  // escreve na ficha: troca, ou junta (campo com + no fim, Fluxo de Vida e Notas) ou soma (números); devolve os campos mexidos
  function dadosEtapas(o) {
    const mexeu = new Set();
    let atual = null;
    const numero = (x) => /^\s*-?\d+([.,]\d+)?\s*$/.test(String(x));
    for (const e of etapasValendo()) for (const x of valoresEtapa(e)) {
      const junta = x.campo.endsWith('+'), k = junta ? x.campo.slice(0, -1) : x.campo, lista = k === 'FLUXO DE VIDA' || k === 'NOTAS';
      const v = String(x.v).trim(), txt = lista && x.nome ? `${x.nome}: ${v}` : v;
      // somar parte do que a criação pôs; se ela não mexe no campo, do que está na ficha agora
      let antes = o[k];
      if (antes == null && x.soma) { atual = atual || collect(); antes = atual[k]; }
      antes = String(antes == null ? '' : antes).trim();
      const n = (t) => parseFloat(String(t || 0).replace(',', '.'));
      if (x.soma && numero(v) && (!antes || numero(antes))) o[k] = String(Math.round((n(antes) + n(v)) * 100) / 100);
      else if ((x.soma || junta || lista) && antes) o[k] = antes + (lista ? '\n' : ' · ') + txt;
      else o[k] = txt;
      mexeu.add(k);
    }
    return mexeu;
  }

  // ---------- preencher a ficha ----------
  // o Lifepath: cada tabela no campo dela; tabelas no mesmo campo se juntam; as do Papel vão no Fluxo de Vida
  function dadosLifepath(o) {
    const c = cfg(), junta = {};
    const por = (campo, nome, v) => {
      v = String(v || '').trim();
      if (!campo || !v) return;
      const soma = campo.endsWith('+'), k = soma ? campo.slice(0, -1) : campo;
      (junta[k] = junta[k] || []).push(k === 'FLUXO DE VIDA' || k === 'NOTAS' ? `${nome}: ${v}` : v);
    };
    for (const t of c.lifepath) {
      if (t.grupo) { for (let i = 0; i < est.qtd[t.grupo]; i++) por(t.campo.replace('#', String(i + 1)), t.nome, est.lp[`${t.id}#${i}`]); }
      else por(t.campo, t.nome, est.lp[t.id]);
    }
    const dp = doPapel();
    if (dp) for (const t of dp.lifepath) por(t.campo || 'FLUXO DE VIDA', t.nome, est.lp[`p:${est.papel}:${t.id}`]);
    for (const [k, v] of Object.entries(junta)) o[k] = v.join(k === 'FLUXO DE VIDA' || k === 'NOTAS' ? '\n' : ' · ');
  }
  // equipamento dos Ratos de Rua e Edgerunners: cada lista nos campos dela
  function dadosEquipamento(o) {
    const p = doPapel();
    if (!p) return;
    const encher = (pref, max, lista) => lista.slice(0, max).forEach((x, i) => { o[`${pref} ${i + 1}`] = x; });
    encher('ARMA', 6, T.listaTxt(p.armas));
    encher('ARMADURA', 4, T.listaTxt(p.armaduras));
    encher('EQUIPAMENTO', 19, T.listaTxt(p.equipamento));
    const moda = T.listaTxt(p.moda);
    if (moda.length) o['MODA/ESTILO'] = moda.join('\n');
    const cy = { 'CYBERWARE INTERNO': [], 'CYBERWARE EXTERNO': [], 'EQUIPAMENTO NEURAL': [], CIBERMODA: [] };
    for (const x of T.listaTxt(p.cyber)) {
      const m = /^(externo|neural|moda|interno)\s*:\s*(.+)$/i.exec(x), tipo = m ? m[1].toLowerCase() : 'interno', nome = m ? m[2] : x;
      cy[{ interno: 'CYBERWARE INTERNO', externo: 'CYBERWARE EXTERNO', neural: 'EQUIPAMENTO NEURAL', moda: 'CIBERMODA' }[tipo]].push(nome);
    }
    for (const [pref, l] of Object.entries(cy)) encher(pref, pref === 'EQUIPAMENTO NEURAL' ? 5 : 7, l);
  }
  function dados() {
    const d = derivados(), pp = PAPEIS.find(([p]) => p === est.papel), o = {};
    if (est.nome.trim()) o.NOME = est.nome.trim();
    if (pp) { o.PAPEL = pp[0]; o['HABILIDADE DO PAPEL'] = pp[1]; o.NIVEL = String(PAPEL_NIVEL); }
    for (const [k] of ATRS) o[k] = String(est.atr[k]);
    o['SOR TOTAL'] = String(est.atr.SOR); o['EMP TOTAL'] = String(est.atr.EMP);
    porDerivados(o, d);
    const { per, nomes } = periciasFinais();
    const semPericias = est.metodo !== 'pc' && !periciasDoPapel().length;
    for (const p of TODAS) {
      if (p[3] === 'lingua') { o['IDIOMA 1'] = est.lingua.trim(); o[p[0]] = est.lingua.trim() ? String(LINGUA_NIVEL) : ''; continue; }
      if (semPericias) continue; // perícias não configuradas: não apaga as que já estão na ficha
      const nv = per[p[0]] || 0;
      o[p[0]] = nv ? String(nv) : '';
      const cn = nomeDe(p);
      if (cn) o[cn] = nv ? (nomes[cn] || '').trim() : '';
    }
    dadosLifepath(o);
    if (est.metodo !== 'pc') dadosEquipamento(o);
    if (est.dinheiro) o.DINHEIRO = String(est.metodo === 'pc' ? DINHEIRO : DINHEIRO_RAPIDO);
    // as etapas do mestre vão por último (podem somar no que a criação já pôs); se mexeram num atributo, refaz as contas
    const mexeu = dadosEtapas(o);
    if (ATRS.some(([k]) => mexeu.has(k))) {
      const atr = Object.fromEntries(ATRS.map(([k]) => [k, parseInt(o[k], 10) || est.atr[k]]));
      porDerivados(o, derivados(atr), mexeu);
      if (!mexeu.has('SOR TOTAL')) o['SOR TOTAL'] = String(atr.SOR);
      if (!mexeu.has('EMP TOTAL')) o['EMP TOTAL'] = String(atr.EMP);
    }
    return o;
  }
  function porDerivados(o, d, pular = new Set()) {
    const por = (k, v) => { if (!pular.has(k)) o[k] = String(v); };
    por('HUMANIDADE', d.hum); por('HUMANIDADE TOTAL', d.hum);
    por('PONTOS DE VIDA', d.pv); por('PONTOS DE VIDA 1', d.pv);
    por('GRAVEMENTE FERIDO', d.ferido); por('RESISTÊNCIA A MORTE', d.morte);
  }
  async function aplicar() {
    if (!est.papel) { ir(0); return; }
    const novos = dados(), atual = collect();
    const troca = Object.keys(novos).some((k) => String(atual[k] == null ? '' : atual[k]).trim() !== '' && String(atual[k]) !== novos[k]);
    if (troca && !(await confirmar('A ficha já tem coisas preenchidas. Trocar Papel, atributos, perícias, Lifepath e o resto que a criação preenche pelos valores novos?', 'Preencher'))) return;
    window.__fichaAplicar({ ...atual, ...novos }, Object.keys(novos));
    save();
    fechar();
    zerar(est.metodo);
    showPage(0);
    status.textContent = 'Ficha preenchida pela Criação rápida';
  }

  // ---------- a página do livro aqui dentro ----------
  // o número impresso no rodapé quase nunca é o número da página no PDF (capa, sumário…): procura perto a página
  // que começa ou termina com o número impresso e guarda o achado
  const achadas = {};
  async function paginaNoPdf(b, n) {
    const L = LIVROS[b], memo = (achadas[b] = achadas[b] || {});
    if (memo[n]) return memo[n];
    if (!L || !L.local || !window.__livroTextoPag) return n;
    const marca = async (i, v) => { if (i < 1 || i > L.paginas) return false; const t = (await window.__livroTextoPag(b, i)).split(' '); return t[0] === String(v) || t[t.length - 1] === String(v); };
    const perto = async (v) => { for (let d = 0; d <= 14; d++) for (const s of d ? [d, -d] : [0]) if (await marca(v + s, v)) return v + s; return 0; };
    try {
      let i = await perto(n);
      // abertura de capítulo não traz o número: usa o deslocamento da página seguinte ou da anterior
      if (!i) { const v = (await perto(n + 1)) ? n + 1 : (await perto(n - 1)) ? n - 1 : 0; if (v) i = (await perto(v)) - (v - n); }
      return (memo[n] = i > 0 ? i : n);
    } catch { return n; }
  }
  // só os livros com o PDF no aparelho; o padrão é o Livro Básico do Cyberpunk RED (id "red" no registro)
  const livrosComPdf = () => Object.keys(LIVROS).filter((id) => LIVROS[id].local);
  function livroEscolhido() {
    const ids = livrosComPdf();
    if (!ids.length) return null;
    let b = null;
    try { b = localStorage.getItem('sk-cria-livro'); } catch { /* ok */ }
    if (b && ids.includes(b)) return b;
    return ids.includes('red') ? 'red' : ids.find((id) => /b[aá]sico|core|rulebook/i.test(LIVROS[id].nome || '')) || ids[0];
  }
  async function verPagina(n, bt) {
    if (!livroBox) return;
    corpo.querySelectorAll('.sk-cria-ref.on').forEach((x) => x.classList.remove('on'));
    if (bt) bt.classList.add('on');
    const b = livroEscolhido();
    if (!b) {
      livroBox.replaceChildren(h('p', { class: 'sk-cria-sem', text: `Pra ver a página ${n} aqui, adicione o PDF do Livro Básico do Cyberpunk RED na página 6 · Livros da ficha. O arquivo fica só no seu aparelho.` }));
      return;
    }
    const ids = livrosComPdf();
    const sel = ids.length > 1 ? h('select', { class: 'sk-cria-sel', 'aria-label': 'Livro' }, ids.map((id) => h('option', { value: id, selected: id === b || null, text: LIVROS[id].nome }))) : h('b', { text: LIVROS[b].nome });
    if (ids.length > 1) sel.addEventListener('change', () => { try { localStorage.setItem('sk-cria-livro', sel.value); } catch { /* ok */ } verPagina(n, bt); });
    const img = h('img', { class: 'sk-cria-pag', alt: `Página ${n} do livro` });
    const info = h('span', { class: 'sk-cria-pinfo', text: 'Procurando a página…' });
    let atual = n;
    const mostrar = (p) => { atual = Math.max(1, Math.min(LIVROS[b].paginas || p, p)); info.textContent = `pág. ${atual} do PDF`; setLivroSrc(img, b, atual); };
    const ant = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': 'Página anterior', onclick: () => mostrar(atual - 1) }, icone('anterior'));
    const prox = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': 'Próxima página', onclick: () => mostrar(atual + 1) }, icone('proximo'));
    const leitor = h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: () => { if (!window.__livroAbrir) return; fechar(true); window.__livroAbrir(b, atual); } }, icone('livro'), h('span', { text: 'Abrir no leitor' }));
    livroBox.replaceChildren(h('div', { class: 'sk-cria-lbar' }, sel, ant, info, prox, leitor), img);
    mostrar(await paginaNoPdf(b, n));
  }

  // ---------- menu ----------
  $('#btn-criar-ratos').addEventListener('click', () => abrir('rr'));
  $('#btn-criar-edge').addEventListener('click', () => abrir('er'));
  $('#btn-criar-completo').addEventListener('click', () => abrir('pc'));
  window.__criacaoRapida = { abrir, fechar, pintar, estado: () => est, paginaNoPdf, livroEscolhido, dados, regras: { ATRS, PERICIAS, PAPEIS } };
})();
