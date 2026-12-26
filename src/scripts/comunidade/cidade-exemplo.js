  // ----- cidade de exemplo pra uma sessão nova -----
  // com o servidor da sala ligado vai tudo pra ele (o banco não aceita mais gravação nos lugares antigos)
  const criarExemplo = (sid) => (salaAoVivo.ativo() ? salaAoVivo.com(sid, (enviar) => porExemplo(sid, enviar)) : porExemplo(sid));
  async function porExemplo(sid, enviar) {
    const base = `mestres/${S.me}/sessoes/${sid}/`;
    const t = agora();
    const w = (p, d) => { const [c, id] = p.split('/'); return (enviar ? naSessao(sid, c).doc(id) : S.db.doc(base + p)).set({ ...d, autor: S.me }); };
    await w('conteudo/mapa', { cidade: 'Porto Sombrio (exemplo)', descricao: 'Cidade de exemplo: uma metrópole portuária dividida em seis distritos, onde corporações mandam de dia e gangues mandam de noite. Edite ou apague à vontade.', ts: t });
    // o mapa da cidade vai direto pro quadro da História (atrás da grade)
    const mapa = { tipo: 'imagem', img: 'd047cb35c00e6aebc7ce5a6dd96966ae', x: 0, y: 0, w: QW, h: QH, autor: S.me, ts: t };
    await (enviar ? enviar({ t: 'quadro+', itens: [{ ...mapa, id: 'ex-mapa' }] }) : S.db.doc(`sessoes/${sid}/quadro/ex-mapa`).set(mapa));
    const L = [['ex-neon', 'Distrito Neon', 'distrito', '#ff2a6d', 'Bares, clubes e letreiros que nunca apagam.'], ['ex-corp', 'Centro Corporativo', 'distrito', '#05d9e8', 'Torres de vidro, seguranças privados e notícias oficiais.'],
      ['ex-mercado', 'Mercado Underground', 'distrito', '#f2a900', 'Peças, cromo usado e personalizações sem nota fiscal.'], ['ex-resid', 'Distrito Residencial', 'distrito', '#3fae5a', 'Conjuntos apertados e vizinhos que sabem de tudo.'],
      ['ex-sub', 'Submundo Digital', 'distrito', '#9b59cf', 'Servidores piratas, arquivos vazados e enigmas.'], ['ex-ind', 'Zona Industrial', 'distrito', '#e06c1f', 'Fábricas, oficinas e projetos que ninguém devia construir.'],
      ['ex-bar', 'Bar Curto-Circuito', 'local', '#ff2a6d', 'Balcão de metal, música alta e a melhor rede de fofoca do distrito.']];
    for (const [id, nomeL, tipo, cor, descricao] of L) await w('locais/' + id, { nome: nomeL, tipo, cor, descricao, img: null, ts: t });
    await w('npcs/ex-kira', { nome: 'Kira Volt', papel: 'Informante', personalidade: 'Desconfiada, fala rápido, cobra adiantado.', bio: 'Vende informação nos fundos do Bar Curto-Circuito e sabe quem entra e sai do cais.', local: 'ex-bar', img: '1a34a15bc70349e8ef3f881527c06630', oculto: false, ts: t });
    await criarDemos(sid);
    await w('missoes/ex-m1', { titulo: 'Rastrear a carga', tipo: 'comunidade', desc: 'Descubram de onde vem e pra onde vai a carga do Píer 7.', pontos: 5, premio: '', meta: 3, prazo: null, local: 'ex-ind', npc: 'ex-kira', status: 'aberta', ts: t });
    // primeira mensagem do chat da mesa, pra mesa ver onde se conversa
    const texto = 'Bem-vindos a Porto Sombrio! Aqui é o chat da mesa: todo mundo da sessão conversa junto.';
    await (enviar ? enviar({ t: 'chat', texto }) : S.db.doc(`sessoes/${sid}/chat/ex-oi`).set({ autor: S.me, texto, ts: t }));
  }

  async function iniciar() {
    document.body.append(painel, toasts, barraR, abaLado, sinoPainel, contaPainel, marca, legenda);
    { const tb = document.querySelector('.toolbar'); if (tb) { tb.append(barraT); const br = tb.querySelector('.brand'); if (br) br.after(tituloT); } }
    { const lvb = document.getElementById('lvbar'); if (lvb) lvb.insertBefore(contaBtnL, document.getElementById('lvb-sair')); }
    addEventListener('cpr-escuro', () => pintarConta()); // o modo escuro também muda por fora do menu da conta
    caixasSemFicha();
    pintarConta();
    try { S.lob.ultimo = localStorage.getItem(PAPEL_KEY) || null; } catch { S.lob.ultimo = null; }
    S.lob.papel = null;
    dispatchEvent(new Event('cm-papel')); // os livros já mostram o que é do papel da última vez
    abrir();
    // voltando do login: fica na entrada, com as sessões da conta (o perfil escolhido antes aparece como "última vez").
    // Só o "Tentar de novo" do aviso do bloqueador (bloqueio.js) volta direto pro mesmo perfil
    let pl = null; try { pl = sessionStorage.getItem('cpr-com-poslogin'); sessionStorage.removeItem('cpr-com-poslogin'); } catch { /* ok */ }
    if (pl === 'repete:mestre' || pl === 'repete:player') trocarPapel(pl.slice(7));
    const c = window.claude;
    if (!c || typeof c.use !== 'function') { S.erro = 'fora'; if (S.aberto) montar(); return; }
    // sem conta neste aparelho: não baixa o Firebase agora; as telas mostram o Entrar (que carrega e recarrega)
    if (window.__fbPrecisa && !(await window.__fbPrecisa)) { S.semConta = true; pintarConta(); if (S.aberto) montar(); return; }
    let db = null, user = null;
    try { [db, user] = await Promise.all([c.use('db'), c.use('user')]); } catch { /* sem db */ }
    if (!db) { S.erro = 'semdb'; if (S.aberto) montar(); return; }
    S.db = db; S.user = user;
    try { S.me = user ? await user.id() : null; } catch { S.me = null; }
    try { const eu = S.me ? await user.me() : null; S.meuNome = (eu && eu.name) || ''; } catch { S.meuNome = ''; }
    pintarConta();
    try { const w = user ? await user.can('data.write') : null; S.escreve = w !== false && !!S.me; } catch { S.escreve = !!S.me; }
    if (!S.me) { if (S.aberto) montar(); return; }
    retomarEntrada(); // veio de outro sistema pra entrar numa sessão deste
    mudou(); // os perfis vêm um por vez (garantirPerfis)
    assinarLobby();
    conferirAcessoMestre();
    conferirBloqueio();
    if (S.aberto) montar();
    mudou();
  }

