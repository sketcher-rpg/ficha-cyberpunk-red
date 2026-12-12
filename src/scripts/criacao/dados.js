/* ================= Criação rápida: os dados que o mestre monta, a mesa e a roleta =================
   Nada vem pronto. O mestre monta a criação no Configurar (criacao-etapas.js): etapas, cada uma com blocos que
   escrevem nos campos da ficha. O guia (criacao.js) mostra as etapas na ordem e no fim preenche a ficha.
   Vale pra qualquer RPG do Sketcher: os campos são os da ficha do sistema aberto; o que for regra de um sistema
   (contas que a ficha não faz) vem de registrarCriacao() (ex.: sistemas/cpr/criacao-regras.js).
   Formato: { v: 2, etapas: [etapa] }
   - etapa: { id, nome, texto, conds, blocos }; cada cond = { bloco: 'etapa:bloco' de uma escolha, valores } e a
     etapa só aparece quando todas valem (a resposta daquela escolha é um dos valores); sem valores, a cond não conta
   - roleta e escolha: linha/opção "texto | CAMPO = valor | …" preenche mais campos junto; pontos: item com min próprio
   - bloco: texto { txt } · roleta { nome, dado, campo, linhas: [{ de, ate, txt }] } · escolha { nome, campo, opcoes }
     (opção "Elfo | NOTAS = Visão no escuro" preenche outros campos junto) · livre { nome,
     campo, dica } · pontos { nome, total, min, max, modo, itens: [{ campo, nome, custo }] } · valor { campo, valor,
     modo } · pagina { nome, pag }. Campo terminado em + junta com os outros blocos que escrevem no mesmo campo.
   Fica no aparelho (localStorage, na chave de antes). Numa sessão, o mestre manda pra mesa (conteudo/criacao, pelo
   window.__cmCriacao da Comunidade) e os players passam a usar a criação da mesa.
   As configurações de antes (v1, com Tabelas de Lifepath por Papel) viram etapas "Tabelas antigas" com as roletas,
   pra nada do que o mestre digitou se perder. */
