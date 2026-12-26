/* ================= livros + marcações vinculadas à ficha ================= */
const LIVROS_KEY = chaveLocal('livros');
// os livros que o sistema já conhece (registro); os PDFs adicionados entram aqui também (livros_local.js)
const LIVROS = Object.fromEntries(Object.entries(SISTEMA.livros || {}).map(([id, l]) => [id, { ...l }]));
// LIVROS também guarda os que o sistema só conhece de nome (pra reconhecer o PDF e as páginas salvas). Na estante, só os que têm
// PDF neste aparelho ou que o mestre mandou pra mesa
const naEstante = (id) => !!LIVROS[id] && !!(LIVROS[id].local || LIVROS[id].mesa);
const daEstante = () => Object.keys(LIVROS).filter(naEstante);
// na pasta: arquivos ./livros/... ; no link publicado: páginas carregadas sob demanda (window.__livroCached / __livroLoad)
const livroPageUrl = (book, page) => (window.__livroCached
  ? (window.__livroCached(book, page) || '')
  : `./livros/${book}/p${String(page).padStart(4, '0')}.jpg`);
// define a imagem de uma página; se ainda não estiver pronta (link), espera e só então aplica
function setLivroSrc(im, book, page) {
  const key = `${book}:${page}`;
  im.dataset.want = key;
  const u = livroPageUrl(book, page);
  if (u) { im.src = u; return; }
  window.__livroLoad(book, page).then(url => { if (im.dataset.want === key) im.src = url; }).catch(() => {});
}

