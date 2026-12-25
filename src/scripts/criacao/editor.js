/* ================= Criação rápida: o editor do mestre (o "Configurar"; abre pelo + dos passos) =================
   Nada vem pronto: o mestre monta a criação inteira aqui. Cada etapa vira um passo do guia, na ordem da lista, e
   junta blocos: texto, roleta (tabela com dado; dá pra ler a tabela do PDF carregado em Livros), escolha, texto
   livre, pontos pra dividir, valor fixo e página do livro. Cada bloco escreve num campo da ficha (qualquer um).
   Uma etapa pode aparecer só pra quem respondeu algo numa escolha de outra etapa (uma classe, uma origem…).
   Vale pra qualquer RPG: os campos vêm da ficha aberta e os exemplos das dicas são de temas sorteados.
   Duas abas: Etapas e Livro (uma página do PDF carregado em Livros, pra consultar enquanto monta).
   Os dados ficam em dados.js (aparelho, arquivo .json, "Mandar pra mesa"); o guia (guia.js) mostra e aplica. */
(function criacaoEtapas() {
  const T = window.__criacaoDados;
  if (!T) return;
  const { h, uid } = T;

  // ---------- os campos da ficha (pra escolher onde cada bloco escreve) ----------
  // os campos de texto e número da ficha montada (data-f), com o nome que a ficha mostra (aria-label)
  const CAMPOS = [];
  function campos() {
    if (CAMPOS.length) return CAMPOS;
    const vistos = new Set();
    for (const el of document.querySelectorAll('[data-f]')) {
      const k = el.dataset.f;
      if (!k || vistos.has(k) || el.type === 'checkbox' || el.type === 'file' || el.type === 'hidden') continue;
      const lab = el.getAttribute('aria-label') || '';
      vistos.add(k); CAMPOS.push({ k, lab: lab && lab !== k ? lab : '', n: el.type === 'number' });
    }
    return CAMPOS;
  }
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  // o que a pessoa digitou → a chave do campo (aceita o nome mostrado também: CAR, BODY…)
  function acharCampo(txt) {
    const s = norm(txt);
    if (!s) return '';
    const c = campos().find((x) => norm(x.k) === s) || campos().find((x) => x.lab && norm(x.lab) === s);
    return c ? c.k : null;
  }
  const rotulo = (k) => { const c = campos().find((x) => x.k === k); return c && c.lab ? `${c.lab} (${k})` : k; };
  let lista = null;
  function listaCampos() {
    if (lista && document.body.contains(lista)) return lista;
    lista = h('datalist', { id: 'sk-cria-campos' }, campos().map((c) => h('option', { value: c.k, label: c.lab || null })));
    document.body.append(lista);
    return lista;
  }

  // ---------- exemplos das dicas: um tema sorteado (sorteia de novo cada vez que o Configurar abre) ----------
  const TEMAS = [
    { tema: 'fantasia', etapa: 'Raça', pergunta: 'Qual a sua raça?', opcoes: ['Elfo', 'Anão', 'Humano'], extra: 'Visão no escuro', livre: 'Quem te ensinou a lutar?', pontos: 'Treino na guilda', roleta: ['Um dragão queimou a sua vila', 'Você achou um mapa antigo', 'Seu mestre sumiu sem aviso'], pagina: 'Raças', valor: 'Corda de 15 m' },
    { tema: 'terror', etapa: 'Trauma', pergunta: 'O que você viu naquela noite?', opcoes: ['Um vulto', 'Uma voz', 'Nada, e foi pior'], extra: 'Medo do escuro', livre: 'Quem ainda acredita em você?', pontos: 'Sangue-frio', roleta: ['Acorda sempre às 3h', 'Ouve o próprio nome no rádio', 'Não aparece em fotos'], pagina: 'Sanidade', valor: 'Lanterna' },
    { tema: 'faroeste', etapa: 'Passado', pergunta: 'Por que tem a cabeça a prêmio?', opcoes: ['Roubo de trem', 'Duelo', 'Engano da lei'], extra: 'Procurado em Tombstone', livre: 'Quem te deve um favor?', pontos: 'Anos na estrada', roleta: ['Um xerife te persegue', 'Ganhou um cavalo no pôquer', 'Tem uma mina no mapa'], pagina: 'Duelos', valor: 'Revólver com 6 balas' },
    { tema: 'espacial', etapa: 'Origem', pergunta: 'Onde você nasceu?', opcoes: ['Estação orbital', 'Colônia em Marte', 'Nave cargueira'], extra: 'Acostumado com gravidade zero', livre: 'Qual o nome da sua nave?', pontos: 'Treino da academia', roleta: ['Sobreviveu a um motim', 'Deve créditos a um sindicato', 'Achou um sinal alienígena'], pagina: 'Naves', valor: 'Traje espacial' },
    { tema: 'pós-apocalipse', etapa: 'Abrigo', pergunta: 'De onde você veio?', opcoes: ['Bunker', 'Caravana', 'Ruínas da cidade'], extra: 'Resistente à radiação', livre: 'O que você perdeu no fim do mundo?', pontos: 'Sobrevivência', roleta: ['Tem um cão fiel', 'Carrega um rádio quebrado', 'Conhece uma fonte limpa'], pagina: 'Mutações', valor: '3 latas de comida' },
    { tema: 'samurai', etapa: 'Clã', pergunta: 'A qual clã você serve?', opcoes: ['Clã do Dragão', 'Clã da Garça', 'Ronin, sem clã'], extra: 'Juramento de lealdade', livre: 'Quem foi o seu sensei?', pontos: 'Caminho da espada', roleta: ['Seu senhor foi traído', 'Herdou uma espada antiga', 'Tem uma dívida de honra'], pagina: 'Honra', valor: 'Katana' },
    { tema: 'super-heróis', etapa: 'Poder', pergunta: 'Como ganhou seus poderes?', opcoes: ['Acidente no laboratório', 'Nasceu assim', 'Tecnologia'], extra: 'Identidade secreta', livre: 'Quem sabe quem você é de verdade?', pontos: 'Treino com o mentor', roleta: ['Um vilão sabe seu nome', 'Seu traje foi um presente', 'Você salvou o prefeito'], pagina: 'Poderes', valor: 'Máscara' },
    { tema: 'cyberpunk', etapa: 'Gangue', pergunta: 'Qual a sua gangue?', opcoes: ['Valentinos', 'Maelstrom', 'Tyger Claws'], extra: 'Tatuagem da gangue', livre: 'Quem te deve um favor?', pontos: 'Treino da gangue', roleta: ['Um fixer te quer morto', 'Tem um chip roubado', 'Deve dinheiro pra um ripperdoc'], pagina: 'Gangues', valor: 'Agenda' },
  ];
  let ex = TEMAS[Math.floor(Math.random() * TEMAS.length)];
  function sortearTema() { const outros = TEMAS.filter((t) => t !== ex); ex = outros[Math.floor(Math.random() * outros.length)]; }

  // ---------- peças do editor ----------
  const bt = (txt, fn, cls = '') => h('button', { type: 'button', class: 'sk-cria-bt mini ' + cls, onclick: fn }, h('span', { text: txt }));
  const btIc = (ic, rot, fn, desligado, cls = '') => h('button', { type: 'button', class: 'sk-cria-st ' + cls, 'aria-label': rot, title: rot, disabled: desligado || null, onclick: fn }, icone(ic));
  // input que grava no change
  function entrada(obj, k, props = {}, depois) {
    const e = h(props.area ? 'textarea' : 'input', { class: props.area ? 'sk-cria-area' : 'sk-cria-in mini ' + (props.cls || ''), type: props.area ? null : props.type || 'text', maxlength: props.max || 120,
      placeholder: props.ph || null, 'aria-label': props.rot, rows: props.rows || null, spellcheck: props.area ? 'false' : null, min: props.min, max: props.maxN });
    e.value = obj[k] == null ? '' : String(obj[k]);
    e.addEventListener('change', () => { obj[k] = props.type === 'number' ? +e.value || 0 : e.value; T.mudou(); if (depois) depois(e); });
    return e;
  }
  // campo da ficha: digita ou escolhe na lista; avisa quando não existe
  function campoFicha(obj, k, rot, junta) {
    listaCampos();
    const soma = String(obj[k] || '').endsWith('+');
    const e = h('input', { class: 'sk-cria-in mini campo', type: 'text', list: 'sk-cria-campos', maxlength: 80, placeholder: 'campo da ficha', 'aria-label': `${rot}: campo da ficha` });
    e.value = String(obj[k] || '').replace(/\+$/, '');
    const aviso = h('small', { class: 'sk-cria-et-erro', role: 'status' });
    const cb = junta ? h('input', { type: 'checkbox', checked: soma || null, 'aria-label': `${rot}: juntar com o que já tem no campo` }) : null;
    const gravar = () => {
      const achado = acharCampo(e.value);
      aviso.textContent = achado === null ? 'Esse campo não existe na ficha.' : '';
      if (achado === null) return;
      if (achado) e.value = achado;
      obj[k] = achado ? achado + (cb && cb.checked ? '+' : '') : '';
      T.mudou();
    };
    e.addEventListener('change', gravar);
    if (cb) cb.addEventListener('change', gravar);
    return h('span', { class: 'sk-cria-et-campo' }, e, cb ? h('label', { class: 'sk-cria-et-junta' }, cb, h('span', { text: 'juntar' })) : null, aviso);
  }
  const sel = (obj, k, ops, rot, depois) => {
    const s = h('select', { class: 'sk-cria-sel mini', 'aria-label': rot }, ops.map(([v, t]) => h('option', { value: String(v), selected: String(obj[k]) === String(v) || null, text: t })));
    s.addEventListener('change', () => { obj[k] = typeof obj[k] === 'number' ? +s.value : s.value; T.mudou(); if (depois) depois(); });
    return s;
  };
  const mover = (arr, i, d, ctx) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; T.mudou(); ctx.repintar(); };
  const NOME_BLOCO = Object.fromEntries(T.BLOCOS);
  const DADOS = [4, 6, 8, 10, 12, 20, 100].map((n) => [n, `1d${n}`]);

  // ---------- cada tipo de bloco ----------
  function corpoBloco(b, ctx, todas) {
    const rot = b.nome || NOME_BLOCO[b.tipo];
    switch (b.tipo) {
      case 'porOpcao': {
        const escolhas = escolhasDe(todas, null), livro = b.livro = b.livro || { pag: 1, tab: 0, col: 0 };
        const es = h('select', { class: 'sk-cria-sel mini', 'aria-label': `${rot}: de qual escolha são as colunas` }, h('option', { value: '', text: 'De qual escolha?' }),
          escolhas.map((x) => h('option', { value: x.chave, selected: x.chave === b.escolha || null, text: x.nome })));
        es.addEventListener('change', () => { b.escolha = es.value; T.mudou(); });
        const destinos = SISTEMA.criacao && SISTEMA.criacao.porOpcao ? [['', 'O sistema decide'], ['pericias', 'Perícias'], ['armas', 'Armas e armaduras'], ['equipamento', 'Equipamento'], ['cyberware', 'Cyberware']] : null;
        const n = (obj, k, r, min, max) => h('label', { class: 'sk-cria-et-num' }, h('span', { text: r }), entrada(obj, k, { type: 'number', cls: 'num', rot: `${rot}: ${r}`, min, maxN: max }));
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: 'Nome (ex.: Equipamento do Papel)', rot: 'Nome da tabela' })),
          h('p', { class: 'sk-cria-et-dica', text: 'Uma tabela do livro com uma coluna pra cada opção de uma escolha (ex.: o equipamento de cada Papel). É lida do PDF de quem cria, na hora; vale a coluna da opção que ele marcou.' }),
          h('div', { class: 'sk-cria-linha' }, es,
            sel(b, 'modo', [['itens', 'Lista (o que tem "ou", marca)'], ['niveis', 'Nome e nível'], ['pontos', 'Pontos pra dividir']], `${rot}: o que é a tabela`, () => ctx.repintar()),
            destinos ? sel(b, 'destino', destinos, `${rot}: onde cai na ficha`) : null),
          h('div', { class: 'sk-cria-linha' }, n(livro, 'pag', 'Da página', 1, 9999), n(livro, 'ate', 'até a página', 0, 9999)),
          b.modo === 'pontos' ? h('div', { class: 'sk-cria-linha' }, n(b, 'total', 'Pontos', 0, 999), n(b, 'min', 'Mínimo', 0, 99), n(b, 'max', 'Máximo', 0, 99)) : null];
      }
      case 'texto':
        return [h('p', { class: 'sk-cria-et-dica', text: 'Aparece na etapa como explicação.' }), entrada(b, 'txt', { area: true, rows: 3, max: 2000, rot: 'Texto' })];
      case 'roleta': {
        const area = h('textarea', { class: 'sk-cria-area', rows: Math.min(12, Math.max(4, b.linhas.length + 1)), spellcheck: 'false', 'aria-label': `Linhas da roleta ${rot}`, placeholder: `1 ${ex.roleta[0]}\n2 ${ex.roleta[1]}\n3-4 ${ex.roleta[2]}` });
        area.value = T.linhasTxt(b);
        const info = h('small', { text: b.linhas.length ? `${b.linhas.length} linhas` : 'vazia' });
        area.addEventListener('change', () => { b.linhas = T.lerLinhas(area.value); T.mudou(); info.textContent = b.linhas.length ? `${b.linhas.length} linhas` : 'vazia'; });
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: 'Nome da roleta', rot: 'Nome da roleta' }), sel(b, 'dado', DADOS, 'Dado'), info),
          h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Vai pro campo' }), campoFicha(b, 'campo', rot, true)),
          lerDoPdf(b, ctx),
          h('p', { class: 'sk-cria-et-dica', text: 'Uma linha por resultado, começando pelo número (ou pela faixa, como 3-4). O player gira ou escolhe. Pra preencher mais campos com a linha: 1 texto | NOME DO CAMPO = valor' }), area];
      }
      case 'escolha':
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: `Pergunta (ex.: ${ex.pergunta})`, rot: 'Pergunta da escolha' })),
          h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Vai pro campo' }), campoFicha(b, 'campo', rot, true)),
          h('p', { class: 'sk-cria-et-dica', text: `Uma opção por linha; o player toca numa. Pra preencher mais campos junto: ${ex.opcoes[0]} | NOME DO CAMPO = ${ex.extra}` }),
          (() => { const a = h('textarea', { class: 'sk-cria-area', rows: Math.min(10, Math.max(3, b.opcoes.length + 1)), spellcheck: 'false', 'aria-label': `Opções de ${rot}` }); a.value = b.opcoes.join('\n'); a.placeholder = ex.opcoes.join('\n'); a.addEventListener('change', () => { b.opcoes = T.listaTxt(a.value).slice(0, 60); T.mudou(); }); return a; })()];
      case 'livre':
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: `Pergunta (ex.: ${ex.livre})`, rot: 'Pergunta do texto livre' })),
          h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Vai pro campo' }), campoFicha(b, 'campo', rot, true)),
          h('div', { class: 'sk-cria-linha' }, entrada(b, 'dica', { cls: 'nome', max: 200, ph: 'Dica que aparece dentro da caixa (opcional)', rot: 'Dica do texto livre' }))];
      case 'pontos': {
        const itens = h('div', { class: 'sk-cria-et-itens' }, b.itens.map((it, i) => h('div', { class: 'sk-cria-linha' },
          campoFicha(it, 'campo', `Item ${i + 1}`, false),
          entrada(it, 'nome', { cls: 'curto', max: 60, ph: 'nome (opcional)', rot: `Item ${i + 1}: nome` }),
          sel(it, 'custo', [[1, 'custa 1'], [2, 'custa 2'], [3, 'custa 3']], `Item ${i + 1}: custo por ponto`),
          minItem(it, i),
          btIc('lixeira', `Tirar o item ${i + 1}`, () => { b.itens.splice(i, 1); T.mudou(); ctx.repintar(); }))));
        const n = (k, r, min, max) => h('label', { class: 'sk-cria-et-num' }, h('span', { text: r }), entrada(b, k, { type: 'number', cls: 'num', rot: `${rot}: ${r}`, min, maxN: max }));
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: `Nome (ex.: ${ex.pontos})`, rot: 'Nome dos pontos' })),
          h('div', { class: 'sk-cria-linha' }, n('total', 'Pontos', 0, 999), n('min', 'Mínimo', 0, 99), n('max', 'Máximo', 0, 99),
            sel(b, 'modo', [['definir', 'O valor vai pro campo'], ['somar', 'Soma ao que o campo já tem']], `${rot}: como vai pra ficha`)),
          h('p', { class: 'sk-cria-et-dica', text: 'O player divide os pontos entre os campos abaixo (ex.: os atributos ou as perícias da ficha).' }),
          itens, bt('+ Campo', () => { b.itens.push({ campo: '', nome: '', custo: 1 }); T.mudou(); ctx.repintar(); })];
      }
      case 'valor':
        return [h('p', { class: 'sk-cria-et-dica', text: `Vai pra ficha sem o player escolher (ex.: "${ex.valor}" num campo de equipamento, ou um número somado no dinheiro).` }),
          h('div', { class: 'sk-cria-linha' }, campoFicha(b, 'campo', 'Valor', false),
            sel(b, 'modo', [['definir', 'troca por'], ['somar', 'soma / junta']], 'Como vai pra ficha'),
            entrada(b, 'valor', { cls: 'nome', max: 600, ph: 'valor', rot: 'Valor' }))];
      default:
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: `Nome (ex.: ${ex.pagina})`, rot: 'Nome da página' }),
          h('label', { class: 'sk-cria-et-num' }, h('span', { text: 'Página impressa' }), entrada(b, 'pag', { type: 'number', cls: 'num', rot: 'Página impressa do livro', min: 1, maxN: 9999 }))),
          h('p', { class: 'sk-cria-et-dica', text: 'Vira um botão "No livro de regras" que mostra a página do PDF carregado em Livros.' })];
    }
  }
  // roleta: tira a tabela de uma página do PDF que o mestre carregou em Livros (criacao-pdf.js acha as tabelas)
  function lerDoPdf(b, ctx) {
    const pag = h('input', { class: 'sk-cria-in mini num', type: 'number', min: 1, max: 9999, placeholder: 'pág.', 'aria-label': `${b.nome || 'Roleta'}: página impressa da tabela no livro` });
    const qual = h('select', { class: 'sk-cria-sel mini', hidden: true, 'aria-label': `${b.nome || 'Roleta'}: qual tabela da página` });
    const msg = h('small', { class: 'sk-cria-et-erro', role: 'status' });
    let achadas = [];
    const usar = (i) => {
      const a = achadas[i];
      b.linhas = a.linhas.slice(0, 100);
      if (a.dado) b.dado = a.dado;
      if (!b.nome || b.nome === 'Nova roleta') b.nome = a.nome.slice(0, 120);
      T.mudou(); ctx.repintar();
    };
    qual.addEventListener('change', () => { if (qual.value !== '') usar(+qual.value); });
    const ler = async () => {
      const livro = ctx.livro(), n = Math.round(+pag.value);
      if (!livro) { msg.textContent = 'Adicione o PDF do livro na página 6 · Livros. Ele fica só no seu aparelho.'; return; }
      if (!n) { msg.textContent = 'Diga a página impressa no livro.'; pag.focus(); return; }
      if (!window.__livroItensPag || typeof tabelasDaPagina !== 'function') { msg.textContent = 'O leitor de PDF não carregou.'; return; }
      msg.textContent = 'Lendo a página…';
      try {
        const cr = window.__criacaoRapida, p = cr ? await cr.paginaNoPdf(livro, n) : n;
        achadas = [];
        for (const t of tabelasDaPagina(await window.__livroItensPag(livro, p))) {
          const de = (k) => t.linhas.map((l) => ({ de: l.de, ate: l.ate, txt: k == null ? l.cols.filter(Boolean).join(' — ') : l.cols[k] || '' })).filter((l) => l.txt);
          if (t.colunas.length > 1) achadas.push({ nome: `${t.titulo || 'Tabela'} (todas as colunas)`, dado: t.dado, linhas: de(null) });
          t.colunas.forEach((c, k) => achadas.push({ nome: [t.titulo, c].filter(Boolean).join(' · ') || 'Tabela', dado: t.dado, linhas: de(k) }));
          // colunas com nome de campo da ficha (INT, REF…): cada linha preenche os campos dela
          const cs = t.colunas.map((c) => acharCampo(c));
          if (cs.filter(Boolean).length >= 2) {
            achadas.unshift({ nome: `${t.titulo || 'Tabela'} (cada coluna no seu campo)`, dado: t.dado, linhas: t.linhas.map((l) => ({ de: l.de, ate: l.ate,
              txt: [t.colunas.map((c, k) => `${c} ${l.cols[k] || ''}`.trim()).join(' · '), ...cs.map((c, k) => (c && l.cols[k] ? `${c} = ${l.cols[k]}` : '')).filter(Boolean)].join(' | ') })) });
          }
        }
        achadas = achadas.filter((a) => a.linhas.length);
        if (!achadas.length) { msg.textContent = 'Não achei tabela nessa página.'; qual.hidden = true; return; }
        msg.textContent = '';
        if (achadas.length === 1) { usar(0); return; }
        qual.replaceChildren(h('option', { value: '', text: `${achadas.length} achadas: qual?` }), ...achadas.map((a, i) => h('option', { value: String(i), text: `${a.nome} (${a.linhas.length} linhas)` })));
        qual.hidden = false; qual.focus();
      } catch { msg.textContent = 'Não deu pra ler essa página.'; }
    };
    return h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Do PDF' }), pag, bt('Ler a tabela', ler), qual, msg);
  }
  // mínimo só desse item (vazio = o mínimo do bloco)
  function minItem(it, i) {
    const e = h('input', { class: 'sk-cria-in mini num', type: 'number', min: 0, max: 99, placeholder: 'mín.', title: 'Mínimo só deste (vazio = o do bloco)', 'aria-label': `Item ${i + 1}: mínimo só dele`, value: it.min == null ? null : String(it.min) });
    e.addEventListener('change', () => { it.min = e.value === '' ? null : Math.max(0, Math.round(+e.value) || 0); T.mudou(); });
    return e;
  }
  function novoBloco(tipo) {
    const id = uid();
    return T.bloco({ texto: { tipo, id }, roleta: { tipo, id, nome: 'Nova roleta', dado: 10 }, escolha: { tipo, id }, livre: { tipo, id }, pontos: { tipo, id, total: 10, min: 0, max: 6, itens: [{ campo: '', nome: '', custo: 1 }] },
      valor: { tipo, id }, pagina: { tipo, id, pag: 1 }, porOpcao: { tipo, id, nome: 'Tabela do livro', modo: 'itens', livro: { pag: 1 } } }[tipo]);
  }

  const abertas = new Set();
  // a etapa aparece só pra quem respondeu algo numa escolha de outra etapa (um bloco: de qualquer escolha, menos ele)
  const escolhasDe = (todas, e, menos) => todas.filter((x) => x !== e).flatMap((x) => x.blocos.filter((b) => b.tipo === 'escolha' && b.opcoes.length && b !== menos)
    .map((b) => ({ chave: `${x.id}:${b.id}`, nome: `${x.nome || 'Etapa'}: ${b.nome || 'escolha'}`, opcoes: [...new Set(b.opcoes.map((o) => o.split('|')[0].trim()).filter(Boolean))] })));
  // condições do bloco: aparece só quando valem (ex.: "Por que saiu do grupo" só pra quem já esteve num grupo)
  function condicaoBloco(b, todas, ctx) {
    const escolhas = escolhasDe(todas, null, b);
    if (!escolhas.length) return null;
    if (!b.conds || !b.conds.length) return h('div', { class: 'sk-cria-linha' }, bt('+ Só se…', () => { b.conds = [{ bloco: escolhas[0].chave, valores: [] }]; T.mudou(); ctx.repintar(); }));
    return h('div', { class: 'sk-cria-bl-cond' }, h('p', { class: 'sk-cria-et-rot', text: 'Quando este bloco aparece' }), condicao(b, todas, ctx, escolhas));
  }
  // condições: a etapa só aparece quando todas valem (ex.: jeito = Edgerunners E Papel = Solo)
  function condicao(e, todas, ctx, deBloco) {
    const escolhas = deBloco || escolhasDe(todas, e);
    if (!escolhas.length) return h('p', { class: 'sk-cria-et-dica', text: 'Aparece sempre. Pra aparecer só pra quem escolheu algo (uma classe, uma origem…), crie numa outra etapa um bloco de escolha.' });
    const linha = (c, n) => {
      const atual = escolhas.find((x) => x.chave === c.bloco);
      const s = h('select', { class: 'sk-cria-sel mini', 'aria-label': `Condição ${n + 1}: qual escolha` },
        !atual ? h('option', { value: '', text: 'Escolha apagada' }) : null,
        escolhas.map((x) => h('option', { value: x.chave, selected: (atual && atual.chave === x.chave) || null, text: `Só se: ${x.nome}` })));
      s.addEventListener('change', () => { c.bloco = s.value; c.valores = []; T.mudou(); ctx.repintar(); });
      return h('div', { class: 'sk-cria-et-cond' },
        h('div', { class: 'sk-cria-linha' }, n ? h('span', { text: 'e' }) : null, s, btIc('lixeira', `Tirar a condição ${n + 1}`, () => { e.conds.splice(n, 1); T.mudou(); ctx.repintar(); })),
        atual ? h('div', { class: 'sk-cria-et-chips', role: 'group', 'aria-label': `Condição ${n + 1}: pra quais respostas` }, atual.opcoes.map((o) => {
          const on = c.valores.includes(o);
          return h('button', { type: 'button', class: 'sk-cria-chip' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false',
            onclick: () => { c.valores = on ? c.valores.filter((v) => v !== o) : [...c.valores, o]; T.mudou(); ctx.repintar(); } }, o);
        })) : null,
        atual && !c.valores.length ? h('p', { class: 'sk-cria-et-dica', text: 'Marque pra quais respostas ela aparece (nenhuma marcada = não conta).' }) : null);
    };
    return [e.conds.length ? null : h('p', { class: 'sk-cria-et-dica', text: 'Aparece sempre.' }),
      e.conds.map(linha),
      e.conds.length < 4 ? h('div', { class: 'sk-cria-linha' }, bt(e.conds.length ? '+ E outra condição' : '+ Só se…', () => { e.conds.push({ bloco: escolhas[0].chave, valores: [] }); T.mudou(); ctx.repintar(); })) : null];
  }
  function cartaoEtapa(e, i, todas, ctx) {
    const aberta = abertas.has(e.id);
    const det = h('details', { class: 'sk-cria-et', open: aberta || null });
    det.addEventListener('toggle', () => { if (det.open) abertas.add(e.id); else abertas.delete(e.id); });
    const resumo = h('summary', null, h('b', { text: `${i + 1}. ${e.nome || 'Etapa sem nome'}` }), h('small', { text: `${e.blocos.length} bloco(s)${e.conds.some((c) => c.valores.length) ? ' · só se ' + e.conds.filter((c) => c.valores.length).map((c) => c.valores.join('/')).join(' e ') : ''}` }));
    const topo = h('div', { class: 'sk-cria-linha' },
      entrada(e, 'nome', { cls: 'nome', max: 60, ph: `Nome da etapa (ex.: ${ex.etapa})`, rot: 'Nome da etapa' }, () => { resumo.firstChild.textContent = `${i + 1}. ${e.nome || 'Etapa sem nome'}`; }),
      btIc('seta-baixo', 'Subir a etapa', () => mover(todas, i, -1, ctx), i === 0, 'cima'),
      btIc('seta-baixo', 'Descer a etapa', () => mover(todas, i, 1, ctx), i === todas.length - 1),
      btIc('lixeira', 'Apagar a etapa', async () => {
        if (e.blocos.length && !(await confirmar(`Apagar a etapa "${e.nome || 'sem nome'}" e os blocos dela?`, 'Apagar'))) return;
        todas.splice(i, 1); T.mudou(); ctx.repintar();
      }));
    const blocos = e.blocos.map((b, j) => h('section', { class: 'sk-cria-bl' },
      h('div', { class: 'sk-cria-bl-topo' }, h('i', { class: 'sk-cria-tag', text: NOME_BLOCO[b.tipo] }),
        btIc('seta-baixo', `Subir o bloco ${j + 1}`, () => mover(e.blocos, j, -1, ctx), j === 0, 'cima'),
        btIc('seta-baixo', `Descer o bloco ${j + 1}`, () => mover(e.blocos, j, 1, ctx), j === e.blocos.length - 1),
        btIc('lixeira', `Apagar o bloco ${j + 1}`, () => { e.blocos.splice(j, 1); T.mudou(); ctx.repintar(); })),
      corpoBloco(b, ctx, todas), condicaoBloco(b, todas, ctx)));
    const add = h('select', { class: 'sk-cria-sel mini', 'aria-label': 'Adicionar bloco' }, h('option', { value: '', text: '+ Bloco…' }), T.BLOCOS.map(([t, n]) => h('option', { value: t, text: n })));
    add.addEventListener('change', () => { if (!add.value) return; abertas.add(e.id); e.blocos.push(novoBloco(add.value)); T.mudou(); ctx.repintar(); });
    det.append(resumo, h('div', { class: 'sk-cria-et-corpo' },
      topo,
      h('p', { class: 'sk-cria-et-rot', text: 'Quando aparece' }), condicao(e, todas, ctx),
      h('p', { class: 'sk-cria-et-rot', text: 'Explicação (aparece no topo da etapa)' }), entrada(e, 'texto', { area: true, rows: 2, max: 2000, rot: 'Explicação da etapa' }),
      blocos, h('div', { class: 'sk-cria-linha' }, add)));
    return det;
  }

  // ctx: { repintar(), avisar(texto) }
  // aba Livro: qualquer página do PDF carregado em Livros, pra consultar enquanto monta
  let aba = 'etapas', ultimaPag = 0;
  function abaLivro(ctx) {
    const box = h('div', { class: 'sk-cria-livro', 'aria-live': 'polite' });
    const pag = h('input', { class: 'sk-cria-in mini num', type: 'number', min: 1, max: 9999, placeholder: 'pág.', 'aria-label': 'Página impressa no livro', value: ultimaPag || null });
    const ver = () => { const n = Math.round(+pag.value); if (!n) { pag.focus(); return; } ultimaPag = n; ctx.verLivro(box, n); };
    pag.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ver(); });
    if (ultimaPag) setTimeout(() => ctx.verLivro(box, ultimaPag));
    return [h('p', { class: 'sk-cria-txt', text: 'Veja qualquer página do livro enquanto monta as etapas. O PDF vem da página 6 · Livros e fica só no seu aparelho.' }),
      h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Página' }), pag, bt('Ver', ver, 'pri')), box];
  }
  function editor(ctx) {
    const abas = h('div', { class: 'sk-cria-ed-abas', role: 'tablist', 'aria-label': 'Configurar' }, [['etapas', 'Etapas'], ['livro', 'Livro']].map(([k, n]) =>
      h('button', { type: 'button', role: 'tab', class: 'sk-cria-bt mini sk-cria-tabs' + (aba === k ? ' on' : ''), 'aria-selected': aba === k ? 'true' : 'false', onclick: () => { aba = k; ctx.repintar(); } }, h('span', { text: n }))));
    const topo = h('h3', { tabindex: '-1', text: 'Montar a criação' });
    if (aba === 'livro') return [topo, abas, abaLivro(ctx)];
    const c = T.local(), msg = h('p', { class: 'sk-cria-ed-msg', role: 'status' });
    const avisar = (t) => { msg.textContent = t; };
    const nova = bt('+ Etapa', () => {
      const e = { id: uid(), nome: 'Nova etapa', texto: '', conds: [], blocos: [] };
      c.etapas.push(e); abertas.add(e.id); T.mudou(); ctx.repintar();
    }, 'pri');
    // arquivo .json: levar pra outro aparelho ou guardar uma cópia
    const arq = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    arq.addEventListener('change', async () => {
      const f = arq.files[0]; arq.value = '';
      if (!f) return;
      let novo;
      try { novo = T.deArquivo(JSON.parse(await f.text())); } catch { novo = null; }
      if (!novo) { avisar('Esse arquivo não é de uma criação, ou está sem nenhuma etapa. Nada mudou.'); return; }
      if (c.etapas.length && !(await confirmar('Trocar a criação deste aparelho pela do arquivo?', 'Trocar'))) return;
      T.trocar(novo); ctx.repintar(); ctx.avisar('Criação carregada do arquivo.');
    });
    const salvar = bt('Salvar arquivo', () => {
      const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(T.local(), null, 1)], { type: 'application/json' })), download: `criacao-${SISTEMA.id}.json` });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    });
    return [
      topo, abas,
      h('p', { class: 'sk-cria-txt', text: 'Nada vem pronto. Cada etapa vira um passo pro player, na ordem desta lista; no fim, o passo Pronto confere e preenche a ficha. Cada etapa junta blocos: roleta, escolha, texto livre, pontos pra dividir, valor fixo, página do livro e texto. Cada bloco escreve num campo da ficha.' }),
      h('p', { class: 'sk-cria-txt', text: 'Fica salva neste aparelho. Dá pra levar num arquivo ou mandar pra mesa.' }),
      h('p', { class: 'sk-cria-et-dica sk-cria-tema' }, `Exemplos das dicas: tema ${ex.tema}. `, h('button', { type: 'button', class: 'sk-cria-link', onclick: () => { sortearTema(); ctx.repintar(); } }, 'Sortear outro tema')),
      h('div', { class: 'sk-cria-linha' }, salvar, bt('Abrir arquivo', () => arq.click()), arq,
        T.faltando() ? bt('Trazer a criação pronta', () => { if (T.repor()) { ctx.repintar(); ctx.avisar('As etapas prontas voltaram. As suas continuam na lista.'); } else avisar('Não coube: passa do limite de etapas. Apague alguma antes.'); }) : null),
      msg, T.caixaMesa(ctx, avisar),
      c.etapas.length ? null : h('div', { class: 'sk-cria-fonte falta' }, h('p', { text: 'Nenhuma etapa ainda. Toque em + Etapa.' })),
      c.etapas.map((e, i) => cartaoEtapa(e, i, c.etapas, ctx)),
      h('div', { class: 'sk-cria-linha' }, nova)];
  }

  // abrir(id): a etapa já vem aberta no Configurar (o + dos passos, no guia)
  window.__criacaoEtapas = { editor, rotulo, acharCampo, campos, sortearTema, tema: () => ex.tema, abrir: (id) => { abertas.add(id); aba = 'etapas'; } };
})();
