  // ===================== NETRUN (Ferramentas › Netrun) =====================
  // O mestre monta Arquiteturas NET (andares do principal e galhos que saem de um andar dele), guarda no aparelho e
  // usa na mesa: escolhe o Netrunner, mostra os andares conforme ele avança, marca o que foi vencido e o REZ dos
  // Black ICE e Demônios. A mesa só recebe os andares que o mestre mostrou (vivo.netrun); o mapa inteiro fica no
  // aparelho do mestre e em mestreEstado/netrun (só o mestre lê). O Netrunner rola as Ações NET pelo painel que
  // aparece por cima da ficha, e a rolagem cai no chat da mesa. Nada do texto do livro vem no site: o mestre escreve
  // os andares (ou leva do gerador, que lê o PDF dele) e pode anotar a página do livro de cada um.
  const NET_TIPOS = [['senha', 'Senha'], ['arquivo', 'Arquivo'], ['no', 'Nó de Controle'], ['ice', 'Black ICE'], ['demonio', 'Demônio'], ['outro', 'Outro']];
  const netTipoNome = (t) => (NET_TIPOS.find((x) => x[0] === t) || NET_TIPOS[5])[1];
  const NET_ACOES = [['Desbravar', 'revela os andares à frente'], ['Backdoor', 'contra a DV da Senha'], ['Controle', 'assume um Nó de Controle'],
    ['Identificar', 'lê um Arquivo (Eye-Dee)'], ['Scanner', 'acha Arquiteturas por perto'], ['Slide', 'foge de um Black ICE'], ['Zap', 'ataque simples'],
    ['Programa', 'ataque ou efeito de um programa'], ['Desconectar', 'sai da Arquitetura']];
  const N = { modo: 'lista', edit: null, sel: null, ligando: null, runner: null, arqMesa: null, chave: '', aberto: false, interface: null, rolando: false, chaveFlut: '' };
  const netId = () => Math.random().toString(36).slice(2, 10);

  // ---------- Arquiteturas guardadas no aparelho do mestre ----------
  const NET_KEY = () => chaveLocal('net-arquiteturas');
  function netLista() { try { const v = JSON.parse(localStorage.getItem(NET_KEY()) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
  function netGuardar(lista) { try { localStorage.setItem(NET_KEY(), JSON.stringify(lista)); return true; } catch { toast('Arquitetura NET', 'Não coube no aparelho. Apague alguma Arquitetura antiga.'); return false; } }
  function netSalvarArq(a) {
    const l = netLista(), i = l.findIndex((x) => x.id === a.id);
    a.ts = agora();
    if (i >= 0) l[i] = a; else l.unshift(a);
    const ok = netGuardar(l), r = netRun();
    // editando durante a Netrun: a da mesa também muda (o que já foi visto e vencido continua)
    if (ok && r && N.modo === 'editar' && r.arq.id === a.id) netGravar({ ...limpo(r), arq: limpo(a) });
    return ok;
  }
  const andarNovo = (tipo = 'senha') => ({ id: netId(), tipo, nome: '', dv: tipo === 'ice' || tipo === 'demonio' ? null : 6, rez: null, txt: '', pag: null });
  const arqNova = () => ({ id: netId(), nome: 'Nova Arquitetura', local: '', principal: [andarNovo('senha')], ramos: [], ligacoes: [] });
  // todos os andares com onde ficam no mapa: coluna 0 é o principal; cada galho tem a sua coluna e começa na linha de
  // baixo do andar de onde sai (que pode ser do principal ou de outro galho). `pai` é o andar de cima no caminho.
  function netCelulas(a) {
    const out = [], onde = new Map();
    (a.principal || []).forEach((x, i) => { const c = { a: x, col: 0, lin: i + 1, ramo: null, n: i + 1, pai: i ? a.principal[i - 1].id : null }; out.push(c); onde.set(x.id, c); });
    let falta = (a.ramos || []).slice(), col = 1;
    for (let volta = 0; falta.length && volta <= (a.ramos || []).length; volta++) {
      falta = falta.filter((r) => {
        const de = onde.get(r.de); if (!de) return true;
        const c0 = col++;
        r.andares.forEach((x, j) => { const c = { a: x, col: c0, lin: de.lin + 1 + j, ramo: r, n: de.lin + 1 + j, pai: j ? r.andares[j - 1].id : r.de }; out.push(c); onde.set(x.id, c); });
        return false;
      });
    }
    return out;
  }
  // ligações (pontes) entre dois andares de caminhos diferentes: o H
  const netLigacoes = (a) => { const ids = new Set(netCelulas(a).map((c) => c.a.id)); return (a.ligacoes || []).filter((l) => ids.has(l.a) && ids.has(l.b)); };
  // depois de apagar: galho sem andar ou pendurado num andar que sumiu sai junto; ligação de andar que sumiu também
  function netArrumar(a) {
    a.ramos = a.ramos || []; a.ligacoes = a.ligacoes || [];
    for (let k = 0; k < 20; k++) {
      const ids = new Set([...a.principal, ...a.ramos.flatMap((r) => r.andares)].map((x) => x.id));
      const antes = a.ramos.length;
      a.ramos = a.ramos.filter((r) => r.andares.length && ids.has(r.de));
      if (a.ramos.length === antes) break;
    }
    const ids = new Set(netCelulas(a).map((c) => c.a.id));
    a.ligacoes = a.ligacoes.filter((l) => ids.has(l.a) && ids.has(l.b) && l.a !== l.b);
  }
  const netTotal = (a) => netCelulas(a).length;
  const netAndar = (a, id) => netCelulas(a).find((c) => c.a.id === id) || null;
  // do gerador (Geradores › Arquitetura NET, lido do livro) pro editor
  function netTipoDe(t) {
    if (/senha|password/i.test(t)) return 'senha';
    if (/arquivo|file/i.test(t)) return 'arquivo';
    if (/n[óo] de controle|control node/i.test(t)) return 'no';
    if (/dem[ôo]nio|demon|\bimp\b|efreet|balron/i.test(t)) return 'demonio';
    return t && t !== '—' ? 'ice' : 'outro';
  }
  function netDoGerador(g) {
    const andar = (o) => { const m = /DV\s*(\d+)/i.exec(o || ''); const tipo = netTipoDe(o || ''); return { ...andarNovo(tipo), nome: (o || '').trim(), dv: m ? +m[1] : (tipo === 'ice' || tipo === 'demonio' ? null : 6) }; };
    const principal = g.principal.map((x) => andar(x.o));
    const ramos = g.galhos.map((r) => ({ id: netId(), de: (principal[r.de - 1] || principal[principal.length - 1]).id, andares: r.andares.map((x) => andar(x.o)) }));
    const pega = ([gi, i]) => (gi < 0 ? principal[i] : (ramos[gi] || { andares: [] }).andares[i]);
    const ligacoes = (g.ligacoes || []).map((l) => ({ a: (pega(l.a) || {}).id, b: (pega(l.b) || {}).id })).filter((l) => l.a && l.b);
    const nomes = { garfo: 'Garfo', tridente: 'Tridente', h: 'H' };
    return { id: netId(), nome: ['Arquitetura', nomes[g.formato], g.dif].filter(Boolean).join(' '), local: '', principal, ramos, ligacoes };
  }
  function netAbrirDoGerador(g) {
    const a = netDoGerador(g);
    netSalvarArq(a);
    N.edit = JSON.parse(JSON.stringify(a)); N.modo = 'editar'; N.sel = null; N.chave = '';
    S.ferrVer = 'netrun';
    if (S.aberto && S.sec === 'ferramentas') montar(); else abrir('ferramentas');
    toast('Arquitetura NET', 'Foi pro editor da Netrun e ficou salva no aparelho.');
  }

  // ---------- a Netrun na mesa ----------
  const netRun = () => (S.d.netrun && S.d.netrun.on ? S.d.netrun : null);
  const netPub = () => { const n = S.sess && vivo().netrun; return n && n.on ? n : null; };
  // o que a mesa recebe: só os andares mostrados (sem DV nem anotações do mestre)
  function netPublico(r) {
    const cels = netCelulas(r.arq), vistos = new Set(r.vistos || []), feitos = new Set(r.feitos || []);
    return {
      on: true, nome: r.arq.nome || 'Arquitetura', runner: r.runner || null, pos: r.pos || null, ts: agora(),
      andares: cels.filter((c) => vistos.has(c.a.id)).map((c) => ({ id: c.a.id, col: c.col, lin: c.lin, pai: vistos.has(c.pai) ? c.pai : null, tipo: c.a.tipo, nome: c.a.nome || '', rez: c.a.tipo === 'ice' || c.a.tipo === 'demonio' ? ((r.rez || {})[c.a.id] ?? c.a.rez ?? null) : null, feito: feitos.has(c.a.id) })),
      ligacoes: netLigacoes(r.arq).filter((l) => vistos.has(l.a) && vistos.has(l.b)).map((l) => ({ a: l.a, b: l.b })),
      // o caminho que continua depois de um andar visto aparece como "?", sem dizer o que é
      ocultos: cels.filter((c) => !vistos.has(c.a.id) && vistos.has(c.pai)).map((c, k) => ({ id: `q${k}`, col: c.col, lin: c.lin, pai: c.pai })),
    };
  }
  const limpo = (o) => JSON.parse(JSON.stringify(o));
  async function netGravar(r) {
    S.d.netrun = r; N.chave = '';
    const ok = await salvar(() => Promise.all([dok('mestreEstado', 'netrun').set(limpo(r)), vivoGravar({ netrun: r.on ? limpo(netPublico(r)) : { on: false, ts: agora() } })]));
    mudou();
    return ok;
  }
  async function netChat(texto) {
    const t = texto.slice(0, CHAT_MAX);
    return salvar(() => (salaAoVivo.ativo() ? salaAoVivo.enviar({ t: 'chat', texto: t }) : col('chat').add({ autor: S.me, texto: t, ts: agora() })));
  }
  // Interface do Netrunner: o Nível da Habilidade do Papel, quando o Papel é Netrunner
  function interfaceDe(dados) {
    if (!dados) return null;
    if (!/net\s*runner/i.test(dados.PAPEL || '') && !/interface/i.test(dados['HABILIDADE DO PAPEL'] || '')) return null;
    const n = parseInt(dados.NIVEL, 10);
    return Number.isFinite(n) ? n : null;
  }
  // Ações NET por Turno pela Interface (1–3: 2; 4–6: 3; 7–9: 4; 10: 5)
  const acoesPorTurno = (i) => (i >= 10 ? 5 : i >= 7 ? 4 : i >= 4 ? 3 : 2);
  const nomeRunner = (u) => (((fichaDe(u) || {}).dados || {}).NOME || '').trim() || nome(u);
  async function netComecar(a, runner) {
    if (!a || !runner) { toast('Netrun', 'Escolha a Arquitetura e o Netrunner.'); return; }
    const cels = netCelulas(a);
    const r = { on: true, arq: limpo(a), runner, pos: null, vistos: cels.length ? [cels[0].a.id] : [], feitos: [], rez: {}, ini: agora() };
    if (await netGravar(r)) netChat(`NET · ${nomeRunner(runner)} conectou em “${a.nome || 'Arquitetura'}”.`);
  }
  async function netEncerrar() {
    const r = netRun(); if (!r) return;
    if (!(await confirmar('Encerrar a Netrun? O mapa some da tela da mesa.', 'Encerrar'))) return;
    const feitos = (r.feitos || []).length;
    if (await netGravar({ ...r, on: false })) netChat(`NET · Netrun encerrada: ${feitos} ${feitos === 1 ? 'andar vencido' : 'andares vencidos'} de ${netTotal(r.arq)}.`);
    N.sel = null;
  }
  async function netMudar(fn, aviso) {
    const r = netRun(); if (!r) return;
    const novo = limpo(r); fn(novo);
    if (await netGravar(novo) && aviso) netChat(aviso);
  }
  // abre a página no leitor de Livros (o livro do mestre; o da Criação rápida, se não tiver o Livro Básico)
  async function netVerLivro(p) {
    const L = livroGer();
    if (!L || !window.__livroAbrir) { toast('Livros', 'Adicione o PDF do livro em Livros pra abrir a página.'); return; }
    const cr = window.__criacaoRapida;
    const pdf = cr && cr.paginaNoPdf ? await cr.paginaNoPdf(L, p) : p;
    if (S.aberto) fechar();
    if (typeof showPage === 'function') showPage(5);
    window.__livroAbrir(L, pdf);
  }

  // ---------- tela do mestre ----------
  function pintarNetrun() {
    const r = netRun();
    if (r && N.modo === 'lista') N.modo = 'mesa';
    if (!r && N.modo === 'mesa') N.modo = 'lista';
    const fichaR = r && fichaDe(r.runner);
    const chave = JSON.stringify([N.modo, N.sel, N.ligando, N.runner, N.arqMesa, r && r.ini, r && JSON.stringify([r.pos, r.vistos, r.feitos, r.rez]), fichaR && fichaR.dados && fichaR.dados.NIVEL, membrosSala().join()]);
    if (S.ui.net && S.ui.net.isConnected && N.chave === chave && N.modo !== 'editar') return;
    if (S.ui.net && S.ui.net.isConnected && N.modo === 'editar' && N.chave.startsWith('["editar"')) return; // o editor se pinta sozinho
    N.chave = chave;
    S.ui.net = h('div', { class: 'cm-net' });
    rc(S.ui.area, S.ui.net);
    if (N.modo === 'editar' && N.edit) netEditor(S.ui.net);
    else if (N.modo === 'mesa' && r) netMesa(S.ui.net, r);
    else netInicio(S.ui.net);
  }
  const repintarNet = () => { N.chave = ''; pintarNetrun(); };

  function netInicio(box) {
    const lista = netLista(), players = membrosSala();
    if (!N.runner || !players.includes(N.runner)) N.runner = players.find((u) => interfaceDe((fichaDe(u) || {}).dados) != null) || players[0] || null;
    if (!lista.some((a) => a.id === N.arqMesa)) N.arqMesa = lista[0] ? lista[0].id : null;
    const sel = h('select', { class: 'cm-net-sel', 'aria-label': 'Netrunner', onchange: (e) => { N.runner = e.target.value; } },
      players.length ? players.map((u) => h('option', { value: u, selected: u === N.runner, text: `${tituloFicha('player', u)}${interfaceDe((fichaDe(u) || {}).dados) != null ? ` · Interface ${interfaceDe(fichaDe(u).dados)}` : ''}` })) : h('option', { value: '', text: 'Nenhum player na mesa' }));
    const arqSel = h('select', { class: 'cm-net-sel', 'aria-label': 'Arquitetura', onchange: (e) => { N.arqMesa = e.target.value; } },
      lista.length ? lista.map((a) => h('option', { value: a.id, selected: a.id === N.arqMesa, text: `${a.nome || 'Arquitetura'} · ${netTotal(a)} andares` })) : h('option', { value: '', text: 'Nenhuma Arquitetura salva' }));
    const editar = (a) => { N.edit = limpo(a); N.modo = 'editar'; N.sel = null; N.ligando = null; repintarNet(); };
    const apagarArq = async (a) => { if (!(await confirmar(`Apagar “${a.nome || 'Arquitetura'}” deste aparelho?`, 'Apagar'))) return; netGuardar(netLista().filter((x) => x.id !== a.id)); repintarNet(); };
    const copiar = (a) => { netSalvarArq({ ...limpo(a), id: netId(), nome: `${a.nome || 'Arquitetura'} (cópia)` }); repintarNet(); };
    rc(box,
      nota('Netrun', 'Monte a Arquitetura NET aqui ou leve uma do gerador. Na mesa, a tela dos players mostra só os andares que você liberar; o Netrunner rola as Ações NET pela ficha e o resultado cai no chat.'),
      h('section', { class: 'cm-net-bloco' },
        h('div', { class: 'cm-faixa', text: 'Começar na mesa' }),
        h('div', { class: 'cm-ger-ctrl' }, campoG('Arquitetura', arqSel), campoG('Netrunner', sel)),
        h('div', { class: 'cm-row' }, btn('Começar Netrun', () => netComecar(netLista().find((a) => a.id === N.arqMesa), N.runner), 'cm-pri', !lista.length || !players.length))),
      h('section', { class: 'cm-net-bloco' },
        h('div', { class: 'cm-faixa', text: 'Arquiteturas neste aparelho' }),
        h('div', { class: 'cm-row' }, btn('＋ Nova Arquitetura', () => editar(arqNova())), SISTEMA.geradores ? btn('Gerar pelo livro ›', () => { S.ferrVer = 'geradores'; G.aba = 'net'; montar(); }) : null),
        lista.length ? h('div', { class: 'cm-net-lista' }, lista.map((a) => h('div', { class: 'cm-net-item' },
          h('div', { class: 'cm-net-item-txt' }, h('b', { text: a.nome || 'Arquitetura' }), h('small', { text: [a.local, `${netTotal(a)} andares`, a.ramos && a.ramos.length ? `${a.ramos.length} ${a.ramos.length === 1 ? 'galho' : 'galhos'}` : ''].filter(Boolean).join(' · ') })),
          h('div', { class: 'cm-row' }, btn('Editar', () => editar(a), 'cm-mini'), btn('Copiar', () => copiar(a), 'cm-mini'), btn('Apagar', () => apagarArq(a), 'cm-mini')))))
          : h('div', { class: 'cm-vazio', text: 'Nenhuma Arquitetura ainda. Crie uma ou gere pelo livro.' })));
  }

  // o mapa: o principal na primeira coluna, um galho por coluna, uma linha ligando cada andar ao de cima e as pontes
  // entre caminhos. No celular vira uma lista em árvore: cada galho entra com recuo logo depois do andar de onde sai.
  const netEstreito = () => window.matchMedia('(max-width: 640px)').matches;
  function netMapa(cels, celula, ligacoes = [], fantasmas = []) {
    const todas = [...cels, ...fantasmas.map((f) => ({ ...f, fantasma: true }))];
    const el = (c) => (c.fantasma ? h('div', { class: 'cm-ger-andar cm-net-andar cm-net-q', 'aria-label': 'Caminho ainda escondido' }, h('b', { text: '?' })) : celula(c));
    const ligasDe = (id) => ligacoes.filter((l) => l.a === id || l.b === id).map((l) => (l.a === id ? l.b : l.a));
    const nomeLin = new Map(cels.map((c) => [c.a.id, c.n || c.lin]));
    if (netEstreito()) {
      const filhos = new Map();
      todas.forEach((c) => { const k = c.pai || ''; if (!filhos.has(k)) filhos.set(k, []); filhos.get(k).push(c); });
      const out = [];
      const andar = (c, nivel) => {
        const pontes = c.fantasma ? [] : ligasDe(c.a.id);
        out.push(h('div', { class: `cm-net-li${nivel ? ' recuo' : ''}`, style: `--nivel:${nivel}`, role: 'listitem' }, el(c),
          pontes.length ? h('small', { class: 'cm-net-ponte-txt', text: `ponte com o andar ${pontes.map((p) => nomeLin.get(p)).join(', ')}` }) : null));
        const fs = (filhos.get(c.fantasma ? '-' : c.a.id) || []).slice().sort((x, y) => x.col - y.col);
        // o mesmo caminho segue no mesmo nível; quem abre outra coluna entra com recuo
        const segue = fs.find((f) => f.col === c.col), outros = fs.filter((f) => f !== segue);
        outros.forEach((f) => andar(f, nivel + 1));
        if (segue) andar(segue, nivel);
      };
      (filhos.get('') || []).forEach((c) => andar(c, 0));
      return h('div', { class: 'cm-net-lista-mapa', role: 'list', 'aria-label': 'Andares da Arquitetura' }, out);
    }
    const cols = Math.max(1, ...todas.map((c) => c.col + 1)), lins = Math.max(1, ...todas.map((c) => c.lin));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'cm-net-linhas'); svg.setAttribute('aria-hidden', 'true');
    const grade = h('div', { class: 'cm-ger-mapa cm-net-mapa', style: `grid-template-columns:repeat(${cols},minmax(140px,220px));grid-template-rows:repeat(${lins},auto)`, role: 'list', 'aria-label': 'Andares da Arquitetura' },
      todas.map((c) => h('div', { style: `grid-row:${c.lin};grid-column:${c.col + 1}`, role: 'listitem', class: 'cm-net-cel', 'data-id': c.fantasma ? c.id : c.a.id }, el(c))));
    const box = h('div', { class: 'cm-net-mapa-box' }, svg, grade);
    const desenhar = () => {
      if (!box.isConnected) return;
      const r = {};
      grade.querySelectorAll('.cm-net-cel').forEach((e) => { r[e.dataset.id] = { x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight }; });
      svg.setAttribute('width', grade.scrollWidth); svg.setAttribute('height', grade.scrollHeight);
      const caminhos = [];
      const linha = (d, cls) => caminhos.push(`<path class="${cls}" d="${d}"/>`);
      todas.forEach((c) => {
        const id = c.fantasma ? c.id : c.a.id, p = r[c.pai], f = r[id];
        if (!p || !f) return;
        const px = p.x + p.w / 2, pb = p.y + p.h, fx = f.x + f.w / 2, ft = f.y;
        if (Math.abs(px - fx) < 1) linha(`M${px} ${pb}V${ft}`, c.fantasma ? 'q' : '');
        else { const ym = (pb + ft) / 2; linha(`M${px} ${pb}V${ym}H${fx}V${ft}`, c.fantasma ? 'q' : ''); }
      });
      ligacoes.forEach((l) => {
        let A = r[l.a], B = r[l.b]; if (!A || !B) return;
        if (A.x > B.x) [A, B] = [B, A];
        const ya = A.y + A.h / 2, yb = B.y + B.h / 2, xa = A.x + A.w, xb = B.x;
        if (Math.abs(ya - yb) < 1) linha(`M${xa} ${ya}H${xb}`, 'ponte');
        else { const xm = (xa + xb) / 2; linha(`M${xa} ${ya}H${xm}V${yb}H${xb}`, 'ponte'); }
      });
      svg.innerHTML = caminhos.join('');
    };
    requestAnimationFrame(desenhar); setTimeout(desenhar, 40); // a aba em segundo plano não roda requestAnimationFrame
    if (window.ResizeObserver) new ResizeObserver(() => desenhar()).observe(grade);
    return box;
  }
  // passar de celular pra tela larga (ou o contrário) desenha o mapa de novo
  let netEstreitoAntes = netEstreito();
  window.addEventListener('resize', () => {
    const agoraE = netEstreito(); if (agoraE === netEstreitoAntes) return;
    netEstreitoAntes = agoraE;
    if (S.ui.net && S.ui.net.isConnected) { if (N.modo === 'editar') { N.chave = ''; S.ui.net.replaceChildren(); netEditor(S.ui.net); } else repintarNet(); }
    if (G.netBox && G.netBox.isConnected && G.aba === 'net') pintarNet(G.netBox);
    N.chaveFlut = ''; pintarNetFlut();
  });
  const rotAndar = (c) => `Andar ${c.n}${c.col ? ' · galho' : ''}`;
  const rotId = (a, id) => { const c = netAndar(a, id); return c ? `${rotAndar(c)} · ${c.a.nome || netTipoNome(c.a.tipo)}` : '—'; };

  function netEditor(box) {
    const a = N.edit, cels = netCelulas(a);
    const salvarEd = () => { if (netSalvarArq(limpo(a))) toast('Arquitetura NET', 'Salva neste aparelho.'); };
    const voltar = async () => {
      const salva = netLista().find((x) => x.id === a.id);
      const igual = (x) => JSON.stringify({ ...x, ramos: x.ramos || [], ligacoes: x.ligacoes || [], ts: 0 });
      if (!salva || igual(salva) !== igual(a)) {
        if (!(await confirmar('Sair sem salvar as mudanças?', 'Sair'))) return;
      }
      N.modo = netRun() ? 'mesa' : 'lista'; N.edit = null; N.sel = null; N.ligando = null; repintarNet();
    };
    const pinta = () => { box.replaceChildren(); netEditor(box); };
    const selC = N.sel && netAndar(a, N.sel);
    const nomeI = h('input', { class: 'cm-in', value: a.nome || '', maxlength: 60, 'aria-label': 'Nome da Arquitetura', oninput: (e) => { a.nome = e.target.value; } });
    const localI = h('input', { class: 'cm-in', value: a.local || '', maxlength: 80, placeholder: 'Ex.: escritório da corpo, 20º andar', 'aria-label': 'Onde fica', oninput: (e) => { a.local = e.target.value; } });
    a.ligacoes = a.ligacoes || [];
    const ligados = (x, y) => a.ligacoes.some((l) => (l.a === x && l.b === y) || (l.a === y && l.b === x));
    const alvo = (c) => N.ligando && c.a.id !== N.ligando && !ligados(N.ligando, c.a.id) && c.pai !== N.ligando && (netAndar(a, N.ligando) || {}).pai !== c.a.id;
    const tocar = (c) => {
      if (N.ligando) {
        if (!alvo(c)) return;
        a.ligacoes.push({ a: N.ligando, b: c.a.id }); N.sel = N.ligando; N.ligando = null;
        toast('Arquitetura NET', 'Ponte criada. Salve pra guardar.'); pinta(); return;
      }
      N.sel = N.sel === c.a.id ? null : c.a.id; pinta();
    };
    const mapa = netMapa(cels, (c) => h('button', { type: 'button', class: `cm-ger-andar cm-net-andar t-${c.a.tipo}${c.col ? ' galho' : ''}${N.sel === c.a.id ? ' sel' : ''}${alvo(c) ? ' alvo' : ''}`, 'aria-pressed': String(N.sel === c.a.id), onclick: () => tocar(c) },
      h('small', { text: `${rotAndar(c)} · ${netTipoNome(c.a.tipo)}${alvo(c) ? ' · toque pra ligar' : ''}` }), h('b', { text: c.a.nome || netTipoNome(c.a.tipo) }),
      h('span', { class: 'cm-net-dv', text: [c.a.dv ? `DV ${c.a.dv}` : '', c.a.rez ? `REZ ${c.a.rez}` : ''].filter(Boolean).join(' · ') })), netLigacoes(a));
    rc(box,
      h('div', { class: 'cm-row cm-net-topo' }, btn('← Voltar', voltar), btn('Salvar', salvarEd, 'cm-pri')),
      h('div', { class: 'cm-ger-ctrl' }, campoG('Nome', nomeI), campoG('Onde fica', localI)),
      h('p', { class: 'cm-ger-dica cm-ger-resumo', text: `${cels.length} andares · ${a.ramos.length ? `${a.ramos.length} ${a.ramos.length === 1 ? 'galho' : 'galhos'}` : 'sem galhos'}${a.ligacoes.length ? ` · ${a.ligacoes.length} ${a.ligacoes.length === 1 ? 'ponte' : 'pontes'}` : ''} · ${N.ligando ? 'toque no andar de destino da ponte' : 'toque num andar pra mexer'}` }),
      mapa,
      selC ? netPainelAndar(a, selC, pinta) : h('div', { class: 'cm-row' }, btn('＋ Andar no fim', () => { const x = andarNovo('ice'); a.principal.push(x); N.sel = x.id; pinta(); })));
  }
  function netPainelAndar(a, c, pinta) {
    const x = c.a, lista = c.ramo ? c.ramo.andares : a.principal, i = lista.indexOf(x);
    const num = (rot, k, max) => campoG(rot, h('input', { class: 'cm-ger-num', type: 'number', min: 0, max, value: x[k] ?? '', inputmode: 'numeric', oninput: (e) => { const v = parseInt(e.target.value, 10); x[k] = Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : null; } }));
    const tipoSeg = segDe(NET_TIPOS, x.tipo, (t) => { x.tipo = t; if ((t === 'ice' || t === 'demonio') && x.dv === 6) x.dv = null; pinta(); }, 'Tipo do andar');
    const mover = (d) => { const j = i + d; if (j < 0 || j >= lista.length) return; [lista[i], lista[j]] = [lista[j], lista[i]]; pinta(); };
    const abaixo = () => { const n = andarNovo(x.tipo === 'senha' ? 'arquivo' : 'senha'); lista.splice(i + 1, 0, n); N.sel = n.id; pinta(); };
    const galho = () => { const n = andarNovo('ice'); a.ramos.push({ id: netId(), de: x.id, andares: [n] }); N.sel = n.id; pinta(); };
    const tirar = () => {
      if (!c.ramo && a.principal.length === 1) { toast('Arquitetura NET', 'A Arquitetura precisa de pelo menos um andar.'); return; }
      // galhos que saíam daqui passam pro andar de cima no mesmo caminho (ou somem, se não tem)
      const cima = c.pai;
      lista.splice(i, 1);
      a.ramos.forEach((r) => { if (r.de === x.id && cima) r.de = cima; });
      netArrumar(a);
      N.sel = null; pinta();
    };
    const ligar = () => { N.ligando = N.ligando === x.id ? null : x.id; pinta(); };
    const desligar = (l) => { a.ligacoes = a.ligacoes.filter((y) => y !== l); pinta(); };
    const minhas = (a.ligacoes || []).filter((l) => l.a === x.id || l.b === x.id);
    const sai = c.pai ? `Sai do ${rotId(a, c.pai).toLowerCase()}.` : 'Primeiro andar: é onde o Netrunner entra.';
    return h('section', { class: 'cm-net-painel', 'aria-label': `Andar ${c.n}` },
      h('div', { class: 'cm-faixa', text: `${rotAndar(c)} · ${netTipoNome(x.tipo)}` }),
      campoG('Tipo', tipoSeg),
      h('div', { class: 'cm-ger-ctrl' },
        campoG('Nome', h('input', { class: 'cm-in', value: x.nome || '', maxlength: 60, placeholder: x.tipo === 'ice' ? 'Ex.: Hellhound' : x.tipo === 'demonio' ? 'Ex.: Imp' : '', oninput: (e) => { x.nome = e.target.value; } })),
        num('DV', 'dv', 30), x.tipo === 'ice' || x.tipo === 'demonio' ? num('REZ', 'rez', 99) : null, num('Página no livro', 'pag', 999)),
      campoG(x.tipo === 'arquivo' ? 'O que tem no Arquivo' : x.tipo === 'no' ? 'O que ele controla' : 'Anotações (só você vê)',
        h('textarea', { class: 'cm-ta', rows: 3, maxlength: 1500, oninput: (e) => { x.txt = e.target.value; } }, x.txt || '')),
      h('p', { class: 'cm-ger-dica', text: sai }),
      N.ligando === x.id ? h('div', { class: 'cm-net-aviso', role: 'status' }, 'Toque no andar de destino, em outro caminho. Os que podem receber a ponte estão tracejados. ', btn('Cancelar', ligar, 'cm-mini')) : null,
      minhas.length ? h('div', { class: 'cm-net-ligas' }, h('b', { text: 'Pontes' }), minhas.map((l) => h('div', { class: 'cm-row' },
        h('span', { text: `↔ ${rotId(a, l.a === x.id ? l.b : l.a)}` }), btn('Desfazer ponte', () => desligar(l), 'cm-mini')))) : null,
      h('div', { class: 'cm-row' },
        btn('Andar abaixo', abaixo, 'cm-mini'), btn('Galho daqui', galho, 'cm-mini'), btn(N.ligando === x.id ? 'Cancelar ponte' : 'Ligar a outro andar', ligar, 'cm-mini'),
        btn('Subir', () => mover(-1), 'cm-mini', i === 0), btn('Descer', () => mover(1), 'cm-mini', i === lista.length - 1),
        x.pag ? btn('Ver no livro', () => netVerLivro(x.pag), 'cm-mini') : null,
        btn('Apagar andar', tirar, 'cm-mini')));
  }

  function netMesa(box, r) {
    const cels = netCelulas(r.arq), vistos = new Set(r.vistos || []), feitos = new Set(r.feitos || []);
    const iface = interfaceDe((fichaDe(r.runner) || {}).dados);
    const selC = N.sel && netAndar(r.arq, N.sel);
    const mapa = netMapa(cels, (c) => {
      const rez = (r.rez || {})[c.a.id] ?? c.a.rez;
      return h('button', { type: 'button', class: `cm-ger-andar cm-net-andar t-${c.a.tipo}${c.col ? ' galho' : ''}${vistos.has(c.a.id) ? ' visto' : ' oculto'}${feitos.has(c.a.id) ? ' feito' : ''}${r.pos === c.a.id ? ' aqui' : ''}${N.sel === c.a.id ? ' sel' : ''}`,
        'aria-pressed': String(N.sel === c.a.id), onclick: () => { N.sel = N.sel === c.a.id ? null : c.a.id; repintarNet(); } },
      h('small', { text: `${rotAndar(c)}${r.pos === c.a.id ? ' · Netrunner aqui' : ''}${vistos.has(c.a.id) ? '' : ' · escondido'}` }),
      h('b', { text: c.a.nome || netTipoNome(c.a.tipo) }),
      h('span', { class: 'cm-net-dv', text: [netTipoNome(c.a.tipo), c.a.dv ? `DV ${c.a.dv}` : '', rez != null ? `REZ ${rez}` : '', feitos.has(c.a.id) ? 'vencido' : ''].filter(Boolean).join(' · ') }));
    }, netLigacoes(r.arq));
    let painel = null;
    if (selC) {
      const x = selC.a, id = x.id, rez = (r.rez || {})[id] ?? x.rez, temRez = x.tipo === 'ice' || x.tipo === 'demonio';
      const nomeA = x.nome || netTipoNome(x.tipo);
      painel = h('section', { class: 'cm-net-painel', 'aria-label': rotAndar(selC) },
        h('div', { class: 'cm-faixa', text: `${rotAndar(selC)} · ${nomeA}` }),
        x.txt ? h('p', { class: 'cm-net-txt', text: x.txt }) : null,
        h('div', { class: 'cm-row' },
          btn(r.pos === id ? 'Netrunner está aqui' : 'Netrunner aqui', () => netMudar((n) => { n.pos = id; if (!n.vistos.includes(id)) n.vistos.push(id); }, `NET · ${nomeRunner(r.runner)} chegou no ${rotAndar(selC).toLowerCase()}: ${nomeA}.`), 'cm-pri', r.pos === id),
          btn(vistos.has(id) ? 'Esconder da mesa' : 'Mostrar pra mesa', () => netMudar((n) => { n.vistos = vistos.has(id) ? n.vistos.filter((v) => v !== id) : [...n.vistos, id]; })),
          btn(feitos.has(id) ? 'Desfazer vencido' : 'Vencido', () => netMudar((n) => { n.feitos = feitos.has(id) ? n.feitos.filter((v) => v !== id) : [...n.feitos, id]; if (!n.vistos.includes(id)) n.vistos.push(id); },
            feitos.has(id) ? null : `NET · ${nomeA} (${rotAndar(selC).toLowerCase()}) vencido.`)),
          x.pag ? btn('Ver no livro', () => netVerLivro(x.pag)) : null),
        temRez ? h('div', { class: 'cm-row cm-net-rez' }, h('b', { text: `REZ ${rez ?? '—'}` }),
          btn('−1', () => netMudar((n) => { n.rez = { ...(n.rez || {}), [id]: Math.max(0, (rez || 0) - 1) }; }), 'cm-mini'),
          btn('−5', () => netMudar((n) => { n.rez = { ...(n.rez || {}), [id]: Math.max(0, (rez || 0) - 5) }; }), 'cm-mini'),
          btn('+1', () => netMudar((n) => { n.rez = { ...(n.rez || {}), [id]: (rez || 0) + 1 }; }), 'cm-mini')) : null);
    }
    rc(box,
      h('div', { class: 'cm-net-vivo' },
        h('div', { class: 'cm-net-vivo-txt' }, h('b', { text: r.arq.nome || 'Arquitetura' }),
          h('small', { text: `Netrunner: ${tituloFicha('player', r.runner)}${iface != null ? ` · Interface ${iface} · ${acoesPorTurno(iface)} Ações NET por Turno` : ''} · ${vistos.size} de ${cels.length} andares na tela da mesa · ${feitos.size} vencidos` })),
        h('div', { class: 'cm-row' },
          btn('Mostrar tudo', () => netMudar((n) => { n.vistos = cels.map((c) => c.a.id); }), 'cm-mini'),
          btn('Editar Arquitetura', () => { N.edit = limpo(r.arq); N.modo = 'editar'; N.sel = null; repintarNet(); }, 'cm-mini'),
          btn('Encerrar Netrun', netEncerrar, 'cm-mini'))),
      h('p', { class: 'cm-ger-dica', text: 'Andares tracejados estão escondidos da mesa. Toque num andar pra pôr o Netrunner nele, mostrar, marcar como vencido ou mexer no REZ.' }),
      mapa, painel);
  }
  // ---------- painel do player (por cima da ficha e da Comunidade) ----------
  const netFlut = h('div', { class: 'cm-net-flut', hidden: true });
  document.body.append(netFlut);
  async function netRolar(acao) {
    if (N.rolando) return;
    const i = N.interface;
    if (i == null || !Number.isFinite(i)) { toast('Netrun', 'Preencha a sua Interface.'); return; }
    N.rolando = true;
    const d = () => 1 + Math.floor(Math.random() * 10);
    const r1 = d(); let extra = 0, obs = '';
    if (r1 === 10) { extra = d(); obs = ` · crítico: +${extra}`; }
    else if (r1 === 1) { extra = -d(); obs = ` · falha crítica: ${extra}`; }
    const total = r1 + extra + i;
    await netChat(`NET · ${acao}: 1d10 (${r1})${obs} + Interface ${i} = ${total}`);
    N.rolando = false;
    toast(acao, `Total ${total}. O mestre decide o resultado.`);
  }
  function pintarNetFlut() {
    const n = (!S.mestre || S.comoPlayer) ? netPub() : null;
    if (!n) { netFlut.hidden = true; N.chaveFlut = ''; return; }
    const sou = n.runner === S.me;
    if (sou && N.interface == null) { try { N.interface = interfaceDe(window.__fichaColetar && window.__fichaColetar()); } catch { /* ok */ } }
    const chave = JSON.stringify([n, N.aberto, sou]);
    if (!netFlut.hidden && N.chaveFlut === chave) return;
    N.chaveFlut = chave; netFlut.hidden = false;
    const alternar = () => { N.aberto = !N.aberto; N.chaveFlut = ''; pintarNetFlut(); };
    const cab = h('button', { type: 'button', class: 'cm-net-flut-cab', 'aria-expanded': String(N.aberto), onclick: alternar },
      h('span', { class: 'cm-net-led' }), h('b', { text: 'NET ao vivo' }), h('small', { text: sou ? 'você está conectado' : `${nome(n.runner)} na rede` }), icone(N.aberto ? 'seta-baixo' : 'proximo'));
    if (!N.aberto) { rc(netFlut, cab); return; }
    const cels = (n.andares || []).map((x) => ({ a: x, col: x.col, lin: x.lin, n: x.lin, pai: x.pai }));
    const mapa = cels.length ? netMapa(cels, (c) => h('div', { class: `cm-ger-andar cm-net-andar t-${c.a.tipo}${c.col ? ' galho' : ''}${c.a.feito ? ' feito' : ''}${n.pos === c.a.id ? ' aqui' : ''}` },
      h('small', { text: `${rotAndar(c)}${n.pos === c.a.id ? ' · você está aqui' : ''}` }), h('b', { text: c.a.nome || netTipoNome(c.a.tipo) }),
      h('span', { class: 'cm-net-dv', text: [netTipoNome(c.a.tipo), c.a.rez != null ? `REZ ${c.a.rez}` : '', c.a.feito ? 'vencido' : ''].filter(Boolean).join(' · ') })), n.ligacoes || [], n.ocultos || [])
      : h('div', { class: 'cm-vazio', text: 'Nenhum andar à vista ainda.' });
    const aqui = cels.find((c) => c.a.id === n.pos), qs = (n.ocultos || []).length;
    const onde = h('p', { class: 'cm-ger-dica cm-net-onde', text: [aqui ? `Você está no andar ${aqui.lin}: ${aqui.a.nome || netTipoNome(aqui.a.tipo)}.` : '', qs ? `${qs} ${qs === 1 ? 'caminho escondido' : 'caminhos escondidos'} à frente (?). Desbravar revela.` : ''].filter(Boolean).join(' ') });
    let acoes = null;
    if (sou) {
      const ifc = h('input', { class: 'cm-ger-num', type: 'number', min: 1, max: 10, value: N.interface ?? '', inputmode: 'numeric', 'aria-label': 'Interface', oninput: (e) => { const v = parseInt(e.target.value, 10); N.interface = Number.isFinite(v) ? v : null; } });
      acoes = h('div', { class: 'cm-net-acoes' },
        h('div', { class: 'cm-ger-ctrl' }, campoG('Interface', ifc), h('p', { class: 'cm-ger-dica', text: N.interface ? `${acoesPorTurno(N.interface)} Ações NET por Turno` : 'Nível da Habilidade do Papel' })),
        h('div', { class: 'cm-net-bts' }, NET_ACOES.map(([a, dica]) => h('button', { type: 'button', class: 'cm-btn cm-net-acao', title: dica, onclick: () => netRolar(a) }, h('b', { text: a }), h('small', { text: dica })))));
    }
    rc(netFlut, cab, h('div', { class: 'cm-net-flut-corpo' }, h('div', { class: 'cm-faixa', text: n.nome || 'Arquitetura' }), onde.textContent ? onde : null, mapa, acoes));
  }
  aoEsc(52, () => { if (!N.ligando || N.modo !== 'editar' || !S.ui.net || !S.ui.net.isConnected) return false; N.ligando = null; S.ui.net.replaceChildren(); netEditor(S.ui.net); return true; });
  aoEsc(50, () => { if (netFlut.hidden || !N.aberto) return false; N.aberto = false; N.chaveFlut = ''; pintarNetFlut(); return true; });
  window.__netrunTeste = { lista: netLista, doGerador: netDoGerador, celulas: netCelulas, publico: netPublico, arrumar: netArrumar, interfaceDe, acoesPorTurno };