(function criacaoDados() {
  // o Cyberpunk RED guarda na chave de antes (as configurações de antes continuam)
  const CHAVE = SISTEMA.id === 'cpr' ? 'sk-cpr-criacao-tabelas' : `sk-${SISTEMA.id}-criacao`;
  const TAM_MESA = 1200000; // o servidor da sala aceita documentos de até 1,5 MB (com folga pro JSON dentro do JSON)
  const BLOCOS = [['texto', 'Texto'], ['roleta', 'Roleta'], ['escolha', 'Escolha'], ['livre', 'Texto livre'], ['pontos', 'Pontos'], ['valor', 'Valor'], ['pagina', 'Página do livro']];
  const ETAPAS_MAX = 60, BLOCOS_MAX = 80;
  const uid = () => Math.random().toString(36).slice(2, 9);
  const num = (x, min, max, pad) => { const n = Math.round(+x); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : pad; };
  const str = (x, n) => String(x == null ? '' : x).slice(0, n);
  const lista = (x) => (Array.isArray(x) ? x : []);

  // ---------- o formato ----------
  const linhas = (l) => lista(l).slice(0, 100).map((x) => ({ de: +x.de || 1, ate: +x.ate || +x.de || 1, txt: str(x.txt, 600) }));
  function bloco(b) {
    if (!b || typeof b !== 'object' || !BLOCOS.some(([t]) => t === b.tipo)) return null;
    const id = str(b.id || uid(), 40), nome = str(b.nome, 120), campo = str(b.campo, 80);
    switch (b.tipo) {
      case 'texto': return { tipo: 'texto', id, txt: str(b.txt, 2000) };
      case 'roleta': return { tipo: 'roleta', id, nome, dado: num(b.dado, 2, 100, 10), campo, linhas: linhas(b.linhas) };
      case 'escolha': return { tipo: 'escolha', id, nome, campo, opcoes: lista(b.opcoes).map((o) => str(o, 300).trim()).filter(Boolean).slice(0, 60) };
      case 'livre': return { tipo: 'livre', id, nome, campo, dica: str(b.dica, 200) };
      case 'pontos': {
        const min = num(b.min, 0, 99, 0);
        return { tipo: 'pontos', id, nome, total: num(b.total, 0, 999, 10), min, max: num(b.max, min, 99, Math.max(min, 6)), modo: b.modo === 'somar' ? 'somar' : 'definir',
          itens: lista(b.itens).filter((i) => i && typeof i === 'object').map((i) => ({ campo: str(i.campo, 80), nome: str(i.nome, 60), custo: num(i.custo, 1, 9, 1),
            min: i.min === '' || i.min == null ? null : num(i.min, 0, 99, null) })).slice(0, 80) };
      }
      case 'valor': return { tipo: 'valor', id, campo, valor: str(b.valor, 600), modo: b.modo === 'somar' ? 'somar' : 'definir' };
      default: return { tipo: 'pagina', id, nome, pag: num(b.pag, 1, 9999, 1) };
    }
  }
  function etapa(e) {
    if (!e || typeof e !== 'object') return null;
    return {
      id: str(e.id || uid(), 40), nome: str(e.nome, 60), texto: str(e.texto, 2000),
      // "cond" (uma só) é o formato de antes
      conds: [...lista(e.conds), ...(e.cond ? [e.cond] : [])].filter((c) => c && typeof c === 'object' && c.bloco)
        .map((c) => ({ bloco: str(c.bloco, 90), valores: lista(c.valores).map((v) => str(v, 300).trim()).filter(Boolean).slice(0, 60) })).slice(0, 4),
      blocos: lista(e.blocos).map(bloco).filter(Boolean).slice(0, BLOCOS_MAX),
    };
  }
  const vazio = () => ({ v: 2, etapas: [] });
  // v1: as tabelas que o mestre preencheu viram roletas (e o texto dos Papéis, um bloco de texto) em etapas "Tabelas antigas"
  function deV1(c) {
    const blocos = [];
    const temLinhas = (t) => t && lista(t.linhas).some((l) => String((l && l.txt) || '').trim());
    for (const t of lista(c.lifepath)) if (temLinhas(t)) blocos.push(bloco({ ...t, tipo: 'roleta', id: uid(), campo: String(t.campo || '').replace('#', '1') }));
    const papeis = c.papeis && typeof c.papeis === 'object' ? c.papeis : {};
    for (const [p, o] of Object.entries(papeis)) {
      if (!o || typeof o !== 'object') continue;
      for (const t of lista(o.lifepath)) if (temLinhas(t)) blocos.push(bloco({ ...t, tipo: 'roleta', id: uid(), nome: `${p}: ${t.nome || 'tabela'}`, campo: t.campo || 'FLUXO DE VIDA' }));
      const partes = [['atributos', 'Atributos'], ['pericias', 'Perícias'], ['armas', 'Armas'], ['armaduras', 'Armaduras'], ['equipamento', 'Equipamento'], ['moda', 'Moda'], ['cyber', 'Cyberware']]
        .map(([k, n]) => { const v = (Array.isArray(o[k]) ? o[k].join('\n') : String(o[k] || '')).trim(); return v ? `${n}:\n${v}` : ''; }).filter(Boolean);
      if (partes.length) blocos.push(bloco({ tipo: 'texto', txt: `${p}\n\n${partes.join('\n\n')}` }));
    }
    const out = [];
    for (let i = 0; i < blocos.length; i += BLOCOS_MAX) {
      out.push(etapa({ nome: out.length ? `Tabelas antigas ${out.length + 1}` : 'Tabelas antigas', blocos: blocos.slice(i, i + BLOCOS_MAX),
        texto: 'O que estava nas Tabelas antes de a criação ficar toda do mestre. Arrume, divida em etapas ou apague.' }));
    }
    return out;
  }
  // confere e completa o que veio do aparelho, da mesa ou de um arquivo
  function limpar(c) {
    if (!c || typeof c !== 'object') return vazio();
    const brutas = lista(c.etapas), etapas = brutas.map(etapa);
    // antes: "papeis" = só pra quem escolheu esse valor no campo PAPEL; vira condição na escolha que escreve em PAPEL
    let papel = null;
    for (const e of etapas) for (const b of (e && e.blocos) || []) if (!papel && b.tipo === 'escolha' && b.campo.replace(/\+$/, '') === 'PAPEL') papel = `${e.id}:${b.id}`;
    brutas.forEach((b, i) => {
      const e = etapas[i], p = b && lista(b.papeis).map((x) => str(x, 300).trim()).filter(Boolean);
      if (e && !e.conds.length && papel && p && p.length) e.conds.push({ bloco: papel, valores: p });
    });
    etapas.splice(0, etapas.length, ...etapas.filter(Boolean));
    if (c.v !== 2) etapas.push(...deV1(c));
    return { v: 2, etapas: etapas.slice(0, ETAPAS_MAX) };
  }
  function doAparelho() { try { return JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch { return null; } }
  let local = limpar(doAparelho());
  function guardar() { try { localStorage.setItem(CHAVE, JSON.stringify(local)); } catch { /* cheio: fica só nesta aba */ } }
  let sujo = false;
  const mudou = () => { guardar(); sujo = true; };
  function trocar(novo) { local = limpar(novo); mudou(); }

  // ---------- da mesa ----------
  const mesa = () => window.__cmCriacao || null;
  function daMesa() {
    const m = mesa();
    if (!m || !m.naSala()) return null;
    const d = m.tabelas();
    if (!d || !d.dados) return null;
    try { return limpar(JSON.parse(d.dados)); } catch { return null; }
  }
  // a que vale agora: na sessão, a da mesa (se o mestre mandou); senão, a do aparelho
  function atual() { modeloDoDono(); return daMesa() || local; }
  // a conta do responsável pelo site começa com a criação pronta do sistema (se a dele estiver vazia) e, quando é
  // mestre numa sessão sem criação, ela vai pra mesa sozinha (só os players dessa sessão recebem)
  const vazia = (c) => !c.etapas.some((e) => e.blocos.length);
  function modeloDoDono() {
    const modelo = SISTEMA.criacao && SISTEMA.criacao.modeloDono;
    if (!modelo || !window.SK.ehDonoDoSite() || !vazia(local)) return;
    local = limpar(modelo); guardar();
  }
  const mandadas = new Set();
  window.addEventListener('sk-criacao-mesa', () => {
    const m = mesa();
    if (!m || !m.naSala() || !m.mestre() || m.tabelas() || !window.SK.ehDonoDoSite() || mandadas.has(m.nome())) return;
    modeloDoDono();
    if (vazia(local)) return;
    mandadas.add(m.nome());
    m.salvar({ dados: JSON.stringify(local) }).catch(() => mandadas.delete(m.nome()));
  });
  function origem() {
    const m = mesa();
    if (daMesa()) return m.mestre() ? 'mesa-mestre' : 'mesa';
    return m && m.naSala() && m.mestre() ? 'local-mestre' : 'local';
  }
  // o player numa sessão com a criação do mestre não mexe nela
  const podeEditar = () => origem() !== 'mesa';

  // ---------- rolar ----------
  const ladoMax = (t) => Math.max(t.dado || 0, ...t.linhas.map((l) => l.ate));
  const linhaDo = (t, r) => t.linhas.find((l) => r >= l.de && r <= l.ate) || null;
  const d = (n) => 1 + Math.floor(Math.random() * n);
  // linhas no editor: "1 texto", "3-4 texto"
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
  const listaTxt = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);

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

  // ---------- peças de tela ----------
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
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c);
    return e;
  }
  // o mestre, numa sessão: manda a criação pra mesa (os players só usam depois disso)
  function caixaMesa(ctx, avisar) {
    const m = mesa();
    if (!(m && m.naSala() && m.mestre())) return null;
    const bt = (txt, fn, cls = '') => h('button', { type: 'button', class: 'sk-cria-bt mini ' + cls, onclick: fn }, h('span', { text: txt }));
    return h('div', { class: 'sk-cria-ed-mesa' },
      h('p', { text: daMesa() ? `A mesa "${m.nome()}" já usa a sua criação. Mande de novo quando mudar alguma coisa.` : `Os players da mesa "${m.nome()}" só usam esta criação depois que você mandar.` }),
      h('div', { class: 'sk-cria-linha' },
        bt('Mandar pra mesa', async () => {
          const json = JSON.stringify(local), grande = 'A criação ficou grande demais pra mandar pra mesa (passa de 1,2 MB). Tire linhas de roleta ou textos longos.';
          if (json.length > TAM_MESA) { avisar(grande); return; }
          try { await m.salvar({ dados: json }); sujo = false; ctx.avisar('Criação mandada pra mesa.'); ctx.repintar(); } catch (e) { avisar(e && e.sala === 'grande' ? grande : 'Não deu pra mandar. Tente de novo.'); }
        }, 'pri'),
        daMesa() ? bt('Trazer a da mesa', async () => { if (await confirmar('Trocar a criação deste aparelho pela que está na mesa?', 'Trocar')) { local = daMesa(); mudou(); ctx.repintar(); } }) : null));
  }

  window.__criacaoDados = {
    atual, local: () => local, trocar, mudou, origem, podeEditar, limpar, vazio, bloco, uid, BLOCOS,
    ladoMax, linhaDo, d, roleta, lerLinhas, linhasTxt, listaTxt, h, caixaMesa, sujo: () => sujo,
  };
})();
