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
     modo } · pagina { nome, pag } · porOpcao { nome, escolha, modo, destino, livro, total, min, max }: uma tabela do
     livro com uma coluna por opção de uma escolha (ex.: as perícias, armas e equipamento de cada Papel), lida do PDF na
     hora; modo niveis (nome e nível), pontos (os nomes viram pontos pra dividir) ou itens (lista, com "ou" pra marcar);
     o sistema diz em que campos cada coisa cai (SISTEMA.criacao.porOpcao). Campo terminado em + junta com os outros
     blocos que escrevem no mesmo campo. Qualquer bloco pode ter conds (como a etapa): só aparece quando valem.
   - roleta e texto livre podem ter livro: { pag, tab, col, campos?, segue? }: onde está a tabela no livro (página
     impressa, qual tabela da página, qual coluna; -1 = todas). Sem linhas, o guia lê essa tabela do PDF da pessoa na
     hora (nada do livro fica no site). campos: as colunas vão pra esses campos (atributos); segue: no texto livre, as
     opções saem da linha que a roleta "segue" (id na mesma etapa) tirou (ex.: as línguas da região).
   Fica no aparelho (localStorage, na chave de antes). Numa sessão, o mestre manda pra mesa (conteudo/criacao, pelo
   window.__cmCriacao da Comunidade) e os players passam a usar a criação da mesa.
   As configurações de antes (v1, com Tabelas de Lifepath por Papel) viram etapas "Tabelas antigas" com as roletas,
   pra nada do que o mestre digitou se perder. */
