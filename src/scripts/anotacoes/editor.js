/* ================= anotações (editor tipo word) — com páginas =================
   Na tela é o terminal: abas ARQ-01… em cima, linhas numeradas (cada parágrafo é um <div>; o CSS numera),
   formatação flutuando sobre o texto selecionado e as animações de terminal.js (window.__tm). */
const NOTES_KEY = chaveLocal('notas');

function setupNotes() {
  const pad = $('#notepad');
  if (!pad) return;
  const edit = $('#npedit');
  let nPages = [{ html: '', imgs: [] }];
  let nCur = 0;
  let saveT = null;
  let topZ = 10;

  // carrega as páginas salvas
  try {
    const d = JSON.parse(localStorage.getItem(NOTES_KEY) || 'null');
    if (d && Array.isArray(d.pages) && d.pages.length) {
      nPages = d.pages;
      nCur = Math.min(Math.max(d.cur | 0, 0), nPages.length - 1);
    }
  } catch { /* corrompido — começa do zero */ }
  // migra o texto da ficha antiga (textarea única) pra página 1
  try {
    const old = JSON.parse(localStorage.getItem(KEY) || 'null');
    const t = old && old['ANOTAÇÕES GERAIS'];
    if (t && nPages.every(p => !p.html)) {
      nPages[0].html = String(t)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/\n/g, '<br>');
    }
  } catch { /* ok */ }

  const scheduleNotesSave = () => { clearTimeout(saveT); saveT = setTimeout(saveNotes, 600); };

  function snapshot() {
    nPages[nCur] = {
      ...(nPages[nCur] || {}),
      html: edit.innerHTML,
      imgs: [...pad.querySelectorAll('.nimg')].map(w => ({
        src: w.querySelector('img').src,
        x: parseFloat(w.style.left), y: parseFloat(w.style.top), w: parseFloat(w.style.width)
      }))
    };
  }
  // devolve se coube (o terminal avisa na barra de baixo quando não coube)
  function persist() {
    if (window.__gravandoBackup) return true; // um arquivo acabou de ser carregado: a página vai recarregar com ele
    try {
      localStorage.setItem(NOTES_KEY, JSON.stringify({ cur: nCur, pages: nPages }));
      scheduleSave(); // atualiza o status "salvo às…"
      avisoCheio('as anotações', null);
      return true;
    } catch (e) { status.textContent = 'Anotações grandes demais pro armazenamento do navegador'; avisoCheio('as anotações', e, persist); return false; }
  }
  function saveNotes() { snapshot(); T().salvo(persist()); }
  const T = () => window.__tm || { trocar: (f) => f(), apagar: (f) => f(), salvo() { }, marcar() { }, status() { }, ligar() { } };

  // cada linha solta (texto direto no editor, ou separada por <br>) vira um <div>: é o parágrafo que o CSS numera
  const BLOCO = /^(DIV|P|UL|OL|H[1-6]|BLOCKQUOTE|PRE|TABLE|HR)$/;
  function emBlocos() {
    let atual = null;
    for (const n of [...edit.childNodes]) {
      if (n.nodeType === 1 && BLOCO.test(n.tagName)) { atual = null; continue; }
      if (n.nodeType === 1 && n.tagName === 'BR') {
        if (!atual) { const d = document.createElement('div'); d.append(document.createElement('br')); edit.insertBefore(d, n); }
        n.remove(); atual = null; continue;
      }
      if (n.nodeType === 3 && !n.textContent.trim() && !atual) { n.remove(); continue; }
      if (!atual) { atual = document.createElement('div'); edit.insertBefore(atual, n); }
      atual.append(n);
    }
  }
  try { document.execCommand('defaultParagraphSeparator', false, 'div'); } catch { /* ok */ }

  function renderPage(i) {
    nCur = Math.max(0, Math.min(i, nPages.length - 1));
    const pg = nPages[nCur] || { html: '', imgs: [] };
    edit.innerHTML = limparHtml(pg.html);
    emBlocos();
    pad.querySelectorAll('.nimg').forEach(w => w.remove());
    for (const im of (pg.imgs || [])) addImg(im.src, im);
    updateBar();
    persist();
  }
  // abas ARQ-01, ARQ-02… com o título de cada página
  const arq = (k) => `ARQ-${String(k + 1).padStart(2, '0')}`;
  function updateBar() {
    $('#np-abas').replaceChildren(...nPages.map((p, k) => {
      const b = el('button', `tm-aba${k === nCur ? ' on' : ''}`);
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(k === nCur));
      b.title = `${arq(k)} · ${p.title || 'Sem título'}`;
      const tt = el('span'); tt.textContent = p.title || 'sem título'; // texto puro: o título pode vir do nome de um arquivo
      b.append(el('b', '', arq(k)), tt);
      b.addEventListener('click', () => gotoPage(k));
      return b;
    }));
    const abas = $('#np-abas'), on = abas.querySelector('.on'); // a aba atual sempre à vista (sem rolar a página)
    if (on && on.offsetLeft < abas.scrollLeft) abas.scrollLeft = on.offsetLeft;
    else if (on && on.offsetLeft + on.offsetWidth > abas.scrollLeft + abas.clientWidth) abas.scrollLeft = on.offsetLeft + on.offsetWidth - abas.clientWidth;
    if (document.activeElement !== $('#np-title')) $('#np-title').value = nPages[nCur].title || '';
    $('#np-del').disabled = nPages.length <= 1;
    statusBar();
  }
  function statusBar() {
    // conta pelos pedaços de texto (innerText junta as linhas quando a página está escondida)
    const partes = [], w = document.createTreeWalker(edit, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) partes.push(w.currentNode.textContent);
    const palavras = partes.join(' ').trim().split(/\s+/).filter(Boolean).length;
    T().status(arq(nCur), `${palavras} ${palavras === 1 ? 'palavra' : 'palavras'}`);
  }
  function gotoPage(i, depois) {
    if (i === nCur || i < 0 || i >= nPages.length) { if (depois) depois(); return; }
    snapshot();
    T().trocar(() => renderPage(i), depois);
  }
  $('#np-add').addEventListener('click', () => {
    escolherModelo('Nova página', (m) => {
      snapshot();
      nPages.push({ html: modeloHTML(m), imgs: [], title: m.titulo(), tipo: m.tipo });
      T().trocar(() => renderPage(nPages.length - 1), () => {
        if (m.campos && nPages[nCur].title.endsWith('— ')) { $('#np-title').focus(); } else edit.focus();
      });
    });
  });
  $('#np-title').addEventListener('input', (e) => {
    nPages[nCur].title = e.target.value;
    const a = $('#np-abas').children[nCur];
    if (a) { a.lastChild.textContent = e.target.value || 'sem título'; a.title = `${arq(nCur)} · ${e.target.value || 'Sem título'}`; }
    scheduleNotesSave();
  });
  $('#np-title').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); edit.focus(); } });
  // escreve no ponto do cursor (se o cursor não está no texto, vai pro fim da página)
  function inserirNoTexto(html) {
    const s = document.getSelection();
    if (!s.rangeCount || !edit.contains(s.anchorNode)) {
      edit.focus();
      const r = document.createRange(); r.selectNodeContents(edit); r.collapse(false);
      s.removeAllRanges(); s.addRange(r);
    }
    document.execCommand('insertHTML', false, html);
    scheduleNotesSave();
  }
  $('#nt-data').addEventListener('click', () => inserirNoTexto(`<b>${hojeBR()}</b>&nbsp;— `));
  $('#nt-modelo').addEventListener('click', () => {
    const s = document.getSelection();
    const guardado = s.rangeCount && edit.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null;
    escolherModelo('Inserir modelo nesta página', (m) => {
      if (guardado) { edit.focus(); s.removeAllRanges(); s.addRange(guardado); }
      inserirNoTexto(modeloHTML(m));
    }, true);
  });
  // ---------- carregar .txt: cada arquivo vira uma página, com o nome dele no título ----------
  // Sem limite de tamanho: o que manda é o espaço do navegador. Grava antes de mostrar; se não couber, nada muda.
  const FOLGA = 100000; // letras que têm que sobrar livres, pra ficha continuar salvando depois
  function lerTxt(buf) {
    const b = new Uint8Array(buf);
    let t;
    if (b[0] === 0xff && b[1] === 0xfe) t = new TextDecoder('utf-16le').decode(b);
    else if (b[0] === 0xfe && b[1] === 0xff) t = new TextDecoder('utf-16be').decode(b);
    else { try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = new TextDecoder('windows-1252').decode(b); } } // Bloco de Notas antigo
    if (t.includes('\0')) throw new Error('não é um arquivo de texto');
    if (!t.trim()) throw new Error('está vazio');
    return t;
  }
  // texto puro → um <div> por linha; nada do arquivo vira HTML, e os espaços do começo e os repetidos continuam
  const txtHTML = (t) => t.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').map((l) => {
    const s = l.replace(/\t/g, '    ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/^ | (?= )/g, '&nbsp;');
    return `<div>${s.trim() ? s : '<br>'}</div>`;
  }).join('');
  const paginaVazia = (p) => !(p.title || '').trim() && !(p.imgs || []).length && !/[^\s]/.test((p.html || '').replace(/<[^>]*>|&nbsp;/g, ''));
  function gravarCom(novas) {
    snapshot();
    // a página aberta em branco é aproveitada; senão, entram no fim
    const pages = paginaVazia(nPages[nCur]) ? [...nPages.slice(0, nCur), ...novas, ...nPages.slice(nCur + 1)] : [...nPages, ...novas];
    return { pages, cur: pages.indexOf(novas[0]) };
  }
  function avisoTxt(linhas) {
    const box = el('div', 'jn-vazio');
    for (const l of linhas) { const d = el('div'); d.textContent = l; box.append(d); }
    janela('Abrir .txt', box);
  }
  $('#nt-txt').addEventListener('click', () => $('#notes-txt').click());
  $('#notes-txt').addEventListener('change', async (e) => {
    const arquivos = [...e.target.files];
    e.target.value = '';
    const novas = [], erros = [];
    for (const f of arquivos) {
      try { novas.push({ html: txtHTML(lerTxt(await f.arrayBuffer())), imgs: [], title: f.name.replace(/\.txt$/i, '').trim().slice(0, 60) }); }
      catch (x) { erros.push(`${f.name}: ${/^(não é|está)/.test(x.message) ? x.message : 'não deu pra ler'}.`); }
    }
    if (novas.length && !window.__gravandoBackup) {
      const antes = localStorage.getItem(NOTES_KEY), teste = `${NOTES_KEY}-folga`;
      try {
        localStorage.setItem(NOTES_KEY, JSON.stringify(gravarCom(novas)));
        localStorage.setItem(teste, 'x'.repeat(FOLGA));
        T().trocar(() => { const r = gravarCom(novas); nPages = r.pages; renderPage(r.cur); });
      } catch {
        if (antes === null) localStorage.removeItem(NOTES_KEY); else localStorage.setItem(NOTES_KEY, antes);
        erros.push(novas.length > 1 ? 'Os arquivos não cabem no espaço que sobrou neste navegador. Nenhum entrou, e suas anotações continuam como estavam.'
          : 'O arquivo não cabe no espaço que sobrou neste navegador. Ele não entrou, e suas anotações continuam como estavam.');
      } finally { localStorage.removeItem(teste); }
    }
    if (erros.length) avisoTxt(erros);
  });
  // busca em todas as páginas (sem acento, sem maiúscula)
  const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  $('#nt-busca').addEventListener('click', () => {
    snapshot();
    const box = el('div'); box.style.cssText = 'display:flex;flex-direction:column;gap:8px';
    const q = el('input', 'jn-q'); q.type = 'search'; q.placeholder = 'Nome, lugar, gig…'; q.setAttribute('aria-label', 'Buscar nas anotações');
    const res = el('div'); res.style.cssText = 'display:flex;flex-direction:column;gap:6px';
    box.append(q, res);
    const j = janela('Buscar nas anotações', box);
    const tmp = document.createElement('div');
    const textos = nPages.map((p) => { tmp.innerHTML = limparHtml(p.html); return `${p.title || ''}
${tmp.innerText || tmp.textContent || ''}`; });
    const busca = () => {
      const termo = semAcento(q.value.trim());
      res.replaceChildren();
      if (termo.length < 2) { res.append(el('div', 'jn-vazio', 'Digita pelo menos 2 letras.')); return; }
      let n = 0;
      textos.forEach((t, k) => {
        const plano = semAcento(t); const at = plano.indexOf(termo);
        if (at < 0) return;
        n++;
        const b = el('button', 'jn-res'); b.type = 'button';
        const tt = el('b'); tt.textContent = `Página ${k + 1} · ${nPages[k].title || 'Sem título'}`;
        b.append(tt);
        const ini = Math.max(0, at - 40), fim = Math.min(t.length, at + termo.length + 60);
        const sp = el('span');
        sp.append((ini ? '…' : '') + t.slice(ini, at).replace(/\s+/g, ' '));
        const mk = el('mark'); mk.textContent = t.slice(at, at + termo.length);
        sp.append(mk);
        sp.append(t.slice(at + termo.length, fim).replace(/\s+/g, ' ') + (fim < t.length ? '…' : ''));
        b.append(sp);
        b.addEventListener('click', () => { j.fechar(); gotoPage(k, () => T().marcar(q.value.trim())); });
        res.append(b);
      });
      if (!n) res.append(el('div', 'jn-vazio', 'Nada encontrado, choom.'));
    };
    q.addEventListener('input', busca);
    q.addEventListener('keydown', (e) => e.stopPropagation());
    busca(); q.focus();
  });
  $('#np-del').addEventListener('click', async () => {
    if (nPages.length <= 1) return;
    if (!(await confirmar(`Apagar a página ${nCur + 1} das anotações? Isso não tem volta.`))) return;
    T().apagar(() => {
      nPages.splice(nCur, 1);
      renderPage(Math.min(nCur, nPages.length - 1));
    });
  });

  // --- formatação (pointerdown com preventDefault mantém a seleção do texto) ---
  try { document.execCommand('styleWithCSS', false, true); } catch { /* ok */ }
  for (const b of document.querySelectorAll('#tm-fmt button, .tm-acoes button')) {
    b.addEventListener('pointerdown', (e) => e.preventDefault());
  }
  for (const b of document.querySelectorAll('#tm-fmt .fmt')) {
    b.addEventListener('click', () => { document.execCommand(b.dataset.cmd, false, null); scheduleNotesSave(); });
  }
  $('#nt-big').addEventListener('click', () => { document.execCommand('fontSize', false, '7'); scheduleNotesSave(); });
  $('#nt-small').addEventListener('click', () => { document.execCommand('fontSize', false, '3'); scheduleNotesSave(); });
  $('#nt-c1').addEventListener('click', () => { document.execCommand('foreColor', false, '#4de1ff'); scheduleNotesSave(); });
  $('#nt-c2').addEventListener('click', () => { document.execCommand('foreColor', false, corDaFicha()); scheduleNotesSave(); });
  $('#nt-clearfmt').addEventListener('click', () => { document.execCommand('removeFormat', false, null); scheduleNotesSave(); });
  edit.addEventListener('input', () => {
    // a primeira linha digitada numa página vazia entra solta: vira parágrafo sem tirar o cursor do lugar
    // (com cor na caneta, ela entra dentro de um <span> solto)
    if ([...edit.childNodes].some((n) => n.textContent && (n.nodeType === 3 || !BLOCO.test(n.tagName)))) {
      const s = document.getSelection(), no = s.anchorNode, pos = s.anchorOffset;
      emBlocos();
      if (no && edit.contains(no)) { try { s.collapse(no, pos); } catch { /* ok */ } }
    }
    statusBar();
    scheduleNotesSave();
  });
  edit.addEventListener('keydown', (e) => { e.stopPropagation(); });

  // --- imagens flutuantes (movem livremente por cima do texto) ---
  const scaleF = () => {
    const r = pad.getBoundingClientRect();
    return pad.clientWidth ? r.width / pad.clientWidth : 1;
  };

  $('#nt-img').addEventListener('click', () => $('#notes-file').click());
  $('#notes-file').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const max = 700; const k = Math.min(1, max / Math.max(im.width, im.height));
        let src = rd.result;
        if (k < 1) {
          const c2 = document.createElement('canvas');
          c2.width = Math.round(im.width * k); c2.height = Math.round(im.height * k);
          c2.getContext('2d').drawImage(im, 0, 0, c2.width, c2.height);
          src = c2.toDataURL('image/jpeg', 0.82);
        }
        addImg(src);
        scheduleNotesSave();
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  });

  function addImg(src, pos) {
    const w = el('div', 'bimg nimg');
    const im = el('img'); im.src = src; im.alt = 'Imagem das anotações'; im.draggable = false;
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = 'Remover imagem';
    const rsz = el('span', 'brsz');
    w.append(im, del, rsz);
    const n = pad.querySelectorAll('.nimg').length;
    w.style.left = `${pos ? pos.x : 640 + (n % 6) * 50}px`;
    w.style.top = `${pos ? pos.y : 120 + (n % 6) * 50}px`;
    w.style.width = `${pos ? pos.w : 460}px`;
    pad.append(w);

    del.addEventListener('click', () => { w.remove(); scheduleNotesSave(); });
    w.addEventListener('pointerdown', (e) => {
      if (e.target === del || e.target === rsz) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      w.classList.add('moving');
      w.style.zIndex = ++topZ;
      const s = scaleF();
      const sx = e.clientX, sy = e.clientY, ox = parseFloat(w.style.left), oy = parseFloat(w.style.top);
      w.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        w.style.left = `${ox + (ev.clientX - sx) / s}px`;
        w.style.top = `${oy + (ev.clientY - sy) / s}px`;
      };
      const up = () => {
        w.classList.remove('moving');
        w.removeEventListener('pointermove', mv);
        w.removeEventListener('pointerup', up);
        w.removeEventListener('pointercancel', up);
        scheduleNotesSave();
      };
      w.addEventListener('pointermove', mv);
      w.addEventListener('pointerup', up);
      w.addEventListener('pointercancel', up);
    });
    rsz.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      w.classList.add('moving');
      const s = scaleF();
      const sx = e.clientX, ow = parseFloat(w.style.width);
      rsz.setPointerCapture(e.pointerId);
      const mv = (ev) => { w.style.width = `${Math.max(100, ow + (ev.clientX - sx) / s)}px`; };
      const up = () => {
        w.classList.remove('moving');
        rsz.removeEventListener('pointermove', mv);
        rsz.removeEventListener('pointerup', up);
        rsz.removeEventListener('pointercancel', up);
        scheduleNotesSave();
      };
      rsz.addEventListener('pointermove', mv);
      rsz.addEventListener('pointerup', up);
      rsz.addEventListener('pointercancel', up);
    });
  }

  window.__clearNotes = () => {
    nPages = [{ html: '', imgs: [] }];
    nCur = 0;
    localStorage.removeItem(NOTES_KEY);
    renderPage(0);
  };
  window.__notesPages = () => { snapshot(); return nPages; };
  window.__notesData = () => { snapshot(); persist(); return { cur: nCur, pages: nPages }; };

  renderPage(nCur);
}

setupNotes();

