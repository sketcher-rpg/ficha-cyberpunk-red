/* ================= Criação rápida: o editor do mestre (botão "Configurar") =================
   Nada vem pronto: o mestre monta a criação inteira aqui. Cada etapa vira um passo do guia, na ordem da lista, e
   junta blocos: texto, roleta (tabela com dado; dá pra ler a tabela do PDF carregado em Livros), escolha, texto
   livre, pontos pra dividir, valor fixo e página do livro. Cada bloco escreve num campo da ficha (qualquer um).
   Uma etapa pode valer só pra alguns Papéis: o que algum bloco escreve no campo PAPEL.
   Os dados ficam em criacao-dados.js (aparelho, arquivo .json, "Mandar pra mesa"); o guia (criacao.js) mostra e aplica. */
(function criacaoEtapas() {
  if (typeof SISTEMA === 'undefined' || SISTEMA.id !== 'cpr') return;
  const T = window.__criacaoDados;
  if (!T) return;
  const { h, uid } = T;

  // ---------- os campos da ficha (pra escolher onde cada bloco escreve) ----------
  const CAMPOS = [];
  if (typeof FIELDMAP !== 'undefined') {
    const vistos = new Set();
    for (const lista of Object.values(FIELDMAP)) for (const c of lista) {
      if (!c.k || vistos.has(c.k) || !['t', 'n', 'a'].includes(c.t)) continue;
      vistos.add(c.k); CAMPOS.push({ k: c.k, lab: c.lab && c.lab !== c.k ? c.lab : '', n: c.t === 'n' });
    }
  }
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  // o que a pessoa digitou → a chave do campo (aceita o nome mostrado também: CAR, BODY…)
  function acharCampo(txt) {
    const s = norm(txt);
    if (!s) return '';
    const c = CAMPOS.find((x) => norm(x.k) === s) || CAMPOS.find((x) => x.lab && norm(x.lab) === s);
    return c ? c.k : null;
  }
  const rotulo = (k) => { const c = CAMPOS.find((x) => x.k === k); return c && c.lab ? `${c.lab} (${k})` : k; };
  let lista = null;
  function listaCampos() {
    if (lista && document.body.contains(lista)) return lista;
    lista = h('datalist', { id: 'sk-cria-campos' }, CAMPOS.map((c) => h('option', { value: c.k, label: c.lab || null })));
    document.body.append(lista);
    return lista;
  }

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
  // botões de liga/desliga (jeitos de criar, Papéis): lista vazia = todos
  function chips(obj, k, ops, rot, ctx) {
    const todos = !obj[k].length;
    return h('div', { class: 'sk-cria-et-chips', role: 'group', 'aria-label': rot },
      h('button', { type: 'button', class: 'sk-cria-chip' + (todos ? ' on' : ''), 'aria-pressed': todos ? 'true' : 'false', onclick: () => { obj[k] = []; T.mudou(); ctx.repintar(); } }, 'Todos'),
      ops.map(([v, t]) => {
        const on = obj[k].includes(v);
        return h('button', { type: 'button', class: 'sk-cria-chip' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', onclick: () => {
          obj[k] = on ? obj[k].filter((x) => x !== v) : [...obj[k], v];
          if (obj[k].length === ops.length) obj[k] = [];
          T.mudou(); ctx.repintar();
        } }, t);
      }));
  }
  const mover = (arr, i, d, ctx) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; T.mudou(); ctx.repintar(); };
  const NOME_BLOCO = Object.fromEntries(T.BLOCOS);
  const DADOS = [4, 6, 8, 10, 12, 20, 100].map((n) => [n, `1d${n}`]);

  // ---------- cada tipo de bloco ----------
  function corpoBloco(b, ctx) {
    const rot = b.nome || NOME_BLOCO[b.tipo];
    switch (b.tipo) {
      case 'texto':
        return [h('p', { class: 'sk-cria-et-dica', text: 'Aparece na etapa como explicação.' }), entrada(b, 'txt', { area: true, rows: 3, max: 2000, rot: 'Texto' })];
      case 'roleta': {
        const area = h('textarea', { class: 'sk-cria-area', rows: Math.min(12, Math.max(4, b.linhas.length + 1)), spellcheck: 'false', 'aria-label': `Linhas da roleta ${rot}`, placeholder: '1 primeira linha\n2 segunda linha\n3-4 linha com faixa…' });
        area.value = T.linhasTxt(b);
        const info = h('small', { text: b.linhas.length ? `${b.linhas.length} linhas` : 'vazia' });
        area.addEventListener('change', () => { b.linhas = T.lerLinhas(area.value); T.mudou(); info.textContent = b.linhas.length ? `${b.linhas.length} linhas` : 'vazia'; });
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: 'Nome da roleta', rot: 'Nome da roleta' }), sel(b, 'dado', DADOS, 'Dado'), info),
          h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Vai pro campo' }), campoFicha(b, 'campo', rot, true)),
          lerDoPdf(b, ctx),
          h('p', { class: 'sk-cria-et-dica', text: 'Uma linha por resultado, começando pelo número (ou pela faixa, como 3-4). O player gira ou escolhe.' }), area];
      }
      case 'escolha':
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: 'Pergunta (ex.: Qual a sua gangue?)', rot: 'Pergunta da escolha' })),
          h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Vai pro campo' }), campoFicha(b, 'campo', rot, true)),
          h('p', { class: 'sk-cria-et-dica', text: 'Uma opção por linha; o player toca numa. Pra preencher mais campos junto: Solo | HABILIDADE DO PAPEL = Consciência de Combate | NIVEL = 4' }),
          (() => { const a = h('textarea', { class: 'sk-cria-area', rows: Math.min(10, Math.max(3, b.opcoes.length + 1)), spellcheck: 'false', 'aria-label': `Opções de ${rot}` }); a.value = b.opcoes.join('\n'); a.addEventListener('change', () => { b.opcoes = T.listaTxt(a.value).slice(0, 60); T.mudou(); }); return a; })()];
      case 'livre':
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: 'Pergunta (ex.: Quem te deve um favor?)', rot: 'Pergunta do texto livre' })),
          h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Vai pro campo' }), campoFicha(b, 'campo', rot, true)),
          h('div', { class: 'sk-cria-linha' }, entrada(b, 'dica', { cls: 'nome', max: 200, ph: 'Dica que aparece dentro da caixa (opcional)', rot: 'Dica do texto livre' }))];
      case 'pontos': {
        const itens = h('div', { class: 'sk-cria-et-itens' }, b.itens.map((it, i) => h('div', { class: 'sk-cria-linha' },
          campoFicha(it, 'campo', `Item ${i + 1}`, false),
          entrada(it, 'nome', { cls: 'curto', max: 60, ph: 'nome (opcional)', rot: `Item ${i + 1}: nome` }),
          sel(it, 'custo', [[1, 'custa 1'], [2, 'custa 2'], [3, 'custa 3']], `Item ${i + 1}: custo por ponto`),
          btIc('lixeira', `Tirar o item ${i + 1}`, () => { b.itens.splice(i, 1); T.mudou(); ctx.repintar(); }))));
        const n = (k, r, min, max) => h('label', { class: 'sk-cria-et-num' }, h('span', { text: r }), entrada(b, k, { type: 'number', cls: 'num', rot: `${rot}: ${r}`, min, maxN: max }));
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: 'Nome (ex.: Treino da gangue)', rot: 'Nome dos pontos' })),
          h('div', { class: 'sk-cria-linha' }, n('total', 'Pontos', 0, 999), n('min', 'Mínimo', 0, 99), n('max', 'Máximo', 0, 99),
            sel(b, 'modo', [['definir', 'O valor vai pro campo'], ['somar', 'Soma ao que o campo já tem']], `${rot}: como vai pra ficha`)),
          h('p', { class: 'sk-cria-et-dica', text: 'O player divide os pontos entre os campos abaixo, como nos atributos e perícias. Ex.: INT, REF, NVL 4 ATENÇÃO…' }),
          itens, bt('+ Campo', () => { b.itens.push({ campo: '', nome: '', custo: 1 }); T.mudou(); ctx.repintar(); })];
      }
      case 'valor':
        return [h('p', { class: 'sk-cria-et-dica', text: 'Vai pra ficha sem o player escolher (ex.: 200 no DINHEIRO, um item no EQUIPAMENTO 1).' }),
          h('div', { class: 'sk-cria-linha' }, campoFicha(b, 'campo', 'Valor', false),
            sel(b, 'modo', [['definir', 'troca por'], ['somar', 'soma / junta']], 'Como vai pra ficha'),
            entrada(b, 'valor', { cls: 'nome', max: 600, ph: 'valor', rot: 'Valor' }))];
      default:
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: 'Nome (ex.: Regras da gangue)', rot: 'Nome da página' }),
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
  function novoBloco(tipo) {
    const id = uid();
    return T.bloco({ texto: { tipo, id }, roleta: { tipo, id, nome: 'Nova roleta', dado: 10 }, escolha: { tipo, id }, livre: { tipo, id }, pontos: { tipo, id, total: 10, min: 0, max: 6, itens: [{ campo: '', nome: '', custo: 1 }] },
      valor: { tipo, id }, pagina: { tipo, id, pag: 1 } }[tipo]);
  }

  const abertas = new Set();
  // os Papéis possíveis: as opções das escolhas que vão pro campo PAPEL (e os que a etapa já tem)
  function papeisDe(todas, e) {
    const out = [];
    for (const x of todas) for (const b of x.blocos) if (b.tipo === 'escolha' && String(b.campo).replace(/\+$/, '') === 'PAPEL') for (const o of b.opcoes) out.push(o.split('|')[0].trim());
    return [...new Set([...out, ...e.papeis].filter(Boolean))];
  }
  function cartaoEtapa(e, i, todas, ctx) {
    const papeis = papeisDe(todas, e);
    const aberta = abertas.has(e.id);
    const det = h('details', { class: 'sk-cria-et', open: aberta || null });
    det.addEventListener('toggle', () => { if (det.open) abertas.add(e.id); else abertas.delete(e.id); });
    const resumo = h('summary', null, h('b', { text: `${i + 1}. ${e.nome || 'Etapa sem nome'}` }), h('small', { text: `${e.blocos.length} bloco(s)${e.papeis.length ? ' · só ' + e.papeis.join(', ') : ''}` }));
    const topo = h('div', { class: 'sk-cria-linha' },
      entrada(e, 'nome', { cls: 'nome', max: 60, ph: 'Nome da etapa (aparece na barra de passos)', rot: 'Nome da etapa' }, () => { resumo.firstChild.textContent = `${i + 1}. ${e.nome || 'Etapa sem nome'}`; }),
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
      corpoBloco(b, ctx)));
    const add = h('select', { class: 'sk-cria-sel mini', 'aria-label': 'Adicionar bloco' }, h('option', { value: '', text: '+ Bloco…' }), T.BLOCOS.map(([t, n]) => h('option', { value: t, text: n })));
    add.addEventListener('change', () => { if (!add.value) return; abertas.add(e.id); e.blocos.push(novoBloco(add.value)); T.mudou(); ctx.repintar(); });
    det.append(resumo, h('div', { class: 'sk-cria-et-corpo' },
      topo,
      h('p', { class: 'sk-cria-et-rot', text: 'Pra quais Papéis' }), papeis.length
        ? chips(e, 'papeis', papeis.map((p) => [p, p]), 'Pra quais Papéis', ctx)
        : h('p', { class: 'sk-cria-et-dica', text: 'Vale pra todos. Pra separar por Papel, crie uma escolha que vai pro campo PAPEL: as opções dela aparecem aqui.' }),
      h('p', { class: 'sk-cria-et-rot', text: 'Explicação (aparece no topo da etapa)' }), entrada(e, 'texto', { area: true, rows: 2, max: 2000, rot: 'Explicação da etapa' }),
      blocos, h('div', { class: 'sk-cria-linha' }, add)));
    return det;
  }

  // ctx: { repintar(), avisar(texto) }
  function editor(ctx) {
    const c = T.local(), msg = h('p', { class: 'sk-cria-ed-msg', role: 'status' });
    const avisar = (t) => { msg.textContent = t; };
    const nova = bt('+ Etapa', () => {
      const e = { id: uid(), nome: 'Nova etapa', texto: '', papeis: [], blocos: [] };
      c.etapas.push(e); abertas.add(e.id); T.mudou(); ctx.repintar();
    }, 'pri');
    // arquivo .json: levar pra outro aparelho ou guardar uma cópia
    const arq = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    arq.addEventListener('change', async () => {
      const f = arq.files[0]; arq.value = '';
      if (!f) return;
      let novo;
      try { novo = JSON.parse(await f.text()); } catch { avisar('Esse arquivo não é de uma criação.'); return; }
      if (c.etapas.length && !(await confirmar('Trocar a criação deste aparelho pela do arquivo?', 'Trocar'))) return;
      T.trocar(novo); ctx.repintar(); ctx.avisar('Criação carregada do arquivo.');
    });
    const salvar = bt('Salvar arquivo', () => {
      const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(T.local(), null, 1)], { type: 'application/json' })), download: 'criacao-cpr.json' });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    });
    return [
      h('h3', { tabindex: '-1', text: 'Montar a criação' }),
      h('p', { class: 'sk-cria-txt', text: 'Nada vem pronto. Cada etapa vira um passo pro player, na ordem desta lista; no fim, o passo Pronto confere e preenche a ficha. Cada etapa junta blocos: roleta, escolha, texto livre, pontos pra dividir, valor fixo, página do livro e texto. Cada bloco escreve num campo da ficha.' }),
      h('p', { class: 'sk-cria-txt', text: 'Fica salva neste aparelho. Dá pra levar num arquivo ou mandar pra mesa.' }),
      h('div', { class: 'sk-cria-linha' }, salvar, bt('Abrir arquivo', () => arq.click()), arq),
      msg, T.caixaMesa(ctx, avisar),
      c.etapas.length ? null : h('div', { class: 'sk-cria-fonte falta' }, h('p', { text: 'Nenhuma etapa ainda. Toque em + Etapa.' })),
      c.etapas.map((e, i) => cartaoEtapa(e, i, c.etapas, ctx)),
      h('div', { class: 'sk-cria-linha' }, nova)];
  }

  window.__criacaoEtapas = { editor, rotulo, acharCampo, campos: () => CAMPOS };
})();