(function criacaoDados() {
  // o Cyberpunk RED guarda na chave de antes (as configurações de antes continuam)
  const CHAVE = SISTEMA.id === 'cpr' ? 'sk-cpr-criacao-tabelas' : `sk-${SISTEMA.id}-criacao`;
  const TAM_MESA = 1200000; // o servidor da sala aceita documentos de até 1,5 MB (com folga pro JSON dentro do JSON)
  const BLOCOS = [['texto', 'Texto'], ['roleta', 'Roleta'], ['escolha', 'Escolha'], ['livre', 'Texto livre'], ['pontos', 'Pontos'], ['valor', 'Valor'], ['pagina', 'Página do livro'], ['porOpcao', 'Tabela do livro por opção']];
  const ETAPAS_MAX = 60, BLOCOS_MAX = 80;
  const uid = () => Math.random().toString(36).slice(2, 9);
  const num = (x, min, max, pad) => { const n = Math.round(+x); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : pad; };
  const str = (x, n) => String(x == null ? '' : x).slice(0, n);
  const lista = (x) => (Array.isArray(x) ? x : []);

  // ---------- o formato ----------
  const linhas = (l) => lista(l).slice(0, 100).map((x) => ({ de: +x.de || 1, ate: +x.ate || +x.de || 1, txt: str(x.txt, 600) }));
  // onde está a tabela no livro (ver o formato acima)
  function noLivro(r) {
    if (!r || typeof r !== 'object' || !(+r.pag > 0)) return null;
    const o = { pag: num(r.pag, 1, 9999, 1), tab: num(r.tab, 0, 20, 0), col: num(r.col, -1, 20, 0) };
    if (+r.ate > o.pag) o.ate = num(r.ate, o.pag, o.pag + 10, o.pag); // a tabela continua até esta página
    const cs = lista(r.campos).map((c) => str(c, 80)).slice(0, 20);
    if (cs.length) o.campos = cs;
    if (r.segue) o.segue = str(r.segue, 40);
    return o;
  }
  const comLivro = (o, b) => { const r = noLivro(b.livro); if (r) o.livro = r; return o; };
  // condições (da etapa e de um bloco): { bloco: 'etapa:bloco' de uma escolha, valores }
  const condsDe = (l) => lista(l).filter((c) => c && typeof c === 'object' && c.bloco)
    .map((c) => ({ bloco: str(c.bloco, 90), valores: lista(c.valores).map((v) => str(v, 300).trim()).filter(Boolean).slice(0, 60) })).slice(0, 4);
  function bloco(b) {
    const o = blocoSo(b);
    if (o && b.conds && lista(b.conds).length) { const cs = condsDe(b.conds); if (cs.length) o.conds = cs; }
    return o;
  }
  function blocoSo(b) {
    if (!b || typeof b !== 'object' || !BLOCOS.some(([t]) => t === b.tipo)) return null;
    const id = str(b.id || uid(), 40), nome = str(b.nome, 120), campo = str(b.campo, 80);
    switch (b.tipo) {
      case 'porOpcao': {
        const min = num(b.min, 0, 99, 0);
        return comLivro({ tipo: 'porOpcao', id, nome, escolha: str(b.escolha, 90), modo: ['niveis', 'pontos', 'itens'].includes(b.modo) ? b.modo : 'itens', destino: str(b.destino, 40),
          total: num(b.total, 0, 999, 0), min, max: num(b.max, min, 99, Math.max(min, 6)) }, b);
      }
      case 'texto': return { tipo: 'texto', id, txt: str(b.txt, 2000) };
      case 'roleta': return comLivro({ tipo: 'roleta', id, nome, dado: num(b.dado, 2, 100, 10), campo, linhas: linhas(b.linhas) }, b);
      case 'escolha': return { tipo: 'escolha', id, nome, campo, opcoes: lista(b.opcoes).map((o) => str(o, 900).trim()).filter(Boolean).slice(0, 60) };
      case 'livre': return comLivro({ tipo: 'livre', id, nome, campo, dica: str(b.dica, 200) }, b);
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
      conds: condsDe([...lista(e.conds), ...(e.cond ? [e.cond] : [])]),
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
  // devolve se coube (armazenamento cheio: a criação vale só até recarregar)
  function guardar() { try { localStorage.setItem(CHAVE, JSON.stringify(local)); return true; } catch { return false; } }
  // sujo: mudou depois de mandar pra mesa; naoCoube: a última mudança da pessoa não ficou guardada (o guia avisa)
  let sujo = false, naoCoube = false;
  const mudou = () => { naoCoube = !guardar(); sujo = true; };
  function trocar(novo) { local = limpar(novo); mudou(); }

  // ---------- da mesa ----------
  const mesa = () => window.__cmCriacao || null;
  // criação que não tem por onde começar: nenhuma etapa com algo pra mostrar (um texto em branco não conta), ou todas só
  // aparecem depois de alguma escolha
  const semComeco = (c) => !c.etapas.some((e) => e.blocos.some((b) => b.tipo !== 'texto' || b.txt.trim()) && !e.conds.some((k) => k.valores.length));
  // a da mesa vazia (ou sem começo) não serve pra ninguém: vale a do aparelho, como numa mesa sem criação
  function daMesa() {
    const m = mesa();
    if (!m || !m.naSala()) return null;
    const d = m.tabelas();
    if (!d || !d.dados) return null;
    let c = null;
    try { c = limpar(JSON.parse(d.dados)); } catch { return null; }
    atualizarAntiga(c);
    return semComeco(c) ? null : c;
  }
  // criação guardada num modelo antigo (a da mesa, ou a do aparelho que escapou da troca): o sistema diz de que versão
  // ela é (SISTEMA.criacao.antiga) e passa pelos remendos dali pra frente, sem perder o que o mestre mexeu
  function atualizarAntiga(c) {
    const cr = SISTEMA.criacao;
    const de = cr && typeof cr.antiga === 'function' ? +cr.antiga(c) || 0 : 0;
    if (!de) return false;
    const rem = cr.remendos || {};
    for (let v = de + 1; v <= +cr.versao; v++) if (rem[v]) { try { rem[v](c); } catch { /* remendo que não serve: segue */ } }
    return true;
  }
  // a que vale agora: na sessão, a da mesa (se o mestre mandou); senão, a do aparelho
  function atual() { modeloPadrao(); return daMesa() || local; }
  // todo mundo começa com a criação pronta do sistema (o modelo, se o sistema tem um), uma vez só: se depois apagar
  // tudo pra montar do zero, não volta. Quando é mestre numa sessão sem criação, ela vai pra mesa sozinha.
  // Modelo novo (versao do sistema): quem está com o modelo de antes, sem etapas próprias, passa pro novo (as linhas
  // que o mestre leu do PDF nas roletas de mesmo id ficam); quem criou etapas próprias continua com a sua.
  const vazia = (c) => !c.etapas.some((e) => e.blocos.length);
  const MARCA = `${CHAVE}-modelo`;
  // A marca diz que este aparelho já recebeu a criação pronta: só entra quando a criação coube mesmo no armazenamento.
  // Marca sem nenhuma criação guardada é de quem estava com ele cheio e perdeu tudo ao recarregar: recebe de novo (quem
  // apagou tudo de propósito tem a criação vazia guardada).
  let semEspaco = null; // a versão que está só na memória, porque não coube
  const perdeu = () => { try { return !!localStorage.getItem(MARCA) && localStorage.getItem(CHAVE) === null; } catch { return false; } };
  // troca: a última versão que trocou a criação inteira; as outras são remendos (SISTEMA.criacao.remendos[versão]):
  // mexem só no que mudou, sem perder o que o mestre editou.
  function modeloPadrao() {
    const modelo = SISTEMA.criacao && SISTEMA.criacao.modelo;
    if (!modelo) return;
    const versao = String(SISTEMA.criacao.versao || 1), troca = +SISTEMA.criacao.troca || +versao;
    let marca = null;
    try { marca = localStorage.getItem(MARCA); } catch { /* sem armazenamento */ }
    if (atualizarAntiga(local)) guardar();
    if (semEspaco === versao) return;
    const deNovo = vazia(local) && (!marca || perdeu());
    if (marca === versao && !deNovo) return;
    let coube = true;
    if (vazia(local)) {
      if (deNovo) { local = limpar(modelo); coube = guardar(); }
    } else if (marca && +marca >= troca) {
      const rem = SISTEMA.criacao.remendos || {};
      for (let v = +marca + 1; v <= +versao; v++) if (rem[v]) { try { rem[v](local); } catch { /* remendo que não serve: segue */ } }
      coube = guardar();
    } else if (marca) {
      const novo = limpar(modelo), ids = new Set(novo.etapas.map((e) => e.id));
      if (local.etapas.every((e) => ids.has(e.id))) {
        for (const e of novo.etapas) {
          const velha = local.etapas.find((x) => x.id === e.id);
          for (const b of e.blocos) {
            const vb = velha && velha.blocos.find((x) => x.id === b.id && x.tipo === 'roleta');
            if (b.tipo === 'roleta' && vb && vb.linhas.length) b.linhas = vb.linhas;
          }
        }
        local = novo; coube = guardar();
      }
    } else return; // montou a própria antes de existir modelo: fica como está
    if (!coube) { semEspaco = versao; return; }
    try { localStorage.setItem(MARCA, versao); } catch { /* ok */ }
  }
  // as etapas da criação pronta que não estão na deste aparelho, e trazer elas de volta: cada uma entra no lugar dela,
  // sem mexer nas que a pessoa tem (as próprias e as mudadas ficam)
  function faltando() {
    const modelo = SISTEMA.criacao && SISTEMA.criacao.modelo, tem = new Set(local.etapas.map((e) => e.id));
    return modelo ? modelo.etapas.filter((e) => !tem.has(e.id)).length : 0;
  }
  function repor() {
    if (!faltando() || local.etapas.length + faltando() > ETAPAS_MAX) return false;
    let i = 0;
    for (const n of limpar(SISTEMA.criacao.modelo).etapas) {
      const j = local.etapas.findIndex((e) => e.id === n.id);
      if (j < 0) local.etapas.splice(i++, 0, n); else i = j + 1;
    }
    mudou();
    return true;
  }
  // de um arquivo: a criação, ou null se ele não é de uma criação (a ficha, por exemplo) ou não traz nenhuma etapa
  function deArquivo(o) {
    if (!o || typeof o !== 'object' || o.app) return null;
    const c = limpar(o);
    return c.etapas.length ? c : null;
  }
  const mandadas = new Set();
  window.addEventListener('sk-criacao-mesa', () => {
    const m = mesa();
    if (!m || !m.naSala() || !m.mestre() || daMesa() || mandadas.has(m.nome())) return;
    modeloPadrao();
    if (semComeco(local)) return;
    // mandadas: só enquanto vai (depois, a da mesa já está lá e o daMesa() acima segura)
    const nome = m.nome();
    mandadas.add(nome);
    m.salvar({ dados: JSON.stringify(local) }).catch(() => {}).finally(() => setTimeout(() => mandadas.delete(nome), 3000));
  });
  function origem() {
    const m = mesa();
    if (daMesa()) return m.mestre() ? 'mesa-mestre' : 'mesa';
    return m && m.naSala() && m.mestre() ? 'local-mestre' : 'local';
  }
  // o player numa sessão com a criação do mestre não mexe nela
  const podeEditar = () => origem() !== 'mesa';
  // mudança feita direto no guia (lápis e + das opções): fn(config) muda a criação deste aparelho e, se a mesa já usa
  // a criação deste mestre, a da mesa também (manda na hora)
  async function editar(fn) {
    fn(local); mudou();
    const m = mesa();
    if (origem() !== 'mesa-mestre') return true;
    const c = daMesa();
    fn(c);
    const json = JSON.stringify(c);
    if (json.length > TAM_MESA) return false;
    try { await m.salvar({ dados: json }); return true; } catch { return false; }
  }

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

  // ---------- a roleta: uma fita de palavras parada na linha que saiu, entre as linhas vermelhas ----------
  // (o sorteio em si, com a animação, é o de sorteio.js) itens: [{ n: '1', txt }]; devolve { el, mostrar(indice) }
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
          if (semComeco(local)) { avisar('A criação está vazia: falta uma etapa com bloco que apareça pra todo mundo (sem condição). Os players iam ver a tela vazia.'); return; }
          if (json.length > TAM_MESA) { avisar(grande); return; }
          // a mesa tem etapas que esta criação não tem: elas sumiriam pra todos os players
          const na = daMesa(), somem = na ? na.etapas.filter((e) => !local.etapas.some((x) => x.id === e.id)).map((e) => e.nome || 'Etapa') : [];
          if (somem.length) {
            const nomes = [...new Set(somem)], rot = nomes.length > 4 ? `${nomes.slice(0, 4).join(', ')} e outras` : nomes.join(', ');
            if (!(await confirmar(`A criação deste aparelho não tem ${somem.length === 1 ? '1 etapa que está' : `${somem.length} etapas que estão`} na mesa: ${rot}. Mandando, ${somem.length === 1 ? 'ela some' : 'elas somem'} pra todos os players.`, 'Mandar assim mesmo'))) return;
          }
          try { await m.salvar({ dados: json }); sujo = false; ctx.avisar('Criação mandada pra mesa.'); ctx.repintar(); } catch (e) { avisar(e && e.sala === 'grande' ? grande : 'Não deu pra mandar. Tente de novo.'); }
        }, 'pri'),
        daMesa() ? bt('Trazer a da mesa', async () => { if (await confirmar('Trocar a criação deste aparelho pela que está na mesa?', 'Trocar')) { local = daMesa(); mudou(); ctx.repintar(); } }) : null));
  }

  window.__criacaoDados = {
    atual, local: () => local, trocar, mudou, origem, podeEditar, editar, limpar, vazio, bloco, uid, BLOCOS,
    ladoMax, linhaDo, d, lerLinhas, linhasTxt, listaTxt, h, caixaMesa, sujo: () => sujo,
    naoCoube: () => naoCoube, vazia: () => vazia(local), faltando, repor, deArquivo,
  };
})();
