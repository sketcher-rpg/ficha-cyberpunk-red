  // ---------- assinaturas ----------
  const lista = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  // Se o servidor recusar (regras recém-publicadas, acesso que acabou de ser liberado…), o Firebase encerra o
  // ouvinte; aqui ele é ligado de novo depois de um tempo, algumas vezes, enquanto ainda for preciso.
  const RELIGAR_S = [5, 15, 30, 60, 120, 300];
  function sub(q, fn, chave, guarda = S.subsSala) {
    const t = setTimeout(() => { S.lento = true; mudou(); }, 10000);
    let un = null, acabou = false, tent = 0, tRe = 0;
    const ligar = () => {
      if (acabou) return;
      un = q.onSnapshot((snap) => {
        // qualquer resposta (do servidor ou da memória do aparelho) já conta como carregado
        clearTimeout(t); S.carregou.add(chave); S.lento = false;
        // a memória do aparelho responde mesmo com o servidor recusando: só a resposta dele zera as tentativas
        if (!(snap.metadata && snap.metadata.fromCache)) { tent = 0; if (snap.metadata) S.recusado = false; }
        fn(snap); mudou(); conferirBloqueio();
      }, (e) => {
        clearTimeout(t); S.carregou.add(chave); S.lento = false; console.warn('comunidade', chave, e && e.code);
        if (e && e.code === 'invalid_argument') S.recusado = true;
        mudou(); conferirBloqueio();
        un = null;
        if (!acabou && tent < RELIGAR_S.length) tRe = setTimeout(ligar, RELIGAR_S[tent++] * 1000);
      });
    };
    ligar();
    const fim = () => { acabou = true; clearTimeout(t); clearTimeout(tRe); if (un) un(); un = null; };
    if (guarda) guarda.push(fim);
    return fim;
  }
  // busca os nomes (usuarios/{uid}.nome) de quem aparece nos dados, pra avisos e listas
  let buscandoNomes = false;
  async function preNomes() {
    if (buscandoNomes || !S.user || !S.user.profiles) return;
    const ids = new Set();
    S.d.chat.forEach((x) => ids.add(x.autor)); S.d.aceites.forEach((x) => ids.add(x.autor)); S.d.conversas.forEach((x) => ids.add(x.id));
    Object.keys(S.d.rep).forEach((x) => ids.add(x)); Object.keys(S.lob.pedidosTodos).forEach((x) => ids.add(x));
    S.lob.minhas.forEach((x) => ids.add(x.gm)); Object.values(S.lob.sessDe).forEach((x) => x && ids.add(x.gm));
    const falta = [...ids].filter((id) => id && !(id in S.nomes)).slice(0, 100);
    if (!falta.length) return;
    buscandoNomes = true;
    try { const ps = await S.user.profiles(falta); falta.forEach((id) => { S.nomes[id] = (ps && ps[id] && ps[id].name) || ''; }); } catch { falta.forEach((id) => { S.nomes[id] = ''; }); }
    buscandoNomes = false;
    mudou();
  }
  // perfis (apelido, foto, bio): só de quem aparece pra você — você, a mesa da sessão aberta, quem escreveu
  // no quadro e os players das suas sessões. Um por vez (a regra não deixa listar o perfil de todo mundo).
  const perfisAssinados = new Set();
  function garantirPerfis() {
    if (!S.db || !S.me) return;
    const ids = new Set([S.me]);
    if (S.sess) { ids.add(S.sess.gm); Object.keys(S.lob.membrosSala || {}).forEach((u) => ids.add(u)); }
    Object.values(S.lob.membrosDe || {}).forEach((m) => Object.keys(m || {}).forEach((u) => ids.add(u)));
    Object.keys(S.lob.pedidosTodos || {}).forEach((u) => ids.add(u)); Object.keys(S.d.rep || {}).forEach((u) => ids.add(u));
    for (const l of [S.d.quadro, S.d.chat, S.d.aceites]) (l || []).forEach((x) => x && ids.add(x.autor));
    (S.d.conversas || []).forEach((x) => ids.add(x.id));
    for (const u of ids) {
      if (!u || typeof u !== 'string' || perfisAssinados.has(u) || perfisAssinados.size > 400) continue;
      perfisAssinados.add(u);
      sub(S.db.doc('perfis/' + u), (s) => { if (s.exists) S.d.perfis[u] = s.data(); else delete S.d.perfis[u]; pintarChips(); }, 'perfil', null);
    }
  }
  let tMudou = 0;
  let tSinc = 0;
  function mudou() {
    // a ficha sincroniza mesmo com a aba em segundo plano (lá o requestAnimationFrame não roda)
    clearTimeout(tSinc); tSinc = setTimeout(sincFichas, 30);
    if (tMudou) return;
    tMudou = requestAnimationFrame(() => { tMudou = 0; preNomes(); garantirPerfis(); verificarLobby(); publicarOrdem(); badges(); atualizar(); pintarTopo(); pintarOrdemLado(); pintarSino(); pintarMarca(); pintarAjuda(); pintarSemFicha(); pintarNetFlut(); pintarRapida(); });
  }
  function pintarTopo() {
    avisoLento.hidden = !(S.lento && S.aberto && !S.barrado);
    const c = painel.querySelector('.cm-cidade'), sm = painel.querySelector('.cm-tit small');
    painel.classList.toggle('cm-l-mestre', noLobby() && papelVisto() === 'mestre');
    painel.classList.toggle('cm-l-player', noLobby() && papelVisto() === 'player');
    const jogo = !!S.sess && !noLobby();
    painel.classList.toggle('cm-jogo', jogo);
    document.body.classList.toggle('cm-jogo-on', !!S.sess); // as janelas (dano, ataque, aviso) abrem fora do painel
    tabs.hidden = !jogo || emCombate();
    naMesa.hidden = !jogo;
    pintarResumo();
    if (jogo) naMesa.lastChild.textContent = membrosSala().length + 1;
    else if (S.resumo) alternarResumo(false);
    const passou = !!(papelVisto() || S.sess);
    sinoBtn.hidden = !passou;
    sinoBtnT.hidden = !passou;
    pintarConta(); pintarSino();
    document.querySelectorAll('[data-sec="ferramentas"]').forEach((b) => { b.hidden = !S.mestre; });
    pintarAbas();
    barraComo.hidden = !(S.comoPlayer && S.sess && !noLobby());
    appBtn.hidden = !papelVisto() && !S.sess;
    if (!noLobby()) {
      sm.textContent = (S.d.mapa && S.d.mapa.cidade) || 'Comunidade';
      c.textContent = S.sess.nome || 'Sessão';
      papel.textContent = S.mestre ? 'Mestre' : (S.escreve ? 'Player' : 'Leitor');
    } else {
      sm.textContent = 'Comunidade';
      c.textContent = S.lob.fichas ? 'Fichas' : papelVisto() ? 'Sessões' : 'Entrar';
      papel.textContent = papelVisto() === 'mestre' ? 'Mestre' : papelVisto() === 'player' ? 'Player' : '';
    }
    papel.hidden = !papel.textContent;
    papel.classList.toggle('mestre', papel.textContent === 'Mestre');
  }

  function limparSala() {
    S.subsSala.splice(0).forEach((f) => f());
    salaAoVivo.sair();
    fecharThread();
    S.d = { quadro: [], quadroConf: null, mapa: null, locais: [], npcs: [], chat: [], missoes: [], aceites: [], rep: {}, perfis: S.d.perfis || {}, muralAntigo: null, pistasAntigas: null, conversas: [], minhaConv: null, msgs: [], thread: [], fichas: [], fichasM: [], ataques: [], ordem: null };
    S.visto = null; S.conhecidos = null; S.vivo = null; S.ordemPub = null; S.ferrAntes = null; S.carregou = new Set([...S.carregou].filter((k) => k.startsWith('lob:'))); S.lob.membrosSala = {}; S.lento = false;
    S.npcAberto = null; S.chatNpc = null; S.perfilAberto = null; S.ui = {};
  }
  // Criação rápida (scripts/criacao/dados.js): a criação que o mestre montou; o mestre manda, todos leem
  const avisarCriacao = () => window.dispatchEvent(new Event('sk-criacao-mesa'));
  window.__cmCriacao = {
    naSala: () => !!S.sess,
    mestre: () => !!(S.sess && S.mestre),
    nome: () => (S.sess && S.sess.nome) || '',
    fichaNova: () => !S.comoPlayer && !!(S.mestre || S.lob.papel === 'mestre'), // o mestre cria sempre numa ficha nova
    criarFicha: (dados) => fichaDaCriacao(dados),
    tabelas: () => (S.sess && S.d.criacao) || null,
    salvar: (o) => dok('conteudo', 'criacao').set({ dados: String(o.dados || ''), autor: S.me, ts: agora() }),
  };
  function assinarSala() {
    const g = S.sess;
    sub(sessRef(g.gm, g.id), (s) => {
      if (!s.exists) { expulsar('Essa sessão não existe mais.'); return; }
      S.sess = { ...s.data(), id: g.id, gm: g.gm };
      try { const u = JSON.parse(localStorage.getItem(ULTIMA_KEY) || 'null'); if (u && u.sid === g.id && (u.nome !== S.sess.nome || u.sistema !== sistemaDe(S.sess))) localStorage.setItem(ULTIMA_KEY, JSON.stringify({ ...u, nome: S.sess.nome || '', sistema: sistemaDe(S.sess) })); } catch { /* ok */ }
      // entrou sem saber o sistema (pelo "Continuar", por exemplo) e a sessão é de outro: troca e volta pra ela
      if (deOutroSistema(S.sess)) { const sess = S.sess; sairSala(); trocarPraSessao(sess.gm, sess.id, sess); return; }
      pintarChips();
      if (S.sess.encerrada && !mestreDeVerdade()) expulsar('O mestre encerrou essa sessão.');
    }, 'sessao');
    sub(sessRef(g.gm, g.id).collection('membros'), (s) => {
      S.lob.membrosSala = Object.fromEntries(s.docs.map((d) => [d.id, d.data()]));
      if (!mestreDeVerdade()) { const st = acesso(S.sess, S.lob.membrosSala[S.me], (S.lob.meusPedidos || {})[g.id]); if (st === 'removido' || st === 'recusado') expulsar(null); }
    }, 'membros');
    sub(dok('conteudo', 'mapa'), (s) => { S.d.mapa = s.exists ? s.data() : null; }, 'mapa');
    // a Criação rápida que o mestre mandou (scripts/criacao/dados.js)
    sub(dok('conteudo', 'criacao'), (s) => { S.d.criacao = s.exists ? s.data() : null; avisarCriacao(); }, 'criacao');
    // chat e quadro: pelo servidor da sala quando ele está configurado (sala-ao-vivo.js); senão, no Firestore
    const aoVivo = salaAoVivo.entrar(g.id);
    if (!aoVivo) {
      sub(dok('conteudo', 'quadro'), (s) => { S.d.quadroConf = s.exists ? s.data() : null; }, 'quadroConf');
      sub(col('quadro').orderBy('ts').limit(800), (s) => { S.d.quadro = lista(s); }, 'quadro');
    }
    sub(col('locais'), (s) => { S.d.locais = lista(s); }, 'locais');
    // o NPC oculto só vem pro mestre: o servidor da sala já não manda; no Firestore, as regras só deixam o player pedir os visíveis
    sub(naSala('npcs') || mestreDeVerdade() ? col('npcs') : col('npcs').where('oculto', '==', false), (s) => { S.d.npcs = lista(s).sort((a, b) => (a.nome || '').localeCompare(b.nome || '')); }, 'npcs');
    sub(col('missoes').orderBy('ts', 'desc'), (s) => { S.d.missoes = lista(s); }, 'missoes');
    sub(col('aceites'), (s) => { S.d.aceites = lista(s); }, 'aceites');
    sub(col('reputacao'), (s) => { S.d.rep = Object.fromEntries(s.docs.map((d) => [d.id, d.data()])); }, 'rep');
    // em qual ficha o mestre está e o campo do modo ajuda (no servidor; sem ele, vêm no documento da sessão)
    if (aoVivo) sub(dok('vivo', 'sessao'), (s) => { S.vivo = s.exists ? s.data() : {}; }, 'vivo');
    // o que já foi pro servidor sai do Firestore (o site do mestre, uma vez por sessão: limpeza-firestore.js)
    if (aoVivo && S.mestre) setTimeout(() => limparFirestoreAntigo(g.id), 3000);
    if (!aoVivo) sub(col('chat').orderBy('ts', 'desc').limit(CHAT_LIM), (s) => { S.d.chat = lista(s).reverse(); }, 'chat');
    sub(col('livros'), (s) => { S.d.livrosMesa = lista(s); avisarLivros(); }, 'livros');
    if (S.mestre) {
      sub(col('fichas'), (s) => { S.d.fichas = lista(s); if (R.id) pintarRemota(); }, 'fichas');
      sub(col('fichasMestre'), (s) => { S.d.fichasM = lista(s); if (R.id) pintarRemota(); }, 'fichasM');
      sub(col('ataques'), (s) => { S.d.ataques = lista(s).sort((a, b) => (b.ts || 0) - (a.ts || 0)); checarContestados(); if (R.id) pintarRemota(); }, 'ataques');
      sub(dok('mestreEstado', 'ordem'), (s) => { S.d.ordem = s.exists ? s.data() : null; if (R.id) pintarRemota(); }, 'ordem');
      sub(dok('mestreEstado', 'netrun'), (s) => { S.d.netrun = s.exists ? s.data() : null; }, 'netrun');
      for (const doc of ['ocultas', 'mortas', 'favoritas']) sub(dok('mestreEstado', doc), (s) => { S.d[doc] = s.exists ? s.data() : {}; if (R.id) pintarRemota(); }, doc);
      sub(col('conversas'), (s) => { S.d.conversas = lista(s); }, 'conversas');
    } else {
      sub(dok('conversas', S.me).collection('msgs').orderBy('ts'), (s) => { S.d.msgs = lista(s); }, 'msgs');
    }
    sub(S.db.doc(`data/users/${S.me}/visto-${g.id}`), (s) => { if (!S.visto || !s.metadata || !s.metadata.hasPendingWrites) S.visto = s.exists ? { ...s.data() } : {}; }, 'visto');
  }
