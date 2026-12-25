  // ----- marca no canto da tela: em qual ficha o mestre está -----
  // o mestre vê o nome da ficha aberta; o player vê um aviso quando o mestre está na ficha dele
  const OLHO_MARCA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/></svg>';
  const marca = h('div', { class: 'cm-marca', hidden: true, role: 'status', 'aria-live': 'polite' });
  const tituloT = h('button', { type: 'button', class: 'cm-tb-ficha', hidden: true, title: 'Abrir o painel de fichas', onclick: () => { S.ladoFechado = false; pintarRemota(); } });
  const VENDO_VALE = 180000; // o aviso do player some se o mestre parar de dar sinal por 3 min
  let vendoEnviado = null, tVendo = 0;
  function avisarVendo() {
    clearTimeout(tVendo);
    if (!S.sess || !S.mestre || !S.db) return;
    const v = R.id && R.tipo === 'player' ? R.id : null;
    if (v || vendoEnviado) vivoGravar({ vendo: v, vendoTs: v ? agora() : 0 }).catch(() => {});
    vendoEnviado = v;
    if (v) tVendo = setTimeout(avisarVendo, 60000);
  }
  addEventListener('pagehide', () => { if (vendoEnviado && S.sess && S.mestre) { try { vivoGravar({ vendo: null, vendoTs: 0 }).catch(() => {}); } catch { /* ok */ } } });
  function pintarMarca() {
    let conteudo = null, cls = '';
    if (R.id && S.mestre && !S.aberto) {
      cls = 'cm-marca-mestre';
      conteudo = [h('span', { class: 'cm-marca-tag cm-ml-' + R.tipo, text: SIGLA[R.tipo] }),
        h('span', { class: 'cm-marca-txt' }, h('small', { text: R.tipo === 'player' ? 'Você está na ficha do player' : 'Você está na ficha de ' + TIPOS_FICHA[R.tipo].toLowerCase() }), h('b', { text: tituloFicha(R.tipo, R.id) }))];
    } else if (S.sess && !S.mestre && vivo().vendo === S.me && agora() - (vivo().vendoTs || 0) < VENDO_VALE) {
      cls = 'cm-marca-player';
      conteudo = [(() => { const o = h('span', { class: 'cm-marca-olho' }); o.innerHTML = OLHO_MARCA; return o; })(), h('span', { class: 'cm-marca-txt' }, h('small', { text: 'Ao vivo' }), h('b', { text: 'O mestre está na sua ficha' }))];
    }
    marca.hidden = !conteudo;
    marca.className = 'cm-marca ' + cls;
    marca.onclick = cls === 'cm-marca-mestre' ? () => { S.ladoFechado = false; pintarRemota(); } : null;
    marca.title = cls === 'cm-marca-mestre' ? 'Abrir o painel de fichas' : '';
    if (conteudo) rc(marca, conteudo);
    // na barra de cima, no lugar do nome do site: a ficha que o mestre está mexendo
    const naFicha = !!(R.id && S.mestre);
    tituloT.hidden = !naFicha;
    document.body.classList.toggle('cm-tb-remota', naFicha);
    if (naFicha) rc(tituloT, h('span', { class: 'cm-marca-tag cm-ml-' + R.tipo, text: SIGLA[R.tipo] }),
      h('span', { class: 'cm-tb-ficha-txt' }, h('small', { text: 'Ficha de ' + TIPOS_FICHA[R.tipo].toLowerCase() + (morta(R.tipo, R.id) ? ' · morta' : '') }), h('b', { text: tituloFicha(R.tipo, R.id) })));
  }
  setInterval(pintarMarca, 20000);
  const barraR = h('div', { id: 'cm-remota', hidden: true, role: 'region', 'aria-label': 'Ficha aberta pelo mestre' });
  function abrirFicha(tipo, id, nova) {
    if (!S.sess || !S.mestre || (!nova && !registroDe(tipo, id))) return;
    sairGuardada(false);
    sairRemota(false);
    R.tipo = tipo; R.id = id; R.base = R.horas = null;
    R.ref = refFicha(tipo, id);
    window.__fichaRemota = {
      salvou: (d) => { R.pend = limparDados(d); clearTimeout(R.t); R.t = setTimeout(enviarRemota, 600); },
      sair: () => sairRemota(true),
    };
    document.body.classList.add('cm-remota');
    R.unsub = R.ref.onSnapshot((s) => {
      if (!s.exists) { if (R.base === null && nova) return; toast('Ficha', 'Essa ficha não existe mais.'); sairRemota(true); return; }
      const d = s.data() || {}, remoto = d.dados || {}, antes = R.horas || {}, horas = (tipo === 'player' && carimbosDe(d)) || null;
      R.horas = horas;
      if (R.base === null) { window.__fichaAplicar(remoto); R.base = assinatura(remoto); return; }
      if (d.por === S.me) { R.base = assinatura(remoto); return; }
      // o que mudei aqui e o player ainda não tinha visto quando gravou: fica (o aparelho dele junta e manda de volta)
      const mud = difere(R.base, remoto).filter((k) => !horas || (horas[k] || 0) >= (antes[k] || 0)); R.base = assinatura(remoto);
      const ks = naoDigitando(mud); if (ks.length) window.__fichaAplicar(remoto, ks); // o player mexeu ao mesmo tempo
    }, () => { toast('Ficha', 'Não deu pra abrir essa ficha.'); sairRemota(true); });
    fechar();
    if (typeof showPage === 'function') showPage(0);
    estadoFicha(); pintarRemota();
    avisarVendo(); pintarMarca();
    { const st = document.getElementById('savestatus'); if (st) st.textContent = tipo === 'player' ? 'O que você muda vai pro player' : 'Só você vê esta ficha'; }
  }
  function enviarRemota() {
    const d = R.pend; R.pend = null;
    if (!d || !R.ref) return;
    const player = R.tipo === 'player';
    const reg = player ? fichaDoMestre(d, { dados: R.base, ts: 0, carimbos: { ts: 0, c: R.horas } }) : { dados: d, ts: agora(), por: S.me, nome: d.NOME || '' };
    R.base = assinatura(d); if (player) R.horas = (reg.carimbos || {}).c || null;
    if (R.tipo !== 'player') { reg.tipo = R.tipo; const f = fichaM(R.id); if (f && f.lado) reg.lado = f.lado; if (f && f.demo) reg.demo = true; }
    R.ref.set(reg).catch(falhou);
  }
  async function novaFicha(tipo, dados = { __boneco: sortearBoneco({ monstro: tipo === 'monstro', menos: (S.d.fichasM || []).map((f) => (f.dados || {}).__boneco) }) }) {
    let ref = null;
    const ok = await salvar(async () => { ref = await col('fichasMestre').add({ tipo, dados, ts: agora(), por: S.me, nome: dados.NOME || '' }); });
    if (!ok || !ref || !ref.id) return false;
    abrirFicha(tipo, ref.id, true);
    return true;
  }
  // a Criação rápida do mestre sai sempre numa ficha nova, sem mexer na que está aberta: na sessão, uma de NPC; fora
  // dela, uma guardada na página Fichas. Um NPC ou monstro ainda em branco já é a ficha nova: preenche ele
  async function fichaDaCriacao(dados) {
    if (R.id && R.tipo !== 'player' && fxVazia(collect())) { window.__fichaAplicar(dados); save(); return true; }
    if (S.sess && S.mestre) return novaFicha('npc', dados);
    try { abrirGuardada(fxAdicionar(SISTEMA.id, dados).id); return true; } catch { return false; }
  }
  async function apagarFicha(tipo, id) {
    if (!(await confirmar(`Apagar a ficha “${tituloFicha(tipo, id)}”? Isso não tem volta.`, 'Apagar'))) return;
    if (R.id === id) sairRemota(true);
    await salvar(() => dok('fichasMestre', id).delete());
  }
  function sairRemota(restaurar) {
    if (!R.id) return;
    clearTimeout(R.t); if (R.pend) enviarRemota();
    if (R.unsub) R.unsub();
    Object.assign(R, { tipo: null, id: null, ref: null, unsub: null, base: null, horas: null, pend: null });
    window.__fichaRemota = null;
    document.body.classList.remove('cm-remota');
    if (restaurar !== false && window.__fichaVoltarLocal) window.__fichaVoltarLocal();
    pintarRemota(); estadoFicha();
    if (restaurar !== false) avisarVendo();
    pintarMarca();
    if (restaurar !== false) setTimeout(porPadrao, 0); // quem fechou pra ir pra outra tela já foi: a padrão só entra se a ficha continuar à vista
    focoLimpar();
    if (ajudaEnviada && S.sess) { ajudaEnviada = null; vivoGravar({ ajuda: null }).catch(() => {}); }
  }
  // o mestre não tem ficha própria (a não ser a padrão, fichas-guardadas.js): no lugar das páginas da ficha ele escolhe ali mesmo a ficha de um
  // jogador ou, numa parte separada, de um NPC/monstro
  function estadoFicha() {
    const sem = S.lob.papel === 'mestre' && !R.id && !FXG.id;
    document.body.classList.toggle('cm-semficha', sem);
    // os campos ficam fora de alcance
    document.querySelectorAll('.sheet.sk-ficha > :not(.cm-semficha-box)').forEach((l) => { l.inert = sem; });
    pintarSemFicha();
  }
  const escolhaF = h('section', { id: 'cm-escolha-ficha', class: 'cm-escolha-ficha', hidden: true, 'aria-label': 'Escolher uma ficha' });
  function caixasSemFicha() {
    // a folha some por baixo (só o fundo); a escolha fica numa camada no tamanho da tela, legível até no celular
    document.querySelectorAll('.sheet.sk-ficha').forEach((sh) => {
      if (!sh.querySelector(':scope > .cm-semficha-box')) sh.append(h('div', { class: 'cm-semficha-box' }));
    });
    if (!escolhaF.isConnected) document.body.append(escolhaF);
    addEventListener('sk:pagina', pintarSemFicha);
    addEventListener('resize', posEscolha);
  }
  // fica entre a barra de cima (ou a coluna da esquerda, com o celular deitado) e o fim da tela
  function posEscolha() {
    if (escolhaF.hidden) return;
    const tb = document.querySelector('.toolbar'), r = tb ? tb.getBoundingClientRect() : { bottom: 0, right: 0 };
    const deitado = document.body.classList.contains('land');
    escolhaF.style.top = (deitado ? 0 : Math.max(0, r.bottom)) + 'px';
    escolhaF.style.left = (deitado ? Math.max(0, r.right) : 0) + 'px';
  }
  let chaveEscolha = '';
  function pintarSemFicha() {
    const ativa = document.querySelector('.sheet.active');
    escolhaF.hidden = !(document.body.classList.contains('cm-semficha') && ativa && ativa.classList.contains('sk-ficha'));
    if (escolhaF.hidden) return;
    posEscolha();
    const naSala = !!(S.sess && S.mestre);
    const players = naSala ? [...membrosSala().map((u) => ['player', u]), ...(S.d.fichasM || []).filter((f) => f.tipo === 'demo').map((f) => ['demo', f.id])] : [];
    const outros = naSala ? (S.d.fichasM || []).filter((f) => f.tipo === 'npc' || f.tipo === 'monstro')
      .sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === 'npc' ? -1 : 1) || (a.nome || '').localeCompare(b.nome || '')).map((f) => [f.tipo, f.id]) : [];
    const chave = JSON.stringify([naSala, S.sess && S.sess.nome, [...players, ...outros].map(([t, i]) => [t, i, tituloFicha(t, i), !!registroDe(t, i), morta(t, i), retratoDe((registroDe(t, i) || {}).dados).length, ((registroDe(t, i) || {}).dados || {}).__boneco])]);
    if (chave === chaveEscolha && escolhaF.childElementCount) return;
    chaveEscolha = chave;
    // cada ficha é uma linha da lista, como na entrada: retrato (ou iniciais), nome, o que é e a seta
    const op = ([tipo, id]) => {
      const tem = !!registroDe(tipo, id), d = ((registroDe(tipo, id) || {}).dados) || {};
      const nomeF = tipo === 'player' ? (d.NOME || nome(id)) : (d.NOME || `${TIPOS_FICHA[tipo]} sem nome`);
      const sub = !tem ? 'a ficha ainda não chegou' : tipo === 'player' ? (d.NOME ? nome(id) : 'ficha do jogador') + (d.PAPEL ? ' · ' + d.PAPEL : '') : TIPOS_FICHA[tipo] + (d.PAPEL ? ' · ' + d.PAPEL : '');
      return h('button', { type: 'button', class: 'cm-esc-op cm-sf-op cm-sf-' + tipo + (morta(tipo, id) ? ' cm-sf-morta' : ''), disabled: !tem,
        title: tem ? 'Abrir esta ficha' : 'A ficha ainda não chegou: peça pro jogador abrir o site de novo', onclick: () => abrirFicha(tipo, id) },
      retratoDe(d) ? h('div', { class: 'cm-av cm-esc-n' }, h('img', { src: retratoDe(d), alt: '' })) : avatar(nomeF, null, 'cm-av cm-esc-n'),
      h('span', { class: 'cm-esc-txt' }, h('span', { class: 'sk-esc-tit', text: nomeF }), h('span', { class: 'cm-esc-sub', text: sub })),
      h('span', { class: 'cm-esc-seta', 'aria-hidden': 'true' }, icone('proximo')));
    };
    const parte = (tit, itens, vazio, extra) => h('div', { class: 'cm-sf-parte' }, h('div', { class: 'cm-faixa' }, tit, h('span', { class: 'cm-sf-conta', text: String(itens.length).padStart(2, '0') })),
      h('div', { class: 'cm-sf-lista cm-esc-lista' }, itens.length ? itens.map(op) : h('div', { class: 'cm-sf-vazio', text: vazio })), extra || null);
    rc(escolhaF, h('div', { class: 'cm-sf-caixa' },
      h('div', { class: 'cm-sf-topo' }, h('small', { class: 'cm-sf-kicker', text: naSala ? 'Mestre · ' + (S.sess.nome || 'Sessão') : 'Mestre' }),
        h('div', { class: 'cm-h' }, h('h2', { text: 'Escolha uma ficha' }))),
      naSala
        ? [h('p', { class: 'cm-sub', text: 'O que você muda na ficha de um jogador chega pra ele na hora. As de NPC e monstro só você vê.' }),
          h('div', { class: 'cm-sf-partes' },
            parte('Jogadores', players, 'Ninguém na mesa ainda.'),
            parte('NPCs e monstros', outros, 'Nenhuma ficha de NPC ou monstro ainda.',
              h('div', { class: 'cm-sf-novos' }, btn('＋ Ficha de NPC', () => novaFicha('npc'), 'cm-mini'), btn('＋ Ficha de monstro', () => novaFicha('monstro'), 'cm-mini'))))]
        : [h('p', { class: 'cm-sub', text: 'Abra a sala de uma sessão pra escolher a ficha de um jogador ou de um NPC.' }),
          h('div', { class: 'cm-row' }, btn('Sessões', () => abrir(), 'cm-pri'))]));
  }


