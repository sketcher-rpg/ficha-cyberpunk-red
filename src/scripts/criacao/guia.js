/* ================= Criação rápida: o guia que o player segue pra preencher a ficha =================
   Nada vem pronto: o mestre monta a criação no Configurar (criacao-etapas.js). Cada etapa dele vira um passo
   do guia, na ordem, e no fim o passo Pronto confere e preenche a ficha. Os blocos de uma etapa: texto, roleta
   (tabela com dado), escolha, texto livre, pontos pra dividir, valor fixo e página do livro (mostra a página do
   PDF carregado em Livros). Cada um escreve num campo da ficha.
   Vale pra qualquer RPG do Sketcher. O que for regra de um sistema (contas que a ficha não faz sozinha) vem de
   SISTEMA.criacao.depois, registrado com registrarCriacao() (ex.: sistemas/cpr/criacao-regras.js).
   Os dados (aparelho, arquivo, mesa) e a roleta moram em dados.js; a leitura de tabelas do PDF em pdf.js. */
(function criacaoRapida() {
  const grupo = $('#menu [data-fold="fold-criacao"]');
  const D = window.__criacaoDados;
  if (!grupo || !D) return;

  // ---------- estado (fica enquanto a página está aberta: fechar e abrir continua de onde parou) ----------
  let est;
  function zerar() { est = { passo: 0, lp: {}, lpN: {}, ex: {}, editando: false }; }
  zerar();
  const cfg = () => D.atual();
  const chaveBl = (e, b) => `${e.id}:${b.id}`;
  const semMais = (c) => String(c || '').replace(/\+$/, '');
  const acharCampo = (k) => (window.__criacaoEtapas ? window.__criacaoEtapas.acharCampo(k) : String(k || '').trim().toUpperCase());
  const rotuloCampo = (k) => (window.__criacaoEtapas ? window.__criacaoEtapas.rotulo(semMais(k)) : semMais(k));
  // opção de escolha: "Elfo | NOTAS = Visão no escuro | NIVEL = 2" (o texto e, depois das barras, outros campos)
  function opcao(s) {
    const [txt, ...resto] = String(s).split('|').map((x) => x.trim());
    return { txt, extras: resto.map((r) => { const m = /^(.+?)\s*=\s*(.*)$/.exec(r); return m ? [m[1].trim(), m[2].trim()] : null; }).filter(Boolean) };
  }
  // uma etapa só aparece quando todas as condições dela valem: a resposta da escolha é um dos valores
  // (condição sem valores, ou de uma escolha que foi apagada, não conta)
  function etapasValendo() {
    const todas = cfg().etapas, escolhas = new Set(todas.flatMap((e) => e.blocos.filter((b) => b.tipo === 'escolha').map((b) => chaveBl(e, b))));
    const vale = (c) => !c.valores.length || !escolhas.has(c.bloco) || c.valores.includes(String(est.ex[c.bloco] || ''));
    return todas.filter((e) => e.conds.every(vale));
  }
  function passos() {
    const ex = etapasValendo();
    return ex.length ? [...ex.map((e) => ({ id: e.id, nome: e.nome || 'Etapa', fn: () => passoEtapa(e) })), { id: 'pronto', nome: 'Pronto', fn: passoPronto }] : [];
  }
  const numDo = (id) => passos().findIndex((p) => p.id === id) + 1;

  // ---------- montar a tela ----------
  let raiz = null, corpo = null, passosNav = null, btVoltar = null, btSeguir = null, btConfig = null, livroBox = null, volta = null, avisoTopo = null;
  function h(tag, props, ...kids) { return D.h(tag, props, ...kids); }
  function montar() {
    raiz = h('div', { class: 'sk-cria', id: 'sk-cria', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sk-cria-tit', hidden: true });
    passosNav = h('ol', { class: 'sk-cria-passos' });
    corpo = h('div', { class: 'sk-cria-corpo' });
    btVoltar = h('button', { type: 'button', class: 'sk-cria-bt', onclick: () => { if (est.editando) { est.editando = false; pintar(); focarTitulo(); } else ir(est.passo - 1); } });
    btSeguir = h('button', { type: 'button', class: 'sk-cria-bt pri', onclick: () => (est.passo === passos().length - 1 ? aplicar() : ir(est.passo + 1)) });
    btConfig = h('button', { type: 'button', class: 'sk-cria-bt mini sk-cria-tabs', title: 'Monte a criação: etapas com roleta, escolha, pontos e o resto', 'aria-label': 'Configurar a criação',
      onclick: () => { est.editando = !est.editando; if (est.editando) window.__criacaoEtapas.sortearTema(); pintar(); corpo.scrollTop = 0; focarTitulo(); } }, h('span', { text: 'Configurar' }));
    avisoTopo = h('p', { class: 'sk-cria-aviso', role: 'status', hidden: true });
    raiz.append(h('div', { class: 'sk-cria-folha' },
      h('div', { class: 'sk-cria-topo' },
        h('h2', { id: 'sk-cria-tit' }, h('small', { text: 'Criação rápida' }), h('span', { text: 'Criar personagem' })),
        h('div', { class: 'sk-cria-topo-bts' }, btConfig,
          h('button', { type: 'button', class: 'sk-cria-x', 'aria-label': 'Fechar a criação rápida', title: 'Fechar', onclick: () => fechar() }, icone('fechar')))),
      passosNav, avisoTopo, corpo,
      h('div', { class: 'sk-cria-rodape' }, btVoltar, btSeguir)));
    document.body.append(raiz);
    volta = h('button', { type: 'button', class: 'sk-cria-volta', hidden: true, onclick: () => abrir() }, icone('anterior'), h('span', { text: 'Voltar pra criação' }));
    document.body.append(volta);
    aoEsc(45, () => { if (!raiz || raiz.hidden) return false; fechar(); return true; });
    // a mesa mandou (ou trocou) a criação: repinta se não estiver girando nada
    window.addEventListener('sk-criacao-mesa', () => { if (raiz && !raiz.hidden && !corpo.querySelector('.sk-rol.girando')) pintar(); });
  }
  let avisoT = 0;
  function avisar(t) { if (!avisoTopo) return; avisoTopo.textContent = t; avisoTopo.hidden = false; clearTimeout(avisoT); avisoT = setTimeout(() => { avisoTopo.hidden = true; }, 9000); }
  const focarTitulo = () => { const t = corpo.querySelector('h3'); if (t) t.focus(); };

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
  function ir(n) { est.editando = false; est.passo = Math.max(0, Math.min(passos().length - 1, n)); pintar(); corpo.scrollTop = 0; focarTitulo(); }

  // os passos devolvem listas com buracos (null quando uma parte não aparece)
  const limpos = (l) => l.flat(Infinity).filter((x) => x != null && x !== false);
  function pintar() {
    livroBox = null;
    const pode = D.podeEditar() && !!window.__criacaoEtapas;
    if (est.editando && !pode) est.editando = false;
    btConfig.hidden = !pode;
    btConfig.classList.toggle('on', !!est.editando);
    btConfig.setAttribute('aria-pressed', est.editando ? 'true' : 'false');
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
    passosNav.replaceChildren(...ps.map((p, i) => h('li', { class: i === est.passo ? 'on' : i < est.passo ? 'feito' : null },
      h('button', { type: 'button', 'aria-current': i === est.passo ? 'step' : null, title: p.nome, onclick: () => ir(i) }, h('b', { text: String(i + 1) }), h('span', { text: p.nome })))));
    corpo.replaceChildren(...limpos(ps[est.passo].fn()));
    btVoltar.disabled = est.passo === 0;
    const fim = est.passo === ps.length - 1;
    btSeguir.replaceChildren(h('span', { text: fim ? 'Preencher a ficha' : 'Próximo' }), icone(fim ? 'concluido' : 'proximo'));
  }
  function pintarMantendo() { const y = corpo.scrollTop; pintar(); corpo.scrollTop = y; }
  const titulo = (t, txt) => [h('h3', { tabindex: '-1', text: t }), txt ? h('p', { class: 'sk-cria-txt', text: txt }) : null];
  function criacaoVazia(pode) {
    const daMesa = D.origem() === 'mesa';
    return [...titulo('Criação vazia', daMesa ? 'O mestre da mesa ainda não montou a criação de personagem.'
      : 'Nada vem pronto: quem monta a criação é o mestre. Cada etapa criada no Configurar vira um passo pro player, com roleta, escolha, texto livre, pontos pra dividir, valor fixo e página do livro. No fim, o passo Pronto preenche a ficha.'),
    pode ? h('div', { class: 'sk-cria-linha' }, h('button', { type: 'button', class: 'sk-cria-bt pri', onclick: () => { est.editando = true; window.__criacaoEtapas.sortearTema(); pintar(); focarTitulo(); } }, h('span', { text: 'Montar no Configurar' }))) : null];
  }
  // referências ao livro: cada botão mostra a página aqui mesmo (do PDF carregado em Livros)
  function noLivro(refs) {
    livroBox = h('div', { class: 'sk-cria-livro', 'aria-live': 'polite' });
    return h('div', { class: 'sk-cria-refs' },
      h('p', { class: 'sk-cria-refs-tit', text: 'No livro de regras' }),
      h('div', { class: 'sk-cria-refs-bts' }, refs.map(([nome, pag]) => h('button', { type: 'button', class: 'sk-cria-ref', onclick: (e) => verPagina(pag, e.currentTarget) }, h('span', { text: nome }), h('b', { text: 'pág. ' + pag })))),
      livroBox);
  }

  // ---------- peças dos blocos ----------
  // roleta: nome, a fita que gira, "escolher" e o texto (editável) que vai pra ficha
  function cartaoRoleta(t, chave, rodas) {
    const itens = t.linhas.map((l) => ({ n: l.de === l.ate ? String(l.de) : `${l.de}-${l.ate}`, txt: opcao(l.txt).txt }));
    const valor = h('input', { class: 'sk-cria-in sk-cria-res', type: 'text', maxlength: 400, value: est.lp[chave] || '', placeholder: itens.length ? 'Gire ou escolha' : 'Escreva aqui', 'aria-label': t.nome || 'Roleta' });
    valor.addEventListener('input', () => { est.lp[chave] = valor.value; });
    if (!itens.length) return h('div', { class: 'sk-cria-rcard vazio' }, h('div', { class: 'sk-cria-rtopo' }, h('b', { text: t.nome || 'Roleta' }), h('small', { text: 'sem linhas' })), valor);
    const rol = D.roleta(itens, t.nome);
    const escolha = h('select', { class: 'sk-cria-sel mini', 'aria-label': `Escolher: ${t.nome}` },
      h('option', { value: '', text: 'Escolher…' }), itens.map((it, i) => h('option', { value: String(i), selected: est.lpN[chave] === i || null, text: `${it.n} · ${it.txt.length > 60 ? it.txt.slice(0, 58) + '…' : it.txt}` })));
    const lado = D.ladoMax(t);
    const bt = h('button', { type: 'button', class: 'sk-cria-bt mini pri', 'aria-label': `Girar: ${t.nome}` }, h('span', { text: `Girar 1d${lado}` }));
    const res = h('span', { class: 'sk-cria-sr', 'aria-live': 'polite' });
    const por = (i, r) => {
      est.lpN[chave] = i; est.lp[chave] = itens[i].txt; valor.value = itens[i].txt; escolha.value = String(i);
      res.textContent = r ? `Saiu ${r}: ${itens[i].txt}` : itens[i].txt;
    };
    async function girar() {
      const r = D.d(lado), l = D.linhaDo(t, r), i = l ? t.linhas.indexOf(l) : -1;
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
    return h('div', { class: 'sk-cria-rcard' }, h('div', { class: 'sk-cria-rtopo' }, h('b', { text: t.nome || 'Roleta' }), bt, escolha), rol.el, valor, res);
  }
  let rodasAtuais = [];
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
      h('b', { text: `${usados} de ${total}` }), ` ${oque} · `, h('span', { text: sobra === 0 ? 'todos usados' : sobra > 0 ? `faltam ${sobra}` : `passou ${-sobra}` }));
  }
  // pontos: cada campo de min a max; gasta valor × custo
  // o mínimo pode ser do item (ex.: as perícias básicas começam em 2)
  const ptsLim = (b, it) => { const min = Math.max(0, it && it.min != null ? +it.min : +b.min || 0); return [min, Math.max(min, +b.max || 0)]; };
  const ptsVal = (e, b) => { const v = est.ex[chaveBl(e, b)] || {}; return (it) => { const [min, max] = ptsLim(b, it); return Math.max(min, Math.min(max, v[it.campo] == null ? min : +v[it.campo])); }; };
  const ptsUsados = (e, b) => { const val = ptsVal(e, b); return b.itens.filter((it) => it.campo).reduce((s, it) => s + val(it) * (it.custo || 1), 0); };

  // ---------- uma etapa do mestre ----------
  function passoEtapa(e) {
    const rodas = [], refs = [];
    const partes = e.blocos.map((b) => {
      const k = chaveBl(e, b);
      switch (b.tipo) {
        case 'texto': return b.txt.trim() ? h('p', { class: 'sk-cria-txt sk-cria-bltxt', text: b.txt }) : null;
        case 'roleta': return cartaoRoleta(b, k, rodas);
        case 'escolha': {
          const v = est.ex[k] || '';
          return h('section', { class: 'sk-cria-grupo' }, h('h4', { text: b.nome || 'Escolha' }),
            b.opcoes.length ? h('div', { class: 'sk-cria-opcs', role: 'radiogroup', 'aria-label': b.nome || 'Escolha' }, b.opcoes.map((o) => {
              const { txt } = opcao(o), on = v === txt;
              return h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc' + (on ? ' on' : ''), 'aria-checked': on ? 'true' : 'false', 'aria-label': txt,
                onclick: () => { est.ex[k] = on ? '' : txt; repintarFoco('.sk-cria-opc'); } }, txt);
            })) : h('p', { class: 'sk-cria-txt', text: 'O mestre ainda não pôs as opções.' }));
        }
        case 'livre': {
          const i = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 400, placeholder: b.dica || 'Escreva aqui', 'aria-label': b.nome || 'Texto livre', value: est.ex[k] || '' });
          i.addEventListener('input', () => { est.ex[k] = i.value; });
          return h('label', { class: 'sk-cria-campo' }, h('span', { text: b.nome || 'Escreva' }), i);
        }
        case 'pontos': {
          const itens = b.itens.filter((it) => it.campo), val = ptsVal(e, b), sobra = b.total - ptsUsados(e, b);
          return h('section', { class: 'sk-cria-grupo' }, b.nome ? h('h4', { text: b.nome }) : null,
            contador(ptsUsados(e, b), b.total, 'pontos'),
            itens.map((it) => {
              const nv = val(it), custo = it.custo || 1, rot = it.nome || rotuloCampo(it.campo), [min, max] = ptsLim(b, it);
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
    return [...titulo(e.nome || 'Etapa', e.texto.trim() || null), tudo, ...partes, refs.length ? noLivro(refs) : null];
  }
  // o que uma etapa manda pra ficha: [{ campo, nome, v, soma }]
  function valoresEtapa(e) {
    const out = [];
    for (const b of e.blocos) {
      const k = chaveBl(e, b);
      if (b.tipo === 'roleta') {
        out.push({ campo: b.campo, nome: b.nome, v: est.lp[k] });
        const l = est.lpN[k] != null && b.linhas[est.lpN[k]];
        if (l) for (const [c, v] of opcao(l.txt).extras) { const kk = acharCampo(c); if (kk) out.push({ campo: kk, nome: '', v }); }
      }
      else if (b.tipo === 'livre') out.push({ campo: b.campo, nome: b.nome, v: est.ex[k] });
      else if (b.tipo === 'escolha') {
        out.push({ campo: b.campo, nome: b.nome, v: est.ex[k] });
        const o = est.ex[k] && b.opcoes.map(opcao).find((x) => x.txt === est.ex[k]);
        if (o) for (const [c, v] of o.extras) { const kk = acharCampo(c); if (kk) out.push({ campo: kk, nome: '', v }); }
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
    for (const e of etapasValendo()) for (const b of e.blocos) {
      const n = numDo(e.id);
      if (b.tipo === 'pontos' && b.itens.some((it) => it.campo)) {
        const sobra = b.total - ptsUsados(e, b);
        if (sobra > 0) out.push(`${sobra === 1 ? 'Sobrou 1 ponto' : `Sobraram ${sobra} pontos`} em ${b.nome || e.nome || 'pontos'} (passo ${n}).`);
      } else if (b.tipo === 'escolha' && b.opcoes.length && !est.ex[chaveBl(e, b)]) out.push(`Falta escolher: ${b.nome || 'escolha'} (passo ${n}).`);
    }
    return out;
  }

  // ---------- Pronto ----------
  function passoPronto() {
    const avisos = avisosEtapas(), curto = (x) => (x.length > 60 ? x.slice(0, 58) + '…' : x);
    const resumo = etapasValendo().flatMap((e) => {
      const v = valoresEtapa(e);
      const cheios = v.filter((x) => String(x.v).trim() !== '');
      return [h('dt', { text: e.nome || 'Etapa' }), h('dd', { text: cheios.length ? cheios.map((x) => `${x.nome || rotuloCampo(x.campo)}: ${x.soma ? '+' : ''}${curto(String(x.v))}`).join(' · ') : 'nada pra ficha' })];
    });
    return [...titulo('Pronto', 'Confira e preencha a ficha. Depois dá pra mexer em tudo direto nela.'),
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
      if (antes == null && x.soma) { ficha = ficha || collect(); antes = ficha[k]; }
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
    if (regras && regras.depois && mexeu.size) regras.depois(o, mexeu, collect);
    return o;
  }
  async function aplicar() {
    const novos = dados(), atual = collect();
    if (!Object.keys(novos).length) { avisar('Nada pra preencher ainda: as etapas não mandaram nenhum valor pra ficha.'); return; }
    const troca = Object.keys(novos).some((k) => String(atual[k] == null ? '' : atual[k]).trim() !== '' && String(atual[k]) !== novos[k]);
    if (troca && !(await confirmar('A ficha já tem coisas preenchidas. Trocar pelos valores da criação?', 'Preencher'))) return;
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
  $('#btn-criar').addEventListener('click', () => abrir());
  window.__criacaoRapida = { abrir, fechar, pintar, estado: () => est, paginaNoPdf, livroEscolhido, dados };
})();
