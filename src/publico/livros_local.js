// livros: cada um adiciona os próprios PDFs (ficam só no aparelho, IndexedDB); o mestre também manda pra mesa e o
// player vê e baixa os da mesa.
// As páginas são desenhadas na hora (letra nítida em qualquer zoom), com texto selecionável e busca.
try {
  // o leitor de PDF (pdf.js, ~150 KB) só baixa quando precisa: abrir um livro, adicionar um PDF ou buscar. Quem não
  // usa livros não baixa. Quem tem livro guardado no aparelho baixa num momento livre (e fica guardado pro uso sem internet)
  let pdfjsP = null;
  const pdfjs = () => pdfjsP || (pdfjsP = import('./lib/pdf.js').then((m) => {
    m.GlobalWorkerOptions.workerSrc = new URL('./lib/pdf.worker.js', location.href).href;
    return m;
  }).catch((e) => { pdfjsP = null; throw e; }));
  // livros que o sistema já conhece (pelo número de páginas): as marcações salvas continuam valendo
  const FIXOS = SISTEMA.livros || {};
  const CONHECIDOS = Object.fromEntries(Object.entries(FIXOS).map(([id, l]) => [l.paginas, id]));
  const fixo = (id) => Object.prototype.hasOwnProperty.call(FIXOS, id);
  // cada sistema tem a sua estante; os PDFs guardados antes do Sketcher são do Cyberpunk RED
  // (PDFs guardados num sistema que não existe mais, como o Sistema livre, voltam pra estante do Cyberpunk RED)
  const sistemaDoLivro = (m) => (m.sistema && typeof SISTEMAS !== 'undefined' && SISTEMAS[m.sistema] ? m.sistema : 'cpr');
  const doSistema = (m) => sistemaDoLivro(m) === SISTEMA.id;
  const prefixo = SISTEMA.id === 'cpr' ? 'pdf' : `pdf-${SISTEMA.id}`; // o CPR mantém os ids de antes
  const LARGURA = 1600;

  // ---------- banco local ----------
  const banco = new Promise((res, rej) => {
    const r = indexedDB.open('cpr-livros', 1);
    r.onupgradeneeded = () => { const d = r.result; ['meta', 'pdfs', 'idx'].forEach((n) => d.objectStoreNames.contains(n) || d.createObjectStore(n, { keyPath: 'id' })); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  async function op(nome, modo, fn) {
    const d = await banco;
    return new Promise((res, rej) => {
      const t = d.transaction(nome, modo);
      const q = fn(t.objectStore(nome));
      t.oncomplete = () => res(q && q.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('abortado'));
    });
  }

  const docs = {}, andamento = {};
  // páginas já desenhadas (blob JPEG), da mais antiga pra mais nova em uso. Só as últimas ficam guardadas: no celular
  // o livro inteiro guardado enche a memória do navegador e as páginas novas param de aparecer
  const prontas = new Map(), GUARDAR = 40;
  function guardarPronta(k, u) {
    prontas.delete(k); prontas.set(k, u);
    while (prontas.size > GUARDAR) { const [k0, u0] = prontas.entries().next().value; prontas.delete(k0); URL.revokeObjectURL(u0); }
  }
  function usarPronta(k) { const u = prontas.get(k); if (u) { prontas.delete(k); prontas.set(k, u); } return u || null; }
  function esquecerProntas(id) { for (const [k, u] of [...prontas]) if (k.startsWith(id + ':')) { prontas.delete(k); URL.revokeObjectURL(u); } }
  // desenha uma página por vez (poupa memória no celular). A pedida por último vai primeiro (é a que está na tela),
  // e a que saiu de perto da tela antes de começar sai da fila (__livroCancelar)
  const espera = [];
  let desenhando = false;
  function proxima() {
    if (desenhando || !espera.length) return;
    const t = espera.pop();
    desenhando = true;
    desenhar(t.b, t.p).then((u) => { guardarPronta(t.k, u); t.res(u); }, t.rej)
      .finally(() => { desenhando = false; delete andamento[t.k]; proxima(); });
  }
  const temLocal = (b) => !!(LIVROS[b] && LIVROS[b].local);
  const getDoc = (b) => docs[b] || (docs[b] = op('pdfs', 'readonly', (s) => s.get(b)).then((r) => {
    if (!r) throw new Error('sem-pdf');
    return pdfjs().then((L) => L.getDocument({ data: new Uint8Array(r.bytes), isEvalSupported: false }).promise);
  }).catch((e) => { delete docs[b]; throw e; }));

  async function desenhar(b, p) {
    const doc = await getDoc(b);
    const page = await doc.getPage(p);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: LARGURA / base.width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('sem-memoria');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      // uma página que trava (celular sem fôlego) não prende a fila: desiste e a página pede de novo depois
      const tarefa = page.render({ canvas, canvasContext: ctx, viewport });
      const trava = setTimeout(() => tarefa.cancel(), 30000);
      try { await tarefa.promise; } finally { clearTimeout(trava); page.cleanup(); }
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
      if (!blob) throw new Error('sem-memoria'); // o navegador não conseguiu gerar a imagem (memória cheia)
      return URL.createObjectURL(blob);
    } finally { canvas.width = canvas.height = 0; }
  }
  window.__livroTexto = async (b, p, div) => {
    if (!temLocal(b)) throw new Error('sem-pdf');
    const doc = await getDoc(b);
    const page = await doc.getPage(p);
    // 1.0007 e não 1: o pdf.js mede errado a letra que dá exatamente 30 px (30 pt, ou 10 pt num celular de tela 3x) e o
    // texto sai 3 vezes mais largo que a página. A escala só entra nessa medida, o lugar das palavras não muda.
    const viewport = page.getViewport({ scale: 1.0007 });
    const textContentSource = await page.getTextContent();
    const tl = new (await pdfjs()).TextLayer({ textContentSource, container: div, viewport });
    await tl.render();
    const fim = document.createElement('div'); fim.className = 'endOfContent'; div.append(fim);
    return page.getViewport({ scale: 1 }).width;
  };
  // onde está cada letra da página, com as larguras da fonte do próprio PDF. A camada de texto não serve pra isso: ela usa
  // outra fonte, esticada até a linha caber, e no meio da linha a letra não bate com o desenho. Refaz as contas que o
  // pdf.js faz pra desenhar (canvas.js, showText). Cada letra: { c, ini, fim, alto }, em px da página na escala 1; ini e
  // fim: a linha de base, do começo ao fim da letra; alto: o tamanho da letra, pra cima da linha de base
  window.__livroLetras = async (b, p) => {
    if (!temLocal(b)) throw new Error('sem-pdf');
    const [L, doc] = [await pdfjs(), await getDoc(b)];
    const page = await doc.getPage(p), O = L.OPS, vp = page.getViewport({ scale: 1 });
    const { fnArray: fn, argsArray: args } = await page.getOperatorList({ annotationMode: L.AnnotationMode.DISABLE });
    const fontes = {};
    const nomes = new Set();
    fn.forEach((f, i) => { if (f === O.setFont) nomes.add(args[i][0]); else if (f === O.setGState) for (const [k, v] of args[i][0]) if (k === 'Font') nomes.add(v[0]); });
    await Promise.all([...nomes].map((n) => new Promise((ok) => { page.commonObjs.get(n, (f) => { fontes[n] = f; ok(); }); })));
    const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
    const ponto = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    let e = { m: vp.transform, tm: [1, 0, 0, 1, 0, 0], x: 0, y: 0, lx: 0, ly: 0, fonte: null, tam: 0, cs: 0, ws: 0, h: 1, sobe: 0, entre: 0 };
    const pilha = [], letras = [];
    const anda = (x, y) => { e.x = e.lx += x; e.y = e.ly += y; };
    const fonte = (n, t) => { e.fonte = fontes[n]; e.tam = t; };
    function mostra(glifos) {
      const f = e.fonte; if (!f || f.vertical || !e.tam) return;
      const fm = f.fontMatrix || [0.001, 0, 0, 0.001], t = Math.abs(e.tam), dir = e.tam < 0 ? -1 : 1, h = e.h * dir;
      const m = mul(e.m, e.tm), y = e.y + e.sobe, alto = t * dir, sobe = [m[2] * alto, m[3] * alto];
      for (const g of glifos) {
        if (typeof g === 'number') { e.x -= (g * t / 1000) * h; continue; }
        if (!g) continue;
        const larg = g.width * t * fm[0] * h, cs = [...(g.unicode || '').normalize('NFKC')];
        cs.forEach((c, i) => letras.push({ c, ini: ponto(m, e.x + (larg * i) / cs.length, y), fim: ponto(m, e.x + (larg * (i + 1)) / cs.length, y), alto: sobe }));
        e.x += larg + ((g.isSpace ? e.ws : 0) + e.cs) * dir * h;
      }
    }
    const faz = {
      [O.save]: () => pilha.push({ ...e }), [O.restore]: () => { e = pilha.pop() || e; },
      [O.transform]: (...a) => { e.m = mul(e.m, a); },
      [O.paintFormXObjectBegin]: (m) => { pilha.push({ ...e }); if (m) e.m = mul(e.m, m); }, [O.paintFormXObjectEnd]: () => { e = pilha.pop() || e; },
      [O.beginGroup]: () => pilha.push({ ...e }), [O.endGroup]: () => { e = pilha.pop() || e; },
      [O.beginText]: () => { e.tm = [1, 0, 0, 1, 0, 0]; e.x = e.lx = e.y = e.ly = 0; },
      [O.setTextMatrix]: (m) => { e.tm = [...(m.length === undefined ? Object.values(m) : m)]; e.x = e.lx = e.y = e.ly = 0; },
      [O.setFont]: fonte, [O.setGState]: (g) => { for (const [k, v] of g) if (k === 'Font') fonte(...v); },
      [O.setCharSpacing]: (n) => { e.cs = n; }, [O.setWordSpacing]: (n) => { e.ws = n; }, [O.setHScale]: (n) => { e.h = n / 100; },
      [O.setTextRise]: (n) => { e.sobe = n; }, [O.setLeading]: (n) => { e.entre = -n; },
      [O.moveText]: anda, [O.setLeadingMoveText]: (x, y) => { e.entre = y; anda(x, y); }, [O.nextLine]: () => anda(0, e.entre),
      [O.showText]: mostra,
    };
    fn.forEach((f, i) => { if (faz[f]) faz[f](...(args[i] || [])); });
    page.cleanup();
    return { w: vp.width, h: vp.height, letras };
  };
  // o texto de uma página só (a Criação rápida acha no PDF a página com o número impresso do livro)
  window.__livroTextoPag = async (b, p) => {
    if (!temLocal(b)) throw new Error('sem-pdf');
    const doc = await getDoc(b);
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    page.cleanup();
    return tc.items.map((x) => x.str).join(' ').replace(/\s+/g, ' ').trim();
  };
  // pedaços de texto com posição, na ordem do PDF (a Criação rápida lê as tabelas de rolagem com isso: criacao/pdf.js;
  // os Geradores do mestre, as fichas prontas e os encontros: geradores/ler.js). h: altura da letra; rot: texto girado
  window.__livroItensPag = async (b, p) => {
    if (!temLocal(b)) throw new Error('sem-pdf');
    const doc = await getDoc(b);
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    page.cleanup();
    return tc.items.filter((x) => x.str).map((x) => ({ s: x.str, x: x.transform[4], y: x.transform[5], w: x.width, h: x.height, f: x.fontName, rot: Math.abs(x.transform[1]) > 0.01 }));
  };
  // índice de busca: tirado do próprio PDF na primeira busca e guardado no aparelho
  window.__livroIdxLoad = async (b) => {
    if (!temLocal(b)) return [];
    const salvo = await op('idx', 'readonly', (s) => s.get(b)).catch(() => null);
    if (salvo && salvo.p) return salvo.p;
    const doc = await getDoc(b);
    const p = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i);
      const tc = await pg.getTextContent();
      p.push(tc.items.map((x) => x.str).join(' ').replace(/\s+/g, ' ').trim());
      pg.cleanup();
    }
    op('idx', 'readwrite', (s) => s.put({ id: b, p })).catch(() => {});
    return p;
  };
  window.__livroReady({
    cached: (b, p) => usarPronta(b + ':' + p),
    load(b, p) {
      const k = b + ':' + p;
      const pronta = usarPronta(k);
      if (pronta) return Promise.resolve(pronta);
      if (andamento[k]) { // pedida de novo: volta pro começo da fila
        const i = espera.findIndex((t) => t.k === k);
        if (i >= 0) espera.push(espera.splice(i, 1)[0]);
        return andamento[k];
      }
      if (!temLocal(b)) return Promise.reject(new Error('sem-pdf'));
      if (p < 1 || p > LIVROS[b].paginas) return Promise.reject(new Error('página fora do livro'));
      return (andamento[k] = new Promise((res, rej) => { espera.push({ k, b, p, res, rej }); proxima(); }));
    },
    // tira da fila uma página que ainda não começou a ser desenhada; devolve true se tirou
    cancelar(b, p) {
      const k = b + ':' + p, i = espera.findIndex((t) => t.k === k);
      if (i < 0) return false;
      const [t] = espera.splice(i, 1);
      delete andamento[k];
      t.rej(new Error('cancelado'));
      return true;
    },
  });

  // ---------- lista de livros ----------
  // só o mestre carrega livros; o player vê os que o mestre compartilhou com a mesa
  const ehMestre = () => {
    const c = window.__cmLivros; if (!c) return true; // sem Comunidade (arquivo offline): cada um usa os seus
    const sala = c.sala(); return sala ? !!sala.mestre : (c.papel && c.papel()) === 'mestre';
  };
  // o que já está guardado neste aparelho aparece sempre, seja qual for o papel (Mestre, Player ou ainda nenhum,
  // logo depois de abrir o site); os livros conhecidos que faltam ("adicionar PDF") só pro mestre
  const visivel = (id) => { const l = LIVROS[id]; return !!l && (ehMestre() || !!l.mesa || !!l.local); };
  function opcoes() {
    const sel = document.getElementById('lv-book');
    if (!sel) return;
    const v = sel.value;
    const ids = Object.keys(LIVROS).filter(visivel);
    if (!ids.length) { // player sem livro da mesa (ou estante vazia): o leitor mostra o aviso
      const o = document.createElement('option'); o.value = Object.keys(LIVROS)[0] || ''; o.textContent = Object.keys(LIVROS).length ? 'Nenhum livro na mesa' : 'Nenhum livro ainda';
      sel.replaceChildren(o); sel.value = o.value; return;
    }
    sel.replaceChildren(...ids.map((id) => {
      const l = LIVROS[id], o = document.createElement('option');
      o.value = id; o.textContent = l.local ? l.nome : l.mesa ? `${l.nome} (baixar da mesa)` : `${l.nome} (adicionar PDF)`;
      return o;
    }));
    sel.value = ids.includes(v) ? v : ids[0];
  }
  const registrar = (m) => { LIVROS[m.id] = { nome: m.nome, paginas: m.paginas, dim: m.dim, local: true, origem: m.origem }; };
  const metas = await op('meta', 'readonly', (s) => s.getAll()).catch(() => []);
  (metas || []).filter(doSistema).forEach(registrar);
  if ((metas || []).length) {
    const livre = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 5000 }) : setTimeout(f, 3000));
    livre(() => pdfjs().catch(() => {}));
  }

  // ---------- adicionar / tirar PDFs ----------
  const arquivo = Object.assign(document.createElement('input'), { type: 'file', accept: 'application/pdf,.pdf', multiple: true, hidden: true });
  document.body.append(arquivo);
  const hash = (t) => { let x = 0; for (const c of t) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x.toString(36); };
  async function guardar(bytes, nomeArq, forca) {
    const doc = await (await pdfjs()).getDocument({ data: new Uint8Array(bytes.slice(0)), isEvalSupported: false }).promise;
    const n = doc.numPages;
    const v = (await doc.getPage(1)).getViewport({ scale: 1 });
    // seNaoConhecer: o livro escolhido no aviso só vale se o número de páginas não for de outro livro conhecido
    if (forca && forca.seNaoConhecer && CONHECIDOS[n] && CONHECIDOS[n] !== forca.id) forca = null;
    const id = (forca && forca.id) || CONHECIDOS[n] || `${prefixo}-${n}-${hash(nomeArq)}`;
    const nome = (forca && forca.nome) || ((LIVROS[id] && CONHECIDOS[n]) ? LIVROS[id].nome : nomeArq.replace(/\.pdf$/i, '').slice(0, 60));
    const meta = { id, nome, paginas: n, dim: [Math.round(v.width), Math.round(v.height)], sistema: SISTEMA.id };
    if (forca && forca.origem) meta.origem = forca.origem;
    await op('pdfs', 'readwrite', (s) => s.put({ id, bytes }));
    await op('meta', 'readwrite', (s) => s.put(meta));
    await op('idx', 'readwrite', (s) => s.delete(id)).catch(() => {});
    esquecerProntas(id);
    docs[id] = Promise.resolve(doc);
    const mesa = LIVROS[id] && LIVROS[id].mesa;
    registrar(meta);
    if (mesa) LIVROS[id].mesa = mesa;
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch { /* ok */ }
    return meta;
  }
  // livro conhecido que a pessoa escolheu adicionar pelo aviso "Este livro não está neste aparelho": o PDF vira
  // esse livro (as marcações da ficha continuam valendo) mesmo que a edição tenha outro número de páginas
  let alvo = null;
  async function adicionar(files) {
    const feitos = [], quer = alvo; alvo = null;
    for (const f of files) {
      if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) { aviso(`“${f.name}” não é PDF.`); continue; }
      aviso(`Lendo “${f.name}”…`, true);
      try {
        const forca = quer && !feitos.length && fixo(quer) && !(LIVROS[quer] && LIVROS[quer].local) ? { id: quer, nome: FIXOS[quer].nome, seNaoConhecer: true } : null;
        feitos.push(await guardar(await f.arrayBuffer(), f.name, forca));
      } catch (e) {
        console.error(e);
        aviso(e && e.name === 'QuotaExceededError' ? 'Sem espaço no aparelho pra guardar esse PDF.' : `Não deu pra abrir “${f.name}”.`);
      }
    }
    if (!feitos.length) return;
    opcoes();
    dispatchEvent(new CustomEvent('livros-mudaram', { detail: { ids: feitos.map((m) => m.id), abrir: feitos[0].id } }));
    aviso(feitos.length === 1 ? `“${feitos[0].nome}” adicionado (${feitos[0].paginas} páginas).` : `${feitos.length} livros adicionados.`);
  }
  window.__livroRemover = async (id) => {
    await op('pdfs', 'readwrite', (s) => s.delete(id));
    await op('meta', 'readwrite', (s) => s.delete(id));
    await op('idx', 'readwrite', (s) => s.delete(id)).catch(() => {});
    delete docs[id];
    esquecerProntas(id);
    if (fixo(id) || LIVROS[id].mesa) LIVROS[id].local = false; else delete LIVROS[id];
    opcoes();
    dispatchEvent(new CustomEvent('livros-mudaram', { detail: { ids: [id] } }));
  };
  arquivo.addEventListener('change', () => { const fs = [...arquivo.files]; arquivo.value = ''; adicionar(fs); });
  // quer: o livro conhecido do aviso (só o botão do aviso passa; os outros "Adicionar PDF" limpam)
  window.__livroEscolher = (quer = null) => { alvo = quer; arquivo.click(); };

  // botões "Adicionar PDF" e "Tirar" ao lado da lista de livros
  const sel = document.getElementById('lv-book');
  const bAdd = document.getElementById('lv-add'), bRem = document.getElementById('lv-rem');
  if (bAdd) bAdd.addEventListener('click', () => window.__livroEscolher());
  function botoesPapel() {
    const m = ehMestre();
    // Adicionar PDF vale pra todo mundo (o PDF fica só neste aparelho); mandar pra mesa é só do mestre
    if (bAdd) bAdd.hidden = false;
    if (bRem) bRem.textContent = m ? 'Tirar' : 'Apagar cópia';
  }
  async function tirarCopia(id) {
    const l = LIVROS[id];
    if (!l || !l.local) { aviso('Esse livro não está neste aparelho.'); return; }
    const ok = window.confirmar ? await window.confirmar(`Apagar a cópia de “${l.nome}” deste aparelho? As marcações continuam salvas.`, 'Apagar') : true;
    if (ok) window.__livroRemover(id);
  }
  if (bRem) bRem.addEventListener('click', () => tirarCopia(sel && sel.value));

  // ---------- aviso dentro do leitor quando o livro não está no aparelho ----------
  let tAviso = 0;
  function aviso(msg, fica) {
    const v = document.getElementById('lv-view');
    let a = document.getElementById('lv-msg');
    if (!a && v) { a = document.createElement('div'); a.id = 'lv-msg'; a.setAttribute('role', 'status'); document.getElementById('lvreader').append(a); } // por cima do livro e do painel
    if (!a) return;
    a.textContent = msg; a.hidden = false;
    clearTimeout(tAviso);
    if (!fica) tAviso = setTimeout(() => { a.hidden = true; }, 4000);
  }
  window.__livroAviso = (b) => {
    const v = document.getElementById('lv-view');
    if (!v) return;
    let c = document.getElementById('lv-falta');
    const falta = !temLocal(b);
    if (!c) {
      c = document.createElement('div'); c.id = 'lv-falta';
      c.innerHTML = '<b></b><p><span></span></p><div class="lv-falta-bts"><button type="button" class="btool active lv-baixar">Baixar da mesa</button><button type="button" class="btool active lv-addpdf"><i class="ic ic-mais" aria-hidden="true"></i><span>Adicionar PDF</span></button><button type="button" class="btool lv-sessao">Entrar numa sessão</button></div><div class="lv-prat" aria-hidden="true"></div>';
      // a prateleira: lombadas vazias desenhadas aqui (sempre as mesmas), com um vão pro livro que falta
      let n = 7; const sorte = (a, b) => { n = (n * 16807) % 2147483647; return Math.round(a + (n / 2147483647) * (b - a)); };
      const lombadas = (q) => Array.from({ length: q }, () => `<i style="width:${sorte(24, 58)}px;height:${sorte(46, 92)}%;--f:${sorte(14, 74)}%;--e:${sorte(5, 17)}%"></i>`).join('');
      c.querySelector('.lv-prat').innerHTML = `${lombadas(28)}<b><i class="ic ic-mais"></i></b><i class="cai" style="width:34px;height:70%;--f:20%;--e:9%"></i>${lombadas(27)}`;
      c.querySelector('.lv-prat>b').addEventListener('click', () => c.querySelector('.lv-falta-bts .btool.active:not([hidden])').click()); // o vão faz o mesmo que o botão cheio
      c.querySelector('.lv-sessao').addEventListener('click', () => { if (window.__comuAbrir) window.__comuAbrir(); });
      c.querySelector('.lv-addpdf').addEventListener('click', () => window.__livroEscolher(c.dataset.livro || null));
      c.querySelector('.lv-baixar').addEventListener('click', () => baixarDaMesa(c.dataset.livro));
      v.prepend(c);
    }
    const l = LIVROS[b], mesa = l && l.mesa, mestre = ehMestre();
    const sala = window.__cmLivros && window.__cmLivros.sala();
    const nenhum = !mestre && !Object.keys(LIVROS).some(visivel);
    c.dataset.livro = b || '';
    document.querySelector('#lvb-titulo b').textContent = nenhum || !l ? 'Livros' : l.nome;
    c.querySelector('b').textContent = nenhum || !l ? 'Sua estante está vazia' : l.nome;
    c.querySelector('p span').textContent = !l && mestre ? 'Nenhum livro ainda. Adicione o PDF de um livro do jogo pra ler aqui e, se quiser, mandar pra mesa.'
      : mesa
      ? `O mestre compartilhou este livro com a mesa (${mb(mesa.tamanho)}). Depois de baixar, ele fica guardado neste aparelho.`
      : mestre ? 'Este livro não está neste aparelho. Adicione o PDF e use “Enviar pra mesa” pros jogadores verem.'
        : sala ? (nenhum ? 'O mestre ainda não compartilhou nenhum livro com a mesa. Você também pode adicionar um PDF seu (fica só neste aparelho).' : 'O mestre ainda não compartilhou este livro com a mesa.')
          : 'Adicione um PDF seu (fica só neste aparelho) ou entre na sessão do mestre pela Comunidade pra ver os livros da mesa.';
    c.querySelector('.lv-baixar').hidden = !mesa;
    c.querySelector('.lv-addpdf').hidden = false;
    c.querySelector('.lv-addpdf').classList.toggle('active', !mesa);
    c.querySelector('.lv-sessao').hidden = !!l && !nenhum || !!sala || mestre;
    c.hidden = !falta;
    // o player não precisa clicar: o livro da mesa baixa sozinho na primeira vez que ele abre
    if (falta && mesa && !mestre && !tentados.has(b)) { tentados.add(b); baixarDaMesa(b); }
    v.classList.toggle('lv-semlivro', falta);
    document.body.classList.toggle('lv-sem', falta); // sem página pra ler: a barra de baixo sai
    if (falta) document.body.classList.remove('lv-limpa');
    estante();
  };
  // ---------- livros da mesa (Comunidade): baixar, e o mestre envia ----------
  const mb = (n) => `${Math.max(0.1, (n || 0) / 1048576).toFixed(1).replace('.', ',')} MB`;
  let baixando = false;
  const tentados = new Set();
  async function baixarDaMesa(id) {
    const l = LIVROS[id], m = l && l.mesa;
    if (!m || baixando || !window.__cmLivros) return;
    baixando = true;
    try {
      aviso(`Baixando “${l.nome}”… 0%`, true);
      const bytes = await window.__cmLivros.baixar(m, (f) => aviso(`Baixando “${l.nome}”… ${Math.round(f * 100)}%`, true));
      aviso('Guardando no aparelho…', true);
      await guardar(bytes, l.nome, { id, nome: l.nome, origem: 'mesa' });
      opcoes();
      dispatchEvent(new CustomEvent('livros-mudaram', { detail: { ids: [id] } }));
      aviso(`“${l.nome}” pronto pra ler.`);
    } catch (e) {
      console.error(e);
      aviso(e && e.code === 'invalid_argument' ? 'Sem acesso: entre na sessão do mestre pra baixar.' : 'Não deu pra baixar agora. Confira a internet e tente de novo.');
    } finally { baixando = false; }
  }
  addEventListener('livros-mesa', () => {
    for (const k in LIVROS) if (LIVROS[k].mesa && !LIVROS[k].local && !(window.__cmLivrosLista || []).some((x) => x.id === k) && !fixo(k)) delete LIVROS[k];
    for (const k in LIVROS) delete LIVROS[k].mesa;
    for (const m of window.__cmLivrosLista || []) {
      if (!LIVROS[m.id]) LIVROS[m.id] = { nome: m.nome, paginas: m.paginas, dim: m.dim || [1000, 1400], local: false };
      LIVROS[m.id].mesa = m;
    }
    const antes = sel && sel.value;
    opcoes(); botaoMesa(); botoesPapel();
    // o livro aberto sumiu da lista: troca, sem levar a pessoa pros Livros (ela pode estar nas sessões ou na ficha)
    if (sel && sel.value !== antes) sel.dispatchEvent(new CustomEvent('change', { detail: { semPagina: true } }));
    if (sel && window.__livroAviso) window.__livroAviso(sel.value);
  });
  addEventListener('cm-papel', () => dispatchEvent(new Event('livros-mesa')));
  const bMesa = document.getElementById('lv-mesa');
  function botaoMesa() {
    if (!bMesa) return;
    const sala = window.__cmLivros && window.__cmLivros.sala();
    const l = sel && LIVROS[sel.value];
    bMesa.hidden = !(sala && sala.mestre && l && (l.local || l.mesa));
    bMesa.textContent = l && l.mesa ? 'Tirar da mesa' : 'Enviar pra mesa';
  }
  if (sel) sel.addEventListener('change', botaoMesa);
  addEventListener('livros-mudaram', botaoMesa);
  if (bMesa) bMesa.addEventListener('click', () => mesaDoLivro(sel.value));
  let enviando = false;
  async function mesaDoLivro(id) {
    const sala = window.__cmLivros && window.__cmLivros.sala();
    const l = LIVROS[id];
    if (enviando) return;
    if (!sala || !sala.mestre || !l) return;
    const conf = (t, b) => (window.confirmar ? window.confirmar(t, b) : Promise.resolve(true));
    if (l.mesa) {
      if (!(await conf(`Tirar “${l.nome}” da sessão “${sala.nome}”? Quem já baixou continua com ele no aparelho.`, 'Tirar'))) return;
      try { await window.__cmLivros.tirar(id); aviso('Livro tirado da mesa.'); } catch { aviso('Não deu pra tirar agora.'); }
      return;
    }
    const r = await op('pdfs', 'readonly', (s) => s.get(id)).catch(() => null);
    if (!r) { aviso('Esse livro não está neste aparelho.'); return; }
    if (!(await conf(`Enviar “${l.nome}” (${mb(r.bytes.byteLength)}) pra sessão “${sala.nome}”? Só quem você aprovou nela consegue baixar.\n\nSó envie se você tem o direito de compartilhar esse arquivo: material seu, gratuito ou com permissão do autor. Livro comprado normalmente é só pra você e não pode ser repassado (Termos de Uso, item 7).`, 'Enviar'))) return;
    enviando = true;
    try {
      await window.__cmLivros.enviar({ id, nome: l.nome, paginas: l.paginas, dim: l.dim }, r.bytes, (f) => aviso(`Enviando “${l.nome}”… ${Math.round(f * 100)}%`, true));
      aviso(`“${l.nome}” está na mesa. Os jogadores já podem baixar.`);
    } catch (e) {
      console.error(e);
      aviso(e && e.code === 'quota_exceeded' ? 'O espaço gratuito do banco encheu.' : 'Não deu pra enviar agora. Tente de novo.');
    } finally { enviando = false; }
  }
  // ---------- a estante do painel: um livro por linha, com a capa e o que dá pra fazer com ele ----------
  // comCapas: a capa é a página 1 desenhada na hora, então só quando a aba Estante está à vista
  function estante(comCapas) {
    const box = document.getElementById('lv-estante');
    if (!box) return;
    const vendo = comCapas || (document.body.classList.contains('gaveta') && !document.getElementById('lv-pane-estante').classList.contains('hide'));
    const no = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; if (tag === 'button') e.type = 'button'; return e; };
    const sala = window.__cmLivros && window.__cmLivros.sala();
    const linhas = Object.keys(LIVROS).filter(visivel).map((id) => {
      const l = LIVROS[id], li = no('div', 'lv-livro');
      li.classList.toggle('atual', window.__livroAtual && window.__livroAtual() === id);
      const ler = () => window.__livroLer(id);
      const capa = no('button', 'lv-capa'); capa.tabIndex = -1; capa.setAttribute('aria-hidden', 'true'); capa.addEventListener('click', ler);
      if (l.local && vendo) { const im = no('img'); im.alt = ''; capa.append(im); setLivroSrc(im, id, 1); }
      const nome = no('button', 'lv-livro-nome', l.nome); nome.addEventListener('click', ler);
      const onde = l.local ? (l.mesa ? 'Neste aparelho e na mesa' : 'Neste aparelho') : l.mesa ? `Na mesa, ${mb(l.mesa.tamanho)}` : 'Fora deste aparelho';
      const acoes = no('div', 'lv-livro-acoes');
      const acao = (t, f, cls) => { const b = no('button', cls, t); b.addEventListener('click', f); acoes.append(b); };
      if (!l.local && l.mesa) acao('Baixar da mesa', () => baixarDaMesa(id));
      if (!l.local && !l.mesa) acao('Adicionar PDF', () => window.__livroEscolher(id));
      if (sala && sala.mestre && (l.local || l.mesa)) acao(l.mesa ? 'Tirar da mesa' : 'Enviar pra mesa', () => mesaDoLivro(id));
      if (l.local) acao('Apagar cópia', () => tirarCopia(id), 'perigo');
      li.append(capa, nome, no('small', '', `${l.paginas} páginas. ${onde}.`), acoes);
      return li;
    });
    const add = no('button', 'btool lv-livro-add'), mais = no('i', 'ic ic-mais'); mais.setAttribute('aria-hidden', 'true'); add.append(mais, no('span', '', 'Adicionar PDF'));
    add.addEventListener('click', () => window.__livroEscolher());
    box.replaceChildren(...(linhas.length ? linhas : [no('div', 'lv-empty', 'Nenhum livro ainda. Adicione um PDF seu ou entre na sessão do mestre.')]), add);
  }
  window.__livroEstante = estante;
  if (window.__cmLivrosLista) dispatchEvent(new Event('livros-mesa'));
  opcoes(); botaoMesa(); botoesPapel();
  dispatchEvent(new CustomEvent('livros-mudaram', { detail: { ids: Object.keys(LIVROS), inicio: true } }));
  setTimeout(() => dispatchEvent(new Event('livros-mesa')), 0); // se o livro aberto não é da mesa (player), troca
} catch (e) {
  console.error('leitor de PDF não carregou', e);
  window.__livroFail(e);
}
