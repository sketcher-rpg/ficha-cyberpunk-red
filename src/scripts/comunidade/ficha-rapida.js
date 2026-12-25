  // ===================== FICHA RÁPIDA =====================
  // Um clique num card de Fichas ou Combate abre esta janela curta ao lado dele, sem sair da tela; dois cliques (ou o
  // botão) abrem a ficha completa. O que aparece vem do sistema (SISTEMA.fichaRapida.resumo); sistema sem ela abre
  // direto a completa. Aqui só a vida muda; o resto é na completa.
  const FR = { tipo: null, id: null, el: null, x: 0, y: 0, t: 0, chave: '', pv: null, tPv: 0, foco: null };
  const FR_DUPLO = 450; // o 2º clique cai na janela que acabou de abrir por cima do card: até aqui ele conta como duplo
  const FR_CARD = (tipo, id) => [...document.querySelectorAll('#comu .cm-fb[data-ficha]')].find((c) => c.dataset.ficha === `${tipo}:${id}`);

  function abrirRapida(tipo, id, e) {
    if (!SISTEMA.fichaRapida) { abrirFicha(tipo, id); return; }
    if (!S.sess || !S.mestre || !registroDe(tipo, id)) return;
    fecharRapida(false);
    const rato = !!(e && e.detail);
    Object.assign(FR, { tipo, id, x: rato ? e.clientX : -999, y: rato ? e.clientY : -999, t: rato ? Date.now() : 0, chave: '', pv: null });
    const mira = h('div', { class: 'cm-fr-mira', 'aria-hidden': 'true' });
    const fio = h('div', { class: 'cm-fr-fio', 'aria-hidden': 'true' });
    const caixa = h('div', { class: 'cm-fr', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Ficha rápida de ${tituloFicha(tipo, id)}`, tabindex: '-1' },
      h('div', { class: 'cm-fr-moldura', 'aria-hidden': 'true' }), h('div', { class: 'cm-fr-dentro' }));
    FR.el = h('div', { class: 'cm-fr-fundo' }, mira, fio, caixa);
    const duplo = (ev) => ev.detail && Date.now() - FR.t < FR_DUPLO && Math.hypot(ev.clientX - FR.x, ev.clientY - FR.y) < 30;
    FR.el.addEventListener('click', (ev) => {
      if (duplo(ev)) { ev.preventDefault(); ev.stopPropagation(); completaRapida(); return; }
      if (ev.target === FR.el) fecharRapida();
    }, true);
    FR.el.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') { ev.preventDefault(); fecharRapida(); return; }
      if (ev.key !== 'Tab') return;
      const b = [...caixa.querySelectorAll('button:not(:disabled)')], i = b.indexOf(document.activeElement);
      if (ev.shiftKey ? i <= 0 : i === b.length - 1) { ev.preventDefault(); (ev.shiftKey ? b[b.length - 1] : b[0]).focus(); }
    });
    document.body.append(FR.el);
    pintarRapida();
    caixa.focus({ preventScroll: true });
  }
  function fecharRapida(volta) {
    if (!FR.el) return;
    gravarPvRapida();
    const { tipo, id } = FR;
    FR.el.remove(); FR.el = null; FR.tipo = FR.id = null;
    if (volta !== false) { const c = FR_CARD(tipo, id); if (c) c.focus({ preventScroll: true }); }
  }
  function completaRapida() { const { tipo, id } = FR; fecharRapida(false); abrirFicha(tipo, id); }

  // ----- vida: soma os toques e grava uma vez só, em cima da ficha mais nova que chegou -----
  function mudarPvRapida(q) {
    const reg = registroDe(FR.tipo, FR.id); if (!reg) return;
    const r = SISTEMA.fichaRapida.resumo(reg.dados), atual = FR.pv != null ? FR.pv : r.pv;
    if (atual == null) return;
    const novo = Math.max(0, r.max != null && q > 0 ? Math.max(atual, Math.min(r.max, atual + q)) : atual + q);
    if (novo === atual) return;
    FR.pv = novo;
    clearTimeout(FR.tPv); FR.tPv = setTimeout(gravarPvRapida, 700);
    pintarRapida();
  }
  function gravarPvRapida() {
    clearTimeout(FR.tPv);
    const { tipo, id, pv } = FR, reg = pv != null && registroDe(tipo, id);
    FR.pv = null;
    if (!reg || !S.sess || !S.mestre) return;
    const campo = SISTEMA.fichaRapida.vida, { id: _i, ...resto } = reg, dados = { ...(reg.dados || {}), [campo]: String(pv) };
    const novo = { ...resto, ...(tipo === 'player' ? fichaDoMestre(dados, reg) : { dados, ts: agora(), por: S.me, nome: dados.NOME || '' }) };
    const antes = { dados: reg.dados, ts: reg.ts, por: reg.por, carimbos: reg.carimbos };
    Object.assign(reg, { dados, ts: novo.ts, por: novo.por, carimbos: novo.carimbos });
    salvar(() => refFicha(tipo, id).set(novo)).then((ok) => { if (!ok && reg.dados === dados) { Object.assign(reg, antes); mudou(); } });
    mudou();
  }

  // ----- arquivo: baixar, salvar no Google Drive e trocar pela ficha de um arquivo do Drive -----
  function arquivoRapida(acao) {
    const reg = registroDe(FR.tipo, FR.id); if (!reg) return;
    const B = window.__backup, d = reg.dados || {}, nomeF = d.NOME || tituloFicha(FR.tipo, FR.id);
    const nomeArq = B.nomeArquivo(SISTEMA.id, { NOME: nomeF }, 'ficha');
    if (acao === 'baixar') { B.baixarArquivo(nomeArq, B.backupSoFicha(d)); toast('Ficha', `Arquivo de ${nomeF} baixado.`); return; }
    if (acao === 'salvar') { B.enviarProDrive(nomeArq, B.backupSoFicha(d), (t) => { if (t && !/^Abrindo/.test(t)) toast('Google Drive', t); }); return; }
    carregarRapida();
  }
  async function carregarRapida() {
    const { tipo, id } = FR;
    let texto;
    try { texto = await driveSketcher.abrir(); } catch (e) { toast('Google Drive', e.message || 'Não deu pra abrir o Drive.'); return; }
    if (texto == null) return;
    let b;
    try { b = window.__backup.lerBackup(texto); } catch (e) { toast('Ficha', e.message); return; }
    if (b.sistema !== SISTEMA.id) { toast('Ficha', `Essa ficha é de ${SISTEMAS[b.sistema].nome}, e a sessão é de ${SISTEMA.nome}.`); return; }
    let reg = registroDe(tipo, id);
    if (!reg || !S.sess || !S.mestre) return;
    const atual = (reg.dados && reg.dados.NOME) || tituloFicha(tipo, id), novoNome = b.ficha.NOME || 'sem nome';
    if (!(await confirmar(`Trocar a ficha de ${atual} pela do arquivo (${novoNome})?${tipo === 'player' ? ' O player vê a ficha nova na hora.' : ''}`, 'Trocar', 'Cancelar'))) return;
    reg = registroDe(tipo, id);
    if (!reg || !S.sess || !S.mestre) return;
    const { id: _i, ...resto } = reg, dados = b.ficha;
    const novo = { ...resto, ...(tipo === 'player' ? fichaDoMestre(dados, reg) : { dados, ts: agora(), por: S.me, nome: dados.NOME || '' }) };
    if (await salvar(() => refFicha(tipo, id).set(novo))) { Object.assign(reg, { dados, ts: novo.ts, por: novo.por, carimbos: novo.carimbos }); toast('Ficha', 'Ficha trocada pela do arquivo.'); mudou(); }
  }

  // ----- desenho -----
  function pintarRapida() {
    if (!FR.el) return;
    const reg = registroDe(FR.tipo, FR.id);
    if (!reg || !S.sess || !S.mestre || !S.aberto || S.sec !== 'ferramentas') { fecharRapida(false); return; }
    const d = reg.dados || {}, r = SISTEMA.fichaRapida.resumo(d);
    if (FR.pv != null) r.pv = FR.pv;
    const morreu = r.pv === 0 || marcada('mortas', FR.tipo, FR.id), chave = JSON.stringify([r, morreu, d.NOME, d.PAPEL, d.NIVEL, (d.__img || '').length, d.__boneco]);
    if (chave !== FR.chave) {
      FR.chave = chave;
      const dentro = FR.el.querySelector('.cm-fr-dentro'), foco = dentro.contains(document.activeElement) && document.activeElement.dataset.fr;
      const ferido = !morreu && r.pv != null && r.ferido != null && r.pv < r.ferido;
      const tit = d.NOME || tituloFicha(FR.tipo, FR.id), quem = [TIPOS_FICHA[FR.tipo], FR.tipo === 'player' && d.NOME ? nome(FR.id) : null, d.PAPEL ? d.PAPEL + (d.NIVEL ? ` ${d.NIVEL}` : '') : null].filter(Boolean).join(' · ');
      const bt = (fr, rot, conteudo, onclick, off) => h('button', { type: 'button', class: 'cm-fr-bt', 'data-fr': fr, 'aria-label': rot, disabled: off ? 'disabled' : null, onclick }, conteudo);
      const v = (x) => (x == null ? '–' : String(x));
      const rot = (t, x) => h('div', { class: 'cm-fr-rot' }, h('span', { text: t }), x ? h('span', { text: x }) : null);
      const cheios = r.pv == null ? 0 : r.max ? Math.ceil((r.pv / r.max) * 7) : 7;
      const TOPO = 8;
      FR.el.querySelector('.cm-fr').className = 'cm-fr' + (morreu ? ' cm-fr-morta' : ferido ? ' cm-fr-ferida' : '');
      rc(dentro,
        h('div', { class: 'cm-fr-topo' },
          h('span', { class: 'cm-fr-foto' }, retratoDe(d) ? h('img', { src: retratoDe(d), alt: '' }) : iniciais(tit)),
          h('div', { class: 'cm-fr-quem' }, h('h2', { text: tit }), h('span', { text: quem })),
          bt('x', 'Fechar', h('span', { class: 'cm-fr-x', 'aria-hidden': 'true' }), () => fecharRapida())),
        h('div', { class: 'cm-fr-vida' },
          h('div', { class: 'cm-fr-rot' }, h('span', { text: 'Vida' }), h('span', { class: 'cm-fr-estado', role: 'status', text: morreu ? 'Morta' : ferido ? 'Gravemente ferido' : r.pv == null ? 'Sem vida marcada' : 'De pé' })),
          h('div', { class: 'cm-fr-pv' }, bt('menos', 'Tirar 1 de vida', '−', () => mudarPvRapida(-1), r.pv == null || r.pv <= 0),
            h('b', {}, v(r.pv), r.max != null ? h('small', { text: '/' + r.max }) : null),
            bt('mais', 'Dar 1 de vida', '+', () => mudarPvRapida(1), r.pv == null || (r.max != null && r.pv >= r.max))),
          h('div', { class: 'cm-fr-barra', 'aria-hidden': 'true' }, Array.from({ length: 7 }, (_, i) => h('i', { class: i < cheios ? 'on' : null }))),
          h('div', { class: 'cm-fr-caixas' }, r.caixas.map(([t, x]) => h('div', {}, h('b', { text: v(x) }), h('span', { text: t }))))),
        h('div', { class: 'cm-fr-acao' },
          rot('Ataques', r.ataques.length ? 'Dano' : null),
          r.ataques.length ? r.ataques.map((a) => h('div', { class: 'cm-fr-at' }, h('span', { text: a.nome }), a.bonus != null ? h('b', { text: '+' + a.bonus }) : null, h('em', { text: a.dano || '–' }))) : h('p', { class: 'cm-fr-vazio', text: 'Nenhuma arma na ficha.' }),
          rot('Melhores perícias', r.pericias.length > TOPO ? `${TOPO} de ${r.pericias.length}` : null),
          r.pericias.length ? h('div', { class: 'cm-fr-per' }, r.pericias.slice(0, TOPO).map((p) => h('div', {}, h('span', { text: p.nome }), h('b', { text: p.total })))) : h('p', { class: 'cm-fr-vazio', text: 'Nenhuma perícia na ficha.' })),
        h('div', { class: 'cm-fr-atr' }, r.atributos.map(([t, x]) => h('div', {}, h('span', { text: t }), h('b', { text: v(x) })))),
        h('div', { class: 'cm-fr-arq' }, rot('Arquivo'), h('div', { class: 'cm-fr-arq-bts' },
          bt('baixar', 'Baixar a ficha em arquivo', 'Baixar', () => arquivoRapida('baixar')),
          prepararDrive(bt('drive-salvar', 'Salvar a ficha no Google Drive', 'Salvar no Drive', () => arquivoRapida('salvar'))),
          prepararDrive(bt('drive-abrir', 'Trocar pela ficha de um arquivo do Google Drive', 'Carregar do Drive', () => arquivoRapida('carregar'))))),
        h('div', { class: 'cm-fr-pe' }, h('p', { text: r.extra.join(', ') }), h('button', { type: 'button', class: 'cm-fr-bt cm-fr-completa', 'data-fr': 'completa', onclick: completaRapida, text: 'Ficha completa' })));
      if (foco) { const b = dentro.querySelector(`[data-fr="${foco}"]:not(:disabled)`); (b || FR.el.querySelector('.cm-fr')).focus({ preventScroll: true }); }
    }
    posRapida();
  }
  // do lado do card, onde couber; sem espaço dos lados (celular), no meio da largura, embaixo
  function posRapida() {
    if (!FR.el) return;
    const caixa = FR.el.querySelector('.cm-fr'), mira = FR.el.querySelector('.cm-fr-mira'), fio = FR.el.querySelector('.cm-fr-fio');
    const card = FR_CARD(FR.tipo, FR.id), c = card && card.getBoundingClientRect(), W = innerWidth, H = innerHeight, L = caixa.offsetWidth, A = caixa.offsetHeight;
    const some = !c || !c.width;
    mira.classList.toggle('cm-fr-sem', some);
    if (!some) Object.assign(mira.style, { left: c.left + 'px', top: c.top + 'px', width: c.width + 'px', height: c.height + 'px' });
    const V = 42; // o vão onde passa o fio
    const dir = !some && c.right + V + L <= W - 8, esq = !some && !dir && c.left - V - L >= 8;
    const x = dir ? c.right + V : esq ? c.left - V - L : (W - L) / 2;
    const y = Math.max(8, Math.min(H - A - 8, dir || esq ? c.top + c.height / 2 - A / 2 : H));
    Object.assign(caixa.style, { left: Math.max(0, x) + 'px', top: y + 'px' });
    fio.hidden = !(dir || esq);
    if (!fio.hidden) Object.assign(fio.style, { left: (dir ? c.right : c.left - V) + 'px', top: Math.max(y + 40, Math.min(y + A - 50, c.top + c.height / 2)) + 'px', width: V + 'px' });
    molduraRapida(caixa.querySelector('.cm-fr-moldura'), L, A);
  }
  function molduraRapida(el, L, A) {
    if (el.dataset.t === `${L}x${A}`) return;
    el.dataset.t = `${L}x${A}`;
    const m = Math.min(270, L * 0.68), listras = [];
    for (let x = m + 28; x < Math.min(m + 142, L - 22); x += 14) listras.push(`M${x} 9l7-8h7l-7 8z`);
    el.innerHTML = `<svg width="${L}" height="${A}" viewBox="0 0 ${L} ${A}">`
      + `<path class="cm-fr-m1" d="M24 1.5H${m}l12 12H${L - 1.5}V${A - 34}l-32 32.5H190l-9-9H60l-9 9H1.5V24z"/>`
      + `<path class="cm-fr-m2" d="M1.5 24L24 1.5H120M${L - 1.5} ${A - 34}l-32 32.5H${L - 150}M3 96V210"/>`
      + `<path class="cm-fr-m3" d="${listras.join('')}"/>${L > 560 ? `<path class="cm-fr-m4" d="M${L - 130} 6H${L - 2}"/>` : ''}</svg>`;
  }
  addEventListener('resize', posRapida);
