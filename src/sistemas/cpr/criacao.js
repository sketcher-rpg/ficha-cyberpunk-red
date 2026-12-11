/* ================= Criação rápida (Cyberpunk RED): Pacote Completo (Calculado) =================
   Guia em 6 passos (Papel, Lifepath, Atributos, Perícias, Compras, Pronto) aberto pelo grupo "Criação rápida" do
   menu ☰. O site faz as contas e confere os limites do método Calculado (pontos de atributo, 86 de perícia, perícia
   x2 custa dobrado, básicas no mínimo 2, atributos derivados) e mostra a página do livro de cada passo, tirada do
   PDF que a pessoa carregou em Livros. Nada das tabelas do livro fica no site: só os nomes que estão na ficha
   oficial e os números de regra. No fim, "Preencher a ficha" grava tudo de uma vez (pergunta antes de trocar o
   que já estava preenchido). */
(function criacaoRapida() {
  const grupo = $('#menu [data-fold="fold-criacao"]'), corpoMenu = $('#fold-criacao');
  if (!grupo) return;
  if (SISTEMA.id !== 'cpr') { grupo.hidden = true; corpoMenu.hidden = true; return; }

  // ---------- regras e nomes (página impressa do livro de regras em cada referência) ----------
  const ATRS = [['INT', 'INT'], ['REF', 'REF'], ['DES', 'DES'], ['TEC', 'TEC'], ['COOL', 'CAR'], ['FVO', 'VON'], ['SOR', 'SOR'], ['MOV', 'MOV'], ['TCO', 'BODY'], ['EMP', 'EMP']];
  const ROT = Object.fromEntries(ATRS);
  const NIVEIS = [[50, 'Coadjuvante'], [62, 'Iniciante (padrão)'], [70, 'Coadjuvante maior'], [75, 'Herói menor'], [80, 'Herói maior']];
  const ATR_MIN = 2, ATR_MAX = 8, PER_PONTOS = 86, PER_MAX = 6, PER_BASICA = 2, PAPEL_NIVEL = 4, LINGUA_NIVEL = 4;
  const DINHEIRO = 2550, MODA = 800;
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
  const ehBasica = (p) => p[3] === 'b', custoDe = (p) => (p[3] === 'x2' ? 2 : 1), nomeDe = (p) => (p[3] && p[3].startsWith('n:') ? p[3].slice(2) : null);
  const PASSOS = ['Papel', 'Lifepath', 'Atributos', 'Perícias', 'Compras', 'Pronto'];

  // ---------- estado (fica guardado enquanto a página está aberta: fechar e abrir continua de onde parou) ----------
  let est;
  function zerar() {
    est = { passo: 0, nome: '', papel: null, lingua: '', pool: 62, atr: {}, per: {}, nomes: {}, dinheiro: true };
    for (const [k] of ATRS) est.atr[k] = 6;
    for (const p of TODAS) if (ehBasica(p)) est.per[p[0]] = PER_BASICA;
  }
  zerar();
  const atrUsados = () => ATRS.reduce((s, [k]) => s + est.atr[k], 0);
  const perUsados = () => TODAS.reduce((s, p) => (p[3] === 'lingua' ? s : s + (est.per[p[0]] || 0) * custoDe(p)), 0);
  function derivados() {
    const pv = 10 + 5 * Math.ceil((est.atr.TCO + est.atr.FVO) / 2);
    return { pv, ferido: Math.ceil(pv / 2), morte: est.atr.TCO, hum: est.atr.EMP * 10 };
  }

  // ---------- DOM ----------
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
    return e;
  }
  let raiz = null, corpo = null, passosNav = null, btVoltar = null, btSeguir = null, livroBox = null, volta = null;

  function montar() {
    raiz = h('div', { class: 'sk-cria', id: 'sk-cria', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sk-cria-tit', hidden: true });
    passosNav = h('ol', { class: 'sk-cria-passos' });
    corpo = h('div', { class: 'sk-cria-corpo' });
    btVoltar = h('button', { type: 'button', class: 'sk-cria-bt', onclick: () => ir(est.passo - 1) }, icone('anterior'), h('span', { text: 'Voltar' }));
    btSeguir = h('button', { type: 'button', class: 'sk-cria-bt pri', onclick: () => (est.passo === PASSOS.length - 1 ? aplicar() : ir(est.passo + 1)) });
    raiz.append(h('div', { class: 'sk-cria-folha' },
      h('div', { class: 'sk-cria-topo' },
        h('h2', { id: 'sk-cria-tit' }, h('small', { text: 'Criação rápida' }), 'Pacote Completo'),
        h('button', { type: 'button', class: 'sk-cria-x', 'aria-label': 'Fechar a criação rápida', title: 'Fechar', onclick: () => fechar() }, icone('fechar'))),
      passosNav, corpo,
      h('div', { class: 'sk-cria-rodape' }, btVoltar, btSeguir)));
    document.body.append(raiz);
    volta = h('button', { type: 'button', class: 'sk-cria-volta', hidden: true, onclick: () => abrir() }, icone('anterior'), h('span', { text: 'Voltar pra criação' }));
    document.body.append(volta);
    aoEsc(45, () => { if (!raiz || raiz.hidden) return false; fechar(); return true; });
  }

  function abrir() {
    if (!raiz) montar();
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
  function ir(n) { est.passo = Math.max(0, Math.min(PASSOS.length - 1, n)); pintar(); corpo.scrollTop = 0; const t = corpo.querySelector('h3'); if (t) t.focus(); }

  // ---------- os passos ----------
  function pintar() {
    passosNav.replaceChildren(...PASSOS.map((n, i) => h('li', { class: i === est.passo ? 'on' : i < est.passo ? 'feito' : null },
      h('button', { type: 'button', 'aria-current': i === est.passo ? 'step' : null, disabled: (i > 0 && !est.papel) || null, onclick: () => ir(i) }, h('b', { text: String(i + 1) }), h('span', { text: n })))));
    livroBox = null;
    corpo.replaceChildren(...[passoPapel, passoLifepath, passoAtributos, passoPericias, passoCompras, passoPronto][est.passo]());
    btVoltar.disabled = est.passo === 0;
    const fim = est.passo === PASSOS.length - 1;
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

  function passoPapel() {
    const nome = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 60, placeholder: 'Nome do personagem (dá pra deixar pra depois)', 'aria-label': 'Nome do personagem', value: est.nome });
    nome.addEventListener('input', () => { est.nome = nome.value; });
    const grade = h('div', { class: 'sk-cria-papeis', role: 'radiogroup', 'aria-label': 'Papel' }, PAPEIS.map(([p, hab]) => h('button', {
      type: 'button', role: 'radio', class: 'sk-cria-papel' + (est.papel === p ? ' on' : ''), 'aria-checked': est.papel === p ? 'true' : 'false',
      onclick: () => { est.papel = p; pintar(); requestAnimationFrame(() => { const b = corpo.querySelector('.sk-cria-papel.on'); if (b) b.focus(); }); },
    }, h('b', { text: p }), h('small', { text: hab }))));
    return [...titulo('Escolha o Papel', `O Papel é a profissão do personagem em Night City. A habilidade do Papel começa no nível ${PAPEL_NIVEL}.`),
      nome, grade, noLivro([['Os Papéis', 29]])];
  }

  function passoLifepath() {
    const pp = PAPEIS.find(([p]) => p === est.papel);
    const lingua = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 40, placeholder: 'Ex.: Inglês, Japonês, Espanhol…', 'aria-label': 'Língua da sua origem cultural', value: est.lingua });
    lingua.addEventListener('input', () => { est.lingua = lingua.value; });
    return [...titulo('Lifepath', 'Role (ou escolha) a história do personagem no livro: origem, personalidade, família, amigos, amores e inimigos. Ela vai nos campos da página 2 da ficha.'),
      h('label', { class: 'sk-cria-campo' }, h('span', { text: `Língua da sua origem cultural (entra como Idioma no nível ${LINGUA_NIVEL}, de graça)` }), lingua),
      noLivro([['Lifepath', 43], ...(pp ? [[`Lifepath de ${pp[0]}`, pp[2]]] : [])])];
  }

  function stepper(valor, min, max, podeMais, mudar, rotulo) {
    const v = h('output', { class: 'sk-cria-v', text: String(valor) });
    const menos = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': `Diminuir ${rotulo}`, disabled: valor <= min || null, onclick: () => mudar(-1) }, icone('menos'));
    const mais = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': `Aumentar ${rotulo}`, disabled: valor >= max || !podeMais || null, onclick: () => mudar(1) }, icone('mais'));
    return h('span', { class: 'sk-cria-stepper' }, menos, v, mais);
  }
  // repinta o passo mantendo o foco no mesmo botão (os botões de + e − são refeitos)
  function repintarFoco(sel) {
    const ativo = document.activeElement, rot = ativo && ativo.getAttribute('aria-label');
    pintar();
    const alvo = rot && corpo.querySelector(`${sel}[aria-label="${CSS.escape(rot)}"]`);
    if (alvo && !alvo.disabled) { alvo.focus(); return; }
    // chegou no limite: o foco vai pro botão do outro lado (o de diminuir, se não dá mais pra aumentar)
    const oposto = rot && (rot.startsWith('Aumentar') ? rot.replace(/^Aumentar/, 'Diminuir') : rot.replace(/^Diminuir/, 'Aumentar'));
    const outro = oposto && corpo.querySelector(`${sel}[aria-label="${CSS.escape(oposto)}"]`);
    if (outro) outro.focus();
  }

  function passoAtributos() {
    const usados = atrUsados(), sobra = est.pool - usados, d = derivados();
    const nivel = h('select', { class: 'sk-cria-sel', 'aria-label': 'Pontos de atributo (o mestre decide)' }, NIVEIS.map(([n, nome]) => h('option', { value: String(n), selected: n === est.pool || null, text: `${n} pontos · ${nome}` })));
    nivel.addEventListener('change', () => { est.pool = +nivel.value; pintar(); });
    const lista = h('div', { class: 'sk-cria-atrs' }, ATRS.map(([k, rot]) => h('div', { class: 'sk-cria-atr' },
      h('b', { text: rot }),
      stepper(est.atr[k], ATR_MIN, ATR_MAX, sobra > 0, (dd) => { est.atr[k] = Math.max(ATR_MIN, Math.min(ATR_MAX, est.atr[k] + dd)); repintarFoco('.sk-cria-st'); }, rot))));
    return [...titulo('Atributos', `Divida os pontos entre os 10 atributos. Cada um fica entre ${ATR_MIN} e ${ATR_MAX}.`),
      h('div', { class: 'sk-cria-linha' }, nivel, h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: () => { const base = Math.max(ATR_MIN, Math.min(ATR_MAX, Math.floor(est.pool / ATRS.length))); for (const [k] of ATRS) est.atr[k] = base; pintar(); } }, h('span', { text: 'Igual em todos' }))),
      contador(usados, est.pool, 'pontos de atributo'),
      lista,
      h('div', { class: 'sk-cria-deriv', 'aria-label': 'Calculados a partir dos atributos' },
        deriv('Pontos de Vida', d.pv, '10 + 5 × (BODY + VON) ÷ 2, arredondado pra cima'), deriv('Gravemente Ferido', d.ferido, 'metade dos Pontos de Vida'),
        deriv('Resistência à Morte', d.morte, 'igual ao BODY'), deriv('Humanidade', d.hum, 'EMP × 10')),
      noLivro([['O que é cada atributo', 72], ['Pacote Completo', 78], ['Atributos derivados', 79]])];
  }
  const deriv = (nome, v, como) => h('div', { class: 'sk-cria-d', title: como }, h('small', { text: nome }), h('b', { text: String(v) }), h('span', { text: como }));
  function contador(usados, total, oque) {
    const sobra = total - usados;
    return h('p', { class: 'sk-cria-cont' + (sobra < 0 ? ' passou' : sobra === 0 ? ' certo' : ''), role: 'status' },
      h('b', { text: `${usados} de ${total}` }), ` ${oque} · `, h('span', { text: sobra === 0 ? 'todos usados' : sobra > 0 ? `faltam ${sobra}` : `passou ${-sobra}` }));
  }

  function passoPericias() {
    const usados = perUsados(), sobra = PER_PONTOS - usados;
    const grupos = PERICIAS.map(([cat, lista]) => h('section', { class: 'sk-cria-cat' }, h('h4', { text: cat }), lista.map((p) => {
      const [k, nome, atr, marca] = p, campoNome = nomeDe(p);
      if (marca === 'lingua') {
        return h('div', { class: 'sk-cria-per fixa' }, h('span', { class: 'sk-cria-pn' }, `Idioma: ${est.lingua || 'língua de origem'}`, h('i', { text: 'de graça, do Lifepath' })),
          h('span', { class: 'sk-cria-base', text: `${ROT[atr]} ${est.atr[atr]} + ${LINGUA_NIVEL} = ${est.atr[atr] + LINGUA_NIVEL}` }), h('span', { class: 'sk-cria-stepper' }, h('output', { class: 'sk-cria-v', text: String(LINGUA_NIVEL) })));
      }
      const nv = est.per[k] || 0, min = ehBasica(p) ? PER_BASICA : 0, custo = custoDe(p);
      let entrada = null;
      if (campoNome) {
        entrada = h('input', { class: 'sk-cria-in mini', type: 'text', maxlength: 30, placeholder: 'qual?', 'aria-label': `${nome}: qual`, value: est.nomes[campoNome] || '' });
        entrada.addEventListener('input', () => { est.nomes[campoNome] = entrada.value; });
      }
      const rot = campoNome ? `${nome} (${campoNome.slice(-1)})` : nome;
      return h('div', { class: 'sk-cria-per' + (nv ? ' tem' : '') },
        h('span', { class: 'sk-cria-pn' }, nome, entrada, ehBasica(p) ? h('i', { class: 'bas', text: 'básica' }) : null, custo === 2 ? h('i', { class: 'x2', text: 'x2' }) : null),
        h('span', { class: 'sk-cria-base', text: nv ? `${ROT[atr]} ${est.atr[atr]} + ${nv} = ${est.atr[atr] + nv}` : ROT[atr] }),
        stepper(nv, min, PER_MAX, sobra >= custo, (dd) => { est.per[k] = Math.max(min, Math.min(PER_MAX, nv + dd)); repintarFoco('.sk-cria-st'); }, rot));
    })));
    return [...titulo('Perícias', `Você tem ${PER_PONTOS} pontos. Cada nível custa 1 ponto (as marcadas x2 custam 2). As 13 básicas começam no nível ${PER_BASICA}, que é o mínimo delas; nenhuma passa de ${PER_MAX}.`),
      h('div', { class: 'sk-cria-fixo' }, contador(usados, PER_PONTOS, 'pontos de perícia')),
      ...grupos, noLivro([['Lista de perícias', 81], ['Perícias no Pacote Completo', 90]])];
  }

  function passoCompras() {
    const din = h('input', { type: 'checkbox', checked: est.dinheiro || null });
    din.addEventListener('change', () => { est.dinheiro = din.checked; });
    return [...titulo('Compras', 'No Pacote Completo você compra tudo com dinheiro, na lista do livro, e anota na ficha.'),
      h('div', { class: 'sk-cria-grana' },
        h('div', null, h('b', { text: `${DINHEIRO.toLocaleString('pt-BR')} eb` }), h('span', { text: 'pra armas, armadura, equipamento e cyberware. O que sobrar fica com você.' })),
        h('div', null, h('b', { text: `${MODA} eb` }), h('span', { text: 'só pra roupas e fashionware. O que não gastar desses some.' }))),
      h('ul', { class: 'sk-cria-dicas' },
        h('li', { text: 'Cada cyberware custa Humanidade: a cada 10 pontos perdidos, a EMP cai 1.' }),
        h('li', { text: 'Deixe dinheiro pro cyberware: ele vem por último no livro, mas sai do mesmo dinheiro.' })),
      h('label', { class: 'sk-cria-check' }, din, h('span', { text: `Pôr ${DINHEIRO.toLocaleString('pt-BR')} eb no campo Dinheiro da ficha (você desconta o que comprar)` })),
      noLivro([['Compras no Pacote Completo', 104], ['Moda grátis', 105], ['Armas', 91], ['Armaduras', 96], ['Equipamento', 99], ['Moda', 102], ['Cyberware', 110], ['Perda de Humanidade', 111]])];
  }

  function passoPronto() {
    const d = derivados(), sa = est.pool - atrUsados(), sp = PER_PONTOS - perUsados();
    const pp = PAPEIS.find(([p]) => p === est.papel);
    const avisos = [
      !est.papel ? 'Falta escolher o Papel (passo 1).' : null,
      sa > 0 ? (sa === 1 ? 'Sobrou 1 ponto de atributo.' : `Sobraram ${sa} pontos de atributo.`) : null,
      sp > 0 ? (sp === 1 ? 'Sobrou 1 ponto de perícia.' : `Sobraram ${sp} pontos de perícia.`) : null,
      !est.lingua.trim() ? 'A língua de origem ficou sem nome (passo 2).' : null,
    ].filter(Boolean);
    const perTxt = TODAS.filter((p) => p[3] !== 'lingua' && (est.per[p[0]] || 0) > (ehBasica(p) ? PER_BASICA : 0))
      .map((p) => `${nomeDe(p) && est.nomes[nomeDe(p)] ? `${p[1]} (${est.nomes[nomeDe(p)]})` : p[1]} ${est.per[p[0]]}`);
    return [...titulo('Pronto', 'Confira e preencha a ficha. Depois dá pra mexer em tudo direto nela.'),
      avisos.length ? h('ul', { class: 'sk-cria-avisos' }, avisos.map((a) => h('li', { text: a }))) : null,
      h('dl', { class: 'sk-cria-resumo' },
        h('dt', { text: 'Personagem' }), h('dd', { text: [est.nome.trim() || 'sem nome', pp ? `${pp[0]} (${pp[1]} ${PAPEL_NIVEL})` : null].filter(Boolean).join(' · ') }),
        h('dt', { text: 'Atributos' }), h('dd', { text: ATRS.map(([k, r]) => `${r} ${est.atr[k]}`).join(' · ') }),
        h('dt', { text: 'Calculados' }), h('dd', { text: `Vida ${d.pv} · Gravemente Ferido ${d.ferido} · Resistência à Morte ${d.morte} · Humanidade ${d.hum}` }),
        h('dt', { text: 'Perícias' }), h('dd', { text: `Básicas no ${PER_BASICA}${perTxt.length ? ' · ' + perTxt.join(' · ') : ''}${est.lingua.trim() ? ` · Idioma ${est.lingua.trim()} ${LINGUA_NIVEL}` : ''}` }),
        h('dt', { text: 'Dinheiro' }), h('dd', { text: est.dinheiro ? `${DINHEIRO.toLocaleString('pt-BR')} eb no campo Dinheiro (+ ${MODA} eb pra moda)` : 'não mexe no campo Dinheiro' }))];
  }

  // ---------- preencher a ficha ----------
  function dados() {
    const d = derivados(), pp = PAPEIS.find(([p]) => p === est.papel), o = {};
    if (est.nome.trim()) o.NOME = est.nome.trim();
    if (pp) { o.PAPEL = pp[0]; o['HABILIDADE DO PAPEL'] = pp[1]; o.NIVEL = String(PAPEL_NIVEL); }
    for (const [k] of ATRS) o[k] = String(est.atr[k]);
    o['SOR TOTAL'] = String(est.atr.SOR); o['EMP TOTAL'] = String(est.atr.EMP);
    o.HUMANIDADE = o['HUMANIDADE TOTAL'] = String(d.hum);
    o['PONTOS DE VIDA'] = o['PONTOS DE VIDA 1'] = String(d.pv);
    o['GRAVEMENTE FERIDO'] = String(d.ferido); o['RESISTÊNCIA A MORTE'] = String(d.morte);
    for (const p of TODAS) {
      if (p[3] === 'lingua') { o['IDIOMA 1'] = est.lingua.trim(); o[p[0]] = est.lingua.trim() ? String(LINGUA_NIVEL) : ''; continue; }
      const nv = est.per[p[0]] || 0;
      o[p[0]] = nv ? String(nv) : '';
      const cn = nomeDe(p);
      if (cn) o[cn] = nv ? (est.nomes[cn] || '').trim() : '';
    }
    if (est.dinheiro) o.DINHEIRO = String(DINHEIRO);
    return o;
  }
  async function aplicar() {
    if (!est.papel) { ir(0); return; }
    const novos = dados(), atual = collect();
    const troca = Object.keys(novos).some((k) => String(atual[k] == null ? '' : atual[k]).trim() !== '' && String(atual[k]) !== novos[k]);
    if (troca && !(await confirmar('A ficha já tem coisas preenchidas. Trocar Papel, atributos, perícias e o resto que a criação preenche pelos valores novos?', 'Preencher'))) return;
    window.__fichaAplicar({ ...atual, ...novos }, Object.keys(novos));
    save();
    fechar();
    zerar();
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
  $('#btn-criar-completo').addEventListener('click', abrir);
  window.__criacaoRapida = { abrir, fechar, pintar, estado: () => est, paginaNoPdf, regras: { ATRS, PERICIAS, PAPEIS } };
})();
