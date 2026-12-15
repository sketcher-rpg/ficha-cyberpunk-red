  // ---------- NOVIDADES / notificações ----------
  function itens() {
    const me = S.me, it = [];
    if (!S.sess) return it;
    const add = (sec, id, ts, txt, autor, abrirFn) => { if (!ts || (autor && autor === me)) return; it.push({ sec, id, ts, txt, abrirFn }); };
    (S.d.quadro || []).filter((q) => q.tipo !== 'traco').forEach((q) => add('historia', 'q' + q.id, q.ts, `${q.autor === S.sess.gm ? 'O mestre' : nome(q.autor)} pôs ${q.tipo === 'imagem' ? 'uma imagem' : 'um texto'} na história`, q.autor));
    if (S.d.mapa && S.d.mapa.ts) add('historia', 'mapa', S.d.mapa.ts, 'O mestre atualizou a cidade', S.d.mapa.autor);
    S.d.locais.forEach((l) => add('historia', 'l' + l.id, l.ts, `${TIPOS_LOCAL[l.tipo] || 'Local'}: ${l.nome}`, l.autor));
    S.d.npcs.filter((n) => S.mestre || !n.oculto).forEach((n) => add('npcs', 'n' + n.id, n.ts, `NPC: ${n.nome}`, n.autor, () => { S.npcAberto = n.id; }));
    if (S.mestre) S.d.conversas.forEach((c) => { if (c.ultimoDe === 'jogador') add('npcs', 'cv' + c.id + c.ultimoTs, c.ultimoTs, `${nome(c.id)} → ${npcNome(c.ultimoNpc)}: “${corte(c.ultimoTexto, 50)}”`, null, () => { abrirThread(c.id); }); });
    else S.d.msgs.forEach((m) => { if (m.de === 'npc') add('npcs', 'm' + m.id, m.ts, `${npcNome(m.npc)} respondeu: “${corte(m.texto, 50)}”`, null, () => { S.chatNpc = m.npc; S.npcAberto = m.npc; }); });
    S.d.chat.forEach((m) => add('chat', 'c' + m.id, m.ts, `${m.autor === S.sess.gm ? 'Mestre' : nome(m.autor)}: “${corte(m.texto, 60)}”`, m.autor));
    S.d.missoes.forEach((m) => add('missoes', 'ms' + m.id, m.ts, `Missão${m.status === 'concluida' ? ' concluída' : ''}: ${m.titulo}`, m.autor));
    if (S.mestre) S.d.aceites.forEach((a) => add('missoes', 'a' + a.id + a.ts, a.ts, `${nome(a.autor)} ${a.estado === 'entregue' ? 'entregou' : 'aceitou'} uma missão`, a.autor));
    const r = S.me && S.d.rep[S.me];
    if (r && r.ts) add('perfil', 'rep' + r.ts, r.ts, 'O mestre mexeu na sua reputação', r.autor === me ? null : r.autor);
    return it.sort((a, b) => b.ts - a.ts);
  }
  function irPara(x) { abrir(x.sec); if (x.abrirFn) { x.abrirFn(); atualizar(); } }
  // a História juntou o Mural e o Mapa: o que já tinha sido visto lá continua visto
  const vistoEm = (sec) => (S.visto[sec] || (sec === 'historia' ? Math.max(S.visto.mural || 0, S.visto.mapa || 0) : 0));
  const naoVistos = () => (S.visto ? itens().filter((x) => x.ts > vistoEm(x.sec)) : []);
  function badges() {
    const nv = naoVistos();
    const por = {};
    nv.forEach((x) => { por[x.sec] = (por[x.sec] || 0) + 1; });
    por.novidades = nv.length;
    const lob = contaLobby();
    const fmt = (n) => (n ? (n > 99 ? '99+' : String(n)) : '');
    document.querySelectorAll('[data-n]').forEach((b) => { b.textContent = fmt(por[b.dataset.n] || 0); });
    document.querySelectorAll('[data-lob]').forEach((b) => { b.textContent = fmt(lob); });
    document.querySelectorAll('[data-total]').forEach((b) => { b.textContent = fmt(nv.length + lob); });
    pintarSino(); pintarConta();
    // avisos de coisas que chegaram agora (só depois da primeira carga)
    if (buscandoNomes) return;
    if (!S.conhecidos) { if (S.visto && [...S.carregou].filter((k) => !k.startsWith('lob:')).length >= 6) { S.conhecidos = new Set(itens().map((x) => x.sec + x.id + x.ts)); } return; }
    const novos = nv.filter((x) => !S.conhecidos.has(x.sec + x.id + x.ts));
    itens().forEach((x) => S.conhecidos.add(x.sec + x.id + x.ts));
    const mostrar = novos.filter((x) => !(S.aberto && S.sec === x.sec));
    mostrar.slice(0, 3).forEach((x) => toast(NOME_SEC[x.sec], x.txt, () => irPara(x)));
    if (mostrar.length > 3) toast('Novidades', `Mais ${mostrar.length - 3} coisas novas`, () => { abrir(); alternarSino(true); });
  }
  let tVisto = null;
  function marcarVisto(sec) {
    if (!S.visto || !S.me || sec === 'novidades') return;
    const max = Math.max(0, ...itens().filter((x) => x.sec === sec).map((x) => x.ts));
    if (!max || vistoEm(sec) >= max) return;
    S.visto = { ...S.visto, [sec]: max };
    badges();
    clearTimeout(tVisto);
    tVisto = setTimeout(() => salvarVisto(), 1200);
  }
  let gravandoVisto = false;
  async function salvarVisto() {
    if (gravandoVisto) { tVisto = setTimeout(salvarVisto, 800); return; }
    gravandoVisto = true;
    try { await S.db.doc(`data/users/${S.me}/visto-${S.sess.id}`).set({ ...S.visto }); } catch { /* sem permissão de escrita: os avisos ficam só nesta visita */ }
    gravandoVisto = false;
  }
  function marcarTudo() {
    if (!S.visto) return;
    const v = { ...S.visto };
    for (const x of itens()) v[x.sec] = Math.max(v[x.sec] || 0, x.ts);
    S.visto = v; badges(); salvarVisto(); atualizar();
  }

  const SECOES = {};
  // painel suspenso preso no botão que abriu (barra de cima; na ficha deitada, a barra fica na lateral)
  function ancorar(p, b) {
    const r = b.getBoundingClientRect();
    p.style.left = p.style.right = p.style.top = '';
    if (document.body.classList.contains('land') && b.closest('.toolbar')) { p.style.left = Math.round(r.right + 8) + 'px'; p.style.top = Math.round(Math.max(8, Math.min(r.top, innerHeight - 320))) + 'px'; }
    else { const w = p.offsetWidth || 340; p.style.left = Math.round(Math.max(6, Math.min(r.right - w, innerWidth - w - 6))) + 'px'; p.style.top = Math.round(r.bottom + 8) + 'px'; }
  }
  const visivel = (b) => !!b && !b.hidden && b.getClientRects().length > 0;
  const botaoPadrao = (lista) => lista.find(visivel) || lista[0];
  let ancS = null, ancC = null;
  function alternarSino(abre, b) {
    const quer = abre === undefined ? sinoPainel.hidden : !!abre;
    if (quer) { if (!contaPainel.hidden) alternarConta(false); ancS = visivel(b) ? b : botaoPadrao(sinos); }
    sinoPainel.hidden = !quer;
    sinos.forEach((x) => { const on = quer && x === ancS; x.setAttribute('aria-expanded', String(on)); x.classList.toggle('on', on); });
    if (quer) { ancorar(sinoPainel, ancS); pintarSino(); }
  }
  // o tamanho dos botões mudou: o botão da conta mudou de tamanho, o painel acompanha
  addEventListener('sk-botoes', () => { if (!contaPainel.hidden && ancC) ancorar(contaPainel, ancC); });
  function alternarConta(abre, b) {
    const quer = abre === undefined ? contaPainel.hidden : !!abre;
    if (quer) { if (!sinoPainel.hidden) alternarSino(false); ancC = visivel(b) ? b : botaoPadrao(contas); }
    contaPainel.hidden = !quer;
    contas.forEach((x) => { const on = quer && x === ancC; x.setAttribute('aria-expanded', String(on)); x.classList.toggle('on', on); });
    if (quer) { ancorar(contaPainel, ancC); pintarConta(); ligarVisor(contaPainel); } else desligarVisor(contaPainel);
  }
  // ----- o menu da conta abre como um visor ligando (estilos/comunidade/conta-visor.css) -----
  // uma linha acende embaixo do botão, o vidro desce aos trancos com a linha de varredura na borda, as partes entram
  // uma atrás da outra tremendo e os títulos se decifram de símbolos. Só ao abrir; sem isso pra quem pede menos movimento.
  const SIMB_VISOR = '01<>/\\|[]{}#%&$*+=_?!^~';
  let visorT = 0, visorTx = null;
  function desligarVisor(p) {
    clearTimeout(visorT); p.classList.remove('cv-abre');
    if (visorTx) { visorTx.forEach((x) => { if (x.el.isConnected && x.el.textContent !== x.t) x.el.textContent = x.t; }); visorTx = null; }
  }
  function ligarVisor(p) {
    desligarVisor(p);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const partes = [...p.children];
    partes.forEach((c, i) => c.style.setProperty('--i', i));
    void p.offsetWidth; // recomeça se abrir de novo logo em seguida
    p.classList.add('cv-abre');
    const tx = visorTx = [...p.querySelectorAll('.cm-conta-rot, .cm-conta-id b')].filter((el) => el.childElementCount === 0)
      .map((el) => ({ el, t: el.textContent, i: Math.max(0, partes.indexOf(el.closest('#cm-conta-painel > *'))) }));
    const ini = performance.now();
    let ult = 0;
    const passo = (agora) => {
      if (visorTx !== tx) return;
      if (agora - ult >= 40) { // trancos, não liso
        ult = agora;
        let falta = false;
        for (const x of tx) {
          if (!x.el.isConnected) continue;
          const k = Math.min(1, Math.max(0, (agora - ini - 120 - x.i * 45) / 280));
          if (k < 1) falta = true;
          const n = Math.floor(k * x.t.length);
          x.el.textContent = [...x.t].map((c, j) => (c === ' ' || j < n ? c : SIMB_VISOR[Math.floor(Math.random() * SIMB_VISOR.length)])).join('');
        }
        if (!falta) { visorTx = null; return; }
      }
      requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
    visorT = setTimeout(() => desligarVisor(p), 120 + partes.length * 45 + 520);
  }
  function pintarSino() {
    if (sinoPainel.hidden) return;
    const nv = S.sess ? naoVistos() : [];
    const kNv = new Set(nv.map((x) => x.sec + '|' + x.id + '|' + x.ts));
    const recentes = S.sess ? itens().filter((x) => !kNv.has(x.sec + '|' + x.id + '|' + x.ts)).slice(0, 12) : [];
    const linha = (x, velho) => h('button', { type: 'button', class: 'cm-linha' + (velho ? ' cm-velho' : ''), onclick: () => { alternarSino(false); irPara(x); } },
      h('span', { class: 'cm-rot', text: NOME_SEC[x.sec] || '' }), h('span', { class: 'cm-linha-txt', text: x.txt }), h('span', { class: 'cm-quando', text: quando(x.ts) }));
    // pedidos de entrada nas sessões do mestre aparecem em qualquer tela
    const pedidos = [];
    S.lob.minhas.filter((ss) => !ss.encerrada).forEach((ss) => pendentesDe(ss).filter((x) => x.estado === 'pendente').forEach((x) => pedidos.push(
      h('button', { type: 'button', class: 'cm-linha', onclick: () => { alternarSino(false); irGerenciar(ss.id); } },
        h('span', { class: 'cm-rot', text: 'Pedido' }), h('span', { class: 'cm-linha-txt' }, spanNome(x.uid), ` quer entrar em “${ss.nome}”`), h('span', { class: 'cm-quando', text: x.it && x.it.ts ? quando(x.it.ts) : '' })))));
    rc(sinoPainel,
      h('div', { class: 'cm-sino-hd' }, h('span', { text: S.sess ? 'Novidades · ' + (S.sess.nome || 'Sessão') : 'Novidades' }), nv.length ? btn('Marcar como visto', () => { marcarTudo(); pintarSino(); }, 'cm-mini') : null),
      h('div', { class: 'cm-sino-lista' },
        pedidos.length ? [h('div', { class: 'cm-divisa', text: 'Pedidos de entrada' }), ...pedidos] : null,
        nv.length ? [pedidos.length ? h('div', { class: 'cm-divisa', text: 'Na sessão' }) : null, ...nv.slice(0, 60).map((x) => linha(x))]
          : !pedidos.length ? h('div', { class: 'cm-vazio', text: S.sess ? 'Nada novo.' : 'Nada novo. Quando você estiver numa sessão, as novidades da mesa aparecem aqui.' }) : null,
        recentes.length ? [h('div', { class: 'cm-divisa', text: 'Já visto' }), ...recentes.map((x) => linha(x, true))] : null));
  }
  function irGerenciar(sid) { fecharPops(); if (S.sess && !mestreDeVerdade()) sairSala(); if (S.lob.papel !== 'mestre') trocarPapel('mestre'); S.lob.ger = sid; irLobby(); }