function setupLivros() {
  const frame = $('#lv-frame');
  if (!frame) return;
  let marks = [];
  let linkModeFor = null; // id da marcação esperando um campo da ficha
  let curBook = null, curPage = 1;
  let fora = null; // livro sem PDF aberto por uma página salva dele: o leitor mostra o aviso com o Adicionar PDF
  window.__livroFora = () => fora;
  const temLivro = () => !!LIVROS[curBook]; // sem nenhum livro (estante vazia), o leitor só mostra o aviso
  // a lista da janela da página salva: a estante e o livro da própria página, mesmo fora do aparelho
  const opcoesLivros = (sel, dela) => sel.replaceChildren(...[...new Set([...daEstante(), dela])].map((id) => { const o = el('option'); o.value = id; o.textContent = LIVROS[id].nome; return o; }));
  let editing = null;
  let clickTimer = null;

  try {
    marks = JSON.parse(localStorage.getItem(LIVROS_KEY) || '[]');
    if (!Array.isArray(marks)) marks = [];
  } catch { marks = []; }

  const persist = () => {
    try { localStorage.setItem(LIVROS_KEY, JSON.stringify(marks)); scheduleSave(); avisoCheio('as marcações dos livros', null); }
    catch (e) { status.textContent = 'Marcações grandes demais pro armazenamento'; avisoCheio('as marcações dos livros', e, persist); }
  };

  let scrollMode = false;
  let lvz = 1; // o zoom da página do livro
  try { lvz = Math.min(4, Math.max(1, parseFloat(localStorage.getItem('cpr-lv-zoom')) || 1)); } catch { /* ok */ }
  const view = $('#lv-view');

  function syncPageUi() {
    $('#lv-book').value = curBook || '';
    $('#lv-page').value = temLivro() ? curPage : '';
    $('#lv-total').textContent = temLivro() ? `/ ${LIVROS[curBook].paginas}` : '';
  }

  // ---- texto selecionável: uma camada invisível por página, alinhada à imagem ----
  // Se o tamanho muda, ela é posta de novo em cima da imagem antes de a tela ser desenhada. A pilha também conta: com o zoom do
  // navegador ou o painel abrindo numa tela larga, a página só anda pro lado, sem mudar de tamanho; e uma página de outro
  // formato, ao chegar, empurra as de baixo.
  const roTexto = new ResizeObserver((es) => es.forEach(({ target: t }) => { if (t === pilha) folhas.forEach(posTexto); else posTexto(t); }));
  function posTexto(im) {
    const d = im._txt;
    if (!d || !d._pw) return;
    d.style.top = `${im.offsetTop}px`;
    d.style.left = `${im.offsetLeft}px`;
    d.style.setProperty('--total-scale-factor', im.offsetWidth / d._pw);
    if (d._marcas) d._marcas.style.cssText = `top:${im.offsetTop}px;left:${im.offsetLeft}px;width:${im.offsetWidth}px;height:${im.offsetHeight}px`;
  }
  function poeTexto(im) {
    if (im._txt || !window.__livroTexto) return;
    const d = el('div', 'textLayer');
    im._txt = d;
    window.__livroTexto(im.dataset.book, +im.dataset.pg, d).then((pw) => {
      if (im._txt !== d) return; // a página ficou longe e soltou o texto
      d._pw = pw; im.after(d); posTexto(im); roTexto.observe(im); marcarBusca(d, im);
    }).catch(() => { d.remove(); if (im._txt === d) im._txt = null; });
  }
  // marca "selecionando" enquanto arrasta (evita a seleção pular pro fim da página)
  view.addEventListener('pointerdown', (e) => { const d = e.target.closest('.textLayer'); if (d) d.classList.add('selecting'); });
  document.addEventListener('pointerup', () => view.querySelectorAll('.textLayer.selecting').forEach((d) => d.classList.remove('selecting')));

  // ---- as palavras pesquisadas ficam marcadas na página, na cor secundária, como num leitor de PDF ----
  // Acha a palavra no texto da página do mesmo jeito que a busca (sem ligar pra acento e maiúscula) e pega o lugar de cada
  // letra no próprio PDF (__livroLetras). As marcas ficam em % da página, então acompanham o zoom, a rolagem e o giro
  // sozinhas. Página que é só imagem não tem texto pra marcar.
  let buscadas = [], exigidas = []; // buscadas: o que é marcado (a frase inteira, ou cada palavra); exigidas: o que a página precisa ter pra contar
  const SEM_LETRA = /[\s\u0000-\u001f\u00ad\u200b-\u200d\ufeff]/; // espaços e sinais invisíveis: não contam pra casar o texto com o desenho
  function desmarcarBusca(d) { if (d._marcas) d._marcas.remove(); d._marcas = null; }
  // as palavras buscadas num texto já sem acento, na ordem: [[começo, fim]]. Serve pra página aberta (marcas) e pro livro todo (setas)
  function ocorrencias(t) {
    const o = [];
    for (const b of new Set(buscadas)) {
      for (let k = t.indexOf(b); k >= 0; k = t.indexOf(b, k + b.length)) {
        // palavrinha de 1 ou 2 letras ("de") só marca inteira, senão a página toda ficaria marcada
        if (b.length < 3 && (/[\p{L}\p{N}]/u.test(t[k - 1] || '') || /[\p{L}\p{N}]/u.test(t[k + b.length] || ''))) continue;
        o.push([k, k + b.length]);
      }
    }
    return o.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  }
  // cada pedaço de texto da página, sem os espaços, com o que foi achado nele e o canto dele, em fração da página:
  // { txt, achados: [[começo, fim, ordem na página]], x, y }. A procura é no texto corrido da página, igual ao da busca, então uma
  // frase que passa de um pedaço pro outro (texto justificado, quebra de linha) é achada, e vira um achado em cada pedaço.
  function acharBuscadas(d) {
    const pedacos = [], nos = document.createTreeWalker(d, NodeFilter.SHOW_TEXT);
    let corrido = ''; const deOnde = []; // deOnde[i]: o pedaço e a posição da letra i do texto corrido
    const espaco = () => { if (corrido && !corrido.endsWith(' ')) { corrido += ' '; deOnde.push(null); } };
    while (nos.nextNode()) {
      const { left, top } = nos.currentNode.parentElement.style;
      const o = { txt: '', achados: [], x: parseFloat(left) / 100, y: parseFloat(top) / 100 };
      for (const c of norm(nos.currentNode.data).split('')) {
        if (/\s/.test(c)) { espaco(); continue; }
        corrido += c; deOnde.push([o, o.txt.length]);
        if (!SEM_LETRA.test(c)) o.txt += c;
      }
      espaco(); pedacos.push(o);
    }
    ocorrencias(corrido).forEach(([a, b], n) => {
      for (const q of deOnde.slice(a, b)) {
        if (!q) continue;
        const [o, k] = q, ult = o.achados.at(-1);
        if (ult && ult[2] === n) ult[1] = k + 1; else o.achados.push([k, k + 1, n]);
      }
    });
    return pedacos.filter((o) => o.achados.length);
  }
  // as letras desenhadas na página, seguidas e sem espaço. letra[i]: de onde saiu a letra i do desenho
  function emLinha(pg) {
    let desenho = ''; const letra = [];
    pg.letras.forEach((x, i) => {
      for (const c of norm(x).split('')) if (!SEM_LETRA.test(c)) { desenho += c; letra.push(i * 6); }
    });
    return { pg, desenho, letra };
  }
  async function marcarBusca(d, im) {
    desmarcarBusca(d);
    if (!buscadas.length || !d._pw) return;
    const vez = buscadas, pedacos = acharBuscadas(d);
    if (!pedacos.length) return;
    let pg, desenho, letra;
    try { ({ pg, desenho, letra } = await (d._letras ||= window.__livroLetras(im.dataset.book, +im.dataset.pg).then(emLinha))); } catch { d._letras = null; return; }
    if (vez !== buscadas || im._txt !== d) return; // mudou a busca, ou a página ficou longe
    const lugar = (i) => { const o = pg.onde; return { ini: [o[i], o[i + 1]], fim: [o[i + 2], o[i + 3]], alto: [o[i + 4], o[i + 5]] }; };
    const caixa = el('div', 'lv-marcas'); caixa.setAttribute('aria-hidden', 'true');
    const poe = (de, ate, n) => { // da altura do acento até o rabo do "g"; texto girado gira a marca junto
      const [x, y] = de.ini, dx = ate.fim[0] - x, dy = ate.fim[1] - y, larg = Math.hypot(dx, dy) || 1, m = el('i'); m.dataset.n = n;
      const alto = (dx * de.alto[1] - dy * de.alto[0]) / larg; // só a altura em cima da linha: letra inclinada não empurra a marca pro lado
      m.style.cssText = `left:${((x - (dy / larg) * alto * 0.88) / pg.w) * 100}%;top:${((y + (dx / larg) * alto * 0.88) / pg.h) * 100}%;width:${(larg / pg.w) * 100}%;`
        + `height:${((Math.abs(alto) * 1.12) / pg.h) * 100}%;transform:rotate(${Math.atan2(dy, dx)}rad)`;
      caixa.append(m);
    };
    // o mesmo texto pode estar em vários lugares da página (célula de tabela): vale o desenho que está no canto deste pedaço
    for (const { txt, achados, x, y } of pedacos) {
      let onde = -1, menor = Infinity;
      for (let k = desenho.indexOf(txt); k >= 0; k = desenho.indexOf(txt, k + 1)) {
        const { ini, alto } = lugar(letra[k]), d2 = Math.hypot(ini[0] + alto[0] * 0.8 - x * pg.w, ini[1] + alto[1] * 0.8 - y * pg.h) / Math.hypot(...alto);
        if (d2 < menor) { menor = d2; onde = k; }
      }
      if (menor > 4) continue; // longe demais (em alturas de letra): não é este
      for (const [a, b, n] of achados) {
        let de = lugar(letra[onde + a]), ult = de;
        for (const l of letra.slice(onde + a + 1, onde + b).map(lugar)) {
          if (Math.hypot(l.ini[0] - ult.fim[0], l.ini[1] - ult.fim[1]) > Math.hypot(...l.alto)) { poe(de, ult, n); de = l; } // quebrou de linha
          ult = l;
        }
        poe(de, ult, n);
      }
    }
    d._marcas = caixa; d.after(caixa); posTexto(im);
    if (atual && +im.dataset.pg === atual.p) mostrarAtual();
  }
  // ---- as setas de anterior e próxima pulam de palavra em palavra achada (a barrinha #lvachados, em cima do livro) ----
  // Elas andam pelas páginas da lista da busca, neste livro. A primeira vez, e depois que a pessoa rola pra outro lugar, partem
  // da página que está na tela.
  let achadas = [], totalAchadas = 0, atual = null, levou = false; // achadas: [{ p, de, n }] (de: quantas vieram antes); atual: { p, n }; levou: foi a seta que pôs a tela aqui
  const barraAchados = $('#lvachados');
  function pintarAchados() {
    barraAchados.hidden = !totalAchadas;
    const pos = atual ? achadas.find((a) => a.p === atual.p).de + atual.n + 1 : 0;
    $('#lva-n').textContent = pos ? `${pos} de ${totalAchadas}` : `${totalAchadas} ${totalAchadas > 1 ? 'achadas' : 'achada'}`;
  }
  function esquecerAchados() { achadas = []; totalAchadas = 0; atual = null; pintarAchados(); }
  async function contarAchados() {
    const vez = buscadas, exige = exigidas, livro = curBook;
    if (!vez.length || !temLivro()) { esquecerAchados(); return; }
    const pages = await loadIdx(livro), prontos = preparo(pages), lista = [];
    let de = 0, fatia = performance.now();
    for (let i = 0; i < pages.length; i++) {
      if (performance.now() - fatia > 10) { await new Promise((ok) => setTimeout(ok)); fatia = performance.now(); }
      if (vez !== buscadas || livro !== curBook) return;
      const t = (prontos[i] ??= norm(pages[i])), n = exige.every((b) => t.includes(b)) ? ocorrencias(t).length : 0;
      if (n) { lista.push({ p: i + 1, de, n }); de += n; }
    }
    if (vez !== buscadas || livro !== curBook) return;
    achadas = lista; totalAchadas = de; atual = null; pintarAchados();
  }
  // a palavra da vez ganha destaque e vem pra tela. Se a página ainda não chegou, isto roda de novo quando as marcas dela entram
  function mostrarAtual() {
    view.querySelectorAll('.lv-marcas .atual').forEach((m) => m.classList.remove('atual'));
    view.querySelectorAll('.lv-marcas b').forEach((m) => m.remove());
    const im = folhas[atual.p - 1], ms = im && im._txt && im._txt._marcas ? [...im._txt._marcas.querySelectorAll(`[data-n="${atual.n}"]`)] : [];
    ms.forEach((m) => { m.classList.add('atual'); const b = el('b'); b.style.cssText = m.style.cssText; m.after(b); }); // b: a moldura, que não mistura com a página
    if (!levou || !im) return;
    if (!ms.length) { ponto = { p: atual.p, f: 0.5, y: 0.5, x: meioX() }; porNoPonto(); return; }
    const m = ms[0].style, a = parseFloat(m.left) / 100, b = a + parseFloat(m.width) / 100, w = im.offsetWidth;
    const de = im.offsetLeft + a * w - view.scrollLeft, ate = im.offsetLeft + b * w - view.scrollLeft; // com zoom, a palavra pode estar fora pro lado
    ponto = { p: atual.p, f: (parseFloat(m.top) + parseFloat(m.height) / 2) / 100, y: 0.4,
      x: de >= 12 && ate <= view.clientWidth - 12 ? meioX() : (im.offsetLeft + (a + b) / 2 * w) / (view.scrollWidth || 1) };
    porNoPonto();
  }
  function pularAchado(d) {
    if (!totalAchadas) return;
    const k = atual && levou ? achadas.findIndex((a) => a.p === atual.p) : -1;
    if (k >= 0) {
      const n = atual.n + d;
      if (n >= 0 && n < achadas[k].n) atual = { p: atual.p, n };
      else { const a = achadas[(k + d + achadas.length) % achadas.length]; atual = { p: a.p, n: d > 0 ? 0 : a.n - 1 }; } // depois da última, volta pra primeira
    } else if (d > 0) atual = { p: (achadas.find((a) => a.p >= curPage) || achadas[0]).p, n: 0 };
    else { const a = achadas.findLast((x) => x.p <= curPage) || achadas.at(-1); atual = { p: a.p, n: a.n - 1 }; }
    idas++; levou = true;
    mostrarAtual(); pintarAchados(); lvbPg();
  }
  let idas = 0; // cada ida pra um lugar cancela o que a anterior ainda ia fazer (irPara)
  $('#lva-ant').addEventListener('click', () => pularAchado(-1));
  $('#lva-prox').addEventListener('click', () => pularAchado(1));
  $('#lva-x').addEventListener('click', () => { $('#lv-q').value = ''; limparBusca(); });

  function buscar(termos, exige = termos) { buscadas = termos; exigidas = exige; esquecerAchados(); view.querySelectorAll('.lv-stack img').forEach((im) => { if (im._txt) marcarBusca(im._txt, im); }); }

  let folhas = [], pilha = null; // as páginas da rolagem, na ordem (folhas[0] é a página 1), e a caixa delas
  function buildStack() {
    roTexto.disconnect();
    view.querySelector('.lv-stack')?.remove();
    folhas = [];
    if (!temLivro()) return;
    const [w, h] = LIVROS[curBook].dim;
    const stack = pilha = el('div', 'lv-stack');
    const frag = document.createDocumentFragment();
    // as páginas perto da tela são pedidas da mais longe pra mais perto: a fila desenha primeiro a última pedida,
    // então a página do meio da tela aparece antes, depois as seguintes e só então as anteriores (a de cima conta
    // como o dobro da distância). A que se afasta antes de ser desenhada sai da fila.
    // A página que fica longe da tela solta a imagem e o texto (o celular não aguenta o livro inteiro na memória) e
    // volta a ser pedida quando chega perto. Se o desenho falhar (memória cheia, página que travou), pede de novo.
    const longe = (im, c) => { const r = im.getBoundingClientRect(), d = r.top + r.height / 2 - c; return d < 0 ? -2 * d : d; };
    const perto = new Set(), falhas = new WeakMap(), liberada = new WeakMap(); // liberada: quando pode tentar de novo
    function soltar(im) {
      if (im.dataset.want && !im.getAttribute('src') && window.__livroCancelar) window.__livroCancelar(im.dataset.book, +im.dataset.pg);
      delete im.dataset.want; soltarNitida(im);
      if (im.getAttribute('src')) { im.removeAttribute('src'); im.classList.remove('ok'); }
      if (im._txt) { roTexto.unobserve(im); desmarcarBusca(im._txt); im._txt.remove(); im._txt = null; }
    }
    // falhou: tenta de novo daqui a pouco, esperando mais a cada falha seguida (até 8 s), sem desistir enquanto estiver
    // perto da tela. Livro que não está no aparelho ou página fora do livro não adiantam tentar.
    function falhou(im, final) {
      delete im.dataset.want;
      const n = (falhas.get(im) || 0) + 1, espera = Math.min(8000, 800 * 2 ** (n - 1));
      falhas.set(im, n);
      liberada.set(im, final ? Infinity : Date.now() + espera);
      if (!final) setTimeout(pedir, espera + 20);
    }
    function carregar(im) {
      const b = im.dataset.book, p = +im.dataset.pg, key = `${b}:${p}`;
      im.dataset.want = key;
      const u = livroPageUrl(b, p);
      if (u) { im.src = u; return; }
      window.__livroLoad(b, p).then((url) => { if (im.dataset.want === key) im.src = url; }, (e) => {
        if (im.dataset.want !== key) return; // já saiu de perto da tela
        const m = e && e.message;
        if (m === 'cancelado') { delete im.dataset.want; return; }
        falhou(im, m === 'sem-pdf' || m === 'página fora do livro');
      });
    }
    function pedir() {
      if (!stack.isConnected) return;
      const r = view.getBoundingClientRect(), c = r.top + r.height / 2;
      const agora = Date.now();
      [...perto].filter((im) => !im.getAttribute('src') && !im.dataset.want && (liberada.get(im) || 0) <= agora)
        .sort((a, b) => longe(b, c) - longe(a, c))
        .forEach(carregar);
    }
    const obs = new IntersectionObserver((es) => {
      es.forEach((e) => {
        const im = e.target;
        if (e.isIntersecting) { perto.add(im); if (liberada.get(im) !== Infinity) liberada.delete(im); }
        else if (perto.delete(im) || im.dataset.want || im.getAttribute('src')) soltar(im);
      });
      pedir();
    }, { root: view, rootMargin: '1500px 0px' });
    for (let i = 1; i <= LIVROS[curBook].paginas; i++) {
      const im = el('img');
      im.dataset.book = curBook;
      im.decoding = 'async'; // abrir a imagem da página não segura a rolagem
      obs.observe(im);
      im.alt = `${LIVROS[curBook].nome} — página ${i}`;
      im.dataset.pg = i;
      im.style.aspectRatio = `${w} / ${h}`;
      // até carregar, a página aparece como um quadro "carregando"
      im.addEventListener('load', () => { if (!im.getAttribute('src')) return; falhas.delete(im); liberada.delete(im); im.classList.add('ok'); poeTexto(im); if (lvz > 1) agendarNitidez(); });
      im.addEventListener('error', () => { if (!im.getAttribute('src')) return; im.removeAttribute('src'); im.classList.remove('ok'); soltarNitida(im); falhou(im); });
      frag.append(im); folhas.push(im);
    }
    stack.append(frag);
    view.append(stack);
    roTexto.observe(stack);
  }

  // ---- o ponto de leitura: sobrevive a girar o celular e a mudar o tamanho da janela ----
  // Mudando o tamanho da área de leitura, as páginas mudam de altura e o mesmo scrollTop cai em outra página (às vezes o
  // navegador até zera a rolagem). Então o que vale é o ponto: a página, quanto dela já passou (f) e em que altura da tela
  // (y: 0,5 = no meio, onde a pessoa lê; 0 = página aberta pelo número, com o começo no topo); x é o meio pro lado, com zoom.
  // Ele é medido em toda rolagem da pessoa e devolvido assim que o tamanho muda, antes de a tela ser desenhada.
  let ponto = null, medida = '', posto = null, mudouEm = 0; // medida: o tamanho em que o ponto foi posto; posto: a rolagem que o leitor pôs
  const ASSENTAR = 600; // ms depois de mudar o tamanho em que uma rolagem sem gesto é do navegador, não da pessoa
  const tamanho = () => `${view.clientWidth}x${view.clientHeight}`;
  const meioX = () => (view.scrollLeft + view.clientWidth / 2) / (view.scrollWidth || 1);
  // a rolagem contada do começo das páginas: um aviso que aparece ou some em cima delas (#lv-msg) não muda a conta.
  // offsetTop é em pixels de layout (imune ao zoom/escala da ficha)
  const rolado = () => view.scrollTop - pilha.offsetTop;
  const foiOLeitor = () => !!posto && Math.abs(rolado() - posto.t) < 1 && Math.abs(view.scrollLeft - posto.l) < 1;
  // página que contém a linha do meio da área de leitura
  function medirPonto() {
    const mid = rolado() + view.clientHeight / 2;
    let lo = 0, hi = folhas.length - 1, i = 0;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      if (folhas[m].offsetTop <= mid) { i = m; lo = m + 1; } else hi = m - 1;
    }
    const im = folhas[i];
    return { p: i + 1, f: Math.min(1, Math.max(0, (mid - im.offsetTop) / (im.offsetHeight || 1))), y: 0.5, x: meioX() };
  }
  function porNoPonto() {
    largarZoom();
    const im = ponto && folhas[ponto.p - 1];
    if (!im || !view.clientHeight) return; // escondido: volta quando aparecer
    medida = tamanho();
    view.scrollTop = pilha.offsetTop + im.offsetTop + ponto.f * im.offsetHeight - ponto.y * view.clientHeight - (ponto.y ? 0 : 4);
    view.scrollLeft = ponto.x * view.scrollWidth - view.clientWidth / 2;
    posto = { t: rolado(), l: view.scrollLeft };
    curPage = ponto.p; $('#lv-page').value = curPage;
  }
  function scrollToPage(p) {
    if (!folhas[p - 1]) return;
    levou = false;
    ponto = { p, f: 0, y: 0, x: meioX() };
    porNoPonto();
  }
  new ResizeObserver(() => {
    if (!scrollMode || !ponto || !view.clientHeight || tamanho() === medida) return;
    mudouEm = performance.now();
    porNoPonto();
  }).observe(view);
  // um gesto da pessoa: a rolagem volta a ser dela
  for (const g of ['pointerdown', 'touchmove', 'wheel', 'keydown']) addEventListener(g, () => { mudouEm = 0; }, { capture: true, passive: true });

  // ---- zoom: Ctrl + rodinha, dois dedos e os botões ----
  // O lugar do livro que está embaixo do cursor (ou entre os dedos; nos botões, no meio da tela) não sai de lá. Durante o gesto
  // só a pilha é esticada (transform), com texto e marcas junto, sem refazer o tamanho das páginas a cada passo; quando ele
  // acaba, o zoom vira o tamanho de verdade (--lvz), com a rolagem no mesmo lugar.
  const ZOOMS = [1, 1.1, 1.25, 1.4, 1.6, 1.8, 2, 2.25, 2.5, 2.75, 3, 3.5, 4], ZMAX = 4;
  let gesto = null, largou = -1e4, fimRodinha = 0;
  function pegarZoom(x, y) { // x, y: o ponto, contado do canto da área de leitura
    const alto = y + rolado(), im = folhas.findLast((f) => f.offsetTop <= alto) || folhas[0];
    gesto = { pilha, im, x, y, z0: lvz, z: lvz, sy: pilha.offsetTop, alt: pilha.offsetHeight, ix: im.offsetLeft, iy: im.offsetTop, w: im.offsetWidth, h: im.offsetHeight,
      fx: (x + view.scrollLeft - im.offsetLeft) / im.offsetWidth, fy: (alto - im.offsetTop) / im.offsetHeight };
    pilha.style.transformOrigin = '0 0'; pilha.style.willChange = 'transform';
  }
  function esticarZoom(z, x = gesto.x, y = gesto.y) {
    const g = gesto, k = (z = Math.min(ZMAX, Math.max(1, z))) / g.z0, w = g.w * k, vw = view.clientWidth;
    Object.assign(g, { z, x, y });
    // onde a página e o começo da pilha ficam na tela, sem passar das beiradas do livro
    const l = w <= vw ? (vw - w) / 2 : Math.min(0, Math.max(vw - w, x - g.fx * w));
    const t = Math.min(g.sy, Math.max(view.clientHeight - g.alt * k, y - (g.iy + g.fy * g.h) * k));
    if (w <= vw) view.scrollLeft = 0;
    for (let i = 0; i < 3; i++) { // encolher a pilha pode encurtar a rolagem: aí refaz a conta
      const { scrollLeft: a, scrollTop: b } = view;
      g.pilha.style.transform = `translate(${l + a - g.ix * k}px,${t + b - g.sy}px) scale(${k})`;
      if (view.scrollLeft === a && view.scrollTop === b) break;
    }
  }
  function largarZoom() {
    const g = gesto;
    if (!g) return;
    clearTimeout(fimRodinha); gesto = null; largou = performance.now();
    for (const q of ['transform', 'transformOrigin', 'willChange']) g.pilha.style[q] = '';
    if (!g.im.isConnected) return; // trocou de livro no meio
    lvz = Math.round(g.z * 1000) / 1000;
    aplicarZoom();
    view.scrollTop = pilha.offsetTop + g.im.offsetTop + g.fy * g.im.offsetHeight - g.y;
    view.scrollLeft = g.im.offsetLeft + g.fx * g.im.offsetWidth - g.x;
    medida = tamanho(); posto = { t: rolado(), l: view.scrollLeft }; mudouEm = 0;
    ponto = medirPonto(); curPage = ponto.p; $('#lv-page').value = curPage;
    lvbPg(); agendarNitidez();
  }
  const daZoom = () => lendo && scrollMode && folhas.length > 0;
  view.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) { largarZoom(); return; }
    if (!daZoom()) return;
    e.preventDefault(); // só em cima do livro: fora dele, Ctrl + rodinha continua sendo o zoom do navegador
    const r = view.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (gesto && Math.hypot(gesto.x - x, gesto.y - y) > 2) largarZoom(); // o cursor mudou de lugar
    if (!gesto) pegarZoom(x, y);
    const d = e.deltaY * (e.deltaMode ? 33 : 1);
    esticarZoom(gesto.z * Math.exp(-Math.max(-12, Math.min(12, d)) / 100)); // a rodinha anda uns 12% por passo; o touchpad, aos pouquinhos
    clearTimeout(fimRodinha); fimRodinha = setTimeout(largarZoom, 180);
  }, { passive: false });
  // dois dedos: o ouvinte que segura a tela só existe enquanto eles estão nela, pra rolagem com um dedo seguir solta
  let pinca = 0;
  const dedos = (e) => {
    const [a, b] = e.touches, r = view.getBoundingClientRect();
    return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, x: (a.clientX + b.clientX) / 2 - r.left, y: (a.clientY + b.clientY) / 2 - r.top };
  };
  const pincar = (e) => {
    if (e.touches.length !== 2 || !gesto) return;
    if (e.cancelable) e.preventDefault();
    const q = dedos(e); esticarZoom(gesto.z0 * q.d / pinca, q.x, q.y);
  };
  const soltarPinca = () => { if (!pinca) return; pinca = 0; view.removeEventListener('touchmove', pincar); largarZoom(); };
  view.addEventListener('touchstart', (e) => {
    soltarPinca();
    if (e.touches.length !== 2 || !daZoom()) return;
    largarZoom();
    const q = dedos(e); pinca = q.d; pegarZoom(q.x, q.y);
    view.addEventListener('touchmove', pincar, { passive: false });
  }, { passive: true });
  for (const f of ['touchend', 'touchcancel']) view.addEventListener(f, soltarPinca);

  // Com zoom, a página que está na tela é desenhada de novo no tamanho em que aparece, só depois que o zoom e a rolagem param.
  // Fora da tela ela volta pra imagem normal: imagem grande demais enche a memória do celular.
  const NORMAL = 1600, MAIOR = 3200; // largura das páginas (publico/livros_local.js) e o máximo com zoom
  let nitidaEm = 0;
  function soltarNitida(im) { if (im._nitida) URL.revokeObjectURL(im._nitida.url); im._nitida = null; im._querNitida = 0; }
  function agendarNitidez() { clearTimeout(nitidaEm); if (lendo && window.__livroNitida) nitidaEm = setTimeout(nitidez, 300); }
  function nitidez() {
    if (gesto || !lendo) return;
    const r = view.getBoundingClientRect();
    for (const im of folhas) {
      if (!im.classList.contains('ok')) continue;
      const q = im.getBoundingClientRect();
      if (lvz === 1 || q.bottom < r.top || q.top > r.bottom) {
        const u = im._nitida && livroPageUrl(im.dataset.book, +im.dataset.pg);
        if (u) { im.src = u; soltarNitida(im); }
        continue;
      }
      const larg = Math.min(MAIOR, Math.ceil(q.width * devicePixelRatio / 200) * 200);
      if (larg < Math.max(NORMAL, im._querNitida || 0, im._nitida ? im._nitida.larg : 0) * 1.12) continue; // já está boa, ou já foi pedida
      im._querNitida = larg;
      window.__livroNitida(im.dataset.book, +im.dataset.pg, larg).then(async (url) => {
        const pre = new Image(); pre.src = url;
        await pre.decode().catch(() => {}); // a troca não pisca
        if (im._querNitida !== larg || !im.getAttribute('src')) { URL.revokeObjectURL(url); return; } // saiu da tela, ou já quer outra
        soltarNitida(im); im._nitida = { url, larg }; im.src = url;
      }).catch(() => { /* fica a normal */ });
    }
  }

  // mostrar=false: só troca o livro (a lista mudou sozinha), sem ir pra página dos Livros
  function openBook(book, page, mostrar = true) {
    if (!LIVROS[book]) book = naEstante(curBook) || curBook === fora ? curBook : daEstante()[0];
    fora = !book || naEstante(book) ? null : book;
    if (!book) { curBook = null; syncPageUi(); if (window.__livroAviso) window.__livroAviso(null); return; } // estante vazia: fica onde está
    const trocou = book !== curBook;
    curBook = book;
    if (trocou && buscadas.length) contarAchados();
    curPage = Math.min(Math.max(1, page | 0 || 1), LIVROS[curBook].paginas);
    syncPageUi();
    if (scrollMode) {
      if (trocou || !view.querySelector('.lv-stack')) buildStack();
      scrollToPage(curPage);
    } else {
      setLivroSrc(frame, curBook, curPage);
      // pré-carrega a próxima página pra navegação ficar instantânea
      frame.onload = () => {
        if (temLivro() && curPage < LIVROS[curBook].paginas) {
          if (window.__livroLoad) window.__livroLoad(curBook, curPage + 1).catch(() => {});
          else { const pre = new Image(); pre.src = livroPageUrl(curBook, curPage + 1); }
        }
      };
    }
    if (window.__livroAviso) window.__livroAviso(curBook);
    if (mostrar) showPage(5);
  }

  // rolagem contínua: acompanha qual página está no meio da tela
  view.addEventListener('scroll', () => {
    if (lvz > 1) agendarNitidez();
    if (gesto || !scrollMode || !folhas.length || !view.clientHeight || foiOLeitor()) return;
    if (ponto && tamanho() !== medida) return; // o tamanho acabou de mudar: quem põe no lugar é o observador, logo em seguida
    if (mudouEm && performance.now() - mudouEm < ASSENTAR) { porNoPonto(); return; }
    posto = null; medida = tamanho(); levou = false;
    ponto = medirPonto();
    if (ponto.p !== curPage) { curPage = ponto.p; $('#lv-page').value = curPage; }
  });

  $('#lv-mode').addEventListener('click', () => {
    scrollMode = !scrollMode;
    $('#lv-mode').classList.toggle('active', scrollMode);
    $('#lv-mode').textContent = scrollMode ? 'Página única' : 'Modo rolagem';
    view.classList.toggle('scroll', scrollMode);
    if (scrollMode) {
      frame.style.display = 'none';
      buildStack();
      scrollToPage(curPage);
    } else {
      view.querySelector('.lv-stack')?.remove(); folhas = [];
      frame.style.display = '';
      if (temLivro()) setLivroSrc(frame, curBook, curPage);
    }
  });

  // ---------- modo leitura: tela cheia, rolagem contínua, letra ajustável ----------
  const casaView = { pai: view.parentNode, depois: view.nextSibling };
  let lendo = false;
  const lvbPg = () => {
    const inp = $('#lvb-pg');
    if (!view.classList.contains('lv-semlivro')) $('#lvb-titulo b').textContent = temLivro() ? LIVROS[curBook].nome : 'Livros'; // sem o livro no aparelho, quem escreve é o aviso (__livroAviso)
    pintarRegua();
    if (!temLivro()) { inp.value = ''; $('#lvb-tot').textContent = ''; return; }
    if (document.activeElement !== inp) inp.value = curPage;
    inp.max = LIVROS[curBook].paginas;
    $('#lvb-tot').textContent = `/ ${LIVROS[curBook].paginas}`;
  };
  const drawer = $('#lvdrawer');
  // no celular o painel cobre a tela inteira; da largura de um tablet pra cima, é uma coluna do lado do livro
  const telaCheia = () => innerWidth < 700;
  const moverDrawer = [document.querySelector('.p6 .lv-side')];
  const casas = moverDrawer.map((n) => ({ n, pai: n.parentNode, depois: n.nextSibling }));
  // abrir/fechar o painel muda a largura da página: mantém a página que estava sendo lida.
  // O painel monta e desmonta em cubos (livros/cubos.js); saindo da leitura, fecha sem efeito.
  const setDrawer = (on, animar = true) => {
    const p = curPage;
    drawer.classList.toggle('aberta', on);
    document.body.classList.toggle('gaveta', on);
    if (on) { document.body.classList.remove('lv-limpa'); if (!$('#lv-pane-estante').classList.contains('hide')) verEstante(); }
    if (animar) cubosGaveta(drawer, !on); else pararCubos(drawer);
    if (lendo) irPara(p);
  };
  const fecharDrawer = (animar = true) => { if (drawer.classList.contains('aberta')) setDrawer(false, animar); };
  // a gaveta estica: puxa a borda da esquerda (fica guardado no aparelho; dois toques volta ao normal)
  {
    const GW_KEY = 'cpr-lv-gaveta';
    const limite = (w) => Math.round(Math.max(280, Math.min(w, innerWidth * 0.9)));
    const aplicarGw = (w) => { if (w) document.documentElement.style.setProperty('--gw', `${limite(w)}px`); else document.documentElement.style.removeProperty('--gw'); };
    try { aplicarGw(+localStorage.getItem(GW_KEY) || 0); } catch { /* ok */ }
    const pega = el('div', 'lv-gw-pega');
    pega.setAttribute('role', 'separator'); pega.setAttribute('aria-orientation', 'vertical'); pega.setAttribute('aria-label', 'Largura do painel'); pega.tabIndex = 0;
    let p0 = null;
    pega.addEventListener('pointerdown', (e) => { pega.setPointerCapture(e.pointerId); p0 = curPage; e.preventDefault(); });
    pega.addEventListener('pointermove', (e) => { if (pega.hasPointerCapture(e.pointerId)) aplicarGw(innerWidth - e.clientX); });
    const fim = (e) => {
      if (!pega.hasPointerCapture(e.pointerId)) return;
      pega.releasePointerCapture(e.pointerId);
      try { localStorage.setItem(GW_KEY, String(limite(drawer.getBoundingClientRect().width))); } catch { /* ok */ }
      if (lendo && p0) irPara(p0);
    };
    pega.addEventListener('pointerup', fim);
    pega.addEventListener('pointercancel', fim);
    pega.addEventListener('dblclick', () => { aplicarGw(0); try { localStorage.removeItem(GW_KEY); } catch { /* ok */ } if (lendo) irPara(curPage); });
    pega.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault(); e.stopPropagation();
      const w = limite(drawer.getBoundingClientRect().width + (e.key === 'ArrowLeft' ? 20 : -20));
      aplicarGw(w); try { localStorage.setItem(GW_KEY, String(w)); } catch { /* ok */ }
    });
    drawer.append(pega);
  }
  function aplicarZoom() {
    view.style.setProperty('--lvz', lvz);
    try { localStorage.setItem('cpr-lv-zoom', String(lvz)); } catch { /* ok */ }
  }
  function entrarLeitura() {
    if (lendo) return;
    lendo = true;
    const p = curPage;
    if (!scrollMode) $('#lv-mode').click(); // no modo leitura a rolagem é contínua
    $('#lvreader').append(view);               // sai da ficha (que pode estar escalada) e cobre a tela
    for (const c of casas) drawer.insertBefore(c.n, $('#lvd-volta'));
    for (const b of document.querySelectorAll('.lvbar')) b.classList.remove('oculta');
    document.body.classList.remove('lv-limpa');
    view.classList.add('reading');
    document.body.classList.add('reading');
    aplicarZoom();
    curPage = p;
    lvbPg();
    irPara(p);
  }
  // espera o layout novo antes de rolar (senão a página lida pelo meio da tela fica errada)
  function irPara(p) {
    curPage = p;
    const vez = ++idas, ir = () => { if (vez !== idas) return; scrollToPage(p); curPage = p; lvbPg(); };
    requestAnimationFrame(() => requestAnimationFrame(ir));
    setTimeout(ir, 250);
  }
  function sairLeitura() {
    if (!lendo) return;
    lendo = false;
    const p = curPage;
    fecharDrawer(false);
    view.classList.remove('reading');
    document.body.classList.remove('reading');
    casaView.pai.insertBefore(view, casaView.depois);
    for (const c of casas.slice().reverse()) c.pai.insertBefore(c.n, c.depois && c.depois.parentNode === c.pai ? c.depois : null);
    irPara(p);
  }
  function mudarZoom(d) {
    largarZoom();
    const z = d > 0 ? ZOOMS.find((v) => v > lvz + 0.02) : ZOOMS.findLast((v) => v < lvz - 0.02);
    if (!z) return;
    if (!daZoom()) { lvz = z; aplicarZoom(); return; }
    pegarZoom(view.clientWidth / 2, view.clientHeight / 2); esticarZoom(z); largarZoom();
  }
  const noCelular = () => document.body.classList.contains('mob') || document.body.classList.contains('land')
    || window.innerWidth <= MOB_MAX
    || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 600);
  // abrir um livro vindo da busca, das páginas salvas ou do selo de um campo: no celular já abre em tela cheia
  const abrirLeitura = (b, p) => {
    if (lendo) { if (telaCheia()) fecharDrawer(); openBook(b, p); irPara(p); return; }
    openBook(b, p);
    if (noCelular()) entrarLeitura();
  };
  $('#lv-read').addEventListener('click', entrarLeitura);
  window.__livroAbrir = abrirLeitura; // a Criação rápida abre a página do livro no leitor
  $('#lvb-sair').addEventListener('click', sairLeitura);
  const passo = (d) => { if (!temLivro()) return; const p = Math.min(LIVROS[curBook].paginas, Math.max(1, curPage + d)); openBook(curBook, p); irPara(p); };
  $('#lvb-prev').addEventListener('click', () => passo(-1));
  $('#lvb-next').addEventListener('click', () => passo(1));
  $('#lvb-pg').addEventListener('change', () => { const v = parseInt($('#lvb-pg').value, 10); if (v) { $('#lvb-pg').blur(); passo(v - curPage); } });
  $('#lvb-pg').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#lvb-pg').blur(); });
  const gavetaAberta = () => drawer.classList.contains('aberta');
  $('#lvb-menu').addEventListener('click', () => setDrawer(!gavetaAberta()));
  for (const s of ['#lvd-x', '#lvd-volta']) $(s).addEventListener('click', () => fecharDrawer());
  window.__livroLer = (b) => abrirLeitura(b, b === curBook ? curPage : 1); // a estante (publico/livros_local.js) abre o livro
  window.__livroAtual = () => curBook;
  // a lupa da barra de cima abre o painel na busca, já com o cursor no campo (e fecha, se a busca já está aberta)
  $('#lvb-busca').addEventListener('click', () => {
    if (gavetaAberta() && !$('#lv-pane-search').classList.contains('hide')) { fecharDrawer(); return; }
    if (!gavetaAberta()) setDrawer(true);
    switchPane('search');
  });
  $('#lv-book').addEventListener('change', () => { if (lendo) irPara(1); });
  // tocar na página esconde/mostra a barra (mais espaço pra ler)
  view.addEventListener('click', () => { if (!lendo || performance.now() - largou < 350 || view.classList.contains('lv-semlivro') || drawer.classList.contains('aberta')) return; const s = getSelection(); if (s && !s.isCollapsed && view.contains(s.anchorNode)) return; alternarBarraLeitura(); }); // some e volta em cubos (livros/barra-cubos.js)
  // a aba Livros agora é sempre o modo leitura (celular e PC); sair da aba sai da leitura
  addEventListener('sk:trocando-pagina', (e) => { if (e.detail.pagina !== 5) sairLeitura(); });
  addEventListener('sk:pagina', (e) => { if (e.detail.pagina === 5) entrarLeitura(); });
  $('#lvb-app').addEventListener('click', () => openMenu(true));
  $('#lvb-menos').addEventListener('click', () => mudarZoom(-1));
  $('#lvb-mais').addEventListener('click', () => mudarZoom(1));
  view.addEventListener('scroll', () => { if (lendo) setTimeout(lvbPg, 160); });
  aoEsc(30, () => { if (!lendo || !drawer.classList.contains('aberta')) return false; fecharDrawer(); return true; });
  aplicarZoom();

  // trocar de livro na lista leva pros Livros; quando a lista muda sozinha (papel, livros da mesa chegando:
  // publico/livros_local.js manda o change com detail.semPagina), só troca o livro, sem tirar a pessoa de onde está
  $('#lv-book').addEventListener('change', (e) => openBook($('#lv-book').value, 1, !(e.detail && e.detail.semPagina)));
  $('#lv-prev').addEventListener('click', () => openBook(curBook, curPage - 1));
  $('#lv-next').addEventListener('click', () => openBook(curBook, curPage + 1));
  $('#lv-go').addEventListener('click', () => openBook(curBook, parseInt($('#lv-page').value, 10) || 1));
  $('#lv-page').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') openBook(curBook, parseInt(e.target.value, 10) || 1);
  });

  $('#lv-save').addEventListener('click', () => {
    if (!temLivro()) return;
    const p = Math.max(1, parseInt($('#lv-page').value, 10) || curPage);
    const ja = salvaEm(p);
    if (ja) { openModal(ja.id); return; } // a página já está salva: abre pra editar, em vez de salvar outra igual
    const m = { id: `m${Date.now()}`, book: curBook, page: p, title: `${LIVROS[curBook].nome} — pág. ${p}`, note: '', link: null, linkLabel: null };
    marks.push(m);
    persist();
    renderMarks();
    openModal(m.id);
  });

  // --- busca de texto nos livros (índice pré-gerado, carrega só quando precisa) ---
  const idxCache = {};
  addEventListener('livros-mudaram', (e) => {
    const d = e.detail || {};
    for (const k in idxCache) delete idxCache[k];
    const antes = curBook;
    if (d.abrir && LIVROS[d.abrir]) { if (d.abrir !== curBook) curPage = 1; curBook = d.abrir; } // o PDF que faltava volta na página salva
    if (naEstante(curBook)) fora = null;
    else if (!fora || curBook !== fora) curBook = daEstante()[0] || null;
    renderMarks();
    if (!curBook) { syncPageUi(); try { lvbPg(); } catch { /* leitor ainda não montado */ } if (window.__livroAviso) window.__livroAviso(null); return; }
    curPage = Math.min(Math.max(1, curPage), LIVROS[curBook].paginas);
    syncPageUi();
    try { lvbPg(); } catch { /* leitor ainda não montado */ }
    const mexeu = curBook !== antes || d.abrir || (d.ids || []).includes(curBook);
    // na rolagem, refaz a pilha de páginas se o livro mudou (ou se ainda não tinha: a estante estava vazia)
    if (scrollMode) { if (mexeu || d.inicio || !view.querySelector('.lv-stack')) { buildStack(); scrollToPage(curPage); } }
    else if (mexeu || d.inicio) setLivroSrc(frame, curBook, curPage);
    if (window.__livroAviso) window.__livroAviso(curBook);
  });
  function loadIdx(book) {
    if (idxCache[book]) return idxCache[book];
    if (window.__livroIdxLoad) return (idxCache[book] = window.__livroIdxLoad(book));
    idxCache[book] = new Promise((res) => {
      if (window.__LIVRO_IDX && window.__LIVRO_IDX[book]) return res(window.__LIVRO_IDX[book].p);
      const s = document.createElement('script');
      s.src = './livros/busca.js'; // índice de busca dos 3 livros num arquivo só
      s.onload = () => res((window.__LIVRO_IDX[book] || { p: [] }).p);
      s.onerror = () => res([]);
      document.head.append(s);
    });
    return idxCache[book];
  }

  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const FOLD = { a: 'aàáâãäAÀÁÂÃÄ', e: 'eèéêëEÈÉÊË', i: 'iìíîïIÌÍÎÏ', o: 'oòóôõöOÒÓÔÕÖ', u: 'uùúûüUÙÚÛÜ', c: 'cçCÇ', n: 'nñNÑ' };
  function termRegex(term) {
    const pat = term.split('').map(ch => {
      for (const k in FOLD) if (FOLD[k].includes(ch)) return `[${FOLD[k]}]`;
      return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    return new RegExp(pat, 'i');
  }

  const verEstante = () => { if (window.__livroEstante) window.__livroEstante(true); }; // true: agora com as capas
  function switchPane(which) {
    for (const k of ['saved', 'search', 'estante']) {
      $(`#lv-tab-${k}`).classList.toggle('active', k === which);
      $(`#lv-pane-${k}`).classList.toggle('hide', k !== which);
    }
    if (which === 'search') $('#lv-q').focus();
    if (which === 'estante') verEstante();
  }
  $('#lv-tab-estante').addEventListener('click', () => switchPane('estante'));
  $('#lv-tab-saved').addEventListener('click', () => switchPane('saved'));
  $('#lv-tab-search').addEventListener('click', () => switchPane('search'));

  // Procura enquanto a pessoa digita, um instante depois da última letra. Cada busca nova (ou o campo limpo) cancela a
  // anterior, então um resultado atrasado nunca entra por cima; e ela trabalha em fatias, pra digitação não travar.
  let vezBusca = 0, digitando = 0, avisoBusca = 0;
  const semAcento = new WeakMap(); // o texto das páginas de cada livro já preparado pra comparar
  function preparo(pages) { if (!semAcento.has(pages)) semAcento.set(pages, []); return semAcento.get(pages); }
  function pararBusca() { clearTimeout(digitando); clearTimeout(avisoBusca); return ++vezBusca; }
  async function runSearch() {
    const vez = pararBusca();
    const raw = $('#lv-q').value.trim();
    const box = $('#lv-results');
    const terms = norm(raw).split(/\s+/).filter(Boolean);
    // Mais de uma palavra: vale a frase inteira, com a última palavra podendo estar pela metade. Só se ela não existe em lugar
    // nenhum é que valem as páginas com todas as palavras soltas. As marcas e as setas seguem a mesma regra da lista.
    const frase = terms.length > 1 ? terms.join(' ') : '';
    if (!frase) buscar(terms);
    if (!terms.length) { box.replaceChildren(el('div', 'lv-empty', 'Digite uma palavra pra buscar.')); return; }
    const books = $('#lv-qall').checked ? daEstante() : (temLivro() ? [curBook] : []);
    avisoBusca = setTimeout(() => box.replaceChildren(el('div', 'lv-empty', 'Buscando…')), 250); // só quando demora: senão a lista piscaria a cada letra
    let fatia = performance.now();
    const inteiras = [], soltas = []; // [livro, páginas, número]
    for (const b of books) {
      const pages = await loadIdx(b);
      if (vez !== vezBusca) return;
      const prontos = preparo(pages);
      for (let i = 0; i < pages.length; i++) {
        if (performance.now() - fatia > 10) {
          await new Promise((ok) => setTimeout(ok));
          if (vez !== vezBusca) return;
          fatia = performance.now();
        }
        const t = (prontos[i] ??= norm(pages[i]));
        if (frase && t.includes(frase)) inteiras.push([b, pages, i]);
        else if (!inteiras.length && terms.every((x) => t.includes(x))) soltas.push([b, pages, i]);
      }
    }
    const semFrase = frase && !inteiras.length, achou = inteiras.length ? inteiras : soltas, total = achou.length;
    if (semFrase) { const longas = terms.filter((x) => x.length > 2); buscar(longas.length ? longas : terms, terms); } else if (frase) buscar([frase]);
    const frag = document.createDocumentFragment(), procura = termRegex(buscadas[0]);
    for (const [b, pages, i] of achou.slice(0, 60)) {
      const m = pages[i].match(procura);
      const at = m ? m.index : 0, len = m ? m[0].length : buscadas[0].length;
      const a = Math.max(0, at - 60), z = Math.min(pages[i].length, at + len + 100);
      const item = el('button', 'bres'); item.type = 'button';
      item.append(el('span', 'bp', String(i + 1)));
      const txt = el('div', 'bs-col'), snip = el('div', 'bs');
      if (books.length > 1) { const bl = el('div', 'bl'); bl.textContent = LIVROS[b].nome; txt.append(bl); }
      if (a > 0) snip.append('…');
      snip.append(document.createTextNode(pages[i].slice(a, at)));
      const achado = el('b'); achado.textContent = pages[i].slice(at, at + len); snip.append(achado); // texto do PDF: nunca vira HTML
      snip.append(document.createTextNode(pages[i].slice(at + len, z)));
      if (z < pages[i].length) snip.append('…');
      txt.append(snip); item.append(txt);
      item.setAttribute('aria-label', `Página ${i + 1}, ${LIVROS[b].nome}`);
      item.addEventListener('click', () => abrirLeitura(b, i + 1));
      frag.append(item);
    }
    clearTimeout(avisoBusca);
    contarAchados();
    box.innerHTML = '';
    if (!total) { const nada = el('div', 'lv-empty'); nada.textContent = `Nada encontrado pra “${raw}”.`; box.append(nada); return; }
    const conta = el('div', 'lv-conta'), limpa = el('button', 'lv-limpar', 'Limpar'); limpa.type = 'button';
    const quantas = el('span'); quantas.textContent = semFrase ? `“${raw}” não aparece inteiro. ${total} página${total > 1 ? 's têm' : ' tem'} todas as palavras` : `${total} página${total > 1 ? 's' : ''} com “${raw}”`;
    limpa.addEventListener('click', () => { $('#lv-q').value = ''; limparBusca(); $('#lv-q').focus(); });
    conta.append(quantas, limpa); box.append(conta);
    box.append(frag);
    if (total > 60) box.append(el('div', 'lv-empty', `Mais ${total - 60} resultados. Escreva mais uma palavra pra chegar mais perto.`));
    status.textContent = `Busca: ${total} resultado${total > 1 ? 's' : ''} pra “${raw}”`;
  }
  function limparBusca() { pararBusca(); buscar([]); $('#lv-results').replaceChildren(); }
  $('#lv-q').addEventListener('input', () => {
    if ($('#lv-q').value.trim().length < 2) { limparBusca(); return; } // apagou, ou só uma letra (acharia o livro todo; com Enter ela vale)
    pararBusca(); digitando = setTimeout(runSearch, 200);
  });
  $('#lv-qall').addEventListener('change', () => { if ($('#lv-q').value.trim()) runSearch(); });
  $('#lv-qgo').addEventListener('click', runSearch);
  $('#lv-q').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') runSearch();
  });

  // --- grupos das páginas salvas ---
  // Cada página pode estar num grupo (m.grupo = nome). Os grupos (nome e cor) ficam numa lista própria, junto das
  // páginas salvas, só no aparelho. Na lista: uma linha fininha por grupo (nome na cor dele, quantas) que abre e
  // fecha; o + quase transparente cria um grupo ali mesmo; segurar (ou botão direito) no nome renomeia, troca a cor
  // ou apaga; a página muda de grupo arrastando o card (no toque, segurando um instante). A cor sai de uma barra (matiz).
  const GRUPOS_KEY = LIVROS_KEY + '-grupos';
  let grupos = [];
  try { grupos = JSON.parse(localStorage.getItem(GRUPOS_KEY) || '[]'); if (!Array.isArray(grupos)) grupos = []; } catch { grupos = []; }
  const corDe = (h) => `hsl(${Math.round(h)} 72% 58%)`;
  const grupo = (nome) => grupos.find((g) => g.nome === nome);
  // página com grupo que não está na lista (backup antigo, outro aparelho): o grupo volta com uma cor
  for (const m of marks) if (m.grupo && !grupo(m.grupo)) grupos.push({ nome: m.grupo, h: (grupos.length * 67) % 360 });
  const guardarGrupos = () => { try { localStorage.setItem(GRUPOS_KEY, JSON.stringify(grupos)); scheduleSave(); } catch { /* cheio: fica na memória */ } };
  const abertos = new Set();
  let criando = false, menuDe = null;

  // a barra de cor: um trilho com as cores e um tracinho na escolhida; toca ou arrasta
  function barraCor(h, aoMudar) {
    const b = el('div', 'lv-cor');
    b.setAttribute('role', 'slider'); b.setAttribute('aria-label', 'Cor do grupo'); b.tabIndex = 0;
    b.setAttribute('aria-valuemin', '0'); b.setAttribute('aria-valuemax', '360');
    const marca = el('span', 'lv-cor-marca'); b.append(marca);
    const por = (v) => { h = ((v % 360) + 360) % 360; marca.style.left = `${(h / 360) * 100}%`; b.setAttribute('aria-valuenow', String(Math.round(h))); aoMudar(h); };
    const doPonto = (e) => { const r = b.getBoundingClientRect(); por(Math.max(0, Math.min(359, ((e.clientX - r.left) / r.width) * 360))); };
    b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); doPonto(e); e.preventDefault(); });
    b.addEventListener('pointermove', (e) => { if (b.hasPointerCapture(e.pointerId)) doPonto(e); });
    b.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { por(h + 12); e.preventDefault(); } else if (e.key === 'ArrowLeft') { por(h - 12); e.preventDefault(); } e.stopPropagation(); });
    marca.style.left = `${(h / 360) * 100}%`; b.setAttribute('aria-valuenow', String(Math.round(h)));
    return b;
  }
  // linha de criar grupo (na lista e na janela da página salva)
  function criador(aoCriar, aoCancelar) {
    let h = (grupos.length * 67 + 140) % 360;
    const box = el('div', 'lv-criar');
    const nome = el('input', 'lv-criar-nome'); nome.type = 'text'; nome.maxLength = 40; nome.placeholder = 'Nome do grupo'; nome.setAttribute('aria-label', 'Nome do grupo');
    nome.style.color = corDe(h);
    const rot = el('span', 'lv-criar-rot'); rot.textContent = 'Cor do grupo';
    const barra = barraCor(h, (v) => { h = v; nome.style.color = corDe(h); });
    const ok = el('button', 'lv-criar-ok'); ok.type = 'button'; ok.textContent = 'Criar';
    const nao = el('button', 'lv-criar-nao'); nao.type = 'button'; nao.textContent = 'Cancelar';
    const criar = () => {
      const n = nome.value.trim().slice(0, 40);
      if (!n) { nome.focus(); return; }
      if (!grupo(n)) { grupos.push({ nome: n, h: Math.round(h) }); guardarGrupos(); }
      aoCriar(n);
    };
    ok.addEventListener('click', criar);
    nao.addEventListener('click', aoCancelar);
    nome.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') criar(); if (e.key === 'Escape') aoCancelar(); });
    const bts = el('div', 'lv-criar-bts'); bts.append(ok, nao);
    box.append(nome, rot, barra, bts);
    setTimeout(() => nome.focus(), 30);
    return box;
  }
  // menu de um grupo: renomear, cor, apagar (apagar não apaga as páginas: vão pra "Outros")
  function menuGrupo(g) {
    const box = el('div', 'lv-gmenu');
    const ren = el('button', ''); ren.type = 'button'; ren.textContent = 'Renomear';
    ren.addEventListener('click', async () => {
      const novo = ((await pedirTexto('Novo nome do grupo', { sim: 'Renomear', valor: g.nome })) || '').trim().slice(0, 40);
      if (!novo || novo === g.nome) return;
      if (grupo(novo)) { status.textContent = `Já existe um grupo “${novo}”.`; return; }
      for (const m of marks) if (m.grupo === g.nome) m.grupo = novo;
      if (abertos.delete(g.nome)) abertos.add(novo);
      g.nome = novo; menuDe = null; guardarGrupos(); persist(); renderMarks();
    });
    const cor = el('div', 'lv-gmenu-cor'); const rc = el('span', ''); rc.textContent = 'Cor';
    cor.append(rc, barraCor(g.h, (h) => { g.h = Math.round(h); guardarGrupos(); const n = document.querySelector(`.lv-grupo[data-g="${CSS.escape(g.nome)}"] .lv-grupo-nome`); if (n) { n.style.color = corDe(h); n.parentNode.style.setProperty('--g', corDe(h)); } for (const c of document.querySelectorAll(`.bmark[data-g="${CSS.escape(g.nome)}"]`)) c.style.setProperty('--g', corDe(h)); }));
    const apa = el('button', 'lv-gmenu-apagar'); apa.type = 'button'; apa.textContent = 'Apagar grupo';
    apa.addEventListener('click', async () => {
      if (!(await confirmar(`Apagar o grupo “${g.nome}”? As páginas dele vão pra “Outros”.`))) return;
      for (const m of marks) if (m.grupo === g.nome) delete m.grupo;
      grupos = grupos.filter((x) => x !== g); menuDe = null; guardarGrupos(); persist(); renderMarks();
    });
    box.append(ren, cor, apa);
    return box;
  }
  // arrastar pra reorganizar. Página: de qualquer ponto do card (menos os botões), solta em cima de outra página
  // (fica antes ou depois dela, no grupo dela) ou no nome de um grupo (vai pro fim dele). Grupo: arrasta a linha do
  // nome e solta antes ou depois de outro. Mouse: arrasta ao mexer; toque: segura um instante e arrasta (passar o
  // dedo direto continua rolando a lista). No grupo, segurar sem mexer abre o menu dele.
  function arrastar(alca, { pode = () => true, alvoDe, soltar, segurou }) {
    let ini = null, ativo = false, alvo = null, lado = '', timer = null, guardou = false;
    const limpar = () => { if (alvo) alvo.classList.remove('alvo', 'antes', 'depois'); alvo = null; lado = ''; };
    const comecar = () => { ativo = true; alca.classList.add('arrastando'); if (navigator.vibrate) try { navigator.vibrate(15); } catch { /* ok */ } };
    const fim = (soltou) => {
      clearTimeout(timer); timer = null;
      const a = alvo, l = lado, foi = ativo;
      limpar(); alca.classList.remove('arrastando'); ativo = false;
      if (foi && soltou && a) soltar(a, l);
      else if (!foi && soltou && guardou && segurou) segurou();
      ini = null; guardou = false;
      if (foi) alca.dataset.arrastou = '1';
    };
    alca.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || !pode() || e.target.closest('button:not(.lv-grupo),a,input,select,textarea')) return;
      ini = { x: e.clientX, y: e.clientY, id: e.pointerId, toque: e.pointerType !== 'mouse' };
      delete alca.dataset.arrastou;
      if (ini.toque) timer = setTimeout(() => { if (ini) { guardou = true; try { alca.setPointerCapture(ini.id); } catch { /* ok */ } if (navigator.vibrate) try { navigator.vibrate(10); } catch { /* ok */ } } }, 380);
    });
    alca.addEventListener('pointermove', (e) => {
      if (!ini || e.pointerId !== ini.id) return;
      const longe = Math.hypot(e.clientX - ini.x, e.clientY - ini.y) > 6;
      if (!ativo) {
        if (ini.toque && !guardou) { if (longe) { clearTimeout(timer); ini = null; } return; } // mexeu antes de segurar: é rolagem
        if (!longe) return;
        comecar(); try { alca.setPointerCapture(e.pointerId); } catch { /* ok */ }
      }
      const sob = document.elementFromPoint(e.clientX, e.clientY);
      const novo = sob && alvoDe(sob);
      let nl = '';
      if (novo) { const r = novo.getBoundingClientRect(); nl = e.clientY < r.top + r.height / 2 ? 'antes' : 'depois'; }
      if (novo !== alvo || nl !== lado) { limpar(); alvo = novo; lado = nl; if (alvo) alvo.classList.add('alvo', lado); }
    });
    alca.addEventListener('pointerup', () => fim(true));
    alca.addEventListener('pointercancel', () => fim(false));
    alca.addEventListener('touchmove', (e) => { if (ativo || guardou) e.preventDefault(); }, { passive: false });
    alca.addEventListener('contextmenu', (e) => { if (ini && ini.toque) e.preventDefault(); });
  }
  function arrastavel(m, card) {
    arrastar(card, {
      alvoDe: (x) => { const c = x.closest('#lv-marks .bmark'); if (c && c !== card) return c; return x.closest('#lv-marks .lv-grupo'); },
      soltar: (a, lado) => {
        marks = marks.filter((x) => x !== m);
        if (a.classList.contains('bmark')) {
          const t = marks.find((x) => x.id === a.dataset.id);
          const n = t && t.grupo && grupo(t.grupo) ? t.grupo : '';
          if (n) m.grupo = n; else delete m.grupo;
          const k = t ? marks.indexOf(t) + (lado === 'depois' ? 1 : 0) : marks.length;
          marks.splice(k, 0, m);
        } else {
          const n = a.dataset.g || '';
          if (n) { m.grupo = n; abertos.add(n); } else delete m.grupo;
          marks.push(m);
        }
        persist(); renderMarks();
      },
    });
  }
  function cardMarca(m) {
      const item = el('div', 'bmark');
      item.dataset.id = m.id;
      const g = m.grupo && grupo(m.grupo);
      if (g) item.dataset.g = g.nome;
      if (grupos.length) item.style.setProperty('--g', g ? corDe(g.h) : 'var(--tx3)'); // a beirada continua a da tira do grupo
      // tocar na linha abre a página; é um div (e não um botão) porque a linha inteira também arrasta
      const linha = el('div', 'bm-linha'); linha.tabIndex = 0; linha.setAttribute('role', 'button');
      const num = el('span', 'bm-n'); num.textContent = String(m.page); linha.append(num);
      const bt = el('div', 'bt'); bt.textContent = !m.title || m.title === `${LIVROS[m.book] ? LIVROS[m.book].nome : m.book} — pág. ${m.page}` ? `Página ${m.page}` : m.title; linha.append(bt); // o nome do livro já vem embaixo
      const bi = el('div', 'bi'); bi.textContent = m.note || (LIVROS[m.book] ? LIVROS[m.book].nome : m.book); linha.append(bi);
      linha.setAttribute('aria-label', `Abrir a página ${m.page}, ${bt.textContent}`);
      const abrir = () => { if (item.dataset.arrastou) { delete item.dataset.arrastou; return; } abrirLeitura(m.book, m.page); };
      linha.addEventListener('click', abrir);
      linha.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); } });
      // Editar e Excluir ficam atrás dos três pontinhos
      const btns = el('div', 'bbtns'); btns.hidden = true;
      const pts = el('button', 'bm-pts'); pts.type = 'button'; pts.title = 'Editar ou excluir'; pts.setAttribute('aria-label', pts.title); pts.setAttribute('aria-expanded', 'false');
      pts.addEventListener('click', () => { btns.hidden = !btns.hidden; pts.setAttribute('aria-expanded', String(!btns.hidden)); });
      const vinc = el('button', 'bm-link', '<i class="ic ic-vincular" aria-hidden="true"></i>'); vinc.type = 'button';
      vinc.title = m.link ? `Vinculado a “${m.linkLabel || m.link}” — toque pra trocar o campo` : 'Vincular a um campo da ficha';
      vinc.setAttribute('aria-label', vinc.title);
      if (m.link) item.classList.add('ligado');
      vinc.addEventListener('click', () => startLinkMode(m.id));
      const editar = el('button', '', 'Editar'); editar.type = 'button';
      editar.addEventListener('click', () => openModal(m.id));
      const del = el('button', 'danger', 'Excluir'); del.type = 'button';
      del.addEventListener('click', async () => {
        if (!(await confirmar(`Excluir a marcação “${m.title}”?`))) return;
        marks = marks.filter(x => x.id !== m.id);
        persist();
        renderMarks();
      });
      btns.append(editar, del);
      item.append(linha, vinc, pts, btns);
      arrastavel(m, item);
      return item;
  }
  function linhaGrupo(nome, n) {
    const g = nome ? grupo(nome) : null;
    const aberto = abertos.has(nome);
    const cab = el('button', 'lv-grupo'); cab.type = 'button';
    cab.dataset.g = nome;
    cab.setAttribute('aria-expanded', aberto ? 'true' : 'false');
    const nm = el('span', 'lv-grupo-nome'); nm.textContent = nome || 'Outros';
    if (g) nm.style.color = corDe(g.h);
    const ct = el('span', 'lv-grupo-n'); ct.textContent = String(n);
    cab.style.setProperty('--g', g ? corDe(g.h) : 'var(--tx3)');
    cab.append(el('span', 'lv-grupo-seta'), nm, ct);
    if (g) cab.append(el('span', 'lv-grupo-pts')); // o mesmo menu de segurar (ou do botão direito), à vista
    cab.addEventListener('click', (e) => { if (g && !cab.dataset.arrastou && !cab.dataset.segurou && e.target.closest('.lv-grupo-pts')) { menuDe = menuDe === g.nome ? null : g.nome; renderMarks(); return; } if (cab.dataset.arrastou || cab.dataset.segurou) { delete cab.dataset.arrastou; delete cab.dataset.segurou; return; } if (abertos.has(nome)) abertos.delete(nome); else abertos.add(nome); renderMarks(); });
    if (g) {
      const abrirMenu = () => { cab.dataset.segurou = '1'; menuDe = menuDe === g.nome ? null : g.nome; renderMarks(); };
      cab.addEventListener('contextmenu', (e) => { e.preventDefault(); if (e.pointerType !== 'touch' && e.pointerType !== 'pen') abrirMenu(); }); // no toque, o menu é segurar sem mexer
      arrastar(cab, {
        alvoDe: (x) => { const l = x.closest('#lv-marks .lv-grupo'); return l && l !== cab && l.dataset.g ? l : null; },
        soltar: (a, lado) => {
          const t = grupo(a.dataset.g); if (!t) return;
          grupos = grupos.filter((x) => x !== g);
          grupos.splice(grupos.indexOf(t) + (lado === 'depois' ? 1 : 0), 0, g);
          guardarGrupos(); renderMarks();
        },
        segurou: abrirMenu,
      });
    }
    return cab;
  }
  // no PC a barra da leitura cabe no meio da barra de cima; em janela estreita, ou com botões bem grandes, fica embaixo
  function umaBarra() {
    const zb = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zb')) || 1.25;
    document.documentElement.classList.toggle('lv-uma', innerHeight >= 500 && innerWidth >= Math.max(700, 800 * zb)); // celular deitado tem menos de 500 de altura
    document.documentElement.classList.toggle('lv-larga', innerWidth >= 980 * zb); // cabe o nome da conta ao lado dela
  }
  addEventListener('resize', umaBarra); addEventListener('sk-botoes', umaBarra); umaBarra();
  // ---- a régua da leitura: onde você está no livro e onde estão as páginas salvas, na cor do grupo ----
  const salvaEm = (p) => marks.find((m) => m.book === curBook && m.page === p);
  function pintarRegua() {
    const r = $('#lvregua'), n = temLivro() ? LIVROS[curBook].paginas : 0;
    r.style.setProperty('--p', n ? `${(curPage / n) * 100}%` : '0');
    r.replaceChildren(...marks.filter((m) => n && m.book === curBook).map((m) => {
      const i = el('i'), g = m.grupo && grupo(m.grupo);
      if (g) i.style.background = corDe(g.h);
      i.style.left = `${((m.page - 0.5) / n) * 100}%`;
      return i;
    }));
    const ja = !!salvaEm(curPage);
    for (const [s, txt] of [['#lv-save', ja ? `Editar a página ${curPage}, já salva` : `Salvar página ${curPage}`], ['#lvb-salvar', ja ? 'Salva' : 'Salvar']]) {
      const b = $(s); b.classList.toggle('active', !ja); b.disabled = !temLivro(); b.querySelector('span').textContent = txt;
    }
    $('#lvb-salvar').setAttribute('aria-label', ja ? `Editar a página ${curPage}, já salva` : `Salvar a página ${curPage}`);
    $('#lvd-volta span').textContent = view.classList.contains('lv-semlivro') || !temLivro() ? 'Voltar' : `Voltar pra página ${curPage}`;
  }
  $('#lvb-salvar').addEventListener('click', () => $('#lv-save').click());

  function renderMarks() {
    // página salva de um livro que saiu do aparelho: o nome sai do título de fábrica, pra ela abrir o aviso daquele livro
    for (const m of marks) if (!LIVROS[m.book]) LIVROS[m.book] = { nome: (/^(.+) — pág\. \d+$/.exec(m.title || '') || [])[1] || 'Livro fora do aparelho', paginas: Math.max(...marks.filter((x) => x.book === m.book).map((x) => x.page)), dim: [612, 792], local: false };
    pintarRegua();
    const list = $('#lv-marks');
    list.innerHTML = '';
    const mais = el('button', 'lv-grupo-mais'); mais.type = 'button'; mais.textContent = 'Novo grupo';
    mais.addEventListener('click', () => { criando = true; renderMarks(); });
    const fimDaLista = () => list.append(criando ? criador((n) => { criando = false; abertos.add(n); renderMarks(); }, () => { criando = false; renderMarks(); }) : mais);
    if (!marks.length && !grupos.length) {
      list.append(el('div', 'lv-empty', '<b>Nenhuma página salva</b>Vá até uma página importante e toque em Salvar página. Ela fica guardada aqui.'));
      fimDaLista();
      renderBadges();
      return;
    }
    if (!grupos.length) {
      for (const m of marks) list.append(cardMarca(m));
      fimDaLista();
      renderBadges();
      return;
    }
    const nomes = [...grupos.map((g) => g.nome), '']; // "Outros" fica sempre, mesmo vazio (dá pra soltar página nele)
    for (const nome of nomes) {
      const doGrupo = marks.filter((m) => (m.grupo && grupo(m.grupo) ? m.grupo : '') === nome);
      list.append(linhaGrupo(nome, doGrupo.length));
      if (nome && menuDe === nome) list.append(menuGrupo(grupo(nome)));
      if (abertos.has(nome)) for (const m of doGrupo) list.append(cardMarca(m));
    }
    fimDaLista();
    renderBadges();
  }

  // --- selos nos campos vinculados da ficha ---
  const bookSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zm0 0a2 2 0 0 0 2 2h13"/></svg>';

  function renderBadges() {
    document.querySelectorAll('.bkbadge').forEach(b => b.remove());
    document.querySelectorAll('.tem-selo').forEach(h => h.classList.remove('tem-selo'));
    for (const m of marks) {
      if (!m.link) continue;
      const inp = document.querySelector(`[data-f="${CSS.escape(m.link)}"]`);
      if (!inp) continue;
      const host = inp.closest('[data-label]'); // a caixa do campo na ficha (qualquer sistema)
      if (!host) continue;
      const b = el('button', 'bkbadge');
      b.type = 'button';
      b.title = `${m.title} — 1 clique abre a página · 2 cliques editam`;
      b.innerHTML = bookSvg;
      wireBadge(b, m);
      host.append(b);
      host.classList.add('tem-selo');
    }
  }

  function wireBadge(b, m) {
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (clickTimer) { // segundo clique = duplo → edita a marcação
        clearTimeout(clickTimer);
        clickTimer = null;
        openModal(m.id);
        return;
      }
      clickTimer = setTimeout(() => { clickTimer = null; abrirLeitura(m.book, m.page); }, 280); // clique único → abre a página do livro
    });
  }

  // --- modo vincular: o próximo clique num campo da ficha recebe o selo ---
  function startLinkMode(id) {
    showPage(0); // o campo fica na ficha: sai do leitor e vai pra página do personagem
    linkModeFor = id;
    $('#linkbar').classList.add('open');
  }
  function stopLinkMode() {
    linkModeFor = null;
    $('#linkbar').classList.remove('open');
  }
  document.addEventListener('click', (e) => {
    if (!linkModeFor) return;
    const host = e.target.closest('[data-label]');
    if (!host || !host.closest('.sheet')) return; // cliques fora da ficha (menu, abas…) passam normal
    e.preventDefault();
    e.stopPropagation();
    const inp = host.querySelector('[data-f]');
    if (!inp) return;
    const m = marks.find(x => x.id === linkModeFor);
    if (m) {
      m.link = inp.dataset.f;
      m.linkLabel = host.dataset.label || inp.dataset.f;
      persist();
      renderMarks();
      status.textContent = `Página vinculada a “${m.linkLabel}” — 1 clique no selo abre o livro · 2 cliques editam`;
    }
    stopLinkMode();
  }, true);
  aoEsc(70, () => { if (!linkModeFor) return false; stopLinkMode(); return true; });
  $('#linkbar-x').addEventListener('click', (e) => { e.stopPropagation(); stopLinkMode(); });

  // --- janela da página salva: a própria página do livro de fundo, número e título por cima, o grupo e a nota ---
  let grupoEscolhido = '';
  function pintarFoto() {
    const book = $('#bk-book').value, p = Math.max(1, parseInt($('#bk-page').value, 10) || 1);
    $('#bk-num').textContent = String(p);
    $('#bk-livro').textContent = LIVROS[book] ? LIVROS[book].nome : '';
    const img = $('#bk-img');
    img.removeAttribute('src');
    if (LIVROS[book]) setLivroSrc(img, book, p);
  }
  { const img = $('#bk-img'); img.addEventListener('load', () => img.classList.add('ok')); img.addEventListener('error', () => img.classList.remove('ok')); }
  // o título que ainda é o de fábrica ("Livro — pág. N") acompanha o livro e a página; escreveu outro, fica o seu
  let tituloAuto = false;
  const tituloPadrao = () => { const bk = $('#bk-book').value; return `${LIVROS[bk] ? LIVROS[bk].nome : bk} — pág. ${Math.max(1, parseInt($('#bk-page').value, 10) || 1)}`; };
  const mudouPagina = () => { if (tituloAuto) $('#bk-title').value = tituloPadrao(); pintarFoto(); };
  $('#bk-book').addEventListener('change', mudouPagina);
  $('#bk-page').addEventListener('input', mudouPagina);
  $('#bk-title').addEventListener('input', () => { tituloAuto = false; });
  function pintarGrupos() {
    const box = $('#bk-grupos'); box.replaceChildren();
    const q = $('#bk-busca-txt').hidden ? '' : $('#bk-busca-txt').value.trim().toLowerCase();
    const opc = (nome, cor) => {
      const b = el('button', 'bk-g'); b.type = 'button';
      b.textContent = nome || 'Outros';
      if (cor) b.style.setProperty('--g', cor);
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', grupoEscolhido === nome ? 'true' : 'false');
      b.addEventListener('click', () => { grupoEscolhido = nome; pintarGrupos(); });
      box.append(b);
    };
    if (!q) opc('', '');
    for (const g of grupos) if (!q || g.nome.toLowerCase().includes(q)) opc(g.nome, corDe(g.h));
    const mais = el('button', 'bk-g bk-g-mais'); mais.type = 'button'; mais.textContent = '+'; mais.setAttribute('aria-label', 'Criar grupo');
    mais.addEventListener('click', () => {
      const c = criador((n) => { grupoEscolhido = n; c.remove(); pintarGrupos(); }, () => c.remove());
      box.parentNode.insertBefore(c, box.nextSibling.nextSibling);
    });
    box.append(mais);
    trilho();
    const sel = box.querySelector('[aria-checked=true]'); if (sel) sel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function trilho() {
    const box = $('#bk-grupos'), t = $('#bk-trilho');
    const w = box.scrollWidth, v = box.clientWidth;
    t.parentNode.hidden = w <= v + 2;
    t.style.width = `${Math.max(12, (v / w) * 100)}%`;
    t.style.left = `${w > v ? (box.scrollLeft / w) * 100 : 0}%`;
  }
  $('#bk-grupos').addEventListener('scroll', trilho, { passive: true });
  $('#bk-busca').addEventListener('click', () => {
    const i = $('#bk-busca-txt'); i.hidden = !i.hidden; $('#bk-busca').setAttribute('aria-expanded', String(!i.hidden));
    if (!i.hidden) { i.value = ''; i.focus(); }
    pintarGrupos();
  });
  $('#bk-busca-txt').addEventListener('input', pintarGrupos);
  $('#bk-busca-txt').addEventListener('keydown', (e) => e.stopPropagation());
  function pintarVinculo(m) {
    $('#bk-vinc-txt').textContent = m.link ? (m.linkLabel || m.link) : 'Vincular';
    $('#bk-vinc').title = m.link ? 'Trocar o campo da ficha' : 'Vincular a um campo da ficha';
    $('#bk-unlink').hidden = !m.link;
    $('#bk-linkinfo').textContent = m.link ? `Vinculado a “${m.linkLabel || m.link}” na ficha.` : '';
  }
  function openModal(id) {
    const m = marks.find(x => x.id === id);
    if (!m) return;
    editing = id;
    $('#bk-title').value = m.title || '';
    opcoesLivros($('#bk-book'), m.book);
    $('#bk-book').value = m.book;
    $('#bk-page').value = m.page;
    $('#bk-note').value = m.note || '';
    tituloAuto = !m.title || /^.+ — pág\. \d+$/.test(m.title) && m.title === tituloPadrao();
    grupoEscolhido = m.grupo && grupo(m.grupo) ? m.grupo : '';
    $('#bk-busca-txt').hidden = true; $('#bk-busca').setAttribute('aria-expanded', 'false');
    for (const c of document.querySelectorAll('#bkmodal .lv-criar')) c.remove();
    pintarVinculo(m);
    pintarFoto();
    $('#bkmodal').classList.add('open');
    pintarGrupos();
  }
  function closeModal() { editing = null; $('#bkmodal').classList.remove('open'); }
  function salvarModal() {
    const m = marks.find(x => x.id === editing);
    if (!m) return null;
    m.title = $('#bk-title').value.trim();
    m.book = $('#bk-book').value;
    m.page = Math.max(1, parseInt($('#bk-page').value, 10) || 1);
    m.note = $('#bk-note').value;
    if (grupoEscolhido && grupo(grupoEscolhido)) { m.grupo = grupoEscolhido; abertos.add(grupoEscolhido); } else delete m.grupo;
    persist();
    renderMarks();
    return m;
  }
  $('#bk-save').addEventListener('click', () => { salvarModal(); closeModal(); });
  $('#bk-vinc').addEventListener('click', () => { const m = salvarModal(); closeModal(); if (m) startLinkMode(m.id); });
  $('#bk-unlink').addEventListener('click', () => {
    const m = marks.find(x => x.id === editing);
    if (m) { m.link = null; m.linkLabel = null; persist(); renderMarks(); pintarVinculo(m); }
  });
  $('#bk-del').addEventListener('click', async () => {
    const m = marks.find(x => x.id === editing);
    if (m && (await confirmar(`Excluir a marcação “${m.title}”?`))) {
      marks = marks.filter(x => x.id !== m.id);
      persist();
      renderMarks();
      closeModal();
    }
  });
  $('#bk-close').addEventListener('click', closeModal);
  $('#bkmodal').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeModal(); });
  $('#bkmodal').addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  aoEsc(80, () => { if (!$('#bkmodal').classList.contains('open')) return false; closeModal(); return true; });

  window.__livrosData = () => marks;
  window.__renderBadges = renderBadges;
  renderMarks();
}

setupLivros();

