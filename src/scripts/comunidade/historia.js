  // ---------- HISTÓRIA: o quadro da mesa (texto, imagem e desenho em cima de uma grade) e os lugares da cidade ----------
  // Cada coisa no quadro é texto, imagem, traço ou marca: no servidor da sala (sala-ao-vivo.js) ou, sem ele, um documento
  // em sessoes/{sid}/quadro. Texto, imagem e desenho são do mestre; o player marca pontos (marca) e usa o laser (passa
  // pela sala e não fica guardado). Cada um mexe no que é seu e o mestre mexe em tudo. As imagens ficam ATRÁS da grade;
  // o mestre escolhe a cor da grade e do fundo.
  const QW = 3200, QH = 2000;                    // tamanho do quadro (unidades do quadro)
  const Q_CORES = ['auto', '#111111', '#ffffff', '#cf2b21', '#f2a900', '#05d9e8', '#3fae5a', '#9b59cf', '#ff2a6d'];
  const Q_ESP = [['Fino', 4], ['Médio', 9], ['Grosso', 18]];
  const Q_TAM = [['P', 28], ['M', 42], ['G', 68]];
  const Q_FUNDOS = [['Rede (padrão)', '#0d1016', 'tema'], ['Claro', '#f4f1ea', '#c9c3b6'], ['Escuro', '#15161a', '#3a3d46'], ['Papel vermelho', '#fbe9e4', '#e3a597'], ['Azul planta', '#0f2238', '#2d5a86']];
  const qPode = (it) => !!S.me && S.escreve && (S.mestre || it.autor === S.me);
  const Q_DO_PLAYER = ['mover', 'marca', 'laser']; // as ferramentas do player (as outras são do mestre)
  const qCorMarca = (c) => (!c || c === 'auto' ? 'var(--red)' : c);
  // gravar no quadro: pelo servidor da sala quando ele está ligado (a tela muda na hora e volta atrás se ele
  // recusar); senão, no Firestore
  const qNovoId = () => 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const qTrocar = (fn) => salaAoVivo.mexerQuadro(fn);
  async function qPor(itens) {
    const lista = Array.isArray(itens) ? itens : [itens];
    if (!salaAoVivo.ativo()) { for (const d of lista) await col('quadro').add(d); return; }
    const novos = lista.map((d) => ({ ...d, id: qNovoId() })), ids = new Set(novos.map((x) => x.id));
    qTrocar((l) => l.concat(novos));
    try { for (let i = 0; i < novos.length; i += 100) await salaAoVivo.enviar({ t: 'quadro+', itens: novos.slice(i, i + 100) }); } catch (e) { qTrocar((l) => l.filter((x) => !ids.has(x.id))); throw e; }
  }
  async function qMudar(id, campos) {
    if (!salaAoVivo.ativo()) { await dok('quadro', id).update(campos); return; }
    const antes = (S.d.quadro || []).find((x) => x.id === id); if (!antes) return;
    qTrocar((l) => l.map((x) => (x.id === id ? { ...x, ...campos } : x)));
    try { await salaAoVivo.enviar({ t: 'quadro~', id, campos }); } catch (e) { qTrocar((l) => l.map((x) => (x.id === id ? antes : x))); throw e; }
  }
  async function qTirar(ids) {
    if (!salaAoVivo.ativo()) { for (const id of ids) await dok('quadro', id).delete(); return; }
    const sai = new Set(ids), tirados = (S.d.quadro || []).filter((x) => sai.has(x.id));
    qTrocar((l) => l.filter((x) => !sai.has(x.id)));
    try { for (let i = 0; i < ids.length; i += 100) await salaAoVivo.enviar({ t: 'quadro-', ids: ids.slice(i, i + 100) }); } catch (e) { qTrocar((l) => l.filter((x) => !sai.has(x.id)).concat(tirados)); throw e; }
  }
  async function qConfSalvar(conf) {
    if (!salaAoVivo.ativo()) { await dok('conteudo', 'quadro').set({ ...conf, autor: S.me, ts: agora() }); return; }
    const antes = S.d.quadroConf;
    salaAoVivo.quadroConfLocal({ ...conf });
    try { await salaAoVivo.enviar({ t: 'quadro-conf', conf }); } catch (e) { salaAoVivo.quadroConfLocal(antes); throw e; }
  }
  const qConf = () => ({ fundo: '#0d1016', grade: 'tema', ...((S.d.quadroConf) || {}) });
  const qGrade = (g) => (!g || g === 'tema' ? 'color-mix(in srgb,var(--red) 45%,transparent)' : g);
  // cor "auto": preto em fundo claro, branco em fundo escuro (continua legível se o mestre trocar o fundo)
  const qTinta = () => { const f = (qConf().fundo || '#ffffff').replace('#', ''); const n = parseInt(f.length === 3 ? f.replace(/./g, '$&$&') : f, 16); const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return l < 0.5 ? '#f2f2f2' : '#111111'; };
  const qCorReal = (c) => (!c || c === 'auto' ? qTinta() : c);
  const qPts = (pts) => { let d = ''; for (let i = 0; i < pts.length; i += 2) d += (i ? 'L' : 'M') + pts[i] + ' ' + pts[i + 1]; return d; };
  function qCoord(e) {
    const t = S.ui.qTabua.getBoundingClientRect(), z = S.qz || 0.4;
    return { x: Math.round((e.clientX - t.left) / z), y: Math.round((e.clientY - t.top) / z) };
  }
  function qAjustar() {
    const v = S.ui.qVista; if (!v) return;
    S.qz = Math.max(0.1, Math.min(2, Math.max(v.clientWidth / QW, v.clientHeight / QH)));
    pintarQuadro(); v.scrollLeft = 0; v.scrollTop = 0;
  }
  function qZoom(f, cx, cy) {
    const v = S.ui.qVista; if (!v) return;
    const r = v.getBoundingClientRect(), z0 = S.qz || 0.4;
    if (cx == null) { cx = r.left + v.clientWidth / 2; cy = r.top + v.clientHeight / 2; }
    const bx = (v.scrollLeft + cx - r.left) / z0, by = (v.scrollTop + cy - r.top) / z0;
    S.qz = Math.max(0.1, Math.min(2, z0 * f));
    pintarQuadro();
    v.scrollLeft = bx * S.qz - (cx - r.left); v.scrollTop = by * S.qz - (cy - r.top);
  }
  SECOES.historia = {
    montar(w) {
      w.append(h('div', { class: 'cm-h' }, h('h2', { text: 'História' })));
      if (!S.qFerr) { S.qFerr = 'mover'; S.qCor = 'auto'; S.qEsp = 9; S.qTam = 42; }
      // barra de ferramentas
      const arq = h('input', { type: 'file', accept: 'image/*', style: 'display:none' });
      arq.addEventListener('change', async () => {
        const f = arq.files && arq.files[0]; arq.value = ''; if (!f) return;
        toast('História', 'Enviando a imagem…');
        await salvar(async () => {
          let iw = 800, ih = 600; try { const b = await createImageBitmap(f); iw = b.width; ih = b.height; } catch { /* ok */ }
          const id = await enviarImagem(f, 1800);
          const v = S.ui.qVista, z = S.qz || 0.4;
          const w0 = Math.min(1000, iw), h0 = Math.round(w0 * ih / iw);
          const cx = v ? (v.scrollLeft + v.clientWidth / 2) / z : QW / 2, cy = v ? (v.scrollTop + v.clientHeight / 2) / z : QH / 2;
          await qPor({ tipo: 'imagem', img: id, x: Math.round(cx - w0 / 2), y: Math.round(cy - h0 / 2), w: w0, h: h0, autor: S.me, ts: agora() });
        });
        S.qFerr = 'mover'; pintarBarraQ();
      });
      const ICO = {
        mover: '<path d="M12 2l3 3h-2v4h4V7l3 3-3 3v-2h-4v4h2l-3 3-3-3h2v-4H7v2l-3-3 3-3v2h4V5H9z"/>',
        texto: '<path d="M5 4h14v4h-2V6h-4v12h2v2H9v-2h2V6H7v2H5z"/>',
        lapis: '<path d="M16.5 3.5l4 4L8 20H4v-4zM14.8 5.2l4 4"/>',
        borracha: '<path d="M15 3l6 6-9.5 9.5H6L3 15.5zM9 9l6 6M12 20h9"/>',
        imagem: '<path d="M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9.5a1.5 1.5 0 1 0 0-.01"/>',
        marca: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="5" fill="none"/><circle cx="12" cy="12" r="1.5"/>',
        laser: '<path d="M4 20l9-9M15 9l2-2M13 4l1 3M20 11l-3-1M17 4l-1.5 2.5M20 7l-2.5 1.5"/>',
      };
      const icone = (k) => { const sp = h('span', { class: 'cm-qico', 'aria-hidden': 'true' }); sp.innerHTML = `<svg viewBox="0 0 24 24">${ICO[k]}</svg>`; return sp; };
      const ferrB = (k, t, fn) => h('button', { type: 'button', class: 'cm-qdb' + (S.qFerr === k ? ' on' : ''), 'data-f': k, 'aria-pressed': String(S.qFerr === k), title: t, 'aria-label': t,
        onclick: fn || (() => { S.qFerr = k; S.qSel = null; pintarBarraQ(); pintarQuadro(); }) }, icone(k), h('span', { class: 'cm-qdl', text: t }));
      S.ui.qDoca = h('div', { class: 'cm-qdoca', role: 'toolbar', 'aria-label': 'Ferramentas do quadro' });
      S.ui.qOpc = h('div', { class: 'cm-qopc' });
      S.ui.qSelB = h('div', { class: 'cm-qselb' });
      S.ui.qZoomB = h('div', { class: 'cm-qzoomb' });
      const pintarBarraQ = () => {
        const pode = !!S.me && S.escreve;
        if (!S.mestre && !Q_DO_PLAYER.includes(S.qFerr)) S.qFerr = 'mover';
        const sel = S.qSel && (S.d.quadro || []).find((x) => x.id === S.qSel);
        rc(S.ui.qDoca, ferrB('mover', 'Mover'), pode && S.mestre ? [ferrB('texto', 'Texto'), ferrB('lapis', 'Desenhar'), ferrB('borracha', 'Borracha'), ferrB('imagem', 'Imagem', () => arq.click())] : null,
          pode ? [ferrB('marca', 'Marcar'), ferrB('laser', 'Laser')] : null, arq);
        const mostraOpc = pode && ['texto', 'lapis', 'marca'].includes(S.qFerr);
        S.ui.qOpc.hidden = !mostraOpc;
        if (mostraOpc) rc(S.ui.qOpc,
          h('div', { class: 'cm-qcores' }, Q_CORES.map((c) => h('button', { type: 'button', class: 'cm-qcor' + (S.qCor === c ? ' on' : '') + (c === 'auto' ? ' cm-qauto' : ''), style: `--c:${c === 'auto' ? qTinta() : c}`, 'aria-label': c === 'auto' ? 'Cor automática (contrasta com o fundo)' : `Cor ${c}`, title: c === 'auto' ? 'Automática: contrasta com o fundo' : c, onclick: () => { S.qCor = c; pintarBarraQ(); } }))),
          S.qFerr === 'marca' ? null : h('div', { class: 'cm-qtams' }, (S.qFerr === 'lapis' ? Q_ESP : Q_TAM).map(([n, v]) => {
            const on = S.qFerr === 'lapis' ? S.qEsp === v : S.qTam === v;
            return h('button', { type: 'button', class: 'cm-qtam' + (on ? ' on' : ''), title: n, 'aria-label': n, onclick: () => { if (S.qFerr === 'lapis') S.qEsp = v; else S.qTam = v; pintarBarraQ(); } },
              S.qFerr === 'lapis' ? h('i', { style: `height:${Math.max(2, v / 3)}px` }) : h('b', { text: 'Aa', style: `font-size:${10 + v / 6}px` }));
          })));
        S.ui.qSelB.hidden = !(sel && qPode(sel));
        if (sel && qPode(sel)) rc(S.ui.qSelB, sel.tipo === 'texto' ? h('button', { type: 'button', class: 'cm-qsb', text: 'Editar', onclick: () => qEditarTexto(sel) }) : null,
          h('button', { type: 'button', class: 'cm-qsb cm-qsb-x', text: 'Apagar', onclick: () => qApagar(sel.id) }));
        rc(S.ui.qZoomB, h('button', { type: 'button', class: 'cm-qzb', 'aria-label': 'Afastar', text: '−', onclick: () => qZoom(1 / 1.25) }),
          h('button', { type: 'button', class: 'cm-qzb cm-qzpct', title: 'Ajustar o quadro na tela', text: Math.round((S.qz || 0.4) * 100) + '%', onclick: qAjustar }),
          h('button', { type: 'button', class: 'cm-qzb', 'aria-label': 'Aproximar', text: '+', onclick: () => qZoom(1.25) }),
          S.mestre ? h('button', { type: 'button', class: 'cm-qzb cm-qzfundo', text: 'Fundo', title: 'Cor do fundo e da grade', onclick: qFundo }) : null);
      };
      S.ui.qPintarBarra = pintarBarraQ;
      S.ui.qVista = h('div', { class: 'cm-qvista', tabindex: '0', 'aria-label': 'Quadro da história' });
      S.ui.qTabua = h('div', { class: 'cm-qtabua', style: `width:${QW}px;height:${QH}px` });
      S.ui.qVista.append(S.ui.qTabua);
      S.ui.qCena = h('div', { class: 'cm-qcena' }, S.ui.qVista, h('div', { class: 'cm-qvinheta', 'aria-hidden': 'true' }), S.ui.qDoca, S.ui.qOpc, S.ui.qSelB, S.ui.qZoomB);
      w.append(S.ui.qCena);
      qEventos(S.ui.qVista);
      // lugares da cidade: NPCs e missões continuam ligados a eles
      S.ui.lugares = h('div', { class: 'cm-lista' });
      S.ui.lugAcoes = h('span', { class: 'cm-row' });
      w.append(h('div', { class: 'cm-row cm-qlug' }, h('span', { class: 'cm-faixa', text: 'Lugares' }), h('span', { style: 'flex:1' }), S.ui.lugAcoes), S.ui.lugares);
      if (S.mestre && S.d.muralAntigo === null) procurarMuralAntigo();
      if (S.mestre && S.d.pistasAntigas === null) procurarPistasAntigas();
      pintarBarraQ();
      requestAnimationFrame(() => { if (!S.qz) qAjustar(); else pintarQuadro(); });
    },
    atualizar() {
      if (!S.qArrasto) { pintarQuadro(); if (S.ui.qPintarBarra) S.ui.qPintarBarra(); }
      const ord = [...S.d.locais].sort((a, b) => (a.tipo === 'distrito' ? 0 : 1) - (b.tipo === 'distrito' ? 0 : 1) || (a.nome || '').localeCompare(b.nome || ''));
      const conta = (n, um, varios) => (n ? `${n} ${n === 1 ? um : varios}` : null);
      rc(S.ui.lugares, ...(ord.length ? ord.map((l) => h('button', { type: 'button', class: 'cm-linha cm-lugar', style: `--pc:${l.cor || 'var(--red)'}`, onclick: () => verLocal(l.id) },
        h('span', { class: 'cm-rot', text: TIPOS_LOCAL[l.tipo] || 'Local' }),
        h('span', { class: 'cm-linha-txt' }, h('b', { text: l.nome }), l.descricao ? h('small', { text: corte(l.descricao, 140) }) : null),
        h('span', { class: 'cm-quando', text: conta(npcsEm(l.id).length, 'NPC', 'NPCs') || '' })))
        : [h('div', { class: 'cm-vazio', text: S.mestre ? 'Nenhum lugar ainda. Use “＋ Lugar”.' : 'Nenhum lugar marcado.' })]));
      // mestre: a cidade, lugar novo e o que sobrou das versões antigas (o mapa e os recados do mural vão pro
      // quadro; as pistas, que podem ter segredo, vão pra um arquivo só do mestre)
      if (S.mestre) {
        const ma = S.d.muralAntigo || [], pa = S.d.pistasAntigas || [];
        rc(S.ui.lugAcoes, btn('Editar cidade', editarCidade, 'cm-mini'), btn('＋ Lugar', () => formLocal(null), 'cm-mini'),
          S.d.mapa && S.d.mapa.img ? btn('Pôr o mapa antigo no quadro', mapaProQuadro, 'cm-mini') : null,
          ma.length ? btn(`Pôr os recados antigos no quadro (${ma.length})`, muralProQuadro, 'cm-mini') : null,
          pa.length ? btn(`Baixar as pistas antigas (${pa.length})`, baixarPistasAntigas, 'cm-mini') : null);
      }
    },
  };
  // ----- o que sobrou das versões antigas: o mapa da cidade e os recados do mural viram coisas do quadro -----
  async function mapaProQuadro() {
    const m = S.d.mapa; if (!m || !m.img) return;
    const ok = await salvar(async () => {
      await qPor({ tipo: 'imagem', img: m.img, x: 0, y: 0, w: QW, h: QH, autor: S.me, ts: agora() });
      await dok('conteudo', 'mapa').set({ ...m, img: null, autor: S.me, ts: agora() });
    });
    if (ok) toast('História', 'Mapa colocado no quadro. Use “Mover” pra ajustar o tamanho.');
  }
  // só o mestre procura (uma vez por sala): o mural não tem mais tela, então ninguém fica ouvindo ele
  async function procurarMuralAntigo() {
    S.d.muralAntigo = [];
    try {
      const s = await col('mural').orderBy('ts').limit(300).get();
      S.d.muralAntigo = s.docs.map((d) => ({ ...d.data(), id: d.id }));
    } catch { /* sem permissão ou sem conexão: fica sem o botão */ }
    if (S.d.muralAntigo.length) atualizar();
  }
  async function muralProQuadro() {
    const posts = S.d.muralAntigo || []; if (!posts.length) return;
    if (!(await confirmar(`Pôr os ${posts.length} recados do mural antigo no quadro da História? Cada um vira um texto (com o nome de quem escreveu e os comentários) e o mural antigo é apagado.`, 'Pôr no quadro'))) return;
    toast('História', 'Levando os recados pro quadro…');
    const ok = await salvar(async () => {
      const coms = (await col('comentarios').get()).docs.map((d) => ({ ...d.data(), id: d.id }));
      const falta = [...new Set([...posts, ...coms].map((x) => x.autor))].filter((u) => u && !(u in S.nomes));
      if (falta.length) { try { const ps = await S.user.profiles(falta); falta.forEach((u) => { S.nomes[u] = (ps && ps[u] && ps[u].name) || ''; }); } catch { /* fica "Alguém" */ } }
      let x = 60, y = 60;
      const novos = [];
      for (const p of posts) {
        const npc = p.npc && npcDe(p.npc);
        let txt = `${npc ? npc.nome : p.mestre ? 'Mestre' : nome(p.autor)}: ${p.texto || ''}`;
        coms.filter((c) => c.post === p.id).sort((a, b) => (a.ts || 0) - (b.ts || 0)).forEach((c) => { txt += `\n— ${nome(c.autor)}: ${c.texto || ''}`; });
        if (txt.length > 1500) txt = txt.slice(0, 1499) + '…';
        const alt = (txt.split('\n').length + Math.ceil(txt.length / 38)) * 36 + 30; // altura aproximada do texto (letra P)
        if (y + alt > QH - 40 && y > 60) { y = 60; x += 780; if (x > QW - 700) x = 90; }
        novos.push({ tipo: 'texto', texto: txt, x, y, w: 720, cor: 'auto', tam: 28, autor: S.me, ts: p.ts || agora() });
        y += alt;
      }
      await qPor(novos);
      for (const c of coms) await dok('comentarios', c.id).delete();
      for (const p of posts) await dok('mural', p.id).delete();
      for (const d of (await col('denuncias').get()).docs) await dok('denuncias', d.id).delete(); // as denúncias eram dos recados do mural
    });
    if (ok) { S.d.muralAntigo = []; toast('História', 'Recados colocados no quadro.'); atualizar(); }
  }
  // as Pistas saíram (o Chat da mesa ficou no lugar). O que o mestre tinha (publicadas e rascunhos, com
  // respostas e as teorias da mesa) vira um arquivo de texto pra ele guardar, e sai do banco.
  async function procurarPistasAntigas() {
    S.d.pistasAntigas = [];
    try {
      const [pub, ras] = await Promise.all([col('pistas').get(), col('rascunhos').get()]);
      const m = new Map();
      pub.docs.forEach((d) => m.set(d.id, { ...d.data(), id: d.id, publicada: true }));
      ras.docs.forEach((d) => m.set(d.id, { ...(m.get(d.id) || {}), ...d.data(), id: d.id }));
      S.d.pistasAntigas = [...m.values()].sort((a, b) => (a.ts || 0) - (b.ts || 0));
    } catch { /* sem permissão ou sem conexão: fica sem o botão */ }
    if (S.d.pistasAntigas.length) atualizar();
  }
  async function baixarPistasAntigas() {
    const ps = S.d.pistasAntigas || []; if (!ps.length) return;
    if (!(await confirmar(`As Pistas saíram do Sketcher (no lugar entrou o Chat da mesa). Baixar as ${ps.length} pistas desta sessão num arquivo de texto (com as respostas e as teorias da mesa) e apagar do servidor?\n\nO arquivo fica só com você: o que era rascunho ou resposta continua em segredo.`, 'Baixar e apagar'))) return;
    let desc = [];
    try { desc = (await col('descobertas').get()).docs.map((d) => ({ ...d.data(), id: d.id })); } catch { /* sem as teorias */ }
    const falta = [...new Set(desc.map((d) => d.autor))].filter((u) => u && !(u in S.nomes));
    if (falta.length) { try { const ps2 = await S.user.profiles(falta); falta.forEach((u) => { S.nomes[u] = (ps2 && ps2[u] && ps2[u].name) || ''; }); } catch { /* fica "Alguém" */ } }
    const TIPOS = { documento: 'Documento', cifrada: 'Mensagem cifrada', enigma: 'Enigma', arquivo: 'Arquivo', transmissao: 'Transmissão' };
    const linhas = [`Pistas da sessão “${S.sess.nome || 'Sessão'}” — salvas em ${new Date().toLocaleString('pt-BR')}`, ''];
    for (const p of ps) {
      linhas.push('='.repeat(60), `${(p.titulo || 'Sem título').toUpperCase()}`, `${TIPOS[p.tipo] || 'Pista'} · ${p.publicada ? 'publicada' : 'rascunho'}${p.ts ? ' · ' + new Date(p.ts).toLocaleDateString('pt-BR') : ''}`);
      const lugar = p.local && localDe(p.local), npc = p.npc && npcDe(p.npc);
      if (lugar) linhas.push(`Lugar: ${lugar.nome}`);
      if (npc) linhas.push(`NPC: ${npc.nome}`);
      if (p.pergunta) linhas.push(`Pergunta: ${p.pergunta}`);
      if (p.resposta) linhas.push(`Resposta: ${p.resposta}`);
      linhas.push('', p.texto || (p.cifra ? '(conteúdo cifrado — o texto original estava no rascunho, que não existe mais)' : '(sem texto)'));
      const rs = [...new Set(desc.filter((d) => d.pista === p.id && d.tipo === 'resolveu').map((d) => nome(d.autor)))];
      if (rs.length) linhas.push('', `Decifrada por: ${rs.join(', ')}`);
      const ts = desc.filter((d) => d.pista === p.id && d.tipo === 'nota').sort((a, b) => (a.ts || 0) - (b.ts || 0));
      if (ts.length) linhas.push('', 'Teorias da mesa:', ...ts.map((d) => `— ${nome(d.autor)}: ${d.texto || ''}`));
      linhas.push('');
    }
    const a = h('a', { href: URL.createObjectURL(new Blob([linhas.join('\n')], { type: 'text/plain;charset=utf-8' })), download: `pistas-${(S.sess.nome || 'sessao').trim().replace(/[\\/:*?"<>|]+/g, '-')}.txt` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    const ok = await salvar(async () => {
      for (const d of desc) await dok('descobertas', d.id).delete();
      for (const p of ps) { if (p.publicada) await dok('pistas', p.id).delete(); await dok('rascunhos', p.id).delete(); }
    });
    if (ok) { S.d.pistasAntigas = []; toast('Pistas', 'Arquivo baixado e pistas antigas apagadas.'); atualizar(); }
  }
  // desenha o quadro inteiro (é rápido: poucas dezenas de coisas)
  function pintarQuadro() {
    const t = S.ui.qTabua; if (!t || !t.isConnected) return;
    if (t.querySelector('.cm-qeditor')) return; // texto sendo escrito: o quadro espera terminar pra redesenhar
    const c = qConf(), z = S.qz || 0.4;
    t.style.zoom = z;
    t.style.setProperty('--q-fundo', c.fundo); t.style.setProperty('--q-grade', qGrade(c.grade));
    if (S.ui.qCena) { S.ui.qCena.style.setProperty('--q-fundo', c.fundo); S.ui.qCena.style.setProperty('--q-grade', qGrade(c.grade)); }
    t.dataset.ferr = S.qFerr;
    const its = [...(S.d.quadro || [])].sort((a, b) => (a.ts || 0) - (b.ts || 0));
    const imgs = its.filter((i) => i.tipo === 'imagem'), tracos = its.filter((i) => i.tipo === 'traco'), textos = its.filter((i) => i.tipo === 'texto'), marcas = its.filter((i) => i.tipo === 'marca');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('class', 'cm-qtracos'); svg.setAttribute('viewBox', `0 0 ${QW} ${QH}`);
    for (const tr of tracos) {
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', qPts(tr.pts || [])); p.setAttribute('stroke', qCorReal(tr.cor)); p.setAttribute('stroke-width', tr.esp || 6);
      p.dataset.id = tr.id; if (qPode(tr)) p.classList.add('cm-qmeu'); if (S.qSel === tr.id) p.classList.add('cm-qsel');
      svg.append(p);
    }
    S.ui.qSvg = svg;
    const el = (it, filho) => {
      const d = h('div', { class: `cm-qit cm-q-${it.tipo}` + (qPode(it) ? ' cm-qmeu' : '') + (S.qSel === it.id ? ' cm-qsel' : ''), 'data-id': it.id, style: `left:${it.x}px;top:${it.y}px;width:${it.w || 360}px;${it.h && it.tipo === 'imagem' ? `height:${it.h}px;` : ''}` }, filho);
      if (S.qSel === it.id && qPode(it) && it.tipo !== 'traco') d.append(h('span', { class: 'cm-qalca', 'data-alca': it.id, title: 'Arraste pra mudar o tamanho' }));
      return d;
    };
    rc(t,
      h('div', { class: 'cm-qbase' }),
      imgs.map((it) => el(it, h('img', { src: imgSrc(it.img), alt: '', draggable: 'false' }))),
      h('div', { class: 'cm-qgrade', 'aria-hidden': 'true' }, Array.from({ length: QW / 200 }, (_, i) => h('span', { class: 'cm-qcx', style: `left:${i * 200 + 10}px`, text: String.fromCharCode(65 + i) })), Array.from({ length: QH / 200 }, (_, i) => h('span', { class: 'cm-qcy', style: `top:${i * 200 + 8}px`, text: String(i + 1) }))),
      svg,
      textos.map((it) => el(it, h('div', { class: 'cm-qtexto', style: `color:${qCorReal(it.cor)};font-size:${it.tam || 42}px`, text: it.texto || '' }),
        h('small', { class: 'cm-qautor', text: it.autor === S.sess.gm ? 'mestre' : nome(it.autor) }))),
      marcas.map((it) => h('div', { class: 'cm-qit cm-q-marca' + (qPode(it) ? ' cm-qmeu' : '') + (S.qSel === it.id ? ' cm-qsel' : ''), 'data-id': it.id, style: `left:${it.x}px;top:${it.y}px;--mc:${qCorMarca(it.cor)}` },
        h('i', { class: 'cm-qmarca-alvo', 'aria-hidden': 'true' }), h('small', { class: 'cm-qautor', text: it.autor === S.sess.gm ? 'mestre' : nome(it.autor) }))),
      !its.length ? h('div', { class: 'cm-qvazio' }, h('b', { text: 'A história começa aqui' }), h('span', { text: S.escreve && S.mestre ? 'Escreva, desenhe ou solte uma imagem — use as ferramentas do lado esquerdo.' : S.escreve ? 'Quando o mestre escrever, aparece aqui. Você pode marcar pontos e usar o laser.' : 'Quando a mesa escrever, aparece aqui.' })) : null,
      qLaserCamada());
  }
  async function qApagar(id) {
    S.qSel = null;
    await salvar(() => qTirar([id]));
  }
  function qEditarTexto(it, novo) {
    const t = S.ui.qTabua; if (!t) return;
    const ta = h('textarea', { class: 'cm-qeditor', maxlength: 1500, style: `left:${it.x}px;top:${it.y}px;width:${Math.max(300, it.w || 360)}px;color:${novo ? '#111' : '#111'};font-size:${it.tam || S.qTam}px` });
    ta.value = it.texto || '';
    t.append(ta); S.qArrasto = 'editando';
    setTimeout(() => ta.focus(), 0);
    let feito = false;
    const fim = async (salvarTxt) => {
      if (feito) return; feito = true; S.qArrasto = null;
      const txt = ta.value.trim(); ta.remove();
      if (salvarTxt && txt) {
        if (novo) await salvar(() => qPor({ tipo: 'texto', texto: txt, x: it.x, y: it.y, w: Math.max(300, it.w || 360), cor: S.qCor, tam: S.qTam, autor: S.me, ts: agora() }));
        else if (txt !== it.texto) await salvar(() => qMudar(it.id, { texto: txt }));
      } else if (salvarTxt && !txt && !novo) await qApagar(it.id);
      pintarQuadro();
    };
    ta.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); fim(false); } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); fim(true); } e.stopPropagation(); });
    ta.addEventListener('blur', () => fim(true));
  }
  function qFundo() {
    const c = qConf();
    let fundo = c.fundo, grade = c.grade || 'tema';
    const corTema = () => { const v = getComputedStyle(document.documentElement).getPropertyValue('--red').trim(); return /^#[0-9a-f]{6}$/i.test(v) ? v : '#cf2b21'; };
    const prev = h('div', { class: 'cm-qprev' });
    const pinta = () => { prev.style.setProperty('--q-fundo', fundo); prev.style.setProperty('--q-grade', qGrade(grade)); rc(opcs, ...Q_FUNDOS.map(([n, f, g]) => h('button', { type: 'button', class: 'cm-qfp' + (f === fundo && g === grade ? ' on' : ''), style: `--f:${f};--g:${qGrade(g)}`, onclick: () => { fundo = f; grade = g; fI.value = f; gI.value = g === 'tema' ? corTema() : g; pinta(); } }, h('i'), h('span', { text: n })))); };
    const opcs = h('div', { class: 'cm-qfps' });
    const fI = h('input', { type: 'color', value: fundo, oninput: () => { fundo = fI.value; pinta(); } });
    const gI = h('input', { type: 'color', value: grade === 'tema' ? corTema() : grade, oninput: () => { grade = gI.value; pinta(); } });
    const corpoF = h('div', { style: 'display:flex;flex-direction:column;gap:12px;color:var(--ink)' },
      h('div', { class: 'cm-sub', text: 'As imagens ficam atrás da grade. Imagem clara pede grade escura; imagem escura, grade clara.' }),
      opcs, h('div', { class: 'cm-row' }, h('label', { class: 'cm-lbl' }, 'Cor do fundo', fI), h('label', { class: 'cm-lbl' }, 'Cor da grade', gI),
        btn('Grade na cor do site', () => { grade = 'tema'; gI.value = corTema(); pinta(); }, 'cm-mini')), prev);
    pinta();
    const j = janela('Fundo e grade', corpoF);
    corpoF.append(btn('Salvar', async () => { if (await salvar(() => qConfSalvar({ fundo, grade }))) j.fechar(); }, 'cm-pri'));
  }
  // mouse, dedo e caneta no quadro
  function qEventos(v) {
    let ar = null; // arrasto em andamento
    const itemEm = (e) => e.target.closest && e.target.closest('[data-id]');
    v.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (e.target.closest('.cm-qeditor')) return;
      const f = S.qFerr, p = qCoord(e);
      const alca = e.target.closest('[data-alca]');
      if (alca) {
        const it = (S.d.quadro || []).find((x) => x.id === alca.dataset.alca); if (!it) return;
        e.preventDefault(); v.setPointerCapture(e.pointerId);
        ar = { modo: 'tam', it, el: alca.parentElement, p0: p, w0: it.w || 360, h0: it.h || 0 }; S.qArrasto = 'tam'; return;
      }
      if (f === 'laser' && S.escreve) { e.preventDefault(); v.setPointerCapture(e.pointerId); ar = { modo: 'laser' }; S.qArrasto = 'laser'; laserComecar(p); return; }
      // marcar: toque numa marca pega ela (como o Mover); em qualquer outro lugar (até em cima de imagem), marca
      const naMarca = itemEm(e) && (S.d.quadro || []).some((x) => x.id === itemEm(e).dataset.id && x.tipo === 'marca');
      if (f === 'marca' && S.escreve && !naMarca) { e.preventDefault(); salvar(() => qPor({ tipo: 'marca', x: p.x, y: p.y, cor: S.qCor, autor: S.me, ts: agora() })); return; }
      if (f === 'lapis' && S.escreve && S.mestre) {
        e.preventDefault(); v.setPointerCapture(e.pointerId);
        const ns = 'http://www.w3.org/2000/svg', path = document.createElementNS(ns, 'path');
        path.setAttribute('stroke', qCorReal(S.qCor)); path.setAttribute('stroke-width', S.qEsp); S.ui.qSvg.append(path);
        ar = { modo: 'lapis', pts: [p.x, p.y], path }; path.setAttribute('d', qPts(ar.pts)); S.qArrasto = 'lapis'; return;
      }
      if (f === 'borracha' && S.mestre) { e.preventDefault(); v.setPointerCapture(e.pointerId); ar = { modo: 'borracha', ids: new Set() }; S.qArrasto = 'borracha'; qApagarEm(e, ar); return; }
      if (f === 'texto' && S.escreve && S.mestre) {
        const it = itemEm(e) && (S.d.quadro || []).find((x) => x.id === itemEm(e).dataset.id);
        if (it && it.tipo === 'texto' && qPode(it)) { qEditarTexto(it); return; }
        e.preventDefault(); qEditarTexto({ x: p.x, y: p.y - 10, w: 420 }, true); return;
      }
      // mover: pega a coisa (se for sua) ou arrasta a vista
      const alvo = itemEm(e), it = alvo && (S.d.quadro || []).find((x) => x.id === alvo.dataset.id);
      if (it && qPode(it) && it.tipo !== 'traco') {
        e.preventDefault(); v.setPointerCapture(e.pointerId);
        if (S.qSel !== it.id) { S.qSel = it.id; pintarQuadro(); S.ui.qPintarBarra(); }
        const el = S.ui.qTabua.querySelector(`.cm-qit[data-id="${CSS.escape(it.id)}"]`);
        ar = { modo: 'mover', it, el, p0: p, x0: it.x, y0: it.y, mexeu: false }; S.qArrasto = 'mover'; return;
      }
      if (it && qPode(it) && it.tipo === 'traco') { S.qSel = it.id; pintarQuadro(); S.ui.qPintarBarra(); return; }
      if (S.qSel) { S.qSel = null; pintarQuadro(); S.ui.qPintarBarra(); }
      if (e.pointerType === 'mouse') { e.preventDefault(); ar = { modo: 'vista', cx: e.clientX, cy: e.clientY, sl: v.scrollLeft, st: v.scrollTop }; v.setPointerCapture(e.pointerId); v.classList.add('cm-qpuxando'); }
    });
    v.addEventListener('pointermove', (e) => {
      if (!ar) return;
      if (ar.modo === 'vista') { v.scrollLeft = ar.sl - (e.clientX - ar.cx); v.scrollTop = ar.st - (e.clientY - ar.cy); return; }
      const p = qCoord(e);
      if (ar.modo === 'laser') { laserAndar(p); return; }
      if (ar.modo === 'lapis') { const n = ar.pts.length; if (Math.hypot(p.x - ar.pts[n - 2], p.y - ar.pts[n - 1]) >= 3) { ar.pts.push(p.x, p.y); ar.path.setAttribute('d', qPts(ar.pts)); } return; }
      if (ar.modo === 'borracha') { qApagarEm(e, ar); return; }
      if (ar.modo === 'mover') { const dx = p.x - ar.p0.x, dy = p.y - ar.p0.y; if (Math.abs(dx) + Math.abs(dy) > 2) ar.mexeu = true; ar.nx = Math.round(Math.max(-200, Math.min(QW - 40, ar.x0 + dx))); ar.ny = Math.round(Math.max(-200, Math.min(QH - 40, ar.y0 + dy))); if (ar.el) { ar.el.style.left = ar.nx + 'px'; ar.el.style.top = ar.ny + 'px'; } return; }
      if (ar.modo === 'tam') {
        const nw = Math.round(Math.max(80, ar.w0 + (p.x - ar.p0.x))); ar.nw = nw;
        if (ar.it.tipo === 'imagem' && ar.h0) { ar.nh = Math.round(nw * ar.h0 / ar.w0); ar.el.style.height = ar.nh + 'px'; }
        ar.el.style.width = nw + 'px';
      }
    });
    const solta = async () => {
      const a = ar; ar = null; if (S.qArrasto !== 'editando') S.qArrasto = null; v.classList.remove('cm-qpuxando');
      if (!a) return;
      if (a.modo === 'laser') { laserFim(); return; }
      if (a.modo === 'lapis') { if (a.pts.length >= 4) await salvar(() => qPor({ tipo: 'traco', pts: a.pts.slice(0, 4000), cor: S.qCor, esp: S.qEsp, autor: S.me, ts: agora() })); else a.path.remove(); }
      else if (a.modo === 'borracha') { if (a.ids.size) await salvar(() => qTirar([...a.ids])); }
      else if (a.modo === 'mover' && a.mexeu) await salvar(() => qMudar(a.it.id, { x: a.nx, y: a.ny }));
      else if (a.modo === 'tam' && a.nw) await salvar(() => qMudar(a.it.id, a.nh ? { w: a.nw, h: a.nh } : { w: a.nw }));
      pintarQuadro();
    };
    v.addEventListener('pointerup', solta); v.addEventListener('pointercancel', solta);
    v.addEventListener('dblclick', (e) => { const alvo = itemEm(e), it = alvo && (S.d.quadro || []).find((x) => x.id === alvo.dataset.id); if (it && it.tipo === 'texto' && qPode(it)) qEditarTexto(it); });
    v.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); e.stopPropagation(); qZoom(Math.pow(1.15, Math.max(-1, Math.min(1, -e.deltaY / 100))), e.clientX, e.clientY); }, { passive: false });
    v.addEventListener('keydown', (e) => { if ((e.key === 'Delete' || e.key === 'Backspace') && S.qSel && !e.target.closest('textarea')) { const it = (S.d.quadro || []).find((x) => x.id === S.qSel); if (it && qPode(it)) { e.preventDefault(); qApagar(it.id); } } });
  }
  // ----- laser: um traço que brilha e some; passa pela sala ao vivo (não fica guardado) -----
  const lasers = new Map(); // `${uid}:${k}` → { p (path), pts, t }
  let laserMeu = null; // { k, chave, fila, t }
  function qLaserCamada() {
    if (!S.ui.qLaser) {
      const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      sv.setAttribute('class', 'cm-qlaser'); sv.setAttribute('viewBox', `0 0 ${QW} ${QH}`); sv.setAttribute('aria-hidden', 'true');
      S.ui.qLaser = sv;
    }
    return S.ui.qLaser;
  }
  function laserPor(chave, pts, fim) {
    let l = lasers.get(chave);
    if (!l) {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      qLaserCamada().append(p); l = { p, pts: [] }; lasers.set(chave, l);
    }
    if (pts.length) { l.pts.push(...pts); l.p.setAttribute('d', qPts(l.pts.length > 2 ? l.pts : l.pts.concat(l.pts))); }
    clearTimeout(l.t);
    l.t = setTimeout(() => laserSome(chave), fim ? 0 : 4000); // sem notícia: some sozinho
  }
  function laserSome(chave) {
    const l = lasers.get(chave); if (!l) return;
    lasers.delete(chave); clearTimeout(l.t);
    l.p.classList.add('cm-qlz-some'); setTimeout(() => l.p.remove(), 1300);
  }
  // chegou da mesa (sala-ao-vivo.js)
  function laserChegou(d) { if (d && d.uid !== S.me && Array.isArray(d.pts)) laserPor(`${d.uid}:${d.k}`, d.pts, d.fim); }
  function laserMandar(fim) {
    const m = laserMeu; if (!m) return;
    const pts = m.fila.splice(0);
    if ((pts.length || fim) && salaAoVivo.ativo()) salaAoVivo.soltar({ t: 'laser', k: m.k, pts, fim: !!fim });
    if (fim) { clearInterval(m.t); laserMeu = null; }
  }
  function laserComecar(p) {
    if (laserMeu) laserFim();
    const k = Math.random().toString(36).slice(2, 10);
    laserMeu = { k, chave: `eu:${k}`, fila: [p.x, p.y], t: setInterval(() => laserMandar(false), 200) };
    laserPor(laserMeu.chave, [p.x, p.y], false);
  }
  function laserAndar(p) {
    const m = laserMeu; if (!m) return;
    m.fila.push(p.x, p.y);
    if (m.fila.length > 236) m.fila.splice(0, m.fila.length - 236);
    laserPor(m.chave, [p.x, p.y], false);
  }
  function laserFim() { const m = laserMeu; if (!m) return; laserMandar(true); laserSome(m.chave); }
  function qApagarEm(e, ar) {
    const alvo = document.elementFromPoint(e.clientX, e.clientY);
    const p = alvo && alvo.closest && alvo.closest('path[data-id]');
    if (!p || ar.ids.has(p.dataset.id)) return;
    const it = (S.d.quadro || []).find((x) => x.id === p.dataset.id);
    if (it && qPode(it)) { ar.ids.add(it.id); p.style.opacity = '.15'; }
  }

