/* ================= Criação rápida: as tabelas de rolagem e o editor do mestre =================
   Nada do livro vem no site: as tabelas começam vazias, só com a estrutura (nome, dado e o campo da ficha que cada
   uma preenche). Quem configura é o mestre: digita ou cola as linhas, ou toca em "Ler do PDF" e o site tira as
   tabelas do PDF que ele carregou em Livros (criacao-pdf.js), pra ele conferir e corrigir.
   - Lifepath geral: cada coluna do livro é uma tabela (a Região e os Idiomas saem da mesma rolagem).
   - Por Papel: o Lifepath do Papel (vai no Fluxo de Vida), a tabela de atributos (10 linhas de 10 números, usada
     pelos métodos Ratos de Rua e Edgerunners), as perícias e o equipamento dos Ratos de Rua.
   Ficam no aparelho (localStorage). Numa sessão, o mestre manda as dele pra mesa (conteudo/criacao, pelo
   window.__cmCriacao da Comunidade) e os players passam a usar as da mesa.
   window.__criacaoTab é usado por criacao.js (a roleta mora aqui também). */
(function criacaoTabelas() {
  if (typeof SISTEMA === 'undefined' || SISTEMA.id !== 'cpr') return;
  const CHAVE = 'sk-cpr-criacao-tabelas';
  // Lifepath geral: [id, nome, dado, campo da ficha ('#' = número do amigo/inimigo/amor), grupo, página impressa]
  const LP = [
    ['origem', 'Região cultural', 10, 'ORIGENS CULTURAIS', '', 45],
    ['idiomas', 'Idiomas da região', 10, '', '', 45],
    ['personalidade', 'Personalidade', 10, 'PERSONALIDADE', '', 46],
    ['roupa', 'Estilo de roupa', 10, 'ESTILO DAS ROUPAS', '', 47],
    ['cabelo', 'Penteado', 10, 'ESTILO DO CABELO', '', 47],
    ['adorno', 'Adorno que nunca tira', 10, 'ESTILO DAS ROUPAS+', '', 47],
    ['valoriza', 'O que mais valoriza', 10, 'O QUE VOCÊ MAIS VALORIZA?', '', 48],
    ['pessoas', 'O que acha das pessoas', 10, 'QUAL A SUA OPINIÃO EM RELAÇÃO A MAIORIA DAS PESSOAS?', '', 48],
    ['pessoa', 'Pessoa mais importante', 10, 'PESSOA QUE MAIS VALORIZA', '', 48],
    ['posse', 'Posse mais valiosa', 10, 'OBJETO QUE MAIS VALORIZA', '', 48],
    ['familia', 'Background familiar', 10, 'ANTECEDENTE FAMILIAR', '', 49],
    ['ambiente', 'Ambiente da infância', 10, 'AMBIENTE DA SUA INFÂNCIA', '', 50],
    ['crise', 'Crise familiar', 10, 'TRAGÉDIA FAMILIAR', '', 50],
    ['amigo', 'Amigo', 10, 'AMIGOS #', 'amigos', 51],
    ['inimigo', 'Inimigo', 10, 'QUEM #', 'inimigos', 51],
    ['causa', 'O que causou isso', 10, 'O QUE CAUSOU ISSO #', 'inimigos', 51],
    ['recurso', 'O que podem usar contra você', 10, 'COMO ELE(A) PODE TE CONFRONTAR #', 'inimigos', 51],
    ['vinganca', 'O que vai acontecer', 10, 'O QUE VAI ACONTECER #', 'inimigos', 52],
    ['amor', 'Como terminou', 10, 'AMORES TRÁGICOS #', 'amores', 52],
    ['metas', 'Meta de vida', 10, 'OBJETIVO DE VIDA', '', 53],
  ];
  const GRUPOS = { amigos: 'Amigos', inimigos: 'Inimigos', amores: 'Amores trágicos' };
  const GRUPO_MAX = 3; // a ficha tem 3 de cada
  // campos que uma tabela nova pode preencher (o mestre escolhe no editor)
  const CAMPOS = [['', 'Nenhum (só mostra)'], ...LP.filter((t) => t[3] && !t[4]).map((t) => [t[3], t[3].replace(/\+$/, ' (soma)')]), ['FLUXO DE VIDA', 'FLUXO DE VIDA'], ['NOTAS', 'NOTAS (página 1)']]
    .filter((c, i, a) => a.findIndex((x) => x[0] === c[0]) === i);
  // [Papel, página impressa onde começa o Lifepath dele, página onde está a tabela de atributos]
  const PAPEIS = [['Rockerboy', 54], ['Solo', 55], ['Netrunner', 56], ['Tech', 58], ['Medtech', 60], ['Mídia', 62], ['Exec', 63], ['Lawman', 65], ['Fixer', 66], ['Nômade', 68]];
  const ATR_ROT = ['INT', 'REF', 'DES', 'TEC', 'CAR', 'VON', 'SOR', 'MOV', 'BODY', 'EMP'];
  const EXTRAS = [
    ['pericias', 'Perícias', 'Uma por linha, com o nível no fim (as dos Ratos de Rua; nos Edgerunners valem só os nomes). Ex.: Percepção 6 · Idioma (Japonês) 4 · Ciência (escolha 1) 6'],
    ['armas', 'Armas', 'Uma por linha. Vão nos campos de arma da ficha.'],
    ['armaduras', 'Armaduras', 'Uma por linha.'],
    ['equipamento', 'Equipamento', 'Um por linha.'],
    ['moda', 'Moda', 'Uma peça por linha. Vai no campo Moda/Estilo.'],
    ['cyber', 'Cyberware', 'Um por linha. Comece com "Externo:", "Neural:" ou "Moda:" quando não for interno.'],
  ];

  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const uid = () => Math.random().toString(36).slice(2, 9);

  // ---------- o formato ----------
  // tabela: { id, nome, dado, campo, grupo, pag, linhas: [{ de, ate, txt }] }
  function vazio() {
    return {
      v: 1,
      lifepath: LP.map(([id, nome, dado, campo, grupo, pag]) => ({ id, nome, dado, campo, grupo, pag, linhas: [] })),
      papeis: Object.fromEntries(PAPEIS.map(([p]) => [p, { lifepath: [], atributos: [], pericias: '', armas: '', armaduras: '', equipamento: '', moda: '', cyber: '' }])),
      etapas: [],
    };
  }
  // ---------- etapas do mestre (o editor é o criacao-etapas.js; o guia mostra em criacao.js) ----------
  // etapa: { id, nome, texto, onde (depois de qual passo pronto), metodos ([] = todos), papeis ([] = todos), blocos }
  // bloco: texto { txt } · roleta (uma tabela: nome, dado, campo, linhas) · escolha { nome, campo, opcoes } ·
  //   livre { nome, campo, dica } · pontos { nome, total, min, max, modo, itens: [{ campo, nome, custo }] } ·
  //   valor { campo, valor, modo } · pagina { nome, pag }. campo terminado em + junta com o que já tem.
  const ONDE = [['papel', 'Papel'], ['lifepath', 'Lifepath'], ['atributos', 'Atributos'], ['pericias', 'Perícias'], ['equip', 'Equipamento / Compras']];
  const METODOS = [['rr', 'Ratos de Rua'], ['er', 'Edgerunners'], ['pc', 'Pacote Completo']];
  const BLOCOS = [['texto', 'Texto'], ['roleta', 'Roleta'], ['escolha', 'Escolha'], ['livre', 'Texto livre'], ['pontos', 'Pontos'], ['valor', 'Valor'], ['pagina', 'Página do livro']];
  const num = (x, min, max, pad) => { const n = Math.round(+x); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : pad; };
  const str = (x, n) => String(x == null ? '' : x).slice(0, n);
  // confere e completa o que veio do aparelho, da mesa ou de um arquivo
  const tab = (t) => (t && typeof t === 'object' ? {
    id: String(t.id || uid()).slice(0, 40), nome: String(t.nome || '').slice(0, 120), dado: Math.max(2, Math.min(100, +t.dado || 10)),
    campo: String(t.campo || '').slice(0, 80), grupo: GRUPOS[t.grupo] ? t.grupo : '', pag: +t.pag || null,
    linhas: (Array.isArray(t.linhas) ? t.linhas : []).slice(0, 100).map((l) => ({ de: +l.de || 1, ate: +l.ate || +l.de || 1, txt: String(l.txt || '').slice(0, 600) })),
  } : null);
  function bloco(b) {
    if (!b || typeof b !== 'object' || !BLOCOS.some(([t]) => t === b.tipo)) return null;
    const id = str(b.id || uid(), 40), nome = str(b.nome, 120), campo = str(b.campo, 80);
    switch (b.tipo) {
      case 'texto': return { tipo: 'texto', id, txt: str(b.txt, 2000) };
      case 'roleta': return { tipo: 'roleta', ...tab(b), id, grupo: '', pag: null };
      case 'escolha': return { tipo: 'escolha', id, nome, campo, opcoes: (Array.isArray(b.opcoes) ? b.opcoes : []).map((o) => str(o, 300).trim()).filter(Boolean).slice(0, 60) };
      case 'livre': return { tipo: 'livre', id, nome, campo, dica: str(b.dica, 200) };
      case 'pontos': {
        const min = num(b.min, 0, 99, 0);
        return { tipo: 'pontos', id, nome, total: num(b.total, 0, 999, 10), min, max: num(b.max, min, 99, Math.max(min, 6)), modo: b.modo === 'somar' ? 'somar' : 'definir',
          itens: (Array.isArray(b.itens) ? b.itens : []).filter((i) => i && typeof i === 'object').map((i) => ({ campo: str(i.campo, 80), nome: str(i.nome, 60), custo: num(i.custo, 1, 9, 1) })).slice(0, 40) };
      }
      case 'valor': return { tipo: 'valor', id, campo, valor: str(b.valor, 600), modo: b.modo === 'somar' ? 'somar' : 'definir' };
      default: return { tipo: 'pagina', id, nome, pag: num(b.pag, 1, 9999, 1) };
    }
  }
  function etapa(e) {
    if (!e || typeof e !== 'object') return null;
    const papeis = PAPEIS.map(([p]) => p);
    return {
      id: str(e.id || uid(), 40), nome: str(e.nome, 60), texto: str(e.texto, 2000),
      onde: ONDE.some(([k]) => k === e.onde) ? e.onde : 'equip',
      metodos: (Array.isArray(e.metodos) ? e.metodos : []).filter((m) => METODOS.some(([k]) => k === m)),
      papeis: (Array.isArray(e.papeis) ? e.papeis : []).filter((p) => papeis.includes(p)),
      blocos: (Array.isArray(e.blocos) ? e.blocos : []).map(bloco).filter(Boolean).slice(0, 40),
    };
  }
  function limpar(c) {
    const base = vazio();
    if (!c || typeof c !== 'object') return base;
    if (Array.isArray(c.lifepath)) base.lifepath = c.lifepath.map(tab).filter(Boolean).slice(0, 80);
    for (const [p] of PAPEIS) {
      const o = (c.papeis && c.papeis[p]) || {}, d = base.papeis[p];
      d.lifepath = (Array.isArray(o.lifepath) ? o.lifepath : []).map(tab).filter(Boolean).slice(0, 30);
      d.atributos = (Array.isArray(o.atributos) ? o.atributos : []).slice(0, 10).map((s) => String(s).slice(0, 60));
      for (const [k] of EXTRAS) d[k] = String(o[k] || '').slice(0, 4000);
    }
    base.etapas = (Array.isArray(c.etapas) ? c.etapas : []).map(etapa).filter(Boolean).slice(0, 30);
    return base;
  }
  function doAparelho() { try { return JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch { return null; } }
  let local = limpar(doAparelho());
  function guardar() { try { localStorage.setItem(CHAVE, JSON.stringify(local)); } catch { /* cheio: fica só nesta aba */ } }
  let sujo = false;
  const mudou = () => { guardar(); sujo = true; };

  // ---------- da mesa ----------
  const mesa = () => window.__cmCriacao || null;
  function daMesa() {
    const m = mesa();
    if (!m || !m.naSala()) return null;
    const d = m.tabelas();
    if (!d || !d.dados) return null;
    try { return limpar(JSON.parse(d.dados)); } catch { return null; }
  }
  // as que valem agora: na sessão, as da mesa (se o mestre mandou); senão, as do aparelho
  function atual() { return daMesa() || local; }
  function origem() {
    const m = mesa();
    if (daMesa()) return m.mestre() ? 'mesa-mestre' : 'mesa';
    return m && m.naSala() && m.mestre() ? 'local-mestre' : 'local';
  }
  // o player numa sessão com as tabelas do mestre não mexe nelas
  const podeEditar = () => origem() !== 'mesa';
  const temLinhas = (t) => !!(t && t.linhas && t.linhas.some((l) => l.txt.trim()));
  const configurado = (c = atual()) => c.etapas.length > 0 || c.lifepath.some(temLinhas) || Object.values(c.papeis).some((p) => p.atributos.length || p.lifepath.some(temLinhas) || p.pericias.trim());

  // ---------- rolar ----------
  const ladoMax = (t) => Math.max(t.dado || 0, ...t.linhas.map((l) => l.ate));
  const linhaDo = (t, r) => t.linhas.find((l) => r >= l.de && r <= l.ate) || null;
  const d = (n) => 1 + Math.floor(Math.random() * n);

  // ---------- texto das linhas (o editor mostra e lê assim: "1 texto", "3-4 texto") ----------
  const linhasTxt = (t) => t.linhas.map((l) => `${l.de}${l.ate !== l.de ? '-' + l.ate : ''} ${l.txt}`).join('\n');
  function lerLinhas(txt) {
    const out = [];
    let prox = 1;
    for (const bruto of String(txt).split('\n')) {
      const s = bruto.trim();
      if (!s) continue;
      const m = /^(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*[.:)\-–]?\s+(.+)$/.exec(s);
      if (m) { const de = +m[1], ate = m[2] ? Math.max(de, +m[2]) : de; out.push({ de, ate, txt: m[3].trim() }); prox = ate + 1; }
      else { out.push({ de: prox, ate: prox, txt: s }); prox++; }
    }
    return out;
  }
  // atributos: "7 6 6 5 6 8 7 7 3 8" → [7, 6, …] (10 números ou nada)
  const numsAtr = (s) => { const n = String(s).match(/\d+/g) || []; return n.length === 10 ? n.map(Number) : null; };
  const listaTxt = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);

  // ---------- ler do PDF ----------
  // cada tabela do Lifepath geral é achada pelo cabeçalho da coluna (ou pelo título, quando a coluna não diz)
  const ACHAR = [
    ['origem', /regiao cultural/], ['idiomas', /linguage|idiomas/], ['personalidade', /como voce e\b|personalidade/], ['roupa', /estilo de roupa/],
    ['cabelo', /penteado/], ['adorno', /adorno/], ['valoriza', /valoriza mais/], ['pessoas', /sente em relac/], ['pessoa', /pessoa mais/],
    ['posse', /posse/], ['familia', /background original/], ['ambiente', /ambiente/], ['crise', /crise/, true], ['amigo', /amigos/],
    ['inimigo', /^inimigo$/], ['causa', /causou/], ['recurso', /atingir|usar para/], ['vinganca', /fazer sobre/], ['amor', /aconteceu|amor/, true],
    ['metas', /metas/],
  ];
  async function itensDe(b, p) { return window.__livroItensPag(b, p); }
  async function deslocamento(b, n) {
    const cr = window.__criacaoRapida;
    const i = cr && cr.paginaNoPdf ? await cr.paginaNoPdf(b, n) : n + 1;
    return i - n;
  }
  const linhasDe = (t, k) => t.linhas.map((l) => ({ de: l.de, ate: l.ate, txt: l.cols[k] || '' })).filter((l) => l.txt);
  async function lerDoPdf(b, aviso) {
    if (!window.__livroItensPag || typeof tabelasDaPagina !== 'function') throw new Error('sem-leitor');
    const novo = limpar(JSON.parse(JSON.stringify(local)));
    const rel = [];
    // Lifepath geral (págs. 45 a 53 impressas)
    aviso('Lendo o Lifepath…');
    const offLp = await deslocamento(b, 45);
    const achadas = new Set();
    for (let p = 45; p <= 53; p++) {
      const tabs = tabelasDaPagina(await itensDe(b, p + offLp));
      for (const t of tabs) {
        const usadas = new Set();
        t.colunas.forEach((col, k) => {
          const c = norm(col), ti = norm(t.titulo);
          const par = ACHAR.find(([id, re, peloTitulo]) => !achadas.has(id) && (re.test(c) || (peloTitulo && re.test(ti))));
          if (!par || usadas.has(k)) return;
          const alvo = novo.lifepath.find((x) => x.id === par[0]);
          if (!alvo) return;
          let linhas = linhasDe(t, k);
          // o background vem com a descrição do lado: junta as duas
          if (par[0] === 'familia') {
            const kd = t.colunas.findIndex((x) => /descri/.test(norm(x)));
            if (kd >= 0) { usadas.add(kd); linhas = t.linhas.map((l) => ({ de: l.de, ate: l.ate, txt: [l.cols[k], l.cols[kd]].filter(Boolean).join(' — ') })); }
          }
          if (!linhas.length) return;
          alvo.linhas = linhas; alvo.dado = t.dado || alvo.dado; alvo.pag = p;
          achadas.add(par[0]); usadas.add(k);
        });
      }
    }
    rel.push(`Lifepath: ${achadas.size} de ${LP.length} tabelas`);
    // Lifepath de cada Papel (do começo dele até o começo do próximo)
    aviso('Lendo o Lifepath de cada Papel…');
    const offPp = await deslocamento(b, 54);
    let nPp = 0;
    for (let i = 0; i < PAPEIS.length; i++) {
      const [papel, ini] = PAPEIS[i], fim = i + 1 < PAPEIS.length ? PAPEIS[i + 1][1] - 1 : ini + 1;
      const lista = [];
      for (let p = ini; p <= fim; p++) {
        for (const t of tabelasDaPagina(await itensDe(b, p + offPp))) {
          const nome = (t.titulo && !lista.some((x) => x.nome === t.titulo) ? t.titulo : [t.titulo, t.colunas[0]].filter(Boolean).join(' · ')) || 'Tabela';
          const linhas = t.linhas.map((l) => ({ de: l.de, ate: l.ate, txt: l.cols.filter(Boolean).join(' — ') })).filter((l) => l.txt);
          if (linhas.length) lista.push({ id: uid(), nome: nome.slice(0, 120), dado: t.dado, campo: 'FLUXO DE VIDA', grupo: '', pag: p, linhas });
        }
      }
      if (lista.length) { novo.papeis[papel].lifepath = lista; nPp += lista.length; }
    }
    rel.push(`Lifepath dos Papéis: ${nPp} tabelas`);
    // atributos dos Ratos de Rua / Edgerunners (págs. 74 a 77 impressas): o título da tabela é o nome do Papel
    aviso('Lendo os atributos…');
    const offAt = await deslocamento(b, 74);
    const achou = new Set();
    for (let p = 74; p <= 77; p++) {
      for (const t of tabelasDaPagina(await itensDe(b, p + offAt))) {
        if (t.colunas.length !== 10) continue;
        const tt = norm(t.titulo), papel = PAPEIS.map(([x]) => x).find((x) => norm(x) === tt || (x === 'Mídia' && tt === 'media'));
        if (!papel || achou.has(papel)) continue;
        const linhas = t.linhas.map((l) => l.cols.join(' ')).filter((s) => numsAtr(s));
        if (linhas.length === 10) { novo.papeis[papel].atributos = linhas; achou.add(papel); }
      }
    }
    rel.push(`Atributos: ${achou.size} de ${PAPEIS.length} Papéis`);
    return { cfg: novo, rel };
  }

  // ---------- a roleta: uma fita de palavras que gira e para entre as linhas vermelhas ----------
  const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // itens: [{ n: '1', txt }]; devolve { el, girar(indice) → Promise, mostrar(indice) }
  function roleta(itens, rotulo) {
    const ALT = 34;
    const fita = document.createElement('div');
    fita.className = 'sk-rol-fita';
    const el = document.createElement('div');
    el.className = 'sk-rol';
    el.setAttribute('aria-hidden', 'true');
    el.append(fita);
    const item = (it) => { const d0 = document.createElement('div'); d0.className = 'sk-rol-i'; const b0 = document.createElement('b'); b0.textContent = it.n; const s0 = document.createElement('span'); s0.textContent = it.txt; d0.append(b0, s0); return d0; };
    let anim = null;
    // fita: o vizinho de cima, as voltas, até o sorteado e o vizinho de baixo; devolve a posição do sorteado
    function por(voltas, fim) {
      const lista = [itens[itens.length - 1]];
      for (let v = 0; v < voltas; v++) lista.push(...itens);
      lista.push(...itens.slice(0, fim + 1), itens[(fim + 1) % itens.length]);
      fita.replaceChildren(...lista.map(item));
      return 1 + voltas * itens.length + fim;
    }
    const y = (pos) => -(pos - 1) * ALT;
    function mostrar(i) { if (anim) anim.cancel(); const pos = por(0, i); fita.style.transform = `translateY(${y(pos)}px)`; el.dataset.on = '1'; }
    function girar(i) {
      if (anim) anim.cancel();
      if (!itens.length) return Promise.resolve();
      const voltas = Math.max(2, Math.ceil(24 / itens.length));
      const pos = por(voltas, i);
      el.dataset.on = '1';
      if (semMovimento()) { fita.style.transform = `translateY(${y(pos)}px)`; return Promise.resolve(); }
      fita.style.transform = `translateY(${y(pos)}px)`;
      anim = fita.animate([{ transform: `translateY(${y(1)}px)` }, { transform: `translateY(${y(pos)}px)` }],
        { duration: 1300 + Math.random() * 500, easing: 'cubic-bezier(.12,.62,.16,1)' });
      el.classList.add('girando');
      return anim.finished.catch(() => {}).then(() => { el.classList.remove('girando'); anim = null; });
    }
    if (rotulo) el.title = rotulo;
    return { el, girar, mostrar };
  }

  // ---------- perícias escritas pelo mestre → campos da ficha ----------
  // nomes do livro que não são iguais aos da ficha
  const SINONIMOS = {
    conversacao: 'oratoria', linguagem: 'idioma', lingua: 'idioma', 'disparo automatico': 'automatica', 'armas de uma mao': 'armas curtas',
    'armas de ombro': 'fuzil', cybertecnologia: 'cibertecnologia', 'esconder revelar objetos': 'ocultar revelar objeto', 'esconder revelar objeto': 'ocultar revelar objeto',
    'tecnologia eletronica seguranca': 'eletronica tec de seguranca', paramedico: 'medicamentos', 'resistir tortura drogas': 'resistencia a tortura drogas',
    ciencias: 'ciencia', 'tocar instrumentos': 'tocar instrumento', 'pesquisa bibliotecaria': 'pesquisa em biblioteca', 'tecnologia de armas': 'tecnologia de armas armeiro',
    'guarda roupa estilo': 'roupa e estilo', 'guarda roupa e estilo': 'roupa e estilo', tacticas: 'estrategia', taticas: 'estrategia',
    'linguagem de rua': 'idioma das ruas', 'sua casa': 'sua casa',
  };
  const PARE = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'em', 'com', 'uma', 'um', 'tec']);
  const raizes = (s) => norm(s).split(' ').filter((w) => w.length > 1 && !PARE.has(w)).map((w) => w.slice(0, 5));
  // "Especialista Local (Sua Casa) 4" → { nome: 'Especialista Local', det: 'Sua Casa', nivel: 4, x2 }
  function lerPericia(linha) {
    const m = /^(.*?\S)\s*[:·-]?\s+(\d{1,2})\s*$/.exec(linha.trim());
    if (!m) return { nome: linha.trim(), det: '', nivel: 0 };
    let det = '';
    const nome = m[1].replace(/\(([^)]*)\)/g, (_, x) => { if (!/^\s*x2\s*$/i.test(x) && !/escolh/i.test(x)) det = det || x.trim(); return ' '; }).replace(/\s+/g, ' ').trim();
    return { nome, det, nivel: +m[2] };
  }
  // acha a perícia da ficha: [campo do nível, nome, atributo, marca] da lista do criacao.js
  function acharPericia(todas, nome, det) {
    const n = norm(nome), alvo = SINONIMOS[n] || n, nd = norm(det);
    if (alvo === 'idioma' && (SINONIMOS[nd] === 'idioma das ruas' || /rua/.test(nd))) return todas.find((p) => p[0] === 'NVL SUB IDIOMA DAS RUAS');
    if (/especialista local/.test(alvo) && (/casa/.test(nd) || !nd)) return todas.find((p) => p[0] === 'NVL SUB SUA CASA');
    const exato = todas.find((p) => norm(p[1]) === alvo || norm(p[1].replace(/^Idioma: /, '')) === alvo);
    if (exato) return exato;
    const ra = raizes(alvo);
    let melhor = null, nota = 0;
    for (const p of todas) {
      const rb = raizes(p[1]), comum = ra.filter((w) => rb.includes(w)).length, s = comum / Math.max(ra.length, rb.length);
      if (s > nota) { nota = s; melhor = p; }
    }
    return nota >= 0.5 ? melhor : null;
  }

  // ---------- o editor do mestre ----------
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
  let aba = 'lifepath';
  // a caixa de mandar pra mesa (o mestre, numa sessão): as tabelas e as etapas vão juntas
  function caixaMesa(ctx, avisar) {
    const m = mesa();
    if (!(m && m.naSala() && m.mestre())) return null;
    const bt = (txt, fn, cls = '') => h('button', { type: 'button', class: 'sk-cria-bt mini ' + cls, onclick: fn }, h('span', { text: txt }));
    return h('div', { class: 'sk-cria-ed-mesa' },
      h('p', { text: daMesa() ? `A mesa "${m.nome()}" já usa tabelas e etapas suas. Mande de novo quando mudar alguma coisa.` : `Os players da mesa "${m.nome()}" só usam estas tabelas e etapas depois que você mandar.` }),
      h('div', { class: 'sk-cria-linha' },
        bt('Mandar pra mesa', async () => {
          try { await m.salvar({ dados: JSON.stringify(local) }); sujo = false; ctx.avisar('Tabelas e etapas mandadas pra mesa.'); ctx.repintar(); } catch { avisar('Não deu pra mandar. Tente de novo.'); }
        }, 'pri'),
        daMesa() ? bt('Trazer as da mesa', async () => { if (await confirmar('Trocar as tabelas e etapas deste aparelho pelas que estão na mesa?', 'Trocar')) { local = daMesa(); mudou(); ctx.repintar(); } }) : null));
  }
  // ctx: { repintar(), livro() → id do livro com PDF ou null, avisar(texto) }
  function editor(ctx) {
    const c = local;
    const msg = h('p', { class: 'sk-cria-ed-msg', role: 'status' });
    const avisar = (t) => { msg.textContent = t; };

    // barra: PDF, arquivo, mesa
    const bt = (txt, fn, cls = '') => h('button', { type: 'button', class: 'sk-cria-bt mini ' + cls, onclick: fn }, h('span', { text: txt }));
    const arq = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    arq.addEventListener('change', async () => {
      const f = arq.files[0]; arq.value = '';
      if (!f) return;
      try {
        const novo = limpar(JSON.parse(await f.text()));
        if (configurado(local) && !(await confirmar('Trocar as tabelas deste aparelho pelas do arquivo?', 'Trocar'))) return;
        local = novo; mudou(); ctx.repintar(); ctx.avisar('Tabelas carregadas do arquivo.');
      } catch { avisar('Esse arquivo não é de tabelas da Criação rápida.'); }
    });
    const barra = h('div', { class: 'sk-cria-linha' },
      bt('Ler do PDF', async () => {
        const b = ctx.livro();
        if (!b) { avisar('Adicione o PDF do Livro Básico na página 6 · Livros da ficha. Ele fica só no seu aparelho.'); return; }
        if (configurado(local) && !(await confirmar('Ler do PDF troca as tabelas de Lifepath e de atributos que o site achar. Perícias e equipamento ficam como estão. Continuar?', 'Ler'))) return;
        try {
          const { cfg, rel } = await lerDoPdf(b, avisar);
          local = cfg; mudou(); ctx.repintar();
          ctx.avisar(`Lido do PDF. ${rel.join(' · ')}. Confira as tabelas: a leitura pode trocar ou cortar uma palavra.`);
        } catch (e) { avisar('Não deu pra ler esse PDF' + (e && e.message === 'sem-pdf' ? ': ele não está neste aparelho.' : '.')); }
      }, 'pri'),
      bt('Salvar arquivo', () => {
        const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(local, null, 1)], { type: 'application/json' })), download: 'tabelas-criacao-cpr.json' });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }),
      bt('Abrir arquivo', () => arq.click()), arq,
      // as etapas do mestre (botão Configurar) ficam: elas não são tabelas
      bt('Apagar tudo', async () => { if (await confirmar('Apagar todas as tabelas deste aparelho? As etapas do Configurar ficam.', 'Apagar')) { local = { ...vazio(), etapas: local.etapas }; mudou(); ctx.repintar(); } }));
    const mesaBox = caixaMesa(ctx, avisar);

    // abas: Lifepath e cada Papel
    const abas = h('div', { class: 'sk-cria-ed-abas', role: 'tablist' }, [['lifepath', 'Lifepath'], ...PAPEIS.map(([p]) => [p, p])].map(([k, nome]) => h('button', {
      type: 'button', role: 'tab', class: 'sk-cria-ed-aba' + (aba === k ? ' on' : ''), 'aria-selected': aba === k ? 'true' : 'false',
      onclick: () => { aba = k; ctx.repintar(); },
    }, nome)));

    const cartao = (t, lista, opts = {}) => {
      const nome = h('input', { class: 'sk-cria-in mini nome', type: 'text', maxlength: 120, value: t.nome, 'aria-label': 'Nome da tabela' });
      nome.addEventListener('change', () => { t.nome = nome.value.trim(); mudou(); });
      const dado = h('select', { class: 'sk-cria-sel mini', 'aria-label': 'Dado' }, [4, 6, 8, 10, 12, 20, 100].map((n) => h('option', { value: String(n), selected: n === t.dado || null, text: `1d${n}` })));
      dado.addEventListener('change', () => { t.dado = +dado.value; mudou(); });
      let campo = null;
      if (opts.campo) {
        const ops = CAMPOS.some((x) => x[0] === t.campo) || !t.campo ? CAMPOS : [[t.campo, t.campo.replace('#', 'n')], ...CAMPOS];
        campo = h('select', { class: 'sk-cria-sel mini', 'aria-label': 'Campo da ficha' }, ops.map(([v, r]) => h('option', { value: v, selected: v === t.campo || null, text: r })));
        if (t.grupo) campo.disabled = true;
        campo.addEventListener('change', () => { t.campo = campo.value; mudou(); });
      }
      const area = h('textarea', { class: 'sk-cria-area', rows: Math.min(12, Math.max(4, t.linhas.length + 1)), spellcheck: 'false', 'aria-label': `Linhas da tabela ${t.nome}`, placeholder: '1 primeira linha\n2 segunda linha\n3-4 linha com faixa…' });
      area.value = linhasTxt(t);
      area.addEventListener('change', () => { t.linhas = lerLinhas(area.value); mudou(); info.textContent = infoDe(t); });
      const infoDe = (x) => (x.linhas.length ? `${x.linhas.length} linhas` : 'vazia');
      const info = h('small', { text: infoDe(t) });
      const tirar = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': `Apagar a tabela ${t.nome}`, title: 'Apagar a tabela', onclick: async () => {
        if (t.linhas.length && !(await confirmar(`Apagar a tabela "${t.nome}"?`, 'Apagar'))) return;
        lista.splice(lista.indexOf(t), 1); mudou(); ctx.repintar();
      } }, icone('lixeira'));
      return h('div', { class: 'sk-cria-ed-tab' },
        h('div', { class: 'sk-cria-linha' }, nome, dado, campo, info, t.grupo ? h('i', { class: 'sk-cria-tag', text: GRUPOS[t.grupo] }) : null, t.pag ? h('i', { class: 'sk-cria-tag', text: `pág. ${t.pag}` }) : null, tirar),
        area);
    };
    const nova = (lista, campo) => bt('+ Tabela', () => { lista.push({ id: uid(), nome: 'Nova tabela', dado: 10, campo, grupo: '', pag: null, linhas: [] }); mudou(); ctx.repintar(); });

    let conteudo;
    if (aba === 'lifepath') {
      conteudo = [
        h('p', { class: 'sk-cria-txt', text: 'Uma tabela por coluna do livro. Escreva uma linha por resultado, começando pelo número (ou pela faixa, como 3-4). Os Idiomas da região rolam junto com a Região cultural.' }),
        ...c.lifepath.map((t) => cartao(t, c.lifepath, { campo: true })), nova(c.lifepath, 'FLUXO DE VIDA')];
    } else {
      const p = c.papeis[aba];
      const atr = h('textarea', { class: 'sk-cria-area', rows: 11, spellcheck: 'false', 'aria-label': `Atributos do ${aba}`, placeholder: ATR_ROT.join(' ') + '\n7 6 6 5 6 8 7 7 3 8\n…' });
      atr.value = p.atributos.join('\n');
      const atrInfo = h('small');
      const conta = () => { const ok = p.atributos.filter(numsAtr).length; atrInfo.textContent = `${ok} de 10 linhas certas (10 números, na ordem ${ATR_ROT.join(' ')})`; };
      atr.addEventListener('change', () => { p.atributos = atr.value.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 10); mudou(); conta(); });
      conta();
      conteudo = [
        h('h4', { text: `Lifepath do ${aba}` }), h('p', { class: 'sk-cria-txt', text: 'Vão no Fluxo de Vida da ficha (uma linha por tabela).' }),
        ...p.lifepath.map((t) => cartao(t, p.lifepath, { campo: true })), nova(p.lifepath, 'FLUXO DE VIDA'),
        h('h4', { text: 'Atributos (Ratos de Rua e Edgerunners)' }),
        h('p', { class: 'sk-cria-txt', text: `Uma linha por resultado do 1d10, com os 10 atributos na ordem ${ATR_ROT.join(' ')}.` }), atrInfo, atr,
        ...EXTRAS.map(([k, nome, dica]) => {
          const a = h('textarea', { class: 'sk-cria-area', rows: k === 'pericias' ? 10 : 5, spellcheck: 'false', 'aria-label': `${nome} do ${aba}` });
          a.value = p[k];
          a.addEventListener('change', () => { p[k] = a.value; mudou(); });
          return [h('h4', { text: nome }), h('p', { class: 'sk-cria-txt', text: dica }), a];
        }).flat()];
    }
    return [
      h('h3', { tabindex: '-1', text: 'Tabelas da Criação rápida' }),
      h('p', { class: 'sk-cria-txt', text: 'Tudo o que a roleta sorteia sai daqui. O site não traz o texto do livro: leia do PDF que você carregou, cole ou digite. Fica salvo neste aparelho.' }),
      barra, msg, mesaBox, abas, ...conteudo];
  }

  window.__criacaoTab = {
    atual, origem, podeEditar, configurado, temLinhas, ladoMax, linhaDo, d, roleta, editor, lerDoPdf, limpar, vazio,
    numsAtr, listaTxt, lerPericia, acharPericia, GRUPOS, GRUPO_MAX, LP,
    sujo: () => sujo,
    // pro editor de etapas (criacao-etapas.js)
    local: () => local, mudou, caixaMesa, h, uid, lerLinhas, linhasTxt, bloco, ONDE, METODOS, BLOCOS, PAPEIS: PAPEIS.map(([p]) => p),
  };
})();
