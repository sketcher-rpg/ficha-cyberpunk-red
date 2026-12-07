/* ================= abrir e fechar as seções do menu ☰ (RPG, Páginas, Comunidade, Ficha) =================
   dobrar(cab, corpo, fechar, animar) troca o estado na hora (classe e aria do cabeçalho) e, com animar, faz o
   glitch só durante a troca:
   - abrindo: o cabeçalho pisca, o corpo "carrega" aos trancos (altura em degraus, tremido, com uma linha de
     varredura na borda de baixo) e cada item entra tremendo, com o nome se decifrando de símbolos até o texto;
   - fechando: os nomes viram símbolos, os itens saem tremendo pro lado e o corpo desaba aos trancos.
   Sem animação no celular deitado (as seções ficam sempre abertas) e pra quem pede menos movimento.
   O texto mexido é sempre o mesmo nó: no fim (ou se a pessoa clicar de novo no meio) ele volta ao original. */
const DOBRA_SIMB = '01<>/\\|[]{}#%&$*+=_?!^~';
const DOBRA_ABRE = 420, DOBRA_FECHA = 300;
const dobraSimbolo = () => DOBRA_SIMB[Math.floor(Math.random() * DOBRA_SIMB.length)];

// os textos que se embaralham: nomes dos itens e do cabeçalho (os contadores e ícones ficam quietos)
function dobraTextos(cab, corpo) {
  const out = [];
  const pegar = (raiz, i) => {
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.textContent.trim() || n.parentElement.closest('.cm-n, .chev, .gl-fx, [aria-hidden="true"]')) continue;
      out.push({ n, t: n.textContent, i });
    }
  };
  pegar(cab, -1);
  [...corpo.querySelectorAll(':scope > .m-item')].filter((it) => !it.hidden).forEach((it, i) => pegar(it, i));
  return out;
}
function dobraRestaurar(corpo) {
  cancelAnimationFrame(corpo._dobraR);
  (corpo._dobraTx || []).forEach((x) => { if (x.n.textContent !== x.t) x.n.textContent = x.t; });
  corpo._dobraTx = null;
}
// abrindo: cada nome se decifra da esquerda pra direita (um atrás do outro); fechando: as letras viram símbolos
function dobraEmbaralhar(cab, corpo, abrindo) {
  const tx = corpo._dobraTx = dobraTextos(cab, corpo);
  const ini = performance.now();
  let ultimo = 0;
  const passo = (agora) => {
    if (corpo._dobraTx !== tx) return;
    if (agora - ultimo < 40) { corpo._dobraR = requestAnimationFrame(passo); return; } // trancos, não liso
    ultimo = agora;
    let falta = false;
    for (const x of tx) {
      const atraso = x.i < 0 ? 0 : (abrindo ? 60 + x.i * 45 : x.i * 20);
      const dur = x.i < 0 ? 200 : (abrindo ? 300 : 200);
      const p = Math.min(1, Math.max(0, (agora - ini - atraso) / dur));
      if (abrindo ? p < 1 : true) falta = true;
      const len = x.t.length;
      let s = '';
      for (let k = 0; k < len; k++) {
        const c = x.t[k];
        if (c === ' ') { s += c; continue; }
        const certo = abrindo ? k < Math.floor(p * len) : (x.i < 0 ? p >= 1 || Math.random() > p : Math.random() > p);
        s += certo ? c : dobraSimbolo();
      }
      if (x.i < 0 && !abrindo && p >= 1) s = x.t; // o cabeçalho continua com o nome
      x.n.textContent = s;
    }
    if (falta && agora - ini < (abrindo ? 1400 : DOBRA_FECHA)) corpo._dobraR = requestAnimationFrame(passo);
    else if (abrindo) dobraRestaurar(corpo);
  };
  corpo._dobraR = requestAnimationFrame(passo);
}

function dobrar(cab, corpo, fechar, animar = true) {
  cab.classList.toggle('closed', fechar);
  cab.setAttribute('aria-expanded', String(!fechar));
  clearTimeout(corpo._dobraT);
  dobraRestaurar(corpo);
  corpo.classList.remove('fx-abre', 'fx-fecha');
  cab.classList.remove('fx-cab');
  const mexer = animar && !!cab.getClientRects().length && !document.body.classList.contains('land')
    && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!fechar) {
    corpo.classList.remove('closed');
    if (!mexer) return;
    const itens = [...corpo.querySelectorAll(':scope > .m-item')].filter((it) => !it.hidden);
    itens.forEach((it, i) => it.style.setProperty('--i', i));
    corpo.style.setProperty('--fh', corpo.offsetHeight + 'px'); // a altura aberta (com a borda)
    void cab.offsetWidth; // recomeça a piscada se clicar de novo no meio
    corpo.classList.add('fx-abre'); cab.classList.add('fx-cab');
    dobraEmbaralhar(cab, corpo, true);
    corpo._dobraT = setTimeout(() => { corpo.classList.remove('fx-abre'); cab.classList.remove('fx-cab'); dobraRestaurar(corpo); },
      Math.max(DOBRA_ABRE, 60 + itens.length * 45 + 320));
  } else {
    if (!mexer) { corpo.classList.add('closed'); return; }
    [...corpo.querySelectorAll(':scope > .m-item')].filter((it) => !it.hidden).forEach((it, i) => it.style.setProperty('--i', i));
    corpo.style.setProperty('--fh', corpo.offsetHeight + 'px');
    void cab.offsetWidth;
    corpo.classList.add('fx-fecha'); cab.classList.add('fx-cab');
    dobraEmbaralhar(cab, corpo, false);
    corpo._dobraT = setTimeout(() => { corpo.classList.remove('fx-fecha'); cab.classList.remove('fx-cab'); dobraRestaurar(corpo); corpo.classList.add('closed'); }, DOBRA_FECHA);
  }
}
