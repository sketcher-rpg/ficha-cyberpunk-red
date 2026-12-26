  // ----- PÁGINA FICHAS: as cópias guardadas neste aparelho (fichas-guardadas.js), fora das sessões e sem precisar de conta -----
  // A última ficha mexida é a capa (a placa cortada na diagonal por cima da foto); as outras vêm embaixo, retratos lado a lado como numa
  // seleção de personagem, e no fim de onde trazer mais uma.
  // Segurar uma ficha (dedo ou mouse) marca ela, que muda de cor. Com alguma marcada, um toque marca ou desmarca as
  // outras e a barra de ações entra no lugar do título "Outras fichas". Pelo teclado, "Marcar" está no menu ⋮ de cada uma.
  const FX = { marc: new Set(), menu: null, seg: null, engolir: false, toque: false, tMsg: 0 };
  const FX_SEGURAR = 450, FX_FOLGA = 10; // quanto tempo segura (ms) e quanto o dedo pode tremer (px) sem virar rolagem
  const B = () => window.__backup;
  function irFichas(sim) { if (sim) { sairGuardada(true); fecharRapida(false); } FX.marc.clear(); FX.menu = null; S.lob.fichas = !!sim; S.lob.fxMsg = ''; if (sim) liberarFicha(); pintarTopo(); atualizarLobby(); corpo.scrollTop = 0; }
  // recado do que aconteceu, preso embaixo da tela; some sozinho
  function avisoFx(t) {
    S.lob.fxMsg = t || '';
    const st = corpo.querySelector('.cm-fx-status'); if (st) st.textContent = S.lob.fxMsg;
    clearTimeout(FX.tMsg);
    if (t) FX.tMsg = setTimeout(() => avisoFx(''), 9000);
  }
  const refazerFx = (t) => { avisoFx(t); atualizarLobby(); };
  const tentaFx = (fn) => { try { return fn(); } catch (e) { avisoFx(e.message); return null; } };
  const nomeFx = (x) => B().nomeDaFicha(x.dados) || 'Sem nome';
  const quandoFx = (x) => { const d = new Date(x.salvoEm); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
  const seloFx = (x) => { const onde = ondePadraoFx(x); return onde ? h('em', { class: 'cm-fx-padrao', text: `Padrão em ${onde}` }) : null; };
  const papelFx = (x) => [x.sistema !== SISTEMA.id ? SISTEMAS[x.sistema].nome : '', [x.dados.PAPEL, x.dados.NIVEL].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  // a mais nova primeiro
  const novasPrimeiroFx = (l) => l.slice().sort((a, b) => String(b.salvoEm || '').localeCompare(String(a.salvoEm || '')));
  const listaFx = () => novasPrimeiroFx(fichasGuardadas());
  const contaFx = (n) => `${n} ficha${n === 1 ? '' : 's'}`;
  // "Suas fichas" no menu da conta (destaque.js): a última que a pessoa mexeu e quantas tem. Só olha, não cria a lista
  function resumoFx() {
    const l = novasPrimeiroFx(fxLer() || fxDoAparelho());
    return l.length ? { nome: nomeFx(l[0]), sub: `Última mexida. Você tem ${contaFx(l.length).replace(' ', '\u00a0')}` }
      : { nome: 'Nenhuma ainda', sub: 'Dá pra criar uma sem sessão' };
  }

  // ----- o que dá pra fazer com uma ficha ou com as marcadas -----
  // fichas com o mesmo nome no mesmo pedido: da segunda em diante o arquivo ganha um número, senão uma ficaria por cima da outra
  function arquivosFx(xs) {
    const usados = {};
    return xs.map((x) => {
      const nome = B().nomeArquivo(x.sistema, x.dados, 'ficha'), n = usados[nome] = (usados[nome] || 0) + 1;
      return [n > 1 ? B().nomeArquivo(x.sistema, x.dados, 'ficha-' + n) : nome, B().backupSoFicha(x.dados, x.sistema)];
    });
  }
  async function baixarFx(xs) {
    for (const [i, a] of arquivosFx(xs).entries()) {
      if (i) await new Promise((ok) => setTimeout(ok, 250)); // o navegador engole downloads disparados juntos
      B().baixarArquivo(...a);
    }
    avisoFx(xs.length === 1 ? `Arquivo de ${nomeFx(xs[0])} baixado.` : `${xs.length} arquivos baixados.`);
  }
  async function driveFx(xs) {
    let n = 0;
    for (const a of arquivosFx(xs)) {
      if (!(await B().enviarProDrive(...a, avisoFx))) break; // desistiu ou deu erro: o motivo já está no recado
      n++;
    }
    if (xs.length === 1) return;
    if (n === xs.length) avisoFx(`${n} fichas salvas no seu Google Drive, na pasta Sketcher.`);
    else if (n) avisoFx([S.lob.fxMsg, `Só ${n} de ${xs.length} fichas foram salvas no Drive.`].filter(Boolean).join(' '));
  }
  async function apagarFx(xs) {
    const quais = xs.slice(0, 6).map((x) => `${nomeFx(x)} (${quandoFx(x)})`), resto = xs.length - quais.length;
    const msg = xs.length === 1 ? `Apagar a ficha guardada “${nomeFx(xs[0])}”? A ficha das suas sessões não muda.`
      : `Apagar ${xs.length} fichas guardadas? ${resto ? quais.join(', ') + ` e mais ${resto}` : quais.slice(0, -1).join(', ') + ' e ' + quais[quais.length - 1]}. A ficha das suas sessões não muda.`;
    // a ficha padrão de alguma sessão: o mestre volta a cair na sala lá
    const pad = xs.map((x) => ondePadraoFx(x)).filter(Boolean);
    if (!(await confirmar(pad.length ? `${msg} ${xs.length === 1 ? `Ela é a sua ficha padrão em ${pad[0]}` : 'Tem ficha padrão entre elas'}: como mestre, você volta a cair na sala.` : msg, xs.length === 1 ? 'Apagar' : `Apagar ${xs.length}`, 'Cancelar'))) return;
    if (!tentaFx(() => { fxApagar(...xs.map((x) => x.id)); return true; })) return;
    xs.forEach((x) => FX.marc.delete(x.id));
    refazerFx(xs.length === 1 ? `${nomeFx(xs[0])} saiu da lista.` : `${xs.length} fichas saíram da lista.`);
  }
  async function usarFx(x) {
    let n = null;
    try { n = await usarNasSessoes(x); } catch (e) { avisoFx(e.message); return; }
    if (n) { FX.marc.clear(); refazerFx(`${n} agora é sua ficha nas sessões.`); }
  }

  // ----- ficha padrão: em quais sessões em que a pessoa é mestre ela abre sozinha (fichas-guardadas.js) -----
  const sessoesMestreFx = (sis) => S.lob.minhas.filter((s) => !s.encerrada && sistemaDe(s) === sis);
  const temSessoesFx = () => !!S.me && S.carregou.has('lob:minhas');
  const eFx = (ns) => (ns.length < 2 ? ns.join('') : ns.slice(0, -1).join(', ') + ' e ' + ns[ns.length - 1]);
  // as sessões em que ela é a padrão agora
  const padraoEmFx = (x, l = fichasGuardadas()) => sessoesMestreFx(x.sistema).filter((s) => (fxPadraoNa(l, s.id, x.sistema) || {}).id === x.id);
  // "Mesa Um", "2 sessões", "todas as sessões" ou nada; sem as sessões carregadas, vale o que está anotado na ficha
  function ondePadraoFx(x, l) {
    const n = (x.padraoEm || []).length;
    if (!x.padrao && !n) return '';
    if (!temSessoesFx()) return x.padrao ? 'todas as sessões' : n === 1 ? '1 sessão' : `${n} sessões`;
    const em = padraoEmFx(x, l);
    if (x.padrao && em.length === sessoesMestreFx(x.sistema).length) return 'todas as sessões';
    return em.length === 1 ? em[0].nome : em.length ? `${em.length} sessões` : '';
  }
  // janela com as sessões: tocar numa marca ou desmarca ela (muda de cor, como as fichas marcadas)
  function escolherPadraoFx(x) {
    const area = h('div', { class: 'cm-fxp' }), sel = new Set();
    let antes = '';
    const chave = () => [...sel].sort().join();
    const salvarB = btn('Salvar', () => {
      const vistas = sessoesMestreFx(x.sistema), sids = vistas.filter((s) => sel.has(s.id));
      m.fechar();
      if (!tentaFx(() => { fxEscolherPadrao(x.id, sids.map((s) => s.id), vistas.map((s) => s.id)); return true; })) return;
      refazerFx(sids.length ? `${nomeFx(x)} agora abre sozinha em ${eFx(sids.map((s) => s.nome))} quando você entra como mestre.`
        : `${nomeFx(x)} não abre mais sozinha em nenhuma sessão.`);
    }, 'cm-pri', true);
    const m = modal('Ficha padrão', area, [btn('Cancelar', () => m.fechar()), salvarB], 'cm-modal-padrao');
    function pintar() {
      if (!area.isConnected) return;
      const recado = (t) => rc(area, h('div', { class: 'cm-txt', text: t }));
      if (!temSessoesFx()) { recado(S.semConta || (S.db && !S.me) ? 'Entre na sua conta pra escolher as sessões em que você é mestre.' : 'Carregando suas sessões…'); setTimeout(pintar, 400); return; }
      const sess = sessoesMestreFx(x.sistema), l = fichasGuardadas();
      if (!sess.length) { recado(`Você ainda não é mestre de nenhuma sessão de ${SISTEMAS[x.sistema].nome}. Crie uma em Mestre e volte aqui.`); return; }
      padraoEmFx(x, l).forEach((s) => sel.add(s.id));
      antes = x.padrao ? '*' : chave(); // da primeira versão: salvar sem mexer já troca "todas" pelas sessões de agora
      salvarB.disabled = chave() === antes;
      rc(area, h('div', { class: 'cm-txt' }, 'Escolha em quais sessões ', h('b', { text: nomeFx(x) }), ' abre sozinha quando você entra como mestre.'),
        h('div', { class: 'cm-fxp-lista', role: 'group', 'aria-label': 'Sessões em que você é mestre' }, sess.map((s) => {
          const d = fxPadraoNa(l, s.id, x.sistema);
          const b = h('button', { type: 'button', class: 'cm-fxp-op' + (sel.has(s.id) ? ' on' : ''), 'aria-pressed': String(sel.has(s.id)), onclick: () => {
            if (!sel.delete(s.id)) sel.add(s.id);
            b.classList.toggle('on', sel.has(s.id)); b.setAttribute('aria-pressed', String(sel.has(s.id)));
            salvarB.disabled = chave() === antes;
          } }, h('b', { text: s.nome }), h('small', { text: !d ? 'Hoje abre na sala' : d.id === x.id ? 'Hoje abre com esta ficha' : `Hoje abre com ${nomeFx(d)}` }));
          return b;
        })));
      area.querySelector('.cm-fxp-op').focus({ preventScroll: true });
    }
    pintar();
  }
  // o leitor de livros; o voltar do aparelho e "Abrir fichas", na conta, trazem de volta pra cá
  const livrosFx = () => com(btn('Livros', () => showPage(PAGINA_LIVROS), 'cm-fx-livros'), icone('livro'));

  // ----- marcar -----
  function marcarFx(id) {
    if (!FX.marc.delete(id)) FX.marc.add(id);
    pintarMarcasFx(id);
  }
  // muda só as cores e a barra (sem refazer a página: o dedo ainda está em cima da ficha)
  function pintarMarcasFx(ref) {
    const raiz = corpo.querySelector('.cm-fx'); if (!raiz) return;
    const fichas = [...raiz.querySelectorAll('[data-fx]')], alvo = fichas.find((e) => e.dataset.fx === ref);
    const antes = alvo ? alvo.getBoundingClientRect().top : 0;
    const vaga = raiz.querySelector('.cm-fx-vaga'), foco = vaga.contains(document.activeElement);
    for (const e of fichas) {
      const sim = FX.marc.has(e.dataset.fx), abre = e.querySelector('.cm-fx-abre');
      e.classList.toggle('cm-fx-on', sim);
      if (abre) { if (FX.marc.size) abre.setAttribute('aria-pressed', String(sim)); else abre.removeAttribute('aria-pressed'); }
    }
    rc(vaga, conteudoVagaFx(listaFx()));
    // a barra é mais alta que o título: a ficha que a pessoa está segurando não pode fugir do dedo
    if (alvo) corpo.scrollTop += alvo.getBoundingClientRect().top - antes;
    if (foco && !vaga.contains(document.activeElement)) { const b = vaga.querySelector('.cm-fx-desmarcar, .cm-fx-todas') || raiz.querySelector('.cm-fx-pts'); if (b) b.focus({ preventScroll: true }); }
    const n = FX.marc.size;
    raiz.querySelector('.cm-fx-fala').textContent = n ? `${contaFx(n)} marcada${n === 1 ? '' : 's'}` : 'Nenhuma ficha marcada';
  }
  const desmarcarFx = () => { FX.marc.clear(); pintarMarcasFx(); };
  const todasFx = () => h('button', { type: 'button', class: 'cm-fx-todas', text: 'Marcar todas', onclick: () => { listaFx().forEach((x) => FX.marc.add(x.id)); pintarMarcasFx(); } });
  // no lugar do título: a barra de ações das marcadas
  function conteudoVagaFx(lista) {
    const xs = lista.filter((x) => FX.marc.has(x.id)), um = xs.length === 1 ? xs[0] : null;
    if (!xs.length) return lista.length > 1 ? [faixaFx('Outras fichas', lista.length - 1, [h('small', { class: 'cm-fx-dica', text: 'Segure pra marcar' }), todasFx()])] : [];
    return [h('div', { class: 'cm-fx-barra', role: 'group', 'aria-label': 'Fichas marcadas' },
      h('span', { class: 'cm-fx-quais' }, um ? [h('b', { text: nomeFx(um) }), ' ', h('span', { text: quandoFx(um) })] : [h('b', { text: contaFx(xs.length) }), ' marcadas']),
      um ? btn('Abrir', () => abrirGuardada(um.id), 'cm-pri') : null,
      um ? btn('Usar nas sessões', () => usarFx(um)) : null,
      btn('Baixar', () => baixarFx(xs)),
      prepararDrive(btn('Salvar no Drive', () => driveFx(xs))),
      btn('Apagar', () => apagarFx(xs)),
      xs.length < lista.length ? todasFx() : null,
      h('button', { type: 'button', class: 'cm-fx-desmarcar', onclick: desmarcarFx, text: 'Desmarcar' }))];
  }

  // ----- segurar: vale pra dedo, caneta e botão esquerdo do mouse -----
  const soltarFx = () => { if (FX.seg) { clearTimeout(FX.seg.t); FX.seg = null; } };
  corpo.addEventListener('scroll', soltarFx, { passive: true }); // rolou: não era pra marcar
  function ouvirSegurar(raiz) {
    raiz.addEventListener('pointerdown', (e) => {
      soltarFx(); // um segundo dedo (zoom de pinça) também cancela
      FX.engolir = false; FX.toque = e.pointerType !== 'mouse';
      const f = e.target.closest('[data-fx]'), b = e.target.closest('button, .cm-fx-menu');
      if (!f || !e.isPrimary || e.button || (b && !b.classList.contains('cm-fx-abre'))) return;
      const id = f.dataset.fx;
      FX.seg = { x: e.clientX, y: e.clientY, t: setTimeout(() => { FX.seg = null; FX.engolir = true; fecharMenuFx(); marcarFx(id); }, FX_SEGURAR) };
    });
    raiz.addEventListener('pointermove', (e) => { if (FX.seg && Math.hypot(e.clientX - FX.seg.x, e.clientY - FX.seg.y) > FX_FOLGA) soltarFx(); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) raiz.addEventListener(ev, soltarFx);
    // o clique que vem ao soltar já foi usado pra marcar (o do teclado, detail 0, passa sempre)
    raiz.addEventListener('click', (e) => { if (FX.engolir && e.detail) { FX.engolir = false; e.stopPropagation(); e.preventDefault(); } }, true);
    // segurar o dedo não abre o menu do navegador; o botão direito do mouse continua abrindo
    raiz.addEventListener('contextmenu', (e) => { if (FX.toque && e.target.closest('[data-fx]')) e.preventDefault(); });
    raiz.addEventListener('dragstart', (e) => e.preventDefault());
  }

  // ----- menu ⋮ de cada ficha -----
  function fecharMenuFx(focar) {
    const m = corpo.querySelector('.cm-fx-menu'); FX.menu = null;
    if (!m) return false;
    const b = m.parentNode.querySelector('.cm-fx-pts'); m.remove();
    b.setAttribute('aria-expanded', 'false'); if (focar) b.focus();
    return true;
  }
  function abrirMenuFx(x, capa, bt) {
    fecharMenuFx(); FX.menu = x.id;
    const onde = ondePadraoFx(x);
    const item = (t, fn, cls = '', sub = '') => h('button', { type: 'button', class: cls, onclick: () => { fecharMenuFx(true); fn(); } }, t, sub ? h('small', { text: sub }) : null);
    const m = h('div', { class: 'cm-fx-menu', role: 'group', 'aria-label': `Ações de ${nomeFx(x)}` },
      h('p', null, h('b', { text: nomeFx(x) }), ' ' + quandoFx(x)),
      capa ? null : [item('Abrir', () => abrirGuardada(x.id)), item('Usar nas sessões', () => usarFx(x))],
      item(onde ? 'Mudar padrão' : 'Tornar padrão', () => escolherPadraoFx(x), '', onde ? `Abre em ${onde}` : 'Escolha em quais sessões'),
      item('Baixar', () => baixarFx([x])),
      prepararDrive(item('Salvar no Drive', () => driveFx([x]))),
      item(FX.marc.has(x.id) ? 'Desmarcar' : 'Marcar', () => marcarFx(x.id)),
      item('Apagar', () => apagarFx([x]), 'cm-fx-sep'));
    bt.after(m); bt.setAttribute('aria-expanded', 'true');
    if (!capa && m.getBoundingClientRect().bottom > corpo.getBoundingClientRect().bottom) {
      m.classList.add('cm-fx-cima');
      if (m.getBoundingClientRect().top < corpo.getBoundingClientRect().top) { m.classList.remove('cm-fx-cima'); m.scrollIntoView({ block: 'nearest' }); } // tela baixa: desce até caber
    }
    m.querySelector('button').focus({ preventScroll: true });
  }
  const pontosFx = (x, capa) => {
    const b = h('button', { type: 'button', class: 'cm-fx-pts', 'aria-label': `Mais ações de ${nomeFx(x)}`, 'aria-expanded': 'false', onclick: () => { if (FX.menu === x.id) fecharMenuFx(true); else abrirMenuFx(x, capa, b); } }, h('i'), h('i'), h('i'));
    return h('span', { class: 'cm-fx-mais' }, b);
  };
  document.addEventListener('pointerdown', (e) => { if (FX.menu && !e.target.closest('.cm-fx-mais')) fecharMenuFx(); });
  aoEsc(58, () => fecharMenuFx(true));
  aoEsc(47, () => { if (!S.aberto || !FX.marc.size || !corpo.querySelector('.cm-fx-barra')) return false; desmarcarFx(); return true; });

  // ----- peças -----
  const fotoFx = (x, cls = '') => {
    const f = x.dados.__img, tem = typeof f === 'string' && f.startsWith('data:image/');
    return h('span', { class: `cm-fx-foto ${cls}${tem ? '' : ' cm-fx-sem'}`, 'aria-hidden': 'true' }, tem ? h('img', { src: f, alt: '', draggable: 'false' }) : h('b', { text: iniciais(nomeFx(x)) }));
  };
  const faixaFx = (t, n, fim) => h('div', { class: 'cm-fx-faixa' }, h('h3', { text: t }), n == null ? null : h('i', { text: String(n) }), fim || null);
  // nome grande na capa: o tamanho cai com o comprimento, pra caber em duas linhas
  const tamanhoFx = (n) => (n.length <= 8 ? 1 : n.length <= 14 && Math.max(...n.split(/\s+/).map((p) => p.length)) <= 12 ? 2 : 3);

  function telaFichas() {
    const lista = listaFx(), ult = lista[0];
    for (const id of FX.marc) if (!lista.some((x) => x.id === id)) FX.marc.delete(id);
    const nova = () => { const x = tentaFx(() => fxAdicionar(SISTEMA.id, {})); if (x) abrirGuardada(x.id); };
    // um arquivo (do aparelho ou do Drive) entra como ficha nova na lista: não troca nada
    const trazer = (texto) => {
      if (texto == null) return;
      let b;
      try { b = B().lerBackup(texto); } catch (e) { avisoFx(e.message); return; }
      if (tentaFx(() => fxAdicionar(b.sistema, b.ficha))) refazerFx(`${B().nomeDaFicha(b.ficha) || 'A ficha'} entrou na lista.`);
    };
    const entrar = h('button', { type: 'button', class: 'cm-fx-volta', onclick: () => irFichas(false) }, icone('voltar'), h('span', { text: papelVisto() ? 'Sessões' : 'Entrar' }));
    const capa = !ult
      ? h('section', { class: 'cm-fx-capa cm-fx-vazia' }, h('div', { class: 'cm-fx-topo' }, entrar, livrosFx()),
        h('div', { class: 'cm-fx-tit' }, h('h2', { class: 'cm-fx-t2', text: 'Sua primeira ficha' }), h('p', { text: 'Começa em branco, sem sessão nenhuma' }),
          h('div', { class: 'cm-fx-acoes' }, btn('＋ Criar ficha', nova, 'cm-pri'))))
      : h('section', { class: 'cm-fx-capa cm-fx-ficha' + (FX.marc.has(ult.id) ? ' cm-fx-on' : ''), 'data-fx': ult.id, onclick: (e) => { if (FX.marc.size && !e.target.closest('button, .cm-fx-menu')) marcarFx(ult.id); } },
        fotoFx(ult), h('div', { class: 'cm-fx-veu' }),
        h('div', { class: 'cm-fx-topo' }, entrar, h('div', { class: 'cm-fx-topo-d' }, livrosFx(), btn('＋ Criar ficha', nova))),
        h('div', { class: 'cm-fx-tit' }, seloFx(ult), h('small', { text: `Última que você mexeu, ${quandoFx(ult)}` }), h('h2', { class: 'cm-fx-t' + tamanhoFx(nomeFx(ult)), text: nomeFx(ult) }), h('p', { text: papelFx(ult) }),
          h('div', { class: 'cm-fx-acoes' }, btn('Abrir ficha', () => abrirGuardada(ult.id), 'cm-pri'), btn('Usar nas sessões', () => usarFx(ult)), pontosFx(ult, true))));
    const cartao = (x) => h('article', { class: 'cm-fx-card cm-fx-ficha' + (FX.marc.has(x.id) ? ' cm-fx-on' : ''), 'data-fx': x.id },
      h('button', { type: 'button', class: 'cm-fx-abre', 'aria-pressed': FX.marc.size ? String(FX.marc.has(x.id)) : null, onclick: () => { if (FX.marc.size) marcarFx(x.id); else abrirGuardada(x.id); } },
        fotoFx(x), h('span', { class: 'cm-fx-txt' }, h('b', { text: nomeFx(x) }), seloFx(x), papelFx(x) ? h('small', { text: papelFx(x) }) : null, h('small', { text: quandoFx(x) }))),
      pontosFx(x));

    // de onde trazer: a ficha das sessões (a deste aparelho e a de cada sessão como player), um arquivo e o Drive
    const doAparelho = B().montarBackup(SISTEMA.id).ficha, sess = sessoesDePlayer();
    const origem = (tit, sub, acao, fn) => h('button', { type: 'button', class: 'cm-fx-origem sk-tira', onclick: fn },
      h('span', { class: 'cm-fx-txt' }, h('b', { text: tit }), h('small', { text: sub })), h('em', { text: acao }));
    const origens = [
      fxVazia(doAparelho) ? null : origem(B().nomeDaFicha(doAparelho) || 'Sem nome', 'Sua ficha nas sessões, neste aparelho', 'Copiar',
        () => { if (tentaFx(() => fxAdicionar(SISTEMA.id, doAparelho))) refazerFx('Cópia guardada na lista.'); }),
      ...sess.map((x) => origem(x.nome, 'Sua ficha nesta sessão, como o mestre vê', 'Copiar', async () => {
        avisoFx(`Buscando sua ficha em ${x.nome}…`);
        let n = null;
        try { n = await trazerDaSessao(x); } catch (e) { avisoFx(e && e.message ? e.message : 'Não deu pra buscar a ficha dessa sessão.'); return; }
        if (n) refazerFx(`${n} entrou na lista (cópia de ${x.nome}).`); else avisoFx(`Você ainda não tem ficha em ${x.nome}.`);
      })),
      origem('Arquivo', 'Uma ficha que você baixou antes', 'Carregar', async () => trazer(await B().escolherTexto(avisoFx))),
      prepararDrive(origem('Google Drive', 'Uma ficha salva no seu Drive', 'Carregar', async () => trazer(await B().textoDoDrive(avisoFx)))),
    ].filter(Boolean);
    const semSess = !S.me ? 'Entre na sua conta pra trazer a ficha que está numa sessão.' : !sess.length ? 'Você ainda não joga em nenhuma sessão como player.' : '';

    const raiz = h('div', { class: 'cm-fx' }, capa,
      h('div', { class: 'cm-fx-parte' }, h('div', { class: 'cm-fx-vaga' }, conteudoVagaFx(lista)),
        lista.length > 1 ? h('div', { class: 'cm-fx-grade' }, lista.slice(1).map(cartao)) : null),
      h('div', { class: 'cm-fx-parte' }, faixaFx('Trazer uma ficha', null, semSess ? h('small', { class: 'cm-fx-recado', text: semSess }) : null), h('div', { class: 'cm-fx-origens' }, origens),
        semSess ? h('div', { class: 'cm-sub cm-fx-recado', text: semSess }) : null),
      h('div', { class: 'cm-fx-status', role: 'status', 'aria-live': 'polite', text: S.lob.fxMsg || '' }),
      h('div', { class: 'cm-fx-fala', role: 'status', 'aria-live': 'polite' }));
    ouvirSegurar(raiz);
    FX.menu = null; // a página foi refeita: o menu que estava aberto foi junto
    return raiz;
  }

