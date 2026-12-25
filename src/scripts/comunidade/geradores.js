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
  // cada inimigo sorteado já vem com um boneco (nucleo/bonecos.js), sem repetir os que estão na tela
  const comBoneco = (npc) => ({ ...npc, boneco: sortearBoneco({ monstro: G.como === 'monstro', menos: G.sorteados.map((x) => x.boneco) }) });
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
      G.sorteados = [];
      for (let i = 0; i < n && lista.length; i++) G.sorteados.push(comBoneco(lista[dado(lista.length) - 1]));
      pintarInimigos(box);
    };
    const cartoes = G.sorteados.map((npc, i) => cartaoNpc(npc, () => { const lista = doNivel(G.nivel); G.sorteados[i] = comBoneco(lista[dado(lista.length) - 1]); pintarInimigos(box); }));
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
  // o boneco no cartão: tocar nele troca, sem redesenhar a tela
  function fotoGer(npc) {
    const img = h('img', { src: bonecoUrl(npc.boneco), alt: '' });
    return h('button', { type: 'button', class: 'cm-ger-foto', title: 'Trocar o boneco', 'aria-label': `Trocar o boneco de ${tituloNpc(npc.nome)}`,
      onclick: () => { npc.boneco = trocarBoneco(npc.boneco); img.src = bonecoUrl(npc.boneco); } }, img, icone('sortear'));
  }
  function cartaoNpc(npc, trocar) {
    const nv = NIVEIS_G()[npc.nivel], a = npc.armadura || {};
    const linhaG = (rot, txt) => (txt ? h('p', { class: 'cm-ger-lin' }, h('b', { text: rot }), ' ', txt) : null);
    const arm = a.tipo || a.corpo != null ? `${a.tipo || '—'} · PB ${a.cabeca ?? '—'} cabeça, ${a.corpo ?? '—'} corpo${npc.penalidade ? ` · −${npc.penalidade} REF/DES/MOV` : ''}` : '';
    return h('article', { class: 'cm-ger-npc', 'aria-label': tituloNpc(npc.nome) },
      h('div', { class: 'cm-ger-npc-topo' }, fotoGer(npc), h('b', { text: tituloNpc(npc.nome) }), nv ? h('small', { text: nv.um }) : null),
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
        const dados = { ...cfg.ficha(npc, nomes[i]), __boneco: npc.boneco };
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
    const escolher = (e, r) => { G.encontro = { tabela: G.tabela, e, r, quem: null }; pintarEncontro(box); };
    const rolar = () => {
      const r = dado(100);
      const e = t.entradas.find((x) => r >= x.de && r <= x.ate) || t.entradas.filter((x) => x.de <= r).pop() || t.entradas[0];
      escolher(e, r);
    };
    const atual = G.encontro && G.encontro.tabela === G.tabela ? G.encontro : null;
    if (atual && npcs && !atual.quem) atual.quem = npcsDoEncontro(atual.e.texto, npcs).map((nome) => npcs.find((n) => n.nome === nome)).filter(Boolean).map((n) => ({ ...n, boneco: sortearBoneco() }));
    const citados = (atual && atual.quem) || [];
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
