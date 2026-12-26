  // ---------- HISTÓRIA: o quadro da mesa (texto, imagem e desenho em cima de uma grade) e os lugares da cidade ----------
  // Cada coisa no quadro é texto, imagem, traço ou marca: no servidor da sala (sala-ao-vivo.js) ou, sem ele, um documento
  // em sessoes/{sid}/quadro. Texto, imagem e desenho são do mestre; o player marca pontos (marca) e usa o laser (passa
  // pela sala e não fica guardado). Cada um mexe no que é seu e o mestre mexe em tudo. As imagens ficam ATRÁS da grade;
  // o mestre escolhe o desenho e a cor da grade e do fundo. As ferramentas iguais às do Quadro da ficha (laço, link, nota,
  // desfazer…) e o quadro que cresce ficam em historia-ferramentas.js.
  const QW = 3200, QH = 2000;                    // o quadro do começo (unidades do quadro); ele cresce conforme anda
  const Q_CORES = ['auto', '#111111', '#ffffff', '#cf2b21', '#f2a900', '#05d9e8', '#3fae5a', '#9b59cf', '#ff2a6d'];
  const Q_ESP = [['Fino', 4], ['Médio', 9], ['Grosso', 18], ['Marcador', 32]];
  const Q_TAM = [['P', 28], ['M', 42], ['G', 68]];
  const Q_FUNDOS = [['Rede (padrão)', '#0d1016', 'tema'], ['Claro', '#f4f1ea', '#c9c3b6'], ['Escuro', '#15161a', '#3a3d46'], ['Papel vermelho', '#fbe9e4', '#e3a597'], ['Azul planta', '#0f2238', '#2d5a86']];
  const Q_DESENHOS = [['grade', 'Grade'], ['relevo', 'Relevo'], ['hex', 'Hexágonos'], ['circuito', 'Circuito'], ['liso', 'Liso']];
  const qPode = (it) => !!S.me && S.escreve && (S.mestre || it.autor === S.me);
  const Q_DO_PLAYER = ['mover', 'marca', 'laser']; // as ferramentas do player (as outras são do mestre)
  const qCorMarca = (c) => (!c || c === 'auto' ? 'var(--red)' : c);
  // gravar no quadro: pelo servidor da sala quando ele está ligado (a tela muda na hora e volta atrás se ele
  // recusar); senão, no Firestore
  const qNovoId = () => 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const qTrocar = (fn) => salaAoVivo.mexerQuadro(fn);
  // tudo o que muda no quadro passa aqui: uma lista de { id, antes, depois } (a coisa inteira; null = não existe) ou
  // { id, antes, depois, muda: true } (só os campos). semHist: não entra no Desfazer (ele mesmo, ou coisa sem volta)
  async function qGravar(mud, semHist) {
    const tem = new Set((S.d.quadro || []).map((x) => x.id));
    const tirar = mud.filter((m) => !m.muda && !m.depois && tem.has(m.id)).map((m) => m.id);
    const por = mud.filter((m) => !m.muda && m.depois && !tem.has(m.id)).map((m) => ({ ...m.depois, id: m.id }));
    const mudar = mud.filter((m) => m.muda && tem.has(m.id)).map((m) => ({ id: m.id, campos: m.depois }));
    if (!salaAoVivo.ativo()) {
      for (const id of tirar) await dok('quadro', id).delete();
      for (const { id, ...d } of por) await dok('quadro', id).set(d);
      for (const m of mudar) await dok('quadro', m.id).update(m.campos);
    } else {
      const antes = S.d.quadro || [], toca = new Set(mud.map((m) => m.id)), sai = new Set(tirar), campos = new Map(mudar.map((m) => [m.id, m.campos]));
      qTrocar((l) => l.filter((x) => !sai.has(x.id)).map((x) => (campos.has(x.id) ? { ...x, ...campos.get(x.id) } : x)).concat(por));
      try {
        for (const ids of qLotes(tirar)) await salaAoVivo.enviar({ t: 'quadro-', ids });
        for (const itens of qLotes(por)) await salaAoVivo.enviar({ t: 'quadro+', itens });
        for (const itens of qLotes(mudar)) await salaAoVivo.enviar({ t: 'quadro~', itens });
      } catch (e) { qTrocar((l) => l.filter((x) => !toca.has(x.id)).concat(antes.filter((x) => toca.has(x.id)))); throw e; }
    }
    if (!semHist) qAnotar(mud);
  }
  // até 100 coisas e uns 500 KB por mensagem (um traço comprido tem uns 20 KB)
  function qLotes(l) {
    const out = []; let at = [], tam = 0;
    for (const x of l) { const n = JSON.stringify(x).length; if (at.length && (at.length >= 100 || tam + n > 500000)) { out.push(at); at = []; tam = 0; } at.push(x); tam += n; }
    if (at.length) out.push(at);
    return out;
  }
  const qPor = (itens, semHist) => qGravar((Array.isArray(itens) ? itens : [itens]).map((d) => { const id = d.id || qNovoId(); return { id, antes: null, depois: { ...d, id } }; }), semHist);
  async function qMudar(id, campos) {
    const it = (S.d.quadro || []).find((x) => x.id === id); if (!it) return;
    const VAZIO = { liga: [], cortes: [], cor: 'auto', w: 360 }, antes = {};
    for (const k of Object.keys(campos)) { const v = it[k] === undefined ? VAZIO[k] : it[k]; if (v !== undefined) antes[k] = v; }
    await qGravar([{ id, muda: true, antes, depois: campos }]);
  }
  const qTirar = (ids) => qGravar(ids.map((id) => ({ id, antes: (S.d.quadro || []).find((x) => x.id === id), depois: null })).filter((m) => m.antes));
  async function qConfSalvar(conf) {
    if (!salaAoVivo.ativo()) { await dok('conteudo', 'quadro').set({ ...conf, autor: S.me, ts: agora() }); return; }
    const antes = S.d.quadroConf;
    salaAoVivo.quadroConfLocal({ ...conf });
    try { await salaAoVivo.enviar({ t: 'quadro-conf', conf }); } catch (e) { salaAoVivo.quadroConfLocal(antes); throw e; }
  }
  const qConf = () => ({ fundo: '#0d1016', grade: 'tema', des: 'grade', ...((S.d.quadroConf) || {}) });
  const qGrade = (g) => (!g || g === 'tema' ? 'color-mix(in srgb,var(--red) 45%,transparent)' : g);
  // cor "auto": preto em fundo claro, branco em fundo escuro (continua legível se o mestre trocar o fundo)
  // no modo claro, o fundo padrão aparece claro (e as cores fixas mais escuras, pra ler); o que está gravado não muda
  const Q_ESCURO = '#0d1016', qVer = (f) => (f === Q_ESCURO && !document.documentElement.classList.contains('cpr-escuro') ? '#e6e7ee' : f);
  const qDia = () => qVer(qConf().fundo) !== qConf().fundo;
  const qTinta = () => { const f = (qVer(qConf().fundo) || '#ffffff').replace('#', ''); const n = parseInt(f.length === 3 ? f.replace(/./g, '$&$&') : f, 16); const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return l < 0.5 ? '#f2f2f2' : '#111111'; };
  const qCorReal = (c) => (!c || c === 'auto' ? qTinta() : qDia() ? `color-mix(in srgb,${c} 50%,#1c1a28)` : c);
  addEventListener('cpr-escuro', () => { if (S.ui && S.ui.qTabua) pintarQuadro(); });
  const qPts = (pts, cortes) => { const c = new Set(cortes || []); let d = ''; for (let i = 0; i < pts.length; i += 2) d += (i && !c.has(i) ? 'L' : 'M') + pts[i] + ' ' + pts[i + 1]; return d; };
  function qCoord(e) {
    const t = S.ui.qMundo.getBoundingClientRect(), z = S.qz || 0.4;
    return { x: Math.round((e.clientX - t.left) / z), y: Math.round((e.clientY - t.top) / z) };
  }
  // mostrar tudo o que tem no quadro. Ao abrir (inicio), se está tudo no quadro do começo, abre nele, como sempre
  function qAjustar(inicio) {
    const v = S.ui.qVista; if (!v || !v.clientWidth) return;
    pintarQuadro();
    const c = qCaixaDeTodos(S.d.quadro || []), f = 60;
    const cabe = !c || (c.x0 >= -f && c.y0 >= -f && c.x1 <= QW + f && c.y1 <= QH + f);
    if (!c || (inicio === true && cabe)) {
      S.qz = Math.max(0.1, Math.min(2, Math.max(v.clientWidth / QW, v.clientHeight / QH)));
      qLayout(); qCanto(0, 0);
    } else {
      S.qz = Math.max(0.1, Math.min(2, Math.min(v.clientWidth / (c.x1 - c.x0), v.clientHeight / (c.y1 - c.y0)) * 0.92));
      const w = v.clientWidth / S.qz, a = v.clientHeight / S.qz, x = (c.x0 + c.x1 - w) / 2, y = (c.y0 + c.y1 - a) / 2;
      qLayout(); qGarantir(x, y, x + w, y + a); qCanto(x, y);
    }
    qDesenharLinks(); qPintarLaco();
  }
  function qZoom(f, cx, cy) {
    const v = S.ui.qVista; if (!v) return;
    const r = v.getBoundingClientRect(), z0 = S.qz || 0.4;
    if (cx == null) { cx = r.left + v.clientWidth / 2; cy = r.top + v.clientHeight / 2; }
    const m = S.ui.qMundo.getBoundingClientRect(), bx = (cx - m.left) / z0, by = (cy - m.top) / z0;
    S.qz = Math.max(0.1, Math.min(3, z0 * f));
    qLayout();
    qCanto(bx - (cx - r.left) / S.qz, by - (cy - r.top) / S.qz); // o ponto debaixo do mouse fica no lugar
  }
  SECOES.historia = {
    montar(w) {
      w.append(h('div', { class: 'cm-h' }, h('h2', { text: 'História' })));
      S.qLaco = null; S.qLinkDe = null; S.qCheia = false;
      if (!S.qFerr) { S.qFerr = 'mover'; S.qCor = 'auto'; S.qEsp = 9; S.qTam = 42; }
      // barra de ferramentas
      const arq = h('input', { type: 'file', accept: 'image/*', style: 'display:none' });
      arq.addEventListener('change', async () => {
        const f = arq.files && arq.files[0]; arq.value = ''; if (!f) return;
        toast('História', 'Enviando a imagem…');
        await salvar(async () => {
          let iw = 800, ih = 600; try { const b = await createImageBitmap(f); iw = b.width; ih = b.height; } catch { /* ok */ }
          const id = await enviarImagem(f, 1800);
          const v = S.ui.qVista, z = S.qz || 0.4, l = qLim();
          const w0 = Math.min(1000, iw), h0 = Math.round(w0 * ih / iw);
          const cx = v ? l.x0 + (v.scrollLeft + v.clientWidth / 2) / z : QW / 2, cy = v ? l.y0 + (v.scrollTop + v.clientHeight / 2) / z : QH / 2; // o meio do que está na tela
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
        mao: '<path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 7-6 7-3 0-4.5-1.5-6-4l-2-3.5c-.8-1.5 1.2-2.6 2.2-1.3L8 15"/>',
        laco: '<path d="M12 4c5 0 9 2.5 9 6s-4 6-9 6-9-2.5-9-6 4-6 9-6z" stroke-dasharray="3.5 3"/><path d="M7 15c-1.5 1.5-1.5 3.5.5 4s3 1 2.5 2.5"/>',
        link: '<circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="6" r="2.5"/><path d="M7 16.5C13 14 11 9 16.8 7.2" stroke-dasharray="3 2.5"/>',
        nota: '<path d="M4 4h12l4 4v12H4zM8 10h8M8 14h5"/>',
        desfazer: '<path d="M9 5L4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3"/>',
        refazer: '<path d="M15 5l5 5-5 5M20 10H10a5 5 0 0 0 0 10h3"/>',
        limpar: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
        cheia: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
        mais: '<path d="M6 12h.01M12 12h.01M18 12h.01"/>',
        laser: '<path d="M4 20l9-9M15 9l2-2M13 4l1 3M20 11l-3-1M17 4l-1.5 2.5M20 7l-2.5 1.5"/>',
      };
      const icoQ = (k) => { const sp = h('span', { class: 'cm-qico', 'aria-hidden': 'true' }); sp.innerHTML = `<svg viewBox="0 0 24 24">${ICO[k]}</svg>`; return sp; };
      const ferrB = (k, t, fn) => h('button', { type: 'button', class: 'cm-qdb' + (S.qFerr === k ? ' on' : ''), 'data-f': k, 'aria-pressed': String(S.qFerr === k), title: t, 'aria-label': t,
        onclick: fn || (() => { S.qFerr = k; S.qSel = null; S.qLaco = null; S.qLinkDe = null; pintarBarraQ(); pintarQuadro(); }) }, icoQ(k), h('span', { class: 'cm-qdl', text: t }));
      S.ui.qDoca = h('div', { class: 'cm-qdoca', role: 'toolbar', 'aria-label': 'Ferramentas do quadro' });
      S.ui.qOpc = h('div', { class: 'cm-qopc' });
      S.ui.qSelB = h('div', { class: 'cm-qselb' });
      S.ui.qMira = h('span', { class: 'cm-qmira', 'aria-hidden': 'true', hidden: true });
      S.ui.qZoomB = h('div', { class: 'cm-qzoomb' });
      const pintarBarraQ = () => {
        const pode = !!S.me && S.escreve;
        if (!S.mestre && !Q_DO_PLAYER.includes(S.qFerr)) S.qFerr = 'mover';
        const sel = S.qSel && (S.d.quadro || []).find((x) => x.id === S.qSel);
        const hist = qHist(), laco = qLacoItens(), acaoB = (k, t, fn, off) => { const b = ferrB(k, t, fn); b.disabled = !!off; b.removeAttribute('aria-pressed'); return b; };
        // pro mestre, fileiras de duas ferramentas: Mover e Mão, Texto e Nota, Desenhar e Borracha, Marcar e Laser, Imagem e
        // Lixo, Laço e Link, Desfazer e Refazer. No celular as quatro primeiras ficam na barra e as outras abrem no Mais
        const tudo = pode && S.mestre, pares = tudo ? ' cm-qpares' : '';
        rc(S.ui.qDoca, h('div', { class: 'cm-qcol' + pares }, ferrB('mover', 'Mover'),
          tudo ? [ferrB('mao', 'Mão'), ferrB('texto', 'Texto'), ferrB('nota', 'Nota'), ferrB('lapis', 'Desenhar'), ferrB('borracha', 'Borracha')] : null,
          pode ? [ferrB('marca', 'Marcar'), ferrB('laser', 'Laser')] : null,
          tudo ? h('button', { type: 'button', class: 'cm-qdb cm-qmaisb' + (S.qMais ? ' on' : ''), 'aria-expanded': String(!!S.qMais), 'aria-label': 'Mais ferramentas', onclick: () => { S.qMais = !S.qMais; pintarBarraQ(); } }, icoQ('mais')) : null),
          tudo ? h('div', { class: 'cm-qcol cm-qcol2' + pares + (S.qMais ? ' aberta' : '') },
            ferrB('imagem', 'Imagem', () => arq.click()), acaoB('limpar', 'Limpar tudo', qLimpar, !(S.d.quadro || []).length),
            ferrB('laco', 'Laço'), ferrB('link', 'Link'),
            acaoB('desfazer', 'Desfazer', () => qVoltar(false), !hist.desf.length), acaoB('refazer', 'Refazer', () => qVoltar(true), !hist.ref.length)) : null, arq);
        const pintaveis = S.qFerr === 'laco' && laco.some((x) => x.tipo !== 'imagem' && !x.nota);
        const mostraOpc = pode && (['texto', 'lapis', 'marca'].includes(S.qFerr) || (S.mestre && ['nota', 'borracha'].includes(S.qFerr)) || pintaveis);
        const temCor = !['nota', 'borracha'].includes(S.qFerr), traco = ['lapis', 'borracha'].includes(S.qFerr);
        const porCor = (c) => { S.qCor = c; if (pintaveis) qLacoPintar(c); pintarBarraQ(); };
        S.ui.qOpc.hidden = !mostraOpc;
        // com o seletor de cor aberto, a barra não é refeita (ele fecharia)
        if (mostraOpc && !(document.activeElement && document.activeElement.type === 'color' && S.ui.qOpc.contains(document.activeElement))) rc(S.ui.qOpc,
          temCor ? h('div', { class: 'cm-qcores' }, Q_CORES.map((c) => h('button', { type: 'button', class: 'cm-qcor' + (S.qCor === c ? ' on' : '') + (c === 'auto' ? ' cm-qauto' : ''), style: `--c:${c === 'auto' ? qTinta() : c}`, 'aria-label': c === 'auto' ? 'Cor automática (contrasta com o fundo)' : `Cor ${c}`, title: c === 'auto' ? 'Automática: contrasta com o fundo' : c, onclick: () => porCor(c) }))) : null,
          temCor && S.mestre ? h('label', { class: 'cm-qoutra' + (Q_CORES.includes(S.qCor) ? '' : ' on'), title: 'Outra cor', style: Q_CORES.includes(S.qCor) ? '' : `--c:${S.qCor}` }, h('i', { 'aria-hidden': 'true' }), h('span', { text: 'Outra' }),
            h('input', { type: 'color', 'aria-label': 'Outra cor', value: /^#[0-9a-f]{6}$/i.test(S.qCor) ? S.qCor : '#ff3b4e', oninput: (e) => { S.qCor = e.target.value; }, onchange: (e) => { e.target.blur(); porCor(e.target.value); } })) : null,
          S.qFerr === 'marca' || S.qFerr === 'laco' ? null : h('div', { class: 'cm-qtams' }, (traco ? Q_ESP : Q_TAM).map(([n, v]) => {
            const on = traco ? S.qEsp === v : S.qTam === v;
            return h('button', { type: 'button', class: 'cm-qtam' + (on ? ' on' : ''), title: n, 'aria-label': n, onclick: () => { if (traco) S.qEsp = v; else S.qTam = v; pintarBarraQ(); } },
              traco ? h('i', { style: `height:${Math.max(2, v / 3)}px` }) : h('b', { text: 'Aa', style: `font-size:${10 + v / 6}px` }));
          })));
        S.ui.qSelB.hidden = !laco.length && !(sel && qPode(sel));
        if (laco.length) rc(S.ui.qSelB, h('span', { class: 'cm-qsb-n', text: `${laco.length} ${laco.length === 1 ? 'item' : 'itens'}` }),
          h('button', { type: 'button', class: 'cm-qsb', text: 'Duplicar', onclick: qLacoDuplicar }),
          h('button', { type: 'button', class: 'cm-qsb cm-qsb-x', text: 'Apagar', onclick: qLacoApagar }),
          h('button', { type: 'button', class: 'cm-qsb', text: 'OK', onclick: () => { S.qLaco = null; pintarQuadro(); pintarBarraQ(); } }));
        else if (sel && qPode(sel)) rc(S.ui.qSelB, sel.tipo === 'texto' ? h('button', { type: 'button', class: 'cm-qsb', text: 'Editar', onclick: () => qEditarTexto(sel) }) : null,
          h('button', { type: 'button', class: 'cm-qsb cm-qsb-x', text: 'Apagar', onclick: () => qApagar(sel.id) }));
        rc(S.ui.qZoomB, h('button', { type: 'button', class: 'cm-qzb', 'aria-label': 'Afastar', text: '−', onclick: () => qZoom(1 / 1.25) }),
          (S.ui.qPct = h('button', { type: 'button', class: 'cm-qzb cm-qzpct', title: 'Mostrar tudo o que tem no quadro', text: Math.round((S.qz || 0.4) * 100) + '%', onclick: () => qAjustar() })),
          h('button', { type: 'button', class: 'cm-qzb', 'aria-label': 'Aproximar', text: '+', onclick: () => qZoom(1.25) }),
          S.mestre ? h('button', { type: 'button', class: 'cm-qzb cm-qzfundo', text: 'Fundo', title: 'Desenho e cor do fundo', onclick: qFundo }) : null,
          S.mestre ? h('button', { type: 'button', class: 'cm-qzb cm-qzcheia', 'aria-pressed': String(!!S.qCheia), 'aria-label': S.qCheia ? 'Sair da tela cheia' : 'Tela cheia', title: S.qCheia ? 'Sair da tela cheia (Esc)' : 'Tela cheia', onclick: () => qCheia(!S.qCheia) }, icoQ('cheia')) : null);
      };
      S.ui.qPintarBarra = pintarBarraQ;
      // o quadro vazio, no celular: o recado do quadro (pintarQuadro) é largo demais e saía cortado, então este fica na tela
      S.ui.qVazioCel = h('div', { class: 'cm-qvazio-cel', hidden: true }, h('b', { text: 'A história começa aqui' }), h('span'));
      S.ui.qVista = h('div', { class: 'cm-qvista', tabindex: '0', 'aria-label': 'Quadro da história' });
      // a tábua tem o tamanho de agora; o mundo, dentro dela, anda pra que o ponto (0, 0) não saia do lugar quando cresce
      S.ui.qMundo = h('div', { class: 'cm-qmundo' });
      S.ui.qTabua = h('div', { class: 'cm-qtabua', style: `width:${QW}px;height:${QH}px` }, h('div', { class: 'cm-qbase' }), S.ui.qMundo);
      S.ui.qVista.append(S.ui.qTabua);
      S.ui.qCena = h('div', { class: 'cm-qcena' }, S.ui.qVista, h('div', { class: 'cm-qvinheta', 'aria-hidden': 'true' }), h('div', { class: 'cm-qlado' }, S.ui.qDoca, S.ui.qOpc), S.ui.qSelB, S.ui.qZoomB, S.ui.qMira, S.ui.qVazioCel);
      S.ui.qDica = h('span', { class: 'cm-qdica', 'aria-hidden': 'true', text: matchMedia('(hover:none)').matches ? 'Toque no quadro pra navegar' : 'Clique no quadro pra navegar' });
      S.ui.qCena.append(S.ui.qDica);
      // escolher ferramenta, cor ou zoom também liga o quadro
      S.ui.qCena.addEventListener('click', (e) => { if (e.target.closest('.cm-qlado,.cm-qselb,.cm-qzoomb')) qAcender(true); }, true);
      qAcender(false);
      w.append(S.ui.qCena);
      qEventos(S.ui.qVista);
      // lugares da cidade: NPCs e missões continuam ligados a eles
      S.ui.lugares = h('div', { class: 'cm-lista' });
      S.ui.lugAcoes = h('span', { class: 'cm-row' });
      w.append(h('div', { class: 'cm-row cm-qlug' }, h('span', { class: 'cm-faixa', text: 'Lugares' }), h('span', { style: 'flex:1' }), S.ui.lugAcoes), S.ui.lugares);
      if (S.mestre && S.d.muralAntigo === null) procurarMuralAntigo();
      if (S.mestre && S.d.pistasAntigas === null) procurarPistasAntigas();
      pintarBarraQ();
      requestAnimationFrame(() => { if (!S.qz) qAjustar(true); else { pintarQuadro(); qCanto(0, 0); } });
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
      await qPor({ tipo: 'imagem', img: m.img, x: 0, y: 0, w: QW, h: QH, autor: S.me, ts: agora() }, true); // sem Desfazer: o mapa antigo some junto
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
      await qPor(novos, true); // sem Desfazer: o mural antigo é apagado em seguida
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
    const c = qConf();
    const fundoVer = qVer(c.fundo);
    t.style.setProperty('--q-fundo', fundoVer); t.style.setProperty('--q-grade', qGrade(c.grade));
    if (S.ui.qCena) { S.ui.qCena.classList.toggle('cm-qdia', qDia()); S.ui.qCena.style.setProperty('--q-fundo', fundoVer); S.ui.qCena.style.setProperty('--q-grade', qGrade(c.grade)); }
    t.dataset.ferr = S.qFerr;
    if (!S.ui.qGrade) S.ui.qGrade = h('div', { class: 'cm-qgrade', 'aria-hidden': 'true' });
    S.ui.qGrade.dataset.des = c.des || 'grade';
    const its = [...(S.d.quadro || [])].sort((a, b) => (a.ts || 0) - (b.ts || 0));
    if (S.ui.qVazioCel) {
      S.ui.qVazioCel.hidden = !!its.length || S.qFerr !== 'mover'; // com uma ferramenta na mão, sai da frente
      S.ui.qVazioCel.lastChild.textContent = S.escreve && S.mestre ? 'Escreva, desenhe ou ponha uma imagem com as ferramentas aqui embaixo.' : S.escreve ? 'Quando o mestre escrever, aparece aqui. Você pode marcar pontos e usar o laser.' : 'Quando a mesa escrever, aparece aqui.';
    }
    const imgs = its.filter((i) => i.tipo === 'imagem'), tracos = its.filter((i) => i.tipo === 'traco'), textos = its.filter((i) => i.tipo === 'texto'), marcas = its.filter((i) => i.tipo === 'marca');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('class', 'cm-qtracos');
    for (const tr of tracos) {
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', qPts(tr.pts || [], tr.cortes)); p.setAttribute('stroke', qCorReal(tr.cor)); p.setAttribute('stroke-width', tr.esp || 6);
      p.dataset.id = tr.id; if (qPode(tr)) p.classList.add('cm-qmeu'); if (S.qSel === tr.id) p.classList.add('cm-qsel');
      svg.append(p);
    }
    S.ui.qSvg = svg;
    const camada = (cls) => { const s = document.createElementNS(ns, 'svg'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); return s; };
    if (!S.ui.qLinks) S.ui.qLinks = camada('cm-qlinks');
    if (!S.ui.qFx) S.ui.qFx = camada('cm-qfx'); // o contorno do Laço enquanto desenha
    const el = (it, filho) => {
      const d = h('div', { class: `cm-qit cm-q-${it.tipo}` + (it.nota ? ' cm-qnota' : '') + (S.qLinkDe === it.id ? ' cm-qde' : '') + (qPode(it) ? ' cm-qmeu' : '') + (S.qSel === it.id ? ' cm-qsel' : ''), 'data-id': it.id, style: `left:${it.x}px;top:${it.y}px;width:${it.w || 360}px;${it.h && it.tipo === 'imagem' ? `height:${it.h}px;` : ''}` }, filho);
      if (S.qSel === it.id && qPode(it) && it.tipo !== 'traco') d.append(h('span', { class: 'cm-qalca', 'data-alca': it.id, title: 'Arraste pra mudar o tamanho' }));
      return d;
    };
    rc(S.ui.qMundo,
      imgs.map((it) => el(it, h('img', { src: imgSrc(it.img), alt: '', draggable: 'false' }))),
      S.ui.qGrade,
      S.ui.qLinks,
      svg,
      textos.map((it) => el(it, h('div', { class: 'cm-qtexto', style: `${it.nota ? '' : `color:${qCorReal(it.cor)};`}font-size:${it.tam || 42}px`, text: it.texto || '' }),
        h('small', { class: 'cm-qautor', text: it.autor === S.sess.gm ? 'mestre' : nome(it.autor) }))),
      marcas.map((it) => h('div', { class: 'cm-qit cm-q-marca' + (S.qLinkDe === it.id ? ' cm-qde' : '') + (qPode(it) ? ' cm-qmeu' : '') + (S.qSel === it.id ? ' cm-qsel' : ''), 'data-id': it.id, style: `left:${it.x}px;top:${it.y}px;--mc:${qCorMarca(it.cor)}` },
        h('i', { class: 'cm-qmarca-alvo', 'aria-hidden': 'true' }), h('small', { class: 'cm-qautor', text: (it.n ? String(it.n).padStart(2, '0') + ' · ' : '') + (it.autor === S.sess.gm ? 'mestre' : nome(it.autor)) }))),
      !its.length ? h('div', { class: 'cm-qvazio', style: `left:${QW / 2}px;top:${QH * 0.46}px` }, h('b', { text: 'A história começa aqui' }), h('span', { text: S.escreve && S.mestre ? 'Escreva, desenhe ou solte uma imagem — use as ferramentas do lado esquerdo.' : S.escreve ? 'Quando o mestre escrever, aparece aqui. Você pode marcar pontos e usar o laser.' : 'Quando a mesa escrever, aparece aqui.' })) : null,
      S.ui.qFx, qLaserCamada());
    qLayout(); qDesenharLinks(); qPintarLaco();
  }
  async function qApagar(id) {
    S.qSel = null;
    await salvar(() => qTirar([id]));
  }
  function qEditarTexto(it, novo) {
    const t = S.ui.qTabua; if (!t) return;
    const ta = h('textarea', { class: 'cm-qeditor', maxlength: 1500, style: `left:${it.x}px;top:${it.y}px;width:${Math.max(300, it.w || 360)}px;color:${novo ? '#111' : '#111'};font-size:${it.tam || S.qTam}px` });
    ta.value = it.texto || '';
    S.ui.qMundo.append(ta); S.qArrasto = 'editando';
    setTimeout(() => ta.focus(), 0);
    let feito = false;
    const fim = async (salvarTxt) => {
      if (feito) return; feito = true; S.qArrasto = null; S.ui.qFecharTexto = null;
      document.removeEventListener('click', fora, true);
      const txt = ta.value.trim(); ta.remove();
      if (salvarTxt && txt) {
        if (novo) await salvar(() => qPor({ tipo: 'texto', texto: txt, x: it.x, y: it.y, w: Math.max(300, it.w || 360), cor: S.qCor, tam: S.qTam, ...(it.nota ? { nota: true } : {}), autor: S.me, ts: agora() }));
        else if (txt !== it.texto) await salvar(() => qMudar(it.id, { texto: txt }));
      } else if (salvarTxt && !txt && !novo) await qApagar(it.id);
      pintarQuadro();
    };
    // no quadro, quem fecha é o qEventos; aqui, o toque num lugar que não tira o foco do texto (celular)
    const fora = (e) => { if (!e.target.closest('.cm-qvista')) fim(true); };
    // Enter guarda; Ctrl, Cmd ou Shift+Enter descem uma linha. No toque não tem essas teclas: Enter desce, tocar fora guarda
    const soToque = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
    ta.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); fim(false); return; }
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.shiftKey) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        // execCommand guarda o desfazer (Ctrl+Z); o setRangeText é pra quem não tiver
        if (!document.execCommand('insertText', false, '\n') && ta.value.length < ta.maxLength) ta.setRangeText('\n', ta.selectionStart, ta.selectionEnd, 'end');
      } else if (!soToque) { e.preventDefault(); fim(true); }
    });
    ta.addEventListener('blur', () => fim(true));
    document.addEventListener('click', fora, true); S.ui.qFecharTexto = () => fim(true);
  }
  function qFundo() {
    const c = qConf();
    let fundo = c.fundo, grade = c.grade || 'tema', des = c.des || 'grade';
    const corTema = () => { const v = getComputedStyle(document.documentElement).getPropertyValue('--red').trim(); return /^#[0-9a-f]{6}$/i.test(v) ? v : '#cf2b21'; };
    const prev = h('div', { class: 'cm-qprev' });
    const pinta = () => { prev.style.setProperty('--q-fundo', qVer(fundo)); prev.style.setProperty('--q-grade', qGrade(grade)); prev.dataset.des = des;
      rc(desB, Q_DESENHOS.map(([v, n]) => h('button', { type: 'button', class: 'cm-btn cm-mini cm-qdes' + (v === des ? ' on' : ''), 'aria-pressed': String(v === des), text: n, onclick: () => { des = v; pinta(); } })));
      rc(opcs, ...Q_FUNDOS.map(([n, f, g]) => h('button', { type: 'button', class: 'cm-qfp' + (f === fundo && g === grade ? ' on' : ''), style: `--f:${qVer(f)};--g:${qGrade(g)}`, onclick: () => { fundo = f; grade = g; fI.value = f; gI.value = g === 'tema' ? corTema() : g; pinta(); } }, h('i'), h('span', { text: n })))); };
    const opcs = h('div', { class: 'cm-qfps' }), desB = h('div', { class: 'cm-row' });
    const fI = h('input', { type: 'color', value: fundo, oninput: () => { fundo = fI.value; pinta(); } });
    const gI = h('input', { type: 'color', value: grade === 'tema' ? corTema() : grade, oninput: () => { grade = gI.value; pinta(); } });
    const corpoF = h('div', { style: 'display:flex;flex-direction:column;gap:12px;color:var(--ink)' },
      h('div', { class: 'cm-sub', text: 'As imagens ficam atrás da grade. Imagem clara pede grade escura; imagem escura, grade clara.' }),
      h('div', { class: 'cm-lbl' }, 'Desenho do fundo', desB),
      opcs, h('div', { class: 'cm-row' }, h('label', { class: 'cm-lbl' }, 'Cor do fundo', fI), h('label', { class: 'cm-lbl' }, 'Cor da grade', gI),
        btn('Grade na cor do site', () => { grade = 'tema'; gI.value = corTema(); pinta(); }, 'cm-mini')), prev);
    pinta();
    const j = janela('Fundo e grade', corpoF);
    corpoF.append(btn('Salvar', async () => { if (await salvar(() => qConfSalvar({ fundo, grade, des }))) j.fechar(); }, 'cm-pri'));
  }
  // mouse, dedo e caneta no quadro
  function qEventos(v) {
    let ar = null; // arrasto em andamento
    const itemEm = (e) => e.target.closest && e.target.closest('[data-id]');
    // ----- dois dedos: andam e dão zoom (o segundo dedo cancela o que o primeiro começou) -----
    const dedos = new Map(); let gesto = null;
    const doisDedos = () => { const [a, b] = [...dedos.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
    function cancelar() {
      const a = ar; ar = null; if (!a) return;
      if (S.qArrasto !== 'editando') S.qArrasto = null;
      v.classList.remove('cm-qpuxando');
      if (a.modo === 'laser') laserFim();
      if (a.modo === 'laco') rc(S.ui.qFx);
      pintarQuadro();
    }
    v.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || e.target.closest('.cm-qeditor')) return;
      if (e.isPrimary) { dedos.clear(); gesto = null; }
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (dedos.size === 2) { cancelar(); toque = null; qAcender(true); gesto = doisDedos(); try { v.setPointerCapture(e.pointerId); } catch { /* ok */ } }
    }, true);
    // a barra de rolagem é da tela, não do quadro
    const naBarra = (e) => { if (e.target !== v || e.pointerType !== 'mouse') return false; const r = v.getBoundingClientRect(); return e.clientX - r.left >= v.clientWidth || e.clientY - r.top >= v.clientHeight; };
    // ----- texto ou nota aberta: o clique fora só fecha e guarda (não abre outra, não desenha, não pega nada) -----
    v.addEventListener('pointerdown', (e) => {
      if (!S.ui.qFecharTexto || e.target.closest('.cm-qeditor') || naBarra(e)) return;
      e.preventDefault(); e.stopImmediatePropagation(); S.ui.qFecharTexto();
    }, true);
    v.addEventListener('pointermove', (e) => {
      if (!dedos.has(e.pointerId)) return;
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!gesto || dedos.size < 2) return;
      const g = doisDedos();
      v.scrollLeft -= g.mx - gesto.mx; v.scrollTop -= g.my - gesto.my;
      if (gesto.d > 0 && Math.abs(g.d / gesto.d - 1) > 0.01) qZoom(g.d / gesto.d, g.mx, g.my); else g.d = gesto.d;
      gesto = g;
    });
    // ----- apagado (qAcender): o primeiro clique só liga o quadro, sem usar a ferramenta nem pegar nada. Com o mouse, já dá
    // pra segurar e arrastar a vista; com o dedo, só o toque parado liga, porque arrastar é a página rolando -----
    let toque = null;
    v.addEventListener('pointerdown', (e) => {
      if (qAceso() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.stopImmediatePropagation();
      if (e.pointerType === 'touch') { toque = { x: e.clientX, y: e.clientY }; return; }
      qAcender(true); vista(e); v.focus({ preventScroll: true });
    }, true);
    v.addEventListener('pointerup', (e) => {
      const t = toque; toque = null;
      if (t && !gesto && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 10) qAcender(true);
    }, true);
    v.addEventListener('pointercancel', () => { toque = null; }, true);
    v.addEventListener('keydown', (e) => { if (e.target === v && !qAceso() && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); qAcender(true); } });
    const tiraDedo = (e) => { dedos.delete(e.pointerId); if (!dedos.size) gesto = null; };
    v.addEventListener('pointerup', tiraDedo); v.addEventListener('pointercancel', tiraDedo);

    v.addEventListener('scroll', qCrescer);
    v.addEventListener('pointerleave', () => { S.ui.qMira.hidden = true; });
    const vista = (e) => { e.preventDefault(); ar = { modo: 'vista', cx: e.clientX, cy: e.clientY }; v.setPointerCapture(e.pointerId); v.classList.add('cm-qpuxando'); };
    v.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (gesto || e.target.closest('.cm-qeditor')) return;
      if (naBarra(e)) return;
      const f = S.qFerr, p = qCoord(e), mestre = S.escreve && S.mestre;
      if (f === 'mao') { vista(e); return; }
      if (f === 'laco' && mestre) {
        e.preventDefault(); v.setPointerCapture(e.pointerId);
        if (e.target.closest('.cm-qlacobox') || (S.qLaco && itemEm(e) && S.qLaco.includes(itemEm(e).dataset.id))) { ar = { modo: 'laco-mover', p0: p, dx: 0, dy: 0 }; S.qArrasto = 'laco'; return; }
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        rc(S.ui.qFx, path); ar = { modo: 'laco', pts: [p.x, p.y], path }; S.qArrasto = 'laco';
        if (S.qLaco) { S.qLaco = null; S.ui.qMundo.querySelectorAll('.cm-qlac').forEach((x) => x.classList.remove('cm-qlac')); qPintarLaco(); S.ui.qPintarBarra(); }
        return;
      }
      if (f === 'link' && mestre) {
        e.preventDefault();
        const it = itemEm(e) && qItem(itemEm(e).dataset.id), de = S.qLinkDe;
        S.qLinkDe = it && it.tipo !== 'traco' && de !== it.id && !qItem(de) ? it.id : null;
        if (it && it.tipo !== 'traco' && qItem(de) && de !== it.id) qLigar(de, it.id).then(pintarQuadro);
        pintarQuadro(); return;
      }
      const alca = e.target.closest('[data-alca]');
      if (alca) {
        const it = (S.d.quadro || []).find((x) => x.id === alca.dataset.alca); if (!it) return;
        e.preventDefault(); v.setPointerCapture(e.pointerId);
        ar = { modo: 'tam', it, el: alca.parentElement, p0: p, w0: it.w || 360, h0: it.h || 0 }; S.qArrasto = 'tam'; return;
      }
      if (f === 'laser' && S.escreve) { e.preventDefault(); v.setPointerCapture(e.pointerId); ar = { modo: 'laser' }; S.qArrasto = 'laser'; laserComecar(p); return; }
      // marcar: toque numa marca pega ela (como o Mover); em qualquer outro lugar (até em cima de imagem), marca
      // (marca e texto nascem ao soltar: o segundo dedo do zoom não deixa coisa no quadro)
      const naMarca = itemEm(e) && (S.d.quadro || []).some((x) => x.id === itemEm(e).dataset.id && x.tipo === 'marca');
      if (f === 'marca' && S.escreve && !naMarca) { e.preventDefault(); v.setPointerCapture(e.pointerId); ar = { modo: 'marca', p }; return; }
      if (f === 'lapis' && mestre) {
        e.preventDefault(); v.setPointerCapture(e.pointerId);
        const ns = 'http://www.w3.org/2000/svg', path = document.createElementNS(ns, 'path');
        path.setAttribute('stroke', qCorReal(S.qCor)); path.setAttribute('stroke-width', S.qEsp); S.ui.qSvg.append(path);
        ar = { modo: 'lapis', pts: [p.x, p.y], path }; path.setAttribute('d', qPts(ar.pts)); S.qArrasto = 'lapis'; return;
      }
      if (f === 'borracha' && mestre) { e.preventDefault(); v.setPointerCapture(e.pointerId); ar = { modo: 'borracha', mexidos: new Map(), caixas: new Map(), ult: p }; S.qArrasto = 'borracha'; qApagarDe(p, p, ar); return; }
      if ((f === 'texto' || f === 'nota') && mestre) {
        const it = itemEm(e) && (S.d.quadro || []).find((x) => x.id === itemEm(e).dataset.id);
        e.preventDefault(); v.setPointerCapture(e.pointerId);
        ar = { modo: 'texto', it: it && it.tipo === 'texto' && qPode(it) ? it : null, novo: { x: p.x, y: p.y - 10, w: 420, nota: f === 'nota' } }; return;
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
      vista(e);
    });
    v.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        const m = S.ui.qMira, p = qCoord(e), r = S.ui.qCena.getBoundingClientRect();
        m.hidden = !S.mestre || !S.escreve || S.qFerr === 'mover' || S.qFerr === 'mao';
        if (!m.hidden) { m.textContent = `X${p.x} Y${p.y}`; m.style.left = `${e.clientX - r.left + 14}px`; m.style.top = `${e.clientY - r.top + 14}px`; }
      }
      if (!ar) return;
      if (ar.modo === 'vista') { v.scrollLeft -= e.clientX - ar.cx; v.scrollTop -= e.clientY - ar.cy; ar.cx = e.clientX; ar.cy = e.clientY; return; }
      const p = qCoord(e);
      if (ar.modo === 'laser') { laserAndar(p); return; }
      if (ar.modo === 'lapis') { const n = ar.pts.length; if (Math.hypot(p.x - ar.pts[n - 2], p.y - ar.pts[n - 1]) >= 3) { ar.pts.push(p.x, p.y); ar.path.setAttribute('d', qPts(ar.pts)); } return; }
      if (ar.modo === 'borracha') { qApagarDe(ar.ult, p, ar); ar.ult = p; return; }
      if (ar.modo === 'laco') { ar.pts.push(p.x, p.y); ar.path.setAttribute('d', qPts(ar.pts) + 'Z'); return; }
      if (ar.modo === 'laco-mover') { ar.dx = p.x - ar.p0.x; ar.dy = p.y - ar.p0.y; qLacoArrastar(ar.dx, ar.dy); return; }
      if (ar.modo === 'mover') { const dx = p.x - ar.p0.x, dy = p.y - ar.p0.y; if (Math.abs(dx) + Math.abs(dy) > 2) ar.mexeu = true; ar.nx = Math.round(Math.max(Q_X0, Math.min(Q_X1 - 40, ar.x0 + dx))); ar.ny = Math.round(Math.max(Q_Y0, Math.min(Q_Y1 - 40, ar.y0 + dy))); if (ar.el) { ar.el.style.left = ar.nx + 'px'; ar.el.style.top = ar.ny + 'px'; } qDesenharLinks(); return; }
      if (ar.modo === 'tam') {
        const nw = Math.round(Math.max(80, ar.w0 + (p.x - ar.p0.x))); ar.nw = nw;
        if (ar.it.tipo === 'imagem' && ar.h0) { ar.nh = Math.round(nw * ar.h0 / ar.w0); ar.el.style.height = ar.nh + 'px'; }
        ar.el.style.width = nw + 'px';
        qDesenharLinks();
      }
    });
    const solta = async () => {
      const a = ar; ar = null; if (S.qArrasto !== 'editando') S.qArrasto = null; v.classList.remove('cm-qpuxando');
      if (!a) return;
      if (a.modo === 'laser') { laserFim(); return; }
      if (a.modo === 'vista') return;
      if (a.modo === 'texto') { if (a.it) qEditarTexto(a.it); else qEditarTexto(a.novo, true); return; }
      if (a.modo === 'laco') { rc(S.ui.qFx); qFecharLaco(a.pts); S.ui.qPintarBarra(); }
      else if (a.modo === 'laco-mover') { if (Math.abs(a.dx) + Math.abs(a.dy) > 2) await salvar(() => qLacoMover(a.dx, a.dy)); }
      else if (a.modo === 'marca') await salvar(() => qPor({ tipo: 'marca', x: a.p.x, y: a.p.y, cor: S.qCor, ...(salaAoVivo.ativo() ? { n: qNumeroMarca() } : {}), autor: S.me, ts: agora() }));
      else if (a.modo === 'lapis') { const pts = a.pts.length >= 4 ? a.pts.slice(0, 4000) : [...a.pts, a.pts[0] + 1, a.pts[1]]; await salvar(() => qPor({ tipo: 'traco', pts, cor: S.qCor, esp: S.qEsp, autor: S.me, ts: agora() })); }
      else if (a.modo === 'borracha') await qApagarFim(a);
      else if (a.modo === 'mover' && a.mexeu) await salvar(() => qMudar(a.it.id, { x: a.nx, y: a.ny }));
      else if (a.modo === 'tam' && a.nw) await salvar(() => qMudar(a.it.id, a.nh ? { w: a.nw, h: a.nh } : { w: a.nw }));
      pintarQuadro();
    };
    v.addEventListener('pointerup', (e) => { if (!gesto) solta(e); }); v.addEventListener('pointercancel', (e) => { if (ar && ['texto', 'marca'].includes(ar.modo)) cancelar(); else if (!gesto) solta(e); });
    v.addEventListener('dblclick', (e) => { const alvo = itemEm(e), it = alvo && (S.d.quadro || []).find((x) => x.id === alvo.dataset.id); if (it && it.tipo === 'texto' && qPode(it) && S.qFerr === 'mover') qEditarTexto(it); });
    v.addEventListener('wheel', (e) => { if (!e.ctrlKey || !qAceso()) return; e.preventDefault(); e.stopPropagation(); qZoom(Math.pow(1.15, Math.max(-1, Math.min(1, -e.deltaY / 100))), e.clientX, e.clientY); }, { passive: false });
    v.addEventListener('keydown', (e) => { if ((e.key === 'Delete' || e.key === 'Backspace') && S.qSel && !e.target.closest('textarea')) { const it = (S.d.quadro || []).find((x) => x.id === S.qSel); if (it && qPode(it)) { e.preventDefault(); qApagar(it.id); } } });
  }
  // ----- laser: um traço que brilha e some; passa pela sala ao vivo (não fica guardado) -----
  const lasers = new Map(); // `${uid}:${k}` → { p (path), pts, t }
  let laserMeu = null; // { k, chave, fila, t }
  function qLaserCamada() {
    if (!S.ui.qLaser) {
      const sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      sv.setAttribute('class', 'cm-qlaser'); sv.setAttribute('aria-hidden', 'true');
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

