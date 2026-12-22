// Firebase sob demanda, a parte que não precisa estar no <head> (a outra é scripts/cabeca/firebase.js).
(function () {
  // Entrar com Google antes de o Firebase chegar: carrega e entra. A janela do Google precisa nascer perto do
  // toque (senão o navegador bloqueia); se a carga demorou, pede um toque de novo. Já tinha login salvo: só recarrega.
  const provisorio = window.__cmLogin = function () {
    const t0 = Date.now();
    return window.__fbCarregar().then((a) => {
      if (!a) return;
      if (window.__cmConta) { location.reload(); return; }
      if (window.__cmLogin === provisorio) return;
      if (Date.now() - t0 < 1000) return window.__cmLogin();
      return window.confirmar('Tudo pronto pra entrar com o Google.', 'Entrar').then((ok) => { if (ok) return window.__cmLogin(); });
    });
  };
  provisorio.provisorio = true; // o fb.js tira ele se o Firebase não vier (sem botões de entrar)

  // quem aperta (ou chega pelo teclado) num botão de entrar já começa a baixar, antes do clique terminar. Passar o
  // mouse não conta: a caixa de entrar aparece debaixo do mouse ao escolher Mestre/Player e baixaria pra todo mundo.
  const ENTRAR = '.ini-google, .ini-conta button, .cm-login-bts button, #cm-conta-painel button, #sk-conta-email';
  ['pointerdown', 'focusin'].forEach((ev) => addEventListener(ev, (e) => {
    if (!window.__fbPedido() && e.target && e.target.closest && e.target.closest(ENTRAR)) window.__fbCarregar();
  }, true));

  // login guardado pelo próprio Firebase neste navegador (IndexedDB dele): quem entrou antes de existir o
  // sk-conta-vista. Só abre o banco se ele já existe (abrir um que não existe criaria um vazio e atrapalharia o Firebase).
  async function loginGuardado() {
    try {
      if (!window.indexedDB || !indexedDB.databases) return false;
      const l = await indexedDB.databases();
      if (!l.some((d) => d.name === 'firebaseLocalStorageDb')) return false;
      return await new Promise((ok) => {
        const r = indexedDB.open('firebaseLocalStorageDb');
        r.onupgradeneeded = () => { try { r.transaction.abort(); } catch { /* ok */ } ok(false); };
        r.onerror = r.onblocked = () => ok(false);
        r.onsuccess = () => {
          const db = r.result;
          try {
            if (!db.objectStoreNames.contains('firebaseLocalStorage')) { db.close(); ok(false); return; }
            const q = db.transaction('firebaseLocalStorage', 'readonly').objectStore('firebaseLocalStorage').getAllKeys();
            q.onsuccess = () => { db.close(); ok(q.result.some((k) => String(k).startsWith('firebase:authUser:'))); };
            q.onerror = () => { db.close(); ok(false); };
          } catch { try { db.close(); } catch { /* ok */ } ok(false); }
        };
      });
    } catch { return false; }
  }
  // a cabeça não decidiu (sem conta lembrada): confere o login guardado; achou, carrega
  if (!window.__fbPedido()) loginGuardado().then((tem) => { if (tem) window.__fbCarregar(); window.__fbDecidir(tem); });
})();
// ---------- atalhos de DOM usados por todo o script principal ----------
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};
// ícone do artista (src/icones/<nome>.svg); decorativo: o texto ou o aria-label do botão diz o que é
const icone = (nome, extra = '') => {
  const i = document.createElement('i');
  i.className = `ic ic-${nome}${extra ? ' ' + extra : ''}`;
  i.setAttribute('aria-hidden', 'true');
  return i;
};
window.icone = icone;

// ---------- HTML que veio de fora (backup, arquivo do Drive): só o que o editor das anotações escreve ----------
// Monta num documento à parte (nada roda nem carrega lá) e devolve só tags e atributos de texto. Tag desconhecida vira
// o texto dela; script, estilo, imagem, iframe, svg e companhia somem inteiros. Usado ao carregar e ao mostrar as anotações.
const HTML_TAGS_OK = new Set(['DIV', 'P', 'BR', 'B', 'I', 'U', 'S', 'STRIKE', 'STRONG', 'EM', 'SPAN', 'FONT', 'UL', 'OL', 'LI',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'CODE', 'SUB', 'SUP', 'HR', 'SMALL', 'MARK', 'A',
  'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH']);
const HTML_TAGS_FORA = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'FRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'TEMPLATE', 'NOSCRIPT',
  'IMG', 'VIDEO', 'AUDIO', 'SOURCE', 'PICTURE', 'LINK', 'META', 'BASE', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'CANVAS']);
const HTML_ATRS_OK = new Set(['style', 'color', 'face', 'size', 'align', 'dir', 'title', 'class', 'colspan', 'rowspan']);
function limparHtml(html) {
  if (!html || typeof html !== 'string') return '';
  if (!/[<&]/.test(html)) return html;
  const doc = document.implementation.createHTMLDocument('');
  const caixa = doc.createElement('div');
  caixa.innerHTML = html; // documento sem janela: nada executa nem baixa
  (function limpar(no) {
    for (const f of [...no.childNodes]) {
      if (f.nodeType === 3) continue;
      if (f.nodeType !== 1) { f.remove(); continue; }
      if (HTML_TAGS_FORA.has(f.tagName)) { f.remove(); continue; }
      limpar(f);
      if (!HTML_TAGS_OK.has(f.tagName)) { f.replaceWith(...f.childNodes); continue; }
      for (const a of [...f.attributes]) {
        const n = a.name.toLowerCase(), v = a.value;
        if (n === 'href' && f.tagName === 'A' && /^(https?:|mailto:)/i.test(v.trim())) continue;
        if (!HTML_ATRS_OK.has(n) || (n === 'style' && /url\s*\(|expression|javascript:|@import|behavior/i.test(v))) f.removeAttribute(a.name);
      }
      if (f.tagName === 'A') { f.setAttribute('target', '_blank'); f.setAttribute('rel', 'noopener noreferrer'); }
    }
  })(caixa);
  return caixa.innerHTML;
}
window.limparHtml = limparHtml;
// imagem guardada (retrato, anotações, quadro): só as que já vêm dentro do arquivo (data:), nunca um endereço de fora
const imagemDentro = (s) => typeof s === 'string' && /^data:image\/(png|jpe?g|webp|gif|avif|bmp);base64,[a-z0-9+/=\s]+$/i.test(s);
/* ================= sistemas de RPG =================
   O Sketcher roda um sistema por vez, escolhido antes de a página carregar (ver cabeca/sistema.js) e
   anotado em <html data-sistema="…">. Trocar de sistema recarrega a página: cada um começa limpo.
   Cada sistema diz o nome, uma prévia bem curta, os nomes das páginas da
   ficha (até 3: são as abas 1–3; Anotações, História e Livros vêm depois, iguais pra todos) e quais
   ferramentas da Comunidade valem pra ele. O conteúdo próprio (páginas, campos, regras) mora em
   src/sistemas/<id>/, e a ficha se registra com registrarFicha (ver nucleo/ficha.js). O card dele na tela inicial
   (ícone, nome e o subtítulo) fica em CARDS_INICIO, em nucleo/escolha-rpg.js, com o mesmo id. */
const SISTEMAS = {
  cpr: {
    id: 'cpr',
    nome: 'Cyberpunk RED',
    previa: 'Night City, 2045: edgerunners cheios de cromo sobrevivendo entre gangues e corporações.',
    paginas: ['Personagem', 'Equipamento', 'Cyberware'], // desenho do PDF oficial
    // livros que a ficha já conhece (o PDF é reconhecido pelo número de páginas e as marcações continuam valendo)
    livros: {
      regras: { nome: 'CEMK — Livro de Regras', paginas: 71, dim: [992, 1404] },
      jacket: { nome: 'CEMK — The Jacket', paginas: 62, dim: [992, 1404] },
      red: { nome: 'Cyberpunk RED — Livro Básico', paginas: 458, dim: [1005, 1305] },
    },
    // ferramentas da Comunidade que dependem das regras do CPR: ataque com PV/armadura, fichas de
    // demonstração e a cidade de exemplo (Night City)
    recursos: { ataque: true, demonstracao: true, exemplo: true },
  },
};
const SISTEMA = SISTEMAS[document.documentElement.getAttribute('data-sistema')] || SISTEMAS.cpr;

// chave no navegador dos dados de um sistema: o Cyberpunk RED mantém as chaves de antes do Sketcher
// (nada é migrado, nada se perde); os outros sistemas ganham as suas.
const CHAVES_CPR = { ficha: 'cpr-ficha-v1', notas: 'cpr-notas-v2', quadro: 'cpr-quadro-v2', livros: 'cpr-livros-v1' };
function chaveDe(sistema, nome) { return sistema === 'cpr' ? CHAVES_CPR[nome] : `sk-${sistema}-${nome}`; }
function chaveLocal(nome) { return chaveDe(SISTEMA.id, nome); }

// a ficha de cada sistema (src/sistemas/<id>/ficha.js) se registra aqui:
//   montar(dados)   põe os campos nas páginas (dados = a ficha salva, pra quem monta a partir dela)
//   remontar(dados) refaz os campos quando chegam dados de outra ficha (backup, ficha do player) — opcional
//   recalcular()    refaz os valores calculados — opcional; gatilhoCalculo: campos que pedem recálculo
function registrarFicha(id, ficha) { if (SISTEMAS[id]) SISTEMAS[id].ficha = ficha; }
// o que a Criação rápida (scripts/criacao/) precisa saber de um sistema: depois(o, mexeu, ficha) refaz os campos
// calculados que a ficha não faz sozinha, quando as etapas do mestre mexem nos campos de que eles dependem
function registrarCriacao(id, criacao) { if (SISTEMAS[id]) SISTEMAS[id].criacao = criacao; }
// a conta do responsável pelo site (e-mail do login): é mestre sempre e tem a criação do sistema pronta
const DONOS_DO_SITE = ['matheus95533@gmail.com'];
function ehDonoDoSite() { return DONOS_DO_SITE.includes(((window.__cmConta || {}).email || '').toLowerCase()); }

// troca o sistema e recarrega (o endereço perde só o rpg=… do #, pra não voltar pro anterior)
function trocarSistema(id) {
  if (!SISTEMAS[id]) return;
  try { localStorage.setItem('sk-sistema', id); } catch { /* sem armazenamento */ }
  try { sessionStorage.setItem('sk-pular-rpg', '1'); } catch { /* idem */ } // acabou de escolher: não pergunta de novo
  const resto = location.hash.slice(1).split('&').filter((p) => p && !p.startsWith('rpg='));
  history.replaceState(null, '', location.pathname + location.search + (resto.length ? '#' + resto.join('&') : ''));
  location.reload();
}
window.SK = { SISTEMAS, SISTEMA, chaveDe, chaveLocal, trocarSistema, registrarFicha, registrarCriacao, ehDonoDoSite };
/* ================= Cyberpunk RED: a ficha é o desenho do PDF oficial =================
   Três páginas (ficha/paginas.html: o desenho de cada uma + uma camada pros campos) e os campos postos
   nas posições exatas do PDF a partir do FIELDMAP (ficha/campos.json): por página, cada campo
   preenchível — k = chave salva (data-f), t = tipo (t texto, n número, a texto longo, c caixa,
   atr/base calculados, img retrato), r = [x, y, largura, altura] em px. */
const FIELDMAP = {"0":[{"k":"NOME","t":"t","r":[35.0,315.0,365.0,30.0],"c":0,"f":18,"lab":"NOME"},{"k":"PAPEL","t":"t","r":[35.0,365.0,365.0,30.0],"c":0,"f":18,"lab":"PAPEL"},{"k":"HABILIDADE DO PAPEL","t":"t","r":[35.0,415.0,280.0,30.0],"c":0,"f":18,"lab":"HABILIDADE DO PAPEL"},{"k":"NIVEL","t":"n","r":[320.0,415.0,80.0,30.0],"c":1,"f":18,"lab":"Nível"},{"k":"NOTAS","t":"a","r":[35.0,465.0,365.0,260.0],"c":0,"f":17,"lab":"NOTAS"},{"k":"HUMANIDADE","t":"n","r":[35.0,760.0,180.0,70.0],"c":1,"f":36,"lab":"HUMANIDADE"},{"k":"HUMANIDADE TOTAL","t":"n","r":[220.0,760.0,180.0,70.0],"c":1,"f":36,"lab":"Humanidade (de)"},{"k":"PONTOS DE VIDA","t":"n","r":[35.0,865.0,120.0,35.0],"c":1,"f":22,"lab":"PONTOS DE VIDA"},{"k":"PONTOS DE VIDA 1","t":"n","r":[160.0,865.0,115.0,35.0],"c":1,"f":22,"lab":"Pontos de Vida (de)"},{"k":"GRAVEMENTE FERIDO","t":"n","r":[35.0,920.0,240.0,35.0],"c":1,"f":22,"lab":"GRAVEMENTE FERIDO"},{"k":"RESISTÊNCIA A MORTE","t":"n","r":[35.0,1010.0,240.0,35.0],"c":1,"f":22,"lab":"RESISTÊNCIA A MORTE"},{"k":"LESÕES CRÍTICAS","t":"a","r":[280.0,865.0,240.0,85.0],"c":1,"f":15,"lab":"LESÕES CRÍTICAS"},{"k":"VÍCIOS","t":"a","r":[280.0,970.0,240.0,75.0],"c":1,"f":15,"lab":"VÍCIOS"},{"k":"INT","t":"n","r":[420.0,55.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"INT"},{"k":"REF","t":"n","r":[420.0,135.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"REF"},{"k":"DES","t":"n","r":[420.0,215.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"DES"},{"k":"TEC","t":"n","r":[420.0,295.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"TEC"},{"k":"COOL","t":"n","r":[420.0,375.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"CAR"},{"k":"FVO","t":"n","r":[420.0,455.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"VON"},{"k":"SOR","t":"n","r":[420.0,535.0,55.0,55.0],"c":1,"stat":1,"f":36,"lab":"SOR"},{"k":"SOR TOTAL","t":"n","r":[480.0,550.0,40.0,40.0],"c":1,"f":26,"lab":"SOR (de)"},{"k":"MOV","t":"n","r":[420.0,615.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"MOV"},{"k":"TCO","t":"n","r":[420.0,695.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"BODY"},{"k":"EMP TOTAL","t":"n","r":[420.0,775.0,55.0,55.0],"c":1,"f":36,"lab":"EMP"},{"k":"EMP","t":"n","r":[480.0,790.0,40.0,40.0],"c":1,"stat":1,"f":26,"lab":"EMP (de)"},{"k":"ARMADURA 1","t":"t","r":[540.0,900.0,270.0,25.0],"c":0,"f":16,"lab":"ARMADURA 1"},{"k":"ARMADURA 2","t":"t","r":[540.0,930.0,270.0,25.0],"c":0,"f":16,"lab":"ARMADURA 2"},{"k":"ARMADURA 3","t":"t","r":[540.0,960.0,270.0,25.0],"c":0,"f":16,"lab":"ARMADURA 3"},{"k":"PB 1","t":"t","r":[815.0,900.0,80.0,25.0],"c":1,"f":16,"lab":"PB 1"},{"k":"PB 2","t":"t","r":[815.0,930.0,80.0,25.0],"c":1,"f":16,"lab":"PB 2"},{"k":"PB 3","t":"t","r":[815.0,960.0,80.0,25.0],"c":1,"f":16,"lab":"PB 3"},{"k":"PENALIDADE 1","t":"t","r":[900.0,900.0,95.0,25.0],"c":1,"f":16,"lab":"PENALIDADE 1"},{"k":"PENALIDADE 2","t":"t","r":[900.0,930.0,95.0,25.0],"c":1,"f":16,"lab":"PENALIDADE 2"},{"k":"PENALIDADE 3","t":"t","r":[900.0,960.0,95.0,25.0],"c":1,"f":16,"lab":"PENALIDADE 3"},{"k":"ARMA 1","t":"t","r":[1000.0,870.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 1"},{"k":"ARMA 2","t":"t","r":[1000.0,900.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 2"},{"k":"ARMA 3","t":"t","r":[1000.0,930.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 3"},{"k":"ARMA 4","t":"t","r":[1000.0,960.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 4"},{"k":"ARMA 5","t":"t","r":[1000.0,990.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 5"},{"k":"DANO 1","t":"t","r":[1260.0,870.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 1"},{"k":"DANO 2","t":"t","r":[1260.0,900.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 2"},{"k":"DANO 3","t":"t","r":[1260.0,930.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 3"},{"k":"DANO 4","t":"t","r":[1260.0,960.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 4"},{"k":"DANO 5","t":"t","r":[1260.0,990.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 5"},{"k":"MUNIÇÃO 1","t":"t","r":[1350.0,870.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 1"},{"k":"MUNIÇÃO 2","t":"t","r":[1350.0,900.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 2"},{"k":"MUNIÇÃO 3","t":"t","r":[1350.0,930.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 3"},{"k":"MUNIÇÃO 4","t":"t","r":[1350.0,960.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 4"},{"k":"MUNIÇÃO 5","t":"t","r":[1350.0,990.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 5"},{"k":"CDT 1","t":"t","r":[1455.0,870.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 1"},{"k":"CDT 2","t":"t","r":[1455.0,900.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 2"},{"k":"CDT 3","t":"t","r":[1455.0,930.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 3"},{"k":"CDT 4","t":"t","r":[1455.0,960.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 4"},{"k":"CDT 5","t":"t","r":[1455.0,990.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 5"},{"k":"NOTAS 1","t":"t","r":[1535.0,870.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 1"},{"k":"NOTAS 2","t":"t","r":[1535.0,900.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 2"},{"k":"NOTAS 3","t":"t","r":[1535.0,930.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 3"},{"k":"NOTAS 4","t":"t","r":[1535.0,960.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 4"},{"k":"NOTAS 5","t":"t","r":[1535.0,990.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 5"},{"k":"NVL 1 ATENÇÃO","t":"n","nvl":1,"s":"FVO","pdf":"NVL 1","r":[800.5,62.3,54.8,22.2],"c":1,"f":15,"lab":"NVL 1 ATENÇÃO"},{"k":"","t":"atr","s":"FVO","r":[860.3,62.3,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 1 ATENÇÃO","r":[920.2,62.3,54.8,22.2],"f":15},{"k":"NVL 2 ATENÇÃO","t":"n","nvl":1,"s":"INT","pdf":"NVL 2","r":[800.5,89.6,54.8,22.1],"c":1,"f":15,"lab":"NVL 2 ATENÇÃO"},{"k":"","t":"atr","s":"INT","r":[860.3,89.6,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 2 ATENÇÃO","r":[920.2,89.6,54.8,22.1],"f":15},{"k":"NVL 3 ATENÇÃO","t":"n","nvl":1,"s":"INT","pdf":"NVL 3","r":[800.5,116.8,54.8,22.1],"c":1,"f":15,"lab":"NVL 3 ATENÇÃO"},{"k":"","t":"atr","s":"INT","r":[860.3,116.8,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 3 ATENÇÃO","r":[920.2,116.8,54.8,22.1],"f":15},{"k":"NVL 4 ATENÇÃO","t":"n","nvl":1,"s":"INT","pdf":"NVL 4","r":[800.5,144.0,54.8,22.2],"c":1,"f":15,"lab":"NVL 4 ATENÇÃO"},{"k":"","t":"atr","s":"INT","r":[860.3,144.0,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 4 ATENÇÃO","r":[920.2,144.0,54.8,22.2],"f":15},{"k":"NVL 5 ATENÇÃO","t":"n","nvl":1,"s":"INT","pdf":"NVL 5","r":[800.5,171.3,54.8,22.1],"c":1,"f":15,"lab":"NVL 5 ATENÇÃO"},{"k":"","t":"atr","s":"INT","r":[860.3,171.3,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 5 ATENÇÃO","r":[920.2,171.3,54.8,22.1],"f":15},{"k":"NVL 6 CORPORAIS","t":"n","nvl":1,"s":"DES","pdf":"NVL 6","r":[800.5,225.7,54.8,22.2],"c":1,"f":15,"lab":"NVL 6 CORPORAIS"},{"k":"","t":"atr","s":"DES","r":[860.3,225.7,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 6 CORPORAIS","r":[920.2,225.7,54.8,22.2],"f":15},{"k":"NVL 7 CORPORAIS","t":"n","nvl":1,"s":"DES","pdf":"NVL 7","r":[800.5,253.0,54.8,22.1],"c":1,"f":15,"lab":"NVL 7 CORPORAIS"},{"k":"","t":"atr","s":"DES","r":[860.3,253.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 7 CORPORAIS","r":[920.2,253.0,54.8,22.1],"f":15},{"k":"NVL 8 CORPORAIS","t":"n","nvl":1,"s":"DES","pdf":"NVL 8","r":[800.5,280.2,54.8,22.1],"c":1,"f":15,"lab":"NVL 8 CORPORAIS"},{"k":"","t":"atr","s":"DES","r":[860.3,280.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 8 CORPORAIS","r":[920.2,280.2,54.8,22.1],"f":15},{"k":"NVL 9 CORPORAIS","t":"n","nvl":1,"s":"FVO","pdf":"NVL 9","r":[800.5,307.4,54.8,22.2],"c":1,"f":15,"lab":"NVL 9 CORPORAIS"},{"k":"","t":"atr","s":"FVO","r":[860.3,307.4,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 9 CORPORAIS","r":[920.2,307.4,54.8,22.2],"f":15},{"k":"NVL 10 CORPORAIS","t":"n","nvl":1,"s":"FVO","pdf":"NVL 10","r":[800.5,334.7,54.8,22.1],"c":1,"f":15,"lab":"NVL 10 CORPORAIS"},{"k":"","t":"atr","s":"FVO","r":[860.3,334.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 10 CORPORAIS","r":[920.2,334.7,54.8,22.1],"f":15},{"k":"NVL 11 CORPORAIS","t":"n","nvl":1,"s":"DES","pdf":"NVL 11","r":[800.5,361.9,54.8,22.1],"c":1,"f":15,"lab":"NVL 11 CORPORAIS"},{"k":"","t":"atr","s":"DES","r":[860.3,361.9,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 11 CORPORAIS","r":[920.2,361.9,54.8,22.1],"f":15},{"k":"NVL 12 CONDUÇÃO","t":"n","nvl":1,"s":"REF","pdf":"NVL 12","r":[800.5,416.4,54.8,22.1],"c":1,"f":15,"lab":"NVL 12 CONDUÇÃO"},{"k":"","t":"atr","s":"REF","r":[860.3,416.4,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 12 CONDUÇÃO","r":[920.2,416.4,54.8,22.1],"f":15},{"k":"NVL 13 CONDUÇÃO","t":"n","nvl":1,"s":"REF","pdf":"NVL 13","r":[800.5,443.6,54.8,22.1],"c":1,"f":15,"lab":"NVL 13 CONDUÇÃO"},{"k":"","t":"atr","s":"REF","r":[860.3,443.6,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 13 CONDUÇÃO","r":[920.2,443.6,54.8,22.1],"f":15},{"k":"NVL 14 CONDUÇÃO","t":"n","nvl":1,"s":"REF","pdf":"NVL 14","r":[800.5,470.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 14 CONDUÇÃO"},{"k":"","t":"atr","s":"REF","r":[860.3,470.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 14 CONDUÇÃO","r":[920.2,470.8,54.8,22.2],"f":15},{"k":"NVL 15 CONDUÇÃO","t":"n","nvl":1,"s":"REF","pdf":"NVL 15","r":[800.5,498.1,54.8,22.1],"c":1,"f":15,"lab":"NVL 15 CONDUÇÃO"},{"k":"","t":"atr","s":"REF","r":[860.3,498.1,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 15 CONDUÇÃO","r":[920.2,498.1,54.8,22.1],"f":15},{"k":"NVL 16 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 16","r":[800.5,552.5,54.8,22.2],"c":1,"f":15,"lab":"NVL 16 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,552.5,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 16 EDUCAÇÃO A","r":[920.2,552.5,54.8,22.2],"f":15},{"k":"NVL 17 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 17","r":[800.5,579.8,54.8,22.1],"c":1,"f":15,"lab":"NVL 17 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,579.8,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 17 EDUCAÇÃO A","r":[920.2,579.8,54.8,22.1],"f":15},{"k":"NVL 18 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 18","r":[800.5,607.0,54.8,22.1],"c":1,"f":15,"lab":"NVL 18 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,607.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 18 EDUCAÇÃO A","r":[920.2,607.0,54.8,22.1],"f":15},{"k":"NVL 19 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 19","r":[800.5,634.2,54.8,22.2],"c":1,"f":15,"lab":"NVL 19 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,634.2,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 19 EDUCAÇÃO A","r":[920.2,634.2,54.8,22.2],"f":15},{"k":"NVL 20 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 20","r":[800.5,661.5,54.8,22.1],"c":1,"f":15,"lab":"NVL 20 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,661.5,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 20 EDUCAÇÃO A","r":[920.2,661.5,54.8,22.1],"f":15},{"k":"NVL 21 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 21","r":[800.5,688.7,54.8,22.1],"c":1,"f":15,"lab":"NVL 21 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,688.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 21 EDUCAÇÃO A","r":[920.2,688.7,54.8,22.1],"f":15},{"k":"NVL 22 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 22","r":[800.5,715.9,54.8,22.2],"c":1,"f":15,"lab":"NVL 22 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,715.9,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 22 EDUCAÇÃO A","r":[920.2,715.9,54.8,22.2],"f":15},{"k":"NVL 23 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 23","r":[800.5,743.2,54.8,22.1],"c":1,"f":15,"lab":"NVL 23 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,743.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 23 EDUCAÇÃO A","r":[920.2,743.2,54.8,22.1],"f":15},{"k":"NVL 24 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 24","r":[800.5,770.6,54.8,22.2],"c":1,"f":15,"lab":"NVL 24 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,770.6,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 24 EDUCAÇÃO A","r":[920.2,770.6,54.8,22.2],"f":15},{"k":"NVL 25 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 25","r":[800.5,797.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 25 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,797.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 25 EDUCAÇÃO A","r":[920.2,797.8,54.8,22.2],"f":15},{"k":"__img","t":"img","r":[35.0,30.9,365.0,265.1],"f":36,"lab":"__img"},{"k":"NVL SUB IDIOMA DAS RUAS","t":"n","nvl":1,"s":"INT","pdf":"NVL 26","r":[1255.5,89.6,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB IDIOMA DAS RUAS"},{"k":"","t":"atr","s":"INT","r":[1315.3,89.6,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB IDIOMA DAS RUAS","r":[1375.2,89.6,54.8,22.1],"f":15},{"k":"NVL SUB IDIOMA 1","t":"n","nvl":1,"s":"INT","pdf":"NVL 27","r":[1255.5,116.8,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB IDIOMA 1"},{"k":"","t":"atr","s":"INT","r":[1315.3,116.8,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB IDIOMA 1","r":[1375.2,116.8,54.8,22.1],"f":15},{"k":"NVL SUB IDIOMA 2","t":"n","nvl":1,"s":"INT","pdf":"NVL 28","r":[1255.5,144.0,54.8,22.2],"c":1,"f":15,"lab":"NVL SUB IDIOMA 2"},{"k":"","t":"atr","s":"INT","r":[1315.3,144.0,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL SUB IDIOMA 2","r":[1375.2,144.0,54.8,22.2],"f":15},{"k":"NVL 29 EDUCAÇÃO B","t":"n","nvl":1,"s":"INT","pdf":"NVL 29","r":[1255.5,171.3,54.8,22.1],"c":1,"f":15,"lab":"NVL 29 EDUCAÇÃO B"},{"k":"","t":"atr","s":"INT","r":[1315.3,171.3,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 29 EDUCAÇÃO B","r":[1375.2,171.3,54.8,22.1],"f":15},{"k":"NVL SUB SUA CASA","t":"n","nvl":1,"s":"INT","pdf":"NVL 30","r":[1255.5,225.7,54.8,22.2],"c":1,"f":15,"lab":"NVL SUB SUA CASA"},{"k":"","t":"atr","s":"INT","r":[1315.3,225.7,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL SUB SUA CASA","r":[1375.2,225.7,54.8,22.2],"f":15},{"k":"NVL SUB ESPECIALISTA LOCAL 1","t":"n","nvl":1,"s":"INT","pdf":"NVL 31","r":[1255.5,253.0,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB ESPECIALISTA LOCAL 1"},{"k":"","t":"atr","s":"INT","r":[1315.3,253.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB ESPECIALISTA LOCAL 1","r":[1375.2,253.0,54.8,22.1],"f":15},{"k":"NVL SUB ESPECIALISTA LOCAL 2","t":"n","nvl":1,"s":"INT","pdf":"NVL 32","r":[1255.5,280.2,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB ESPECIALISTA LOCAL 2"},{"k":"","t":"atr","s":"INT","r":[1315.3,280.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB ESPECIALISTA LOCAL 2","r":[1375.2,280.2,54.8,22.1],"f":15},{"k":"NVL SUB CIÊNCIA 1","t":"n","nvl":1,"s":"INT","pdf":"NVL 33","r":[1255.5,334.7,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB CIÊNCIA 1"},{"k":"","t":"atr","s":"INT","r":[1315.3,334.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB CIÊNCIA 1","r":[1375.2,334.7,54.8,22.1],"f":15},{"k":"NVL SUB CIÊNCIA 2","t":"n","nvl":1,"s":"INT","pdf":"NVL 34","r":[1255.5,361.9,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB CIÊNCIA 2"},{"k":"","t":"atr","s":"INT","r":[1315.3,361.9,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB CIÊNCIA 2","r":[1375.2,361.9,54.8,22.1],"f":15},{"k":"NVL 35 EDUCAÇÃO B","t":"n","nvl":1,"s":"INT","pdf":"NVL 35","r":[1255.5,389.1,54.8,22.2],"c":1,"f":15,"lab":"NVL 35 EDUCAÇÃO B"},{"k":"","t":"atr","s":"INT","r":[1315.3,389.1,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 35 EDUCAÇÃO B","r":[1375.2,389.1,54.8,22.2],"f":15},{"k":"NVL 36 EDUCAÇÃO B","t":"n","nvl":1,"s":"INT","pdf":"NVL 36","r":[1255.5,416.4,54.8,22.1],"c":1,"f":15,"lab":"NVL 36 EDUCAÇÃO B"},{"k":"","t":"atr","s":"INT","r":[1315.3,416.4,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 36 EDUCAÇÃO B","r":[1375.2,416.4,54.8,22.1],"f":15},{"k":"NVL 37 LUTA","t":"n","nvl":1,"s":"DES","pdf":"NVL 37","r":[1255.5,470.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 37 LUTA"},{"k":"","t":"atr","s":"DES","r":[1315.3,470.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 37 LUTA","r":[1375.2,470.8,54.8,22.2],"f":15},{"k":"NVL 38 LUTA","t":"n","nvl":1,"s":"DES","pdf":"NVL 38","r":[1255.5,498.1,54.8,22.1],"c":1,"f":15,"lab":"NVL 38 LUTA"},{"k":"","t":"atr","s":"DES","r":[1315.3,498.1,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 38 LUTA","r":[1375.2,498.1,54.8,22.1],"f":15},{"k":"NVL 39 LUTA","t":"n","nvl":1,"s":"DES","pdf":"NVL 39","r":[1255.5,525.3,54.8,22.1],"c":1,"f":15,"lab":"NVL 39 LUTA"},{"k":"","t":"atr","s":"DES","r":[1315.3,525.3,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 39 LUTA","r":[1375.2,525.3,54.8,22.1],"f":15},{"k":"NVL 40 LUTA","t":"n","nvl":1,"s":"DES","pdf":"NVL 40","r":[1255.5,552.5,54.8,22.2],"c":1,"f":15,"lab":"NVL 40 LUTA"},{"k":"","t":"atr","s":"DES","r":[1315.3,552.5,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 40 LUTA","r":[1375.2,552.5,54.8,22.2],"f":15},{"k":"NVL 41 PERFORMANCE","t":"n","nvl":1,"s":"COOL","pdf":"NVL 41","r":[1255.5,607.0,54.8,22.1],"c":1,"f":15,"lab":"NVL 41 PERFORMANCE"},{"k":"","t":"atr","s":"COOL","r":[1315.3,607.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 41 PERFORMANCE","r":[1375.2,607.0,54.8,22.1],"f":15},{"k":"NVL SUB INSTRUMENTO 1","t":"n","nvl":1,"s":"TEC","pdf":"NVL 42","r":[1255.5,661.5,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB INSTRUMENTO 1"},{"k":"","t":"atr","s":"TEC","r":[1315.3,661.5,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB INSTRUMENTO 1","r":[1375.2,661.5,54.8,22.1],"f":15},{"k":"NVL SUB INSTRUMENTO 2","t":"n","nvl":1,"s":"TEC","pdf":"NVL 43","r":[1255.5,688.7,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB INSTRUMENTO 2"},{"k":"","t":"atr","s":"TEC","r":[1315.3,688.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB INSTRUMENTO 2","r":[1375.2,688.7,54.8,22.1],"f":15},{"k":"NVL 44 ARMAS A","t":"n","nvl":1,"s":"REF","pdf":"NVL 44","r":[1255.5,743.2,54.8,22.1],"c":1,"f":15,"lab":"NVL 44 ARMAS A"},{"k":"","t":"atr","s":"REF","r":[1315.3,743.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 44 ARMAS A","r":[1375.2,743.2,54.8,22.1],"f":15},{"k":"NVL 45 ARMAS A","t":"n","nvl":1,"s":"REF","pdf":"NVL 45","r":[1255.5,770.6,54.8,22.2],"c":1,"f":15,"lab":"NVL 45 ARMAS A"},{"k":"","t":"atr","s":"REF","r":[1315.3,770.6,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 45 ARMAS A","r":[1375.2,770.6,54.8,22.2],"f":15},{"k":"NVL 46 ARMAS A","t":"n","nvl":1,"s":"REF","pdf":"NVL 46","r":[1255.5,797.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 46 ARMAS A"},{"k":"","t":"atr","s":"REF","r":[1315.3,797.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 46 ARMAS A","r":[1375.2,797.8,54.8,22.2],"f":15},{"k":"NVL 47 ARMAS B","t":"n","nvl":1,"s":"REF","pdf":"NVL 47","r":[1710.5,62.3,54.8,22.2],"c":1,"f":15,"lab":"NVL 47 ARMAS B"},{"k":"","t":"atr","s":"REF","r":[1770.3,62.3,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 47 ARMAS B","r":[1830.2,62.3,54.8,22.2],"f":15},{"k":"NVL 48 ARMAS B","t":"n","nvl":1,"s":"REF","pdf":"NVL 48","r":[1710.5,89.6,54.8,22.1],"c":1,"f":15,"lab":"NVL 48 ARMAS B"},{"k":"","t":"atr","s":"REF","r":[1770.3,89.6,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 48 ARMAS B","r":[1830.2,89.6,54.8,22.1],"f":15},{"k":"NVL 49 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 49","r":[1710.5,144.0,54.8,22.2],"c":1,"f":15,"lab":"NVL 49 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,144.0,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 49 SOCIAIS","r":[1830.2,144.0,54.8,22.2],"f":15},{"k":"NVL 50 SOCIAIS","t":"n","nvl":1,"s":"EMP","pdf":"NVL 50","r":[1710.5,171.3,54.8,22.1],"c":1,"f":15,"lab":"NVL 50 SOCIAIS"},{"k":"","t":"atr","s":"EMP","r":[1770.3,171.3,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 50 SOCIAIS","r":[1830.2,171.3,54.8,22.1],"f":15},{"k":"NVL 51 SOCIAIS","t":"n","nvl":1,"s":"EMP","pdf":"NVL 51","r":[1710.5,198.5,54.8,22.1],"c":1,"f":15,"lab":"NVL 51 SOCIAIS"},{"k":"","t":"atr","s":"EMP","r":[1770.3,198.5,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 51 SOCIAIS","r":[1830.2,198.5,54.8,22.1],"f":15},{"k":"NVL 52 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 52","r":[1710.5,225.7,54.8,22.2],"c":1,"f":15,"lab":"NVL 52 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,225.7,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 52 SOCIAIS","r":[1830.2,225.7,54.8,22.2],"f":15},{"k":"NVL 53 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 53","r":[1710.5,253.0,54.8,22.1],"c":1,"f":15,"lab":"NVL 53 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,253.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 53 SOCIAIS","r":[1830.2,253.0,54.8,22.1],"f":15},{"k":"NVL 54 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 54","r":[1710.5,280.2,54.8,22.1],"c":1,"f":15,"lab":"NVL 54 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,280.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 54 SOCIAIS","r":[1830.2,280.2,54.8,22.1],"f":15},{"k":"NVL 55 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 55","r":[1710.5,307.4,54.8,22.2],"c":1,"f":15,"lab":"NVL 55 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,307.4,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 55 SOCIAIS","r":[1830.2,307.4,54.8,22.2],"f":15},{"k":"NVL 56 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 56","r":[1710.5,334.7,54.8,22.1],"c":1,"f":15,"lab":"NVL 56 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,334.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 56 SOCIAIS","r":[1830.2,334.7,54.8,22.1],"f":15},{"k":"NVL 57 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 57","r":[1710.5,361.9,54.8,22.1],"c":1,"f":15,"lab":"NVL 57 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,361.9,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 57 SOCIAIS","r":[1830.2,361.9,54.8,22.1],"f":15},{"k":"NVL 58 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 58","r":[1710.5,416.4,54.8,22.1],"c":1,"f":15,"lab":"NVL 58 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,416.4,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 58 TÉCNICAS","r":[1830.2,416.4,54.8,22.1],"f":15},{"k":"NVL 59 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 59","r":[1710.5,443.6,54.8,22.1],"c":1,"f":15,"lab":"NVL 59 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,443.6,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 59 TÉCNICAS","r":[1830.2,443.6,54.8,22.1],"f":15},{"k":"NVL 60 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 60","r":[1710.5,470.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 60 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,470.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 60 TÉCNICAS","r":[1830.2,470.8,54.8,22.2],"f":15},{"k":"NVL 61 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 61","r":[1710.5,498.1,54.8,22.1],"c":1,"f":15,"lab":"NVL 61 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,498.1,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 61 TÉCNICAS","r":[1830.2,498.1,54.8,22.1],"f":15},{"k":"NVL 62 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 62","r":[1710.5,525.3,54.8,22.1],"c":1,"f":15,"lab":"NVL 62 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,525.3,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 62 TÉCNICAS","r":[1830.2,525.3,54.8,22.1],"f":15},{"k":"NVL 63 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 63","r":[1710.5,552.5,54.8,22.2],"c":1,"f":15,"lab":"NVL 63 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,552.5,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 63 TÉCNICAS","r":[1830.2,552.5,54.8,22.2],"f":15},{"k":"NVL 64 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 64","r":[1710.5,579.8,54.8,22.1],"c":1,"f":15,"lab":"NVL 64 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,579.8,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 64 TÉCNICAS","r":[1830.2,579.8,54.8,22.1],"f":15},{"k":"NVL 65 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 65","r":[1710.5,607.0,54.8,22.1],"c":1,"f":15,"lab":"NVL 65 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,607.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 65 TÉCNICAS","r":[1830.2,607.0,54.8,22.1],"f":15},{"k":"NVL 66 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 66","r":[1710.5,634.2,54.8,22.2],"c":1,"f":15,"lab":"NVL 66 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,634.2,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 66 TÉCNICAS","r":[1830.2,634.2,54.8,22.2],"f":15},{"k":"NVL 67 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 67","r":[1710.5,661.5,54.8,22.1],"c":1,"f":15,"lab":"NVL 67 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,661.5,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 67 TÉCNICAS","r":[1830.2,661.5,54.8,22.1],"f":15},{"k":"NVL 68 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 68","r":[1710.5,688.7,54.8,22.1],"c":1,"f":15,"lab":"NVL 68 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,688.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 68 TÉCNICAS","r":[1830.2,688.7,54.8,22.1],"f":15},{"k":"NVL 69 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 69","r":[1710.5,715.9,54.8,22.2],"c":1,"f":15,"lab":"NVL 69 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,715.9,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 69 TÉCNICAS","r":[1830.2,715.9,54.8,22.2],"f":15},{"k":"NVL 70 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 70","r":[1710.5,743.2,54.8,22.1],"c":1,"f":15,"lab":"NVL 70 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,743.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 70 TÉCNICAS","r":[1830.2,743.2,54.8,22.1],"f":15},{"k":"NVL 71 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 71","r":[1710.5,770.6,54.8,22.2],"c":1,"f":15,"lab":"NVL 71 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,770.6,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 71 TÉCNICAS","r":[1830.2,770.6,54.8,22.2],"f":15},{"k":"NVL 72 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 72","r":[1710.5,797.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 72 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,797.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 72 TÉCNICAS","r":[1830.2,797.8,54.8,22.2],"f":15},{"k":"IDIOMA 1","t":"t","r":[1030.0,116.8,220.5,22.1],"c":0,"f":15,"lab":"IDIOMA 1"},{"k":"IDIOMA 2","t":"t","r":[1030.0,144.0,220.5,22.2],"c":0,"f":15,"lab":"IDIOMA 2"},{"k":"ESPECIALISTA LOCAL 1","t":"t","r":[1030.0,253.0,220.5,22.1],"c":0,"f":15,"lab":"ESPECIALISTA LOCAL 1"},{"k":"ESPECIALISTA LOCAL 2","t":"t","r":[1030.0,280.2,220.5,22.1],"c":0,"f":15,"lab":"ESPECIALISTA LOCAL 2"},{"k":"CIÊNCIA 1","t":"t","r":[1030.0,334.7,220.5,22.1],"c":0,"f":15,"lab":"CIÊNCIA 1"},{"k":"CIÊNCIA 2","t":"t","r":[1030.0,361.9,220.5,22.1],"c":0,"f":15,"lab":"CIÊNCIA 2"},{"k":"INSTRUMENTO 1","t":"t","r":[1030.0,661.5,220.5,22.1],"c":0,"f":15,"lab":"INSTRUMENTO 1"},{"k":"INSTRUMENTO 2","t":"t","r":[1030.0,688.7,220.5,22.1],"c":0,"f":15,"lab":"INSTRUMENTO 2"},{"k":"ARMA 6","t":"t","r":[1000.0,1020.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 6"},{"k":"DANO 6","t":"t","r":[1260.0,1020.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 6"},{"k":"MUNIÇÃO 6","t":"t","r":[1350.0,1020.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 6"},{"k":"CDT 6","t":"t","r":[1455.0,1020.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 6"},{"k":"NOTAS 6","t":"t","r":[1535.0,1020.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 6"},{"k":"ARMADURA 4","t":"t","r":[540.0,990.0,270.0,25.0],"c":0,"f":16,"lab":"ARMADURA 4"},{"k":"PB 4","t":"t","r":[815.0,990.0,80.0,25.0],"c":1,"f":16,"lab":"PB 4"},{"k":"PENALIDADE 4","t":"t","r":[900.0,990.0,95.0,25.0],"c":1,"f":16,"lab":"PENALIDADE 4"}],"1":[{"k":"ALIADOS","t":"t","r":[35.0,50.0,915.0,25.0],"c":0,"f":16,"lab":"ALIADOS"},{"k":"PONTOS DE EXPERIÊNCIA","t":"n","r":[35.0,95.0,200.0,25.0],"c":1,"f":16,"lab":"PONTOS DE EXPERIÊNCIA"},{"k":"PONTOS DE EXPERIÊNCIA TOTAIS","t":"n","r":[240.0,95.0,200.0,25.0],"c":1,"f":16,"lab":"Pontos de Experiência (de)"},{"k":"REPUTAÇÃO","t":"t","r":[35.0,140.0,405.0,25.0],"c":1,"f":16,"lab":"REPUTAÇÃO"},{"k":"EVENTOS DE REPUTAÇÃO","t":"a","r":[445.0,95.0,505.0,70.0],"c":0,"f":15,"lab":"EVENTOS DE REPUTAÇÃO"},{"k":"ORIGENS CULTURAIS","t":"a","r":[35.0,235.0,455.0,45.0],"c":0,"f":15,"lab":"ORIGENS CULTURAIS"},{"k":"PERSONALIDADE","t":"a","r":[495.0,235.0,455.0,45.0],"c":0,"f":15,"lab":"PERSONALIDADE"},{"k":"ESTILO DAS ROUPAS","t":"a","r":[35.0,300.0,455.0,45.0],"c":0,"f":15,"lab":"ESTILO DAS ROUPAS"},{"k":"ESTILO DO CABELO","t":"a","r":[495.0,300.0,455.0,45.0],"c":0,"f":15,"lab":"ESTILO DO CABELO"},{"k":"O QUE VOCÊ MAIS VALORIZA?","t":"a","r":[35.0,365.0,455.0,45.0],"c":0,"f":15,"lab":"O QUE VOCÊ MAIS VALORIZA?"},{"k":"QUAL A SUA OPINIÃO EM RELAÇÃO A MAIORIA DAS PESSOAS?","t":"a","r":[495.0,365.0,455.0,45.0],"c":0,"f":15,"lab":"QUAL A SUA OPINIÃO EM RELAÇÃO A MAIORIA DAS PESSOAS?"},{"k":"PESSOA QUE MAIS VALORIZA","t":"a","r":[35.0,430.0,455.0,45.0],"c":0,"f":15,"lab":"PESSOA QUE MAIS VALORIZA"},{"k":"OBJETO QUE MAIS VALORIZA","t":"a","r":[495.0,430.0,455.0,45.0],"c":0,"f":15,"lab":"OBJETO QUE MAIS VALORIZA"},{"k":"ANTECEDENTE FAMILIAR","t":"a","r":[35.0,495.0,455.0,45.0],"c":0,"f":15,"lab":"ANTECEDENTE FAMILIAR"},{"k":"AMBIENTE DA SUA INFÂNCIA","t":"a","r":[495.0,495.0,455.0,45.0],"c":0,"f":15,"lab":"AMBIENTE DA SUA INFÂNCIA"},{"k":"TRAGÉDIA FAMILIAR","t":"a","r":[35.0,560.0,455.0,45.0],"c":0,"f":15,"lab":"TRAGÉDIA FAMILIAR"},{"k":"OBJETIVO DE VIDA","t":"a","r":[495.0,560.0,455.0,45.0],"c":0,"f":15,"lab":"OBJETIVO DE VIDA"},{"k":"AMIGOS 1","t":"a","r":[80.0,635.0,410.0,60.0],"c":0,"f":15,"lab":"AMIGOS 1"},{"k":"AMIGOS 2","t":"a","r":[80.0,700.0,410.0,60.0],"c":0,"f":15,"lab":"AMIGOS 2"},{"k":"AMIGOS 3","t":"a","r":[80.0,765.0,410.0,60.0],"c":0,"f":15,"lab":"AMIGOS 3"},{"k":"AMORES TRÁGICOS 1","t":"a","r":[540.0,635.0,410.0,60.0],"c":0,"f":15,"lab":"AMORES TRÁGICOS 1"},{"k":"AMORES TRÁGICOS 2","t":"a","r":[540.0,700.0,410.0,60.0],"c":0,"f":15,"lab":"AMORES TRÁGICOS 2"},{"k":"QUEM 1","t":"a","r":[130.0,855.0,175.0,60.0],"c":0,"f":15,"lab":"QUEM 1"},{"k":"QUEM 2","t":"a","r":[130.0,920.0,175.0,60.0],"c":0,"f":15,"lab":"QUEM 2"},{"k":"QUEM 3","t":"a","r":[130.0,985.0,175.0,60.0],"c":0,"f":15,"lab":"QUEM 3"},{"k":"O QUE CAUSOU ISSO 1","t":"a","r":[310.0,855.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE CAUSOU ISSO 1"},{"k":"O QUE CAUSOU ISSO 2","t":"a","r":[310.0,920.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE CAUSOU ISSO 2"},{"k":"O QUE CAUSOU ISSO 3","t":"a","r":[310.0,985.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE CAUSOU ISSO 3"},{"k":"COMO ELE(A) PODE TE CONFRONTAR 1","t":"a","r":[495.0,855.0,270.0,60.0],"c":0,"f":15,"lab":"COMO ELE(A) PODE TE CONFRONTAR 1"},{"k":"COMO ELE(A) PODE TE CONFRONTAR 2","t":"a","r":[495.0,920.0,270.0,60.0],"c":0,"f":15,"lab":"COMO ELE(A) PODE TE CONFRONTAR 2"},{"k":"COMO ELE(A) PODE TE CONFRONTAR 3","t":"a","r":[495.0,985.0,270.0,60.0],"c":0,"f":15,"lab":"COMO ELE(A) PODE TE CONFRONTAR 3"},{"k":"O QUE VAI ACONTECER 1","t":"a","r":[770.0,855.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE VAI ACONTECER 1"},{"k":"O QUE VAI ACONTECER 2","t":"a","r":[770.0,920.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE VAI ACONTECER 2"},{"k":"O QUE VAI ACONTECER 3","t":"a","r":[770.0,985.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE VAI ACONTECER 3"},{"k":"EQUIPAMENTO 1","t":"t","r":[970.0,65.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 1"},{"k":"EQUIPAMENTO 2","t":"t","r":[970.0,95.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 2"},{"k":"EQUIPAMENTO 3","t":"t","r":[970.0,125.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 3"},{"k":"EQUIPAMENTO 4","t":"t","r":[970.0,155.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 4"},{"k":"EQUIPAMENTO 5","t":"t","r":[970.0,185.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 5"},{"k":"EQUIPAMENTO 6","t":"t","r":[970.0,215.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 6"},{"k":"EQUIPAMENTO 7","t":"t","r":[970.0,245.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 7"},{"k":"EQUIPAMENTO 8","t":"t","r":[970.0,275.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 8"},{"k":"EQUIPAMENTO 9","t":"t","r":[970.0,305.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 9"},{"k":"EQUIPAMENTO 10","t":"t","r":[970.0,335.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 10"},{"k":"EQUIPAMENTO 11","t":"t","r":[970.0,365.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 11"},{"k":"EQUIPAMENTO 12","t":"t","r":[970.0,395.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 12"},{"k":"EQUIPAMENTO 13","t":"t","r":[970.0,425.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 13"},{"k":"EQUIPAMENTO 14","t":"t","r":[970.0,455.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 14"},{"k":"EQUIPAMENTO 15","t":"t","r":[970.0,485.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 15"},{"k":"EQUIPAMENTO 16","t":"t","r":[970.0,515.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 16"},{"k":"NOTAS EQUIPAMENTO 1","t":"t","r":[1225.0,65.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 1"},{"k":"NOTAS EQUIPAMENTO 2","t":"t","r":[1225.0,95.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 2"},{"k":"NOTAS EQUIPAMENTO 3","t":"t","r":[1225.0,125.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 3"},{"k":"NOTAS EQUIPAMENTO 4","t":"t","r":[1225.0,155.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 4"},{"k":"NOTAS EQUIPAMENTO 5","t":"t","r":[1225.0,185.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 5"},{"k":"NOTAS EQUIPAMENTO 6","t":"t","r":[1225.0,215.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 6"},{"k":"NOTAS EQUIPAMENTO 7","t":"t","r":[1225.0,245.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 7"},{"k":"NOTAS EQUIPAMENTO 8","t":"t","r":[1225.0,275.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 8"},{"k":"NOTAS EQUIPAMENTO 9","t":"t","r":[1225.0,305.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 9"},{"k":"NOTAS EQUIPAMENTO 10","t":"t","r":[1225.0,335.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 10"},{"k":"NOTAS EQUIPAMENTO 11","t":"t","r":[1225.0,365.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 11"},{"k":"NOTAS EQUIPAMENTO 12","t":"t","r":[1225.0,395.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 12"},{"k":"NOTAS EQUIPAMENTO 13","t":"t","r":[1225.0,425.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 13"},{"k":"NOTAS EQUIPAMENTO 14","t":"t","r":[1225.0,455.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 14"},{"k":"NOTAS EQUIPAMENTO 15","t":"t","r":[1225.0,485.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 15"},{"k":"NOTAS EQUIPAMENTO 16","t":"t","r":[1225.0,515.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 16"},{"k":"MUNIÇÃO","t":"t","r":[1225.0,635.0,660.0,25.0],"c":0,"f":16,"lab":"MUNIÇÃO"},{"k":"DINHEIRO","t":"t","r":[1225.0,665.0,660.0,25.0],"c":0,"f":16,"lab":"DINHEIRO"},{"k":"MODA/ESTILO","t":"a","r":[970.0,725.0,915.0,70.0],"c":0,"f":15,"lab":"MODA/ESTILO"},{"k":"HABITAÇÃO","t":"t","r":[970.0,830.0,405.0,25.0],"c":0,"f":16,"lab":"HABITAÇÃO"},{"k":"ALUGUEL","t":"t","r":[1380.0,830.0,195.0,25.0],"c":0,"f":16,"lab":"ALUGUEL"},{"k":"ESTILO DE VIDA","t":"t","r":[1580.0,830.0,305.0,25.0],"c":0,"f":16,"lab":"ESTILO DE VIDA"},{"k":"FLUXO DE VIDA","t":"a","r":[970.0,890.0,915.0,155.0],"c":0,"f":17,"lab":"FLUXO DE VIDA"},{"k":"AMORES TRÁGICOS 3","t":"a","r":[540.0,765.0,410.0,60.0],"c":0,"f":15,"lab":"AMORES TRÁGICOS 3"},{"k":"EQUIPAMENTO 17","t":"t","r":[970.0,545.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 17"},{"k":"NOTAS EQUIPAMENTO 17","t":"t","r":[1225.0,545.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 17"},{"k":"EQUIPAMENTO 18","t":"t","r":[970.0,575.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 18"},{"k":"NOTAS EQUIPAMENTO 18","t":"t","r":[1225.0,575.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 18"},{"k":"EQUIPAMENTO 19","t":"t","r":[970.0,605.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 19"},{"k":"NOTAS EQUIPAMENTO 19","t":"t","r":[1225.0,605.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 19"}],"2":[{"k":"CAIXA DE SELEÇÃO CIBERÁUDIO","t":"c","r":[200.0,270.0,40.0,30.0],"lab":"Ciberáudio","f":18},{"k":"CAIXA DE SELEÇÃO CIBERÓPTICO ESQUERDO","t":"c","r":[200.0,425.0,40.0,30.0],"lab":"Ciberóptico Esquerdo","f":18},{"k":"CAIXA DE SELEÇÃO CIBERBRAÇO ESQUERDO","t":"c","r":[200.0,580.0,40.0,30.0],"lab":"Ciberbraço Esquerdo","f":18},{"k":"CAIXA DE SELEÇÃO CIBERPERNA ESQUERDA","t":"c","r":[200.0,770.0,40.0,30.0],"lab":"Ciberperna Esquerda","f":18},{"k":"CAIXA DE SELEÇÃO CIBERPERNA DIREITA","t":"c","r":[1020.0,770.0,40.0,30.0],"lab":"Ciberperna Direita","f":18},{"k":"CAIXA DE SELEÇÃO CIBERBRAÇO DIREITO","t":"c","r":[1020.0,580.0,40.0,30.0],"lab":"Ciberbraço Direito","f":18},{"k":"CAIXA DE SELEÇÃO CIBERÓPTICO DIREITO","t":"c","r":[1020.0,425.0,40.0,30.0],"lab":"Ciberóptico Direito","f":18},{"k":"CAIXA DE SELEÇÃO EQUIPAMENTO NEURAL","t":"c","r":[1020.0,200.0,40.0,30.0],"lab":"Equipamento Neural","f":18},{"k":"CIBERÁUDIO 1","t":"t","r":[35.0,305.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÁUDIO 1"},{"k":"DADOS CIBERÁUDIO 1","t":"t","r":[245.0,305.0,295.0,30.0],"c":0,"pdf":"DADOS 1","f":18,"lab":"DADOS CIBERÁUDIO 1"},{"k":"CIBERÁUDIO 2","t":"t","r":[35.0,340.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÁUDIO 2"},{"k":"DADOS CIBERÁUDIO 2","t":"t","r":[245.0,340.0,295.0,30.0],"c":0,"pdf":"DADOS 2","f":18,"lab":"DADOS CIBERÁUDIO 2"},{"k":"CIBERÁUDIO 3","t":"t","r":[35.0,375.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÁUDIO 3"},{"k":"DADOS CIBERÁUDIO 3","t":"t","r":[245.0,375.0,295.0,30.0],"c":0,"pdf":"DADOS 3","f":18,"lab":"DADOS CIBERÁUDIO 3"},{"k":"CIBERÓPTICO ESQUERDO 1","t":"t","r":[35.0,460.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO ESQUERDO 1"},{"k":"DADOS CIBERÓPTICO ESQUERDO 1","t":"t","r":[245.0,460.0,295.0,30.0],"c":0,"pdf":"DADOS 4","f":18,"lab":"DADOS CIBERÓPTICO ESQUERDO 1"},{"k":"CIBERÓPTICO ESQUERDO 2","t":"t","r":[35.0,495.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO ESQUERDO 2"},{"k":"DADOS CIBERÓPTICO ESQUERDO 2","t":"t","r":[245.0,495.0,295.0,30.0],"c":0,"pdf":"DADOS 5","f":18,"lab":"DADOS CIBERÓPTICO ESQUERDO 2"},{"k":"CIBERÓPTICO ESQUERDO 3","t":"t","r":[35.0,530.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO ESQUERDO 3"},{"k":"DADOS CIBERÓPTICO ESQUERDO 3","t":"t","r":[245.0,530.0,295.0,30.0],"c":0,"pdf":"DADOS 6","f":18,"lab":"DADOS CIBERÓPTICO ESQUERDO 3"},{"k":"CIBERBRAÇO ESQUERDO 1","t":"t","r":[35.0,615.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO ESQUERDO 1"},{"k":"DADOS CIBERBRAÇO ESQUERDO 1","t":"t","r":[245.0,615.0,295.0,30.0],"c":0,"pdf":"DADOS 7","f":18,"lab":"DADOS CIBERBRAÇO ESQUERDO 1"},{"k":"CIBERBRAÇO ESQUERDO 2","t":"t","r":[35.0,650.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO ESQUERDO 2"},{"k":"DADOS CIBERBRAÇO ESQUERDO 2","t":"t","r":[245.0,650.0,295.0,30.0],"c":0,"pdf":"DADOS 8","f":18,"lab":"DADOS CIBERBRAÇO ESQUERDO 2"},{"k":"CIBERBRAÇO ESQUERDO 3","t":"t","r":[35.0,685.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO ESQUERDO 3"},{"k":"DADOS CIBERBRAÇO ESQUERDO 3","t":"t","r":[245.0,685.0,295.0,30.0],"c":0,"pdf":"DADOS 9","f":18,"lab":"DADOS CIBERBRAÇO ESQUERDO 3"},{"k":"CIBERBRAÇO ESQUERDO 4","t":"t","r":[35.0,720.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO ESQUERDO 4"},{"k":"DADOS CIBERBRAÇO ESQUERDO 4","t":"t","r":[245.0,720.0,295.0,30.0],"c":0,"pdf":"DADOS 10","f":18,"lab":"DADOS CIBERBRAÇO ESQUERDO 4"},{"k":"CIBERPERNA ESQUERDA 1","t":"t","r":[35.0,805.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA ESQUERDA 1"},{"k":"DADOS CIBERPERNA ESQUERDA 1","t":"t","r":[245.0,805.0,295.0,30.0],"c":0,"pdf":"DADOS 11","f":18,"lab":"DADOS CIBERPERNA ESQUERDA 1"},{"k":"CIBERPERNA ESQUERDA 2","t":"t","r":[35.0,840.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA ESQUERDA 2"},{"k":"DADOS CIBERPERNA ESQUERDA 2","t":"t","r":[245.0,840.0,295.0,30.0],"c":0,"pdf":"DADOS 12","f":18,"lab":"DADOS CIBERPERNA ESQUERDA 2"},{"k":"CIBERPERNA ESQUERDA 3","t":"t","r":[35.0,875.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA ESQUERDA 3"},{"k":"DADOS CIBERPERNA ESQUERDA 3","t":"t","r":[245.0,875.0,295.0,30.0],"c":0,"pdf":"DADOS 13","f":18,"lab":"DADOS CIBERPERNA ESQUERDA 3"},{"k":"EQUIPAMENTO NEURAL 1","t":"t","r":[855.0,235.0,205.0,30.0],"c":0,"f":18,"lab":"EQUIPAMENTO NEURAL 1"},{"k":"DADOS EQUIPAMENTO NEURAL 1","t":"t","r":[1065.0,235.0,295.0,30.0],"c":0,"pdf":"DADOS 14","f":18,"lab":"DADOS EQUIPAMENTO NEURAL 1"},{"k":"EQUIPAMENTO NEURAL 2","t":"t","r":[855.0,270.0,205.0,30.0],"c":0,"f":18,"lab":"EQUIPAMENTO NEURAL 2"},{"k":"DADOS EQUIPAMENTO NEURAL 2","t":"t","r":[1065.0,270.0,295.0,30.0],"c":0,"pdf":"DADOS 15","f":18,"lab":"DADOS EQUIPAMENTO NEURAL 2"},{"k":"EQUIPAMENTO NEURAL 3","t":"t","r":[855.0,305.0,205.0,30.0],"c":0,"f":18,"lab":"EQUIPAMENTO NEURAL 3"},{"k":"DADOS EQUIPAMENTO NEURAL 3","t":"t","r":[1065.0,305.0,295.0,30.0],"c":0,"pdf":"DADOS 16","f":18,"lab":"DADOS EQUIPAMENTO NEURAL 3"},{"k":"EQUIPAMENTO NEURAL 4","t":"t","r":[855.0,340.0,205.0,30.0],"c":0,"f":18,"lab":"EQUIPAMENTO NEURAL 4"},{"k":"DADOS EQUIPAMENTO NEURAL 4","t":"t","r":[1065.0,340.0,295.0,30.0],"c":0,"pdf":"DADOS 17","f":18,"lab":"DADOS EQUIPAMENTO NEURAL 4"},{"k":"EQUIPAMENTO NEURAL 5","t":"t","r":[855.0,375.0,205.0,30.0],"c":0,"f":18,"lab":"EQUIPAMENTO NEURAL 5"},{"k":"DADOS EQUIPAMENTO NEURAL 5","t":"t","r":[1065.0,375.0,295.0,30.0],"c":0,"pdf":"DADOS 18","f":18,"lab":"DADOS EQUIPAMENTO NEURAL 5"},{"k":"CIBERÓPTICO DIREITO 1","t":"t","r":[855.0,460.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO DIREITO 1"},{"k":"DADOS CIBERÓPTICO DIREITO 1","t":"t","r":[1065.0,460.0,295.0,30.0],"c":0,"pdf":"DADOS 19","f":18,"lab":"DADOS CIBERÓPTICO DIREITO 1"},{"k":"CIBERÓPTICO DIREITO 2","t":"t","r":[855.0,495.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO DIREITO 2"},{"k":"DADOS CIBERÓPTICO DIREITO 2","t":"t","r":[1065.0,495.0,295.0,30.0],"c":0,"pdf":"DADOS 20","f":18,"lab":"DADOS CIBERÓPTICO DIREITO 2"},{"k":"CIBERÓPTICO DIREITO 3","t":"t","r":[855.0,530.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO DIREITO 3"},{"k":"DADOS CIBERÓPTICO DIREITO 3","t":"t","r":[1065.0,530.0,295.0,30.0],"c":0,"pdf":"DADOS 21","f":18,"lab":"DADOS CIBERÓPTICO DIREITO 3"},{"k":"CIBERBRAÇO DIREITO 1","t":"t","r":[855.0,615.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO DIREITO 1"},{"k":"DADOS CIBERBRAÇO DIREITO 1","t":"t","r":[1065.0,615.0,295.0,30.0],"c":0,"pdf":"DADOS 22","f":18,"lab":"DADOS CIBERBRAÇO DIREITO 1"},{"k":"CIBERBRAÇO DIREITO 2","t":"t","r":[855.0,650.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO DIREITO 2"},{"k":"DADOS CIBERBRAÇO DIREITO 2","t":"t","r":[1065.0,650.0,295.0,30.0],"c":0,"pdf":"DADOS 23","f":18,"lab":"DADOS CIBERBRAÇO DIREITO 2"},{"k":"CIBERBRAÇO DIREITO 3","t":"t","r":[855.0,685.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO DIREITO 3"},{"k":"DADOS CIBERBRAÇO DIREITO 3","t":"t","r":[1065.0,685.0,295.0,30.0],"c":0,"pdf":"DADOS 24","f":18,"lab":"DADOS CIBERBRAÇO DIREITO 3"},{"k":"CIBERBRAÇO DIREITO 4","t":"t","r":[855.0,720.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO DIREITO 4"},{"k":"DADOS CIBERBRAÇO DIREITO 4","t":"t","r":[1065.0,720.0,295.0,30.0],"c":0,"pdf":"DADOS 25","f":18,"lab":"DADOS CIBERBRAÇO DIREITO 4"},{"k":"CIBERPERNA DIREITA 1","t":"t","r":[855.0,805.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA DIREITA 1"},{"k":"DADOS CIBERPERNA DIREITA 1","t":"t","r":[1065.0,805.0,295.0,30.0],"c":0,"pdf":"DADOS 26","f":18,"lab":"DADOS CIBERPERNA DIREITA 1"},{"k":"CIBERPERNA DIREITA 2","t":"t","r":[855.0,840.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA DIREITA 2"},{"k":"DADOS CIBERPERNA DIREITA 2","t":"t","r":[1065.0,840.0,295.0,30.0],"c":0,"pdf":"DADOS 27","f":18,"lab":"DADOS CIBERPERNA DIREITA 2"},{"k":"CIBERPERNA DIREITA 3","t":"t","r":[855.0,875.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA DIREITA 3"},{"k":"DADOS CIBERPERNA DIREITA 3","t":"t","r":[1065.0,875.0,295.0,30.0],"c":0,"pdf":"DADOS 28","f":18,"lab":"DADOS CIBERPERNA DIREITA 3"},{"k":"CYBERWARE INTERNO 1","t":"t","r":[1380.0,70.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 1"},{"k":"DADOS CYBERWARE INTERNO 1","t":"t","r":[1590.0,70.0,295.0,25.0],"c":0,"pdf":"DADOS 29","f":16,"lab":"DADOS CYBERWARE INTERNO 1"},{"k":"CYBERWARE INTERNO 2","t":"t","r":[1380.0,100.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 2"},{"k":"DADOS CYBERWARE INTERNO 2","t":"t","r":[1590.0,100.0,295.0,25.0],"c":0,"pdf":"DADOS 30","f":16,"lab":"DADOS CYBERWARE INTERNO 2"},{"k":"CYBERWARE INTERNO 3","t":"t","r":[1380.0,130.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 3"},{"k":"DADOS CYBERWARE INTERNO 3","t":"t","r":[1590.0,130.0,295.0,25.0],"c":0,"pdf":"DADOS 31","f":16,"lab":"DADOS CYBERWARE INTERNO 3"},{"k":"CYBERWARE INTERNO 4","t":"t","r":[1380.0,160.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 4"},{"k":"DADOS CYBERWARE INTERNO 4","t":"t","r":[1590.0,160.0,295.0,25.0],"c":0,"pdf":"DADOS 32","f":16,"lab":"DADOS CYBERWARE INTERNO 4"},{"k":"CYBERWARE INTERNO 5","t":"t","r":[1380.0,190.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 5"},{"k":"DADOS CYBERWARE INTERNO 5","t":"t","r":[1590.0,190.0,295.0,25.0],"c":0,"pdf":"DADOS 33","f":16,"lab":"DADOS CYBERWARE INTERNO 5"},{"k":"CYBERWARE INTERNO 6","t":"t","r":[1380.0,220.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 6"},{"k":"DADOS CYBERWARE INTERNO 6","t":"t","r":[1590.0,220.0,295.0,25.0],"c":0,"pdf":"DADOS 34","f":16,"lab":"DADOS CYBERWARE INTERNO 6"},{"k":"CYBERWARE INTERNO 7","t":"t","r":[1380.0,250.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 7"},{"k":"DADOS CYBERWARE INTERNO 7","t":"t","r":[1590.0,250.0,295.0,25.0],"c":0,"pdf":"DADOS 35","f":16,"lab":"DADOS CYBERWARE INTERNO 7"},{"k":"CYBERWARE EXTERNO 1","t":"t","r":[1380.0,325.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 1"},{"k":"DADOS CYBERWARE EXTERNO 1","t":"t","r":[1590.0,325.0,295.0,25.0],"c":0,"pdf":"DADOS 36","f":16,"lab":"DADOS CYBERWARE EXTERNO 1"},{"k":"CYBERWARE EXTERNO 2","t":"t","r":[1380.0,355.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 2"},{"k":"DADOS CYBERWARE EXTERNO 2","t":"t","r":[1590.0,355.0,295.0,25.0],"c":0,"pdf":"DADOS 37","f":16,"lab":"DADOS CYBERWARE EXTERNO 2"},{"k":"CYBERWARE EXTERNO 3","t":"t","r":[1380.0,385.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 3"},{"k":"DADOS CYBERWARE EXTERNO 3","t":"t","r":[1590.0,385.0,295.0,25.0],"c":0,"pdf":"DADOS 38","f":16,"lab":"DADOS CYBERWARE EXTERNO 3"},{"k":"CYBERWARE EXTERNO 4","t":"t","r":[1380.0,415.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 4"},{"k":"DADOS CYBERWARE EXTERNO 4","t":"t","r":[1590.0,415.0,295.0,25.0],"c":0,"pdf":"DADOS 39","f":16,"lab":"DADOS CYBERWARE EXTERNO 4"},{"k":"CYBERWARE EXTERNO 5","t":"t","r":[1380.0,445.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 5"},{"k":"DADOS CYBERWARE EXTERNO 5","t":"t","r":[1590.0,445.0,295.0,25.0],"c":0,"pdf":"DADOS 40","f":16,"lab":"DADOS CYBERWARE EXTERNO 5"},{"k":"CYBERWARE EXTERNO 6","t":"t","r":[1380.0,475.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 6"},{"k":"DADOS CYBERWARE EXTERNO 6","t":"t","r":[1590.0,475.0,295.0,25.0],"c":0,"pdf":"DADOS 41","f":16,"lab":"DADOS CYBERWARE EXTERNO 6"},{"k":"CYBERWARE EXTERNO 7","t":"t","r":[1380.0,505.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 7"},{"k":"DADOS CYBERWARE EXTERNO 7","t":"t","r":[1590.0,505.0,295.0,25.0],"c":0,"pdf":"DADOS 42","f":16,"lab":"DADOS CYBERWARE EXTERNO 7"},{"k":"CIBERMODA 1","t":"t","r":[1380.0,580.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 1"},{"k":"DADOS CIBERMODA 1","t":"t","r":[1590.0,580.0,295.0,25.0],"c":0,"pdf":"DADOS 43","f":16,"lab":"DADOS CIBERMODA 1"},{"k":"CIBERMODA 2","t":"t","r":[1380.0,610.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 2"},{"k":"DADOS CIBERMODA 2","t":"t","r":[1590.0,610.0,295.0,25.0],"c":0,"pdf":"DADOS 44","f":16,"lab":"DADOS CIBERMODA 2"},{"k":"CIBERMODA 3","t":"t","r":[1380.0,640.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 3"},{"k":"DADOS CIBERMODA 3","t":"t","r":[1590.0,640.0,295.0,25.0],"c":0,"pdf":"DADOS 45","f":16,"lab":"DADOS CIBERMODA 3"},{"k":"CIBERMODA 4","t":"t","r":[1380.0,670.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 4"},{"k":"DADOS CIBERMODA 4","t":"t","r":[1590.0,670.0,295.0,25.0],"c":0,"pdf":"DADOS 46","f":16,"lab":"DADOS CIBERMODA 4"},{"k":"CIBERMODA 5","t":"t","r":[1380.0,700.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 5"},{"k":"DADOS CIBERMODA 5","t":"t","r":[1590.0,700.0,295.0,25.0],"c":0,"pdf":"DADOS 47","f":16,"lab":"DADOS CIBERMODA 5"},{"k":"CIBERMODA 6","t":"t","r":[1380.0,730.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 6"},{"k":"DADOS CIBERMODA 6","t":"t","r":[1590.0,730.0,295.0,25.0],"c":0,"pdf":"DADOS 48","f":16,"lab":"DADOS CIBERMODA 6"},{"k":"CIBERMODA 7","t":"t","r":[1380.0,760.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 7"},{"k":"DADOS CIBERMODA 7","t":"t","r":[1590.0,760.0,295.0,25.0],"c":0,"pdf":"DADOS 49","f":16,"lab":"DADOS CIBERMODA 7"},{"k":"BORGWARE 1","t":"t","r":[1380.0,835.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 1"},{"k":"DADOS BORGWARE 1","t":"t","r":[1590.0,835.0,295.0,25.0],"c":0,"pdf":"DADOS 50","f":16,"lab":"DADOS BORGWARE 1"},{"k":"BORGWARE 2","t":"t","r":[1380.0,865.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 2"},{"k":"DADOS BORGWARE 2","t":"t","r":[1590.0,865.0,295.0,25.0],"c":0,"pdf":"DADOS 51","f":16,"lab":"DADOS BORGWARE 2"},{"k":"BORGWARE 3","t":"t","r":[1380.0,895.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 3"},{"k":"DADOS BORGWARE 3","t":"t","r":[1590.0,895.0,295.0,25.0],"c":0,"pdf":"DADOS 52","f":16,"lab":"DADOS BORGWARE 3"},{"k":"BORGWARE 4","t":"t","r":[1380.0,925.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 4"},{"k":"DADOS BORGWARE 4","t":"t","r":[1590.0,925.0,295.0,25.0],"c":0,"pdf":"DADOS 53","f":16,"lab":"DADOS BORGWARE 4"},{"k":"BORGWARE 5","t":"t","r":[1380.0,955.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 5"},{"k":"DADOS BORGWARE 5","t":"t","r":[1590.0,955.0,295.0,25.0],"c":0,"pdf":"DADOS 54","f":16,"lab":"DADOS BORGWARE 5"},{"k":"BORGWARE 6","t":"t","r":[1380.0,985.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 6"},{"k":"DADOS BORGWARE 6","t":"t","r":[1590.0,985.0,295.0,25.0],"c":0,"pdf":"DADOS 55","f":16,"lab":"DADOS BORGWARE 6"},{"k":"BORGWARE 7","t":"t","r":[1380.0,1015.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 7"},{"k":"DADOS BORGWARE 7","t":"t","r":[1590.0,1015.0,295.0,25.0],"c":0,"pdf":"DADOS 56","f":16,"lab":"DADOS BORGWARE 7"}]};

function buildPdfPages() {
  for (const [pi, list] of Object.entries(FIELDMAP)) {
    const layer = $(`#layer-${pi}`);
    for (const d of list) {
      const [x, y, w, h] = d.r;
      const pos = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
      if (d.t === 'img') {
        const box = el('div', 'portrait');
        box.id = 'portrait'; box.style.cssText = pos;
        box.setAttribute('role', 'button'); box.tabIndex = 0;
        box.setAttribute('aria-label', 'Enviar imagem do personagem');
        box.append(el('span', 'ph', 'Clique para enviar a imagem do personagem'));
        const img = el('img'); img.id = 'portrait-img'; img.alt = 'Imagem do personagem';
        box.append(img); layer.append(box);
        continue;
      }
      if (d.t === 'atr' || d.t === 'base') {
        const s = el('span', `calc ${d.t}`);
        s.style.cssText = `${pos};font-size:${d.f}px`;
        if (d.t === 'atr') s.dataset.stat = d.s; else s.dataset.nvlf = d.nk;
        layer.append(s);
        continue;
      }
      const box = el('div', 'fx' + (d.c ? ' c' : '') + (d.t === 'c' ? ' chk' : ''));
      box.style.cssText = pos;
      box.dataset.label = d.lab || d.k;
      let inp;
      if (d.t === 'a') inp = el('textarea');
      else { inp = el('input'); inp.type = d.t === 'n' ? 'number' : d.t === 'c' ? 'checkbox' : 'text'; }
      inp.dataset.f = d.k;
      inp.setAttribute('aria-label', d.lab || d.k);
      if (d.pdf) inp.dataset.pdf = d.pdf;
      if (d.t !== 'c') inp.style.fontSize = `${d.f}px`;
      if (d.stat) { inp.dataset.stat = d.k; inp.min = 0; }
      if (d.nvl) { inp.dataset.nvl = ''; inp.dataset.atr = d.s; inp.min = 0; }
      box.append(inp);
      layer.append(box);
    }
  }
}

/* ATR/BASE: o atributo de cada perícia e o total (nível + atributo) */
let baseCells = null;
function recalcCpr() {
  const stats = {};
  for (const s of document.querySelectorAll('input[data-stat]')) stats[s.dataset.stat] = parseInt(s.value, 10) || 0;
  // EMP: as perícias usam só o valor atual (o número grande), que cai com a Humanidade. As chaves salvas são
  // as de antes: "EMP TOTAL" guarda o atual (grande) e "EMP" guarda o máximo (o quadrado pequeno, "DE")
  const empAtual = document.querySelector('input[data-f="EMP TOTAL"]');
  if (empAtual) stats.EMP = parseInt(empAtual.value, 10) || 0;
  for (const c of document.querySelectorAll('.calc.atr')) c.textContent = stats[c.dataset.stat] || '';
  if (!baseCells) baseCells = Array.from(document.querySelectorAll('.calc.base'))
    .map(c => [c, document.querySelector(`input[data-f="${CSS.escape(c.dataset.nvlf)}"]`)]);
  for (const [c, n] of baseCells) {
    if (!n) continue;
    const total = (parseInt(n.value, 10) || 0) + (stats[n.dataset.atr] || 0);
    c.textContent = total || '';
  }
}

registrarFicha('cpr', {
  montar: buildPdfPages,
  recalcular: recalcCpr,
  gatilhoCalculo: 'input[data-stat], input[data-nvl], input[data-f="EMP TOTAL"]', // campos que mudam os valores calculados
});
/* Criação rápida (scripts/criacao/): o que é do Cyberpunk RED. A ficha não faz sozinha as contas que dependem dos
   atributos; quando uma etapa do mestre mexe num deles, a criação refaz essas contas (a não ser que a própria etapa
   ponha o valor). Os campos COOL, FVO e TCO aparecem na ficha como CAR, VON e BODY.
   modelo: a criação do jeito do livro (os 3 jeitos, Papéis, Lifepath, atributos, perícias, modelo do Papel, compras,
   estilo de vida, com as páginas), a de todo mundo até cada um mudar (e a que vai pra mesa de quem é mestre). As
   roletas e as tabelas por Papel vêm vazias: nada do texto do livro vai no site. Cada uma diz onde está a tabela no
   livro (livro: { pag, tab, col }) e o guia lê do PDF da pessoa na hora; o mestre também pode preencher com "Ler a
   tabela". versao: subir quando o modelo mudar (quem está com o de antes, sem etapas próprias, passa pro novo:
   dados.js).
   porOpcao: como as tabelas "por Papel" do livro (perícias, armas, equipamento, cyberware) caem na ficha. */
(function () {
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\(x\d\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const PERICIAS = () => {
    const m = SISTEMA.criacao && SISTEMA.criacao.modelo, e = m && m.etapas.find((x) => x.id === 'per-pc'), b = e && e.blocos.find((x) => x.tipo === 'pontos');
    return b ? b.itens : [];
  };
  // o livro chama algumas perícias de outro jeito que a ficha (a tradução da ficha é a oficial)
  const OUTRO_NOME = [
    [/^conversa/, 'NVL 50 SOCIAIS'], [/^(linguagem|idioma).*rua/, 'NVL SUB IDIOMA DAS RUAS'], [/^especialista local.*casa/, 'NVL SUB SUA CASA'],
    [/^armas? de uma mao/, 'NVL 46 ARMAS A'], [/^tocar instrumento/, 'NVL SUB INSTRUMENTO 1'], [/guarda roupa|roupa e estilo/, 'NVL 57 SOCIAIS'],
    [/^disparo automatico|^automatica/, 'NVL 45 ARMAS A'], [/^resist\w* (a )?tortura/, 'NVL 10 CORPORAIS'], [/^armas? de ombro/, 'NVL 48 ARMAS B'],
    [/^ta(c)?ticas?$/, 'NVL 35 EDUCAÇÃO B'], [/^(esconder|ocultar).*revelar/, 'NVL 2 ATENÇÃO'], [/^c[iy]bertecnologia/, 'NVL 60 TÉCNICAS'],
    [/^tecnologia ele(c)?tronica|^eletronica/, 'NVL 62 TÉCNICAS'], [/^pesquisa (em )?bibliotec/, 'NVL 29 EDUCAÇÃO B'],
    [/^tecnologia de veiculos? terrestres?/, 'NVL 65 TÉCNICAS'], [/^ciencias?/, 'NVL SUB CIÊNCIA 1'], [/^tecnologia de armas/, 'NVL 72 TÉCNICAS'],
    [/^paramedic/, 'NVL 67 TÉCNICAS'], [/^subornar|^suborno/, 'NVL 49 SOCIAIS'], [/^fotografia/, 'NVL 68 TÉCNICAS'],
    [/com animais/, 'NVL 17 EDUCAÇÃO A'], [/^dirigir veiculos? terrestres?/, 'NVL 12 CONDUÇÃO'], [/^deduc?cao/, 'NVL 23 EDUCAÇÃO A'],
  ];
  function pericia(nome) {
    const n = norm(nome);
    const s = OUTRO_NOME.find(([re]) => re.test(n));
    if (s) return s[1];
    const it = PERICIAS().find((i) => norm(i.nome.replace(/\(.*\)/, '')) === n.replace(/\s+/g, ' '));
    return it ? it.campo : null;
  }
  const custo = (campo) => { const it = PERICIAS().find((i) => i.campo === campo); return (it && it.custo) || 1; };

  // o livro quebra linhas de um jeito que só sabendo do que se trata: "Armadura Corporal" / "Blindagem Leve (SP11)",
  // "Munição Básica de Pistola" / "Muito Pesada x50"
  const NOVO = /^(Armadura|Arma\b|Pistola|Rifle|Espingarda|Gr[ae]nada|Escudo|Muni[cç][aã]o)/i;
  const seguir = (item, linha) => !NOVO.test(linha) && ((/^Muni[cç][aã]o/i.test(item.split(/\sou\s/).pop()) && !/x\d+\s*$/i.test(item))
    || (/^Armadura/i.test(item) && !/SP\s*\d+/i.test(item))
    || /^(Muito|Pesad[ao]|Leve|M[eé]di[ao]|B[aá]sic[ao]|Incendi[aá]ri[ao]|Blindagem|Espelhados|Superior|Inferior|Speedware)\b/.test(linha));

  // onde cada cyberware cai na ficha
  const CYBER = [
    [/link neural|plugs? de interface|sandevistan|kerenzikov|chipware|soquete|processador|braindance/i, 'EQUIPAMENTO NEURAL', 5],
    [/cyber ?audio|ciberaudio|audi[cç][aã]o|gravador de [aá]udio|analisador de estresse|detector de r[aá]dio|scrambler|rastreador/i, 'CIBERÁUDIO', 3],
    [/cyber ?olho|ciberolho|vis[aã]o|lente de aumento|tele[oó]ptic|anti.?ofusc|c[aâ]mera/i, 'CIBERÓPTICO ESQUERDO', 3],
    [/biomonitor|chemskin|tech ?cabelo|tatuagem|lentes de contato|rel[oó]gio subd|cabelo|unhas/i, 'CIBERMODA', 7],
    [/wolvers|ferramenta embutida|bra[cç]o|m[aã]o/i, 'CIBERBRAÇO DIREITO', 4],
    [/coldre|bolso subd|pele|armadura subd/i, 'CYBERWARE EXTERNO', 7],
  ];
  // os itens escolhidos (com o "ou" já resolvido) → campos da ficha
  function itens(destino, lista, perda) {
    const out = [], conta = {};
    const por = (base, max, v, nome) => { const n = (conta[base] = (conta[base] || 0) + 1); if (n <= max) out.push({ campo: `${base} ${n}`, nome, v }); return n; };
    if (destino === 'armas') {
      const armas = [], municoes = [];
      for (const t of lista) {
        if (/^armadura|escudo/i.test(t)) {
          const sp = /\(?\s*SP\s*(\d+)\s*\)?/i.exec(t), nome = t.replace(/\(?\s*SP\s*\d+\s*\)?/i, '').trim();
          const n = por('ARMADURA', 4, nome, 'Armadura');
          if (sp && n <= 4) out.push({ campo: `PB ${n}`, nome: 'PB', v: sp[1] });
        } else if (/^muni[cç][aã]o/i.test(t)) municoes.push(t);
        else if (armas.length < 6) { armas.push(t); por('ARMA', 6, t, 'Arma'); }
      }
      // a munição vai na linha da arma que ela serve (o nome da arma está no nome da munição)
      const usada = new Set(), sobra = [];
      for (const m of municoes) {
        const nm = norm(m), i = armas.findIndex((a, k) => !usada.has(k) && nm.includes(norm(a)));
        const j = i >= 0 ? i : armas.findIndex((a, k) => !usada.has(k) && norm(a).split(' ').some((w) => w.length > 4 && nm.includes(w)));
        if (j >= 0) { usada.add(j); out.push({ campo: `MUNIÇÃO ${j + 1}`, nome: 'Munição', v: m }); } else sobra.push(m);
      }
      if (sobra.length) out.push({ campo: 'MUNIÇÃO', nome: 'Munição', v: sobra.join(' · ') });
    } else if (destino === 'equipamento') {
      for (const t of lista) por('EQUIPAMENTO', 19, t, 'Equipamento');
    } else if (destino === 'cyberware') {
      for (const t of lista) {
        const c = CYBER.find(([re]) => re.test(t)) || [null, 'CYBERWARE INTERNO', 7];
        por(c[1], c[2], t, 'Cyberware');
      }
    } else if (destino === 'pericias') {
      for (const t of lista) { const c = pericia(t); if (c) out.push({ campo: c, nome: t, v: '' }); }
    }
    if (perda && perda.hum) out.push({ campo: '__PERDA_HUM', nome: 'Humanidade perdida', v: String(perda.hum) });
    if (perda && perda.emp) out.push({ campo: '__PERDA_EMP', nome: 'EMP perdida', v: String(perda.emp) });
    return out;
  }

  // v4: o remendo que põe a criação no caminho do livro mexendo só no que mudou: tira as explicações do Lifepath e dos
  // Atributos (as que vieram do modelo), põe os fluxogramas nos Lifepaths dos Papéis (guardando as linhas lidas do PDF),
  // troca as Perícias do Edgerunners, junta "Modelo do Papel" e "Equipamento" no modelo novo e põe o Estilo de Vida.
  // Etapa que o mestre apagou não volta; as próprias dele ficam (no fim).
  const ETAPAS_V3 = ['papel', 'lifepath', 'lp-rockerboy', 'lp-solo', 'lp-netrunner', 'lp-tech', 'lp-medtech', 'lp-mídia', 'lp-exec', 'lp-lawman', 'lp-fixer', 'lp-nômade',
    'atr-pc', 'atr-rockerboy', 'atr-solo', 'atr-netrunner', 'atr-tech', 'atr-medtech', 'atr-mídia', 'atr-exec', 'atr-lawman', 'atr-fixer', 'atr-nômade', 'per-pc', 'per-er', 'modelo-rr', 'equip', 'compras'];
  const TEXTOS_V3 = /^(A história do personagem:|A parte do Lifepath que é só d|Divida os pontos entre os 10 atributos|Gire ou marque uma linha da tabela de atributos)/;
  function remendo4(c) {
    const novo = window.__criacaoDados.limpar(SISTEMA.criacao.modelo);
    const tem = (chave) => { const [eid, bid] = chave.split(':'), e = c.etapas.find((x) => x.id === eid); return !!(e && e.blocos.some((b) => b.id === bid)); };
    const fora = new Set(['modelo-rr', 'equip']);
    const out = [];
    for (const n of novo.etapas) {
      const velha = c.etapas.find((x) => x.id === n.id);
      if (velha) {
        if (TEXTOS_V3.test(velha.texto || '')) velha.texto = '';
        // Lifepath de Papel e Perícias do Edgerunners: os blocos novos (as roletas guardam as linhas que o mestre leu)
        if (/^lp-/.test(n.id) || n.id === 'per-er') {
          velha.blocos = n.blocos.map((b) => { const vb = velha.blocos.find((x) => x.id === b.id && x.tipo === b.tipo); return b.tipo === 'roleta' && vb && vb.linhas.length ? { ...b, linhas: vb.linhas } : b; });
          if (n.id === 'per-er') velha.texto = n.texto;
        }
        out.push(velha);
      } else if (!ETAPAS_V3.includes(n.id) && [...n.conds, ...n.blocos.flatMap((b) => (b.escolha ? [{ bloco: b.escolha }] : []))].every((x) => tem(x.bloco))) out.push(n);
    }
    const proprias = c.etapas.filter((x) => !fora.has(x.id) && !novo.etapas.some((y) => y.id === x.id));
    c.etapas.splice(0, c.etapas.length, ...out, ...proprias);
  }

  registrarCriacao('cpr', {
    // versao 2 trocou a criação inteira (tabelas do livro); as outras são remendos: só o que mudou, sem perder o que o
    // mestre mexeu
    versao: 5,
    troca: 2,
    // de que versão é uma criação guardada (a da mesa não tem marca): com "Equipamento" ou "Modelo do Papel" do jeito
    // antigo e sem o "Modelo do Papel" novo (as listas do Papel, com as escolhas de kit), é da 3; senão, 0 (em dia)
    antiga(c) {
      const ids = new Set(c.etapas.map((e) => e.id));
      return !ids.has('modelo') && (ids.has('equip') || ids.has('modelo-rr')) ? 3 : 0;
    },
    remendos: {
      3: (c) => { // o nome do personagem: "Opcional" no lugar de "Dá pra deixar pra depois"
        const e = c.etapas.find((x) => x.id === 'papel'), b = e && e.blocos.find((x) => x.id === 'nome');
        if (b && b.dica === 'Dá pra deixar pra depois') b.dica = 'Opcional';
      },
      4: remendo4, // o caminho do livro (fluxogramas do Lifepath, perícias e modelo do Papel lidos do PDF, estilo de vida)
      5: (c) => { // a Região cultural antes da Língua de origem (a língua sai das da região), como no livro
        const e = c.etapas.find((x) => x.id === 'lifepath');
        if (!e) return;
        const io = e.blocos.findIndex((b) => b.id === 'origem' && b.tipo === 'roleta'), il = e.blocos.findIndex((b) => b.id === 'lingua' && b.tipo === 'livre');
        if (io > il && il >= 0) e.blocos.splice(il, 0, e.blocos.splice(io, 1)[0]);
        const l = e.blocos.find((b) => b.id === 'lingua' && b.tipo === 'livre');
        if (l && l.nome === 'Língua de origem (da sua região)') l.nome = 'Língua de origem';
      },
    },
    modelo: {"v":2,"etapas":[{"id":"papel","nome":"Papel","texto":"O Papel é a profissão do personagem em Night City. A habilidade do Papel começa no nível 4.","blocos":[{"tipo":"livre","id":"nome","nome":"Nome do personagem","campo":"NOME","dica":"Opcional"},{"tipo":"escolha","id":"jeito","nome":"Jeito de criar","campo":"","opcoes":["Ratos de Rua | SOBRE = Utilize personagens pré-montados, com atributos, perícias e equipamentos definidos. É a maneira mais rápida e simples de começar a jogar.","Edgerunners | SOBRE = Permite escolher entre diferentes opções de atributos, perícias e equipamentos, oferecendo mais liberdade sem precisar criar tudo do zero.","Pacote Completo | SOBRE = Permite criar seu personagem do zero, escolhendo livremente seus atributos, perícias, equipamentos e outros detalhes. É a opção com maior liberdade de personalização."]},{"tipo":"escolha","id":"papel","nome":"Papel","campo":"PAPEL","opcoes":["Rockerboy | HABILIDADE DO PAPEL = Impacto Carismático | NIVEL = 4 | SOBRE = Artistas, músicos e celebridades que usam sua influência para inspirar pessoas, desafiar o sistema e provocar mudanças na sociedade.","Solo | HABILIDADE DO PAPEL = Consciência de Combate | NIVEL = 4 | SOBRE = Mercenários e combatentes profissionais, especializados em armas, combate e trabalhos perigosos.","Netrunner | HABILIDADE DO PAPEL = Interface | NIVEL = 4 | SOBRE = Especialistas em tecnologia capazes de invadir sistemas, roubar informações e manipular redes digitais.","Tech | HABILIDADE DO PAPEL = Artífice | NIVEL = 4 | SOBRE = Inventores, mecânicos e especialistas em tecnologia que constroem, consertam e modificam equipamentos.","Medtech | HABILIDADE DO PAPEL = Medicina | NIVEL = 4 | SOBRE = Profissionais da medicina que tratam ferimentos, realizam cirurgias e mantêm as pessoas vivas em uma cidade onde a saúde é um luxo.","Mídia | HABILIDADE DO PAPEL = Credibilidade | NIVEL = 4 | SOBRE = Jornalistas e investigadores que buscam a verdade, revelam segredos e expõem a corrupção das grandes corporações.","Exec | HABILIDADE DO PAPEL = Trabalho em Equipe | NIVEL = 4 | SOBRE = Executivos corporativos que usam o dinheiro e o poder da empresa, e uma equipe de confiança, para subir na carreira a qualquer custo.","Lawman | HABILIDADE DO PAPEL = Reforços | NIVEL = 4 | SOBRE = Policiais, xerifes e agentes da lei que tentam manter alguma ordem numa cidade sem lei, chamando reforços quando a coisa aperta.","Fixer | HABILIDADE DO PAPEL = Operador | NIVEL = 4 | SOBRE = Negociadores e atravessadores que conectam pessoas, conseguem o que ninguém mais consegue e vivem dos seus contatos no mercado negro.","Nômade | HABILIDADE DO PAPEL = Moto | NIVEL = 4 | SOBRE = Membros de famílias que vivem na estrada, mestres em veículos e leais ao seu clã acima de tudo."]},{"tipo":"pagina","id":"p1","nome":"Os 3 jeitos de criar","pag":40},{"tipo":"pagina","id":"p2","nome":"Os Papéis","pag":29}]},{"id":"lifepath","nome":"Lifepath","texto":"","blocos":[{"tipo":"roleta","id":"origem","nome":"Região cultural","dado":10,"campo":"ORIGENS CULTURAIS","linhas":[],"livro":{"pag":45,"tab":0,"col":0}},{"tipo":"livre","id":"lingua","nome":"Língua de origem","campo":"IDIOMA 1","dica":"A língua da sua região cultural","livro":{"pag":45,"tab":0,"col":1,"segue":"origem"}},{"tipo":"valor","id":"lingua4","campo":"NVL SUB IDIOMA 1","valor":"4","modo":"definir"},{"tipo":"roleta","id":"personalidade","nome":"Personalidade","dado":10,"campo":"PERSONALIDADE","linhas":[],"livro":{"pag":46,"tab":0,"col":0}},{"tipo":"roleta","id":"roupa","nome":"Estilo de roupa","dado":10,"campo":"ESTILO DAS ROUPAS","linhas":[],"livro":{"pag":47,"tab":0,"col":0}},{"tipo":"roleta","id":"cabelo","nome":"Penteado","dado":10,"campo":"ESTILO DO CABELO","linhas":[],"livro":{"pag":47,"tab":0,"col":1}},{"tipo":"roleta","id":"adorno","nome":"Adorno que nunca tira","dado":10,"campo":"ESTILO DAS ROUPAS+","linhas":[],"livro":{"pag":47,"tab":1,"col":0}},{"tipo":"roleta","id":"valoriza","nome":"O que mais valoriza","dado":10,"campo":"O QUE VOCÊ MAIS VALORIZA?","linhas":[],"livro":{"pag":48,"tab":0,"col":0}},{"tipo":"roleta","id":"pessoas","nome":"O que acha das pessoas","dado":10,"campo":"QUAL A SUA OPINIÃO EM RELAÇÃO A MAIORIA DAS PESSOAS?","linhas":[],"livro":{"pag":48,"tab":0,"col":1}},{"tipo":"roleta","id":"pessoa","nome":"Pessoa mais importante","dado":10,"campo":"PESSOA QUE MAIS VALORIZA","linhas":[],"livro":{"pag":48,"tab":1,"col":0}},{"tipo":"roleta","id":"posse","nome":"Posse mais valiosa","dado":10,"campo":"OBJETO QUE MAIS VALORIZA","linhas":[],"livro":{"pag":48,"tab":2,"col":0}},{"tipo":"roleta","id":"familia","nome":"Background familiar","dado":10,"campo":"ANTECEDENTE FAMILIAR","linhas":[{"de":1,"ate":1,"txt":"Executivos Corporativos | SOBRE = Famílias extremamente ricas e poderosas, com acesso a luxo, segurança particular e educação de elite."},{"de":2,"ate":2,"txt":"Gerentes Corporativos | SOBRE = Famílias de classe alta, com casas confortáveis, carros e acesso à educação particular ou corporativa."},{"de":3,"ate":3,"txt":"Técnicos Corporativos | SOBRE = Famílias de classe média, com moradia confortável e pais que trabalham para grandes corporações."},{"de":4,"ate":4,"txt":"Clã Nômade | SOBRE = Famílias que vivem nas estradas, viajando em comboios e veículos. Possuem fortes laços familiares e uma vida comunitária."},{"de":5,"ate":5,"txt":"Família de Gangue | SOBRE = Famílias ligadas a gangues, vivendo em ambientes violentos e perigosos, onde a sobrevivência depende da força."},{"de":6,"ate":6,"txt":"Habitantes da Zona de Combate | SOBRE = Famílias que vivem em regiões dominadas pela violência e por gangues, enfrentando dificuldades para conseguir comida e segurança."},{"de":7,"ate":7,"txt":"Sem-teto Urbanos | SOBRE = Famílias que vivem nas ruas, em carros abandonados ou construções improvisadas, lutando diariamente pela sobrevivência."},{"de":8,"ate":8,"txt":"Ratos de Megaprisão | SOBRE = Famílias que vivem em enormes edifícios residenciais superlotados, com pouco espaço e condições de vida limitadas."},{"de":9,"ate":9,"txt":"Reconstrutores | SOBRE = Famílias que abandonaram a vida nas estradas para reconstruir cidades e vilarejos abandonados, vivendo como pioneiros."},{"de":10,"ate":10,"txt":"Edgerunners | SOBRE = Famílias que vivem de trabalhos perigosos e instáveis, mudando constantemente de moradia e enfrentando condições de vida imprevisíveis."}],"livro":{"pag":49,"tab":0,"col":-1}},{"tipo":"roleta","id":"ambiente","nome":"Ambiente da infância","dado":10,"campo":"AMBIENTE DA SUA INFÂNCIA","linhas":[],"livro":{"pag":50,"tab":0,"col":0}},{"tipo":"roleta","id":"crise","nome":"Crise familiar","dado":10,"campo":"TRAGÉDIA FAMILIAR","linhas":[],"livro":{"pag":50,"tab":1,"col":0}},{"tipo":"roleta","id":"amigo","nome":"Amigo","dado":10,"campo":"AMIGOS 1","linhas":[],"livro":{"pag":51,"tab":0,"col":0}},{"tipo":"roleta","id":"inimigo","nome":"Inimigo","dado":10,"campo":"QUEM 1","linhas":[],"livro":{"pag":51,"tab":1,"col":0}},{"tipo":"roleta","id":"causa","nome":"O que causou isso","dado":10,"campo":"O QUE CAUSOU ISSO 1","linhas":[],"livro":{"pag":51,"tab":1,"col":1}},{"tipo":"roleta","id":"recurso","nome":"O que podem usar contra você","dado":10,"campo":"COMO ELE(A) PODE TE CONFRONTAR 1","linhas":[],"livro":{"pag":51,"tab":1,"col":2}},{"tipo":"roleta","id":"vinganca","nome":"O que vai acontecer","dado":10,"campo":"O QUE VAI ACONTECER 1","linhas":[],"livro":{"pag":52,"tab":0,"col":0}},{"tipo":"roleta","id":"amor","nome":"Como terminou (amor trágico)","dado":10,"campo":"AMORES TRÁGICOS 1","linhas":[],"livro":{"pag":52,"tab":1,"col":0}},{"tipo":"roleta","id":"metas","nome":"Meta de vida","dado":10,"campo":"OBJETIVO DE VIDA","linhas":[],"livro":{"pag":53,"tab":0,"col":0}},{"tipo":"pagina","id":"lp","nome":"Lifepath","pag":43},{"tipo":"pagina","id":"lp45","nome":"Região e idiomas","pag":45},{"tipo":"pagina","id":"lp46","nome":"Personalidade","pag":46},{"tipo":"pagina","id":"lp47","nome":"Roupa, cabelo e adorno","pag":47},{"tipo":"pagina","id":"lp48","nome":"O que valoriza","pag":48},{"tipo":"pagina","id":"lp49","nome":"Família","pag":49},{"tipo":"pagina","id":"lp50","nome":"Infância e crise","pag":50},{"tipo":"pagina","id":"lp51","nome":"Amigos e inimigos","pag":51},{"tipo":"pagina","id":"lp52","nome":"Vingança e amores","pag":52},{"tipo":"pagina","id":"lp53","nome":"Meta de vida","pag":53}]},{"id":"lp-rockerboy","nome":"Lifepath do Rockerboy","conds":[{"bloco":"papel:papel","valores":["Rockerboy"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Que tipo de Rockerboy","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":54,"tab":0,"col":0}},{"tipo":"escolha","id":"grupo","nome":"Em grupo ou carreira solo?","campo":"FLUXO DE VIDA","opcoes":["Em grupo","Carreira solo"]},{"tipo":"escolha","id":"esteve","nome":"Já esteve em um grupo?","campo":"FLUXO DE VIDA","opcoes":["Sim","Não, sempre fui solo"],"conds":[{"bloco":"lp-rockerboy:grupo","valores":["Carreira solo"]}]},{"tipo":"roleta","id":"saiu","nome":"Por que saiu do grupo","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":54,"tab":3,"col":0},"conds":[{"bloco":"lp-rockerboy:esteve","valores":["Sim"]}]},{"tipo":"roleta","id":"atras","nome":"Quem está atrás de você ou do seu grupo","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":54,"tab":1,"col":0}},{"tipo":"roleta","id":"onde","nome":"Onde você toca","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":54,"tab":2,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Rockerboy","pag":54}]},{"id":"lp-solo","nome":"Lifepath do Solo","conds":[{"bloco":"papel:papel","valores":["Solo"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Que tipo de Solo","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":55,"tab":0,"col":0}},{"tipo":"roleta","id":"bussola","nome":"Bússola moral","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":55,"tab":1,"col":0}},{"tipo":"roleta","id":"atras","nome":"Quem está atrás de você","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":55,"tab":2,"col":0}},{"tipo":"roleta","id":"territorio","nome":"Território de operação","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":55,"tab":3,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Solo","pag":55}]},{"id":"lp-netrunner","nome":"Lifepath do Netrunner","conds":[{"bloco":"papel:papel","valores":["Netrunner"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Que tipo de Netrunner","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":56,"tab":0,"col":0}},{"tipo":"escolha","id":"parc","nome":"Tem um parceiro ou trabalha sozinho?","campo":"FLUXO DE VIDA","opcoes":["Trabalha sozinho","Tem um parceiro"]},{"tipo":"roleta","id":"local","nome":"Local de trabalho","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":56,"tab":1,"col":0},"conds":[{"bloco":"lp-netrunner:parc","valores":["Trabalha sozinho"]}]},{"tipo":"roleta","id":"parceiro","nome":"Quem é o parceiro","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":56,"tab":2,"col":0},"conds":[{"bloco":"lp-netrunner:parc","valores":["Tem um parceiro"]}]},{"tipo":"roleta","id":"clientes","nome":"Outros clientes","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":57,"tab":0,"col":0}},{"tipo":"roleta","id":"programas","nome":"Onde consegue programas","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":57,"tab":1,"col":0}},{"tipo":"roleta","id":"atras","nome":"Quem está atrás de você","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":57,"tab":2,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Netrunner","pag":56},{"tipo":"pagina","id":"pg2","nome":"Lifepath do Netrunner (continua)","pag":57}]},{"id":"lp-tech","nome":"Lifepath do Tech","conds":[{"bloco":"papel:papel","valores":["Tech"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Que tipo de Tech","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":58,"tab":0,"col":0}},{"tipo":"roleta","id":"local","nome":"Local de trabalho","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":58,"tab":1,"col":0}},{"tipo":"escolha","id":"parc","nome":"Tem um parceiro ou trabalha sozinho?","campo":"FLUXO DE VIDA","opcoes":["Trabalha sozinho","Tem um parceiro"]},{"tipo":"roleta","id":"parceiro","nome":"Quem é o parceiro","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":58,"tab":2,"col":0},"conds":[{"bloco":"lp-tech:parc","valores":["Tem um parceiro"]}]},{"tipo":"roleta","id":"clientes","nome":"Principais clientes","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":59,"tab":0,"col":0}},{"tipo":"roleta","id":"suprimentos","nome":"Onde consegue suprimentos","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":59,"tab":1,"col":0}},{"tipo":"roleta","id":"atras","nome":"Quem está atrás de você","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":59,"tab":2,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Tech","pag":58},{"tipo":"pagina","id":"pg2","nome":"Lifepath do Tech (continua)","pag":59}]},{"id":"lp-medtech","nome":"Lifepath do Medtech","conds":[{"bloco":"papel:papel","valores":["Medtech"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Que tipo de Medtech","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":60,"tab":0,"col":0}},{"tipo":"escolha","id":"parc","nome":"Tem um parceiro ou trabalha sozinho?","campo":"FLUXO DE VIDA","opcoes":["Trabalha sozinho","Tem um parceiro"]},{"tipo":"roleta","id":"parceiro","nome":"Quem é o parceiro","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":60,"tab":1,"col":0},"conds":[{"bloco":"lp-medtech:parc","valores":["Tem um parceiro"]}]},{"tipo":"roleta","id":"local","nome":"Local de trabalho","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":60,"tab":2,"col":0},"conds":[{"bloco":"lp-medtech:parc","valores":["Trabalha sozinho"]}]},{"tipo":"roleta","id":"clientes","nome":"Principais clientes","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":61,"tab":0,"col":0}},{"tipo":"roleta","id":"suprimentos","nome":"Onde consegue suprimentos","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":61,"tab":1,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Medtech","pag":60},{"tipo":"pagina","id":"pg2","nome":"Lifepath do Medtech (continua)","pag":61}]},{"id":"lp-mídia","nome":"Lifepath do Mídia","conds":[{"bloco":"papel:papel","valores":["Mídia"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Que tipo de Mídia","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":62,"tab":0,"col":0}},{"tipo":"roleta","id":"publico","nome":"Como seu trabalho chega ao público","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":62,"tab":1,"col":0}},{"tipo":"roleta","id":"etica","nome":"Quão ético você é","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":62,"tab":2,"col":0}},{"tipo":"roleta","id":"historias","nome":"Que histórias quer contar","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":62,"tab":3,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Mídia","pag":62}]},{"id":"lp-exec","nome":"Lifepath do Exec","conds":[{"bloco":"papel:papel","valores":["Exec"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Tipo de corporação","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":63,"tab":0,"col":0}},{"tipo":"roleta","id":"divisao","nome":"Divisão onde trabalha","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":63,"tab":1,"col":0}},{"tipo":"roleta","id":"boa","nome":"Quão boa ou ruim é a corporação","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":63,"tab":2,"col":0}},{"tipo":"roleta","id":"base","nome":"Onde fica a base","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":64,"tab":0,"col":0}},{"tipo":"roleta","id":"atras","nome":"Quem está atrás do seu grupo","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":64,"tab":1,"col":0}},{"tipo":"roleta","id":"chefe","nome":"Como está com o chefe","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":64,"tab":2,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Exec","pag":63},{"tipo":"pagina","id":"pg2","nome":"Lifepath do Exec (continua)","pag":64}]},{"id":"lp-lawman","nome":"Lifepath do Lawman","conds":[{"bloco":"papel:papel","valores":["Lawman"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Posição no grupo","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":65,"tab":0,"col":0}},{"tipo":"roleta","id":"jurisdicao","nome":"Jurisdição do grupo","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":65,"tab":1,"col":0}},{"tipo":"roleta","id":"corrupcao","nome":"Quão corrupto é o grupo","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":65,"tab":2,"col":0}},{"tipo":"roleta","id":"atras","nome":"Quem está atrás do grupo","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":65,"tab":3,"col":0}},{"tipo":"roleta","id":"alvo","nome":"Alvo principal do grupo","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":65,"tab":4,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Lawman","pag":65}]},{"id":"lp-fixer","nome":"Lifepath do Fixer","conds":[{"bloco":"papel:papel","valores":["Fixer"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Que tipo de Fixer","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":66,"tab":0,"col":0}},{"tipo":"escolha","id":"parc","nome":"Tem um parceiro ou trabalha sozinho?","campo":"FLUXO DE VIDA","opcoes":["Trabalha sozinho","Tem um parceiro"]},{"tipo":"roleta","id":"parceiro","nome":"Quem é o parceiro","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":66,"tab":1,"col":0},"conds":[{"bloco":"lp-fixer:parc","valores":["Tem um parceiro"]}]},{"tipo":"roleta","id":"escritorio","nome":"Como é o escritório","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":66,"tab":2,"col":0},"conds":[{"bloco":"lp-fixer:parc","valores":["Trabalha sozinho"]}]},{"tipo":"roleta","id":"clientes","nome":"Seus clientes","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":67,"tab":0,"col":0}},{"tipo":"roleta","id":"atras","nome":"Quem está atrás de você","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":67,"tab":1,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Fixer","pag":66},{"tipo":"pagina","id":"pg2","nome":"Lifepath do Fixer (continua)","pag":67}]},{"id":"lp-nômade","nome":"Lifepath do Nômade","conds":[{"bloco":"papel:papel","valores":["Nômade"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Tamanho do bando","dado":10,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":68,"tab":0,"col":0}},{"tipo":"escolha","id":"base","nome":"O bando é de terra, do ar ou do mar?","campo":"FLUXO DE VIDA","opcoes":["Terra","Ar","Mar"]},{"tipo":"roleta","id":"terra","nome":"Bando de terra: o que fazem","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":68,"tab":1,"col":0},"conds":[{"bloco":"lp-nômade:base","valores":["Terra"]}]},{"tipo":"roleta","id":"ar","nome":"Bando do ar: o que fazem","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":68,"tab":2,"col":0},"conds":[{"bloco":"lp-nômade:base","valores":["Ar"]}]},{"tipo":"roleta","id":"mar","nome":"Bando do mar: o que fazem","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":68,"tab":3,"col":0},"conds":[{"bloco":"lp-nômade:base","valores":["Mar"]}]},{"tipo":"roleta","id":"papel","nome":"O que você faz pelo bando","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":69,"tab":0,"col":0}},{"tipo":"roleta","id":"filosofia","nome":"Filosofia do bando","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":69,"tab":1,"col":0}},{"tipo":"roleta","id":"atras","nome":"Quem está atrás do bando","dado":6,"campo":"FLUXO DE VIDA","linhas":[],"livro":{"pag":69,"tab":2,"col":0}},{"tipo":"pagina","id":"pg","nome":"Lifepath do Nômade","pag":68},{"tipo":"pagina","id":"pg2","nome":"Lifepath do Nômade (continua)","pag":69}]},{"id":"atr-pc","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Pacote Completo"]}],"texto":"","blocos":[{"tipo":"pontos","id":"a","nome":"Atributos","total":62,"min":2,"max":8,"modo":"definir","itens":[{"campo":"INT","nome":"INT","custo":1},{"campo":"REF","nome":"REF","custo":1},{"campo":"DES","nome":"DES","custo":1},{"campo":"TEC","nome":"TEC","custo":1},{"campo":"COOL","nome":"CAR","custo":1},{"campo":"FVO","nome":"VON","custo":1},{"campo":"SOR","nome":"SOR","custo":1},{"campo":"MOV","nome":"MOV","custo":1},{"campo":"TCO","nome":"BODY","custo":1},{"campo":"EMP","nome":"EMP","custo":1}]},{"tipo":"pagina","id":"p72","nome":"O que é cada atributo","pag":72},{"tipo":"pagina","id":"p78","nome":"Pacote Completo","pag":78},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-rockerboy","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Rockerboy"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Rockerboy","dado":10,"campo":"","linhas":[],"livro":{"pag":74,"tab":0,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-solo","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Solo"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Solo","dado":10,"campo":"","linhas":[],"livro":{"pag":74,"tab":1,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-netrunner","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Netrunner"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Netrunner","dado":10,"campo":"","linhas":[],"livro":{"pag":74,"tab":2,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-tech","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Tech"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Tech","dado":10,"campo":"","linhas":[],"livro":{"pag":75,"tab":0,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-medtech","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Medtech"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Medtech","dado":10,"campo":"","linhas":[],"livro":{"pag":75,"tab":1,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-mídia","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Mídia"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Mídia","dado":10,"campo":"","linhas":[],"livro":{"pag":75,"tab":2,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-exec","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Exec"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Exec","dado":10,"campo":"","linhas":[],"livro":{"pag":76,"tab":1,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-lawman","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Lawman"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Lawman","dado":10,"campo":"","linhas":[],"livro":{"pag":76,"tab":0,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-fixer","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Fixer"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Fixer","dado":10,"campo":"","linhas":[],"livro":{"pag":76,"tab":2,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"atr-nômade","nome":"Atributos","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]},{"bloco":"papel:papel","valores":["Nômade"]}],"texto":"","blocos":[{"tipo":"roleta","id":"t","nome":"Atributos do Nômade","dado":10,"campo":"","linhas":[],"livro":{"pag":77,"tab":0,"col":0,"campos":["INT","REF","DES","TEC","COOL","FVO","SOR","MOV","TCO","EMP"]}},{"tipo":"pagina","id":"p73","nome":"Ratos de Rua","pag":73},{"tipo":"pagina","id":"p77","nome":"Edgerunners","pag":77},{"tipo":"pagina","id":"p74","nome":"Tabelas dos Papéis","pag":74},{"tipo":"pagina","id":"p79","nome":"Atributos derivados","pag":79}]},{"id":"per-pc","nome":"Perícias","conds":[{"bloco":"papel:jeito","valores":["Pacote Completo"]}],"texto":"Você tem 86 pontos. Cada nível custa 1 ponto (as marcadas x2 custam 2). As 13 básicas começam no nível 2, que é o mínimo delas; nenhuma passa de 6.","blocos":[{"tipo":"pontos","id":"p","nome":"Perícias","total":86,"min":0,"max":6,"modo":"definir","itens":[{"campo":"NVL 1 ATENÇÃO","nome":"Concentração","custo":1,"min":2},{"campo":"NVL 2 ATENÇÃO","nome":"Ocultar/Revelar Objeto","custo":1},{"campo":"NVL 3 ATENÇÃO","nome":"Leitura Labial","custo":1},{"campo":"NVL 4 ATENÇÃO","nome":"Percepção","custo":1,"min":2},{"campo":"NVL 5 ATENÇÃO","nome":"Rastrear","custo":1},{"campo":"NVL 6 CORPORAIS","nome":"Atletismo","custo":1,"min":2},{"campo":"NVL 7 CORPORAIS","nome":"Contorcionismo","custo":1},{"campo":"NVL 8 CORPORAIS","nome":"Dançar","custo":1},{"campo":"NVL 9 CORPORAIS","nome":"Resistência","custo":1},{"campo":"NVL 10 CORPORAIS","nome":"Resistência à Tortura/Drogas","custo":1},{"campo":"NVL 11 CORPORAIS","nome":"Furtividade","custo":1,"min":2},{"campo":"NVL 12 CONDUÇÃO","nome":"Dirigir Veículo Terrestre","custo":1},{"campo":"NVL 13 CONDUÇÃO","nome":"Pilotar Veículo Aéreo","custo":2},{"campo":"NVL 14 CONDUÇÃO","nome":"Pilotar Veículo Marítimo","custo":1},{"campo":"NVL 15 CONDUÇÃO","nome":"Motocicleta","custo":1},{"campo":"NVL 16 EDUCAÇÃO A","nome":"Contabilidade","custo":1},{"campo":"NVL 17 EDUCAÇÃO A","nome":"Lidar com Animais","custo":1},{"campo":"NVL 18 EDUCAÇÃO A","nome":"Burocracia","custo":1},{"campo":"NVL 19 EDUCAÇÃO A","nome":"Negócios","custo":1},{"campo":"NVL 20 EDUCAÇÃO A","nome":"Composição","custo":1},{"campo":"NVL 21 EDUCAÇÃO A","nome":"Criminologia","custo":1},{"campo":"NVL 22 EDUCAÇÃO A","nome":"Criptografia","custo":1},{"campo":"NVL 23 EDUCAÇÃO A","nome":"Dedução","custo":1},{"campo":"NVL 24 EDUCAÇÃO A","nome":"Educação","custo":1,"min":2},{"campo":"NVL 25 EDUCAÇÃO A","nome":"Apostar","custo":1},{"campo":"NVL SUB IDIOMA DAS RUAS","nome":"Idioma: Idioma das Ruas","custo":1,"min":2},{"campo":"NVL SUB IDIOMA 2","nome":"Idioma (escreva qual na ficha)","custo":1},{"campo":"NVL 29 EDUCAÇÃO B","nome":"Pesquisa em Biblioteca","custo":1},{"campo":"NVL SUB SUA CASA","nome":"Especialista Local: Sua casa","custo":1,"min":2},{"campo":"NVL SUB ESPECIALISTA LOCAL 1","nome":"Especialista Local (escreva qual na ficha)","custo":1},{"campo":"NVL SUB ESPECIALISTA LOCAL 2","nome":"Especialista Local (escreva qual na ficha)","custo":1},{"campo":"NVL SUB CIÊNCIA 1","nome":"Ciência (escreva qual na ficha)","custo":1},{"campo":"NVL SUB CIÊNCIA 2","nome":"Ciência (escreva qual na ficha)","custo":1},{"campo":"NVL 35 EDUCAÇÃO B","nome":"Estratégia","custo":1},{"campo":"NVL 36 EDUCAÇÃO B","nome":"Sobrevivência","custo":1},{"campo":"NVL 37 LUTA","nome":"Briga","custo":1,"min":2},{"campo":"NVL 38 LUTA","nome":"Evasão","custo":1,"min":2},{"campo":"NVL 39 LUTA","nome":"Artes Marciais","custo":2},{"campo":"NVL 40 LUTA","nome":"Armas Brancas","custo":1},{"campo":"NVL 41 PERFORMANCE","nome":"Atuação","custo":1},{"campo":"NVL SUB INSTRUMENTO 1","nome":"Tocar Instrumento (escreva qual na ficha)","custo":1},{"campo":"NVL SUB INSTRUMENTO 2","nome":"Tocar Instrumento (escreva qual na ficha)","custo":1},{"campo":"NVL 44 ARMAS A","nome":"Arqueirismo","custo":1},{"campo":"NVL 45 ARMAS A","nome":"Automática","custo":2},{"campo":"NVL 46 ARMAS A","nome":"Armas Curtas","custo":1},{"campo":"NVL 47 ARMAS B","nome":"Armas Pesadas","custo":2},{"campo":"NVL 48 ARMAS B","nome":"Fuzil","custo":1},{"campo":"NVL 49 SOCIAIS","nome":"Suborno","custo":1},{"campo":"NVL 50 SOCIAIS","nome":"Oratória","custo":1,"min":2},{"campo":"NVL 51 SOCIAIS","nome":"Percepção Humana","custo":1,"min":2},{"campo":"NVL 52 SOCIAIS","nome":"Interrogatório","custo":1},{"campo":"NVL 53 SOCIAIS","nome":"Persuasão","custo":1,"min":2},{"campo":"NVL 54 SOCIAIS","nome":"Cuidados Pessoais","custo":1},{"campo":"NVL 55 SOCIAIS","nome":"Malandragem","custo":1},{"campo":"NVL 56 SOCIAIS","nome":"Negociação","custo":1},{"campo":"NVL 57 SOCIAIS","nome":"Roupa e Estilo","custo":1},{"campo":"NVL 58 TÉCNICAS","nome":"Tecnologia de Veículos Aéreos","custo":1},{"campo":"NVL 59 TÉCNICAS","nome":"Tecnologia Básica","custo":1},{"campo":"NVL 60 TÉCNICAS","nome":"Cibertecnologia","custo":1},{"campo":"NVL 61 TÉCNICAS","nome":"Demolições","custo":2},{"campo":"NVL 62 TÉCNICAS","nome":"Eletrônica/Tec. de Segurança","custo":2},{"campo":"NVL 63 TÉCNICAS","nome":"Primeiros Socorros","custo":1,"min":2},{"campo":"NVL 64 TÉCNICAS","nome":"Falsificação","custo":1},{"campo":"NVL 65 TÉCNICAS","nome":"Tecnologia de Veículo Terrestre","custo":1},{"campo":"NVL 66 TÉCNICAS","nome":"Pintar/Desenhar/Esculpir","custo":1},{"campo":"NVL 67 TÉCNICAS","nome":"Medicamentos","custo":2},{"campo":"NVL 68 TÉCNICAS","nome":"Fotografia e Filmagem","custo":1},{"campo":"NVL 69 TÉCNICAS","nome":"Arrombamento","custo":1},{"campo":"NVL 70 TÉCNICAS","nome":"Furto","custo":1},{"campo":"NVL 71 TÉCNICAS","nome":"Tecnologia de Veículo Marítimo","custo":1},{"campo":"NVL 72 TÉCNICAS","nome":"Tecnologia de Armas/Armeiro","custo":1}]},{"tipo":"pagina","id":"p81","nome":"Lista de perícias","pag":81},{"tipo":"pagina","id":"p90","nome":"Perícias no Pacote Completo","pag":90}]},{"id":"per-er","nome":"Perícias","conds":[{"bloco":"papel:jeito","valores":["Edgerunners"]}],"texto":"Divida 86 pontos nas perícias do seu Papel. Cada uma fica entre 2 e 6; as marcadas x2 custam o dobro.","blocos":[{"tipo":"porOpcao","id":"pe","nome":"Perícias do seu Papel","escolha":"papel:papel","modo":"pontos","destino":"pericias","total":86,"min":2,"max":6,"livro":{"pag":88,"tab":0,"col":0,"ate":89}},{"tipo":"pagina","id":"p88","nome":"Perícias no Edgerunners","pag":88},{"tipo":"pagina","id":"p81","nome":"Lista de perícias","pag":81}]},{"id":"per-rr","nome":"Perícias","texto":"","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua"]}],"blocos":[{"tipo":"porOpcao","id":"pn","nome":"Perícias do seu Papel","escolha":"papel:papel","modo":"niveis","destino":"pericias","total":0,"min":0,"max":6,"livro":{"pag":86,"tab":0,"col":0,"ate":87}},{"tipo":"pagina","id":"p86","nome":"Perícias no Ratos de Rua","pag":86},{"tipo":"pagina","id":"p81","nome":"Lista de perícias","pag":81}]},{"id":"modelo","nome":"Modelo do Papel","texto":"O que o seu Papel já tem vai direto pra ficha. Onde tem duas opções, marque a que quiser.","conds":[{"bloco":"papel:jeito","valores":["Ratos de Rua","Edgerunners"]}],"blocos":[{"tipo":"porOpcao","id":"armas","nome":"Armas e armaduras","escolha":"papel:papel","modo":"itens","destino":"armas","total":0,"min":0,"max":6,"livro":{"pag":98,"tab":0,"col":0}},{"tipo":"porOpcao","id":"equip","nome":"Roupas e equipamento","escolha":"papel:papel","modo":"itens","destino":"equipamento","total":0,"min":0,"max":6,"livro":{"pag":103,"tab":0,"col":0}},{"tipo":"porOpcao","id":"cyber","nome":"Cyberware","escolha":"papel:papel","modo":"itens","destino":"cyberware","total":0,"min":0,"max":6,"livro":{"pag":117,"tab":0,"col":0}},{"tipo":"valor","id":"din","campo":"DINHEIRO","valor":"500","modo":"definir"},{"tipo":"pagina","id":"p98","nome":"Armas e armaduras","pag":98},{"tipo":"pagina","id":"p103","nome":"Roupas e equipamento","pag":103},{"tipo":"pagina","id":"p117","nome":"Cyberware","pag":117}]},{"id":"compras","nome":"Compras","conds":[{"bloco":"papel:jeito","valores":["Pacote Completo"]}],"texto":"No Pacote Completo você compra tudo com 2.550 eb, na lista do livro, e anota na ficha. Tem mais 800 eb só pra moda.","blocos":[{"tipo":"valor","id":"din","campo":"DINHEIRO","valor":"2550","modo":"definir"},{"tipo":"pagina","id":"p104","nome":"Compras no Pacote Completo","pag":104},{"tipo":"pagina","id":"p105","nome":"Moda grátis","pag":105},{"tipo":"pagina","id":"p91","nome":"Armas","pag":91},{"tipo":"pagina","id":"p96","nome":"Armaduras","pag":96},{"tipo":"pagina","id":"p99","nome":"Equipamento","pag":99},{"tipo":"pagina","id":"p102","nome":"Moda","pag":102},{"tipo":"pagina","id":"p110","nome":"Cyberware","pag":110},{"tipo":"pagina","id":"p111","nome":"Perda de Humanidade","pag":111}]},{"id":"vida","nome":"Estilo de Vida","texto":"","conds":[],"blocos":[{"tipo":"livre","id":"estilo","nome":"Estilo de vida","campo":"ESTILO DE VIDA","dica":"Escreva aqui"},{"tipo":"livre","id":"aluguel","nome":"Moradia e aluguel","campo":"ALUGUEL","dica":"Escreva aqui"},{"tipo":"pagina","id":"p105","nome":"Estilo de Vida e Moradia","pag":105}]}]},
    porOpcao: { pericia, custo, seguir, itens },
    depois(o, mexeu, ficha) {
      // a Humanidade que o cyberware do modelo tira (e a EMP que cai junto, como diz a tabela do Papel)
      const perdaH = +o.__PERDA_HUM || 0, perdaE = +o.__PERDA_EMP || 0;
      delete o.__PERDA_HUM; delete o.__PERDA_EMP;
      const ATRS = ['INT', 'REF', 'DES', 'TEC', 'COOL', 'FVO', 'SOR', 'MOV', 'TCO', 'EMP'];
      const f = ficha(), a = Object.fromEntries(ATRS.map((k) => [k, parseInt(o[k] != null ? o[k] : f[k], 10) || 0]));
      const por = (k, v) => { if (!mexeu.has(k)) o[k] = String(v); };
      if (mexeu.has('TCO') || mexeu.has('FVO')) {
        const pv = 10 + 5 * Math.ceil((a.TCO + a.FVO) / 2);
        por('PONTOS DE VIDA', pv); por('PONTOS DE VIDA 1', pv); por('GRAVEMENTE FERIDO', Math.ceil(pv / 2)); por('RESISTÊNCIA A MORTE', a.TCO);
      }
      if (mexeu.has('EMP')) { por('HUMANIDADE', a.EMP * 10); por('HUMANIDADE TOTAL', a.EMP * 10); por('EMP TOTAL', a.EMP); }
      if (mexeu.has('SOR')) por('SOR TOTAL', a.SOR);
      if (perdaH || perdaE) {
        const total = parseInt(o['HUMANIDADE TOTAL'] != null ? o['HUMANIDADE TOTAL'] : f['HUMANIDADE TOTAL'], 10) || a.EMP * 10;
        o.HUMANIDADE = String(Math.max(0, total - perdaH));
        o['EMP TOTAL'] = String(Math.max(0, a.EMP - perdaE));
      }
    },
  });
})();
/* Geradores do mestre (Comunidade › Ferramentas › Geradores): o que é do Cyberpunk RED. Diz onde estão no Livro Básico
   as fichas prontas de inimigos, as tabelas de encontro e as da Arquitetura NET, e como um inimigo do livro vira ficha.
   Nada do livro vem no site: tudo sai do PDF do mestre na hora (scripts/geradores/ler.js e criacao/pdf.js). As fichas
   prontas do livro estão em inglês (perícias, armas, cyberware): o nome de cada perícia leva ao campo dela na ficha. */
(function () {
  if (!SISTEMAS.cpr) return;
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  // [nome no livro, campo da ficha, atributo da perícia]; "sub": perícia com nome (língua, especialista local…), vai
  // pro 1º espaço livre e o que está entre parênteses vira o nome
  const PERICIAS = [
    [/^concentration|^concentra/, 'NVL 1 ATENÇÃO', 'FVO'], [/^conceal|^ocultar|^esconder/, 'NVL 2 ATENÇÃO', 'INT'], [/^lip ?reading|^leitura labial/, 'NVL 3 ATENÇÃO', 'INT'],
    [/^perception|^percep[cç][aã]o$/, 'NVL 4 ATENÇÃO', 'INT'], [/^tracking|^rastrear/, 'NVL 5 ATENÇÃO', 'INT'],
    [/^athletics|^atletismo/, 'NVL 6 CORPORAIS', 'DES'], [/^contortion|^contorcion/, 'NVL 7 CORPORAIS', 'DES'], [/^danc/, 'NVL 8 CORPORAIS', 'DES'],
    [/^endurance|^resist[eê]ncia$/, 'NVL 9 CORPORAIS', 'FVO'], [/^resist/, 'NVL 10 CORPORAIS', 'FVO'], [/^stealth|^furtiv/, 'NVL 11 CORPORAIS', 'DES'],
    [/^drive|^dirigir/, 'NVL 12 CONDUÇÃO', 'REF'], [/^pilot air|^pilotar.*a[eé]re/, 'NVL 13 CONDUÇÃO', 'REF'], [/^pilot sea|^pilotar.*mar/, 'NVL 14 CONDUÇÃO', 'REF'], [/^riding|^montar|^cavalgar/, 'NVL 15 CONDUÇÃO', 'REF'],
    [/^accounting|^contabil/, 'NVL 16 EDUCAÇÃO A', 'INT'], [/^animal|com animais/, 'NVL 17 EDUCAÇÃO A', 'INT'], [/^bureaucracy|^burocracia/, 'NVL 18 EDUCAÇÃO A', 'INT'],
    [/^business|^neg[oó]cios/, 'NVL 19 EDUCAÇÃO A', 'INT'], [/^composition|^composi/, 'NVL 20 EDUCAÇÃO A', 'INT'], [/^criminolog/, 'NVL 21 EDUCAÇÃO A', 'INT'],
    [/^cryptograph|^criptograf/, 'NVL 22 EDUCAÇÃO A', 'INT'], [/^deduc/, 'NVL 23 EDUCAÇÃO A', 'INT'], [/^education|^educa[cç][aã]o/, 'NVL 24 EDUCAÇÃO A', 'INT'],
    [/^gambl|^apostar|^jogos de azar/, 'NVL 25 EDUCAÇÃO A', 'INT'],
    [/^(language|linguagem|idioma).*(street|rua)/, 'NVL SUB IDIOMA DAS RUAS', 'INT'], [/^(language|linguagem|idioma)/, 'IDIOMA', 'INT', 'sub'],
    [/^library|^pesquisa (em )?bibliotec/, 'NVL 29 EDUCAÇÃO B', 'INT'], [/^(local expert|especialista local).*(your home|sua casa)/, 'NVL SUB SUA CASA', 'INT'],
    [/^(local expert|especialista local)/, 'ESPECIALISTA LOCAL', 'INT', 'sub'], [/^scien|^ci[eê]ncia/, 'CIÊNCIA', 'INT', 'sub'],
    [/^tactics|^t[aá]tica/, 'NVL 35 EDUCAÇÃO B', 'INT'], [/^wilderness|^sobreviv/, 'NVL 36 EDUCAÇÃO B', 'INT'],
    [/^brawling|^briga/, 'NVL 37 LUTA', 'DES'], [/^evasion|^evas[aã]o/, 'NVL 38 LUTA', 'DES'], [/^martial|^artes marciais/, 'NVL 39 LUTA', 'DES'], [/^melee|^armas? brancas?|^arma corpo/, 'NVL 40 LUTA', 'DES'],
    [/^acting|^atua[cç]/, 'NVL 41 PERFORMANCE', 'COOL'], [/^play instrument|^tocar instrumento/, 'INSTRUMENTO', 'TEC', 'sub'],
    [/^archery|^arco/, 'NVL 44 ARMAS A', 'REF'], [/^autofire|^disparo autom|^autom[aá]tic/, 'NVL 45 ARMAS A', 'REF'], [/^handgun|^armas? de uma m[aã]o|^armas? curtas?/, 'NVL 46 ARMAS A', 'REF'],
    [/^heavy weapon|^armas? pesadas?/, 'NVL 47 ARMAS B', 'REF'], [/^shoulder|^armas? de ombro|^fuzil/, 'NVL 48 ARMAS B', 'REF'],
    [/^brib|^subornar|^suborno/, 'NVL 49 SOCIAIS', 'COOL'], [/^conversation|^conversa/, 'NVL 50 SOCIAIS', 'EMP'], [/^human perception|^percep[cç][aã]o humana/, 'NVL 51 SOCIAIS', 'EMP'],
    [/^interrogat/, 'NVL 52 SOCIAIS', 'COOL'], [/^persuas/, 'NVL 53 SOCIAIS', 'COOL'], [/^personal grooming|^cuidados pessoais|^higiene/, 'NVL 54 SOCIAIS', 'COOL'],
    [/^streetwise|^malandragem/, 'NVL 55 SOCIAIS', 'COOL'], [/^trading|^negocia[cç]/, 'NVL 56 SOCIAIS', 'COOL'], [/^wardrobe|guarda roupa|roupa e estilo/, 'NVL 57 SOCIAIS', 'COOL'],
    [/^air vehicle|^tecnologia de ve[ií]culos? a[eé]re/, 'NVL 58 TÉCNICAS', 'TEC'], [/^basic tech|^tecnologia b[aá]sica/, 'NVL 59 TÉCNICAS', 'TEC'], [/^cybertech|^c[iy]bertec/, 'NVL 60 TÉCNICAS', 'TEC'],
    [/^demoli/, 'NVL 61 TÉCNICAS', 'TEC'], [/^electronic|^tecnologia el[eé]tr|^eletr[oô]nic/, 'NVL 62 TÉCNICAS', 'TEC'], [/^first aid|^primeiros socorros/, 'NVL 63 TÉCNICAS', 'TEC'],
    [/^forgery|^falsifica/, 'NVL 64 TÉCNICAS', 'TEC'], [/^land vehicle|^tecnologia de ve[ií]culos? terrestre/, 'NVL 65 TÉCNICAS', 'TEC'], [/^paint|^pintar|^desenh/, 'NVL 66 TÉCNICAS', 'TEC'],
    [/^paramedic|^param[eé]dic/, 'NVL 67 TÉCNICAS', 'TEC'], [/^photo|^fotograf/, 'NVL 68 TÉCNICAS', 'TEC'], [/^pick ?lock|^arrombar|^arrombamento/, 'NVL 69 TÉCNICAS', 'TEC'],
    [/^pick ?pocket|^furtar|^furto|^bater carteira/, 'NVL 70 TÉCNICAS', 'TEC'], [/^sea vehicle|^tecnologia de ve[ií]culos? mar/, 'NVL 71 TÉCNICAS', 'TEC'], [/^weapons? ?tech|^tecnologia de armas/, 'NVL 72 TÉCNICAS', 'TEC'],
  ];
  // a primeira "perícia" das fichas de tenente pra cima é a habilidade do Papel
  const HABILIDADES = [
    [/^interface/, 'Netrunner', 'Interface'], [/^combat awareness|^consci[eê]ncia de combate/, 'Solo', 'Consciência de Combate'],
    [/^moto|^fam[ií]lia/, 'Nômade', 'Moto'], [/^charismatic|^impacto carism/, 'Rockerboy', 'Impacto Carismático'], [/^backup|^refor[cç]o/, 'Policial', 'Reforço'],
    [/^teamwork|^trabalho em equipe/, 'Executivo', 'Trabalho em Equipe'], [/^maker|^inventor|^fabricar/, 'Techie', 'Inventor'], [/^medicine|^medicina/, 'Medtech', 'Medicina'],
    [/^credibility|^credibilidade/, 'Mídia', 'Credibilidade'], [/^operator|^opera(dor|[cç][aã]o)/, 'Fixer', 'Operador'],
  ];
  // onde cada cyberware cai na ficha (o resto do "Cyberware & Special Equipment" é equipamento)
  const CYBER = [
    [/neural link|link neural|interface plug|plugs? de interface|chipware|kerenzikov|sandevistan|pain editor|tactile boost/i, 'EQUIPAMENTO NEURAL', 5, 'CAIXA DE SELEÇÃO EQUIPAMENTO NEURAL'],
    [/cyberaudio|ciber[aá]udio|amplified hearing|level damp|internal agent|homing tracer|voice stress|bug detector|radar detector/i, 'CIBERÁUDIO', 3, 'CAIXA DE SELEÇÃO CIBERÁUDIO'],
    [/cybereye|ciberolho|ciber[oó]ptic|targeting scope|tele ?optic|micro ?optic|low.?light|anti.?dazzle|image enhance/i, 'CIBERÓPTICO DIREITO', 3, 'CAIXA DE SELEÇÃO CIBERÓPTICO DIREITO'],
    [/cyberarm|ciberbra[cç]o|wolvers|rippers|scratchers|big knucks|popup|tool hand|grapple hand|superchrome/i, 'CIBERBRAÇO DIREITO', 4, 'CAIXA DE SELEÇÃO CIBERBRAÇO DIREITO'],
    [/cyberleg|ciberperna|jump booster|talon foot|grip foot/i, 'CIBERPERNA DIREITA', 3, 'CAIXA DE SELEÇÃO CIBERPERNA DIREITA'],
    [/subdermal armor|armadura subd|skin ?weave|body plating|hidden holster|subdermal pocket/i, 'CYBERWARE EXTERNO', 7],
    [/techhair|light tattoo|chemskin|biomonitor|skinwatch|shift tacts|cibermoda/i, 'CIBERMODA', 7],
    [/cybersnake|nasal filter|toxin binder|grafted muscle|bone lace|gills|independent air|vampyres|enhanced antibod|contraceptive|sonar|cyberware interno/i, 'CYBERWARE INTERNO', 7],
  ];
  const NIVEIS = {
    mook: { nome: 'Capangas', um: 'Capanga', porPlayer: 1 },
    tenente: { nome: 'Tenentes', um: 'Tenente', porPlayer: 1 / 2 },
    minichefe: { nome: 'Minichefes', um: 'Minichefe', porPlayer: 1 / 3 },
    chefe: { nome: 'Chefe', um: 'Chefe', total: 1 },
  };
  // separa por vírgula sem quebrar o que está entre parênteses: "Cyberarm x2 (Popup SMG, Wolvers), Cybersnake"
  function itensDe(t) {
    const out = []; let nivel = 0, atual = '';
    for (const c of String(t || '')) {
      if (c === '(') nivel++; else if (c === ')') nivel = Math.max(0, nivel - 1);
      if (c === ',' && !nivel) { if (atual.trim()) out.push(atual.trim()); atual = ''; } else atual += c;
    }
    if (atual.trim()) out.push(atual.trim());
    return out;
  }
  const titulo = (t) => String(t || '').replace(/\s+/g, ' ').trim().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase());
  const NATIVO = { native: 'Nativa', nativa: 'Nativa', nativo: 'Nativa' };
  // a perícia do livro → { campo, atr, nome? } (nome: o que vai no campo do nome, nas perícias com nome)
  function pericia(nomeLivro) {
    const n = norm(nomeLivro), dentro = (/\(([^)]*)\)/.exec(nomeLivro) || [])[1] || '';
    const p = PERICIAS.find(([re]) => re.test(n));
    if (p) return { campo: p[1], atr: p[2], sub: !!p[3], nome: NATIVO[norm(dentro)] || dentro.trim() };
    const cr = SISTEMAS.cpr.criacao && SISTEMAS.cpr.criacao.porOpcao;
    const campo = cr && cr.pericia ? cr.pericia(nomeLivro) : null;
    const achado = campo && PERICIAS.find((x) => x[1] === campo);
    return achado ? { campo, atr: achado[2] } : null;
  }
  // um inimigo do livro (npcsDasPaginas) → os dados de uma ficha
  function ficha(npc, nomeFicha) {
    const s = npc.stats || {}, d = {};
    const v = (x) => (x == null ? '' : String(x));
    Object.assign(d, { NOME: nomeFicha || titulo(npc.nome), INT: v(s.INT), REF: v(s.REF), DES: v(s.DES), TEC: v(s.TEC), COOL: v(s.COOL), FVO: v(s.FVO),
      SOR: v(s.SOR), 'SOR TOTAL': v(s.SOR), MOV: v(s.MOV), TCO: v(s.TCO), EMP: v(s.EMP), 'EMP TOTAL': v(s.EMP),
      HUMANIDADE: s.EMP != null ? String(s.EMP * 10) : '', 'HUMANIDADE TOTAL': s.EMP != null ? String(s.EMP * 10) : '',
      'PONTOS DE VIDA': v(npc.hp), 'PONTOS DE VIDA 1': v(npc.hp), 'GRAVEMENTE FERIDO': v(npc.ferido), 'RESISTÊNCIA A MORTE': v(npc.morte) });
    // armadura: o livro dá uma só pra cabeça e corpo
    const a = npc.armadura || {}, pen = npc.penalidade ? `-${npc.penalidade}` : '';
    let na = 0;
    if (a.corpo != null) { na++; Object.assign(d, { [`ARMADURA ${na}`]: `Corpo — ${a.tipo || 'armadura'}`, [`PB ${na}`]: String(a.corpo), [`PENALIDADE ${na}`]: pen }); }
    if (a.cabeca != null) { na++; Object.assign(d, { [`ARMADURA ${na}`]: `Cabeça — ${a.tipo || 'armadura'}`, [`PB ${na}`]: String(a.cabeca), [`PENALIDADE ${na}`]: pen }); }
    (npc.armas || []).slice(0, 6).forEach(([nome, dano], i) => { d[`ARMA ${i + 1}`] = nome; d[`DANO ${i + 1}`] = dano; });
    // perícias: o livro dá a base (atributo + nível); a ficha guarda o nível
    const subs = {}, fora = [];
    for (const [nome, base] of npc.pericias || []) {
      const hab = HABILIDADES.find(([re]) => re.test(norm(nome)));
      if (hab) { Object.assign(d, { PAPEL: hab[1], 'HABILIDADE DO PAPEL': hab[2], NIVEL: String(base) }); continue; }
      const p = pericia(nome);
      if (!p) { fora.push(`${nome} ${base}`); continue; }
      const nivel = String(Math.max(0, base - (s[p.atr] || 0)));
      if (p.sub) {
        const k = (subs[p.campo] = (subs[p.campo] || 0) + 1);
        if (k > 2) { fora.push(`${nome} ${base}`); continue; }
        d[`${p.campo} ${k}`] = p.nome || nome; d[`NVL SUB ${p.campo} ${k}`] = nivel;
      } else d[p.campo] = nivel;
    }
    // cyberware e equipamento
    const conta = {}, equip = [];
    for (const item of itensDe(npc.equipamento)) {
      const c = CYBER.find(([re]) => re.test(item));
      if (!c) { equip.push(item); continue; }
      const k = (conta[c[1]] = (conta[c[1]] || 0) + 1);
      if (k > c[2]) { equip.push(item); continue; }
      d[`${c[1]} ${k}`] = item;
      if (c[3]) d[c[3]] = true;
    }
    equip.slice(0, 19).forEach((e, i) => { d[`EQUIPAMENTO ${i + 1}`] = e; });
    const nivel = NIVEIS[npc.nivel];
    d.NOTAS = [nivel ? nivel.um : '', npc.pag ? `Ficha pronta do livro, pág. ${npc.pag}` : '', npc.programas ? `Programas do cyberdeck: ${npc.programas}` : '',
      fora.length ? `Perícias: ${fora.join(', ')}` : '', equip.length > 19 ? `Equipamento: ${equip.slice(19).join(', ')}` : ''].filter(Boolean).join('\n');
    return d;
  }
  SISTEMAS.cpr.geradores = {
    livro: 'red', // o Livro Básico (o que tem as páginas abaixo); sem ele, o livro escolhido na Criação rápida
    inimigos: { de: 412, ate: 416 }, // fichas prontas de inimigos
    encontros: { de: 417, ate: 425 }, // tabelas de encontro (d100)
    net: { pag: 211 }, // Arquitetura NET: a tabela do lobby (1d6) e a dos outros andares (3d6, uma coluna por dificuldade)
    niveis: NIVEIS,
    ficha,
    itensDe,
  };
})();
/* Ficha rápida do mestre (Comunidade › Mestre › Fichas e Combate): o que é do Cyberpunk RED. Tira dos dados da ficha
   completa só o que o mestre usa na hora. A janela é de scripts/comunidade/ficha-rapida.js. Aqui nada é gravado. */
(function () {
  if (!SISTEMAS.cpr) return;
  const n = (x) => { const v = parseInt(x, 10); return isNaN(v) ? null : v; };
  // [campo do nível na ficha, nome curto, atributo]
  const PERICIAS = [
    ['NVL 1 ATENÇÃO', 'Concentração', 'FVO'], ['NVL 2 ATENÇÃO', 'Ocultar objeto', 'INT'], ['NVL 3 ATENÇÃO', 'Leitura labial', 'INT'], ['NVL 4 ATENÇÃO', 'Percepção', 'INT'], ['NVL 5 ATENÇÃO', 'Rastrear', 'INT'],
    ['NVL 6 CORPORAIS', 'Atletismo', 'DES'], ['NVL 7 CORPORAIS', 'Contorcionismo', 'DES'], ['NVL 8 CORPORAIS', 'Dança', 'DES'], ['NVL 9 CORPORAIS', 'Resistência', 'FVO'], ['NVL 10 CORPORAIS', 'Resistir a drogas', 'FVO'], ['NVL 11 CORPORAIS', 'Furtividade', 'DES'],
    ['NVL 12 CONDUÇÃO', 'Dirigir', 'REF'], ['NVL 13 CONDUÇÃO', 'Pilotar (ar)', 'REF'], ['NVL 14 CONDUÇÃO', 'Pilotar (mar)', 'REF'], ['NVL 15 CONDUÇÃO', 'Montar', 'REF'],
    ['NVL 16 EDUCAÇÃO A', 'Contabilidade', 'INT'], ['NVL 17 EDUCAÇÃO A', 'Lidar com animais', 'INT'], ['NVL 18 EDUCAÇÃO A', 'Burocracia', 'INT'], ['NVL 19 EDUCAÇÃO A', 'Negócios', 'INT'], ['NVL 20 EDUCAÇÃO A', 'Composição', 'INT'],
    ['NVL 21 EDUCAÇÃO A', 'Criminologia', 'INT'], ['NVL 22 EDUCAÇÃO A', 'Criptografia', 'INT'], ['NVL 23 EDUCAÇÃO A', 'Dedução', 'INT'], ['NVL 24 EDUCAÇÃO A', 'Educação', 'INT'], ['NVL 25 EDUCAÇÃO A', 'Apostar', 'INT'],
    ['NVL SUB IDIOMA DAS RUAS', 'Idioma das ruas', 'INT'], ['NVL SUB IDIOMA 1', 'Idioma', 'INT', 'IDIOMA 1'], ['NVL SUB IDIOMA 2', 'Idioma', 'INT', 'IDIOMA 2'],
    ['NVL 29 EDUCAÇÃO B', 'Pesquisa', 'INT'], ['NVL SUB SUA CASA', 'Sua casa', 'INT'], ['NVL SUB ESPECIALISTA LOCAL 1', 'Especialista local', 'INT', 'ESPECIALISTA LOCAL 1'], ['NVL SUB ESPECIALISTA LOCAL 2', 'Especialista local', 'INT', 'ESPECIALISTA LOCAL 2'],
    ['NVL SUB CIÊNCIA 1', 'Ciência', 'INT', 'CIÊNCIA 1'], ['NVL SUB CIÊNCIA 2', 'Ciência', 'INT', 'CIÊNCIA 2'], ['NVL 35 EDUCAÇÃO B', 'Tática', 'INT'], ['NVL 36 EDUCAÇÃO B', 'Sobrevivência', 'INT'],
    ['NVL 37 LUTA', 'Briga', 'DES'], ['NVL 38 LUTA', 'Evasão', 'DES'], ['NVL 39 LUTA', 'Artes marciais', 'DES'], ['NVL 40 LUTA', 'Armas brancas', 'DES'],
    ['NVL 41 PERFORMANCE', 'Atuação', 'COOL'], ['NVL SUB INSTRUMENTO 1', 'Instrumento', 'TEC', 'INSTRUMENTO 1'], ['NVL SUB INSTRUMENTO 2', 'Instrumento', 'TEC', 'INSTRUMENTO 2'],
    ['NVL 44 ARMAS A', 'Arco', 'REF'], ['NVL 45 ARMAS A', 'Automática', 'REF'], ['NVL 46 ARMAS A', 'Armas curtas', 'REF'], ['NVL 47 ARMAS B', 'Armas pesadas', 'REF'], ['NVL 48 ARMAS B', 'Armas de ombro', 'REF'],
    ['NVL 49 SOCIAIS', 'Suborno', 'COOL'], ['NVL 50 SOCIAIS', 'Conversação', 'EMP'], ['NVL 51 SOCIAIS', 'Percepção humana', 'EMP'], ['NVL 52 SOCIAIS', 'Interrogatório', 'COOL'], ['NVL 53 SOCIAIS', 'Persuasão', 'COOL'],
    ['NVL 54 SOCIAIS', 'Cuidados pessoais', 'COOL'], ['NVL 55 SOCIAIS', 'Malandragem', 'COOL'], ['NVL 56 SOCIAIS', 'Negociação', 'COOL'], ['NVL 57 SOCIAIS', 'Roupa e estilo', 'COOL'],
    ['NVL 58 TÉCNICAS', 'Téc. aérea', 'TEC'], ['NVL 59 TÉCNICAS', 'Téc. básica', 'TEC'], ['NVL 60 TÉCNICAS', 'Cibertecnologia', 'TEC'], ['NVL 61 TÉCNICAS', 'Demolições', 'TEC'], ['NVL 62 TÉCNICAS', 'Eletrônica', 'TEC'], ['NVL 63 TÉCNICAS', 'Primeiros socorros', 'TEC'],
    ['NVL 64 TÉCNICAS', 'Falsificação', 'TEC'], ['NVL 65 TÉCNICAS', 'Téc. terrestre', 'TEC'], ['NVL 66 TÉCNICAS', 'Pintar e desenhar', 'TEC'], ['NVL 67 TÉCNICAS', 'Paramédico', 'TEC'], ['NVL 68 TÉCNICAS', 'Fotografia', 'TEC'],
    ['NVL 69 TÉCNICAS', 'Arrombamento', 'TEC'], ['NVL 70 TÉCNICAS', 'Furto', 'TEC'], ['NVL 71 TÉCNICAS', 'Téc. marítima', 'TEC'], ['NVL 72 TÉCNICAS', 'Téc. de armas', 'TEC'],
  ];
  // o número que soma na perícia: a EMP usa o valor atual, que cai com a Humanidade (chave "EMP TOTAL", ver ficha.js)
  const ATRIBUTOS = [['INT', 'INT'], ['REF', 'REF'], ['DES', 'DES'], ['TEC', 'TEC'], ['CAR', 'COOL'], ['VON', 'FVO'], ['SOR', 'SOR'], ['MOV', 'MOV'], ['BODY', 'TCO'], ['EMP', 'EMP TOTAL']];
  const atr = (d, k) => n(d[k === 'EMP' ? 'EMP TOTAL' : k]) || 0;
  // com que perícia cada arma ataca, pelo nome (as fichas prontas do livro vêm em inglês). Sem palpite certo, fica sem bônus
  const ARMAS = [
    [/lan[cç]a|granad|grenade|rocket|foguete|launcher|flame|pesad[ao] de apoio|metralhadora pesada/i, 'NVL 47 ARMAS B'],
    [/escopeta|espingarda|shotgun|fuzil|rifle|sniper|carabina/i, 'NVL 48 ARMAS B'],
    [/pistola|revolver|rev[oó]lver|pistol|submetralhadora|smg|handgun/i, 'NVL 46 ARMAS A'],
    [/\barco\b|besta|crossbow|\bbow\b/i, 'NVL 44 ARMAS A'],
    [/faca|l[aâ]mina|espada|katana|machado|taco|cassetete|bast[aã]o|chave|porrete|martelo|garra|melee|knife|sword|blade|baton|rippers|wolvers|scratchers|branca/i, 'NVL 40 LUTA'],
    [/soco|punho|briga|brawl|fist/i, 'NVL 37 LUTA'],
  ];
  const CABECA = /cabe|capacete|elmo|head|helm/i;
  const CYBER = ['EQUIPAMENTO NEURAL', 'CIBERÁUDIO', 'CIBERÓPTICO DIREITO', 'CIBERÓPTICO ESQUERDO', 'CIBERBRAÇO DIREITO', 'CIBERBRAÇO ESQUERDO', 'CIBERPERNA DIREITA', 'CIBERPERNA ESQUERDA', 'CYBERWARE INTERNO', 'CYBERWARE EXTERNO', 'BORGWARE', 'CIBERMODA'];
  const lista = (d, campo, ate) => Array.from({ length: ate }, (_, i) => String(d[`${campo} ${i + 1}`] || '').trim()).filter(Boolean);

  SISTEMAS.cpr.fichaRapida = {
    vida: 'PONTOS DE VIDA', // o campo que os botões de mais e menos mudam
    resumo(d) {
      d = d || {};
      const nivel = (campo) => n(d[campo]);
      const pericias = PERICIAS.map(([campo, nome, a, sub]) => ({ campo, nome: (sub && String(d[sub] || '').trim()) || nome, nivel: nivel(campo) || 0, total: (nivel(campo) || 0) + atr(d, a) }))
        .filter((p) => p.nivel > 0).sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
      const ataques = [1, 2, 3, 4, 5, 6].map((i) => {
        const nome = String(d[`ARMA ${i}`] || '').trim(); if (!nome) return null;
        const campo = (ARMAS.find(([re]) => re.test(nome)) || [])[1], p = campo && PERICIAS.find(([c]) => c === campo);
        return { nome, dano: String(d[`DANO ${i}`] || '').trim(), bonus: p && atr(d, p[2]) ? atr(d, p[2]) + (nivel(campo) || 0) : null };
      }).filter(Boolean);
      const arm = [1, 2, 3, 4].map((i) => ({ nome: String(d[`ARMADURA ${i}`] || ''), pb: n(d[`PB ${i}`]) })).filter((a) => a.pb != null);
      const cab = arm.find((a) => CABECA.test(a.nome)), corpo = arm.find((a) => !CABECA.test(a.nome));
      const pv = n(d['PONTOS DE VIDA']), max = n(d['PONTOS DE VIDA 1']);
      return {
        pv, max, ferido: n(d['GRAVEMENTE FERIDO']) != null ? n(d['GRAVEMENTE FERIDO']) : max != null ? Math.ceil(max / 2) : null,
        caixas: [['PB cabeça', cab && cab.pb], ['PB corpo', corpo && corpo.pb], ['Resist. morte', n(d['RESISTÊNCIA A MORTE'])]],
        atributos: ATRIBUTOS.map(([nome, k]) => [nome, n(d[k])]),
        ataques, pericias,
        extra: [...new Set([...CYBER.flatMap((c) => lista(d, c, 7)), ...lista(d, 'EQUIPAMENTO', 19)])],
      };
    },
  };
})();
/* ================= a ficha do sistema aberto =================
   As abas 1–3 são as páginas de ficha do sistema (SISTEMA.paginas); 4–6 são Anotações, História e Livros,
   iguais pra todos. montarFicha() põe na página as do sistema aberto (do <template id="paginas-<id>">),
   completa com vagas vazias e escondidas as que ele não usa — assim Anotações continua sendo a página 3
   (contando do 0) pra todo mundo — e chama a ficha do sistema pra montar os campos. */
const PAGINAS_FICHA = 3;
const FICHA = SISTEMA.ficha || {};

function montarFicha(dados) {
  const stage = $('#stage'), comuns = stage.querySelector('.scaler'); // a primeira página comum (Anotações)
  const t = document.getElementById('paginas-' + SISTEMA.id);
  if (t) stage.insertBefore(t.content, comuns);
  for (let i = SISTEMA.paginas.length; i < PAGINAS_FICHA; i++) {
    const vaga = el('div', 'scaler sem-pagina'); vaga.dataset.sheet = i; vaga.hidden = true;
    vaga.append(el('section', 'sheet'));
    stage.insertBefore(vaga, comuns);
  }
  document.querySelectorAll('template[id^="paginas-"]').forEach((x) => x.remove());
  // .sk-ficha: as folhas de ficha de verdade (quem precisa achar "a ficha", seja de que sistema for)
  stage.querySelectorAll(':scope > .scaler:not(.sem-pagina) > .sheet').forEach((sh, i) => { if (i < SISTEMA.paginas.length) sh.classList.add('sk-ficha'); });
  if (FICHA.montar) FICHA.montar(dados || {});
}
// página de ficha que o sistema aberto não usa
const paginaSemUso = (i) => i < PAGINAS_FICHA && i >= SISTEMA.paginas.length;
// valores calculados (no Cyberpunk RED: o ATR e a BASE das perícias)
function recalc() { if (FICHA.recalcular) FICHA.recalcular(); }
/* ================= celular em pé (tela estreita) =================
   Em pé a ficha continua sendo o desenho do PDF, com zoom livre (ver nucleo/nitidez.js). O modo
   celular (classe body.mob) só ajusta barra, menu, anotações e livros pra tela estreita. */
const MOB_MAX = 760;               // largura (px) a partir da qual vira modo celular
let mobOn = false;

function setMob(on) {
  if (on === mobOn) return;
  mobOn = on;
  document.body.classList.toggle('mob', on);
  if (window.__renderBadges) window.__renderBadges();
  applyScale();
}
// em pé: tela estreita e o celular NÃO está deitado (o teclado aberto não troca o layout)
const wantMob = () => window.innerWidth <= MOB_MAX && !phoneLandscape() && !(matchMedia('(pointer: fine)').matches && !matchMedia('(pointer: coarse)').matches);

/* ================= persistência ================= */
const KEY = chaveLocal('ficha');
let fields = [];
const status = $('#savestatus');
let saveTimer = null;
let savedExtra = {}; // chaves salvas que não têm campo na tela (ex.: versões antigas) — continuam no salvamento

// os campos da ficha na tela (todo elemento com data-f); a ficha do sistema chama de novo quando refaz os campos
function lerCampos() { fields = Array.from(document.querySelectorAll('[data-f]')); }
function collect() {
  const data = Object.assign({}, savedExtra);
  delete data.__img;
  for (const f of fields) data[f.dataset.f] = f.type === 'checkbox' ? f.checked : f.value;
  const img = $('#portrait-img');
  if (img && img.src && img.src.startsWith('data:')) data.__img = img.src;
  return data;
}
function save() {
  if (window.__gravandoBackup) return; // um arquivo acabou de ser carregado: a página vai recarregar com ele
  if (window.__fichaRemota) { status.textContent = window.__fichaRemota.salvou(collect()) || 'Salvo na ficha do player'; return; }
  try {
    localStorage.setItem(KEY, JSON.stringify(collect()));
    const h = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    status.textContent = `Salvo automaticamente às ${h}`;
    if (window.__fichaSalvouLocal) window.__fichaSalvouLocal();
  } catch (e) {
    status.textContent = 'Não consegui salvar (armazenamento cheio?)';
  }
}
function scheduleSave() {
  clearTimeout(saveTimer);
  status.textContent = 'Salvando…';
  saveTimer = setTimeout(() => { saveTimer = null; save(); }, 400);
}
// salva na hora o que foi digitado agora há pouco (sem nada esperando, não faz nada)
function salvarPendente() {
  if (saveTimer === null) return;
  clearTimeout(saveTimer); saveTimer = null;
  save();
}
// a ficha salva neste navegador (null se não tem)
function lerSalvo() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; /* corrompido */ }
}
function load(data = lerSalvo()) {
  if (!data) return;
  // antes as notas do equipamento (pág. 2) e as das armas (pág. 1) dividiam a chave "NOTAS n": agora cada uma tem a sua
  for (let i = 1; i <= 19; i++) {
    const nk = `NOTAS EQUIPAMENTO ${i}`;
    if (data[nk] === undefined && data[`NOTAS ${i}`] !== undefined) data[nk] = data[`NOTAS ${i}`];
  }
  savedExtra = data;
  for (const f of fields) {
    const v = data[f.dataset.f];
    if (v === undefined) continue;
    if (f.type === 'checkbox') f.checked = !!v; else f.value = v;
  }
  if (data.__img && $('#portrait-img')) {
    $('#portrait-img').src = data.__img;
    $('#portrait').classList.add('hasimg');
  }
  status.textContent = 'Ficha carregada — salva automaticamente neste navegador';
}

// põe na tela os dados de outra ficha (a do player, quando o mestre abre) ou volta pra ficha deste aparelho
window.__fichaColetar = () => collect();
window.__fichaAplicar = (data, chaves) => {
  data = data || {};
  const so = chaves ? new Set(chaves) : null;
  // ficha de sistema que monta os campos a partir dos próprios dados (FICHA.remontar) refaz os campos antes
  if (FICHA.remontar && (!so || so.has('__layout'))) { FICHA.remontar(data); lerCampos(); }
  if (!so) savedExtra = Object.assign({}, data);
  else for (const k of so) { if (data[k] === undefined) delete savedExtra[k]; else savedExtra[k] = data[k]; }
  for (const f of fields) {
    const k = f.dataset.f;
    if (so && !so.has(k)) continue;
    const v = data[k];
    if (f.type === 'checkbox') f.checked = !!v; else f.value = v == null ? '' : v;
  }
  if ((!so || so.has('__img')) && $('#portrait-img')) {
    const img = $('#portrait-img');
    if (data.__img) { img.src = data.__img; $('#portrait').classList.add('hasimg'); }
    else { img.removeAttribute('src'); $('#portrait').classList.remove('hasimg'); }
  }
  recalc();
  if (window.__renderBadges) window.__renderBadges();
};
window.__fichaLocal = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch { return {}; } };
window.__fichaVoltarLocal = () => { window.__fichaAplicar(window.__fichaLocal()); status.textContent = 'Ficha deste aparelho'; };

/* ================= tecla Esc: fecha só o que está por cima =================
   Cada parte que abre alguma coisa por cima da página (menu, gaveta, balão, painel…) se registra com
   aoEsc(prioridade, fechar): `fechar` fecha e devolve true se havia algo aberto. Um Esc fecha só a
   camada de maior prioridade que estava aberta. Janelas modais (confirmar, janelas do dossiê, janelas da
   Comunidade) tratam o próprio Esc e marcam o evento, então nada por baixo fecha junto.
   Prioridades: 80 janela de página salva · 70 modo de vincular · 60 balões da Comunidade (sino, conta)
   · 55 painel Ferramentas · 50 controles de zoom · 45 quadro (seleção, tela cheia) · 40 menu · 30 gaveta do leitor. */
const camadasEsc = [];
function aoEsc(prioridade, fechar) {
  camadasEsc.push({ prioridade, fechar });
  camadasEsc.sort((a, b) => b.prioridade - a.prioridade);
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  for (const c of camadasEsc) if (c.fechar()) { e.preventDefault(); return; }
});
// ---------- moldura de folha: linha fina com cantos cortados e degraus no meio, como as páginas da ficha ----------
// criarMoldura() devolve { svg, seguir(el) }: o <svg class="sk-moldura"> se redesenha no tamanho de el.
// Usada pela folha da Comunidade e pela tela de escolha de RPG.
function criarMoldura() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  svg.setAttribute('class', 'sk-moldura'); svg.setAttribute('aria-hidden', 'true'); svg.append(path);
  function desenhar(W, H) {
    if (!W || !H) return;
    const p = matchMedia('(max-width:640px)').matches;
    const c = p ? 12 : 18, d = p ? 4 : 6, e = 1, w = W - 2 * e, h = H - 2 * e; // corte, degrau, meia linha
    const m = Math.round(w * 0.5), n = Math.round(h * 0.5);
    const pts = [[0, d + c], [c, d], [m - d, d], [m, 0], [w - d - c, 0], [w - d, c], [w - d, n - d], [w, n], [w, h - d - c], [w - c, h - d],
      [m + d, h - d], [m, h], [d + c, h], [d, h - c], [d, n + d], [0, n]];
    path.setAttribute('d', 'M' + pts.map(([x, y]) => `${x + e} ${y + e}`).join(' L') + ' Z');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H);
  }
  const ro = new ResizeObserver((es) => { for (const en of es) { const r = en.target.getBoundingClientRect(); desenhar(Math.round(r.width), Math.round(r.height)); } });
  let alvo = null;
  return { svg, seguir(el) { if (alvo) ro.unobserve(alvo); alvo = el; ro.observe(el); } };
}
// ---------- cor do site (a "vermelha" da ficha: linhas, faixas, botões) ----------
// Escolhida no menu da conta → Aparência; fica neste navegador e vai junto no backup.
const COR_PADRAO = '#cf2b21';
const CORES_SITE = [['#cf2b21', 'Vermelho padrão'], ['#f2a900', 'Amarelo'], ['#e06c1f', 'Laranja'], ['#21a0cf', 'Azul'],
  ['#1fb8a6', 'Ciano'], ['#3fae5a', 'Verde'], ['#9b59cf', 'Roxo'], ['#e0457a', 'Rosa']];
const THEME_KEY = 'cpr-tema-v2'; // nova chave: ignora a cor azul salva antes, e abre no vermelho padrão da ficha
const corDaFicha = () => getComputedStyle(document.documentElement).getPropertyValue('--red').trim() || COR_PADRAO;
function darker(hex) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.round(v * 0.72));
  return `#${((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')}`;
}
function applyTheme(c, save = true) {
  document.documentElement.style.setProperty('--red', c);
  document.documentElement.style.setProperty('--red-dark', darker(c));
  // a barra do celular (hora, bateria) acompanha a cor do site
  const barra = document.querySelector('meta[name="theme-color"]'); if (barra) barra.content = c;
  if (save) { try { localStorage.setItem(THEME_KEY, c); } catch { /* ok */ } }
}
{
  let salva = null; try { salva = localStorage.getItem(THEME_KEY); } catch { /* ok */ }
  applyTheme(/^#[0-9a-f]{6}$/i.test(salva || '') ? salva : COR_PADRAO, false);
}
/* ================= zoom da ficha =================
   A ficha (desenho de 1920×1080) fica encaixada na tela ('fit') ou num zoom escolhido ('manual').
   No PC o encaixe leva em conta o zoom do navegador (Ctrl + / Ctrl −): com 125% a ficha fica 25% maior e rola.
   As interações (Ctrl + rodinha no ponto do mouse, arrastar com o botão direito, botões e toque no celular) ficam em nucleo/nitidez.js. */
let zoomMode = 'fit';   // 'fit' | 'manual'
let zoomVal = 1;        // escala manual
const ZMIN = 0.2, ZMAX = 2.5;

const ZOOM_OK = !!(window.CSS && CSS.supports && CSS.supports('zoom', '0.5'));
const NIVEIS_NAVEGADOR = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];

// aparelho de toque com tela de celular (no PC com zoom alto a janela fica estreita, mas continua sendo PC)
function celular() {
  return matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches
    && (document.body.classList.contains('mob') || document.body.classList.contains('land') || Math.min(screen.width, screen.height) <= 600);
}
// zoom do navegador, deduzido da janela (1 quando não dá pra saber)
function zoomNavegador() {
  if (celular() || !window.outerWidth || !window.innerWidth) return 1;
  const r = window.outerWidth / window.innerWidth;
  let melhor = 1, dif = 9;
  for (const n of NIVEIS_NAVEGADOR) { const d = Math.abs(r - n * 1.008); if (d < dif) { dif = d; melhor = n; } }
  return dif <= 0.03 * melhor ? melhor : 1; // janela com painel lateral aberto etc.: não dá pra saber, fica como estava
}
window.__zoomNavegador = zoomNavegador;
// escala em que a página inteira cabe na tela (largura e altura; deitado, só a largura)
function encaixe(z, land, vw) {
  if (z == null) { land = document.body.classList.contains('land'); z = zoomNavegador(); vw = (document.documentElement.clientWidth - (land ? 56 : 16) - (window.__ladoW || 0)) * z; }
  let s = Math.min(vw, 1920 * z) / 1920;
  if (!land) { const tb = document.querySelector('.toolbar'); const vh = (window.innerHeight - (tb ? tb.offsetHeight : 0) - 60) * z; s = Math.min(s, Math.max(0.2, vh / 1080)); }
  return s;
}
function applyScale() {
  const land = document.body.classList.contains('land');
  const z = zoomMode === 'fit' ? zoomNavegador() : 1;
  const vw = (document.documentElement.clientWidth - (land ? 56 : 16) - (window.__ladoW || 0)) * z;
  let s;
  if (zoomMode === 'fit') s = encaixe(z, land, vw);
  else s = Math.min(ZMAX, Math.max(ZMIN, zoomVal));
  const fluid = document.body.classList.contains('mob');
  for (const sc of document.querySelectorAll('.scaler')) {
    if ((fluid && sc.classList.contains('fl')) || (land && sc.classList.contains('fl'))) {
      const fl = sc.querySelector('.sheet'); sc.style.width = ''; sc.style.height = ''; fl.style.transform = ''; fl.style.zoom = '';
      continue;
    }
    sc.style.width = `${1920 * s}px`;
    sc.style.height = `${1080 * s}px`;
    const sh = sc.querySelector('.sheet');
    if (ZOOM_OK) { sh.style.transform = ''; sh.style.zoom = s; } else sh.style.transform = `scale(${s})`;
  }
  const pct = document.getElementById('zoom-pct'); if (pct) pct.textContent = `${Math.round(s * 100)}%`;
}
/* ================= menu ☰: o caco do canto quebrado cai =================
   Abrindo, o menu desliza como sempre e chega inteiro: o caco do canto de baixo à direita vai junto, desenhado num
   <canvas> por cima do recorte. Quando o menu para, o caco fica preto piscando (vidro morrendo) e cai pra fora da
   tela com umas lasquinhas, deixando o corte do clip-path. Fechando, só desliza. O efeito é só visual: o estado
   (classe .open) e os cliques não esperam por ele. Pra quem pede menos movimento e no celular deitado (o menu
   ocupa a tela toda, sem o corte), não tem caco.
   O canto (CANTO) tem que bater com o clip-path de #menu#menu em estilos/nucleo/menu-scouter.css. */
let menuQuebraAnim = null;
function menuQuebra(menu, abrindo) {
  const CANTO = (W, H) => [[W, H - 76], [W - 20, H - 48], [W - 27, H - 50], [W - 31, H - 40], [W - 54, H], [W, H]];
  if (menuQuebraAnim) menuQuebraAnim.fim();
  if (!abrindo || document.body.classList.contains('land') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r0 = menu.getBoundingClientRect();
  if (!r0.width || !r0.height) return;
  const W = r0.width, H = r0.height;

  // a cor do site (vem da variável) pra borda e o tom do caco
  const sonda = document.createElement('i'); sonda.style.color = 'var(--red)'; sonda.style.display = 'none';
  menu.append(sonda); const cor = getComputedStyle(sonda).color; sonda.remove();
  const rgb = (cor.match(/\d+/g) || [207, 43, 33]).slice(0, 3).join(',');

  const tela = document.createElement('canvas');
  tela.className = 'mq-caco'; tela.setAttribute('aria-hidden', 'true');
  tela.style.zIndex = String((parseInt(getComputedStyle(menu).zIndex, 10) || 100) + 1);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  tela.width = Math.round(innerWidth * dpr); tela.height = Math.round(innerHeight * dpr);
  document.body.append(tela);
  const ctx = tela.getContext('2d'); ctx.scale(dpr, dpr);
  const caco = (pts, x, y, giro, alfa, preto) => {
    if (alfa <= 0.01) return;
    ctx.save(); ctx.globalAlpha = alfa; ctx.translate(x, y); ctx.rotate(giro);
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath();
    ctx.fillStyle = preto ? `rgba(5,5,6,${preto})` : 'rgba(6,8,10,.55)'; ctx.fill();
    if (!preto || preto < 1) { ctx.fillStyle = `rgba(${rgb},${0.3 * (1 - (preto || 0))})`; ctx.fill(); }
    ctx.strokeStyle = `rgba(${rgb},.95)`; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
  };

  const canto = CANTO(W, H);
  const ccx = canto.reduce((s, p) => s + p[0], 0) / canto.length, ccy = canto.reduce((s, p) => s + p[1], 0) / canto.length;
  const rel = canto.map(([x, y]) => [x - ccx, y - ccy]);
  // lasquinhas pretas que soltam junto do caco
  const farelos = Array.from({ length: 5 }, () => {
    const s = 5 + Math.random() * 6;
    return { p: [[-s, -s * 0.6], [s, -s * 0.2], [-s * 0.2, s]], x: W - 10 - Math.random() * 40, y: H - Math.random() * 50,
      vx: 20 + Math.random() * 110, vy: -60 - Math.random() * 160, giro: (Math.random() * 2 - 1) * 9 };
  });
  // DESLIZA cobre o deslizar do CSS (.22s em estilos/nucleo/menu.css)
  const DESLIZA = 260, ESCURECE = 220, CAI = 650, total = DESLIZA + ESCURECE + CAI;
  const ini = performance.now();
  const fim = () => {
    if (menuQuebraAnim !== a) return;
    menuQuebraAnim = null; cancelAnimationFrame(a.raf); clearTimeout(a.t);
    tela.remove();
  };
  const quadro = (agora) => {
    if (menuQuebraAnim !== a) return;
    const t = agora - ini, r = menu.getBoundingClientRect();
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (t < DESLIZA) caco(rel, r.left + ccx, r.top + ccy, 0, 1, 0); // inteiro, deslizando junto
    else {
      const tq = t - DESLIZA;
      const pe = tq / ESCURECE;
      const preto = pe < 0.25 ? 0.05 + pe * 2.4 : pe < 0.4 ? 0.15 : pe < 0.6 ? 1 : pe < 0.72 ? 0.45 : 1;
      const tc = Math.max(0, tq - ESCURECE) / 1000; // segundos caindo
      const kc = Math.min(1, Math.max(0, (tq - ESCURECE) / CAI));
      const alfa = kc > 0.6 ? 1 - (kc - 0.6) / 0.4 : 1;
      caco(rel, r.left + ccx + 70 * tc, r.top + ccy - 140 * tc + 0.5 * 1800 * tc * tc, 1.7 * tc, alfa, preto);
      if (tc > 0) for (const f of farelos) caco(f.p, r.left + f.x + f.vx * tc, r.top + f.y + f.vy * tc + 0.5 * 1800 * tc * tc, f.giro * tc, alfa, 1);
    }
    if (t < total) a.raf = requestAnimationFrame(quadro); else fim();
  };
  const a = { fim, raf: 0, t: 0 };
  menuQuebraAnim = a;
  a.raf = requestAnimationFrame(quadro);
  a.t = setTimeout(fim, total + 400); // se a aba ficar sem quadros (em segundo plano), termina mesmo assim
}
/* ================= menu / abas ================= */
// Troca a página visível (0–2 ficha, 3 anotações, 4 história, 5 livros).
// Quem precisa reagir escuta os eventos em window, em vez de embrulhar esta função:
//   'sk:trocando-pagina' — antes da troca (fechar a Comunidade, sair da leitura…)
//   'sk:pagina'          — depois da troca (brilho das linhas, entrar na leitura, ajustar o zoom…)
// Os dois levam { detail: { pagina } }.
function showPage(i) {
  if (paginaSemUso(i)) i = 0;
  if (i >= PAGINAS_FICHA && document.body.classList.contains('cm-guardada')) i = 0; // ficha guardada aberta: só as páginas da ficha
  dispatchEvent(new CustomEvent('sk:trocando-pagina', { detail: { pagina: i } }));
  document.querySelectorAll('.tab').forEach((t, k) => t.classList.toggle('active', k === i));
  document.querySelectorAll('.sheet').forEach((s, k) => s.classList.toggle('active', k === i));
  document.querySelectorAll('.scaler').forEach((sc, k) => { sc.style.display = k === i ? 'block' : 'none'; });
  document.body.classList.toggle('on-board', i === 4);
  applyScale();
  window.scrollTo({ top: 0 });
  if (i === 4 && window.__boardShow) window.__boardShow();
  dispatchEvent(new CustomEvent('sk:pagina', { detail: { pagina: i } }));
}
// abas do menu: as páginas de ficha do sistema e depois Anotações, História e Livros, numeradas em ordem
function rotularAbas() {
  let n = 0;
  const folhas = document.querySelectorAll('#stage > .scaler > .sheet');
  document.querySelectorAll('#fold-paginas .tab').forEach((t, i) => {
    const nome = i < PAGINAS_FICHA ? SISTEMA.paginas[i] : t.textContent.split(' · ').pop();
    t.hidden = !nome;
    if (!nome) return;
    t.textContent = `${++n} · ${nome}`;
    if (folhas[i]) folhas[i].setAttribute('aria-label', `Página ${n} — ${nome}`);
  });
}
function openMenu(o) {
  const m = $('#menu'), antes = m.classList.contains('open');
  m.classList.toggle('open', o);
  if (antes !== !!o) menuQuebra(m, !!o); // abrindo, o caco do canto cai (nucleo/menu-quebra.js)
  $('#backdrop').classList.toggle('open', o);
  $('#zoom-fab').classList.toggle('hide', !o); // a lupa só aparece com o menu aberto
  if (!o) $('#zoom-pop').classList.remove('open');
}

// ---------- conta por e-mail e senha: janelas de Entrar, Criar conta e Esqueci a senha ----------
// No visual da tela inicial (pergaminho). Servem pra tela inicial (escolha-rpg.js) e pra Comunidade (lobby e menu da
// conta). Quem faz o login de verdade é o fb.js (__cmEntrarEmail, __cmCriarConta, __cmEsqueciSenha); depois de entrar
// ele recarrega a página, igual ao login com Google. contaEmail.abrir(modo, { antes }) — antes() roda logo antes de
// entrar (a Comunidade usa pra voltar pra ela depois de recarregar).

const contaEmail = (() => {
  let fundo = null, janela = null, voltarFoco = null, opcoes = {};

  function el(tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    e.append(...filhos.flat().filter((f) => f != null));
    return e;
  }
  const X = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  // o que o Firebase responde, em português e dizendo o que fazer
  function mensagem(e) {
    const c = String((e && e.code) || '');
    if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return 'E-mail ou senha não conferem. Confira e tente de novo.';
    if (/email-already-in-use/.test(c)) return 'Já existe uma conta com esse e-mail. Toque em Entrar.';
    if (/weak-password/.test(c)) return 'A senha precisa de pelo menos 6 caracteres.';
    if (/invalid-email|missing-email/.test(c)) return 'Esse e-mail não parece certo. Confira se digitou tudo.';
    if (/too-many-requests/.test(c)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
    if (/operation-not-allowed/.test(c)) return 'A conta por e-mail ainda não foi ligada no Sketcher. Por enquanto, entre com o Google.';
    if (/network-request-failed/.test(c)) return 'Sem internet agora. Confira a conexão e tente de novo.';
    if (/user-disabled/.test(c)) return 'Essa conta foi desativada.';
    if (/sem_servidor|sem-config/.test(c)) return 'A conta não está disponível neste endereço.';
    return 'Não deu certo agora. Tente de novo.';
  }

  // carrega o fb.js (só vem quando precisa) e espera ele chegar; sem Firebase configurado, não tem conta
  async function api(nome) {
    const a = await (window.__fbCarregar ? window.__fbCarregar() : window.__fbPronto || Promise.resolve(null));
    if (!a || typeof window[nome] !== 'function') throw { code: 'sem-config' };
    return window[nome];
  }

  function montar() {
    if (fundo) return;
    fundo = el('div', { id: 'sk-conta-email', class: 'ini-janela-fundo', hidden: '' });
    fundo.addEventListener('mousedown', (e) => { if (e.target === fundo) fechar(); });
    fundo.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); return; }
      if (e.key !== 'Tab' || !janela) return;
      const fs = [...janela.querySelectorAll('button:not([disabled]),input,a[href]')].filter((x) => x.getClientRects().length);
      const i = fs.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); fs[fs.length - 1].focus(); }
      else if (!e.shiftKey && i === fs.length - 1) { e.preventDefault(); fs[0].focus(); }
    });
    document.body.append(fundo);
  }

  const campo = (rot, attrs, dica) => el('label', { class: 'ini-campo' }, el('span', { text: rot }), el('input', attrs), dica ? el('small', { text: dica }) : null);

  // monta a janela do modo pedido
  function pintar(modo, email) {
    const erro = el('p', { class: 'ini-erro', role: 'alert' });
    const topo = (rot, tit, txt) => [el('span', { class: 'ini-rot', text: rot }), el('h2', { class: 'ini-tit', id: 'ini-janela-tit', text: tit }), txt ? el('p', { class: 'ini-txt', text: txt }) : null];
    const fechar_ = el('button', { type: 'button', class: 'ini-x', 'aria-label': 'Fechar', title: 'Fechar (Esc)', onclick: () => fechar() });
    fechar_.innerHTML = X;
    const ir = (m, texto) => el('button', { type: 'button', class: 'ini-link', text: texto, onclick: () => trocar(m) });
    let corpo;

    async function enviar(ev, bt, rotulo, trabalho) {
      ev.preventDefault();
      erro.textContent = '';
      bt.disabled = true; const antes = bt.textContent; bt.textContent = rotulo;
      try { await trabalho(); }
      catch (e) { erro.textContent = typeof e === 'string' ? e : mensagem(e); bt.disabled = false; bt.textContent = antes; }
    }

    if (modo === 'entrar') {
      const em = campo('E-mail', { type: 'email', name: 'email', autocomplete: 'email', required: '', inputmode: 'email', value: email || '' });
      const se = campo('Senha', { type: 'password', name: 'senha', autocomplete: 'current-password', required: '' });
      const bt = el('button', { type: 'submit', class: 'ini-bt roxo', text: 'Entrar' });
      corpo = [...topo('Conta', 'Entrar', 'Use o e-mail e a senha da sua conta do Sketcher.'),
        el('form', { novalidate: '', onsubmit: (ev) => enviar(ev, bt, 'Entrando…', async () => {
          const e = em.querySelector('input').value.trim(), s = se.querySelector('input').value;
          if (!/^\S+@\S+\.\S+$/.test(e)) throw 'Digite o e-mail da conta.';
          if (!s) throw 'Digite a senha.';
          const f = await api('__cmEntrarEmail');
          if (opcoes.antes) opcoes.antes();
          await f(e, s);
        }) }, em, se, erro, bt),
        el('div', { class: 'ini-janela-pe' }, ir('esqueci', 'Esqueci a senha'), el('span', null, 'Ainda não tem conta? ', ir('criar', 'Criar conta')))];
    } else if (modo === 'criar') {
      const no = campo('Nome', { type: 'text', name: 'nome', autocomplete: 'nickname', required: '', maxlength: '40' }, 'É o nome que a mesa vê.');
      const em = campo('E-mail', { type: 'email', name: 'email', autocomplete: 'email', required: '', inputmode: 'email', value: email || '' }, 'Só serve pra entrar; ninguém da mesa vê.');
      const se = campo('Senha', { type: 'password', name: 'senha', autocomplete: 'new-password', required: '', minlength: '6' }, 'Pelo menos 6 caracteres.');
      const bt = el('button', { type: 'submit', class: 'ini-bt roxo', text: 'Criar conta' });
      const legal = el('p', { class: 'ini-legal' }, 'Ao criar a conta você aceita os ', el('a', { href: 'termos.html', target: '_blank', rel: 'noopener', text: 'Termos de Uso' }),
        ' e a ', el('a', { href: 'privacidade.html', target: '_blank', rel: 'noopener', text: 'Privacidade' }), '.');
      corpo = [...topo('Conta', 'Criar conta', null),
        el('form', { novalidate: '', onsubmit: (ev) => enviar(ev, bt, 'Criando…', async () => {
          const n = no.querySelector('input').value.trim(), e = em.querySelector('input').value.trim(), s = se.querySelector('input').value;
          if (!n) throw 'Digite o seu nome.';
          if (!/^\S+@\S+\.\S+$/.test(e)) throw 'Esse e-mail não parece certo. Confira se digitou tudo.';
          if (s.length < 6) throw 'A senha precisa de pelo menos 6 caracteres.';
          const f = await api('__cmCriarConta');
          if (opcoes.antes) opcoes.antes();
          await f(n.slice(0, 40), e, s);
        }) }, no, em, se, legal, erro, bt),
        el('div', { class: 'ini-janela-pe centro' }, el('span', null, 'Já tem uma conta? ', ir('entrar', 'Entrar')))];
    } else {
      const em = campo('E-mail', { type: 'email', name: 'email', autocomplete: 'email', required: '', inputmode: 'email', value: email || '' });
      const bt = el('button', { type: 'submit', class: 'ini-bt roxo', text: 'Mandar link' });
      const form = el('form', { novalidate: '', onsubmit: (ev) => enviar(ev, bt, 'Mandando…', async () => {
        const e = em.querySelector('input').value.trim();
        if (!/^\S+@\S+\.\S+$/.test(e)) throw 'Digite o e-mail da conta.';
        const f = await api('__cmEsqueciSenha');
        await f(e).catch((x) => { if (!/user-not-found/.test(String(x && x.code))) throw x; });
        // mesma resposta com ou sem conta: não entrega quem tem cadastro
        form.replaceWith(el('p', { class: 'ini-ok', role: 'status', text: 'Pronto. Se esse e-mail tiver conta, o link chega em alguns minutos. Olhe também a caixa de spam.' }));
      }) }, em, erro, bt);
      corpo = [...topo('Conta', 'Esqueci a senha', 'Digite o e-mail da conta. A gente manda um link pra você criar uma senha nova.'), form,
        el('div', { class: 'ini-janela-pe centro' }, ir('entrar', 'Voltar pra entrar'))];
    }
    janela = el('div', { class: 'ini-janela', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ini-janela-tit', 'data-modo': modo }, fechar_, ...corpo);
    fundo.replaceChildren(janela);
    const primeiro = janela.querySelector('input:not([value]), input[value=""]') || janela.querySelector('input') || janela.querySelector('button');
    if (primeiro) primeiro.focus({ preventScroll: true });
  }

  // troca de janela levando o e-mail digitado
  function trocar(modo) {
    const e = janela && janela.querySelector('input[type=email]');
    pintar(modo, e ? e.value.trim() : '');
  }

  function abrir(modo = 'entrar', op = {}) {
    montar();
    opcoes = op || {};
    if (fundo.hidden) voltarFoco = document.activeElement;
    fundo.hidden = false;
    pintar(modo, '');
  }
  function fechar() {
    if (!fundo || fundo.hidden) return false;
    fundo.hidden = true; fundo.replaceChildren(); janela = null;
    const v = voltarFoco; voltarFoco = null;
    if (v && v.isConnected && v.getClientRects().length) v.focus({ preventScroll: true });
    return true;
  }
  aoEsc(96, () => fechar());
  return { abrir, fechar, aberta: () => !!fundo && !fundo.hidden, mensagem };
})();
// ---------- tela inicial: o portal do Sketcher (escolher o RPG e entrar na conta) ----------
// Aparece sozinha toda vez que o site abre (html.sk-escolher, decidido em cabeca/sistema.js) e pelo "Trocar de RPG"
// (menu ☰, menu da conta e entrada da Comunidade). É o desenho do Matheus em três tamanhos (computador, tablet e celular):
// o SVG de cada um (src/inicio/arte-*.svg) fica por baixo e os cards, a dica, o Começar, a conta e a engrenagem ficam por
// cima, nas coordenadas do desenho. A composição inteira aumenta ou diminui pra caber (zoom em --ini-z).
// Tocar num card marca o sistema; "Começar" (ou "Bora jogar?") entra. D&D e Ordem Paranormal estão no desenho e ainda
// não existem no site: aparecem e avisam que estão chegando — pra ligar um, basta registrar o mesmo id em SISTEMAS.
// Escolher o RPG que já está aberto só fecha a tela; escolher outro chama trocarSistema (recarrega).

// o RPG aberto aparece no título da aba, na barra e no menu ☰
document.title = `Sketcher · ${SISTEMA.nome}`;
for (const id of ['marca-rpg', 'btn-rpg-nome']) { const e = document.getElementById(id); if (e) e.textContent = SISTEMA.nome; }

const ARTE_INICIO = {
  pc: { W: 1440, H: 924, arte: `<svg class="ini-arte" aria-hidden="true" focusable="false" viewBox="0 0 1440 924" fill="none" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
<g clip-path="url(#clip0_2_2)">












<path opacity="0.72" d="M46 248C53.33 246.75 57 241.99 57 233.7C58.32 243.23 61.99 248 68 248C60.67 249.1 57 253.87 57 262.3C55.68 252.77 52.01 248 46 248Z" fill="#D8AA74" class="ini-brilho b0"></path>
<path opacity="0.72" d="M43 401C47.67 400.21 50 397.17 50 391.9C50.84 397.97 53.17 401 57 401C52.33 401.7 50 404.73 50 410.1C49.16 404.03 46.83 401 43 401Z" fill="#D8AA74" class="ini-brilho b1"></path>
<path opacity="0.72" d="M1372 326C1378 324.98 1381 321.08 1381 314.3C1382.08 322.1 1385.08 326 1390 326C1384 326.9 1381 330.8 1381 337.7C1379.92 329.9 1376.92 326 1372 326Z" fill="#D8AA74" class="ini-brilho b2"></path>
<path opacity="0.72" d="M1377 756C1384.33 754.75 1388 749.99 1388 741.7C1389.32 751.23 1392.99 756 1399 756C1391.67 757.1 1388 761.87 1388 770.3C1386.68 760.77 1383.01 756 1377 756Z" fill="#D8AA74" class="ini-brilho b3"></path>
<path opacity="0.72" d="M43 747C48.33 746.09 51 742.63 51 736.6C51.96 743.53 54.63 747 59 747C53.67 747.8 51 751.27 51 757.4C50.04 750.47 47.37 747 43 747Z" fill="#D8AA74" class="ini-brilho b0"></path>
<path opacity="0.72" d="M1335 135C1341.67 133.87 1345 129.53 1345 122C1346.2 130.67 1349.53 135 1355 135C1348.33 136 1345 140.33 1345 148C1343.8 139.33 1340.47 135 1335 135Z" fill="#D8AA74" class="ini-brilho b1"></path>
<path opacity="0.72" d="M670.52 460C675.19 459.21 677.52 456.17 677.52 450.9C678.36 456.97 680.69 460 684.52 460C679.85 460.7 677.52 463.73 677.52 469.1C676.68 463.03 674.35 460 670.52 460Z" fill="#D8AA74" class="ini-brilho b2"></path>
<path opacity="0.72" d="M525.92 356C532.59 354.87 535.92 350.53 535.92 343C537.12 351.67 540.45 356 545.92 356C539.25 357 535.92 361.33 535.92 369C534.72 360.33 531.39 356 525.92 356Z" fill="#D8AA74" class="ini-brilho b3"></path>
<path opacity="0.72" d="M38 509C42 508.32 44 505.72 44 501.2C44.72 506.4 46.72 509 50 509C46 509.6 44 512.2 44 516.8C43.28 511.6 41.28 509 38 509Z" fill="#D8AA74" class="ini-brilho b0"></path>
<circle cx="789.6" cy="593.6" r="0.86" fill="#D4A57F" opacity="0.36"></circle>
<circle cx="797.6" cy="483" r="0.26" fill="#D4A57F" opacity="0.43"></circle>
<circle cx="99.9" cy="112.2" r="0.95" fill="#D4A57F" opacity="0.41"></circle>
<circle cx="1274" cy="792.3" r="0.83" fill="#D4A57F" opacity="0.35"></circle>
<circle cx="873.7" cy="554.2" r="1.02" fill="#D4A57F" opacity="0.15"></circle>
<circle cx="880.4" cy="763.9" r="0.75" fill="#D4A57F" opacity="0.23"></circle>
<circle cx="1404" cy="619.9" r="0.93" fill="#D4A57F" opacity="0.2"></circle>
<circle cx="894.4" cy="498.4" r="0.83" fill="#D4A57F" opacity="0.32"></circle>
<circle cx="987.6" cy="826.6" r="0.62" fill="#D4A57F" opacity="0.18"></circle>
<circle cx="829.4" cy="203.5" r="0.92" fill="#D4A57F" opacity="0.17"></circle>
<circle cx="1167.7" cy="703.3" r="0.47" fill="#D4A57F" opacity="0.16"></circle>
<circle cx="949.2" cy="421.6" r="0.44" fill="#D4A57F" opacity="0.38"></circle>
<circle cx="394.7" cy="847.5" r="0.84" fill="#D4A57F" opacity="0.41"></circle>
<circle cx="1009.5" cy="702.6" r="0.53" fill="#D4A57F" opacity="0.22"></circle>
<circle cx="358" cy="219.5" r="0.39" fill="#D4A57F" opacity="0.28"></circle>
<circle cx="841.5" cy="733.7" r="0.89" fill="#D4A57F" opacity="0.18"></circle>
<circle cx="120.4" cy="706" r="0.37" fill="#D4A57F" opacity="0.25"></circle>
<circle cx="1375.5" cy="716.7" r="0.75" fill="#D4A57F" opacity="0.34"></circle>
<circle cx="519.3" cy="504.7" r="1.04" fill="#D4A57F" opacity="0.46"></circle>
<circle cx="485.7" cy="191.5" r="0.48" fill="#D4A57F" opacity="0.41"></circle>
<circle cx="582.7" cy="391.7" r="0.38" fill="#D4A57F" opacity="0.22"></circle>
<circle cx="507.1" cy="118.1" r="0.58" fill="#D4A57F" opacity="0.34"></circle>
<circle cx="1403.8" cy="414.8" r="0.5" fill="#D4A57F" opacity="0.33"></circle>
<circle cx="746.3" cy="196.5" r="0.37" fill="#D4A57F" opacity="0.41"></circle>
<circle cx="626.8" cy="647" r="0.91" fill="#D4A57F" opacity="0.34"></circle>
<circle cx="259.4" cy="246.2" r="0.95" fill="#D4A57F" opacity="0.43"></circle>
<circle cx="1410.6" cy="385.7" r="0.33" fill="#D4A57F" opacity="0.22"></circle>
<circle cx="1068.8" cy="835.2" r="1.03" fill="#D4A57F" opacity="0.21"></circle>
<circle cx="772.2" cy="610.9" r="0.74" fill="#D4A57F" opacity="0.3"></circle>
<circle cx="586.1" cy="749.3" r="0.34" fill="#D4A57F" opacity="0.33"></circle>
<circle cx="832.1" cy="76.7" r="0.32" fill="#D4A57F" opacity="0.29"></circle>
<circle cx="1322.5" cy="127.3" r="0.36" fill="#D4A57F" opacity="0.4"></circle>
<circle cx="843" cy="275.4" r="0.63" fill="#D4A57F" opacity="0.45"></circle>
<circle cx="1381.5" cy="437" r="0.54" fill="#D4A57F" opacity="0.24"></circle>
<circle cx="889" cy="827.4" r="0.88" fill="#D4A57F" opacity="0.29"></circle>
<circle cx="834.8" cy="491.8" r="0.39" fill="#D4A57F" opacity="0.44"></circle>
<circle cx="407.3" cy="535.5" r="0.6" fill="#D4A57F" opacity="0.49"></circle>
<circle cx="112.1" cy="538" r="0.54" fill="#D4A57F" opacity="0.26"></circle>
<circle cx="1361.2" cy="93.3" r="0.35" fill="#D4A57F" opacity="0.19"></circle>
<circle cx="234.6" cy="777" r="0.23" fill="#D4A57F" opacity="0.41"></circle>
<circle cx="619.2" cy="833.5" r="0.65" fill="#D4A57F" opacity="0.44"></circle>
<circle cx="678.7" cy="740.8" r="0.63" fill="#D4A57F" opacity="0.27"></circle>
<circle cx="1025.9" cy="318.3" r="0.74" fill="#D4A57F" opacity="0.41"></circle>
<circle cx="486.5" cy="320.7" r="0.25" fill="#D4A57F" opacity="0.41"></circle>
<circle cx="446.1" cy="812.6" r="0.55" fill="#D4A57F" opacity="0.49"></circle>
<circle cx="1219.4" cy="847.1" r="0.55" fill="#D4A57F" opacity="0.14"></circle>
<circle cx="905.1" cy="162.5" r="0.83" fill="#D4A57F" opacity="0.48"></circle>
<circle cx="521.9" cy="604.4" r="1.01" fill="#D4A57F" opacity="0.47"></circle>
<circle cx="1319.1" cy="367.9" r="0.57" fill="#D4A57F" opacity="0.44"></circle>
<circle cx="164.5" cy="822.5" r="1" fill="#D4A57F" opacity="0.26"></circle>
<circle cx="492" cy="166.4" r="0.22" fill="#D4A57F" opacity="0.41"></circle>
<circle cx="485.5" cy="491.1" r="0.56" fill="#D4A57F" opacity="0.32"></circle>
<circle cx="552" cy="497.8" r="0.47" fill="#D4A57F" opacity="0.27"></circle>
<circle cx="887" cy="846.5" r="0.99" fill="#D4A57F" opacity="0.33"></circle>
<circle cx="997.7" cy="395.4" r="0.91" fill="#D4A57F" opacity="0.15"></circle>
<circle cx="770.2" cy="286" r="0.27" fill="#D4A57F" opacity="0.39"></circle>
<circle cx="204" cy="146.2" r="1.02" fill="#D4A57F" opacity="0.4"></circle>
<circle cx="909.3" cy="560.2" r="1" fill="#D4A57F" opacity="0.25"></circle>
<circle cx="174" cy="489.4" r="0.27" fill="#D4A57F" opacity="0.17"></circle>
<circle cx="1051.9" cy="182.3" r="0.36" fill="#D4A57F" opacity="0.15"></circle>
<circle cx="498.3" cy="263" r="0.45" fill="#D4A57F" opacity="0.37"></circle>
<circle cx="766.4" cy="721" r="0.32" fill="#D4A57F" opacity="0.4"></circle>
<circle cx="1176.3" cy="515.1" r="0.32" fill="#D4A57F" opacity="0.14"></circle>
<circle cx="728.1" cy="311" r="0.66" fill="#D4A57F" opacity="0.14"></circle>
<circle cx="261.1" cy="646" r="0.24" fill="#D4A57F" opacity="0.17"></circle>
<circle cx="232.1" cy="846.6" r="0.32" fill="#D4A57F" opacity="0.27"></circle>
<circle cx="366.2" cy="214.3" r="0.7" fill="#D4A57F" opacity="0.33"></circle>
<circle cx="760.8" cy="791.6" r="0.37" fill="#D4A57F" opacity="0.38"></circle>
<circle cx="168" cy="793" r="0.72" fill="#D4A57F" opacity="0.47"></circle>
<circle cx="162.1" cy="66.8" r="0.8" fill="#D4A57F" opacity="0.25"></circle>
<circle cx="386.1" cy="657.8" r="0.26" fill="#D4A57F" opacity="0.29"></circle>
<circle cx="1306.9" cy="177.9" r="0.53" fill="#D4A57F" opacity="0.18"></circle>
<circle cx="375.1" cy="753.8" r="0.89" fill="#D4A57F" opacity="0.2"></circle>
<circle cx="124.6" cy="381.9" r="0.76" fill="#D4A57F" opacity="0.29"></circle>
<circle cx="770.4" cy="285.7" r="0.25" fill="#D4A57F" opacity="0.15"></circle>
<circle cx="753.7" cy="320.3" r="0.41" fill="#D4A57F" opacity="0.18"></circle>
<circle cx="957.6" cy="378.8" r="0.84" fill="#D4A57F" opacity="0.49"></circle>
<circle cx="243.1" cy="296.7" r="0.78" fill="#D4A57F" opacity="0.49"></circle>
<circle cx="1191.9" cy="571.5" r="0.81" fill="#D4A57F" opacity="0.14"></circle>
<circle cx="368.6" cy="801.8" r="0.76" fill="#D4A57F" opacity="0.38"></circle>
<circle cx="944.5" cy="170.5" r="0.71" fill="#D4A57F" opacity="0.43"></circle>
<circle cx="231.1" cy="484.9" r="0.27" fill="#D4A57F" opacity="0.24"></circle>
<circle cx="496.4" cy="457.9" r="0.78" fill="#D4A57F" opacity="0.38"></circle>
<circle cx="526.8" cy="592" r="0.26" fill="#D4A57F" opacity="0.32"></circle>
<circle cx="161.5" cy="532.2" r="0.55" fill="#D4A57F" opacity="0.23"></circle>
<circle cx="1235.1" cy="630.9" r="0.74" fill="#D4A57F" opacity="0.2"></circle>
<circle cx="1354" cy="417.6" r="0.95" fill="#D4A57F" opacity="0.39"></circle>
<circle cx="1149.7" cy="503.5" r="0.45" fill="#D4A57F" opacity="0.39"></circle>
<circle cx="1073.6" cy="213.6" r="1.02" fill="#D4A57F" opacity="0.31"></circle>
<circle cx="656.8" cy="281.8" r="0.55" fill="#D4A57F" opacity="0.38"></circle>
<circle cx="869.5" cy="96.6" r="0.51" fill="#D4A57F" opacity="0.37"></circle>
<circle cx="739.3" cy="835.9" r="0.51" fill="#D4A57F" opacity="0.24"></circle>
<circle cx="799.8" cy="371.3" r="0.62" fill="#D4A57F" opacity="0.43"></circle>
<circle cx="1016.4" cy="502.3" r="0.68" fill="#D4A57F" opacity="0.27"></circle>
<circle cx="848.9" cy="771" r="0.27" fill="#D4A57F" opacity="0.33"></circle>
<circle cx="1029.6" cy="624" r="0.41" fill="#D4A57F" opacity="0.39"></circle>
<circle cx="1380" cy="609" r="0.74" fill="#D4A57F" opacity="0.25"></circle>
<circle cx="563.3" cy="715.7" r="0.31" fill="#D4A57F" opacity="0.2"></circle>
<circle cx="1218.6" cy="584.9" r="0.82" fill="#D4A57F" opacity="0.25"></circle>
<circle cx="404.8" cy="93.7" r="0.86" fill="#D4A57F" opacity="0.28"></circle>
<circle cx="386" cy="631" r="0.28" fill="#D4A57F" opacity="0.26"></circle>
<circle cx="734.3" cy="359" r="0.97" fill="#D4A57F" opacity="0.43"></circle>
<circle cx="464.2" cy="214.3" r="0.64" fill="#D4A57F" opacity="0.37"></circle>
<circle cx="1358.3" cy="712.3" r="0.53" fill="#D4A57F" opacity="0.3"></circle>
<circle cx="1187.5" cy="293.2" r="0.68" fill="#D4A57F" opacity="0.17"></circle>
<circle cx="977.1" cy="536.6" r="0.34" fill="#D4A57F" opacity="0.25"></circle>
<circle cx="280.6" cy="511.7" r="0.26" fill="#D4A57F" opacity="0.2"></circle>
<circle cx="1103.5" cy="426.7" r="0.99" fill="#D4A57F" opacity="0.17"></circle>
<circle cx="755.6" cy="454.4" r="0.63" fill="#D4A57F" opacity="0.21"></circle>
<circle cx="592.4" cy="862.2" r="0.68" fill="#D4A57F" opacity="0.39"></circle>
<circle cx="395.5" cy="149.5" r="0.3" fill="#D4A57F" opacity="0.27"></circle>
<circle cx="436.5" cy="129.3" r="0.65" fill="#D4A57F" opacity="0.21"></circle>
<circle cx="1333.1" cy="621.2" r="0.98" fill="#D4A57F" opacity="0.22"></circle>
<circle cx="577.3" cy="311.6" r="0.97" fill="#D4A57F" opacity="0.3"></circle>
<circle cx="411.8" cy="483.2" r="0.55" fill="#D4A57F" opacity="0.45"></circle>
<circle cx="1366.6" cy="500.4" r="0.51" fill="#D4A57F" opacity="0.15"></circle>
<circle cx="1045.6" cy="601.5" r="0.39" fill="#D4A57F" opacity="0.26"></circle>
<circle cx="1255.3" cy="480.1" r="0.98" fill="#D4A57F" opacity="0.18"></circle>
<circle cx="246.1" cy="788.2" r="0.61" fill="#D4A57F" opacity="0.19"></circle>
<circle cx="535.6" cy="454.1" r="0.6" fill="#D4A57F" opacity="0.35"></circle>
<circle cx="1359.8" cy="554.7" r="0.23" fill="#D4A57F" opacity="0.42"></circle>
<circle cx="1311.7" cy="821" r="0.34" fill="#D4A57F" opacity="0.45"></circle>
<circle cx="568.2" cy="717.2" r="0.6" fill="#D4A57F" opacity="0.19"></circle>
<circle cx="887.9" cy="396.5" r="0.7" fill="#D4A57F" opacity="0.24"></circle>
<circle cx="502.8" cy="240.4" r="1.03" fill="#D4A57F" opacity="0.29"></circle>
<circle cx="1040" cy="299.7" r="0.84" fill="#D4A57F" opacity="0.15"></circle>
<circle cx="431" cy="349.5" r="1" fill="#D4A57F" opacity="0.36"></circle>
<circle cx="877.7" cy="671.8" r="1" fill="#D4A57F" opacity="0.35"></circle>
<circle cx="920.3" cy="671.8" r="0.61" fill="#D4A57F" opacity="0.29"></circle>
<circle cx="1376.8" cy="651.9" r="0.4" fill="#D4A57F" opacity="0.41"></circle>
<g clip-path="url(#clip1_2_2)">
<g filter="url(#filter0_d_2_2)">
<rect x="92" y="19" width="38" height="38" rx="7" fill="#603860"></rect>
<rect x="92" y="19" width="38" height="38" rx="7" fill="url(#pattern1_2_2)" fill-opacity="0.32"></rect>
<rect x="92.5" y="19.5" width="37" height="37" rx="6.5" stroke="#C99C68"></rect>
<path d="M121 43V33L111 27L101 33V43L111 49L121 43ZM111 27L108.43 33M121 33H108.43M121 33L115.2 42.28M121 43L115.2 42.28M111 49L115.2 42.28M111 49L106.08 41.14M105.41 40.05L105 41L111 49M101 33H108.43M101 33L105.41 40.05M108.43 33L105.41 40.05M105.41 40.05L106.08 41.14M105 41L106.08 41.14M106.08 41.14L115.2 42.28" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round" stroke="#EDC584"></path>
</g>
<path d="M144.68 46.29C143.77 46.29 142.95 46.2 142.23 46.02C141.51 45.85 140.94 45.68 140.53 45.52C140.13 45.34 139.93 45.26 139.93 45.26L139.69 44.82C139.69 44.82 139.73 44.7 139.81 44.44C139.89 44.18 139.98 43.86 140.1 43.46C140.21 43.04 140.32 42.61 140.43 42.16C140.54 41.7 140.63 41.26 140.7 40.86L143.74 40.65C143.7 41.14 143.72 41.58 143.82 41.94C143.93 42.31 144.12 42.6 144.39 42.81C144.66 43 145.02 43.1 145.45 43.1C145.91 43.1 146.29 43 146.58 42.81C146.86 42.6 147.01 42.34 147.01 42.02C147.01 41.6 146.77 41.26 146.29 40.98C145.81 40.7 145.24 40.4 144.58 40.1C144.02 39.82 143.46 39.51 142.88 39.16C142.32 38.81 141.86 38.37 141.49 37.84C141.12 37.3 140.94 36.62 140.94 35.8C140.94 34.66 141.26 33.68 141.9 32.85C142.54 32 143.43 31.34 144.58 30.88C145.74 30.42 147.09 30.18 148.64 30.18C149.5 30.18 150.28 30.24 150.97 30.35C151.67 30.46 152.23 30.58 152.65 30.69C153.06 30.8 153.27 30.86 153.27 30.86L153.51 31.38C153.51 31.38 153.45 31.58 153.32 31.98C153.19 32.37 153.04 32.88 152.86 33.52C152.69 34.16 152.53 34.84 152.38 35.56L149.55 35.75L149.29 35.56C149.29 35.56 149.3 35.51 149.31 35.42C149.33 35.32 149.34 35.22 149.34 35.1C149.35 34.99 149.36 34.92 149.36 34.89C149.36 34.42 149.22 34.08 148.95 33.86C148.7 33.62 148.34 33.5 147.87 33.5C147.42 33.5 147.06 33.61 146.77 33.83C146.5 34.06 146.36 34.34 146.36 34.67C146.36 35.01 146.51 35.3 146.82 35.54C147.14 35.78 147.53 36.01 147.99 36.23C148.44 36.44 148.92 36.67 149.43 36.93C149.96 37.17 150.45 37.46 150.9 37.79C151.36 38.13 151.74 38.54 152.02 39.04C152.31 39.52 152.46 40.11 152.46 40.82C152.46 41.95 152.14 42.93 151.52 43.74C150.9 44.56 150 45.19 148.83 45.64C147.68 46.07 146.3 46.29 144.68 46.29ZM158.68 41.27L158.91 40.82C158.91 40.82 159 40.78 159.18 40.7C159.37 40.62 159.59 40.5 159.83 40.34C160.08 40.16 160.3 39.95 160.47 39.71C160.67 39.47 160.76 39.19 160.76 38.87C160.76 38.68 160.72 38.54 160.64 38.46C160.58 38.38 160.47 38.34 160.31 38.34C160.12 38.34 159.86 38.57 159.54 39.02C159.22 39.45 158.87 40.06 158.48 40.84C158.12 41.61 157.74 42.5 157.35 43.5L157.19 44.92C157.16 45.14 156.97 45.35 156.63 45.54C156.3 45.74 155.87 45.89 155.34 46C154.81 46.11 154.24 46.17 153.63 46.17L153.16 45.62C153.16 45.62 153.19 45.38 153.28 44.9C153.35 44.4 153.46 43.74 153.59 42.93C153.73 42.11 153.88 41.22 154.04 40.24C154.22 39.25 154.39 38.25 154.55 37.24C154.71 36.23 154.85 35.3 154.98 34.43C155.12 33.57 155.24 32.85 155.31 32.27C155.4 31.7 155.44 31.35 155.44 31.24C155.44 30.71 155.17 30.45 154.64 30.45H153.97L154.26 28.48C154.8 28.48 155.39 28.46 156.01 28.43C156.63 28.4 157.23 28.37 157.79 28.34C158.36 28.3 158.83 28.27 159.18 28.24C159.55 28.21 159.73 28.19 159.73 28.19L160.09 28.7C160.09 28.7 160.04 28.9 159.95 29.32C159.87 29.72 159.75 30.27 159.61 30.98C159.47 31.68 159.31 32.47 159.13 33.35C158.97 34.22 158.8 35.11 158.63 36.04C158.45 36.97 158.29 37.87 158.15 38.75L158.31 38.73C158.81 37.59 159.29 36.66 159.75 35.92C160.24 35.17 160.7 34.65 161.15 34.36C162.33 34.36 163.26 34.6 163.93 35.08C164.6 35.54 164.94 36.19 164.94 37.02C164.94 37.76 164.71 38.49 164.24 39.21C163.79 39.93 163.13 40.62 162.25 41.27C162.43 41.66 162.63 42.08 162.85 42.54C163.07 43.01 163.29 43.45 163.5 43.86C163.71 44.28 163.88 44.62 164 44.9C164.15 45.15 164.22 45.28 164.22 45.28L164.12 45.78L160.24 46.31L159.92 46.14L158.68 41.27ZM174.91 37.1C174.91 37.83 174.71 38.47 174.31 39.02C173.91 39.56 173.27 40.06 172.39 40.5C171.52 40.94 170.37 41.37 168.93 41.8C169 42.18 169.13 42.48 169.34 42.69C169.56 42.88 169.87 42.98 170.25 42.98C170.67 42.98 171.05 42.84 171.4 42.57C171.76 42.3 172.1 41.86 172.44 41.27L172.96 41.34L174.21 42.74C173.94 43.39 173.52 43.99 172.94 44.54C172.36 45.08 171.71 45.51 170.97 45.83C170.25 46.14 169.52 46.29 168.76 46.29C167.58 46.29 166.63 45.89 165.91 45.09C165.19 44.27 164.83 43.19 164.83 41.85C164.83 40.82 165 39.86 165.36 38.97C165.71 38.07 166.2 37.28 166.82 36.59C167.44 35.9 168.16 35.37 168.98 34.98C169.8 34.6 170.67 34.41 171.6 34.41C172.62 34.41 173.43 34.65 174.02 35.13C174.61 35.61 174.91 36.26 174.91 37.1ZM170.71 37.29C170.42 37.29 170.16 37.38 169.94 37.58C169.72 37.77 169.52 38.06 169.36 38.44C169.2 38.81 169.08 39.27 169 39.83C169.76 39.54 170.32 39.23 170.71 38.9C171.11 38.54 171.31 38.19 171.31 37.84C171.31 37.47 171.11 37.29 170.71 37.29ZM182.29 41.42L182.8 42.62C182.28 43.35 181.78 44 181.28 44.56C180.79 45.1 180.34 45.53 179.94 45.83C179.56 46.14 179.25 46.29 179 46.29C177.88 46.29 177.04 46.01 176.49 45.45C175.94 44.87 175.72 44.07 175.84 43.05L176.89 37.1L176.68 36.9H175.38L175.31 36.78L175.5 35.2L177.23 34.94C177.29 34.52 177.35 34.11 177.4 33.71C177.44 33.3 177.49 32.95 177.52 32.68C177.55 32.41 177.56 32.27 177.56 32.27L181.6 31.43L181.93 31.72C181.93 31.72 181.89 31.88 181.81 32.2C181.73 32.5 181.64 32.9 181.53 33.4C181.41 33.88 181.3 34.39 181.19 34.94H183.47L183.64 35.1L183.35 36.9L181.09 36.88L180.78 37.07L179.94 41.68C179.89 42.16 180.04 42.4 180.37 42.4C180.53 42.4 180.72 42.32 180.93 42.16C181.13 42 181.41 41.72 181.76 41.32L182.29 41.42ZM188.56 37.29C188.26 37.29 187.99 37.46 187.75 37.79C187.52 38.11 187.34 38.55 187.2 39.11C187.07 39.67 187 40.32 187 41.06C187 41.66 187.1 42.13 187.29 42.45C187.5 42.77 187.79 42.93 188.16 42.93C188.48 42.93 188.79 42.78 189.09 42.47C189.41 42.17 189.7 41.73 189.96 41.15L190.46 41.22L191.71 42.62C191.45 43.29 191.05 43.9 190.51 44.46C189.96 45.01 189.36 45.45 188.68 45.78C188.01 46.12 187.35 46.29 186.69 46.29C185.51 46.29 184.56 45.9 183.86 45.14C183.16 44.35 182.8 43.3 182.8 41.99C182.8 40.95 182.98 39.98 183.33 39.06C183.68 38.14 184.17 37.33 184.8 36.64C185.42 35.94 186.13 35.39 186.93 35.01C187.75 34.61 188.62 34.41 189.55 34.41C190.03 34.41 190.5 34.46 190.96 34.58C191.44 34.67 191.84 34.81 192.16 34.98L192.26 35.42L191.04 38.51L190 38.54C189.6 37.7 189.12 37.29 188.56 37.29ZM202.26 42.23C202.31 42.23 202.37 42.22 202.43 42.18C202.5 42.14 202.61 42.04 202.77 41.9C202.94 41.75 203.19 41.54 203.51 41.25L204.09 41.34L204.54 42.5C203.71 43.44 203 44.18 202.41 44.73C201.83 45.27 201.31 45.66 200.85 45.88C200.4 46.1 199.95 46.22 199.5 46.22C198.45 46.22 197.92 45.74 197.92 44.8C197.92 44.59 197.97 44.3 198.06 43.91C198.16 43.51 198.28 43.07 198.42 42.59C198.58 42.11 198.74 41.63 198.88 41.15C199.02 40.67 199.14 40.24 199.24 39.86C199.34 39.47 199.38 39.19 199.38 39.02C199.38 38.79 199.34 38.62 199.26 38.51C199.2 38.4 199.1 38.34 198.95 38.34C198.78 38.34 198.54 38.57 198.26 39.02C197.97 39.45 197.65 40.06 197.3 40.84C196.94 41.61 196.59 42.5 196.24 43.5L196.07 44.92C196.04 45.14 195.86 45.35 195.52 45.54C195.18 45.74 194.75 45.89 194.22 46C193.7 46.11 193.13 46.17 192.52 46.17L192.04 45.62C192.04 45.62 192.07 45.39 192.14 44.94C192.22 44.5 192.31 43.9 192.42 43.17C192.55 42.42 192.69 41.58 192.83 40.67C192.98 39.74 193.12 38.81 193.26 37.86C193.42 36.9 193.57 35.99 193.7 35.13C193.84 34.26 193.96 33.51 194.06 32.87C194.17 32.22 194.25 31.75 194.3 31.48C194.34 31.1 194.3 30.83 194.18 30.69C194.06 30.53 193.85 30.45 193.53 30.45H192.86L193.14 28.48C193.69 28.48 194.27 28.46 194.9 28.43C195.52 28.4 196.11 28.37 196.67 28.34C197.25 28.3 197.71 28.27 198.06 28.24C198.43 28.21 198.62 28.19 198.62 28.19L198.98 28.7C198.98 28.7 198.93 28.9 198.83 29.32C198.75 29.72 198.64 30.27 198.5 30.98C198.35 31.68 198.19 32.47 198.02 33.35C197.86 34.22 197.69 35.11 197.51 36.04C197.34 36.97 197.18 37.87 197.03 38.75L197.2 38.73C197.71 37.56 198.2 36.62 198.66 35.9C199.14 35.16 199.6 34.65 200.03 34.36C201.15 34.36 202.02 34.59 202.65 35.06C203.29 35.5 203.61 36.13 203.61 36.93C203.61 37.17 203.54 37.53 203.42 38.01C203.29 38.49 203.14 39 202.96 39.54C202.8 40.09 202.64 40.6 202.48 41.08C202.34 41.54 202.24 41.9 202.19 42.16L202.26 42.23ZM214.68 37.1C214.68 37.83 214.48 38.47 214.08 39.02C213.68 39.56 213.04 40.06 212.16 40.5C211.3 40.94 210.15 41.37 208.71 41.8C208.77 42.18 208.91 42.48 209.11 42.69C209.34 42.88 209.64 42.98 210.03 42.98C210.44 42.98 210.83 42.84 211.18 42.57C211.53 42.3 211.87 41.86 212.21 41.27L212.74 41.34L213.99 42.74C213.71 43.39 213.29 43.99 212.71 44.54C212.14 45.08 211.48 45.51 210.75 45.83C210.03 46.14 209.29 46.29 208.54 46.29C207.35 46.29 206.4 45.89 205.68 45.09C204.96 44.27 204.6 43.19 204.6 41.85C204.6 40.82 204.78 39.86 205.13 38.97C205.48 38.07 205.97 37.28 206.59 36.59C207.22 35.9 207.94 35.37 208.75 34.98C209.57 34.6 210.44 34.41 211.37 34.41C212.39 34.41 213.2 34.65 213.79 35.13C214.39 35.61 214.68 36.26 214.68 37.1ZM210.48 37.29C210.19 37.29 209.94 37.38 209.71 37.58C209.49 37.77 209.3 38.06 209.14 38.44C208.98 38.81 208.86 39.27 208.78 39.83C209.53 39.54 210.1 39.23 210.48 38.9C210.88 38.54 211.08 38.19 211.08 37.84C211.08 37.47 210.88 37.29 210.48 37.29ZM215.25 45.62C215.25 45.62 215.28 45.45 215.35 45.11C215.41 44.76 215.49 44.31 215.59 43.77C215.68 43.21 215.78 42.62 215.88 41.99C215.99 41.35 216.09 40.73 216.19 40.12C216.28 39.51 216.36 38.98 216.43 38.54C216.49 38.09 216.52 37.78 216.52 37.62C216.52 37.4 216.46 37.22 216.33 37.1C216.2 36.97 216 36.9 215.73 36.9H215.06L215.35 34.94C215.88 34.94 216.44 34.92 217.05 34.89C217.68 34.86 218.26 34.82 218.8 34.79C219.36 34.76 219.82 34.73 220.17 34.7C220.52 34.66 220.7 34.65 220.7 34.65L221.03 35.15C221.03 35.15 221 35.31 220.91 35.63C220.84 35.94 220.74 36.33 220.63 36.81C220.53 37.27 220.44 37.76 220.36 38.27L220.53 38.25C220.9 37.48 221.28 36.82 221.68 36.26C222.1 35.68 222.52 35.23 222.96 34.91C223.4 34.59 223.87 34.43 224.35 34.43C224.47 34.5 224.61 34.6 224.75 34.74C224.9 34.89 225 35.04 225.07 35.2C225.02 35.65 224.93 36.19 224.8 36.83C224.68 37.46 224.53 38.07 224.37 38.68C224.23 39.29 224.1 39.79 223.99 40.19C223.88 40.59 223.82 40.79 223.82 40.79H222.12C222.23 40.22 222.25 39.82 222.19 39.59C222.14 39.35 222.03 39.23 221.85 39.23C221.56 39.23 221.21 39.58 220.79 40.26C220.38 40.95 219.95 41.9 219.5 43.12L219.28 44.92C219.25 45.14 219.07 45.35 218.73 45.54C218.4 45.74 217.96 45.89 217.44 46C216.91 46.11 216.34 46.17 215.73 46.17L215.25 45.62Z" fill="#FBE0AE"></path>
</g>

<g clip-path="url(#clip3_2_2)">
<path d="M84 314L112 312L145 313L402 310L430 313L422 321L427 356L431 361L391 362L351 360L107 365L84 363L90 355L83 322L84 314Z" fill="#DDB17C" stroke-width="1.5" stroke="#805035"></path><path d="M84 314L112 312L145 313L402 310L430 313L422 321L427 356L431 361L391 362L351 360L107 365L84 363L90 355L83 322L84 314Z" fill="url(#pattern2_2_2)" fill-opacity="0.75"></path><path d="M84 314L112 312L145 313L402 310L430 313L422 321L427 356L431 361L391 362L351 360L107 365L84 363L90 355L83 322L84 314Z" fill="url(#ini-q-pc)"></path>
<path d="M94 318L130 316L394 314L418 317M97 358L380 356L419 357" stroke-width="0.8" stroke="#925B42" stroke-opacity="0.68"></path>
<path opacity="0.8" d="M408 336C411.33 335.43 413 333.27 413 329.5C413.6 333.83 415.27 336 418 336C414.67 336.5 413 338.67 413 342.5C412.4 338.17 410.73 336 408 336Z" fill="#64405A"></path>
<g clip-path="url(#clip4_2_2)">
<g clip-path="url(#clip5_2_2)">
<path d="M98.5 164L100 168.9L105 170.5L100 172L98.5 177L97 172L92 170.5L97 169L98.5 164Z" fill="#E9C782"></path>
</g>

</g>
<g filter="url(#filter1_d_2_2)">
<use xlink:href="#stroke0_2_2" fill="#FBE0AE"/>
<mask id="stroke1_2_2" maskUnits="userSpaceOnUse" x="89" y="200" width="336" height="81" fill="black">
<rect fill="white" x="89" y="200" width="336" height="81"></rect>
<use xlink:href="#stroke0_2_2"/>
</mask>
<use href="#ini-pc-c1" stroke-width="1.3" stroke="#51313B" stroke-opacity="0.72" mask="url(#stroke1_2_2)"/>
</g>


</g>
<g clip-path="url(#clip6_2_2)">
<circle opacity="0.42" cx="1024" cy="284.76" r="238" fill="url(#paint0_radial_2_2)" class="ini-aura"></circle>
<g opacity="0.28">
<path opacity="0.48" d="M1207 284.76C1207 385.83 1125.07 467.76 1024 467.76C922.93 467.76 841 385.83 841 284.76C841 183.69 922.93 101.76 1024 101.76C1125.07 101.76 1207 183.69 1207 284.76Z" stroke="#E9C782"></path>
<use href="#ini-pc-c2" opacity="0.43" stroke="#E9C782"/>
<path opacity="0.46" d="M1186 284.76C1186 374.23 1113.47 446.76 1024 446.76C934.53 446.76 862 374.23 862 284.76C862 195.29 934.53 122.76 1024 122.76C1113.47 122.76 1186 195.29 1186 284.76Z" stroke="#E9C782"></path>
<path opacity="0.48" d="M828 284.76H851M1197 284.76H1220M1024 89.76V111.76M1024 457.76V479.76" stroke="#E9C782"></path>
<path opacity="0.87" d="M749 107L750.5 111.5L755 113L750.5 114.5L749 119L747.5 114.5L743 113L747.5 111.5L749 107Z" fill="#E9C782" class="ini-brilho b1"></path>
<path opacity="0.62" d="M722 363.65C722.91 363.65 723.65 362.91 723.65 362C723.65 361.09 722.91 360.35 722 360.35C721.09 360.35 720.35 361.09 720.35 362C720.35 362.91 721.09 363.65 722 363.65Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M921 439L922.5 443.5L927 445L922.5 446.5L921 451L919.5 446.5L915 445L919.5 443.5L921 439Z" fill="#AF80FF" class="ini-brilho b2"></path>
<path opacity="0.62" d="M1120 141.9C1120.5 141.9 1120.9 141.5 1120.9 141C1120.9 140.5 1120.5 140.1 1120 140.1C1119.5 140.1 1119.1 140.5 1119.1 141C1119.1 141.5 1119.5 141.9 1120 141.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M1319 225.65C1319.91 225.65 1320.65 224.91 1320.65 224C1320.65 223.09 1319.91 222.35 1319 222.35C1318.09 222.35 1317.35 223.09 1317.35 224C1317.35 224.91 1318.09 225.65 1319 225.65Z" fill="#E9C782"></path>
<path opacity="0.62" d="M1292 474.65C1292.91 474.65 1293.65 473.91 1293.65 473C1293.65 472.09 1292.91 471.35 1292 471.35C1291.09 471.35 1290.35 472.09 1290.35 473C1290.35 473.91 1291.09 474.65 1292 474.65Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M867 169.9C867.5 169.9 867.9 169.5 867.9 169C867.9 168.5 867.5 168.1 867 168.1C866.5 168.1 866.1 168.5 866.1 169C866.1 169.5 866.5 169.9 867 169.9Z" fill="#E9C782"></path>
<path opacity="0.87" d="M1265 329L1266.5 333.5L1271 335L1266.5 336.5L1265 341L1263.5 336.5L1259 335L1263.5 333.5L1265 329Z" fill="#AF80FF" class="ini-brilho b3"></path>
<path opacity="0.62" d="M840 418.9C840.5 418.9 840.9 418.5 840.9 418C840.9 417.5 840.5 417.1 840 417.1C839.5 417.1 839.1 417.5 839.1 418C839.1 418.5 839.5 418.9 840 418.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M1039 114.9C1039.5 114.9 1039.9 114.5 1039.9 114C1039.9 113.5 1039.5 113.1 1039 113.1C1038.5 113.1 1038.1 113.5 1038.1 114C1038.1 114.5 1038.5 114.9 1039 114.9Z" fill="#E9C782"></path>
<path opacity="0.62" d="M1238 198.65C1238.91 198.65 1239.65 197.91 1239.65 197C1239.65 196.09 1238.91 195.35 1238 195.35C1237.09 195.35 1236.35 196.09 1236.35 197C1236.35 197.91 1237.09 198.65 1238 198.65Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M813 274L814.5 278.5L819 280L814.5 281.5L813 286L811.5 281.5L807 280L811.5 278.5L813 274Z" fill="#E9C782" class="ini-brilho b0"></path>
<path opacity="0.62" d="M1211 447.65C1211.91 447.65 1212.65 446.91 1212.65 446C1212.65 445.09 1211.91 444.35 1211 444.35C1210.09 444.35 1209.35 445.09 1209.35 446C1209.35 446.91 1210.09 447.65 1211 447.65Z" fill="#E9C782"></path>
<path opacity="0.62" d="M786 142.9C786.5 142.9 786.9 142.5 786.9 142C786.9 141.5 786.5 141.1 786 141.1C785.5 141.1 785.1 141.5 785.1 142C785.1 142.5 785.5 142.9 786 142.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M759 391.9C759.5 391.9 759.9 391.5 759.9 391C759.9 390.5 759.5 390.1 759 390.1C758.5 390.1 758.1 390.5 758.1 391C758.1 391.5 758.5 391.9 759 391.9Z" fill="#E9C782"></path>
<path opacity="0.62" d="M958 474.9C958.5 474.9 958.9 474.5 958.9 474C958.9 473.5 958.5 473.1 958 473.1C957.5 473.1 957.1 473.5 957.1 474C957.1 474.5 957.5 474.9 958 474.9Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M1157 164L1158.5 168.5L1163 170L1158.5 171.5L1157 176L1155.5 171.5L1151 170L1155.5 168.5L1157 164Z" fill="#E9C782" class="ini-brilho b1"></path>
<path opacity="0.62" d="M732 253.9C732.5 253.9 732.9 253.5 732.9 253C732.9 252.5 732.5 252.1 732 252.1C731.5 252.1 731.1 252.5 731.1 253C731.1 253.5 731.5 253.9 732 253.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M1130 420.65C1130.91 420.65 1131.65 419.91 1131.65 419C1131.65 418.09 1130.91 417.35 1130 417.35C1129.09 417.35 1128.35 418.09 1128.35 419C1128.35 419.91 1129.09 420.65 1130 420.65Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M1329 109L1330.5 113.5L1335 115L1330.5 116.5L1329 121L1327.5 116.5L1323 115L1327.5 113.5L1329 109Z" fill="#AF80FF" class="ini-brilho b2"></path>
<path opacity="0.62" d="M1302 364.9C1302.5 364.9 1302.9 364.5 1302.9 364C1302.9 363.5 1302.5 363.1 1302 363.1C1301.5 363.1 1301.1 363.5 1301.1 364C1301.1 364.5 1301.5 364.9 1302 364.9Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M877 441L878.5 445.5L883 447L878.5 448.5L877 453L875.5 448.5L871 447L875.5 445.5L877 441Z" fill="#E9C782" class="ini-brilho b3"></path>
<path d="M781.48 343.12L805.7 349.59L811.63 370.26L794.52 388.58L770.3 382.11L764.37 361.44L781.48 343.12Z" fill="#211337"></path>
<use href="#ini-pc-c3" opacity="0.72" stroke-width="1.72" stroke="#E9C782"/>
<path d="M1260.47 184.36L1273.1 199.94L1267.22 216.1L1247.53 219.92L1234.9 204.34L1240.78 188.18L1260.47 184.36Z" fill="#211337"></path>
<use href="#ini-pc-c4" opacity="0.72" stroke-width="1.376" stroke="#E9C782"/>
</g>
<path d="M1012.72 100.67C1092.67 93.5 1166.47 150.9 1186.97 226.75C1208.5 311.82 1159.3 396.9 1080.37 426.62C996.33 457.38 907.15 414.32 871.27 338.48C835.4 263.65 863.08 169.35 932.77 123.22C953.27 109.9 977.88 102.72 996.33 101.7" stroke-width="1.5375" stroke-linecap="round" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M993.25 108.88C916.38 122.2 863.08 185.75 862.05 262.62C857.95 348.73 923.55 419.45 1007.6 428.68C1092.68 436.88 1167.5 376.4 1184.93 295.43C1200.3 219.57 1152.13 138.6 1082.43 116.05C1065 109.9 1053.73 107.85 1045.53 107.85" stroke-width="0.87125" stroke-linecap="round" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M986.08 122.2C912.27 140.65 873.33 197.03 875.38 267.75C873.33 346.68 936.88 411.25 1015.8 415.35C1092.67 419.45 1157.25 361.02 1172.62 290.3C1188 213.43 1138.8 144.75 1071.15 123.22" stroke-width="1.1275" stroke-linecap="round" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M1003.5 124.25C934.83 132.45 885.62 186.78 883.58 257.5M883.58 279.02C889.73 350.77 945.08 402.02 1011.7 407.15M1034.25 407.15C1104.97 402.02 1158.27 346.68 1165.45 278M1165.45 254.43C1160.32 188.82 1110.1 133.47 1047.57 125.28" stroke-width="0.7175" stroke-linecap="round" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M981.98 106.83L985.05 119.12M961.48 112.97L965.58 124.25M943.02 122.2L949.17 134.5M924.58 134.5L931.75 144.75M907.15 148.85L916.38 158.07M892.8 165.25L903.05 173.45M880.5 184.72L891.77 190.88M872.3 206.25L884.6 210.35M866.15 227.78L878.45 230.85M862.05 251.35L874.35 252.38M862.05 274.93L874.35 273.9M866.15 297.48L878.45 294.4M873.33 319L884.6 313.88M883.58 339.5L894.85 333.35M897.92 357.95L907.15 349.75M913.3 375.38L922.52 366.15M931.75 390.75L938.92 380.5M952.25 404.07L957.38 392.8M973.77 414.32L977.88 402.02M997.35 420.48L999.4 408.18M1021.95 422.52V410.23M1045.53 421.5L1043.48 409.2M1068.08 416.38L1063.98 404.07M1090.63 408.18L1085.5 396.9M1112.15 395.88L1104.98 385.62M1130.6 380.5L1122.4 371.27M1148.03 363.07L1137.78 355.9M1162.38 343.6L1151.1 337.45M1173.65 322.07L1161.35 317.98M1180.83 299.52L1168.53 297.48M1184.93 275.95H1172.63M1183.9 252.38L1171.6 253.4M1179.8 228.8L1167.5 231.88M1171.6 206.25L1160.33 211.38M1160.33 185.75L1150.08 191.9M1145.98 167.3L1136.75 175.5M1129.58 150.9L1121.38 160.12M1110.1 136.55L1103.95 146.8M1090.63 125.28L1085.5 136.55M1069.1 117.08L1066.03 128.35" stroke-width="1.025" stroke-linecap="round" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M970.7 111.95L973.77 118.1M952.25 119.12L955.33 125.28M933.8 129.38L937.9 134.5M916.38 142.7L921.5 147.82M901 158.07L906.12 162.18M886.65 176.53L892.8 179.6M877.42 197.03L883.58 199.07M869.23 217.53L875.38 219.57M865.12 240.07L871.27 241.1M864.1 286.2L870.25 285.18M870.25 308.75L876.4 306.7M878.45 330.27L884.6 327.2M890.75 349.75L895.88 345.65M906.12 367.18L910.23 362.05M923.55 383.57L927.65 378.45M942 396.9L945.08 390.75M963.52 408.18L965.58 402.02M986.08 416.38L987.1 410.23M1009.65 420.48V414.32M1034.25 420.48L1033.23 414.32M1056.8 418.43L1055.78 412.27M1080.38 411.25L1077.3 406.12M1101.9 401L1097.8 395.88M1122.4 386.65L1117.28 382.55M1139.83 370.25L1134.7 366.15M1155.2 352.82L1149.05 349.75M1167.5 332.32L1161.35 329.25M1176.73 310.8L1170.58 308.75M1181.85 288.25L1175.7 287.23M1182.88 264.68H1176.73M1180.83 241.1L1174.68 242.12M1174.68 218.55L1168.53 220.6M1166.48 197.03L1161.35 200.1M1153.15 176.53L1148.03 180.62M1137.78 159.1L1133.68 163.2M1120.35 143.72L1116.25 148.85M1100.88 131.43L1097.8 136.55M1080.38 121.17L1078.33 127.33" stroke-width="0.66625" stroke-linecap="round" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M1014.78 135.53L1024 127.33L1033.23 135.53L1024 143.72L1014.78 135.53ZM1014.78 399.98L1024 391.77L1033.23 399.98L1024 408.18L1014.78 399.98ZM885.62 258.52L894.85 267.75L885.62 276.98L877.42 267.75L885.62 258.52ZM1162.38 258.52L1170.58 267.75L1162.38 276.98L1153.15 267.75L1162.38 258.52Z" fill="#281B30" stroke-width="1.1275" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M1024 131.43V139.62M1019.9 135.53H1028.1M1019.9 399.98H1028.1M1024 395.88V404.07M881.52 267.75H889.73M1158.27 267.75H1166.47" stroke-width="0.82" stroke="#A373AF"></path>
<path d="M910.23 182.68L916.38 168.32L921.5 178.57L933.8 174.47M1112.15 174.47L1125.48 178.57L1131.63 168.32L1138.8 182.68M917.4 355.9L925.6 365.12L921.5 371.27M1113.18 367.18L1122.4 357.95L1129.58 362.05" stroke-width="0.9225" stroke="#E8BE82"></path>
<path d="M947.12 140.65L953.27 148.85M951.23 138.6L957.38 146.8M955.33 136.55L961.48 144.75M1092.67 141.68L1087.55 149.88M1096.77 143.72L1091.65 151.93M1100.87 145.78L1095.75 153.97M942 387.68L947.12 379.48M946.1 390.75L951.23 382.55M950.2 392.8L955.33 384.6" stroke-width="0.76875" stroke="#A373AF"></path>
<path d="M1035.28 89.4C1016.83 85.3 1002.48 96.58 1003.5 110.92C1004.53 125.28 1018.88 132.45 1032.2 126.3C1017.85 124.25 1012.73 115.03 1016.83 104.78C1019.9 97.6 1026.05 93.5 1035.28 89.4Z" fill="#281B30" stroke-width="1.435" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M1010.68 100.67C1004.53 111.95 1012.73 124.25 1021.95 124.25M1008.63 107.85L1011.7 108.88M1009.65 112.97H1012.73M1012.73 118.1L1015.8 117.08" stroke-width="0.82" stroke-linecap="round" stroke="#A373AF"></path>
<path d="M977.88 91.45L980.95 100.67L989.15 103.75L980.95 106.83L977.88 116.05L974.8 106.83L966.6 103.75L974.8 100.67L977.88 91.45ZM1069.1 92.47L1071.15 99.65L1078.33 102.72L1071.15 104.78L1069.1 112.97L1067.05 104.78L1059.88 102.72L1067.05 99.65L1069.1 92.47ZM1099.85 108.88L1101.9 114L1107.03 116.05L1101.9 118.1L1099.85 124.25L1097.8 118.1L1092.68 116.05L1097.8 114L1099.85 108.88ZM947.12 109.9L948.15 115.03L953.27 117.08L948.15 119.12L947.12 124.25L945.08 119.12L940.98 117.08L945.08 115.03L947.12 109.9Z" fill="#E8BE82"></path>
<path d="M1050.65 118.1V127.33M1046.55 123.22H1054.75M917.4 117.08V124.25M914.33 120.15H920.48" stroke-width="0.82" stroke="#E8BE82"></path>
<path d="M872.3 158.07C844.62 171.4 846.67 186.78 868.2 191.9C886.65 197.03 887.67 208.3 872.3 220.6C861.02 229.82 847.7 233.93 849.75 248.28C839.5 232.9 849.75 221.62 865.12 211.38C876.4 203.18 873.33 201.12 861.02 197.03C834.38 189.85 838.48 169.35 872.3 158.07Z" fill="#A373AF" fill-opacity="0.19" stroke-width="1.1275" stroke="#A373AF"></path>
<path d="M866.15 170.38C850.77 180.62 857.95 186.78 872.3 191.9C891.77 199.07 886.65 211.38 876.4 218.55M853.85 226.75C846.67 234.95 851.8 240.07 856.92 240.07" stroke-width="0.9225" stroke-linecap="round" stroke="#D0AFD5"></path>
<path d="M869.23 292.35C841.55 306.7 845.65 323.1 867.17 326.18C886.65 329.25 891.77 341.55 875.38 353.85C855.9 367.18 862.05 382.55 883.58 382.55C895.88 382.55 905.1 388.7 898.95 395.88C892.8 402.02 885.62 395.88 890.75 392.8M860 310.8C856.92 319 871.27 315.93 884.6 327.2C896.9 339.5 885.62 353.85 876.4 358.98C864.1 368.2 872.3 376.4 885.62 375.38" stroke-width="1.23" stroke-linecap="round" stroke="#A373AF"></path>
<path d="M853.85 301.57C843.6 321.05 850.77 327.2 863.08 330.27M872.3 363.07C868.2 369.23 873.33 372.3 879.48 372.3" stroke-width="0.76875" stroke="#D0AFD5"></path>
<path d="M1167.5 142.7C1192.1 149.88 1198.25 166.28 1181.85 177.55C1169.55 185.75 1160.32 186.78 1165.45 197.03C1149.05 186.78 1158.27 176.53 1173.65 170.38C1191.07 162.18 1182.87 151.93 1167.5 142.7Z" fill="#A373AF" fill-opacity="0.17" stroke-width="1.1275" stroke="#A373AF"></path>
<path d="M1181.85 156.03C1192.1 168.32 1169.55 172.43 1163.4 180.62M1159.3 187.8C1159.3 193.95 1166.48 199.07 1173.65 199.07" stroke-width="0.87125" stroke-linecap="round" stroke="#D0AFD5"></path>
<path d="M1188 286.2C1205.43 299.52 1197.23 313.88 1181.85 317.98C1163.4 323.1 1158.28 332.32 1172.63 342.57C1189.03 352.82 1193.13 361.02 1182.88 369.23M1190.05 295.43C1195.18 307.73 1174.68 307.73 1164.43 320.02C1152.13 335.4 1171.6 346.68 1177.75 352.82C1182.88 357.95 1178.78 362.05 1173.65 360" stroke-width="1.23" stroke-linecap="round" stroke="#A373AF"></path>
<path d="M1193.12 317.98C1177.75 322.07 1173.65 329.25 1181.85 334.38M1189.02 339.5C1200.3 350.77 1197.22 358.98 1192.1 364.1" stroke-width="0.82" stroke="#D0AFD5"></path>
<path d="M847.7 247.25L872.3 234.95L891.77 251.35L886.65 279.02L862.05 290.3L844.62 271.85L847.7 247.25Z" fill="#281B30" stroke-width="1.3325" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M846.67 244.18L870.25 231.88L889.73 248.28L884.6 275.95L860 287.23L842.58 268.77L846.67 244.18Z" fill="#694474" stroke-width="1.23" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M846.67 244.18L860 257.5L842.58 268.77L846.67 244.18ZM870.25 231.88L878.45 260.57L889.73 248.28L870.25 231.88ZM860 287.23V257.5L884.6 275.95L860 287.23Z" fill="#422B4E" stroke-width="0.9225" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M846.67 244.18L862.14 252.16M884.6 275.95L878.45 260.57L862.14 252.16M862.14 252.16L870.25 231.88M862.14 252.16L860 257.5M878.45 260.57L860 257.5M878.45 260.57L860 287.23M860 257.5L842.58 268.77" stroke-width="1.025" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M848.73 252.38L846.67 262.62M851.8 256.48L849.75 263.65M865.12 274.93L876.4 268.77M867.17 278L878.45 271.85M877.42 242.12L880.5 250.32" stroke-width="0.7175" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M863.08 262.62L867.17 266.73L870.25 263.65" stroke-width="0.82" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M1164.42 220.6L1186.97 208.3L1205.42 226.75L1199.27 255.45L1177.75 266.73L1158.27 249.3L1164.42 220.6Z" fill="#281B30" stroke-width="1.23" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M1161.35 217.53L1183.9 205.22L1202.35 223.68L1196.2 252.38L1174.67 263.65L1155.2 246.22L1161.35 217.53Z" fill="#5C3969" stroke-width="1.3325" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M1161.35 217.53L1183.9 205.22L1178.78 227.78L1161.35 217.53ZM1178.78 227.78L1202.35 223.68L1196.2 252.38L1178.78 227.78Z" fill="#865894" stroke-width="0.9225" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M1155.2 246.22L1178.77 227.78L1174.67 263.65L1155.2 246.22Z" fill="#38233F" stroke-width="0.9225" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M1196.2 252.38L1155.2 246.22L1161.35 217.53L1178.77 227.78L1196.2 252.38ZM1196.2 252.38L1174.67 263.65M1183.9 205.22L1202.35 223.68" stroke-width="0.9225" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M1162.38 242.12L1167.5 238.03M1162.38 246.22L1170.57 239.05M1179.8 255.45L1189.02 251.35M1181.85 258.52L1192.1 253.4" stroke-width="0.7175" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M1184.93 233.93L1189.03 238.03L1184.93 242.12L1181.85 238.03L1184.93 233.93Z" stroke-width="0.82" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M913.3 409.2C925.6 425.6 947.12 428.68 957.38 419.45C947.12 423.55 936.88 419.45 933.8 415.35M915.35 414.32C919.45 428.68 932.77 434.82 946.1 433.8M959.42 431.75C970.7 427.65 979.92 429.7 988.12 435.85" stroke-width="1.025" stroke-linecap="round" stroke="#E8BE82"></path>
<path d="M901 402.02L903.05 409.2L909.2 411.25L903.05 413.3L901 420.48L898.95 413.3L892.8 411.25L898.95 409.2L901 402.02ZM999.4 432.77L1001.45 437.9L1006.58 439.95L1001.45 442L999.4 447.12L997.35 442L992.23 439.95L997.35 437.9L999.4 432.77Z" fill="#E8BE82"></path>
<path d="M911.25 425.6L915.35 430.73M916.38 430.73L920.48 434.82M923.55 434.82L926.62 437.9M953.27 438.93L959.42 436.88M962.5 440.98L968.65 438.93" stroke-width="0.76875" stroke="#A373AF"></path>
<path d="M1110.1 416.38L1167.5 405.1L1198.25 418.43V433.8L1140.85 447.12L1110.1 432.77C1107.37 427.31 1107.37 421.84 1110.1 416.38Z" fill="#281B30" stroke-width="1.23" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M1110.1 416.38L1167.5 405.1L1198.25 418.43L1140.85 431.75L1110.1 416.38Z" fill="#A373AF" stroke-width="1.025" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M1141.88 434.82L1194.15 422.52V430.73L1141.88 443.02V434.82Z" fill="#65416C" stroke-width="0.9225" stroke="#E8BE82"></path>
<path d="M1147 436.88L1190.05 426.62M1147 439.95L1184.92 430.73M1116.25 420.48C1114.2 423.89 1114.54 427.65 1117.27 431.75M1123.42 423.55C1121.37 427.65 1121.72 431.75 1124.45 435.85" stroke-width="0.66625" stroke="#E8BE82"></path>
<path d="M1122.4 416.38L1166.47 409.2L1184.92 417.4L1141.87 426.62L1122.4 416.38Z" stroke-width="0.87125" stroke="#38233F"></path>
<path d="M1119.32 391.77L1171.6 385.62L1195.17 399.98L1192.1 416.38L1137.77 423.55L1116.25 409.2C1113.52 402.37 1114.54 396.56 1119.32 391.77Z" fill="#422B4E" stroke-width="1.23" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M1119.32 391.77L1171.6 385.62L1195.17 399.98L1140.85 408.18L1119.32 391.77Z" fill="#765083" stroke-width="1.1275" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M1141.88 411.25L1191.08 404.07L1189.03 413.3L1140.85 419.45L1141.88 411.25Z" fill="#B88BB6" stroke-width="0.87125" stroke="#E8BE82"></path>
<path d="M1145.98 414.32L1184.93 408.18M1147 416.38L1181.85 411.25" stroke-width="0.76875" stroke="#422B4E"></path>
<path d="M1120.35 396.9C1118.3 401.68 1118.64 405.78 1121.38 409.2M1126.5 401L1125.48 411.25M1127.53 393.82L1168.53 389.73L1184.93 398.95L1142.9 404.07L1127.53 393.82Z" stroke-width="0.82" stroke="#E8BE82"></path>
<path d="M1152.12 393.82L1159.3 391.77L1165.45 395.88L1158.27 399.98L1152.12 393.82Z" fill="#281B30" stroke-width="0.82" stroke="#E8BE82"></path>
<path d="M1166.47 409.2L1173.65 408.18L1171.6 427.65L1167.5 423.55L1163.4 426.62L1166.47 409.2Z" fill="#A373AF" stroke-width="0.76875" stroke="#E8BE82"></path>
<path d="M855.9 137.57L857.95 143.72L864.1 145.78L857.95 147.82L855.9 153.97L853.85 147.82L847.7 145.78L853.85 143.72L855.9 137.57ZM1194.15 186.78L1196.2 192.93L1202.35 194.97L1196.2 197.03L1194.15 203.18L1192.1 197.03L1185.95 194.97L1192.1 192.93L1194.15 186.78ZM848.73 349.75L850.77 354.88L855.9 356.93L850.77 358.98L848.73 365.12L846.67 358.98L841.55 356.93L846.67 354.88L848.73 349.75ZM1081.4 431.75L1083.45 437.9L1089.6 439.95L1083.45 442L1081.4 448.15L1079.35 442L1073.2 439.95L1079.35 437.9L1081.4 431.75Z" fill="#E8BE82"></path>
<path d="M881.52 136.55L886.65 131.43M884.6 140.65L890.75 134.5M888.7 142.7L893.83 138.6M1158.27 123.22L1164.42 127.33M1157.25 128.35L1162.37 132.45M1199.27 272.88L1203.37 275.95M1196.2 278L1201.32 282.1M1096.77 432.77L1102.92 428.68M1098.82 436.88L1106 431.75" stroke-width="0.82" stroke-linecap="round" stroke="#A373AF"></path>
<path d="M1113.18 110.92V118.1M1110.1 114H1116.25M851.8 290.3V297.48M848.73 293.38H854.88M1043.48 437.9V445.07M1040.4 440.98H1046.55" stroke-width="0.82" stroke="#E8BE82"></path>

</g>
<g clip-path="url(#clip7_2_2)">
<g filter="url(#filter2_d_2_2)">
<g clip-path="url(#clip8_2_2)">
<rect x="92" y="519" width="890" height="258" rx="7" fill="#E2BA83"></rect>
<rect x="92" y="519" width="890" height="258" rx="7" fill="url(#pattern2_2_2)" fill-opacity="0.95"></rect><rect x="92" y="519" width="890" height="258" rx="7" y="0.72" fill="url(#ini-q-pc)"></rect>
<path d="M94 529L101 522H234.4L241.4 521H430.2L439.2 523L652.7 522L665.7 523L830.7 521L971 523L980 531L979 586.08L980 590.08L978 697.02L980 702.02L979 765L971 773L812.9 774L804.9 775L608.2 772L598.2 774H403.5L393.5 772L216.6 774L102 773L95 766L96 704.76L94 698.76L95 604.14L94 598.14V529Z" stroke-width="1.05" stroke="#74492D" stroke-opacity="0.7"></path>
<path d="M99 553L102 537L110 529L132 528M100 545L109 532M943 528L963 530L973 540L974 557M965 531L973 545M101 737L103 755L114 767L134 768M103 751L111 764M942 768L966 764L973 756L974 740M970 756L960 766" stroke-width="0.8" stroke="#74492D" stroke-opacity="0.56"></path>



</g>
<rect x="92.5" y="519.5" width="889" height="257" rx="6.5" stroke="#7D4A33"></rect>
</g>
</g>
<g clip-path="url(#clip15_2_2)">
<mask id="path-283-inside-1_2_2" fill="white">
<path d="M92 806H1348V902H92V806Z"></path>
</mask>
<path d="M86 829L93 821L287.52 822L294.52 821L567.36 820L576.36 822L885.36 821L898.36 822L1139.76 820L1345 823L1354 830L1353 832.56L1354 836.56L1352 856.64L1354 861.64L1353 862L1345 870H1114.32L1106.32 871L821.76 869L811.76 871H529.2L519.2 869L262.08 871L94 869L87 863L88 858.32L86 852.32L87 836.48L86 830.48V829Z" fill="#DABA8F" stroke-width="1.5" stroke="#9B6E4B"></path><path d="M86 829L93 821L287.52 822L294.52 821L567.36 820L576.36 822L885.36 821L898.36 822L1139.76 820L1345 823L1354 830L1353 832.56L1354 836.56L1352 856.64L1354 861.64L1353 862L1345 870H1114.32L1106.32 871L821.76 869L811.76 871H529.2L519.2 869L262.08 871L94 869L87 863L88 858.32L86 852.32L87 836.48L86 830.48V829Z" fill="url(#pattern2_2_2)" fill-opacity="0.75"></path><path d="M86 829L93 821L287.52 822L294.52 821L567.36 820L576.36 822L885.36 821L898.36 822L1139.76 820L1345 823L1354 830L1353 832.56L1354 836.56L1352 856.64L1354 861.64L1353 862L1345 870H1114.32L1106.32 871L821.76 869L811.76 871H529.2L519.2 869L262.08 871L94 869L87 863L88 858.32L86 852.32L87 836.48L86 830.48V829Z" fill="url(#ini-q-pc)"></path>
<path opacity="0.65" d="M95 834L101 826L427.44 825L809.04 826H1342M98 863L592.8 865L1076.16 866L1339 863" stroke-width="0.8" stroke="#975F45"></path>
<g clip-path="url(#clip16_2_2)">
<g clip-path="url(#clip17_2_2)">
<rect x="92.5" y="828.5" width="35" height="35" rx="5.5" fill="#775072" fill-opacity="0.1"></rect>
<rect x="92.5" y="828.5" width="35" height="35" rx="5.5" stroke="#9A6440"></rect>
<path d="M113.17 853.12V851.54C113.17 850.7 112.83 849.9 112.24 849.3C111.64 848.71 110.84 848.38 110 848.38H105.25C104.41 848.38 103.61 848.71 103.01 849.3C102.42 849.9 102.08 850.7 102.08 851.54V853.12M117.92 853.12V851.54C117.94 850.82 117.72 850.12 117.28 849.54C116.85 848.97 116.24 848.55 115.54 848.38M114.75 838.88C115.59 838.88 116.39 839.21 116.99 839.8C117.58 840.4 117.92 841.2 117.92 842.04C117.92 842.88 117.58 843.69 116.99 844.28C116.39 844.88 115.59 845.21 114.75 845.21M111.58 842.04C111.58 842.88 111.25 843.69 110.66 844.28C110.06 844.88 109.26 845.21 108.42 845.21C107.58 845.21 106.77 844.88 106.18 844.28C105.58 843.69 105.25 842.88 105.25 842.04C105.25 841.2 105.58 840.4 106.18 839.8C106.77 839.21 107.58 838.88 108.42 838.88C109.26 838.88 110.06 839.21 110.66 839.8C111.25 840.4 111.58 841.2 111.58 842.04Z" stroke-width="1.1875" stroke-linecap="round" stroke-linejoin="round" stroke="#4B2558"></path>

</g>
<g clip-path="url(#clip18_2_2)">
<rect x="468.833" y="828.5" width="35" height="35" rx="5.5" fill="#775072" fill-opacity="0.1"></rect>
<rect x="468.833" y="828.5" width="35" height="35" rx="5.5" stroke="#9A6440"></rect>
<path d="M486.33 841.25V853.12M486.33 853.12C488.71 850.75 491.08 850.75 494.25 851.54V839.67C491.88 838.88 488.71 838.88 486.33 841.25C483.96 838.88 480.79 838.88 478.42 839.67V851.54C481.58 850.75 483.96 850.75 486.33 853.12Z" stroke-width="1.1875" stroke-linecap="round" stroke-linejoin="round" stroke="#4B2558"></path>

</g>
<g clip-path="url(#clip19_2_2)">
<rect x="845.167" y="828.5" width="35" height="35" rx="5.5" fill="#775072" fill-opacity="0.1"></rect>
<rect x="845.167" y="828.5" width="35" height="35" rx="5.5" stroke="#9A6440"></rect>
<path d="M860.29 850.75L855.54 853.12V840.46C855.54 840.04 855.71 839.64 856 839.34C856.3 839.04 856.71 838.88 857.12 838.88H859.5L860.29 839.33M865.04 842.04L869.79 839.67V850.75L865.04 853.12L860.29 850.75M860.29 850.75V839.33M865.04 853.12V842.04M865.04 842.04L860.29 839.33M860.29 839.33V838.88" stroke-width="1.1875" stroke-linecap="round" stroke-linejoin="round" stroke="#4B2558"></path>

</g>
<g clip-path="url(#clip20_2_2)">
<path d="M1228 839.17L1229.17 843.83L1233.83 845L1229.17 846.17L1228 850.83L1226.83 846.17L1222.17 845L1226.83 843.83L1228 839.17Z" stroke-width="0.875" stroke-linecap="round" stroke-linejoin="round" stroke="#4B2558"></path>
</g>

</g>

</g>
<path d="M92 806V807H1348V806V805H92V806Z" fill="#604952" mask="url(#path-283-inside-1_2_2)"></path>
<circle opacity="0.42" cx="1024" cy="284.76" r="238" fill="url(#paint1_radial_2_2)" class="ini-aura"></circle>
<g opacity="0.39">
<path opacity="0.48" d="M1207 284.76C1207 385.83 1125.07 467.76 1024 467.76C922.93 467.76 841 385.83 841 284.76C841 183.69 922.93 101.76 1024 101.76C1125.07 101.76 1207 183.69 1207 284.76Z" stroke="#E9C782"></path>
<use href="#ini-pc-c2" opacity="0.43" stroke="#E9C782"/>
<path opacity="0.46" d="M1186 284.76C1186 374.23 1113.47 446.76 1024 446.76C934.53 446.76 862 374.23 862 284.76C862 195.29 934.53 122.76 1024 122.76C1113.47 122.76 1186 195.29 1186 284.76Z" stroke="#E9C782"></path>
<path opacity="0.48" d="M828 284.76H851M1197 284.76H1220M1024 89.76V111.76M1024 457.76V479.76" stroke="#E9C782"></path>
<path opacity="0.87" d="M749 107L750.5 111.5L755 113L750.5 114.5L749 119L747.5 114.5L743 113L747.5 111.5L749 107Z" fill="#E9C782" class="ini-brilho b0"></path>
<path opacity="0.62" d="M722 363.65C722.91 363.65 723.65 362.91 723.65 362C723.65 361.09 722.91 360.35 722 360.35C721.09 360.35 720.35 361.09 720.35 362C720.35 362.91 721.09 363.65 722 363.65Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M921 439L922.5 443.5L927 445L922.5 446.5L921 451L919.5 446.5L915 445L919.5 443.5L921 439Z" fill="#AF80FF" class="ini-brilho b1"></path>
<path opacity="0.62" d="M1120 141.9C1120.5 141.9 1120.9 141.5 1120.9 141C1120.9 140.5 1120.5 140.1 1120 140.1C1119.5 140.1 1119.1 140.5 1119.1 141C1119.1 141.5 1119.5 141.9 1120 141.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M1319 225.65C1319.91 225.65 1320.65 224.91 1320.65 224C1320.65 223.09 1319.91 222.35 1319 222.35C1318.09 222.35 1317.35 223.09 1317.35 224C1317.35 224.91 1318.09 225.65 1319 225.65Z" fill="#E9C782"></path>
<path opacity="0.62" d="M1292 474.65C1292.91 474.65 1293.65 473.91 1293.65 473C1293.65 472.09 1292.91 471.35 1292 471.35C1291.09 471.35 1290.35 472.09 1290.35 473C1290.35 473.91 1291.09 474.65 1292 474.65Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M867 169.9C867.5 169.9 867.9 169.5 867.9 169C867.9 168.5 867.5 168.1 867 168.1C866.5 168.1 866.1 168.5 866.1 169C866.1 169.5 866.5 169.9 867 169.9Z" fill="#E9C782"></path>
<path opacity="0.87" d="M1265 329L1266.5 333.5L1271 335L1266.5 336.5L1265 341L1263.5 336.5L1259 335L1263.5 333.5L1265 329Z" fill="#AF80FF" class="ini-brilho b2"></path>
<path opacity="0.62" d="M840 418.9C840.5 418.9 840.9 418.5 840.9 418C840.9 417.5 840.5 417.1 840 417.1C839.5 417.1 839.1 417.5 839.1 418C839.1 418.5 839.5 418.9 840 418.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M1039 114.9C1039.5 114.9 1039.9 114.5 1039.9 114C1039.9 113.5 1039.5 113.1 1039 113.1C1038.5 113.1 1038.1 113.5 1038.1 114C1038.1 114.5 1038.5 114.9 1039 114.9Z" fill="#E9C782"></path>
<path opacity="0.62" d="M1238 198.65C1238.91 198.65 1239.65 197.91 1239.65 197C1239.65 196.09 1238.91 195.35 1238 195.35C1237.09 195.35 1236.35 196.09 1236.35 197C1236.35 197.91 1237.09 198.65 1238 198.65Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M813 274L814.5 278.5L819 280L814.5 281.5L813 286L811.5 281.5L807 280L811.5 278.5L813 274Z" fill="#E9C782" class="ini-brilho b3"></path>
<path opacity="0.62" d="M1211 447.65C1211.91 447.65 1212.65 446.91 1212.65 446C1212.65 445.09 1211.91 444.35 1211 444.35C1210.09 444.35 1209.35 445.09 1209.35 446C1209.35 446.91 1210.09 447.65 1211 447.65Z" fill="#E9C782"></path>
<path opacity="0.62" d="M786 142.9C786.5 142.9 786.9 142.5 786.9 142C786.9 141.5 786.5 141.1 786 141.1C785.5 141.1 785.1 141.5 785.1 142C785.1 142.5 785.5 142.9 786 142.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M759 391.9C759.5 391.9 759.9 391.5 759.9 391C759.9 390.5 759.5 390.1 759 390.1C758.5 390.1 758.1 390.5 758.1 391C758.1 391.5 758.5 391.9 759 391.9Z" fill="#E9C782"></path>
<path opacity="0.62" d="M958 474.9C958.5 474.9 958.9 474.5 958.9 474C958.9 473.5 958.5 473.1 958 473.1C957.5 473.1 957.1 473.5 957.1 474C957.1 474.5 957.5 474.9 958 474.9Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M1157 164L1158.5 168.5L1163 170L1158.5 171.5L1157 176L1155.5 171.5L1151 170L1155.5 168.5L1157 164Z" fill="#E9C782" class="ini-brilho b0"></path>
<path opacity="0.62" d="M732 253.9C732.5 253.9 732.9 253.5 732.9 253C732.9 252.5 732.5 252.1 732 252.1C731.5 252.1 731.1 252.5 731.1 253C731.1 253.5 731.5 253.9 732 253.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M1130 420.65C1130.91 420.65 1131.65 419.91 1131.65 419C1131.65 418.09 1130.91 417.35 1130 417.35C1129.09 417.35 1128.35 418.09 1128.35 419C1128.35 419.91 1129.09 420.65 1130 420.65Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M1329 109L1330.5 113.5L1335 115L1330.5 116.5L1329 121L1327.5 116.5L1323 115L1327.5 113.5L1329 109Z" fill="#AF80FF" class="ini-brilho b1"></path>
<path opacity="0.62" d="M1302 364.9C1302.5 364.9 1302.9 364.5 1302.9 364C1302.9 363.5 1302.5 363.1 1302 363.1C1301.5 363.1 1301.1 363.5 1301.1 364C1301.1 364.5 1301.5 364.9 1302 364.9Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M877 441L878.5 445.5L883 447L878.5 448.5L877 453L875.5 448.5L871 447L875.5 445.5L877 441Z" fill="#E9C782" class="ini-brilho b2"></path>
<path d="M781.48 343.12L805.7 349.59L811.63 370.26L794.52 388.58L770.3 382.11L764.37 361.44L781.48 343.12Z" fill="#211337"></path>
<use href="#ini-pc-c3" opacity="0.72" stroke-width="1.72" stroke="#E9C782"/>
<path d="M1260.47 184.36L1273.1 199.94L1267.22 216.1L1247.53 219.92L1234.9 204.34L1240.78 188.18L1260.47 184.36Z" fill="#211337"></path>
<use href="#ini-pc-c4" opacity="0.72" stroke-width="1.376" stroke="#E9C782"/>
</g>
<circle cx="1024" cy="284.76" r="152.3" fill="url(#pattern10_2_2)" stroke="#E6B778" stroke-width="1.4"></circle>
<g filter="url(#filter6_d_2_2)">
<rect x="1304" y="16" width="44" height="44" rx="8" fill="#603860"></rect>
<rect x="1304" y="16" width="44" height="44" rx="8" fill="url(#pattern11_2_2)" fill-opacity="0.32"></rect>
<rect x="1304.5" y="16.5" width="43" height="43" rx="7.5" stroke="#C99C68"></rect>
<path d="M1324.65 27.35H1327.51L1328.01 29.37L1329.69 30.12L1331.46 29.12L1333.47 31.13L1332.46 32.9L1333.14 34.58L1335.15 35.08V37.94L1333.14 38.44L1332.46 40.12L1333.47 41.88L1331.46 43.9L1329.69 42.89L1328.01 43.56L1327.51 45.58H1324.65L1324.15 43.56L1322.47 42.89L1320.7 43.9L1318.69 41.88L1319.7 40.12L1319.02 38.44L1317.01 37.94V35.08L1319.02 34.58L1319.7 32.9L1318.69 31.13L1320.7 29.12L1322.47 30.12L1324.15 29.37L1324.65 27.35Z" stroke-width="1.386" stroke-linejoin="round" stroke="#EDC584"></path>
<path d="M1329 36.5C1329 38.16 1327.66 39.5 1326 39.5C1324.34 39.5 1323 38.16 1323 36.5C1323 34.84 1324.34 33.5 1326 33.5C1327.66 33.5 1329 34.84 1329 36.5Z" stroke-width="1.65" stroke-linejoin="round" stroke="#EDC584"></path>
</g>
<g filter="url(#filter7_d_2_2)">
<rect x="1006" y="519" width="342" height="254" rx="7" fill="#E2BA83"></rect>
<rect x="1006" y="519" width="342" height="254" rx="7" fill="url(#pattern12_2_2)" fill-opacity="0.95"></rect><rect x="1006" y="519" width="342" height="254" rx="7" y="0.72" fill="url(#ini-q-pc)"></rect>
<rect x="1006.5" y="519.5" width="341" height="253" rx="6.5" stroke="#7D4A33"></rect>


</g>
<g class="ini-txt"><text fill="#EDC584" font-family="Sk Alegreya" font-weight="700" font-size="10.87"><tspan x="1231.3" y="42.78" textLength="57.33" lengthAdjust="spacing">RPG HUB</tspan></text><text fill="#EDC584" font-family="Sk Alegreya" font-weight="700" font-size="10.87"><tspan x="114.25" y="175.28" textLength="155.48" lengthAdjust="spacing">O PORTAL DA SUA MESA</tspan></text><text fill="#2D1930" font-family="Sk Caveat" font-weight="700" font-size="43.71"><tspan x="93.06" y="348.71">Seu hub de RPG</tspan></text><text fill="#FBE0AE" font-family="Sk Alegreya" font-weight="400" font-size="18.09"><tspan x="92.63" y="389.64">Organize sua campanha, reúna seu grupo e jogue</tspan><tspan x="92.63" y="414.22">sem limites.</tspan></text><text fill="#633051" font-family="Sk Alegreya" font-weight="700" font-size="9.94"><tspan x="115.21" y="551.25" textLength="87.12" lengthAdjust="spacing">01 / SISTEMAS</tspan></text><text fill="#2D1930" font-family="Sk Alegreya" font-weight="800" font-size="31.97"><tspan x="115.86" y="588.26">Escolha seu sistema</tspan></text><text fill="#2D1930" font-family="Sk Alegreya" font-weight="400" font-size="12.06"><tspan x="138.2" y="850.6">Jogue com seus amigos em mesas online.</tspan></text><text fill="#2D1930" font-family="Sk Alegreya" font-weight="400" font-size="12.07"><tspan x="515.18" y="850.6">Acesse seus livros e fichas em um só lugar.</tspan></text><text fill="#2D1930" font-family="Sk Alegreya" font-weight="400" font-size="12.07"><tspan x="890.75" y="850.6">Tudo o que você precisa para sua campanha.</tspan></text><text fill="#2D1930" font-family="Sk Caveat" font-weight="700" font-size="24.18"><tspan x="1243.84" y="852.86">Bora jogar?</tspan></text><text fill="#EDC584" font-family="Sk Alegreya" font-weight="700" font-size="8.94"><tspan x="92.23" y="888.92" textLength="112.43" lengthAdjust="spacing">SKETCHER / RPG HUB</tspan></text><text fill="#633051" font-family="Sk Alegreya" font-weight="700" font-size="9.94"><tspan x="1029.21" y="551.25" textLength="68.01" lengthAdjust="spacing">02 / CONTA</tspan></text><text fill="#2D1930" font-family="Sk Alegreya" font-weight="800" font-size="22.96"><tspan x="1029.62" y="580.93">Bem-vindo ao Sketcher!</tspan></text><text fill="#EDC584" font-family="Sk Alegreya" font-weight="700" font-size="10.87"><tspan x="952.41" y="496.38" textLength="136.27" lengthAdjust="spacing">GUARDIÃO DO PORTAL</tspan></text><path d="M6.5 0L8 4.9L13 6.5L8 8L6.5 13L5 8L0 6.5L5 4.9Z" transform="translate(931.51 487.27) scale(0.7077)" fill="#EDC584"></path><path d="M6.5 0L8 4.9L13 6.5L8 8L6.5 13L5 8L0 6.5L5 4.9Z" transform="translate(1100.62 487.27) scale(0.7077)" fill="#EDC584"></path><text fill="#EDC584" font-family="Sk Alegreya" font-weight="700" font-size="8.94"><tspan x="1229.66" y="887.42" textLength="117.47" lengthAdjust="spacing">FEITO PARA A SUA MESA</tspan></text><path d="M6.5 0L8 4.9L13 6.5L8 8L6.5 13L5 8L0 6.5L5 4.9Z" transform="translate(1215.46 880.82) scale(0.6308)" fill="#EDC584"></path></g></g>
<defs><radialGradient id="ini-q-pc" cx=".5" cy=".5" r=".72"><stop offset=".5" stop-color="#6B3A18" stop-opacity="0"/><stop offset="1" stop-color="#6B3A18" stop-opacity=".42"/></radialGradient><path id="ini-pc-c4" d="M1267.22 216.1L1273.1 199.94L1260.47 184.36L1240.78 188.18L1234.9 204.34L1247.53 219.92L1267.22 216.1ZM1260.47 184.36L1252.79 192.55M1273.1 199.94L1252.79 192.55M1273.1 199.94L1258.28 211.52M1267.22 216.1L1258.28 211.52M1247.53 219.92L1258.28 211.52M1247.53 219.92L1244.21 204.32M1243.75 202.16L1242.54 203.46L1247.53 219.92M1240.78 188.18L1252.79 192.55M1240.78 188.18L1243.75 202.16M1252.79 192.55L1243.75 202.16M1243.75 202.16L1244.21 204.32M1242.54 203.46L1244.21 204.32M1244.21 204.32L1258.28 211.52"/><path id="ini-pc-c3" d="M811.63 370.26L805.7 349.59L781.48 343.12L764.37 361.44L770.3 382.11L794.52 388.58L811.63 370.26ZM781.48 343.12L779.72 357.04M805.7 349.59L779.72 357.04M805.7 349.59L799.22 372.19M811.63 370.26L799.22 372.19M794.52 388.58L799.22 372.19M794.52 388.58L779.7 375.24M777.66 373.4L777.38 375.61L794.52 388.58M764.37 361.44L779.72 357.04M764.37 361.44L777.66 373.4M779.72 357.04L777.66 373.4M777.66 373.4L779.7 375.24M777.38 375.61L779.7 375.24M779.7 375.24L799.22 372.19"/><path id="ini-pc-c2" d="M1198 283.75C1198 284.09 1198 284.42 1198 284.76C1198 285.1 1198 285.43 1198 285.77M1197.9 278.74C1197.88 278.08 1197.85 277.41 1197.82 276.75M1197.52 271.74C1197.47 271.08 1197.42 270.41 1197.36 269.75M1196.86 264.77C1196.79 264.11 1196.71 263.44 1196.62 262.78M1195.93 257.83C1195.83 257.17 1195.72 256.51 1195.61 255.85M1194.71 250.92C1194.58 250.27 1194.45 249.62 1194.31 248.96M1193.22 244.07C1193.06 243.43 1192.9 242.78 1192.74 242.13M1191.45 237.29C1191.27 236.65 1191.08 236.01 1190.89 235.37M1189.4 230.59C1189.19 229.96 1188.98 229.32 1188.77 228.69M1187.09 223.98C1186.86 223.35 1186.62 222.73 1186.38 222.1M1184.51 217.46C1184.25 216.85 1183.99 216.23 1183.72 215.62M1181.66 211.06C1181.38 210.45 1181.1 209.85 1180.81 209.25M1178.56 204.77C1178.26 204.18 1177.95 203.59 1177.63 203M1175.21 198.61C1174.88 198.03 1174.55 197.46 1174.21 196.88M1171.62 192.6C1171.26 192.03 1170.9 191.47 1170.54 190.91M1167.78 186.74C1167.4 186.18 1167.02 185.63 1166.64 185.09M1163.71 181.03C1163.31 180.49 1162.91 179.96 1162.51 179.43M1159.42 175.49C1159 174.97 1158.58 174.45 1158.15 173.94M1154.9 170.13C1154.47 169.62 1154.02 169.13 1153.58 168.63M1150.18 164.95C1149.72 164.47 1149.26 163.99 1148.79 163.51M1145.25 159.97C1144.78 159.5 1144.29 159.04 1143.81 158.58M1140.13 155.18C1139.63 154.74 1139.13 154.29 1138.63 153.85M1134.82 150.61C1134.31 150.18 1133.79 149.76 1133.27 149.34M1129.33 146.25C1128.8 145.85 1128.27 145.45 1127.73 145.05M1123.67 142.12C1123.13 141.74 1122.58 141.36 1122.02 140.98M1117.85 138.22C1117.29 137.85 1116.73 137.5 1116.16 137.14M1111.88 134.55C1111.3 134.21 1110.73 133.88 1110.15 133.55M1105.76 131.13C1105.17 130.81 1104.58 130.5 1103.99 130.2M1099.51 127.95C1098.91 127.67 1098.31 127.38 1097.7 127.1M1093.14 125.04C1092.53 124.77 1091.91 124.51 1091.3 124.25M1086.66 122.38C1086.03 122.14 1085.41 121.91 1084.78 121.67M1080.07 119.99C1079.44 119.78 1078.8 119.56 1078.17 119.36M1073.39 117.87C1072.75 117.68 1072.11 117.5 1071.47 117.31M1066.63 116.02C1065.98 115.86 1065.33 115.7 1064.69 115.54M1059.8 114.45C1059.14 114.31 1058.49 114.18 1057.84 114.05M1052.91 113.15C1052.25 113.04 1051.59 112.93 1050.93 112.83M1045.98 112.14C1045.32 112.05 1044.66 111.97 1043.99 111.9M1039.01 111.4C1038.35 111.34 1037.68 111.29 1037.02 111.24M1032.01 110.94C1031.35 110.91 1030.68 110.89 1030.02 110.86M1025.01 110.76C1024.67 110.76 1024.34 110.76 1024 110.76C1023.66 110.76 1023.33 110.76 1022.99 110.76M1017.98 110.86C1017.32 110.89 1016.65 110.91 1015.99 110.94M1010.98 111.24C1010.32 111.29 1009.65 111.34 1008.99 111.4M1004.01 111.9C1003.34 111.97 1002.68 112.05 1002.02 112.14M997.07 112.83C996.41 112.93 995.75 113.04 995.09 113.15M990.16 114.05C989.51 114.18 988.86 114.31 988.2 114.45M983.31 115.54C982.67 115.7 982.02 115.86 981.37 116.02M976.53 117.31C975.89 117.5 975.25 117.68 974.61 117.87M969.83 119.36C969.2 119.56 968.56 119.78 967.93 119.99M963.22 121.67C962.59 121.91 961.97 122.14 961.34 122.38M956.7 124.25C956.09 124.51 955.47 124.77 954.86 125.04M950.29 127.1C949.69 127.38 949.09 127.67 948.49 127.95M944.01 130.2C943.42 130.5 942.83 130.81 942.24 131.13M937.85 133.55C937.27 133.88 936.7 134.21 936.12 134.55M931.84 137.14C931.27 137.5 930.71 137.85 930.15 138.22M925.98 140.98C925.42 141.36 924.87 141.74 924.33 142.12M920.27 145.05C919.73 145.45 919.2 145.85 918.67 146.25M914.73 149.34C914.21 149.76 913.69 150.18 913.18 150.61M909.37 153.85C908.87 154.29 908.37 154.74 907.87 155.18M904.19 158.58C903.71 159.04 903.23 159.5 902.75 159.97M899.21 163.51C898.74 163.99 898.28 164.47 897.82 164.95M894.42 168.63C893.98 169.13 893.53 169.62 893.1 170.13M889.85 173.94C889.42 174.45 889 174.97 888.58 175.49M885.49 179.43C885.09 179.96 884.69 180.49 884.29 181.03M881.36 185.09C880.98 185.63 880.6 186.18 880.22 186.74M877.46 190.91C877.1 191.47 876.74 192.03 876.38 192.6M873.79 196.88C873.45 197.46 873.12 198.03 872.79 198.61M870.37 203C870.05 203.59 869.74 204.18 869.44 204.77M867.19 209.25C866.9 209.85 866.62 210.45 866.34 211.06M864.28 215.62C864.01 216.23 863.75 216.85 863.49 217.46M861.62 222.1C861.38 222.73 861.14 223.35 860.91 223.98M859.23 228.69C859.02 229.32 858.8 229.96 858.6 230.59M857.11 235.37C856.92 236.01 856.74 236.65 856.55 237.29M855.26 242.13C855.1 242.78 854.94 243.43 854.78 244.07M853.69 248.96C853.55 249.62 853.42 250.27 853.29 250.92M852.39 255.85C852.28 256.51 852.17 257.17 852.07 257.83M851.38 262.78C851.29 263.44 851.21 264.1 851.14 264.77M850.64 269.75C850.58 270.41 850.53 271.08 850.48 271.74M850.18 276.75C850.15 277.41 850.12 278.08 850.1 278.74M850 283.75C850 284.09 850 284.42 850 284.76C850 285.1 850 285.43 850 285.77M850.1 290.78C850.12 291.44 850.15 292.11 850.18 292.77M850.48 297.78C850.53 298.44 850.58 299.11 850.64 299.77M851.14 304.75C851.21 305.42 851.29 306.08 851.38 306.74M852.07 311.69C852.17 312.35 852.28 313.01 852.39 313.67M853.29 318.6C853.42 319.25 853.55 319.9 853.69 320.56M854.78 325.45C854.94 326.09 855.1 326.74 855.26 327.39M856.55 332.23C856.74 332.87 856.92 333.51 857.11 334.15M858.6 338.93C858.8 339.56 859.02 340.2 859.23 340.83M860.91 345.54C861.14 346.17 861.38 346.79 861.62 347.42M863.49 352.06C863.75 352.67 864.01 353.29 864.28 353.9M866.34 358.46C866.62 359.07 866.9 359.67 867.19 360.27M869.44 364.75C869.74 365.34 870.05 365.93 870.37 366.52M872.79 370.91C873.12 371.49 873.45 372.06 873.79 372.64M876.38 376.92C876.74 377.49 877.1 378.05 877.46 378.61M880.22 382.79C880.6 383.34 880.98 383.89 881.36 384.43M884.29 388.49C884.69 389.03 885.09 389.56 885.49 390.09M888.58 394.03C889 394.55 889.42 395.07 889.85 395.58M893.1 399.39C893.53 399.89 893.98 400.39 894.42 400.89M897.82 404.57C898.28 405.05 898.74 405.54 899.21 406.01M902.75 409.55C903.23 410.02 903.71 410.48 904.19 410.94M907.87 414.34C908.37 414.78 908.87 415.23 909.37 415.67M913.18 418.91C913.69 419.34 914.21 419.76 914.73 420.18M918.67 423.27C919.2 423.67 919.73 424.07 920.27 424.47M924.33 427.4C924.87 427.78 925.42 428.16 925.98 428.54M930.15 431.3C930.71 431.67 931.27 432.02 931.84 432.38M936.12 434.97C936.7 435.31 937.27 435.64 937.85 435.97M942.24 438.39C942.83 438.71 943.42 439.02 944.01 439.32M948.49 441.57C949.09 441.86 949.69 442.14 950.29 442.42M954.86 444.48C955.47 444.75 956.09 445.01 956.7 445.27M961.34 447.14C961.97 447.38 962.59 447.62 963.22 447.85M967.93 449.53C968.56 449.74 969.2 449.95 969.83 450.16M974.61 451.65C975.25 451.84 975.89 452.02 976.53 452.21M981.37 453.5C982.02 453.66 982.67 453.82 983.31 453.98M988.2 455.07C988.86 455.21 989.51 455.34 990.16 455.47M995.09 456.37C995.75 456.48 996.41 456.59 997.07 456.69M1002.02 457.38C1002.68 457.47 1003.34 457.55 1004.01 457.62M1008.99 458.12C1009.65 458.18 1010.32 458.23 1010.98 458.28M1015.99 458.58C1016.65 458.61 1017.32 458.63 1017.98 458.66M1022.99 458.76C1023.33 458.76 1023.66 458.76 1024 458.76C1024.34 458.76 1024.67 458.76 1025.01 458.76M1030.02 458.66C1030.68 458.63 1031.35 458.61 1032.01 458.58M1037.02 458.28C1037.68 458.23 1038.35 458.18 1039.01 458.12M1043.99 457.62C1044.66 457.55 1045.32 457.47 1045.98 457.38M1050.93 456.69C1051.59 456.59 1052.25 456.48 1052.91 456.37M1057.84 455.47C1058.49 455.34 1059.14 455.21 1059.8 455.07M1064.69 453.98C1065.33 453.82 1065.98 453.66 1066.63 453.5M1071.47 452.21C1072.11 452.02 1072.75 451.84 1073.39 451.65M1078.17 450.16C1078.8 449.95 1079.44 449.74 1080.07 449.53M1084.78 447.85C1085.41 447.62 1086.03 447.38 1086.66 447.14M1091.3 445.27C1091.91 445.01 1092.53 444.75 1093.14 444.48M1097.7 442.42C1098.31 442.14 1098.91 441.86 1099.51 441.57M1103.99 439.32C1104.58 439.02 1105.17 438.71 1105.76 438.39M1110.15 435.97C1110.73 435.64 1111.3 435.31 1111.88 434.97M1116.16 432.38C1116.73 432.02 1117.29 431.67 1117.85 431.3M1122.02 428.54C1122.58 428.16 1123.13 427.78 1123.67 427.4M1127.73 424.47C1128.27 424.07 1128.8 423.67 1129.33 423.27M1133.27 420.18C1133.79 419.76 1134.31 419.34 1134.82 418.91M1138.63 415.67C1139.13 415.23 1139.63 414.78 1140.13 414.34M1143.81 410.94C1144.29 410.48 1144.78 410.02 1145.25 409.55M1148.79 406.01C1149.26 405.54 1149.72 405.05 1150.18 404.57M1153.58 400.89C1154.02 400.39 1154.46 399.89 1154.9 399.39M1158.15 395.58C1158.58 395.07 1159 394.55 1159.42 394.03M1162.51 390.09C1162.91 389.56 1163.31 389.03 1163.71 388.49M1166.64 384.43C1167.02 383.89 1167.4 383.34 1167.78 382.79M1170.54 378.61C1170.9 378.05 1171.26 377.49 1171.62 376.92M1174.21 372.64C1174.55 372.06 1174.88 371.49 1175.21 370.91M1177.63 366.52C1177.95 365.93 1178.26 365.34 1178.56 364.75M1180.81 360.27C1181.1 359.67 1181.38 359.07 1181.66 358.46M1183.72 353.9C1183.99 353.29 1184.25 352.67 1184.51 352.06M1186.38 347.42C1186.62 346.79 1186.86 346.17 1187.09 345.54M1188.77 340.83C1188.98 340.2 1189.19 339.56 1189.4 338.93M1190.89 334.15C1191.08 333.51 1191.26 332.87 1191.45 332.23M1192.74 327.39C1192.9 326.74 1193.06 326.09 1193.22 325.45M1194.31 320.56C1194.45 319.9 1194.58 319.25 1194.71 318.6M1195.61 313.67C1195.72 313.01 1195.83 312.35 1195.93 311.69M1196.62 306.74C1196.71 306.08 1196.79 305.42 1196.86 304.75M1197.36 299.77C1197.42 299.11 1197.47 298.44 1197.52 297.78M1197.82 292.77C1197.85 292.11 1197.88 291.44 1197.9 290.78"/><path id="ini-pc-c1" d="M112.28 279.25C108.33 279.25 104.79 278.87 101.67 278.1C98.55 277.34 96.09 276.61 94.29 275.92C92.55 275.16 91.69 274.78 91.69 274.78L90.65 272.9C90.65 272.9 90.82 272.35 91.17 271.24C91.51 270.13 91.93 268.71 92.42 266.98C92.9 265.17 93.39 263.3 93.87 261.36C94.36 259.35 94.74 257.48 95.02 255.74L108.22 254.81C108.02 256.96 108.12 258.83 108.54 260.42C109.02 262.02 109.85 263.27 111.03 264.17C112.21 265 113.74 265.42 115.61 265.42C117.62 265.42 119.25 265 120.5 264.17C121.74 263.27 122.37 262.12 122.37 260.74C122.37 258.93 121.33 257.44 119.25 256.26C117.17 255.02 114.71 253.73 111.86 252.42C109.44 251.24 106.98 249.88 104.48 248.36C102.05 246.84 100.04 244.93 98.45 242.64C96.85 240.28 96.06 237.34 96.06 233.8C96.06 228.88 97.44 224.61 100.22 221.01C102.99 217.33 106.87 214.49 111.86 212.48C116.86 210.47 122.72 209.46 129.44 209.46C133.18 209.46 136.55 209.71 139.53 210.19C142.58 210.68 145 211.16 146.81 211.65C148.61 212.13 149.51 212.38 149.51 212.38L150.55 214.66C150.55 214.66 150.28 215.53 149.72 217.26C149.16 218.93 148.51 221.15 147.74 223.92C146.98 226.69 146.29 229.64 145.66 232.76L133.39 233.59L132.25 232.76C132.25 232.76 132.28 232.55 132.35 232.14C132.42 231.72 132.46 231.27 132.46 230.78C132.53 230.3 132.56 229.99 132.56 229.85C132.56 227.84 131.97 226.35 130.79 225.38C129.68 224.34 128.12 223.82 126.11 223.82C124.17 223.82 122.58 224.3 121.33 225.27C120.15 226.24 119.56 227.46 119.56 228.91C119.56 230.37 120.22 231.62 121.54 232.66C122.92 233.7 124.62 234.7 126.63 235.67C128.57 236.57 130.65 237.58 132.87 238.69C135.16 239.73 137.28 240.98 139.22 242.43C141.23 243.89 142.86 245.69 144.1 247.84C145.35 249.92 145.98 252.49 145.98 255.54C145.98 260.46 144.62 264.69 141.92 268.22C139.22 271.76 135.33 274.5 130.27 276.44C125.28 278.31 119.28 279.25 112.28 279.25ZM167.73 257.51L168.77 255.54C168.77 255.54 169.15 255.36 169.91 255.02C170.74 254.67 171.68 254.15 172.72 253.46C173.83 252.69 174.76 251.79 175.53 250.75C176.36 249.71 176.77 248.5 176.77 247.11C176.77 246.28 176.6 245.69 176.25 245.34C175.98 245 175.49 244.82 174.8 244.82C173.97 244.82 172.86 245.79 171.47 247.74C170.08 249.61 168.56 252.24 166.89 255.64C165.3 258.97 163.67 262.82 162.01 267.18L161.28 273.32C161.14 274.29 160.34 275.19 158.89 276.02C157.43 276.86 155.56 277.51 153.27 278C150.98 278.49 148.52 278.73 145.89 278.73L143.81 276.34C143.81 276.34 143.98 275.3 144.33 273.22C144.67 271.07 145.12 268.22 145.68 264.69C146.3 261.15 146.96 257.27 147.65 253.04C148.42 248.74 149.14 244.41 149.84 240.04C150.53 235.67 151.16 231.62 151.71 227.87C152.33 224.13 152.82 221.01 153.17 218.51C153.51 216.02 153.69 214.53 153.69 214.04C153.69 211.75 152.54 210.61 150.25 210.61H147.34L148.59 202.08C150.95 202.08 153.48 202.01 156.18 201.87C158.89 201.73 161.45 201.59 163.88 201.46C166.37 201.32 168.38 201.18 169.91 201.04C171.5 200.9 172.3 200.83 172.3 200.83L173.86 203.02C173.86 203.02 173.65 203.92 173.24 205.72C172.89 207.45 172.41 209.84 171.78 212.9C171.16 215.95 170.46 219.38 169.7 223.19C169.01 226.94 168.28 230.82 167.52 234.84C166.75 238.86 166.06 242.78 165.44 246.59L166.17 246.49C168.31 241.56 170.4 237.51 172.41 234.32C174.49 231.06 176.5 228.81 178.44 227.56C183.57 227.56 187.59 228.6 190.5 230.68C193.41 232.69 194.87 235.5 194.87 239.1C194.87 242.29 193.86 245.45 191.85 248.57C189.91 251.69 187.03 254.67 183.22 257.51C183.98 259.18 184.85 261.01 185.82 263.02C186.79 265.04 187.73 266.94 188.63 268.74C189.53 270.55 190.26 272.04 190.81 273.22C191.44 274.32 191.75 274.88 191.75 274.88L191.33 277.06L174.49 279.35L173.13 278.62L167.73 257.51ZM232.87 239.42C232.87 242.6 232 245.38 230.27 247.74C228.53 250.09 225.76 252.24 221.95 254.18C218.21 256.06 213.21 257.93 206.97 259.8C207.25 261.46 207.84 262.75 208.74 263.65C209.71 264.48 211.03 264.9 212.69 264.9C214.5 264.9 216.16 264.31 217.69 263.13C219.21 261.95 220.7 260.08 222.16 257.51L224.44 257.82L229.85 263.86C228.67 266.7 226.84 269.3 224.34 271.66C221.84 274.01 219 275.88 215.81 277.27C212.69 278.59 209.5 279.25 206.25 279.25C201.11 279.25 196.99 277.51 193.87 274.05C190.75 270.51 189.19 265.83 189.19 260.01C189.19 255.57 189.95 251.41 191.48 247.53C193 243.65 195.12 240.21 197.82 237.23C200.53 234.25 203.65 231.93 207.18 230.26C210.72 228.6 214.5 227.77 218.52 227.77C222.95 227.77 226.46 228.81 229.02 230.89C231.59 232.97 232.87 235.81 232.87 239.42ZM214.67 240.25C213.42 240.25 212.31 240.66 211.34 241.5C210.37 242.33 209.54 243.58 208.84 245.24C208.15 246.84 207.63 248.84 207.28 251.27C210.54 250.02 213 248.67 214.67 247.22C216.4 245.69 217.27 244.16 217.27 242.64C217.27 241.04 216.4 240.25 214.67 240.25ZM259.67 258.14L261.86 263.34C259.64 266.52 257.45 269.33 255.3 271.76C253.15 274.12 251.21 275.95 249.48 277.27C247.81 278.59 246.46 279.25 245.42 279.25C240.57 279.25 236.93 278.04 234.5 275.61C232.15 273.11 231.21 269.64 231.69 265.21L236.27 239.42L235.34 238.58H229.72L229.41 238.06L230.24 231.2L237.73 230.06C238 228.25 238.25 226.49 238.46 224.75C238.66 222.95 238.84 221.46 238.97 220.28C239.11 219.1 239.18 218.51 239.18 218.51L256.65 214.87L258.11 216.12C258.11 216.12 257.94 216.81 257.59 218.2C257.24 219.52 256.83 221.25 256.34 223.4C255.86 225.48 255.37 227.7 254.89 230.06H264.77L265.5 230.78L264.25 238.58L254.47 238.48L253.12 239.31L249.48 259.28C249.27 261.36 249.9 262.4 251.35 262.4C252.04 262.4 252.84 262.05 253.74 261.36C254.64 260.67 255.86 259.45 257.38 257.72L259.67 258.14ZM281.64 240.25C280.33 240.25 279.15 240.98 278.11 242.43C277.14 243.82 276.34 245.72 275.72 248.15C275.16 250.58 274.88 253.39 274.88 256.58C274.88 259.21 275.3 261.22 276.13 262.61C277.03 264 278.28 264.69 279.88 264.69C281.26 264.69 282.62 264.03 283.93 262.71C285.32 261.39 286.57 259.49 287.68 256.99L289.86 257.3L295.27 263.34C294.16 266.25 292.43 268.92 290.07 271.34C287.71 273.7 285.08 275.61 282.17 277.06C279.25 278.52 276.38 279.25 273.53 279.25C268.4 279.25 264.31 277.58 261.26 274.26C258.21 270.86 256.69 266.32 256.69 260.63C256.69 256.12 257.45 251.9 258.97 247.94C260.5 243.92 262.61 240.42 265.32 237.44C268.02 234.39 271.11 232.03 274.57 230.37C278.11 228.63 281.89 227.77 285.91 227.77C287.99 227.77 290.03 228.01 292.05 228.5C294.12 228.91 295.86 229.5 297.25 230.26L297.66 232.14L292.36 245.55L287.88 245.66C286.15 242.05 284.07 240.25 281.64 240.25ZM335.81 261.67C336.02 261.67 336.26 261.6 336.54 261.46C336.81 261.26 337.3 260.84 337.99 260.22C338.76 259.59 339.83 258.66 341.22 257.41L343.71 257.82L345.69 262.82C342.08 266.91 339 270.13 336.43 272.49C333.94 274.85 331.68 276.51 329.67 277.48C327.73 278.45 325.79 278.94 323.85 278.94C319.27 278.94 316.99 276.89 316.99 272.8C316.99 271.9 317.19 270.62 317.61 268.95C318.02 267.22 318.55 265.31 319.17 263.23C319.86 261.15 320.52 259.07 321.14 256.99C321.77 254.91 322.29 253.04 322.7 251.38C323.12 249.71 323.33 248.5 323.33 247.74C323.33 246.76 323.16 246.04 322.81 245.55C322.53 245.07 322.08 244.82 321.46 244.82C320.69 244.82 319.69 245.79 318.44 247.74C317.19 249.61 315.81 252.24 314.28 255.64C312.76 258.97 311.23 262.82 309.7 267.18L308.98 273.32C308.84 274.29 308.04 275.19 306.58 276.02C305.13 276.86 303.26 277.51 300.97 278C298.68 278.49 296.22 278.73 293.58 278.73L291.5 276.34C291.5 276.34 291.64 275.37 291.92 273.42C292.27 271.48 292.68 268.92 293.17 265.73C293.72 262.47 294.31 258.86 294.94 254.91C295.56 250.89 296.19 246.84 296.81 242.74C297.5 238.58 298.13 234.63 298.68 230.89C299.31 227.14 299.82 223.88 300.24 221.11C300.73 218.27 301.07 216.26 301.28 215.08C301.49 213.42 301.32 212.27 300.76 211.65C300.28 210.96 299.34 210.61 297.95 210.61H295.04L296.29 202.08C298.65 202.08 301.18 202.01 303.88 201.87C306.58 201.73 309.15 201.59 311.58 201.46C314.07 201.32 316.08 201.18 317.61 201.04C319.2 200.9 320 200.83 320 200.83L321.56 203.02C321.56 203.02 321.35 203.92 320.94 205.72C320.59 207.45 320.11 209.84 319.48 212.9C318.86 215.95 318.16 219.38 317.4 223.19C316.71 226.94 315.98 230.82 315.22 234.84C314.45 238.86 313.76 242.78 313.14 246.59L313.87 246.49C316.08 241.43 318.2 237.34 320.21 234.22C322.29 231.03 324.26 228.81 326.14 227.56C330.99 227.56 334.77 228.56 337.47 230.58C340.25 232.52 341.63 235.22 341.63 238.69C341.63 239.73 341.36 241.29 340.8 243.37C340.25 245.45 339.59 247.67 338.82 250.02C338.13 252.38 337.44 254.6 336.75 256.68C336.12 258.69 335.7 260.25 335.5 261.36L335.81 261.67ZM384.42 239.42C384.42 242.6 383.55 245.38 381.82 247.74C380.09 250.09 377.31 252.24 373.5 254.18C369.76 256.06 364.76 257.93 358.52 259.8C358.8 261.46 359.39 262.75 360.29 263.65C361.26 264.48 362.58 264.9 364.24 264.9C366.05 264.9 367.71 264.31 369.24 263.13C370.76 261.95 372.25 260.08 373.71 257.51L376 257.82L381.4 263.86C380.23 266.7 378.39 269.3 375.89 271.66C373.4 274.01 370.55 275.88 367.36 277.27C364.24 278.59 361.06 279.25 357.8 279.25C352.67 279.25 348.54 277.51 345.42 274.05C342.3 270.51 340.74 265.83 340.74 260.01C340.74 255.57 341.5 251.41 343.03 247.53C344.55 243.65 346.67 240.21 349.37 237.23C352.08 234.25 355.2 231.93 358.73 230.26C362.27 228.6 366.05 227.77 370.07 227.77C374.51 227.77 378.01 228.81 380.57 230.89C383.14 232.97 384.42 235.81 384.42 239.42ZM366.22 240.25C364.97 240.25 363.86 240.66 362.89 241.5C361.92 242.33 361.09 243.58 360.4 245.24C359.7 246.84 359.18 248.84 358.84 251.27C362.1 250.02 364.56 248.67 366.22 247.22C367.95 245.69 368.82 244.16 368.82 242.64C368.82 241.04 367.95 240.25 366.22 240.25ZM381.69 276.34C381.69 276.34 381.82 275.61 382.1 274.15C382.38 272.63 382.73 270.69 383.14 268.33C383.56 265.9 383.97 263.34 384.39 260.63C384.88 257.86 385.33 255.16 385.74 252.52C386.16 249.88 386.5 247.6 386.78 245.66C387.06 243.72 387.2 242.4 387.2 241.7C387.2 240.73 386.92 239.97 386.37 239.42C385.81 238.86 384.94 238.58 383.77 238.58H380.85L382.1 230.06C384.39 230.06 386.85 229.99 389.49 229.85C392.19 229.71 394.72 229.57 397.08 229.43C399.5 229.29 401.48 229.16 403.01 229.02C404.53 228.88 405.29 228.81 405.29 228.81L406.75 230.99C406.75 230.99 406.58 231.69 406.23 233.07C405.88 234.39 405.47 236.09 404.98 238.17C404.57 240.18 404.19 242.29 403.84 244.51L404.57 244.41C406.16 241.08 407.82 238.2 409.56 235.78C411.36 233.28 413.2 231.34 415.07 229.95C417.01 228.56 419.02 227.87 421.1 227.87C421.66 228.15 422.25 228.6 422.87 229.22C423.49 229.85 423.94 230.51 424.22 231.2C424.01 233.14 423.63 235.5 423.08 238.27C422.52 240.98 421.9 243.65 421.21 246.28C420.58 248.91 420.03 251.1 419.54 252.83C419.06 254.56 418.81 255.43 418.81 255.43H411.43C411.92 252.94 412.02 251.2 411.74 250.23C411.53 249.19 411.05 248.67 410.29 248.67C409.04 248.67 407.51 250.16 405.71 253.14C403.91 256.12 402.04 260.25 400.09 265.52L399.16 273.32C399.02 274.29 398.22 275.19 396.77 276.02C395.31 276.86 393.44 277.51 391.15 278C388.86 278.49 386.4 278.73 383.77 278.73L381.69 276.34Z"/>

<filter id="filter0_d_2_2" x="92" y="19" width="38" height="40" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"></feFlood>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"></feColorMatrix>
<feOffset dy="2"></feOffset>
<feColorMatrix type="matrix" values="0 0 0 0 0.0666667 0 0 0 0 0.0509804 0 0 0 0 0.0901961 0 0 0 0.75 0"></feColorMatrix>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_2"></feBlend>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_2" result="shape"></feBlend>
</filter>
<pattern id="pattern1_2_2" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image0_2_2" transform="translate(-0.423077) scale(0.00192308)"/>
</pattern>
<filter id="filter1_d_2_2" x="89.9445" y="200.152" width="334.941" height="82.8722" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"></feFlood>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"></feColorMatrix>
<feOffset dy="3"></feOffset>
<feColorMatrix type="matrix" values="0 0 0 0 0.0901961 0 0 0 0 0.0588235 0 0 0 0 0.12549 0 0 0 0.9 0"></feColorMatrix>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_2"></feBlend>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_2" result="shape"></feBlend>
</filter>
<filter id="filter2_d_2_2" x="91" y="519" width="892" height="263" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"></feFlood>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"></feColorMatrix>
<feOffset dy="4"></feOffset>
<feGaussianBlur stdDeviation="0.5"></feGaussianBlur>
<feColorMatrix type="matrix" values="0 0 0 0 0.0784314 0 0 0 0 0.0509804 0 0 0 0 0.0941176 0 0 0 0.75 0"></feColorMatrix>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_2"></feBlend>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_2" result="shape"></feBlend>
</filter>
<pattern id="pattern2_2_2" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image1_2_2" transform="matrix(0.00104167 0 0 0.00359335 0 -0.43427)"/>
</pattern>










<pattern id="pattern10_2_2" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image3_2_2" transform="scale(0.00195312)"/>
</pattern>
<filter id="filter6_d_2_2" x="1304" y="16" width="44" height="46" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"></feFlood>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"></feColorMatrix>
<feOffset dy="2"></feOffset>
<feColorMatrix type="matrix" values="0 0 0 0 0.0666667 0 0 0 0 0.0509804 0 0 0 0 0.0901961 0 0 0 0.75 0"></feColorMatrix>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_2"></feBlend>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_2" result="shape"></feBlend>
</filter>
<pattern id="pattern11_2_2" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image0_2_2" transform="translate(-0.423077) scale(0.00192308)"/>
</pattern>
<filter id="filter7_d_2_2" x="1005" y="519" width="344" height="259" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"></feFlood>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"></feColorMatrix>
<feOffset dy="4"></feOffset>
<feGaussianBlur stdDeviation="0.5"></feGaussianBlur>
<feColorMatrix type="matrix" values="0 0 0 0 0.0784314 0 0 0 0 0.0509804 0 0 0 0 0.0941176 0 0 0 0.75 0"></feColorMatrix>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_2"></feBlend>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_2" result="shape"></feBlend>
</filter>
<pattern id="pattern12_2_2" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image1_2_2" transform="matrix(0.00142825 0 0 0.00192308 -0.18556 0)"/>
</pattern>




<radialGradient id="paint0_radial_2_2" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(1024 284.76) scale(238)">
<stop stop-color="#6A20D1" stop-opacity="0.56"></stop>
<stop offset="0.62" stop-color="#4E1F92" stop-opacity="0.39"></stop>
<stop offset="1" stop-color="#2A1244" stop-opacity="0"></stop>
</radialGradient>
<radialGradient id="paint1_radial_2_2" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(1024 284.76) scale(238)">
<stop stop-color="#6A20D1" stop-opacity="0.56"></stop>
<stop offset="0.62" stop-color="#4E1F92" stop-opacity="0.39"></stop>
<stop offset="1" stop-color="#2A1244" stop-opacity="0"></stop>
</radialGradient>
<clipPath id="clip0_2_2">
<rect width="1440" height="924" fill="white"></rect>
</clipPath>
<clipPath id="clip1_2_2">
<rect width="133" height="38" fill="white" transform="translate(92 19)"></rect>
</clipPath>

<clipPath id="clip3_2_2">
<rect width="516" height="258" fill="white" transform="translate(92 164)"></rect>
</clipPath>
<clipPath id="clip4_2_2">
<rect width="178" height="13" fill="white" transform="translate(92 164)"></rect>
</clipPath>
<clipPath id="clip5_2_2">
<rect width="13" height="13" fill="white" transform="translate(92 164)"></rect>
</clipPath>
<use href="#ini-pc-c1" id="stroke0_2_2"/>
<clipPath id="clip6_2_2">
<rect width="648" height="412" fill="white" transform="translate(700 87)"></rect>
</clipPath>
<clipPath id="clip7_2_2">
<rect width="1256" height="292" fill="white" transform="translate(92 514)"></rect>
</clipPath>
<clipPath id="clip8_2_2">
<rect x="92" y="519" width="890" height="258" rx="7" fill="white"></rect>
</clipPath>






<clipPath id="clip15_2_2">
<path d="M92 806H1348V902H92V806Z" fill="white"></path>
</clipPath>
<clipPath id="clip16_2_2">
<rect width="1256" height="36" fill="white" transform="translate(92 828)"></rect>
</clipPath>
<clipPath id="clip17_2_2">
<rect width="350.333" height="36" fill="white" transform="translate(92 828)"></rect>
</clipPath>
<clipPath id="clip18_2_2">
<rect width="350.333" height="36" fill="white" transform="translate(468.333 828)"></rect>
</clipPath>
<clipPath id="clip19_2_2">
<rect width="350.333" height="36" fill="white" transform="translate(844.667 828)"></rect>
</clipPath>
<clipPath id="clip20_2_2">
<rect width="14" height="14" fill="white" transform="translate(1221 838)"></rect>
</clipPath>






<image id="image0_2_2" width="960" height="520" preserveAspectRatio="none" href="inicio/fundo.webp"></image>
<image id="image1_2_2" width="960" height="520" preserveAspectRatio="none" href="inicio/papel.webp"></image>

<image id="image3_2_2" width="512" height="512" preserveAspectRatio="none" href="inicio/mascote.webp"></image>
</defs>
</svg>`, moldura: `<svg class="ini-moldura" aria-hidden="true" focusable="false" viewBox="0 0 1440 924" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg"><path vector-effect="non-scaling-stroke" opacity="0.66" d="M14 23L21 14L238.56 16L245.56 15L550.08 13L559.08 15L904.08 14L917.08 15L1187.28 13L1417 17L1426 23L1425 245.52L1426 249.52L1424 633.38L1426 638.38L1425 901L1417 909L1158.96 908L1150.96 909L833.28 908L823.28 910H507.6L497.6 908L210.24 910L22 907L15 902L16 660.44L14 654.44L15 308.66L14 302.66V23Z" stroke-width="1.15" stroke="#AF805D"></path><path vector-effect="non-scaling-stroke" opacity="0.44" d="M20 75L21 844M1419 77L1420 844M69 19L1371 20M69 905L1370 904" stroke-width="0.7" stroke="#A96B6B"></path></svg>` },
  tab: { W: 820, H: 1159, arte: `<svg class="ini-arte" aria-hidden="true" focusable="false" viewBox="0 0 820 1159" fill="none" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">












<path opacity="0.72" d="M27 174C31.67 173.21 34 170.17 34 164.9C34.84 170.97 37.17 174 41 174C36.33 174.7 34 177.73 34 183.1C33.16 177.03 30.83 174 27 174Z" fill="#D8AA74" class="ini-brilho b0"></path>
<path opacity="0.72" d="M27 375C31.67 374.21 34 371.17 34 365.9C34.84 371.97 37.17 375 41 375C36.33 375.7 34 378.73 34 384.1C33.16 378.03 30.83 375 27 375Z" fill="#D8AA74" class="ini-brilho b1"></path>
<path opacity="0.72" d="M779 403C784.33 402.09 787 398.63 787 392.6C787.96 399.53 790.63 403 795 403C789.67 403.8 787 407.27 787 413.4C786.04 406.47 783.37 403 779 403Z" fill="#D8AA74" class="ini-brilho b2"></path>
<path opacity="0.72" d="M780 577C784.67 576.21 787 573.17 787 567.9C787.84 573.97 790.17 577 794 577C789.33 577.7 787 580.73 787 586.1C786.16 580.03 783.83 577 780 577Z" fill="#D8AA74" class="ini-brilho b3"></path>
<path opacity="0.72" d="M27 929C31.67 928.21 34 925.17 34 919.9C34.84 925.97 37.17 929 41 929C36.33 929.7 34 932.73 34 938.1C33.16 932.03 30.83 929 27 929Z" fill="#D8AA74" class="ini-brilho b0"></path>
<path opacity="0.72" d="M778 1018C783.33 1017.09 786 1013.63 786 1007.6C786.96 1014.53 789.63 1018 794 1018C788.67 1018.8 786 1022.27 786 1028.4C785.04 1021.47 782.37 1018 778 1018Z" fill="#D8AA74" class="ini-brilho b1"></path>
<circle cx="449.2" cy="842.3" r="0.59" fill="#D4A57F" opacity="0.37"></circle>
<circle cx="191.8" cy="343.5" r="0.63" fill="#D4A57F" opacity="0.4"></circle>
<circle cx="462.6" cy="185.3" r="0.49" fill="#D4A57F" opacity="0.29"></circle>
<circle cx="701.2" cy="955.1" r="1.03" fill="#D4A57F" opacity="0.15"></circle>
<circle cx="615.9" cy="713" r="0.42" fill="#D4A57F" opacity="0.48"></circle>
<circle cx="257.4" cy="515.1" r="0.47" fill="#D4A57F" opacity="0.25"></circle>
<circle cx="100" cy="203.3" r="0.59" fill="#D4A57F" opacity="0.48"></circle>
<circle cx="358.3" cy="228.3" r="0.48" fill="#D4A57F" opacity="0.38"></circle>
<circle cx="530.7" cy="641.3" r="0.95" fill="#D4A57F" opacity="0.15"></circle>
<circle cx="358.6" cy="1096.2" r="0.83" fill="#D4A57F" opacity="0.22"></circle>
<circle cx="450.3" cy="775.6" r="0.95" fill="#D4A57F" opacity="0.37"></circle>
<circle cx="227.5" cy="524.8" r="0.78" fill="#D4A57F" opacity="0.28"></circle>
<circle cx="461.9" cy="406.6" r="1" fill="#D4A57F" opacity="0.36"></circle>
<circle cx="611.2" cy="662.7" r="0.36" fill="#D4A57F" opacity="0.37"></circle>
<circle cx="180.6" cy="849.9" r="0.65" fill="#D4A57F" opacity="0.15"></circle>
<circle cx="201.1" cy="471.7" r="0.89" fill="#D4A57F" opacity="0.23"></circle>
<circle cx="329.7" cy="539.1" r="0.99" fill="#D4A57F" opacity="0.33"></circle>
<circle cx="598.4" cy="566" r="0.47" fill="#D4A57F" opacity="0.16"></circle>
<circle cx="574.2" cy="286.1" r="0.41" fill="#D4A57F" opacity="0.3"></circle>
<circle cx="643.9" cy="78.1" r="0.49" fill="#D4A57F" opacity="0.35"></circle>
<circle cx="146.8" cy="569.1" r="0.49" fill="#D4A57F" opacity="0.45"></circle>
<circle cx="596.7" cy="72.4" r="0.37" fill="#D4A57F" opacity="0.24"></circle>
<circle cx="483.5" cy="181" r="0.99" fill="#D4A57F" opacity="0.34"></circle>
<circle cx="482" cy="1059.6" r="0.84" fill="#D4A57F" opacity="0.39"></circle>
<circle cx="459.6" cy="388.5" r="0.78" fill="#D4A57F" opacity="0.33"></circle>
<circle cx="448.1" cy="835.4" r="0.45" fill="#D4A57F" opacity="0.14"></circle>
<circle cx="691.2" cy="80.6" r="0.6" fill="#D4A57F" opacity="0.32"></circle>
<circle cx="779.9" cy="940.2" r="0.64" fill="#D4A57F" opacity="0.47"></circle>
<circle cx="437.1" cy="575.1" r="0.68" fill="#D4A57F" opacity="0.2"></circle>
<circle cx="785.8" cy="997.2" r="0.67" fill="#D4A57F" opacity="0.44"></circle>
<circle cx="430.8" cy="378.8" r="1.01" fill="#D4A57F" opacity="0.3"></circle>
<circle cx="477.6" cy="635.4" r="0.27" fill="#D4A57F" opacity="0.23"></circle>
<circle cx="664.1" cy="641.9" r="0.84" fill="#D4A57F" opacity="0.16"></circle>
<circle cx="338.8" cy="698.1" r="0.6" fill="#D4A57F" opacity="0.45"></circle>
<circle cx="180.4" cy="566.8" r="0.71" fill="#D4A57F" opacity="0.36"></circle>
<circle cx="751.2" cy="628.5" r="1.06" fill="#D4A57F" opacity="0.22"></circle>
<circle cx="445.7" cy="399" r="0.39" fill="#D4A57F" opacity="0.42"></circle>
<circle cx="293" cy="326.6" r="0.35" fill="#D4A57F" opacity="0.4"></circle>
<circle cx="534.9" cy="595.1" r="0.98" fill="#D4A57F" opacity="0.46"></circle>
<circle cx="750.6" cy="257.1" r="1.04" fill="#D4A57F" opacity="0.41"></circle>
<circle cx="600.9" cy="277.1" r="0.41" fill="#D4A57F" opacity="0.5"></circle>
<circle cx="28" cy="843.3" r="0.57" fill="#D4A57F" opacity="0.23"></circle>
<circle cx="295.4" cy="159.5" r="0.8" fill="#D4A57F" opacity="0.43"></circle>
<circle cx="391.8" cy="111.8" r="0.97" fill="#D4A57F" opacity="0.42"></circle>
<circle cx="767.4" cy="614.7" r="0.58" fill="#D4A57F" opacity="0.31"></circle>
<circle cx="694.6" cy="994.1" r="0.86" fill="#D4A57F" opacity="0.27"></circle>
<circle cx="46.2" cy="1100" r="0.32" fill="#D4A57F" opacity="0.22"></circle>
<circle cx="798.3" cy="285.9" r="1" fill="#D4A57F" opacity="0.27"></circle>
<circle cx="626.2" cy="945.4" r="0.9" fill="#D4A57F" opacity="0.41"></circle>
<circle cx="167.2" cy="745" r="0.64" fill="#D4A57F" opacity="0.46"></circle>
<circle cx="243.8" cy="465.4" r="0.92" fill="#D4A57F" opacity="0.25"></circle>
<circle cx="37.8" cy="699.3" r="0.68" fill="#D4A57F" opacity="0.23"></circle>
<circle cx="343.4" cy="321.5" r="0.95" fill="#D4A57F" opacity="0.47"></circle>
<circle cx="541.4" cy="569.7" r="0.92" fill="#D4A57F" opacity="0.21"></circle>
<circle cx="89.6" cy="170.5" r="1.01" fill="#D4A57F" opacity="0.17"></circle>
<circle cx="619.8" cy="386" r="0.77" fill="#D4A57F" opacity="0.44"></circle>
<circle cx="226.4" cy="749.5" r="0.74" fill="#D4A57F" opacity="0.33"></circle>
<circle cx="734.4" cy="736.1" r="0.92" fill="#D4A57F" opacity="0.26"></circle>
<circle cx="323.4" cy="1098.3" r="0.32" fill="#D4A57F" opacity="0.34"></circle>
<circle cx="527.8" cy="929.1" r="0.7" fill="#D4A57F" opacity="0.44"></circle>
<circle cx="381.4" cy="255.1" r="0.79" fill="#D4A57F" opacity="0.28"></circle>
<circle cx="62.5" cy="593.5" r="0.72" fill="#D4A57F" opacity="0.34"></circle>
<circle cx="528.1" cy="312.7" r="0.82" fill="#D4A57F" opacity="0.23"></circle>
<circle cx="716.8" cy="562.4" r="0.35" fill="#D4A57F" opacity="0.23"></circle>
<circle cx="370.1" cy="466" r="0.49" fill="#D4A57F" opacity="0.24"></circle>
<circle cx="249.7" cy="971" r="0.44" fill="#D4A57F" opacity="0.22"></circle>
<circle cx="354.5" cy="716" r="0.79" fill="#D4A57F" opacity="0.21"></circle>
<circle cx="66.4" cy="716.9" r="0.93" fill="#D4A57F" opacity="0.18"></circle>
<circle cx="435" cy="714" r="0.67" fill="#D4A57F" opacity="0.47"></circle>
<circle cx="381.1" cy="353.2" r="0.28" fill="#D4A57F" opacity="0.39"></circle>
<circle cx="746.9" cy="1002.6" r="0.89" fill="#D4A57F" opacity="0.39"></circle>
<circle cx="525.2" cy="122.8" r="0.81" fill="#D4A57F" opacity="0.23"></circle>
<circle cx="372.1" cy="433.6" r="0.31" fill="#D4A57F" opacity="0.34"></circle>
<circle cx="479.5" cy="389.2" r="0.6" fill="#D4A57F" opacity="0.14"></circle>
<circle cx="463.5" cy="131.4" r="0.74" fill="#D4A57F" opacity="0.16"></circle>
<circle cx="496.5" cy="318.4" r="0.65" fill="#D4A57F" opacity="0.2"></circle>
<circle cx="756.2" cy="522.1" r="0.77" fill="#D4A57F" opacity="0.18"></circle>
<circle cx="378.8" cy="1032.1" r="0.25" fill="#D4A57F" opacity="0.45"></circle>
<circle cx="437.8" cy="760.3" r="0.71" fill="#D4A57F" opacity="0.36"></circle>
<circle cx="767" cy="789.4" r="0.9" fill="#D4A57F" opacity="0.45"></circle>
<circle cx="245.5" cy="553.7" r="0.8" fill="#D4A57F" opacity="0.39"></circle>
<circle cx="164.5" cy="862.7" r="0.89" fill="#D4A57F" opacity="0.21"></circle>
<circle cx="299.1" cy="238.1" r="0.28" fill="#D4A57F" opacity="0.21"></circle>
<circle cx="243.5" cy="329.8" r="1.04" fill="#D4A57F" opacity="0.34"></circle>
<circle cx="727.2" cy="139.8" r="0.83" fill="#D4A57F" opacity="0.32"></circle>
<g clip-path="url(#clip0_2_7)">
<g filter="url(#filter0_d_2_7)">
<rect x="44" y="19" width="38" height="38" rx="7" fill="#603860"></rect>
<rect x="44" y="19" width="38" height="38" rx="7" fill="url(#pattern1_2_7)" fill-opacity="0.32"></rect>
<rect x="44.5" y="19.5" width="37" height="37" rx="6.5" stroke="#C99C68"></rect>
<path d="M73 43V33L63 27L53 33V43L63 49L73 43ZM63 27L60.43 33M73 33H60.43M73 33L67.2 42.28M73 43L67.2 42.28M63 49L67.2 42.28M63 49L58.08 41.14M57.41 40.05L57 41L63 49M53 33H60.43M53 33L57.41 40.05M60.43 33L57.41 40.05M57.41 40.05L58.08 41.14M57 41L58.08 41.14M58.08 41.14L67.2 42.28" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round" stroke="#EDC584"></path>
</g>
<path d="M96.68 46.29C95.77 46.29 94.95 46.2 94.23 46.02C93.51 45.85 92.94 45.68 92.53 45.52C92.13 45.34 91.93 45.26 91.93 45.26L91.69 44.82C91.69 44.82 91.73 44.7 91.81 44.44C91.89 44.18 91.98 43.86 92.1 43.46C92.21 43.04 92.32 42.61 92.43 42.16C92.54 41.7 92.63 41.26 92.7 40.86L95.74 40.65C95.7 41.14 95.72 41.58 95.82 41.94C95.93 42.31 96.12 42.6 96.39 42.81C96.66 43 97.02 43.1 97.45 43.1C97.91 43.1 98.29 43 98.58 42.81C98.86 42.6 99.01 42.34 99.01 42.02C99.01 41.6 98.77 41.26 98.29 40.98C97.81 40.7 97.24 40.4 96.58 40.1C96.02 39.82 95.46 39.51 94.88 39.16C94.32 38.81 93.86 38.37 93.49 37.84C93.12 37.3 92.94 36.62 92.94 35.8C92.94 34.66 93.26 33.68 93.9 32.85C94.54 32 95.43 31.34 96.58 30.88C97.74 30.42 99.09 30.18 100.64 30.18C101.5 30.18 102.28 30.24 102.97 30.35C103.67 30.46 104.23 30.58 104.65 30.69C105.06 30.8 105.27 30.86 105.27 30.86L105.51 31.38C105.51 31.38 105.45 31.58 105.32 31.98C105.19 32.37 105.04 32.88 104.86 33.52C104.69 34.16 104.53 34.84 104.38 35.56L101.55 35.75L101.29 35.56C101.29 35.56 101.3 35.51 101.31 35.42C101.33 35.32 101.34 35.22 101.34 35.1C101.35 34.99 101.36 34.92 101.36 34.89C101.36 34.42 101.22 34.08 100.95 33.86C100.7 33.62 100.34 33.5 99.87 33.5C99.42 33.5 99.06 33.61 98.77 33.83C98.5 34.06 98.36 34.34 98.36 34.67C98.36 35.01 98.51 35.3 98.82 35.54C99.14 35.78 99.53 36.01 99.99 36.23C100.44 36.44 100.92 36.67 101.43 36.93C101.96 37.17 102.45 37.46 102.9 37.79C103.36 38.13 103.74 38.54 104.02 39.04C104.31 39.52 104.46 40.11 104.46 40.82C104.46 41.95 104.14 42.93 103.52 43.74C102.9 44.56 102 45.19 100.83 45.64C99.68 46.07 98.3 46.29 96.68 46.29ZM110.67 41.27L110.92 40.82C110.92 40.82 111 40.78 111.18 40.7C111.37 40.62 111.59 40.5 111.83 40.34C112.08 40.16 112.3 39.95 112.47 39.71C112.67 39.47 112.76 39.19 112.76 38.87C112.76 38.68 112.72 38.54 112.64 38.46C112.58 38.38 112.47 38.34 112.31 38.34C112.11 38.34 111.86 38.57 111.54 39.02C111.22 39.45 110.87 40.06 110.48 40.84C110.11 41.61 109.74 42.5 109.36 43.5L109.19 44.92C109.16 45.14 108.97 45.35 108.64 45.54C108.3 45.74 107.87 45.89 107.34 46C106.81 46.11 106.24 46.17 105.64 46.17L105.16 45.62C105.16 45.62 105.19 45.38 105.28 44.9C105.36 44.4 105.46 43.74 105.59 42.93C105.73 42.11 105.88 41.22 106.04 40.24C106.22 39.25 106.39 38.25 106.55 37.24C106.71 36.23 106.85 35.3 106.98 34.43C107.12 33.57 107.23 32.85 107.31 32.27C107.39 31.7 107.44 31.35 107.44 31.24C107.44 30.71 107.17 30.45 106.64 30.45H105.97L106.26 28.48C106.8 28.48 107.39 28.46 108.01 28.43C108.64 28.4 109.23 28.37 109.79 28.34C110.36 28.3 110.83 28.27 111.18 28.24C111.55 28.21 111.73 28.19 111.73 28.19L112.09 28.7C112.09 28.7 112.04 28.9 111.95 29.32C111.87 29.72 111.75 30.27 111.61 30.98C111.47 31.68 111.31 32.47 111.13 33.35C110.97 34.22 110.8 35.11 110.63 36.04C110.45 36.97 110.29 37.87 110.15 38.75L110.31 38.73C110.81 37.59 111.29 36.66 111.75 35.92C112.23 35.17 112.7 34.65 113.15 34.36C114.33 34.36 115.26 34.6 115.93 35.08C116.6 35.54 116.94 36.19 116.94 37.02C116.94 37.76 116.71 38.49 116.24 39.21C115.8 39.93 115.13 40.62 114.25 41.27C114.43 41.66 114.63 42.08 114.85 42.54C115.08 43.01 115.29 43.45 115.5 43.86C115.71 44.28 115.88 44.62 116 44.9C116.15 45.15 116.22 45.28 116.22 45.28L116.12 45.78L112.23 46.31L111.92 46.14L110.67 41.27ZM126.91 37.1C126.91 37.83 126.71 38.47 126.31 39.02C125.91 39.56 125.27 40.06 124.39 40.5C123.52 40.94 122.37 41.37 120.93 41.8C121 42.18 121.13 42.48 121.34 42.69C121.56 42.88 121.87 42.98 122.25 42.98C122.67 42.98 123.05 42.84 123.4 42.57C123.76 42.3 124.1 41.86 124.44 41.27L124.96 41.34L126.21 42.74C125.94 43.39 125.52 43.99 124.94 44.54C124.36 45.08 123.71 45.51 122.97 45.83C122.25 46.14 121.52 46.29 120.76 46.29C119.58 46.29 118.63 45.89 117.91 45.09C117.19 44.27 116.83 43.19 116.83 41.85C116.83 40.82 117 39.86 117.36 38.97C117.71 38.07 118.2 37.28 118.82 36.59C119.44 35.9 120.16 35.37 120.98 34.98C121.8 34.6 122.67 34.41 123.6 34.41C124.62 34.41 125.43 34.65 126.02 35.13C126.61 35.61 126.91 36.26 126.91 37.1ZM122.71 37.29C122.42 37.29 122.16 37.38 121.94 37.58C121.72 37.77 121.52 38.06 121.36 38.44C121.2 38.81 121.08 39.27 121 39.83C121.76 39.54 122.32 39.23 122.71 38.9C123.11 38.54 123.31 38.19 123.31 37.84C123.31 37.47 123.11 37.29 122.71 37.29ZM134.29 41.42L134.8 42.62C134.28 43.35 133.78 44 133.28 44.56C132.79 45.1 132.34 45.53 131.94 45.83C131.56 46.14 131.25 46.29 131 46.29C129.88 46.29 129.04 46.01 128.49 45.45C127.94 44.87 127.72 44.07 127.84 43.05L128.89 37.1L128.68 36.9H127.38L127.31 36.78L127.5 35.2L129.23 34.94C129.29 34.52 129.35 34.11 129.4 33.71C129.44 33.3 129.49 32.95 129.52 32.68C129.55 32.41 129.56 32.27 129.56 32.27L133.6 31.43L133.93 31.72C133.93 31.72 133.89 31.88 133.81 32.2C133.73 32.5 133.64 32.9 133.53 33.4C133.41 33.88 133.3 34.39 133.19 34.94H135.47L135.64 35.1L135.35 36.9L133.09 36.88L132.78 37.07L131.94 41.68C131.89 42.16 132.04 42.4 132.37 42.4C132.53 42.4 132.72 42.32 132.93 42.16C133.13 42 133.41 41.72 133.76 41.32L134.29 41.42ZM140.56 37.29C140.26 37.29 139.99 37.46 139.75 37.79C139.52 38.11 139.34 38.55 139.2 39.11C139.07 39.67 139 40.32 139 41.06C139 41.66 139.1 42.13 139.29 42.45C139.5 42.77 139.79 42.93 140.16 42.93C140.48 42.93 140.79 42.78 141.09 42.47C141.41 42.17 141.7 41.73 141.96 41.15L142.46 41.22L143.71 42.62C143.45 43.29 143.05 43.9 142.51 44.46C141.96 45.01 141.36 45.45 140.68 45.78C140.01 46.12 139.35 46.29 138.69 46.29C137.51 46.29 136.56 45.9 135.86 45.14C135.16 44.35 134.8 43.3 134.8 41.99C134.8 40.95 134.98 39.98 135.33 39.06C135.68 38.14 136.17 37.33 136.8 36.64C137.42 35.94 138.13 35.39 138.93 35.01C139.75 34.61 140.62 34.41 141.55 34.41C142.03 34.41 142.5 34.46 142.96 34.58C143.44 34.67 143.84 34.81 144.16 34.98L144.26 35.42L143.04 38.51L142 38.54C141.6 37.7 141.12 37.29 140.56 37.29ZM154.26 42.23C154.31 42.23 154.37 42.22 154.43 42.18C154.5 42.14 154.61 42.04 154.77 41.9C154.94 41.75 155.19 41.54 155.51 41.25L156.09 41.34L156.54 42.5C155.71 43.44 155 44.18 154.41 44.73C153.83 45.27 153.31 45.66 152.85 45.88C152.4 46.1 151.95 46.22 151.5 46.22C150.45 46.22 149.92 45.74 149.92 44.8C149.92 44.59 149.97 44.3 150.06 43.91C150.16 43.51 150.28 43.07 150.42 42.59C150.58 42.11 150.74 41.63 150.88 41.15C151.02 40.67 151.14 40.24 151.24 39.86C151.34 39.47 151.38 39.19 151.38 39.02C151.38 38.79 151.34 38.62 151.26 38.51C151.2 38.4 151.1 38.34 150.95 38.34C150.78 38.34 150.54 38.57 150.26 39.02C149.97 39.45 149.65 40.06 149.3 40.84C148.94 41.61 148.59 42.5 148.24 43.5L148.07 44.92C148.04 45.14 147.86 45.35 147.52 45.54C147.18 45.74 146.75 45.89 146.22 46C145.7 46.11 145.13 46.17 144.52 46.17L144.04 45.62C144.04 45.62 144.07 45.39 144.14 44.94C144.22 44.5 144.31 43.9 144.42 43.17C144.55 42.42 144.69 41.58 144.83 40.67C144.98 39.74 145.12 38.81 145.26 37.86C145.42 36.9 145.57 35.99 145.7 35.13C145.84 34.26 145.96 33.51 146.06 32.87C146.17 32.22 146.25 31.75 146.3 31.48C146.34 31.1 146.3 30.83 146.18 30.69C146.06 30.53 145.85 30.45 145.53 30.45H144.86L145.14 28.48C145.69 28.48 146.27 28.46 146.9 28.43C147.52 28.4 148.11 28.37 148.67 28.34C149.25 28.3 149.71 28.27 150.06 28.24C150.43 28.21 150.62 28.19 150.62 28.19L150.98 28.7C150.98 28.7 150.93 28.9 150.83 29.32C150.75 29.72 150.64 30.27 150.5 30.98C150.35 31.68 150.19 32.47 150.02 33.35C149.86 34.22 149.69 35.11 149.51 36.04C149.34 36.97 149.18 37.87 149.03 38.75L149.2 38.73C149.71 37.56 150.2 36.62 150.66 35.9C151.14 35.16 151.6 34.65 152.03 34.36C153.15 34.36 154.02 34.59 154.65 35.06C155.29 35.5 155.61 36.13 155.61 36.93C155.61 37.17 155.54 37.53 155.42 38.01C155.29 38.49 155.14 39 154.96 39.54C154.8 40.09 154.64 40.6 154.48 41.08C154.34 41.54 154.24 41.9 154.19 42.16L154.26 42.23ZM166.68 37.1C166.68 37.83 166.48 38.47 166.08 39.02C165.68 39.56 165.04 40.06 164.16 40.5C163.3 40.94 162.15 41.37 160.71 41.8C160.77 42.18 160.91 42.48 161.11 42.69C161.34 42.88 161.64 42.98 162.03 42.98C162.44 42.98 162.83 42.84 163.18 42.57C163.53 42.3 163.87 41.86 164.21 41.27L164.74 41.34L165.99 42.74C165.71 43.39 165.29 43.99 164.71 44.54C164.14 45.08 163.48 45.51 162.75 45.83C162.03 46.14 161.29 46.29 160.54 46.29C159.35 46.29 158.4 45.89 157.68 45.09C156.96 44.27 156.6 43.19 156.6 41.85C156.6 40.82 156.78 39.86 157.13 38.97C157.48 38.07 157.97 37.28 158.59 36.59C159.22 35.9 159.94 35.37 160.75 34.98C161.57 34.6 162.44 34.41 163.37 34.41C164.39 34.41 165.2 34.65 165.79 35.13C166.39 35.61 166.68 36.26 166.68 37.1ZM162.48 37.29C162.19 37.29 161.94 37.38 161.71 37.58C161.49 37.77 161.3 38.06 161.14 38.44C160.98 38.81 160.86 39.27 160.78 39.83C161.53 39.54 162.1 39.23 162.48 38.9C162.88 38.54 163.08 38.19 163.08 37.84C163.08 37.47 162.88 37.29 162.48 37.29ZM167.25 45.62C167.25 45.62 167.28 45.45 167.35 45.11C167.41 44.76 167.49 44.31 167.59 43.77C167.68 43.21 167.78 42.62 167.88 41.99C167.99 41.35 168.09 40.73 168.19 40.12C168.28 39.51 168.36 38.98 168.43 38.54C168.49 38.09 168.52 37.78 168.52 37.62C168.52 37.4 168.46 37.22 168.33 37.1C168.2 36.97 168 36.9 167.73 36.9H167.06L167.35 34.94C167.88 34.94 168.44 34.92 169.05 34.89C169.68 34.86 170.26 34.82 170.8 34.79C171.36 34.76 171.82 34.73 172.17 34.7C172.52 34.66 172.7 34.65 172.7 34.65L173.03 35.15C173.03 35.15 173 35.31 172.91 35.63C172.84 35.94 172.74 36.33 172.63 36.81C172.53 37.27 172.44 37.76 172.36 38.27L172.53 38.25C172.9 37.48 173.28 36.82 173.68 36.26C174.1 35.68 174.52 35.23 174.96 34.91C175.4 34.59 175.87 34.43 176.35 34.43C176.47 34.5 176.61 34.6 176.75 34.74C176.9 34.89 177 35.04 177.07 35.2C177.02 35.65 176.93 36.19 176.8 36.83C176.68 37.46 176.53 38.07 176.37 38.68C176.23 39.29 176.1 39.79 175.99 40.19C175.88 40.59 175.82 40.79 175.82 40.79H174.12C174.23 40.22 174.25 39.82 174.19 39.59C174.14 39.35 174.03 39.23 173.85 39.23C173.56 39.23 173.21 39.58 172.79 40.26C172.38 40.95 171.95 41.9 171.5 43.12L171.28 44.92C171.25 45.14 171.07 45.35 170.73 45.54C170.4 45.74 169.96 45.89 169.44 46C168.91 46.11 168.34 46.17 167.73 46.17L167.25 45.62Z" fill="#FBE0AE"></path>
</g>

<g clip-path="url(#clip2_2_7)">
<path d="M36 269L64 267L97 268L284 265L312 268L304 276L309 302L313 307L273 308L233 306L59 311L36 309L42 301L35 277L36 269Z" fill="#DDB17C" stroke-width="1.5" stroke="#805035"></path><path d="M36 269L64 267L97 268L284 265L312 268L304 276L309 302L313 307L273 308L233 306L59 311L36 309L42 301L35 277L36 269Z" fill="url(#pattern2_2_7)" fill-opacity="0.75"></path><path d="M36 269L64 267L97 268L284 265L312 268L304 276L309 302L313 307L273 308L233 306L59 311L36 309L42 301L35 277L36 269Z" fill="url(#ini-q-tab)"></path>
<path d="M46 273L82 271L276 269L300 272M49 304L262 302L301 303" stroke-width="0.8" stroke="#925B42" stroke-opacity="0.68"></path>
<path opacity="0.8" d="M290 286.5C293.33 285.93 295 283.77 295 280C295.6 284.33 297.27 286.5 300 286.5C296.67 287 295 289.17 295 293C294.4 288.67 292.73 286.5 290 286.5Z" fill="#64405A"></path>
<g clip-path="url(#clip3_2_7)">
<g clip-path="url(#clip4_2_7)">
<path d="M50.5 149L52 153.9L57 155.5L52 157L50.5 162L49 157L44 155.5L49 154L50.5 149Z" fill="#E9C782"></path>
</g>

</g>
<g filter="url(#filter1_d_2_7)">
<use xlink:href="#stroke0_2_7" fill="#FBE0AE"/>
<mask id="stroke1_2_7" maskUnits="userSpaceOnUse" x="42" y="181" width="246" height="60" fill="black">
<rect fill="white" x="42" y="181" width="246" height="60"></rect>
<use xlink:href="#stroke0_2_7"/>
</mask>
<use href="#ini-tab-c1" stroke-width="1.3" stroke="#51313B" stroke-opacity="0.72" mask="url(#stroke1_2_7)"/>
</g>


</g>
<g clip-path="url(#clip5_2_7)">
<circle opacity="0.42" cx="593.5" cy="247.8" r="199" fill="url(#paint0_radial_2_7)" class="ini-aura"></circle>
<g opacity="0.28">
<path opacity="0.48" d="M737.5 247.8C737.5 327.33 673.03 391.8 593.5 391.8C513.97 391.8 449.5 327.33 449.5 247.8C449.5 168.27 513.97 103.8 593.5 103.8C673.03 103.8 737.5 168.27 737.5 247.8Z" stroke="#E9C782"></path>
<use href="#ini-tab-c2" opacity="0.43" stroke="#E9C782"/>
<path opacity="0.46" d="M716.5 247.8C716.5 315.73 661.43 370.8 593.5 370.8C525.57 370.8 470.5 315.73 470.5 247.8C470.5 179.87 525.57 124.8 593.5 124.8C661.43 124.8 716.5 179.87 716.5 247.8Z" stroke="#E9C782"></path>
<path opacity="0.48" d="M436.5 247.8H459.5M727.5 247.8H750.5M593.5 91.8V113.8M593.5 381.8V403.8" stroke="#E9C782"></path>
<path opacity="0.87" d="M460 107L461.5 111.5L466 113L461.5 114.5L460 119L458.5 114.5L454 113L458.5 111.5L460 107Z" fill="#E9C782" class="ini-brilho b2"></path>
<path opacity="0.62" d="M716 363.65C716.91 363.65 717.65 362.91 717.65 362C717.65 361.09 716.91 360.35 716 360.35C715.09 360.35 714.35 361.09 714.35 362C714.35 362.91 715.09 363.65 716 363.65Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M432 218.9C432.5 218.9 432.9 218.5 432.9 218C432.9 217.5 432.5 217.1 432 217.1C431.5 217.1 431.1 217.5 431.1 218C431.1 218.5 431.5 218.9 432 218.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M489 384.9C489.5 384.9 489.9 384.5 489.9 384C489.9 383.5 489.5 383.1 489 383.1C488.5 383.1 488.1 383.5 488.1 384C488.1 384.5 488.5 384.9 489 384.9Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M688 151L689.5 155.5L694 157L689.5 158.5L688 163L686.5 158.5L682 157L686.5 155.5L688 151Z" fill="#E9C782" class="ini-brilho b3"></path>
<path opacity="0.62" d="M745 323.9C745.5 323.9 745.9 323.5 745.9 323C745.9 322.5 745.5 322.1 745 322.1C744.5 322.1 744.1 322.5 744.1 323C744.1 323.5 744.5 323.9 745 323.9Z" fill="#E9C782"></path>
<path opacity="0.62" d="M603 96.9C603.5 96.9 603.9 96.5 603.9 96C603.9 95.5 603.5 95.1 603 95.1C602.5 95.1 602.1 95.5 602.1 96C602.1 96.5 602.5 96.9 603 96.9Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M461 173L462.5 177.5L467 179L462.5 180.5L461 185L459.5 180.5L455 179L459.5 177.5L461 173Z" fill="#AF80FF" class="ini-brilho b0"></path>
<path opacity="0.62" d="M717 119.65C717.91 119.65 718.65 118.91 718.65 118C718.65 117.09 717.91 116.35 717 116.35C716.09 116.35 715.35 117.09 715.35 118C715.35 118.91 716.09 119.65 717 119.65Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M433 284.9C433.5 284.9 433.9 284.5 433.9 284C433.9 283.5 433.5 283.1 433 283.1C432.5 283.1 432.1 283.5 432.1 284C432.1 284.5 432.5 284.9 433 284.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M490 140.9C490.5 140.9 490.9 140.5 490.9 140C490.9 139.5 490.5 139.1 490 139.1C489.5 139.1 489.1 139.5 489.1 140C489.1 140.5 489.5 140.9 490 140.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M746 389.9C746.5 389.9 746.9 389.5 746.9 389C746.9 388.5 746.5 388.1 746 388.1C745.5 388.1 745.1 388.5 745.1 389C745.1 389.5 745.5 389.9 746 389.9Z" fill="#E9C782"></path>
<path opacity="0.87" d="M462 239L463.5 243.5L468 245L463.5 246.5L462 251L460.5 246.5L456 245L460.5 243.5L462 239Z" fill="#E9C782" class="ini-brilho b1"></path>
<path opacity="0.62" d="M519 101.9C519.5 101.9 519.9 101.5 519.9 101C519.9 100.5 519.5 100.1 519 100.1C518.5 100.1 518.1 100.5 518.1 101C518.1 101.5 518.5 101.9 519 101.9Z" fill="#E9C782"></path>
<path opacity="0.62" d="M718 185.65C718.91 185.65 719.65 184.91 719.65 184C719.65 183.09 718.91 182.35 718 182.35C717.09 182.35 716.35 183.09 716.35 184C716.35 184.91 717.09 185.65 718 185.65Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M434 350.9C434.5 350.9 434.9 350.5 434.9 350C434.9 349.5 434.5 349.1 434 349.1C433.5 349.1 433.1 349.5 433.1 350C433.1 350.5 433.5 350.9 434 350.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M633 124.65C633.91 124.65 634.65 123.91 634.65 123C634.65 122.09 633.91 121.35 633 121.35C632.09 121.35 631.35 122.09 631.35 123C631.35 123.91 632.09 124.65 633 124.65Z" fill="#E9C782"></path>
<path opacity="0.62" d="M548 373.65C548.91 373.65 549.65 372.91 549.65 372C549.65 371.09 548.91 370.35 548 370.35C547.09 370.35 546.35 371.09 546.35 372C546.35 372.91 547.09 373.65 548 373.65Z" fill="#AF80FF"></path>
<path d="M433.86 295.53L447.38 299.14L450.69 310.68L441.14 320.91L427.62 317.3L424.31 305.76L433.86 295.53Z" fill="#211337"></path>
<use href="#ini-tab-c3" opacity="0.72" stroke-width="0.96" stroke="#E9C782"/>
<path d="M755.64 174.87L763.72 184.83L759.96 195.17L747.36 197.61L739.28 187.65L743.04 177.31L755.64 174.87Z" fill="#211337"></path>
<use href="#ini-tab-c4" opacity="0.72" stroke-width="0.88" stroke="#E9C782"/>
</g>
<path d="M584.42 107.28C648.77 101.5 708.17 147.7 724.67 208.75C742 277.23 702.4 345.7 638.88 369.62C571.23 394.38 499.45 359.73 470.57 298.68C441.7 238.45 463.98 162.55 520.08 125.42C536.58 114.7 556.38 108.92 571.23 108.1" stroke-width="1.2375" stroke-linecap="round" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M568.75 113.88C506.88 124.6 463.98 175.75 463.15 237.62C459.85 306.93 512.65 363.85 580.3 371.27C648.77 377.88 709 329.2 723.02 264.02C735.4 202.97 696.62 137.8 640.52 119.65C626.5 114.7 617.42 113.05 610.83 113.05" stroke-width="0.70125" stroke-linecap="round" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M562.98 124.6C503.57 139.45 472.23 184.82 473.88 241.75C472.23 305.27 523.38 357.25 586.9 360.55C648.77 363.85 700.75 316.82 713.12 259.9C725.5 198.03 685.9 142.75 631.45 125.42" stroke-width="0.9075" stroke-linecap="round" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M577 126.25C521.73 132.85 482.12 176.57 480.48 233.5M480.48 250.82C485.43 308.57 529.98 349.82 583.6 353.95M601.75 353.95C658.67 349.82 701.58 305.27 707.35 250M707.35 231.03C703.23 178.22 662.8 133.68 612.48 127.08" stroke-width="0.5775" stroke-linecap="round" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M559.67 112.22L562.15 122.12M543.17 117.17L546.48 126.25M528.33 124.6L533.27 134.5M513.48 134.5L519.25 142.75M499.45 146.05L506.88 153.47M487.9 159.25L496.15 165.85M478 174.93L487.07 179.88M471.4 192.25L481.3 195.55M466.45 209.57L476.35 212.05M463.15 228.55L473.05 229.38M463.15 247.53L473.05 246.7M466.45 265.68L476.35 263.2M472.23 283L481.3 278.88M480.48 299.5L489.55 294.55M492.02 314.35L499.45 307.75M504.4 328.38L511.82 320.95M519.25 340.75L525.02 332.5M535.75 351.48L539.88 342.4M553.08 359.73L556.38 349.82M572.05 364.68L573.7 354.77M591.85 366.32V356.43M610.83 365.5L609.17 355.6M628.98 361.38L625.67 351.48M647.12 354.77L643 345.7M664.45 344.88L658.67 336.62M679.3 332.5L672.7 325.07M693.33 318.48L685.08 312.7M704.88 302.8L695.8 297.85M713.95 285.48L704.05 282.18M719.73 267.32L709.83 265.68M723.02 248.35H713.12M722.2 229.38L712.3 230.2M718.9 210.4L709 212.88M712.3 192.25L703.23 196.38M703.23 175.75L694.98 180.7M691.67 160.9L684.25 167.5M678.48 147.7L671.88 155.12M662.8 136.15L657.85 144.4M647.12 127.08L643 136.15M629.8 120.47L627.33 129.55" stroke-width="0.825" stroke-linecap="round" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M550.6 116.35L553.08 121.3M535.75 122.12L538.23 127.08M520.9 130.38L524.2 134.5M506.88 141.1L511 145.22M494.5 153.47L498.62 156.78M482.95 168.32L487.9 170.8M475.52 184.82L480.48 186.47M468.93 201.32L473.88 202.97M465.62 219.47L470.57 220.3M464.8 256.6L469.75 255.78M469.75 274.75L474.7 273.1M476.35 292.07L481.3 289.6M486.25 307.75L490.38 304.45M498.62 321.77L501.93 317.65M512.65 334.98L515.95 330.85M527.5 345.7L529.98 340.75M544.83 354.77L546.48 349.82M562.98 361.38L563.8 356.43M581.95 364.68V359.73M601.75 364.68L600.92 359.73M619.9 363.02L619.08 358.07M638.88 357.25L636.4 353.12M656.2 349L652.9 344.88M672.7 337.45L668.58 334.15M686.73 324.25L682.6 320.95M699.1 310.23L694.15 307.75M709 293.73L704.05 291.25M716.42 276.4L711.48 274.75M720.55 258.25L715.6 257.43M721.38 239.28H716.42M719.73 220.3L714.77 221.12M714.77 202.15L709.83 203.8M708.17 184.82L704.05 187.3M697.45 168.32L693.33 171.62M685.08 154.3L681.77 157.6M671.05 141.93L667.75 146.05M655.38 132.03L652.9 136.15M638.88 123.78L637.23 128.72" stroke-width="0.53625" stroke-linecap="round" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M586.08 135.32L593.5 128.72L600.92 135.32L593.5 141.93L586.08 135.32ZM586.08 348.18L593.5 341.57L600.92 348.18L593.5 354.77L586.08 348.18ZM482.12 234.32L489.55 241.75L482.12 249.18L475.52 241.75L482.12 234.32ZM704.88 234.32L711.48 241.75L704.88 249.18L697.45 241.75L704.88 234.32Z" fill="#281B30" stroke-width="0.9075" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M593.5 132.03V138.62M590.2 135.32H596.8M590.2 348.18H596.8M593.5 344.88V351.48M478.82 241.75H485.43M701.58 241.75H708.17" stroke-width="0.66" stroke="#A373AF"></path>
<path d="M501.93 173.28L506.88 161.72L511 169.97L520.9 166.68M664.45 166.68L675.17 169.97L680.12 161.72L685.9 173.28M507.7 312.7L514.3 320.12L511 325.07M665.27 321.77L672.7 314.35L678.48 317.65" stroke-width="0.7425" stroke="#E8BE82"></path>
<path d="M531.62 139.45L536.58 146.05M534.92 137.8L539.88 144.4M538.23 136.15L543.17 142.75M648.77 140.28L644.65 146.88M652.08 141.93L647.95 148.53M655.38 143.57L651.25 150.18M527.5 338.27L531.62 331.68M530.8 340.75L534.92 334.15M534.1 342.4L538.23 335.8" stroke-width="0.61875" stroke="#A373AF"></path>
<path d="M602.58 98.2C587.73 94.9 576.17 103.97 577 115.53C577.83 127.08 589.38 132.85 600.1 127.9C588.55 126.25 584.42 118.83 587.73 110.58C590.2 104.8 595.15 101.5 602.58 98.2Z" fill="#281B30" stroke-width="1.155" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M582.77 107.28C577.83 116.35 584.42 126.25 591.85 126.25M581.12 113.05L583.6 113.88M581.95 117.17H584.42M584.42 121.3L586.9 120.47" stroke-width="0.66" stroke-linecap="round" stroke="#A373AF"></path>
<path d="M556.38 99.85L558.85 107.28L565.45 109.75L558.85 112.22L556.38 119.65L553.9 112.22L547.3 109.75L553.9 107.28L556.38 99.85ZM629.8 100.67L631.45 106.45L637.23 108.92L631.45 110.58L629.8 117.17L628.15 110.58L622.38 108.92L628.15 106.45L629.8 100.67ZM654.55 113.88L656.2 118L660.33 119.65L656.2 121.3L654.55 126.25L652.9 121.3L648.77 119.65L652.9 118L654.55 113.88ZM531.62 114.7L532.45 118.83L536.58 120.47L532.45 122.12L531.62 126.25L529.98 122.12L526.67 120.47L529.98 118.83L531.62 114.7Z" fill="#E8BE82"></path>
<path d="M614.95 121.3V128.72M611.65 125.42H618.25M507.7 120.47V126.25M505.23 122.95H510.18" stroke-width="0.66" stroke="#E8BE82"></path>
<path d="M471.4 153.47C449.12 164.2 450.77 176.57 468.1 180.7C482.95 184.82 483.77 193.9 471.4 203.8C462.32 211.22 451.6 214.53 453.25 226.07C445 213.7 453.25 204.62 465.62 196.38C474.7 189.78 472.23 188.12 462.32 184.82C440.88 179.05 444.18 162.55 471.4 153.47Z" fill="#A373AF" fill-opacity="0.19" stroke-width="0.9075" stroke="#A373AF"></path>
<path d="M466.45 163.38C454.07 171.62 459.85 176.57 471.4 180.7C487.07 186.47 482.95 196.38 474.7 202.15M456.55 208.75C450.77 215.35 454.9 219.47 459.02 219.47" stroke-width="0.7425" stroke-linecap="round" stroke="#D0AFD5"></path>
<path d="M468.93 261.55C446.65 273.1 449.95 286.3 467.27 288.77C482.95 291.25 487.07 301.15 473.88 311.05C458.2 321.77 463.15 334.15 480.48 334.15C490.38 334.15 497.8 339.1 492.85 344.88C487.9 349.82 482.12 344.88 486.25 342.4M461.5 276.4C459.02 283 470.57 280.52 481.3 289.6C491.2 299.5 482.12 311.05 474.7 315.18C464.8 322.6 471.4 329.2 482.12 328.38" stroke-width="0.99" stroke-linecap="round" stroke="#A373AF"></path>
<path d="M456.55 268.98C448.3 284.65 454.07 289.6 463.98 292.07M471.4 318.48C468.1 323.43 472.23 325.9 477.18 325.9" stroke-width="0.61875" stroke="#D0AFD5"></path>
<path d="M709 141.1C728.8 146.88 733.75 160.07 720.55 169.15C710.65 175.75 703.23 176.57 707.35 184.82C694.15 176.57 701.58 168.32 713.95 163.38C727.98 156.78 721.38 148.53 709 141.1Z" fill="#A373AF" fill-opacity="0.17" stroke-width="0.9075" stroke="#A373AF"></path>
<path d="M720.55 151.82C728.8 161.72 710.65 165.03 705.7 171.62M702.4 177.4C702.4 182.35 708.17 186.47 713.95 186.47" stroke-width="0.70125" stroke-linecap="round" stroke="#D0AFD5"></path>
<path d="M725.5 256.6C739.52 267.32 732.92 278.88 720.55 282.18C705.7 286.3 701.58 293.73 713.12 301.98C726.33 310.23 729.62 316.82 721.38 323.43M727.15 264.02C731.27 273.93 714.77 273.93 706.52 283.82C696.62 296.2 712.3 305.27 717.25 310.23C721.38 314.35 718.08 317.65 713.95 316" stroke-width="0.99" stroke-linecap="round" stroke="#A373AF"></path>
<path d="M729.62 282.18C717.25 285.48 713.95 291.25 720.55 295.38M726.33 299.5C735.4 308.57 732.92 315.18 728.8 319.3" stroke-width="0.66" stroke="#D0AFD5"></path>
<path d="M451.6 225.25L471.4 215.35L487.07 228.55L482.95 250.82L463.15 259.9L449.12 245.05L451.6 225.25Z" fill="#281B30" stroke-width="1.0725" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M450.77 222.78L469.75 212.88L485.43 226.07L481.3 248.35L461.5 257.43L447.48 242.57L450.77 222.78Z" fill="#694474" stroke-width="0.99" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M450.77 222.78L461.5 233.5L447.48 242.57L450.77 222.78ZM469.75 212.88L476.35 235.97L485.43 226.07L469.75 212.88ZM461.5 257.43V233.5L481.3 248.35L461.5 257.43Z" fill="#422B4E" stroke-width="0.7425" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M450.77 222.78L463.22 229.2M481.3 248.35L476.35 235.97L463.22 229.2M463.22 229.2L469.75 212.88M463.22 229.2L461.5 233.5M476.35 235.97L461.5 233.5M476.35 235.97L461.5 257.43M461.5 233.5L447.48 242.57" stroke-width="0.825" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M452.43 229.38L450.77 237.62M454.9 232.68L453.25 238.45M465.62 247.53L474.7 242.57M467.27 250L476.35 245.05M475.52 221.12L478 227.72" stroke-width="0.5775" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M463.98 237.62L467.27 240.93L469.75 238.45" stroke-width="0.66" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M706.52 203.8L724.67 193.9L739.52 208.75L734.58 231.85L717.25 240.93L701.58 226.9L706.52 203.8Z" fill="#281B30" stroke-width="0.99" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M704.05 201.32L722.2 191.43L737.05 206.28L732.1 229.38L714.77 238.45L699.1 224.43L704.05 201.32Z" fill="#5C3969" stroke-width="1.0725" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M704.05 201.32L722.2 191.43L718.08 209.57L704.05 201.32ZM718.08 209.57L737.05 206.28L732.1 229.38L718.08 209.57Z" fill="#865894" stroke-width="0.7425" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M699.1 224.43L718.08 209.57L714.77 238.45L699.1 224.43Z" fill="#38233F" stroke-width="0.7425" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M732.1 229.38L699.1 224.43L704.05 201.32L718.08 209.57L732.1 229.38ZM732.1 229.38L714.77 238.45M722.2 191.43L737.05 206.28" stroke-width="0.7425" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M704.88 221.12L709 217.82M704.88 224.43L711.48 218.65M718.9 231.85L726.33 228.55M720.55 234.32L728.8 230.2" stroke-width="0.5775" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M723.02 214.53L726.33 217.82L723.02 221.12L720.55 217.82L723.02 214.53Z" stroke-width="0.66" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M504.4 355.6C514.3 368.8 531.62 371.27 539.88 363.85C531.62 367.15 523.38 363.85 520.9 360.55M506.05 359.73C509.35 371.27 520.08 376.23 530.8 375.4M541.52 373.75C550.6 370.45 558.02 372.1 564.62 377.05" stroke-width="0.825" stroke-linecap="round" stroke="#E8BE82"></path>
<path d="M494.5 349.82L496.15 355.6L501.1 357.25L496.15 358.9L494.5 364.68L492.85 358.9L487.9 357.25L492.85 355.6L494.5 349.82ZM573.7 374.57L575.35 378.7L579.48 380.35L575.35 382L573.7 386.12L572.05 382L567.92 380.35L572.05 378.7L573.7 374.57Z" fill="#E8BE82"></path>
<path d="M502.75 368.8L506.05 372.93M506.88 372.93L510.18 376.23M512.65 376.23L515.12 378.7M536.58 379.52L541.52 377.88M544 381.18L548.95 379.52" stroke-width="0.61875" stroke="#A373AF"></path>
<path d="M662.8 361.38L709 352.3L733.75 363.02V375.4L687.55 386.12L662.8 374.57C660.6 370.18 660.6 365.77 662.8 361.38Z" fill="#281B30" stroke-width="0.99" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M662.8 361.38L709 352.3L733.75 363.02L687.55 373.75L662.8 361.38Z" fill="#A373AF" stroke-width="0.825" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M688.38 376.23L730.45 366.32V372.93L688.38 382.82V376.23Z" fill="#65416C" stroke-width="0.7425" stroke="#E8BE82"></path>
<path d="M692.5 377.88L727.15 369.62M692.5 380.35L723.02 372.93M667.75 364.68C666.1 367.43 666.38 370.45 668.58 373.75M673.52 367.15C671.88 370.45 672.15 373.75 674.35 377.05" stroke-width="0.53625" stroke="#E8BE82"></path>
<path d="M672.7 361.38L708.17 355.6L723.02 362.2L688.38 369.62L672.7 361.38Z" stroke-width="0.70125" stroke="#38233F"></path>
<path d="M670.23 341.57L712.3 336.62L731.27 348.18L728.8 361.38L685.08 367.15L667.75 355.6C665.55 350.1 666.38 345.43 670.23 341.57Z" fill="#422B4E" stroke-width="0.99" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M670.23 341.57L712.3 336.62L731.27 348.18L687.55 354.77L670.23 341.57Z" fill="#765083" stroke-width="0.9075" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M688.38 357.25L727.98 351.48L726.33 358.9L687.55 363.85L688.38 357.25Z" fill="#B88BB6" stroke-width="0.70125" stroke="#E8BE82"></path>
<path d="M691.67 359.73L723.02 354.77M692.5 361.38L720.55 357.25" stroke-width="0.61875" stroke="#422B4E"></path>
<path d="M671.05 345.7C669.4 349.55 669.67 352.85 671.88 355.6M676 349L675.17 357.25M676.83 343.23L709.83 339.93L723.02 347.35L689.2 351.48L676.83 343.23Z" stroke-width="0.66" stroke="#E8BE82"></path>
<path d="M696.62 343.23L702.4 341.57L707.35 344.88L701.58 348.18L696.62 343.23Z" fill="#281B30" stroke-width="0.66" stroke="#E8BE82"></path>
<path d="M708.17 355.6L713.95 354.77L712.3 370.45L709 367.15L705.7 369.62L708.17 355.6Z" fill="#A373AF" stroke-width="0.61875" stroke="#E8BE82"></path>
<path d="M458.2 136.97L459.85 141.93L464.8 143.57L459.85 145.22L458.2 150.18L456.55 145.22L451.6 143.57L456.55 141.93L458.2 136.97ZM730.45 176.57L732.1 181.53L737.05 183.18L732.1 184.82L730.45 189.78L728.8 184.82L723.85 183.18L728.8 181.53L730.45 176.57ZM452.43 307.75L454.07 311.88L458.2 313.52L454.07 315.18L452.43 320.12L450.77 315.18L446.65 313.52L450.77 311.88L452.43 307.75ZM639.7 373.75L641.35 378.7L646.3 380.35L641.35 382L639.7 386.95L638.05 382L633.1 380.35L638.05 378.7L639.7 373.75Z" fill="#E8BE82"></path>
<path d="M478.82 136.15L482.95 132.03M481.3 139.45L486.25 134.5M484.6 141.1L488.73 137.8M701.58 125.42L706.52 128.72M700.75 129.55L704.88 132.85M734.58 245.88L737.88 248.35M732.1 250L736.23 253.3M652.08 374.57L657.02 371.27M653.73 377.88L659.5 373.75" stroke-width="0.66" stroke-linecap="round" stroke="#A373AF"></path>
<path d="M665.27 115.53V121.3M662.8 118H667.75M454.9 259.9V265.68M452.43 262.38H457.38M609.17 378.7V384.48M606.7 381.18H611.65" stroke-width="0.66" stroke="#E8BE82"></path>

</g>
<g clip-path="url(#clip6_2_7)">
<g filter="url(#filter2_d_2_7)">
<g clip-path="url(#clip7_2_7)">
<rect x="44" y="442" width="732" height="258" rx="7" fill="#E2BA83"></rect>
<rect x="44" y="442" width="732" height="258" rx="7" fill="url(#pattern2_2_7)" fill-opacity="0.95"></rect><rect x="44" y="442" width="732" height="258" rx="7" y="0.72" fill="url(#ini-q-tab)"></rect>
<path d="M46 452L53 445H161.12L168.12 444H322.16L331.16 446L505.16 445L518.16 446L651.56 444L765 446L774 454L773 509.08L774 513.08L772 620.02L774 625.02L773 688L765 696L636.92 697L628.92 698L468.56 695L458.56 697H300.2L290.2 695L146.48 697L54 696L47 689L48 627.76L46 621.76L47 527.14L46 521.14V452Z" stroke-width="1.05" stroke="#74492D" stroke-opacity="0.7"></path>
<path d="M51 476L54 460L62 452L84 451M52 468L61 455M737 451L757 453L767 463L768 480M759 454L767 468M53 660L55 678L66 690L86 691M55 674L63 687M736 691L760 687L767 679L768 663M764 679L754 689" stroke-width="0.8" stroke="#74492D" stroke-opacity="0.56"></path>



</g>
<rect x="44.5" y="442.5" width="731" height="257" rx="6.5" stroke="#7D4A33"></rect>
</g>
</g>
<g clip-path="url(#clip14_2_7)">
<mask id="path-230-inside-1_2_7" fill="white">
<path d="M44 997H776V1137H44V997Z"></path>
</mask>
<path d="M634 1072L662 1070L704 1072L752 1070L769 1071L765 1080L768 1091L763 1097H699L660 1099L633 1098L637 1087L634 1072Z" fill="#DDB581" stroke="#A7734C"></path><path d="M634 1072L662 1070L704 1072L752 1070L769 1071L765 1080L768 1091L763 1097H699L660 1099L633 1098L637 1087L634 1072Z" fill="url(#pattern2_2_7)" fill-opacity="0.75"></path><path d="M634 1072L662 1070L704 1072L752 1070L769 1071L765 1080L768 1091L763 1097H699L660 1099L633 1098L637 1087L634 1072Z" fill="url(#ini-q-tab)"></path>
<path opacity="0.55" d="M641 1075L691 1074L752 1075M642 1094L678 1093H754" stroke-width="0.65" stroke="#9C6149"></path>
<path d="M38 1020L45 1012L155.68 1013L162.68 1012L320.24 1011L329.24 1013L507.24 1012L520.24 1013L656.84 1011L773 1014L782 1021L781 1023.56L782 1027.56L780 1047.64L782 1052.64L781 1053L773 1061H641.88L633.88 1062L469.84 1060L459.84 1062H297.8L287.8 1060L140.72 1062L46 1060L39 1054L40 1049.32L38 1043.32L39 1027.48L38 1021.48V1020Z" fill="#DABA8F" stroke-width="1.5" stroke="#9B6E4B"></path><path d="M38 1020L45 1012L155.68 1013L162.68 1012L320.24 1011L329.24 1013L507.24 1012L520.24 1013L656.84 1011L773 1014L782 1021L781 1023.56L782 1027.56L780 1047.64L782 1052.64L781 1053L773 1061H641.88L633.88 1062L469.84 1060L459.84 1062H297.8L287.8 1060L140.72 1062L46 1060L39 1054L40 1049.32L38 1043.32L39 1027.48L38 1021.48V1020Z" fill="url(#pattern2_2_7)" fill-opacity="0.75"></path><path d="M38 1020L45 1012L155.68 1013L162.68 1012L320.24 1011L329.24 1013L507.24 1012L520.24 1013L656.84 1011L773 1014L782 1021L781 1023.56L782 1027.56L780 1047.64L782 1052.64L781 1053L773 1061H641.88L633.88 1062L469.84 1060L459.84 1062H297.8L287.8 1060L140.72 1062L46 1060L39 1054L40 1049.32L38 1043.32L39 1027.48L38 1021.48V1020Z" fill="url(#ini-q-tab)"></path>
<path opacity="0.65" d="M47 1025L53 1017L237.96 1016L462.36 1017H770M50 1054L335.2 1056L619.44 1057L767 1054" stroke-width="0.8" stroke="#975F45"></path>
<g clip-path="url(#clip15_2_7)">
<g clip-path="url(#clip16_2_7)">
<rect x="44.5" y="1019.5" width="35" height="35" rx="5.5" fill="#775072" fill-opacity="0.1"></rect>
<rect x="44.5" y="1019.5" width="35" height="35" rx="5.5" stroke="#9A6440"></rect>
<path d="M65.17 1044.13V1042.54C65.17 1041.7 64.83 1040.9 64.24 1040.3C63.65 1039.71 62.84 1039.38 62 1039.38H57.25C56.41 1039.38 55.6 1039.71 55.01 1040.3C54.42 1040.9 54.08 1041.7 54.08 1042.54V1044.13M69.92 1044.13V1042.54C69.94 1041.82 69.72 1041.12 69.28 1040.54C68.85 1039.97 68.24 1039.55 67.54 1039.38M66.75 1029.88C67.59 1029.88 68.4 1030.21 68.99 1030.8C69.58 1031.4 69.92 1032.2 69.92 1033.04C69.92 1033.88 69.58 1034.69 68.99 1035.28C68.4 1035.87 67.59 1036.21 66.75 1036.21M63.58 1033.04C63.58 1033.88 63.25 1034.69 62.66 1035.28C62.06 1035.87 61.26 1036.21 60.42 1036.21C59.58 1036.21 58.77 1035.87 58.18 1035.28C57.58 1034.69 57.25 1033.88 57.25 1033.04C57.25 1032.2 57.58 1031.4 58.18 1030.8C58.77 1030.21 59.58 1029.88 60.42 1029.88C61.26 1029.88 62.06 1030.21 62.66 1030.8C63.25 1031.4 63.58 1032.2 63.58 1033.04Z" stroke-width="1.1875" stroke-linecap="round" stroke-linejoin="round" stroke="#4B2558"></path>

</g>
<g clip-path="url(#clip17_2_7)">
<rect x="294.5" y="1019.5" width="35" height="35" rx="5.5" fill="#775072" fill-opacity="0.1"></rect>
<rect x="294.5" y="1019.5" width="35" height="35" rx="5.5" stroke="#9A6440"></rect>
<path d="M312 1032.25V1044.12M312 1044.12C314.38 1041.75 316.75 1041.75 319.92 1042.54V1030.67C317.54 1029.87 314.38 1029.87 312 1032.25C309.62 1029.87 306.46 1029.87 304.08 1030.67V1042.54C307.25 1041.75 309.62 1041.75 312 1044.12Z" stroke-width="1.1875" stroke-linecap="round" stroke-linejoin="round" stroke="#4B2558"></path>

</g>
<g clip-path="url(#clip18_2_7)">
<rect x="544.5" y="1019.5" width="35" height="35" rx="5.5" fill="#775072" fill-opacity="0.1"></rect>
<rect x="544.5" y="1019.5" width="35" height="35" rx="5.5" stroke="#9A6440"></rect>
<path d="M559.62 1041.75L554.88 1044.12V1031.46C554.88 1031.04 555.04 1030.64 555.34 1030.34C555.64 1030.04 556.04 1029.88 556.46 1029.88H558.83L559.62 1030.33M564.38 1033.04L569.12 1030.67V1041.75L564.38 1044.12L559.62 1041.75M559.62 1041.75V1030.33M564.38 1044.12V1033.04M564.38 1033.04L559.62 1030.33M559.62 1030.33V1029.88" stroke-width="1.1875" stroke-linecap="round" stroke-linejoin="round" stroke="#4B2558"></path>

</g>
</g>
<g clip-path="url(#clip19_2_7)">
<path d="M660 1078.17L661.17 1082.83L665.83 1084L661.17 1085.17L660 1089.83L658.83 1085.17L654.17 1084L658.83 1082.83L660 1078.17Z" stroke-width="0.875" stroke-linecap="round" stroke-linejoin="round" stroke="#4B2558"></path>
</g>


</g>
<path d="M44 997V998H776V997V996H44V997Z" fill="#604952" mask="url(#path-230-inside-1_2_7)"></path>
<circle opacity="0.42" cx="593.5" cy="247.8" r="199" fill="url(#paint1_radial_2_7)" class="ini-aura"></circle>
<g opacity="0.39">
<path opacity="0.48" d="M737.5 247.8C737.5 327.33 673.03 391.8 593.5 391.8C513.97 391.8 449.5 327.33 449.5 247.8C449.5 168.27 513.97 103.8 593.5 103.8C673.03 103.8 737.5 168.27 737.5 247.8Z" stroke="#E9C782"></path>
<use href="#ini-tab-c2" opacity="0.43" stroke="#E9C782"/>
<path opacity="0.46" d="M716.5 247.8C716.5 315.73 661.43 370.8 593.5 370.8C525.57 370.8 470.5 315.73 470.5 247.8C470.5 179.87 525.57 124.8 593.5 124.8C661.43 124.8 716.5 179.87 716.5 247.8Z" stroke="#E9C782"></path>
<path opacity="0.48" d="M436.5 247.8H459.5M727.5 247.8H750.5M593.5 91.8V113.8M593.5 381.8V403.8" stroke="#E9C782"></path>
<path opacity="0.87" d="M460 107L461.5 111.5L466 113L461.5 114.5L460 119L458.5 114.5L454 113L458.5 111.5L460 107Z" fill="#E9C782" class="ini-brilho b2"></path>
<path opacity="0.62" d="M716 363.65C716.91 363.65 717.65 362.91 717.65 362C717.65 361.09 716.91 360.35 716 360.35C715.09 360.35 714.35 361.09 714.35 362C714.35 362.91 715.09 363.65 716 363.65Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M432 218.9C432.5 218.9 432.9 218.5 432.9 218C432.9 217.5 432.5 217.1 432 217.1C431.5 217.1 431.1 217.5 431.1 218C431.1 218.5 431.5 218.9 432 218.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M489 384.9C489.5 384.9 489.9 384.5 489.9 384C489.9 383.5 489.5 383.1 489 383.1C488.5 383.1 488.1 383.5 488.1 384C488.1 384.5 488.5 384.9 489 384.9Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M688 151L689.5 155.5L694 157L689.5 158.5L688 163L686.5 158.5L682 157L686.5 155.5L688 151Z" fill="#E9C782" class="ini-brilho b3"></path>
<path opacity="0.62" d="M745 323.9C745.5 323.9 745.9 323.5 745.9 323C745.9 322.5 745.5 322.1 745 322.1C744.5 322.1 744.1 322.5 744.1 323C744.1 323.5 744.5 323.9 745 323.9Z" fill="#E9C782"></path>
<path opacity="0.62" d="M603 96.9C603.5 96.9 603.9 96.5 603.9 96C603.9 95.5 603.5 95.1 603 95.1C602.5 95.1 602.1 95.5 602.1 96C602.1 96.5 602.5 96.9 603 96.9Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M461 173L462.5 177.5L467 179L462.5 180.5L461 185L459.5 180.5L455 179L459.5 177.5L461 173Z" fill="#AF80FF" class="ini-brilho b0"></path>
<path opacity="0.62" d="M717 119.65C717.91 119.65 718.65 118.91 718.65 118C718.65 117.09 717.91 116.35 717 116.35C716.09 116.35 715.35 117.09 715.35 118C715.35 118.91 716.09 119.65 717 119.65Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M433 284.9C433.5 284.9 433.9 284.5 433.9 284C433.9 283.5 433.5 283.1 433 283.1C432.5 283.1 432.1 283.5 432.1 284C432.1 284.5 432.5 284.9 433 284.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M490 140.9C490.5 140.9 490.9 140.5 490.9 140C490.9 139.5 490.5 139.1 490 139.1C489.5 139.1 489.1 139.5 489.1 140C489.1 140.5 489.5 140.9 490 140.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M746 389.9C746.5 389.9 746.9 389.5 746.9 389C746.9 388.5 746.5 388.1 746 388.1C745.5 388.1 745.1 388.5 745.1 389C745.1 389.5 745.5 389.9 746 389.9Z" fill="#E9C782"></path>
<path opacity="0.87" d="M462 239L463.5 243.5L468 245L463.5 246.5L462 251L460.5 246.5L456 245L460.5 243.5L462 239Z" fill="#E9C782" class="ini-brilho b1"></path>
<path opacity="0.62" d="M519 101.9C519.5 101.9 519.9 101.5 519.9 101C519.9 100.5 519.5 100.1 519 100.1C518.5 100.1 518.1 100.5 518.1 101C518.1 101.5 518.5 101.9 519 101.9Z" fill="#E9C782"></path>
<path opacity="0.62" d="M718 185.65C718.91 185.65 719.65 184.91 719.65 184C719.65 183.09 718.91 182.35 718 182.35C717.09 182.35 716.35 183.09 716.35 184C716.35 184.91 717.09 185.65 718 185.65Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M434 350.9C434.5 350.9 434.9 350.5 434.9 350C434.9 349.5 434.5 349.1 434 349.1C433.5 349.1 433.1 349.5 433.1 350C433.1 350.5 433.5 350.9 434 350.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M633 124.65C633.91 124.65 634.65 123.91 634.65 123C634.65 122.09 633.91 121.35 633 121.35C632.09 121.35 631.35 122.09 631.35 123C631.35 123.91 632.09 124.65 633 124.65Z" fill="#E9C782"></path>
<path opacity="0.62" d="M548 373.65C548.91 373.65 549.65 372.91 549.65 372C549.65 371.09 548.91 370.35 548 370.35C547.09 370.35 546.35 371.09 546.35 372C546.35 372.91 547.09 373.65 548 373.65Z" fill="#AF80FF"></path>
<path d="M433.86 295.53L447.38 299.14L450.69 310.68L441.14 320.91L427.62 317.3L424.31 305.76L433.86 295.53Z" fill="#211337"></path>
<use href="#ini-tab-c3" opacity="0.72" stroke-width="0.96" stroke="#E9C782"/>
<path d="M755.64 174.87L763.72 184.83L759.96 195.17L747.36 197.61L739.28 187.65L743.04 177.31L755.64 174.87Z" fill="#211337"></path>
<use href="#ini-tab-c4" opacity="0.72" stroke-width="0.88" stroke="#E9C782"/>
</g>
<circle cx="593.5" cy="247.8" r="113.3" fill="url(#pattern10_2_7)" stroke="#E6B778" stroke-width="1.4"></circle>
<g filter="url(#filter6_d_2_7)">
<rect x="732" y="16" width="44" height="44" rx="8" fill="#603860"></rect>
<rect x="732" y="16" width="44" height="44" rx="8" fill="url(#pattern11_2_7)" fill-opacity="0.32"></rect>
<rect x="732.5" y="16.5" width="43" height="43" rx="7.5" stroke="#C99C68"></rect>
<path d="M752.65 27.35H755.51L756.01 29.37L757.69 30.12L759.46 29.12L761.47 31.13L760.46 32.9L761.14 34.58L763.15 35.08V37.94L761.14 38.44L760.46 40.12L761.47 41.88L759.46 43.9L757.69 42.89L756.01 43.56L755.51 45.58H752.65L752.15 43.56L750.47 42.89L748.7 43.9L746.69 41.88L747.7 40.12L747.02 38.44L745.01 37.94V35.08L747.02 34.58L747.7 32.9L746.69 31.13L748.7 29.12L750.47 30.12L752.15 29.37L752.65 27.35Z" stroke-width="1.386" stroke-linejoin="round" stroke="#EDC584"></path>
<path d="M757 36.5C757 38.16 755.66 39.5 754 39.5C752.34 39.5 751 38.16 751 36.5C751 34.84 752.34 33.5 754 33.5C755.66 33.5 757 34.84 757 36.5Z" stroke-width="1.65" stroke-linejoin="round" stroke="#EDC584"></path>
</g>
<g filter="url(#filter7_d_2_7)">
<rect x="44" y="716" width="732" height="257" rx="7" fill="#E2BA83"></rect>
<rect x="44" y="716" width="732" height="257" rx="7" fill="url(#pattern12_2_7)" fill-opacity="0.95"></rect><rect x="44" y="716" width="732" height="257" rx="7" y="0.72" fill="url(#ini-q-tab)"></rect>
<rect x="44.5" y="716.5" width="731" height="256" rx="6.5" stroke="#7D4A33"></rect>


</g>
<defs><radialGradient id="ini-q-tab" cx=".5" cy=".5" r=".72"><stop offset=".5" stop-color="#6B3A18" stop-opacity="0"/><stop offset="1" stop-color="#6B3A18" stop-opacity=".42"/></radialGradient><path id="ini-tab-c4" d="M759.96 195.17L763.72 184.83L755.64 174.87L743.04 177.31L739.28 187.65L747.36 197.61L759.96 195.17ZM755.64 174.87L750.72 180.1M763.72 184.83L750.72 180.1M763.72 184.83L754.24 192.24M759.96 195.17L754.24 192.24M747.36 197.61L754.24 192.24M747.36 197.61L745.24 187.63M744.95 186.26L744.17 187.08L747.36 197.61M743.04 177.31L750.72 180.1M743.04 177.31L744.95 186.26M750.72 180.1L744.95 186.26M744.95 186.26L745.24 187.63M744.17 187.08L745.24 187.63M745.24 187.63L754.24 192.24"/><path id="ini-tab-c3" d="M450.69 310.68L447.38 299.14L433.86 295.53L424.31 305.76L427.62 317.3L441.14 320.91L450.69 310.68ZM433.86 295.53L432.88 303.3M447.38 299.14L432.88 303.3M447.38 299.14L443.76 311.76M450.69 310.68L443.76 311.76M441.14 320.91L443.76 311.76M441.14 320.91L432.87 313.46M431.73 312.44L431.57 313.67L441.14 320.91M424.31 305.76L432.88 303.3M424.31 305.76L431.73 312.44M432.88 303.3L431.73 312.44M431.73 312.44L432.87 313.46M431.57 313.67L432.87 313.46M432.87 313.46L443.76 311.76"/><path id="ini-tab-c2" d="M728.5 246.78C728.5 247.12 728.5 247.46 728.5 247.8C728.5 248.14 728.5 248.48 728.5 248.81M728.37 241.74C728.34 241.06 728.3 240.39 728.26 239.72M727.87 234.69C727.81 234.02 727.74 233.35 727.66 232.68M727.01 227.67C726.91 227 726.8 226.34 726.7 225.68M725.78 220.71C725.65 220.05 725.51 219.39 725.36 218.73M724.19 213.83C724.02 213.17 723.85 212.52 723.67 211.87M722.24 207.03C722.03 206.39 721.82 205.75 721.61 205.11M719.92 200.35C719.69 199.72 719.45 199.09 719.2 198.46M717.27 193.8C717 193.18 716.72 192.57 716.44 191.96M714.27 187.4C713.97 186.8 713.66 186.2 713.35 185.6M710.94 181.16C710.6 180.58 710.27 180 709.92 179.42M707.28 175.11C706.92 174.55 706.55 173.98 706.18 173.42M703.32 169.26C702.92 168.72 702.53 168.17 702.13 167.63M699.05 163.63C698.63 163.1 698.21 162.58 697.78 162.06M694.5 158.22C694.05 157.72 693.6 157.22 693.15 156.72M689.67 153.06C689.2 152.58 688.72 152.1 688.24 151.63M684.58 148.15C684.08 147.7 683.58 147.25 683.08 146.8M679.24 143.52C678.72 143.09 678.2 142.67 677.67 142.25M673.67 139.17C673.13 138.77 672.58 138.38 672.04 137.98M667.88 135.12C667.32 134.75 666.75 134.38 666.19 134.02M661.88 131.38C661.3 131.03 660.72 130.7 660.13 130.36M655.7 127.95C655.1 127.64 654.5 127.33 653.9 127.03M649.35 124.86C648.73 124.58 648.12 124.3 647.5 124.03M642.84 122.1C642.21 121.85 641.58 121.61 640.95 121.38M636.19 119.69C635.55 119.48 634.91 119.27 634.27 119.06M629.43 117.63C628.78 117.45 628.13 117.28 627.47 117.11M622.57 115.94C621.91 115.79 621.25 115.65 620.59 115.52M615.63 114.6C614.96 114.5 614.29 114.39 613.63 114.29M608.62 113.64C607.95 113.56 607.28 113.49 606.61 113.43M601.58 113.04C600.91 113 600.24 112.96 599.56 112.93M594.51 112.8C594.18 112.8 593.84 112.8 593.5 112.8C593.16 112.8 592.82 112.8 592.49 112.8M587.44 112.93C586.76 112.96 586.09 113 585.42 113.04M580.39 113.43C579.72 113.49 579.05 113.56 578.38 113.64M573.37 114.29C572.71 114.39 572.04 114.5 571.38 114.6M566.41 115.52C565.75 115.65 565.09 115.79 564.43 115.94M559.53 117.11C558.87 117.28 558.22 117.45 557.57 117.63M552.73 119.06C552.09 119.27 551.45 119.48 550.81 119.69M546.05 121.38C545.42 121.61 544.79 121.85 544.16 122.1M539.5 124.03C538.88 124.3 538.27 124.58 537.65 124.86M533.1 127.03C532.5 127.33 531.9 127.64 531.3 127.95M526.87 130.36C526.28 130.7 525.7 131.03 525.12 131.38M520.81 134.02C520.25 134.38 519.68 134.75 519.12 135.12M514.96 137.98C514.42 138.38 513.87 138.77 513.33 139.17M509.33 142.25C508.8 142.67 508.28 143.09 507.76 143.52M503.92 146.8C503.42 147.25 502.92 147.7 502.42 148.15M498.76 151.63C498.28 152.1 497.8 152.58 497.33 153.06M493.85 156.72C493.4 157.22 492.95 157.72 492.5 158.22M489.22 162.06C488.79 162.58 488.37 163.1 487.95 163.63M484.87 167.63C484.47 168.17 484.07 168.72 483.68 169.26M480.82 173.42C480.45 173.98 480.08 174.55 479.72 175.11M477.08 179.42C476.73 180 476.4 180.58 476.06 181.16M473.65 185.6C473.34 186.2 473.04 186.8 472.73 187.4M470.56 191.96C470.28 192.57 470 193.18 469.73 193.8M467.8 198.46C467.55 199.09 467.31 199.72 467.07 200.35M465.39 205.11C465.18 205.75 464.97 206.39 464.76 207.03M463.33 211.87C463.15 212.52 462.98 213.17 462.81 213.83M461.64 218.73C461.49 219.39 461.35 220.05 461.22 220.71M460.3 225.67C460.19 226.34 460.09 227 459.99 227.67M459.34 232.68C459.26 233.35 459.19 234.02 459.13 234.69M458.74 239.72C458.7 240.39 458.66 241.06 458.63 241.74M458.5 246.78C458.5 247.12 458.5 247.46 458.5 247.8C458.5 248.14 458.5 248.48 458.5 248.81M458.63 253.86C458.66 254.54 458.7 255.21 458.74 255.88M459.13 260.91C459.19 261.58 459.26 262.25 459.34 262.92M459.99 267.93C460.09 268.6 460.19 269.26 460.3 269.93M461.22 274.89C461.35 275.55 461.49 276.21 461.64 276.87M462.81 281.77C462.98 282.43 463.15 283.08 463.33 283.73M464.76 288.57C464.97 289.21 465.18 289.85 465.39 290.49M467.07 295.25C467.31 295.88 467.55 296.51 467.8 297.14M469.73 301.8C470 302.42 470.28 303.03 470.56 303.64M472.73 308.2C473.04 308.8 473.34 309.4 473.65 310M476.06 314.44C476.4 315.02 476.73 315.6 477.08 316.18M479.72 320.49C480.08 321.05 480.45 321.62 480.82 322.18M483.68 326.34C484.07 326.88 484.47 327.43 484.87 327.97M487.95 331.97C488.37 332.5 488.79 333.02 489.22 333.54M492.5 337.38C492.95 337.88 493.4 338.38 493.85 338.88M497.33 342.54C497.8 343.02 498.28 343.5 498.76 343.97M502.42 347.45C502.92 347.9 503.42 348.35 503.92 348.8M507.76 352.08C508.28 352.51 508.8 352.93 509.33 353.35M513.33 356.43C513.87 356.83 514.42 357.23 514.96 357.62M519.12 360.48C519.68 360.85 520.25 361.22 520.81 361.58M525.12 364.22C525.7 364.57 526.28 364.9 526.87 365.24M531.3 367.65C531.9 367.96 532.5 368.26 533.1 368.57M537.65 370.74C538.27 371.02 538.88 371.3 539.5 371.57M544.16 373.5C544.79 373.75 545.42 373.99 546.05 374.23M550.81 375.91C551.45 376.12 552.09 376.33 552.73 376.54M557.57 377.97C558.22 378.14 558.87 378.32 559.53 378.49M564.43 379.66C565.09 379.81 565.75 379.95 566.41 380.08M571.37 381C572.04 381.11 572.71 381.21 573.37 381.31M578.38 381.96C579.05 382.04 579.72 382.11 580.39 382.17M585.42 382.56C586.09 382.6 586.76 382.64 587.44 382.67M592.49 382.8C592.82 382.8 593.16 382.8 593.5 382.8C593.84 382.8 594.18 382.8 594.51 382.8M599.56 382.67C600.24 382.64 600.91 382.6 601.58 382.56M606.61 382.17C607.28 382.11 607.95 382.04 608.62 381.96M613.63 381.31C614.29 381.21 614.96 381.11 615.62 381M620.59 380.08C621.25 379.95 621.91 379.81 622.57 379.66M627.47 378.49C628.13 378.32 628.78 378.14 629.43 377.97M634.27 376.54C634.91 376.33 635.55 376.12 636.19 375.91M640.95 374.23C641.58 373.99 642.21 373.75 642.84 373.5M647.5 371.57C648.12 371.3 648.73 371.02 649.35 370.74M653.9 368.57C654.5 368.26 655.1 367.96 655.7 367.65M660.13 365.24C660.72 364.9 661.3 364.57 661.88 364.22M666.19 361.58C666.75 361.22 667.32 360.85 667.88 360.48M672.04 357.62C672.58 357.23 673.13 356.83 673.67 356.43M677.67 353.35C678.2 352.93 678.72 352.51 679.24 352.08M683.08 348.8C683.58 348.35 684.08 347.9 684.58 347.45M688.24 343.97C688.72 343.5 689.2 343.02 689.67 342.54M693.15 338.88C693.6 338.38 694.05 337.88 694.5 337.38M697.78 333.54C698.21 333.02 698.63 332.5 699.05 331.97M702.13 327.97C702.53 327.43 702.92 326.88 703.32 326.34M706.18 322.18C706.55 321.62 706.92 321.05 707.28 320.49M709.92 316.18C710.27 315.6 710.6 315.02 710.94 314.44M713.35 310C713.66 309.4 713.97 308.8 714.27 308.2M716.44 303.64C716.72 303.03 717 302.42 717.27 301.8M719.2 297.14C719.45 296.51 719.69 295.88 719.92 295.25M721.61 290.49C721.82 289.85 722.03 289.21 722.24 288.57M723.67 283.73C723.85 283.08 724.02 282.43 724.19 281.77M725.36 276.87C725.51 276.21 725.65 275.55 725.78 274.89M726.7 269.93C726.8 269.26 726.91 268.6 727.01 267.93M727.66 262.92C727.74 262.25 727.81 261.58 727.87 260.91M728.26 255.88C728.3 255.21 728.34 254.54 728.37 253.86"/><path id="ini-tab-c1" d="M58.82 239.91C55.93 239.91 53.35 239.63 51.07 239.08C48.79 238.52 46.99 237.99 45.67 237.48C44.41 236.92 43.77 236.64 43.77 236.64L43.01 235.28C43.01 235.28 43.14 234.87 43.39 234.06C43.65 233.25 43.95 232.21 44.3 230.94C44.66 229.63 45.01 228.26 45.37 226.84C45.72 225.37 46 224 46.2 222.74L55.86 222.05C55.7 223.62 55.78 224.99 56.08 226.16C56.44 227.32 57.05 228.23 57.91 228.89C58.77 229.5 59.88 229.8 61.25 229.8C62.72 229.8 63.91 229.5 64.82 228.89C65.74 228.23 66.19 227.4 66.19 226.38C66.19 225.07 65.43 223.98 63.91 223.12C62.39 222.2 60.59 221.27 58.52 220.3C56.74 219.44 54.94 218.46 53.12 217.34C51.35 216.22 49.88 214.83 48.71 213.16C47.55 211.44 46.96 209.28 46.96 206.7C46.96 203.1 47.98 199.99 50 197.35C52.03 194.67 54.87 192.59 58.52 191.12C62.16 189.65 66.45 188.92 71.36 188.92C74.1 188.92 76.55 189.09 78.73 189.45C80.96 189.8 82.73 190.16 84.05 190.51C85.37 190.87 86.03 191.04 86.03 191.04L86.79 192.72C86.79 192.72 86.59 193.35 86.18 194.62C85.77 195.83 85.29 197.45 84.74 199.48C84.18 201.51 83.67 203.66 83.22 205.94L74.25 206.55L73.41 205.94C73.41 205.94 73.44 205.79 73.49 205.48C73.54 205.18 73.56 204.85 73.56 204.5C73.61 204.14 73.64 203.91 73.64 203.81C73.64 202.34 73.21 201.25 72.35 200.54C71.54 199.78 70.4 199.4 68.93 199.4C67.51 199.4 66.34 199.76 65.43 200.47C64.57 201.18 64.14 202.06 64.14 203.13C64.14 204.19 64.62 205.1 65.58 205.86C66.6 206.62 67.84 207.36 69.31 208.07C70.73 208.73 72.25 209.46 73.87 210.27C75.54 211.03 77.09 211.94 78.5 213.01C79.97 214.07 81.16 215.39 82.08 216.96C82.99 218.48 83.44 220.35 83.44 222.58C83.44 226.18 82.46 229.27 80.48 231.86C78.5 234.44 75.67 236.44 71.97 237.86C68.32 239.23 63.94 239.91 58.82 239.91ZM99.34 224.03L100.1 222.58C100.1 222.58 100.38 222.46 100.93 222.2C101.54 221.95 102.23 221.57 102.99 221.06C103.8 220.51 104.48 219.85 105.04 219.09C105.65 218.33 105.95 217.44 105.95 216.43C105.95 215.82 105.82 215.39 105.57 215.14C105.37 214.88 105.01 214.76 104.51 214.76C103.9 214.76 103.09 215.47 102.07 216.88C101.06 218.25 99.95 220.18 98.73 222.66C97.56 225.09 96.37 227.9 95.16 231.1L94.63 235.58C94.52 236.29 93.94 236.95 92.88 237.56C91.81 238.16 90.45 238.65 88.77 239C87.1 239.35 85.3 239.53 83.38 239.53L81.86 237.78C81.86 237.78 81.98 237.02 82.24 235.5C82.49 233.93 82.82 231.86 83.23 229.27C83.68 226.69 84.16 223.85 84.67 220.76C85.23 217.62 85.76 214.45 86.27 211.26C86.77 208.07 87.23 205.1 87.63 202.37C88.09 199.63 88.44 197.35 88.7 195.53C88.95 193.7 89.08 192.62 89.08 192.26C89.08 190.59 88.24 189.75 86.57 189.75H84.44L85.35 183.52C87.08 183.52 88.93 183.47 90.9 183.37C92.88 183.27 94.75 183.16 96.53 183.06C98.35 182.96 99.82 182.86 100.93 182.76C102.1 182.66 102.68 182.61 102.68 182.61L103.82 184.2C103.82 184.2 103.67 184.86 103.37 186.18C103.11 187.45 102.76 189.19 102.3 191.42C101.85 193.65 101.34 196.16 100.78 198.95C100.28 201.68 99.74 204.52 99.19 207.46C98.63 210.4 98.12 213.26 97.67 216.05L98.2 215.97C99.77 212.38 101.29 209.41 102.76 207.08C104.28 204.7 105.75 203.05 107.17 202.14C110.92 202.14 113.85 202.9 115.98 204.42C118.11 205.89 119.17 207.94 119.17 210.58C119.17 212.91 118.44 215.21 116.97 217.49C115.55 219.77 113.45 221.95 110.66 224.03C111.22 225.24 111.85 226.59 112.56 228.06C113.27 229.53 113.95 230.92 114.61 232.24C115.27 233.55 115.81 234.64 116.21 235.5C116.67 236.31 116.89 236.72 116.89 236.72L116.59 238.32L104.28 239.99L103.29 239.46L99.34 224.03ZM146.94 210.8C146.94 213.13 146.31 215.16 145.04 216.88C143.78 218.61 141.75 220.18 138.96 221.6C136.23 222.96 132.58 224.33 128.02 225.7C128.22 226.92 128.65 227.85 129.31 228.51C130.02 229.12 130.98 229.42 132.2 229.42C133.52 229.42 134.73 228.99 135.85 228.13C136.96 227.27 138.05 225.9 139.12 224.03L140.79 224.26L144.74 228.66C143.88 230.74 142.53 232.64 140.71 234.36C138.89 236.09 136.81 237.46 134.48 238.47C132.2 239.43 129.87 239.91 127.49 239.91C123.74 239.91 120.72 238.65 118.44 236.11C116.16 233.53 115.02 230.11 115.02 225.85C115.02 222.61 115.58 219.57 116.69 216.73C117.81 213.9 119.36 211.39 121.33 209.21C123.31 207.03 125.59 205.33 128.17 204.12C130.75 202.9 133.52 202.29 136.46 202.29C139.7 202.29 142.26 203.05 144.13 204.57C146 206.09 146.94 208.17 146.94 210.8ZM133.64 211.41C132.73 211.41 131.92 211.72 131.21 212.32C130.5 212.93 129.89 213.84 129.39 215.06C128.88 216.22 128.5 217.69 128.25 219.47C130.63 218.56 132.43 217.57 133.64 216.5C134.91 215.39 135.54 214.28 135.54 213.16C135.54 212 134.91 211.41 133.64 211.41ZM166.53 224.48L168.12 228.28C166.5 230.62 164.91 232.67 163.34 234.44C161.77 236.16 160.35 237.5 159.08 238.47C157.87 239.43 156.88 239.91 156.12 239.91C152.57 239.91 149.91 239.03 148.14 237.25C146.41 235.43 145.73 232.9 146.09 229.65L149.43 210.8L148.75 210.2H144.64L144.41 209.82L145.02 204.8L150.49 203.96C150.69 202.65 150.87 201.35 151.03 200.09C151.18 198.77 151.3 197.68 151.41 196.82C151.51 195.96 151.56 195.53 151.56 195.53L164.32 192.87L165.39 193.78C165.39 193.78 165.26 194.29 165.01 195.3C164.75 196.26 164.45 197.53 164.1 199.1C163.74 200.62 163.39 202.24 163.03 203.96H170.25L170.78 204.5L169.87 210.2L162.73 210.12L161.74 210.73L159.08 225.32C158.93 226.84 159.38 227.6 160.45 227.6C160.96 227.6 161.54 227.35 162.2 226.84C162.85 226.33 163.74 225.45 164.86 224.18L166.53 224.48ZM182.59 211.41C181.62 211.41 180.76 211.94 180 213.01C179.29 214.02 178.71 215.41 178.25 217.19C177.85 218.96 177.65 221.01 177.65 223.34C177.65 225.27 177.95 226.74 178.56 227.75C179.22 228.76 180.13 229.27 181.29 229.27C182.31 229.27 183.3 228.79 184.26 227.83C185.27 226.87 186.18 225.47 187 223.65L188.59 223.88L192.54 228.28C191.73 230.41 190.47 232.36 188.74 234.14C187.02 235.86 185.09 237.25 182.97 238.32C180.84 239.38 178.74 239.91 176.66 239.91C172.91 239.91 169.92 238.7 167.69 236.26C165.46 233.78 164.35 230.46 164.35 226.31C164.35 223.01 164.9 219.92 166.02 217.04C167.13 214.1 168.68 211.54 170.66 209.36C172.63 207.13 174.88 205.41 177.42 204.19C180 202.93 182.76 202.29 185.7 202.29C187.22 202.29 188.72 202.47 190.19 202.82C191.71 203.13 192.97 203.56 193.99 204.12L194.29 205.48L190.41 215.29L187.15 215.36C185.88 212.73 184.36 211.41 182.59 211.41ZM222.17 227.07C222.32 227.07 222.5 227.02 222.7 226.92C222.9 226.76 223.26 226.46 223.76 226C224.32 225.55 225.11 224.86 226.12 223.95L227.94 224.26L229.39 227.9C226.75 230.89 224.5 233.25 222.62 234.97C220.8 236.69 219.15 237.91 217.68 238.62C216.27 239.33 214.85 239.68 213.43 239.68C210.08 239.68 208.41 238.19 208.41 235.2C208.41 234.54 208.56 233.6 208.87 232.39C209.17 231.12 209.55 229.73 210.01 228.21C210.51 226.69 211 225.17 211.45 223.65C211.91 222.13 212.29 220.76 212.59 219.54C212.9 218.33 213.05 217.44 213.05 216.88C213.05 216.18 212.92 215.64 212.67 215.29C212.47 214.93 212.14 214.76 211.68 214.76C211.12 214.76 210.39 215.47 209.48 216.88C208.56 218.25 207.55 220.18 206.44 222.66C205.32 225.09 204.21 227.9 203.09 231.1L202.56 235.58C202.46 236.29 201.88 236.95 200.81 237.56C199.75 238.16 198.38 238.65 196.71 239C195.04 239.35 193.24 239.53 191.31 239.53L189.79 237.78C189.79 237.78 189.89 237.07 190.1 235.66C190.35 234.24 190.65 232.36 191.01 230.03C191.41 227.65 191.84 225.02 192.3 222.13C192.76 219.19 193.21 216.22 193.67 213.24C194.18 210.2 194.63 207.31 195.04 204.57C195.49 201.84 195.87 199.46 196.18 197.43C196.53 195.35 196.78 193.88 196.94 193.02C197.09 191.8 196.96 190.97 196.56 190.51C196.2 190 195.52 189.75 194.5 189.75H192.38L193.29 183.52C195.01 183.52 196.86 183.47 198.84 183.37C200.81 183.27 202.69 183.16 204.46 183.06C206.28 182.96 207.75 182.86 208.87 182.76C210.03 182.66 210.62 182.61 210.62 182.61L211.76 184.2C211.76 184.2 211.6 184.86 211.3 186.18C211.05 187.45 210.69 189.19 210.24 191.42C209.78 193.65 209.27 196.16 208.72 198.95C208.21 201.68 207.68 204.52 207.12 207.46C206.56 210.4 206.06 213.26 205.6 216.05L206.13 215.97C207.75 212.27 209.3 209.28 210.77 207C212.29 204.67 213.73 203.05 215.1 202.14C218.65 202.14 221.41 202.88 223.38 204.34C225.41 205.76 226.42 207.74 226.42 210.27C226.42 211.03 226.22 212.17 225.82 213.69C225.41 215.21 224.93 216.83 224.37 218.56C223.87 220.28 223.36 221.9 222.85 223.42C222.4 224.89 222.09 226.03 221.94 226.84L222.17 227.07ZM257.69 210.8C257.69 213.13 257.06 215.16 255.79 216.88C254.53 218.61 252.5 220.18 249.71 221.6C246.98 222.96 243.33 224.33 238.77 225.7C238.97 226.92 239.4 227.85 240.06 228.51C240.77 229.12 241.73 229.42 242.95 229.42C244.26 229.42 245.48 228.99 246.6 228.13C247.71 227.27 248.8 225.9 249.86 224.03L251.54 224.26L255.49 228.66C254.63 230.74 253.28 232.64 251.46 234.36C249.64 236.09 247.56 237.46 245.23 238.47C242.95 239.43 240.62 239.91 238.24 239.91C234.49 239.91 231.47 238.65 229.19 236.11C226.91 233.53 225.77 230.11 225.77 225.85C225.77 222.61 226.33 219.57 227.44 216.73C228.56 213.9 230.1 211.39 232.08 209.21C234.06 207.03 236.34 205.33 238.92 204.12C241.5 202.9 244.26 202.29 247.2 202.29C250.45 202.29 253 203.05 254.88 204.57C256.75 206.09 257.69 208.17 257.69 210.8ZM244.39 211.41C243.48 211.41 242.67 211.72 241.96 212.32C241.25 212.93 240.64 213.84 240.14 215.06C239.63 216.22 239.25 217.69 239 219.47C241.38 218.56 243.18 217.57 244.39 216.5C245.66 215.39 246.29 214.28 246.29 213.16C246.29 212 245.66 211.41 244.39 211.41ZM255.69 237.78C255.69 237.78 255.79 237.25 256 236.19C256.2 235.07 256.45 233.66 256.76 231.93C257.06 230.16 257.37 228.28 257.67 226.31C258.02 224.28 258.35 222.31 258.66 220.38C258.96 218.46 259.21 216.78 259.42 215.36C259.62 213.94 259.72 212.98 259.72 212.48C259.72 211.77 259.52 211.21 259.11 210.8C258.71 210.4 258.07 210.2 257.21 210.2H255.09L256 203.96C257.67 203.96 259.47 203.91 261.39 203.81C263.37 203.71 265.22 203.61 266.94 203.51C268.71 203.41 270.16 203.31 271.27 203.2C272.39 203.1 272.95 203.05 272.95 203.05L274.01 204.65C274.01 204.65 273.88 205.16 273.63 206.17C273.38 207.13 273.07 208.37 272.72 209.89C272.41 211.36 272.13 212.91 271.88 214.53L272.41 214.45C273.58 212.02 274.8 209.92 276.06 208.14C277.38 206.32 278.72 204.9 280.09 203.89C281.51 202.88 282.98 202.37 284.5 202.37C284.9 202.57 285.33 202.9 285.79 203.36C286.25 203.81 286.57 204.29 286.78 204.8C286.63 206.22 286.35 207.94 285.94 209.97C285.54 211.94 285.08 213.9 284.57 215.82C284.12 217.75 283.71 219.34 283.36 220.61C283 221.88 282.83 222.51 282.83 222.51H277.43C277.79 220.68 277.86 219.42 277.66 218.71C277.51 217.95 277.15 217.57 276.59 217.57C275.68 217.57 274.57 218.66 273.25 220.84C271.93 223.01 270.56 226.03 269.15 229.88L268.46 235.58C268.36 236.29 267.78 236.95 266.71 237.56C265.65 238.16 264.28 238.65 262.61 239C260.94 239.35 259.14 239.53 257.21 239.53L255.69 237.78Z"/>

<filter id="filter0_d_2_7" x="44" y="19" width="38" height="40" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"></feFlood>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"></feColorMatrix>
<feOffset dy="2"></feOffset>
<feColorMatrix type="matrix" values="0 0 0 0 0.0666667 0 0 0 0 0.0509804 0 0 0 0 0.0901961 0 0 0 0.75 0"></feColorMatrix>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_7"></feBlend>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_7" result="shape"></feBlend>
</filter>
<pattern id="pattern1_2_7" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image0_2_7" transform="translate(-0.423077) scale(0.00192308)"/>
</pattern>
<filter id="filter1_d_2_7" x="42.3086" y="181.928" width="245.133" height="61.7322" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"></feFlood>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"></feColorMatrix>
<feOffset dy="3"></feOffset>
<feColorMatrix type="matrix" values="0 0 0 0 0.0901961 0 0 0 0 0.0588235 0 0 0 0 0.12549 0 0 0 0.9 0"></feColorMatrix>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_7"></feBlend>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_7" result="shape"></feBlend>
</filter>
<filter id="filter2_d_2_7" x="43" y="442" width="734" height="263" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"></feFlood>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"></feColorMatrix>
<feOffset dy="4"></feOffset>
<feGaussianBlur stdDeviation="0.5"></feGaussianBlur>
<feColorMatrix type="matrix" values="0 0 0 0 0.0784314 0 0 0 0 0.0509804 0 0 0 0 0.0941176 0 0 0 0.75 0"></feColorMatrix>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_7"></feBlend>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_7" result="shape"></feBlend>
</filter>
<pattern id="pattern2_2_7" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image1_2_7" transform="matrix(0.00104167 0 0 0.00295543 0 -0.268411)"/>
</pattern>










<pattern id="pattern10_2_7" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image3_2_7" transform="scale(0.00195312)"/>
</pattern>
<filter id="filter6_d_2_7" x="732" y="16" width="44" height="46" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"></feFlood>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"></feColorMatrix>
<feOffset dy="2"></feOffset>
<feColorMatrix type="matrix" values="0 0 0 0 0.0666667 0 0 0 0 0.0509804 0 0 0 0 0.0901961 0 0 0 0.75 0"></feColorMatrix>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_7"></feBlend>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_7" result="shape"></feBlend>
</filter>
<pattern id="pattern11_2_7" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image0_2_7" transform="translate(-0.423077) scale(0.00192308)"/>
</pattern>
<filter id="filter7_d_2_7" x="43" y="716" width="734" height="262" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"></feFlood>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"></feColorMatrix>
<feOffset dy="4"></feOffset>
<feGaussianBlur stdDeviation="0.5"></feGaussianBlur>
<feColorMatrix type="matrix" values="0 0 0 0 0.0784314 0 0 0 0 0.0509804 0 0 0 0 0.0941176 0 0 0 0.75 0"></feColorMatrix>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_7"></feBlend>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_7" result="shape"></feBlend>
</filter>
<pattern id="pattern12_2_7" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image1_2_7" transform="matrix(0.00104167 0 0 0.00296693 0 -0.271401)"/>
</pattern>




<radialGradient id="paint0_radial_2_7" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(593.5 247.8) scale(199)">
<stop stop-color="#6A20D1" stop-opacity="0.56"></stop>
<stop offset="0.62" stop-color="#4E1F92" stop-opacity="0.39"></stop>
<stop offset="1" stop-color="#2A1244" stop-opacity="0"></stop>
</radialGradient>
<radialGradient id="paint1_radial_2_7" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(593.5 247.8) scale(199)">
<stop stop-color="#6A20D1" stop-opacity="0.56"></stop>
<stop offset="0.62" stop-color="#4E1F92" stop-opacity="0.39"></stop>
<stop offset="1" stop-color="#2A1244" stop-opacity="0"></stop>
</radialGradient>
<clipPath id="clip0_2_7">
<rect width="133" height="38" fill="white" transform="translate(44 19)"></rect>
</clipPath>

<clipPath id="clip2_2_7">
<rect width="350" height="211" fill="white" transform="translate(44 149)"></rect>
</clipPath>
<clipPath id="clip3_2_7">
<rect width="178" height="13" fill="white" transform="translate(44 149)"></rect>
</clipPath>
<clipPath id="clip4_2_7">
<rect width="13" height="13" fill="white" transform="translate(44 149)"></rect>
</clipPath>
<use href="#ini-tab-c1" id="stroke0_2_7"/>
<clipPath id="clip5_2_7">
<rect width="365" height="335" fill="white" transform="translate(411 87)"></rect>
</clipPath>
<clipPath id="clip6_2_7">
<rect width="732" height="560" fill="white" transform="translate(44 437)"></rect>
</clipPath>
<clipPath id="clip7_2_7">
<rect x="44" y="442" width="732" height="258" rx="7" fill="white"></rect>
</clipPath>






<clipPath id="clip14_2_7">
<path d="M44 997H776V1137H44V997Z" fill="white"></path>
</clipPath>
<clipPath id="clip15_2_7">
<rect width="732" height="36" fill="white" transform="translate(44 1019)"></rect>
</clipPath>
<clipPath id="clip16_2_7">
<rect width="232" height="36" fill="white" transform="translate(44 1019)"></rect>
</clipPath>
<clipPath id="clip17_2_7">
<rect width="232" height="36" fill="white" transform="translate(294 1019)"></rect>
</clipPath>
<clipPath id="clip18_2_7">
<rect width="232" height="36" fill="white" transform="translate(544 1019)"></rect>
</clipPath>
<clipPath id="clip19_2_7">
<rect width="14" height="14" fill="white" transform="translate(653 1077)"></rect>
</clipPath>






<image id="image0_2_7" width="960" height="520" preserveAspectRatio="none" href="inicio/fundo.webp"></image>
<image id="image1_2_7" width="960" height="520" preserveAspectRatio="none" href="inicio/papel.webp"></image>

<image id="image3_2_7" width="512" height="512" preserveAspectRatio="none" href="inicio/mascote.webp"></image>
</defs>
<g class="ini-txt"><text fill="#EDC584" font-family="Sk Alegreya" font-weight="700" font-size="10.87"><tspan x="659.3" y="42.78" textLength="57.33" lengthAdjust="spacing">RPG HUB</tspan></text><text fill="#EDC584" font-family="Sk Alegreya" font-weight="700" font-size="10.87"><tspan x="66.25" y="160.28" textLength="155.48" lengthAdjust="spacing">O PORTAL DA SUA MESA</tspan></text><text fill="#2D1930" font-family="Sk Caveat" font-weight="700" font-size="36.11"><tspan x="45.01" y="297.32">Seu hub de RPG</tspan></text><text fill="#FBE0AE" font-family="Sk Alegreya" font-weight="400" font-size="15.08"><tspan x="44.22" y="332.87">Organize sua campanha, reúna seu grupo e jogue sem</tspan><tspan x="44.22" y="353.18">limites.</tspan></text><text fill="#633051" font-family="Sk Alegreya" font-weight="700" font-size="9.94"><tspan x="67.21" y="474.25" textLength="87.12" lengthAdjust="spacing">01 / SISTEMAS</tspan></text><text fill="#2D1930" font-family="Sk Alegreya" font-weight="800" font-size="31.97"><tspan x="67.86" y="511.26">Escolha seu sistema</tspan></text><text fill="#2D1930" font-family="Sk Alegreya" font-weight="400" font-size="12.05"><tspan x="90.2" y="1033.6">Jogue com seus amigos em mesas</tspan><tspan x="90.2" y="1049.14">online.</tspan></text><text fill="#2D1930" font-family="Sk Alegreya" font-weight="400" font-size="12.06"><tspan x="340.84" y="1033.1">Acesse seus livros e fichas em um só</tspan><tspan x="339.84" y="1049.9">lugar.</tspan></text><text fill="#2D1930" font-family="Sk Alegreya" font-weight="400" font-size="12.08"><tspan x="590.08" y="1033.1">Tudo o que você precisa para sua</tspan><tspan x="590.08" y="1049.84">campanha.</tspan></text><text fill="#2D1930" font-family="Sk Caveat" font-weight="700" font-size="23.17"><tspan x="675.77" y="1093.09">Bora jogar?</tspan></text><text fill="#EDC584" font-family="Sk Alegreya" font-weight="700" font-size="8.95"><tspan x="44.23" y="1123.92" textLength="112.43" lengthAdjust="spacing">SKETCHER / RPG HUB</tspan></text><text fill="#633051" font-family="Sk Alegreya" font-weight="700" font-size="9.94"><tspan x="67.21" y="748.25" textLength="68.01" lengthAdjust="spacing">02 / CONTA</tspan></text><text fill="#2D1930" font-family="Sk Alegreya" font-weight="800" font-size="25.96"><tspan x="67.7" y="779.71">Bem-vindo ao Sketcher!</tspan></text><text fill="#EDC584" font-family="Sk Alegreya" font-weight="700" font-size="10.87"><tspan x="521.91" y="419.38" textLength="136.27" lengthAdjust="spacing">GUARDIÃO DO PORTAL</tspan></text><path d="M6.5 0L8 4.9L13 6.5L8 8L6.5 13L5 8L0 6.5L5 4.9Z" transform="translate(501.01 410.27) scale(0.7077)" fill="#EDC584"></path><path d="M6.5 0L8 4.9L13 6.5L8 8L6.5 13L5 8L0 6.5L5 4.9Z" transform="translate(670.12 410.27) scale(0.7077)" fill="#EDC584"></path><text fill="#EDC584" font-family="Sk Alegreya" font-weight="700" font-size="8.95"><tspan x="657.66" y="1122.42" textLength="117.47" lengthAdjust="spacing">FEITO PARA A SUA MESA</tspan></text><path d="M6.5 0L8 4.9L13 6.5L8 8L6.5 13L5 8L0 6.5L5 4.9Z" transform="translate(643.46 1115.82) scale(0.6308)" fill="#EDC584"></path></g></svg>`, moldura: `<svg class="ini-moldura" aria-hidden="true" focusable="false" viewBox="0 0 820 1159" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg"><path vector-effect="non-scaling-stroke" opacity="0.66" d="M14 23L21 14L139.36 16L146.36 15L314.48 13L323.48 15L513.48 14L526.48 15L672.68 13L797 17L806 23L805 306.62L806 310.62L804 795.53L806 800.53L805 1136L797 1144L656.76 1143L648.76 1144L473.68 1143L463.68 1145H290.6L280.6 1143L123.44 1145L22 1142L15 1137L16 829.64L14 823.64L15 386.21L14 380.21V23Z" stroke-width="1.15" stroke="#AF805D"></path><path vector-effect="non-scaling-stroke" opacity="0.44" d="M20 75L21 1079M799 77L800 1079M69 19L751 20M69 1140L750 1139" stroke-width="0.7" stroke="#A96B6B"></path></svg>` },
  cel: { W: 390, H: 1509, arte: `<svg class="ini-arte" aria-hidden="true" focusable="false" viewBox="0 0 390 1509" fill="none" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
<g clip-path="url(#clip0_2_12)">












<path opacity="0.72" d="M21 176C23.67 175.55 25 173.81 25 170.8C25.48 174.27 26.81 176 29 176C26.33 176.4 25 178.13 25 181.2C24.52 177.73 23.19 176 21 176Z" fill="#D8AA74" class="ini-brilho b0"></path>
<path opacity="0.72" d="M354 191C359.33 190.09 362 186.63 362 180.6C362.96 187.53 365.63 191 370 191C364.67 191.8 362 195.27 362 201.4C361.04 194.47 358.37 191 354 191Z" fill="#D8AA74" class="ini-brilho b1"></path>
<path opacity="0.72" d="M359 555C362.33 554.43 364 552.27 364 548.5C364.6 552.83 366.27 555 369 555C365.67 555.5 364 557.67 364 561.5C363.4 557.17 361.73 555 359 555Z" fill="#D8AA74" class="ini-brilho b2"></path>
<path opacity="0.72" d="M22 585C25.33 584.43 27 582.27 27 578.5C27.6 582.83 29.27 585 32 585C28.67 585.5 27 587.67 27 591.5C26.4 587.17 24.73 585 22 585Z" fill="#D8AA74" class="ini-brilho b3"></path>
<path opacity="0.72" d="M358 629C361.33 628.43 363 626.27 363 622.5C363.6 626.83 365.27 629 368 629C364.67 629.5 363 631.67 363 635.5C362.4 631.17 360.73 629 358 629Z" fill="#D8AA74" class="ini-brilho b0"></path>
<path opacity="0.72" d="M21 1205C24.33 1204.43 26 1202.27 26 1198.5C26.6 1202.83 28.27 1205 31 1205C27.67 1205.5 26 1207.67 26 1211.5C25.4 1207.17 23.73 1205 21 1205Z" fill="#D8AA74" class="ini-brilho b1"></path>
<circle cx="212.8" cy="1230.1" r="0.32" fill="#D4A57F" opacity="0.38"></circle>
<circle cx="332.4" cy="87.2" r="1" fill="#D4A57F" opacity="0.37"></circle>
<circle cx="44.8" cy="305.3" r="0.87" fill="#D4A57F" opacity="0.17"></circle>
<circle cx="318.3" cy="1188.4" r="0.37" fill="#D4A57F" opacity="0.32"></circle>
<circle cx="342.2" cy="952.5" r="0.68" fill="#D4A57F" opacity="0.43"></circle>
<circle cx="370.7" cy="1447.3" r="1.04" fill="#D4A57F" opacity="0.28"></circle>
<circle cx="96.6" cy="862.5" r="0.25" fill="#D4A57F" opacity="0.39"></circle>
<circle cx="104.3" cy="1139.2" r="0.98" fill="#D4A57F" opacity="0.44"></circle>
<circle cx="236.5" cy="289.5" r="0.44" fill="#D4A57F" opacity="0.49"></circle>
<circle cx="121" cy="1197.1" r="0.74" fill="#D4A57F" opacity="0.27"></circle>
<circle cx="118.5" cy="862" r="0.58" fill="#D4A57F" opacity="0.2"></circle>
<circle cx="326.4" cy="678.5" r="0.27" fill="#D4A57F" opacity="0.19"></circle>
<circle cx="323.9" cy="1012.7" r="0.31" fill="#D4A57F" opacity="0.31"></circle>
<circle cx="303.7" cy="561.2" r="1.03" fill="#D4A57F" opacity="0.15"></circle>
<circle cx="79.1" cy="510.4" r="0.91" fill="#D4A57F" opacity="0.39"></circle>
<circle cx="329.7" cy="1383.6" r="0.89" fill="#D4A57F" opacity="0.29"></circle>
<circle cx="273.6" cy="224.7" r="0.76" fill="#D4A57F" opacity="0.42"></circle>
<circle cx="199.9" cy="278.1" r="1.05" fill="#D4A57F" opacity="0.35"></circle>
<circle cx="39.8" cy="1283.2" r="0.64" fill="#D4A57F" opacity="0.14"></circle>
<circle cx="111.3" cy="1268.4" r="0.5" fill="#D4A57F" opacity="0.28"></circle>
<circle cx="345.9" cy="848.4" r="0.6" fill="#D4A57F" opacity="0.32"></circle>
<circle cx="63.3" cy="1380.1" r="1.02" fill="#D4A57F" opacity="0.14"></circle>
<circle cx="89" cy="1157.4" r="0.62" fill="#D4A57F" opacity="0.36"></circle>
<circle cx="253.4" cy="1111.2" r="0.46" fill="#D4A57F" opacity="0.37"></circle>
<circle cx="263.3" cy="1311" r="0.65" fill="#D4A57F" opacity="0.32"></circle>
<circle cx="345.5" cy="425.6" r="0.8" fill="#D4A57F" opacity="0.23"></circle>
<circle cx="274.8" cy="939.3" r="0.88" fill="#D4A57F" opacity="0.41"></circle>
<circle cx="87.1" cy="1074.2" r="0.25" fill="#D4A57F" opacity="0.36"></circle>
<circle cx="206.4" cy="485.5" r="0.62" fill="#D4A57F" opacity="0.48"></circle>
<circle cx="214.2" cy="1375.2" r="0.99" fill="#D4A57F" opacity="0.18"></circle>
<circle cx="185.6" cy="884.1" r="0.85" fill="#D4A57F" opacity="0.31"></circle>
<circle cx="104.1" cy="96.1" r="1.02" fill="#D4A57F" opacity="0.43"></circle>
<circle cx="39.4" cy="1244.5" r="1.04" fill="#D4A57F" opacity="0.25"></circle>
<circle cx="317.9" cy="1115.4" r="0.66" fill="#D4A57F" opacity="0.29"></circle>
<circle cx="299.1" cy="89" r="0.54" fill="#D4A57F" opacity="0.43"></circle>
<circle cx="120.2" cy="834.2" r="0.87" fill="#D4A57F" opacity="0.37"></circle>
<circle cx="306" cy="144.9" r="1.02" fill="#D4A57F" opacity="0.34"></circle>
<circle cx="242.6" cy="1333.8" r="1" fill="#D4A57F" opacity="0.17"></circle>
<circle cx="146.1" cy="1434" r="0.76" fill="#D4A57F" opacity="0.36"></circle>
<circle cx="271" cy="734.6" r="0.99" fill="#D4A57F" opacity="0.4"></circle>
<circle cx="38.8" cy="690.4" r="1.02" fill="#D4A57F" opacity="0.18"></circle>
<circle cx="214.4" cy="978.3" r="0.51" fill="#D4A57F" opacity="0.18"></circle>
<circle cx="368.4" cy="1266.8" r="0.85" fill="#D4A57F" opacity="0.45"></circle>
<circle cx="237.4" cy="1135.1" r="0.84" fill="#D4A57F" opacity="0.43"></circle>
<circle cx="232.8" cy="242.6" r="0.6" fill="#D4A57F" opacity="0.49"></circle>
<circle cx="326.1" cy="1197.7" r="0.32" fill="#D4A57F" opacity="0.41"></circle>
<circle cx="173.8" cy="1278.1" r="0.66" fill="#D4A57F" opacity="0.34"></circle>
<circle cx="241.6" cy="1110.1" r="0.99" fill="#D4A57F" opacity="0.44"></circle>
<circle cx="239.2" cy="509.1" r="0.38" fill="#D4A57F" opacity="0.38"></circle>
<circle cx="115.8" cy="574.1" r="0.28" fill="#D4A57F" opacity="0.29"></circle>
<circle cx="102.3" cy="960.7" r="0.77" fill="#D4A57F" opacity="0.45"></circle>
<circle cx="272.1" cy="1024.8" r="0.8" fill="#D4A57F" opacity="0.14"></circle>
<circle cx="177.2" cy="1389.6" r="0.57" fill="#D4A57F" opacity="0.31"></circle>
<circle cx="271.6" cy="1450.7" r="0.84" fill="#D4A57F" opacity="0.47"></circle>
<circle cx="189.6" cy="1162.9" r="0.27" fill="#D4A57F" opacity="0.19"></circle>
<circle cx="371.8" cy="541.6" r="0.42" fill="#D4A57F" opacity="0.48"></circle>
<circle cx="159.3" cy="368.8" r="0.45" fill="#D4A57F" opacity="0.27"></circle>
<circle cx="86.2" cy="1003.9" r="0.84" fill="#D4A57F" opacity="0.27"></circle>
<circle cx="254.5" cy="708.2" r="0.37" fill="#D4A57F" opacity="0.15"></circle>
<circle cx="217.7" cy="786.7" r="1.04" fill="#D4A57F" opacity="0.36"></circle>
<circle cx="225.1" cy="231.2" r="0.27" fill="#D4A57F" opacity="0.19"></circle>
<circle cx="223.5" cy="344.3" r="0.26" fill="#D4A57F" opacity="0.28"></circle>
<circle cx="186.6" cy="1336.3" r="0.46" fill="#D4A57F" opacity="0.32"></circle>
<circle cx="116" cy="970.1" r="0.89" fill="#D4A57F" opacity="0.32"></circle>
<circle cx="274.7" cy="132.8" r="0.73" fill="#D4A57F" opacity="0.31"></circle>
<circle cx="173.3" cy="1137" r="0.56" fill="#D4A57F" opacity="0.16"></circle>
<circle cx="234.1" cy="161.4" r="0.88" fill="#D4A57F" opacity="0.46"></circle>
<circle cx="228.4" cy="552.3" r="0.64" fill="#D4A57F" opacity="0.34"></circle>
<circle cx="356.7" cy="542.3" r="0.63" fill="#D4A57F" opacity="0.46"></circle>
<circle cx="309.6" cy="832.8" r="0.61" fill="#D4A57F" opacity="0.15"></circle>
<circle cx="229.5" cy="161" r="0.67" fill="#D4A57F" opacity="0.49"></circle>
<circle cx="151" cy="1411.3" r="0.24" fill="#D4A57F" opacity="0.28"></circle>
<circle cx="247.7" cy="1246.7" r="0.58" fill="#D4A57F" opacity="0.49"></circle>
<circle cx="53.9" cy="384.3" r="0.43" fill="#D4A57F" opacity="0.36"></circle>
<circle cx="230.6" cy="1247.8" r="0.38" fill="#D4A57F" opacity="0.17"></circle>
<circle cx="264.7" cy="301.3" r="0.88" fill="#D4A57F" opacity="0.22"></circle>
<circle cx="93.7" cy="745.2" r="0.7" fill="#D4A57F" opacity="0.24"></circle>
<circle cx="287" cy="864.3" r="0.57" fill="#D4A57F" opacity="0.41"></circle>
<circle cx="101.1" cy="1049.1" r="0.61" fill="#D4A57F" opacity="0.2"></circle>
<circle cx="252" cy="728.7" r="1.04" fill="#D4A57F" opacity="0.16"></circle>
<circle cx="343.9" cy="1189.8" r="0.89" fill="#D4A57F" opacity="0.35"></circle>
<circle cx="96.6" cy="85.6" r="0.67" fill="#D4A57F" opacity="0.19"></circle>
<circle cx="151.3" cy="1235.7" r="0.64" fill="#D4A57F" opacity="0.41"></circle>
<circle cx="93.3" cy="1249.1" r="0.97" fill="#D4A57F" opacity="0.36"></circle>
<circle cx="268.2" cy="844.1" r="0.25" fill="#D4A57F" opacity="0.41"></circle>
<g clip-path="url(#clip1_2_12)">
<g filter="url(#filter0_d_2_12)">
<rect x="22" y="17" width="38" height="38" rx="7" fill="#603860"></rect>
<rect x="22" y="17" width="38" height="38" rx="7" fill="url(#pattern1_2_12)" fill-opacity="0.32"></rect>
<rect x="22.5" y="17.5" width="37" height="37" rx="6.5" stroke="#C99C68"></rect>
<path d="M51 41V31L41 25L31 31V41L41 47L51 41ZM41 25L38.43 31M51 31H38.43M51 31L45.2 40.28M51 41L45.2 40.28M41 47L45.2 40.28M41 47L36.08 39.14M35.41 38.05L35 39L41 47M31 31H38.43M31 31L35.41 38.05M38.43 31L35.41 38.05M35.41 38.05L36.08 39.14M35 39L36.08 39.14M36.08 39.14L45.2 40.28" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round" stroke="#EDC584"></path>
</g>
<path d="M74.68 44.29C73.77 44.29 72.95 44.2 72.23 44.02C71.51 43.85 70.94 43.68 70.53 43.52C70.13 43.34 69.93 43.26 69.93 43.26L69.69 42.82C69.69 42.82 69.73 42.7 69.81 42.44C69.89 42.18 69.98 41.86 70.1 41.46C70.21 41.04 70.32 40.61 70.43 40.16C70.54 39.7 70.63 39.26 70.7 38.86L73.74 38.65C73.7 39.14 73.72 39.58 73.82 39.94C73.93 40.31 74.12 40.6 74.39 40.81C74.66 41 75.02 41.1 75.45 41.1C75.91 41.1 76.29 41 76.58 40.81C76.86 40.6 77.01 40.34 77.01 40.02C77.01 39.6 76.77 39.26 76.29 38.98C75.81 38.7 75.24 38.4 74.58 38.1C74.02 37.82 73.46 37.51 72.88 37.16C72.32 36.81 71.86 36.37 71.49 35.84C71.12 35.3 70.94 34.62 70.94 33.8C70.94 32.66 71.26 31.68 71.9 30.85C72.54 30 73.43 29.34 74.58 28.88C75.74 28.42 77.09 28.18 78.64 28.18C79.5 28.18 80.28 28.24 80.97 28.35C81.67 28.46 82.23 28.58 82.65 28.69C83.06 28.8 83.27 28.86 83.27 28.86L83.51 29.38C83.51 29.38 83.45 29.58 83.32 29.98C83.19 30.37 83.04 30.88 82.86 31.52C82.69 32.16 82.53 32.84 82.38 33.56L79.55 33.75L79.29 33.56C79.29 33.56 79.3 33.51 79.31 33.42C79.33 33.32 79.34 33.22 79.34 33.1C79.35 32.99 79.36 32.92 79.36 32.89C79.36 32.42 79.22 32.08 78.95 31.86C78.7 31.62 78.34 31.5 77.87 31.5C77.42 31.5 77.06 31.61 76.77 31.83C76.5 32.06 76.36 32.34 76.36 32.67C76.36 33.01 76.51 33.3 76.82 33.54C77.14 33.78 77.53 34.01 77.99 34.23C78.44 34.44 78.92 34.67 79.43 34.93C79.96 35.17 80.45 35.46 80.9 35.79C81.36 36.13 81.74 36.54 82.02 37.04C82.31 37.52 82.46 38.11 82.46 38.82C82.46 39.95 82.14 40.93 81.52 41.74C80.9 42.56 80 43.19 78.83 43.64C77.68 44.07 76.3 44.29 74.68 44.29ZM88.68 39.27L88.92 38.82C88.92 38.82 89 38.78 89.18 38.7C89.37 38.62 89.59 38.5 89.83 38.34C90.08 38.16 90.3 37.95 90.48 37.71C90.67 37.47 90.76 37.19 90.76 36.87C90.76 36.68 90.72 36.54 90.64 36.46C90.58 36.38 90.47 36.34 90.31 36.34C90.12 36.34 89.86 36.57 89.54 37.02C89.22 37.45 88.87 38.06 88.48 38.84C88.12 39.61 87.74 40.5 87.36 41.5L87.19 42.92C87.16 43.14 86.97 43.35 86.64 43.54C86.3 43.74 85.87 43.89 85.34 44C84.81 44.11 84.24 44.17 83.64 44.17L83.16 43.62C83.16 43.62 83.2 43.38 83.28 42.9C83.36 42.4 83.46 41.74 83.59 40.93C83.73 40.11 83.88 39.22 84.04 38.24C84.22 37.25 84.39 36.25 84.55 35.24C84.71 34.23 84.85 33.3 84.98 32.43C85.12 31.57 85.24 30.85 85.32 30.27C85.4 29.7 85.44 29.35 85.44 29.24C85.44 28.71 85.17 28.45 84.64 28.45H83.97L84.26 26.48C84.8 26.48 85.39 26.46 86.01 26.43C86.64 26.4 87.23 26.37 87.79 26.34C88.36 26.3 88.83 26.27 89.18 26.24C89.55 26.21 89.73 26.19 89.73 26.19L90.09 26.7C90.09 26.7 90.04 26.9 89.95 27.32C89.87 27.72 89.76 28.27 89.61 28.98C89.47 29.68 89.31 30.47 89.13 31.35C88.97 32.22 88.8 33.11 88.63 34.04C88.45 34.97 88.29 35.87 88.15 36.75L88.32 36.73C88.81 35.59 89.29 34.66 89.76 33.92C90.24 33.17 90.7 32.65 91.15 32.36C92.33 32.36 93.26 32.6 93.93 33.08C94.6 33.54 94.94 34.19 94.94 35.02C94.94 35.76 94.71 36.49 94.24 37.21C93.8 37.93 93.13 38.62 92.25 39.27C92.43 39.66 92.63 40.08 92.85 40.54C93.08 41.01 93.29 41.45 93.5 41.86C93.71 42.28 93.88 42.62 94 42.9C94.15 43.15 94.22 43.28 94.22 43.28L94.12 43.78L90.24 44.31L89.92 44.14L88.68 39.27ZM104.91 35.1C104.91 35.83 104.71 36.47 104.31 37.02C103.91 37.56 103.27 38.06 102.39 38.5C101.52 38.94 100.37 39.37 98.93 39.8C99 40.18 99.13 40.48 99.34 40.69C99.56 40.88 99.87 40.98 100.25 40.98C100.67 40.98 101.05 40.84 101.4 40.57C101.76 40.3 102.1 39.86 102.44 39.27L102.96 39.34L104.21 40.74C103.94 41.39 103.52 41.99 102.94 42.54C102.36 43.08 101.71 43.51 100.97 43.83C100.25 44.14 99.52 44.29 98.76 44.29C97.58 44.29 96.63 43.89 95.91 43.09C95.19 42.27 94.83 41.19 94.83 39.85C94.83 38.82 95 37.86 95.36 36.97C95.71 36.07 96.2 35.28 96.82 34.59C97.44 33.9 98.16 33.37 98.98 32.98C99.8 32.6 100.67 32.41 101.6 32.41C102.62 32.41 103.43 32.65 104.02 33.13C104.61 33.61 104.91 34.26 104.91 35.1ZM100.71 35.29C100.42 35.29 100.16 35.38 99.94 35.58C99.72 35.77 99.52 36.06 99.36 36.44C99.2 36.81 99.08 37.27 99 37.83C99.76 37.54 100.32 37.23 100.71 36.9C101.11 36.54 101.31 36.19 101.31 35.84C101.31 35.47 101.11 35.29 100.71 35.29ZM112.29 39.42L112.8 40.62C112.28 41.35 111.78 42 111.28 42.56C110.79 43.1 110.34 43.53 109.94 43.83C109.56 44.14 109.25 44.29 109 44.29C107.89 44.29 107.05 44.01 106.48 43.45C105.94 42.87 105.72 42.07 105.84 41.05L106.89 35.1L106.68 34.9H105.38L105.31 34.78L105.5 33.2L107.23 32.94C107.29 32.52 107.35 32.11 107.4 31.71C107.44 31.3 107.48 30.95 107.52 30.68C107.55 30.41 107.56 30.27 107.56 30.27L111.6 29.43L111.93 29.72C111.93 29.72 111.89 29.88 111.81 30.2C111.73 30.5 111.64 30.9 111.53 31.4C111.41 31.88 111.3 32.39 111.19 32.94H113.47L113.64 33.1L113.35 34.9L111.09 34.88L110.78 35.07L109.94 39.68C109.89 40.16 110.04 40.4 110.37 40.4C110.53 40.4 110.72 40.32 110.92 40.16C111.13 40 111.41 39.72 111.77 39.32L112.29 39.42ZM118.56 35.29C118.26 35.29 117.99 35.46 117.75 35.79C117.52 36.11 117.34 36.55 117.2 37.11C117.07 37.67 117 38.32 117 39.06C117 39.66 117.1 40.13 117.29 40.45C117.5 40.77 117.79 40.93 118.16 40.93C118.48 40.93 118.79 40.78 119.09 40.47C119.41 40.17 119.7 39.73 119.96 39.15L120.46 39.22L121.71 40.62C121.45 41.29 121.05 41.9 120.51 42.46C119.96 43.01 119.36 43.45 118.68 43.78C118.01 44.12 117.35 44.29 116.69 44.29C115.51 44.29 114.56 43.9 113.86 43.14C113.16 42.35 112.8 41.3 112.8 39.99C112.8 38.95 112.98 37.98 113.33 37.06C113.68 36.14 114.17 35.33 114.8 34.64C115.42 33.94 116.13 33.39 116.93 33.01C117.75 32.61 118.62 32.41 119.55 32.41C120.03 32.41 120.5 32.46 120.96 32.58C121.44 32.67 121.84 32.81 122.16 32.98L122.26 33.42L121.04 36.51L120 36.54C119.6 35.7 119.12 35.29 118.56 35.29ZM132.26 40.23C132.31 40.23 132.37 40.22 132.43 40.18C132.5 40.14 132.61 40.04 132.77 39.9C132.94 39.75 133.19 39.54 133.51 39.25L134.09 39.34L134.54 40.5C133.71 41.44 133 42.18 132.41 42.73C131.83 43.27 131.31 43.66 130.85 43.88C130.4 44.1 129.95 44.22 129.5 44.22C128.45 44.22 127.92 43.74 127.92 42.8C127.92 42.59 127.97 42.3 128.06 41.91C128.16 41.51 128.28 41.07 128.42 40.59C128.58 40.11 128.74 39.63 128.88 39.15C129.02 38.67 129.14 38.24 129.24 37.86C129.34 37.47 129.38 37.19 129.38 37.02C129.38 36.79 129.34 36.62 129.26 36.51C129.2 36.4 129.1 36.34 128.95 36.34C128.78 36.34 128.54 36.57 128.26 37.02C127.97 37.45 127.65 38.06 127.3 38.84C126.94 39.61 126.59 40.5 126.24 41.5L126.07 42.92C126.04 43.14 125.86 43.35 125.52 43.54C125.18 43.74 124.75 43.89 124.22 44C123.7 44.11 123.13 44.17 122.52 44.17L122.04 43.62C122.04 43.62 122.07 43.39 122.14 42.94C122.22 42.5 122.31 41.9 122.42 41.17C122.55 40.42 122.69 39.58 122.83 38.67C122.98 37.74 123.12 36.81 123.26 35.86C123.42 34.9 123.57 33.99 123.7 33.13C123.84 32.26 123.96 31.51 124.06 30.87C124.17 30.22 124.25 29.75 124.3 29.48C124.34 29.1 124.3 28.83 124.18 28.69C124.06 28.53 123.85 28.45 123.53 28.45H122.86L123.14 26.48C123.69 26.48 124.27 26.46 124.9 26.43C125.52 26.4 126.11 26.37 126.67 26.34C127.25 26.3 127.71 26.27 128.06 26.24C128.43 26.21 128.62 26.19 128.62 26.19L128.98 26.7C128.98 26.7 128.93 26.9 128.83 27.32C128.75 27.72 128.64 28.27 128.5 28.98C128.35 29.68 128.19 30.47 128.02 31.35C127.86 32.22 127.69 33.11 127.51 34.04C127.34 34.97 127.18 35.87 127.03 36.75L127.2 36.73C127.71 35.56 128.2 34.62 128.66 33.9C129.14 33.16 129.6 32.65 130.03 32.36C131.15 32.36 132.02 32.59 132.65 33.06C133.29 33.5 133.61 34.13 133.61 34.93C133.61 35.17 133.54 35.53 133.42 36.01C133.29 36.49 133.14 37 132.96 37.54C132.8 38.09 132.64 38.6 132.48 39.08C132.34 39.54 132.24 39.9 132.19 40.16L132.26 40.23ZM144.68 35.1C144.68 35.83 144.48 36.47 144.08 37.02C143.68 37.56 143.04 38.06 142.16 38.5C141.3 38.94 140.15 39.37 138.71 39.8C138.77 40.18 138.91 40.48 139.11 40.69C139.34 40.88 139.64 40.98 140.03 40.98C140.44 40.98 140.83 40.84 141.18 40.57C141.53 40.3 141.87 39.86 142.21 39.27L142.74 39.34L143.99 40.74C143.71 41.39 143.29 41.99 142.71 42.54C142.14 43.08 141.48 43.51 140.75 43.83C140.03 44.14 139.29 44.29 138.54 44.29C137.35 44.29 136.4 43.89 135.68 43.09C134.96 42.27 134.6 41.19 134.6 39.85C134.6 38.82 134.78 37.86 135.13 36.97C135.48 36.07 135.97 35.28 136.59 34.59C137.22 33.9 137.94 33.37 138.75 32.98C139.57 32.6 140.44 32.41 141.37 32.41C142.39 32.41 143.2 32.65 143.79 33.13C144.39 33.61 144.68 34.26 144.68 35.1ZM140.48 35.29C140.19 35.29 139.94 35.38 139.71 35.58C139.49 35.77 139.3 36.06 139.14 36.44C138.98 36.81 138.86 37.27 138.78 37.83C139.53 37.54 140.1 37.23 140.48 36.9C140.88 36.54 141.08 36.19 141.08 35.84C141.08 35.47 140.88 35.29 140.48 35.29ZM145.25 43.62C145.25 43.62 145.28 43.45 145.35 43.11C145.41 42.76 145.49 42.31 145.59 41.77C145.68 41.21 145.78 40.62 145.88 39.99C145.99 39.35 146.09 38.73 146.19 38.12C146.28 37.51 146.36 36.98 146.43 36.54C146.49 36.09 146.52 35.78 146.52 35.62C146.52 35.4 146.46 35.22 146.33 35.1C146.2 34.97 146 34.9 145.73 34.9H145.06L145.35 32.94C145.88 32.94 146.44 32.92 147.05 32.89C147.68 32.86 148.26 32.82 148.8 32.79C149.36 32.76 149.82 32.73 150.17 32.7C150.52 32.66 150.7 32.65 150.7 32.65L151.03 33.15C151.03 33.15 151 33.31 150.91 33.63C150.84 33.94 150.74 34.33 150.63 34.81C150.53 35.27 150.44 35.76 150.36 36.27L150.53 36.25C150.9 35.48 151.28 34.82 151.68 34.26C152.1 33.68 152.52 33.23 152.96 32.91C153.4 32.59 153.87 32.43 154.35 32.43C154.47 32.5 154.61 32.6 154.75 32.74C154.9 32.89 155 33.04 155.07 33.2C155.02 33.65 154.93 34.19 154.8 34.83C154.68 35.46 154.53 36.07 154.37 36.68C154.23 37.29 154.1 37.79 153.99 38.19C153.88 38.59 153.82 38.79 153.82 38.79H152.12C152.23 38.22 152.25 37.82 152.19 37.59C152.14 37.35 152.03 37.23 151.85 37.23C151.56 37.23 151.21 37.58 150.79 38.26C150.38 38.95 149.95 39.9 149.5 41.12L149.28 42.92C149.25 43.14 149.07 43.35 148.73 43.54C148.4 43.74 147.96 43.89 147.44 44C146.91 44.11 146.34 44.17 145.73 44.17L145.25 43.62Z" fill="#FBE0AE"></path>
</g>
<g clip-path="url(#clip2_2_12)">
<path d="M14 214L42 212L75 213L230 210L258 213L250 221L255 242L259 247L219 248L179 246L37 251L14 249L20 241L13 222L14 214Z" fill="#DDB17C" stroke-width="1.5" stroke="#805035"></path><path d="M14 214L42 212L75 213L230 210L258 213L250 221L255 242L259 247L219 248L179 246L37 251L14 249L20 241L13 222L14 214Z" fill="url(#pattern2_2_12)" fill-opacity="0.75"></path><path d="M14 214L42 212L75 213L230 210L258 213L250 221L255 242L259 247L219 248L179 246L37 251L14 249L20 241L13 222L14 214Z" fill="url(#ini-q-cel)"></path>
<path d="M24 218L60 216L222 214L246 217M27 244L208 242L247 243" stroke-width="0.8" stroke="#925B42" stroke-opacity="0.68"></path>
<path opacity="0.8" d="M236 229C239.33 228.43 241 226.27 241 222.5C241.6 226.83 243.27 229 246 229C242.67 229.5 241 231.67 241 235.5C240.4 231.17 238.73 229 236 229Z" fill="#64405A"></path>
<g clip-path="url(#clip3_2_12)">
<g clip-path="url(#clip4_2_12)">
<path d="M28.5 103L30 107.9L35 109.5L30 111L28.5 116L27 111L22 109.5L27 108L28.5 103Z" fill="#E9C782"></path>
</g>

</g>
<g filter="url(#filter1_d_2_12)">
<use xlink:href="#stroke0_2_12" fill="#FBE0AE"/>
<mask id="stroke1_2_12" maskUnits="userSpaceOnUse" x="20" y="134" width="220" height="54" fill="black">
<rect fill="white" x="20" y="134" width="220" height="54"></rect>
<use xlink:href="#stroke0_2_12"/>
</mask>
<use href="#ini-cel-c1" stroke-width="1.3" stroke="#51313B" stroke-opacity="0.72" mask="url(#stroke1_2_12)"/>
</g>


</g>
<g clip-path="url(#clip5_2_12)">
<circle opacity="0.42" cx="195" cy="439.52" r="187" fill="url(#paint0_radial_2_12)" class="ini-aura"></circle>
<g opacity="0.28" clip-path="url(#clip6_2_12)">
<path opacity="0.48" d="M327 439.52C327 512.42 267.9 571.52 195 571.52C122.1 571.52 63 512.42 63 439.52C63 366.62 122.1 307.52 195 307.52C267.9 307.52 327 366.62 327 439.52Z" stroke="#E9C782"></path>
<path opacity="0.43" d="M318 438.53C318 438.86 318 439.19 318 439.52C318 439.85 318 440.18 318 440.51M317.86 433.61C317.83 432.95 317.79 432.29 317.75 431.63M317.34 426.73C317.27 426.07 317.2 425.41 317.12 424.76M316.44 419.88C316.34 419.23 316.23 418.58 316.11 417.93M315.16 413.1C315.01 412.46 314.87 411.82 314.72 411.18M313.49 406.4C313.31 405.77 313.13 405.14 312.95 404.51M311.45 399.81C311.24 399.19 311.02 398.57 310.8 397.95M309.04 393.35C308.79 392.74 308.54 392.13 308.29 391.53M306.27 387.03C305.99 386.44 305.7 385.84 305.41 385.25M303.15 380.88C302.83 380.3 302.51 379.72 302.19 379.15M299.68 374.91C299.34 374.35 298.99 373.79 298.63 373.24M295.89 369.14C295.51 368.61 295.13 368.07 294.75 367.54M291.78 363.6C291.38 363.08 290.96 362.57 290.55 362.06M287.37 358.3C286.94 357.8 286.5 357.31 286.06 356.83M282.67 353.25C282.21 352.78 281.74 352.31 281.27 351.85M277.69 348.46C277.21 348.02 276.72 347.58 276.22 347.15M272.46 343.97C271.95 343.56 271.44 343.14 270.92 342.74M266.98 339.77C266.45 339.39 265.91 339.01 265.38 338.63M261.28 335.89C260.73 335.53 260.17 335.18 259.61 334.84M255.37 332.33C254.8 332 254.22 331.69 253.64 331.37M249.27 329.11C248.68 328.82 248.09 328.53 247.49 328.25M242.99 326.23C242.39 325.98 241.78 325.73 241.17 325.48M236.57 323.72C235.95 323.5 235.33 323.28 234.71 323.07M230.01 321.57C229.38 321.39 228.75 321.21 228.12 321.03M223.34 319.8C222.7 319.65 222.06 319.5 221.42 319.36M216.59 318.41C215.94 318.29 215.29 318.18 214.64 318.08M209.76 317.4C209.11 317.32 208.45 317.25 207.79 317.18M202.89 316.77C202.23 316.73 201.57 316.69 200.91 316.66M195.99 316.52C195.66 316.52 195.33 316.52 195 316.52C194.67 316.52 194.34 316.52 194.01 316.52M189.09 316.66C188.43 316.69 187.77 316.73 187.11 316.77M182.21 317.18C181.55 317.25 180.89 317.32 180.24 317.4M175.36 318.08C174.71 318.18 174.06 318.29 173.41 318.41M168.58 319.36C167.94 319.5 167.3 319.65 166.66 319.8M161.88 321.03C161.25 321.21 160.62 321.39 159.99 321.57M155.29 323.07C154.67 323.28 154.05 323.5 153.43 323.72M148.83 325.48C148.22 325.73 147.61 325.98 147.01 326.23M142.51 328.25C141.91 328.53 141.32 328.82 140.73 329.11M136.36 331.37C135.78 331.69 135.2 332 134.63 332.33M130.39 334.84C129.83 335.18 129.27 335.53 128.72 335.89M124.62 338.63C124.09 339.01 123.55 339.39 123.02 339.77M119.08 342.74C118.56 343.14 118.05 343.56 117.54 343.97M113.78 347.15C113.28 347.58 112.79 348.02 112.31 348.46M108.73 351.85C108.26 352.31 107.79 352.78 107.33 353.25M103.94 356.83C103.5 357.31 103.06 357.8 102.63 358.3M99.45 362.06C99.03 362.57 98.62 363.08 98.22 363.6M95.25 367.54C94.87 368.07 94.49 368.61 94.11 369.14M91.37 373.24C91.01 373.79 90.66 374.35 90.32 374.91M87.81 379.15C87.49 379.72 87.17 380.3 86.85 380.88M84.59 385.25C84.3 385.84 84.01 386.44 83.73 387.03M81.71 391.53C81.46 392.13 81.21 392.74 80.96 393.35M79.2 397.95C78.98 398.57 78.76 399.19 78.55 399.81M77.05 404.51C76.87 405.14 76.69 405.77 76.51 406.4M75.28 411.18C75.13 411.82 74.98 412.46 74.84 413.1M73.89 417.93C73.77 418.58 73.66 419.23 73.56 419.88M72.88 424.76C72.8 425.41 72.73 426.07 72.66 426.73M72.25 431.63C72.21 432.29 72.17 432.95 72.14 433.61M72 438.53C72 438.86 72 439.19 72 439.52C72 439.85 72 440.18 72 440.51M72.14 445.44C72.17 446.09 72.21 446.75 72.25 447.41M72.66 452.31C72.73 452.97 72.8 453.63 72.88 454.28M73.56 459.16C73.66 459.81 73.77 460.46 73.89 461.11M74.84 465.94C74.98 466.58 75.13 467.22 75.28 467.86M76.51 472.64C76.69 473.27 76.87 473.9 77.05 474.53M78.55 479.23C78.76 479.85 78.98 480.47 79.2 481.09M80.96 485.69C81.21 486.3 81.46 486.91 81.71 487.51M83.73 492.01C84.01 492.61 84.3 493.2 84.59 493.79M86.85 498.16C87.17 498.74 87.49 499.32 87.81 499.89M90.32 504.13C90.66 504.69 91.01 505.25 91.37 505.8M94.11 509.89C94.49 510.43 94.87 510.97 95.25 511.5M98.22 515.44C98.62 515.96 99.03 516.47 99.45 516.98M102.63 520.74C103.06 521.24 103.5 521.73 103.94 522.21M107.33 525.79C107.79 526.26 108.26 526.73 108.73 527.19M112.31 530.58C112.79 531.02 113.28 531.46 113.78 531.89M117.54 535.07C118.05 535.49 118.56 535.9 119.08 536.3M123.02 539.27C123.55 539.65 124.09 540.03 124.62 540.41M128.72 543.15C129.27 543.51 129.83 543.86 130.39 544.2M134.63 546.71C135.2 547.03 135.78 547.35 136.36 547.67M140.73 549.93C141.32 550.22 141.91 550.51 142.51 550.79M147.01 552.81C147.61 553.06 148.22 553.31 148.83 553.56M153.43 555.32C154.05 555.54 154.67 555.76 155.29 555.97M159.99 557.47C160.62 557.65 161.25 557.83 161.88 558.01M166.66 559.24C167.3 559.39 167.94 559.53 168.58 559.68M173.41 560.63C174.06 560.75 174.71 560.86 175.36 560.96M180.24 561.64C180.89 561.72 181.55 561.79 182.21 561.86M187.11 562.27C187.77 562.31 188.43 562.35 189.09 562.38M194.01 562.52C194.34 562.52 194.67 562.52 195 562.52C195.33 562.52 195.66 562.52 195.99 562.52M200.91 562.38C201.57 562.35 202.23 562.31 202.89 562.27M207.79 561.86C208.45 561.79 209.11 561.72 209.76 561.64M214.64 560.96C215.29 560.86 215.94 560.75 216.59 560.63M221.42 559.68C222.06 559.53 222.7 559.39 223.34 559.24M228.12 558.01C228.75 557.83 229.38 557.65 230.01 557.47M234.71 555.97C235.33 555.76 235.95 555.54 236.57 555.32M241.17 553.56C241.78 553.31 242.39 553.06 242.99 552.81M247.49 550.79C248.09 550.51 248.68 550.22 249.27 549.93M253.64 547.67C254.22 547.35 254.8 547.03 255.37 546.71M259.61 544.2C260.17 543.86 260.73 543.51 261.28 543.15M265.38 540.41C265.91 540.03 266.45 539.65 266.98 539.27M270.92 536.3C271.44 535.9 271.95 535.49 272.46 535.07M276.22 531.89C276.72 531.46 277.21 531.02 277.69 530.58M281.27 527.19C281.74 526.73 282.21 526.26 282.67 525.79M286.06 522.21C286.5 521.73 286.94 521.24 287.37 520.74M290.55 516.98C290.96 516.47 291.38 515.96 291.78 515.44M294.75 511.5C295.13 510.97 295.51 510.43 295.89 509.89M298.63 505.8C298.99 505.25 299.34 504.69 299.68 504.13M302.19 499.89C302.51 499.32 302.83 498.74 303.15 498.16M305.41 493.79C305.7 493.2 305.99 492.61 306.27 492.01M308.29 487.51C308.54 486.91 308.79 486.3 309.04 485.69M310.8 481.09C311.02 480.47 311.24 479.85 311.45 479.23M312.95 474.53C313.13 473.9 313.31 473.27 313.49 472.64M314.72 467.86C314.87 467.22 315.01 466.58 315.16 465.94M316.11 461.11C316.23 460.46 316.34 459.81 316.44 459.16M317.12 454.28C317.2 453.63 317.27 452.97 317.34 452.31M317.75 447.41C317.79 446.75 317.83 446.09 317.86 445.44" stroke="#E9C782"></path>
<path opacity="0.46" d="M306 439.52C306 500.82 256.3 550.52 195 550.52C133.7 550.52 84 500.82 84 439.52C84 378.22 133.7 328.52 195 328.52C256.3 328.52 306 378.22 306 439.52Z" stroke="#E9C782"></path>
<path opacity="0.48" d="M50 439.52H73M317 439.52H340M195 295.52V317.52M195 561.52V583.52" stroke="#E9C782"></path>
<path opacity="0.87" d="M71 328L72.5 332.5L77 334L72.5 335.5L71 340L69.5 335.5L65 334L69.5 332.5L71 328Z" fill="#E9C782" class="ini-brilho b2"></path>
<path opacity="0.62" d="M346 335.65C346.91 335.65 347.65 334.91 347.65 334C347.65 333.09 346.91 332.35 346 332.35C345.09 332.35 344.35 333.09 344.35 334C344.35 334.91 345.09 335.65 346 335.65Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M299 335.65C299.91 335.65 300.65 334.91 300.65 334C300.65 333.09 299.91 332.35 299 332.35C298.09 332.35 297.35 333.09 297.35 334C297.35 334.91 298.09 335.65 299 335.65Z" fill="#E9C782"></path>
<path opacity="0.87" d="M53 494L54.5 498.5L59 500L54.5 501.5L53 506L51.5 501.5L47 500L51.5 498.5L53 494Z" fill="#E9C782" class="ini-brilho b3"></path>
<path opacity="0.62" d="M252 335.65C252.91 335.65 253.65 334.91 253.65 334C253.65 333.09 252.91 332.35 252 332.35C251.09 332.35 250.35 333.09 250.35 334C250.35 334.91 251.09 335.65 252 335.65Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M328 500.9C328.5 500.9 328.9 500.5 328.9 500C328.9 499.5 328.5 499.1 328 499.1C327.5 499.1 327.1 499.5 327.1 500C327.1 500.5 327.5 500.9 328 500.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M82 417.9C82.5 417.9 82.9 417.5 82.9 417C82.9 416.5 82.5 416.1 82 416.1C81.5 416.1 81.1 416.5 81.1 417C81.1 417.5 81.5 417.9 82 417.9Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M35 411L36.5 415.5L41 417L36.5 418.5L35 423L33.5 418.5L29 417L33.5 415.5L35 411Z" fill="#E9C782" class="ini-brilho b0"></path>
<path opacity="0.62" d="M111 335.65C111.91 335.65 112.65 334.91 112.65 334C112.65 333.09 111.91 332.35 111 332.35C110.09 332.35 109.35 333.09 109.35 334C109.35 334.91 110.09 335.65 111 335.65Z" fill="#E9C782"></path>
<path opacity="0.62" d="M310 417.9C310.5 417.9 310.9 417.5 310.9 417C310.9 416.5 310.5 416.1 310 416.1C309.5 416.1 309.1 416.5 309.1 417C309.1 417.5 309.5 417.9 310 417.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M64 335.65C64.91 335.65 65.65 334.91 65.65 334C65.65 333.09 64.91 332.35 64 332.35C63.09 332.35 62.35 333.09 62.35 334C62.35 334.91 63.09 335.65 64 335.65Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M339 328L340.5 332.5L345 334L340.5 335.5L339 340L337.5 335.5L333 334L337.5 332.5L339 328Z" fill="#E9C782" class="ini-brilho b1"></path>
<path opacity="0.62" d="M93 500.9C93.5 500.9 93.9 500.5 93.9 500C93.9 499.5 93.5 499.1 93 499.1C92.5 499.1 92.1 499.5 92.1 500C92.1 500.5 92.5 500.9 93 500.9Z" fill="#E9C782"></path>
<path opacity="0.62" d="M292 335.65C292.91 335.65 293.65 334.91 293.65 334C293.65 333.09 292.91 332.35 292 332.35C291.09 332.35 290.35 333.09 290.35 334C290.35 334.91 291.09 335.65 292 335.65Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M46 500.9C46.5 500.9 46.9 500.5 46.9 500C46.9 499.5 46.5 499.1 46 499.1C45.5 499.1 45.1 499.5 45.1 500C45.1 500.5 45.5 500.9 46 500.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M245 335.65C245.91 335.65 246.65 334.91 246.65 334C246.65 333.09 245.91 332.35 245 332.35C244.09 332.35 243.35 333.09 243.35 334C243.35 334.91 244.09 335.65 245 335.65Z" fill="#E9C782"></path>
<path opacity="0.87" d="M321 494L322.5 498.5L327 500L322.5 501.5L321 506L319.5 501.5L315 500L319.5 498.5L321 494Z" fill="#E9C782" class="ini-brilho b2"></path>
<path d="M47.36 480.89L60.88 484.5L64.19 496.04L54.64 506.27L41.12 502.65L37.81 491.12L47.36 480.89Z" fill="#211337"></path>
<path opacity="0.72" d="M64.19 496.04L60.88 484.5L47.36 480.89L37.81 491.12L41.12 502.65L54.64 506.27L64.19 496.04ZM47.36 480.89L46.38 488.66M60.88 484.5L46.38 488.66M60.88 484.5L57.26 497.12M64.19 496.04L57.26 497.12M54.64 506.27L57.26 497.12M54.64 506.27L46.37 498.82M45.23 497.8L45.07 499.02L54.64 506.27M37.81 491.12L46.38 488.66M37.81 491.12L45.23 497.8M46.38 488.66L45.23 497.8M45.23 497.8L46.37 498.82M45.07 499.02L46.37 498.82M46.37 498.82L57.26 497.12" stroke-width="0.96" stroke="#E9C782"></path>
<path d="M345.14 373.07L353.22 383.03L349.45 393.37L336.86 395.81L328.78 385.85L332.54 375.51L345.14 373.07Z" fill="#211337"></path>
<path opacity="0.72" d="M349.45 393.37L353.22 383.03L345.14 373.07L332.54 375.51L328.78 385.85L336.86 395.81L349.45 393.37ZM345.14 373.07L340.22 378.3M353.22 383.03L340.22 378.3M353.22 383.03L343.74 390.44M349.45 393.37L343.74 390.44M336.86 395.81L343.74 390.44M336.86 395.81L334.74 385.83M334.45 384.46L333.67 385.28L336.86 395.81M332.54 375.51L340.22 378.3M332.54 375.51L334.45 384.46M340.22 378.3L334.45 384.46M334.45 384.46L334.74 385.83M333.67 385.28L334.74 385.83M334.74 385.83L343.74 390.44" stroke-width="0.88" stroke="#E9C782"></path>
</g>
<path d="M186.91 314.85C244.25 309.7 297.17 350.86 311.87 405.25C327.3 466.25 292.02 527.26 235.43 548.58C175.16 570.62 111.21 539.75 85.48 485.37C59.76 431.71 79.61 364.09 129.59 331.01C144.28 321.46 161.93 316.31 175.16 315.58" stroke-width="1.1025" stroke-linecap="round" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M172.95 320.73C117.83 330.28 79.61 375.85 78.87 430.98C75.93 492.71 122.97 543.43 183.24 550.04C244.25 555.92 297.9 512.56 310.39 454.5C321.42 400.11 286.88 342.04 236.9 325.87C224.4 321.46 216.31 319.99 210.44 319.99" stroke-width="0.62475" stroke-linecap="round" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M167.81 330.28C114.89 343.51 86.96 383.94 88.43 434.65C86.96 491.25 132.53 537.55 189.12 540.49C244.25 543.43 290.55 501.54 301.57 450.82C312.6 395.69 277.32 346.45 228.81 331.01" stroke-width="0.8085" stroke-linecap="round" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M180.3 331.75C131.06 337.63 95.77 376.58 94.3 427.3M94.3 442.74C98.71 494.19 138.41 530.93 186.18 534.61M202.35 534.61C253.06 530.93 291.29 491.25 296.43 442M296.43 425.1C292.75 378.06 256.74 338.37 211.91 332.49" stroke-width="0.5145" stroke-linecap="round" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M164.87 319.25L167.07 328.07M150.16 323.67L153.1 331.75M136.94 330.28L141.34 339.1M123.7 339.1L128.85 346.45M111.21 349.39L117.83 356M100.92 361.15L108.27 367.03M92.1 375.12L100.19 379.52M86.22 390.55L95.04 393.49M81.81 405.99L90.63 408.19M78.87 422.89L87.69 423.62M78.87 439.8L87.69 439.06M81.81 455.96L90.63 453.76M86.96 471.4L95.04 467.73M94.31 486.1L102.39 481.69M104.59 499.33L111.21 493.45M115.62 511.82L122.23 505.21M128.85 522.85L134 515.5M143.55 532.4L147.22 524.32M158.99 539.75L161.93 530.93M175.89 544.16L177.36 535.35M193.53 545.63V536.82M210.44 544.9L208.97 536.08M226.6 541.23L223.66 532.4M242.78 535.35L239.1 527.26M258.21 526.52L253.06 519.17M271.44 515.5L265.56 508.88M283.94 503L276.58 497.86M294.23 489.04L286.14 484.63M302.31 473.61L293.49 470.67M307.45 457.44L298.63 455.96M310.39 440.53H301.57M309.66 423.62L300.84 424.36M306.72 406.72L297.9 408.93M300.84 390.55L292.75 394.23M292.75 375.85L285.4 380.26M282.46 362.62L275.85 368.5M270.7 350.86L264.82 357.48M256.74 340.57L252.33 347.92M242.78 332.49L239.1 340.57M227.34 326.61L225.13 334.69" stroke-width="0.735" stroke-linecap="round" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M156.78 322.93L158.99 327.34M143.55 328.07L145.75 332.49M130.32 335.43L133.26 339.1M117.83 344.98L121.5 348.65M106.8 356L110.47 358.94M96.51 369.24L100.92 371.44M89.9 383.94L94.31 385.4M84.02 398.63L88.43 400.11M81.08 414.81L85.49 415.54M80.34 447.88L84.75 447.14M84.75 464.05L89.16 462.58M90.63 479.49L95.04 477.28M99.45 493.45L103.12 490.51M110.47 505.94L113.42 502.27M122.97 517.71L125.91 514.03M136.2 527.26L138.41 522.85M151.63 535.35L153.1 530.93M167.81 541.23L168.54 536.82M184.71 544.16V539.75M202.35 544.16L201.62 539.75M218.52 542.7L217.78 538.28M235.43 537.55L233.22 533.88M250.86 530.2L247.92 526.52M265.56 519.91L261.88 516.97M278.06 508.15L274.38 505.21M289.08 495.65L284.67 493.45M297.9 480.95L293.49 478.75M304.51 465.52L300.11 464.05M308.19 449.35L303.78 448.62M308.93 432.44H304.51M307.45 415.54L303.05 416.27M303.05 399.37L298.63 400.84M297.17 383.94L293.49 386.14M287.61 369.24L283.94 372.18M276.58 356.74L273.64 359.68M264.09 345.71L261.15 349.39M250.12 336.89L247.92 340.57M235.43 329.55L233.96 333.95" stroke-width="0.47775" stroke-linecap="round" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M188.38 339.83L195 333.95L201.62 339.83L195 345.71L188.38 339.83ZM188.38 529.47L195 523.59L201.62 529.47L195 535.35L188.38 529.47ZM95.78 428.04L102.39 434.65L95.78 441.26L89.89 434.65L95.78 428.04ZM294.23 428.04L300.11 434.65L294.23 441.26L287.61 434.65L294.23 428.04Z" fill="#281B30" stroke-width="0.8085" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M195 336.89V342.77M192.06 339.83H197.94M192.06 529.47H197.94M195 526.52V532.4M92.83 434.65H98.72M291.29 434.65H297.17" stroke-width="0.588" stroke="#A373AF"></path>
<path d="M113.42 373.64L117.83 363.36L121.5 370.7L130.32 367.76M258.21 367.76L267.76 370.7L272.18 363.36L277.32 373.64M118.56 497.86L124.44 504.48L121.5 508.88M258.94 505.94L265.56 499.33L270.7 502.27" stroke-width="0.6615" stroke="#E8BE82"></path>
<path d="M139.88 343.51L144.28 349.39M142.81 342.04L147.22 347.92M145.75 340.57L150.16 346.45M244.25 344.25L240.57 350.12M247.19 345.71L243.51 351.6M250.12 347.19L246.45 353.06M136.2 520.64L139.88 514.76M139.14 522.85L142.81 516.97M142.08 524.32L145.75 518.44" stroke-width="0.55125" stroke="#A373AF"></path>
<path d="M203.09 306.76C189.85 303.82 179.56 311.9 180.3 322.19C181.03 332.49 191.32 337.63 200.88 333.22C190.59 331.75 186.91 325.13 189.85 317.79C192.06 312.64 196.47 309.7 203.09 306.76Z" fill="#281B30" stroke-width="1.029" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M185.44 314.85C181.03 322.93 186.91 331.75 193.53 331.75M183.97 319.99L186.18 320.73M184.71 323.67H186.91M186.91 327.34L189.12 326.61" stroke-width="0.588" stroke-linecap="round" stroke="#A373AF"></path>
<path d="M161.93 308.23L164.13 314.85L170.01 317.05L164.13 319.25L161.93 325.87L159.72 319.25L153.84 317.05L159.72 314.85L161.93 308.23ZM227.34 308.96L228.81 314.11L233.96 316.31L228.81 317.79L227.34 323.67L225.87 317.79L220.72 316.31L225.87 314.11L227.34 308.96ZM249.39 320.73L250.86 324.4L254.53 325.87L250.86 327.34L249.39 331.75L247.92 327.34L244.25 325.87L247.92 324.4L249.39 320.73ZM139.88 321.46L140.61 325.13L144.28 326.61L140.61 328.07L139.88 331.75L138.41 328.07L135.47 326.61L138.41 325.13L139.88 321.46Z" fill="#E8BE82"></path>
<path d="M214.11 327.34V333.95M211.17 331.01H217.05M118.56 326.61V331.75M116.36 328.81H120.77" stroke-width="0.588" stroke="#E8BE82"></path>
<path d="M86.22 356C66.38 365.56 67.84 376.58 83.28 380.26C96.51 383.94 97.25 392.02 86.22 400.84C78.14 407.45 68.58 410.39 70.05 420.69C62.7 409.66 70.05 401.57 81.08 394.23C89.16 388.35 86.95 386.88 78.14 383.94C59.02 378.79 61.97 364.09 86.22 356Z" fill="#A373AF" fill-opacity="0.19" stroke-width="0.8085" stroke="#A373AF"></path>
<path d="M81.81 364.82C70.79 372.18 75.93 376.58 86.22 380.26C100.19 385.4 96.51 394.23 89.16 399.37M72.99 405.25C67.85 411.13 71.52 414.81 75.2 414.81" stroke-width="0.6615" stroke-linecap="round" stroke="#D0AFD5"></path>
<path d="M84.01 452.29C64.17 462.58 67.11 474.34 82.54 476.55C96.51 478.75 100.19 487.57 88.42 496.39C74.46 505.94 78.87 516.97 94.3 516.97C103.12 516.97 109.74 521.38 105.33 526.52C100.92 530.93 95.77 526.52 99.45 524.32M77.4 465.52C75.19 471.4 85.48 469.19 95.04 477.28C103.86 486.1 95.77 496.39 89.16 500.06C80.34 506.68 86.22 512.56 95.77 511.82" stroke-width="0.882" stroke-linecap="round" stroke="#A373AF"></path>
<path d="M72.99 458.9C65.64 472.87 70.79 477.28 79.61 479.49M86.22 503C83.28 507.42 86.96 509.62 91.37 509.62" stroke-width="0.55125" stroke="#D0AFD5"></path>
<path d="M297.9 344.98C315.54 350.12 319.95 361.88 308.19 369.97C299.37 375.85 292.75 376.58 296.43 383.94C284.67 376.58 291.29 369.24 302.31 364.82C314.81 358.94 308.93 351.6 297.9 344.98Z" fill="#A373AF" fill-opacity="0.17" stroke-width="0.8085" stroke="#A373AF"></path>
<path d="M308.19 354.54C315.54 363.36 299.37 366.3 294.96 372.18M292.02 377.32C292.02 381.73 297.17 385.4 302.31 385.4" stroke-width="0.62475" stroke-linecap="round" stroke="#D0AFD5"></path>
<path d="M312.6 447.88C325.1 457.44 319.21 467.73 308.19 470.67C294.96 474.34 291.29 480.95 301.57 488.31C313.33 495.65 316.27 501.54 308.93 507.42M314.07 454.5C317.75 463.31 303.05 463.31 295.69 472.13C286.88 483.16 300.84 491.25 305.25 495.65C308.93 499.33 305.99 502.27 302.31 500.8" stroke-width="0.882" stroke-linecap="round" stroke="#A373AF"></path>
<path d="M316.27 470.67C305.25 473.61 302.31 478.75 308.19 482.43M313.33 486.1C321.42 494.19 319.21 500.06 315.54 503.74" stroke-width="0.588" stroke="#D0AFD5"></path>
<path d="M68.58 419.95L86.22 411.13L100.19 422.89L96.51 442.74L78.87 450.82L66.38 437.59L68.58 419.95Z" fill="#281B30" stroke-width="0.9555" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M67.84 417.75L84.75 408.93L98.72 420.69L95.04 440.53L77.4 448.62L64.91 435.38L67.84 417.75Z" fill="#694474" stroke-width="0.882" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M67.84 417.75L77.4 427.3L64.91 435.38L67.84 417.75ZM84.75 408.93L90.63 429.5L98.72 420.69L84.75 408.93ZM77.4 448.62V427.3L95.04 440.53L77.4 448.62Z" fill="#422B4E" stroke-width="0.6615" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M67.84 417.75L78.93 423.47M95.04 440.53L90.63 429.5L78.93 423.47M78.93 423.47L84.75 408.93M78.93 423.47L77.4 427.3M90.63 429.5L77.4 427.3M90.63 429.5L77.4 448.62M77.4 427.3L64.91 435.38" stroke-width="0.735" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M69.31 423.62L67.84 430.98M71.52 426.56L70.05 431.71M81.08 439.8L89.16 435.38M82.55 442L90.63 437.59M89.89 416.27L92.1 422.15" stroke-width="0.5145" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M79.61 430.98L82.55 433.92L84.75 431.71" stroke-width="0.588" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M295.69 400.84L311.87 392.02L325.1 405.25L320.69 425.83L305.25 433.92L291.29 421.42L295.69 400.84Z" fill="#281B30" stroke-width="0.882" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M293.49 398.63L309.66 389.81L322.89 403.05L318.48 423.62L303.05 431.71L289.08 419.21L293.49 398.63Z" fill="#5C3969" stroke-width="0.9555" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M293.49 398.63L309.66 389.81L305.99 405.99L293.49 398.63ZM305.99 405.99L322.89 403.05L318.48 423.62L305.99 405.99Z" fill="#865894" stroke-width="0.6615" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M289.08 419.21L305.99 405.99L303.05 431.71L289.08 419.21Z" fill="#38233F" stroke-width="0.6615" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M318.48 423.62L289.08 419.21L293.49 398.63L305.99 405.99L318.48 423.62ZM318.48 423.62L303.05 431.71M309.66 389.81L322.89 403.05" stroke-width="0.6615" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M294.23 416.27L297.9 413.33M294.23 419.21L300.11 414.07M306.72 425.83L313.33 422.89M308.19 428.04L315.54 424.36" stroke-width="0.5145" stroke-linejoin="round" stroke="#A373AF"></path>
<path d="M310.39 410.39L313.33 413.33L310.39 416.27L308.19 413.33L310.39 410.39Z" stroke-width="0.588" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M115.62 536.08C124.44 547.84 139.88 550.04 147.22 543.43C139.88 546.37 132.53 543.43 130.32 540.49M117.09 539.75C120.03 550.04 129.59 554.46 139.14 553.72M148.69 552.25C156.78 549.31 163.4 550.78 169.28 555.19" stroke-width="0.735" stroke-linecap="round" stroke="#E8BE82"></path>
<path d="M106.8 530.93L108.27 536.08L112.68 537.55L108.27 539.02L106.8 544.16L105.33 539.02L100.92 537.55L105.33 536.08L106.8 530.93ZM177.36 552.99L178.83 556.66L182.5 558.13L178.83 559.6L177.36 563.27L175.89 559.6L172.22 558.13L175.89 556.66L177.36 552.99Z" fill="#E8BE82"></path>
<path d="M114.15 547.84L117.09 551.51M117.83 551.51L120.77 554.46M122.97 554.46L125.17 556.66M144.28 557.39L148.69 555.92M150.9 558.87L155.31 557.39" stroke-width="0.55125" stroke="#A373AF"></path>
<path d="M256.74 541.23L297.9 533.14L319.95 542.7V553.72L278.79 563.27L256.74 552.99C254.78 549.07 254.78 545.14 256.74 541.23Z" fill="#281B30" stroke-width="0.882" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M256.74 541.23L297.9 533.14L319.95 542.7L278.79 552.25L256.74 541.23Z" fill="#A373AF" stroke-width="0.735" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M279.52 554.46L317.01 545.63V551.51L279.52 560.34V554.46Z" fill="#65416C" stroke-width="0.6615" stroke="#E8BE82"></path>
<path d="M283.2 555.92L314.07 548.58M283.2 558.13L310.39 551.51M261.15 544.16C259.68 546.62 259.93 549.31 261.88 552.25M266.3 546.37C264.82 549.31 265.07 552.25 267.03 555.19" stroke-width="0.47775" stroke="#E8BE82"></path>
<path d="M265.56 541.23L297.17 536.08L310.39 541.96L279.52 548.58L265.56 541.23Z" stroke-width="0.62475" stroke="#38233F"></path>
<path d="M263.36 523.59L300.84 519.17L317.75 529.47L315.54 541.23L276.58 546.37L261.15 536.08C259.19 531.18 259.93 527.01 263.36 523.59Z" fill="#422B4E" stroke-width="0.882" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M263.36 523.59L300.84 519.17L317.75 529.47L278.79 535.35L263.36 523.59Z" fill="#765083" stroke-width="0.8085" stroke-linejoin="round" stroke="#E8BE82"></path>
<path d="M279.53 537.55L314.81 532.4L313.34 539.02L278.79 543.43L279.53 537.55Z" fill="#B88BB6" stroke-width="0.62475" stroke="#E8BE82"></path>
<path d="M282.46 539.75L310.39 535.35M283.2 541.23L308.19 537.55" stroke-width="0.55125" stroke="#422B4E"></path>
<path d="M264.09 527.26C262.62 530.69 262.87 533.63 264.83 536.08M268.5 530.2L267.77 537.55M269.24 525.05L298.64 522.12L310.4 528.73L280.26 532.4L269.24 525.05Z" stroke-width="0.588" stroke="#E8BE82"></path>
<path d="M286.88 525.05L292.02 523.59L296.43 526.52L291.29 529.47L286.88 525.05Z" fill="#281B30" stroke-width="0.588" stroke="#E8BE82"></path>
<path d="M297.17 536.08L302.31 535.35L300.84 549.31L297.9 546.37L294.96 548.58L297.17 536.08Z" fill="#A373AF" stroke-width="0.55125" stroke="#E8BE82"></path>
<path d="M74.46 341.31L75.93 345.71L80.34 347.19L75.93 348.65L74.46 353.06L72.99 348.65L68.58 347.19L72.99 345.71L74.46 341.31ZM317.01 376.58L318.48 381L322.89 382.46L318.48 383.94L317.01 388.35L315.54 383.94L311.13 382.46L315.54 381L317.01 376.58ZM69.32 493.45L70.79 497.12L74.46 498.6L70.79 500.06L69.32 504.48L67.85 500.06L64.17 498.6L67.85 497.12L69.32 493.45ZM236.16 552.25L237.63 556.66L242.04 558.13L237.63 559.6L236.16 564.01L234.69 559.6L230.28 558.13L234.69 556.66L236.16 552.25Z" fill="#E8BE82"></path>
<path d="M92.83 340.57L96.51 336.89M95.04 343.51L99.45 339.1M97.98 344.98L101.66 342.04M291.29 331.01L295.69 333.95M290.55 334.69L294.23 337.63M320.69 438.32L323.62 440.53M318.48 442L322.15 444.94M247.19 552.99L251.59 550.04M248.66 555.92L253.8 552.25" stroke-width="0.588" stroke-linecap="round" stroke="#A373AF"></path>
<path d="M258.94 322.19V327.34M256.74 324.4H261.15M71.52 450.82V455.96M69.31 453.02H73.72M208.97 556.66V561.8M206.76 558.87H211.17" stroke-width="0.588" stroke="#E8BE82"></path>

</g>
<g clip-path="url(#clip7_2_12)">
<g filter="url(#filter2_d_2_12)">
<g clip-path="url(#clip8_2_12)">
<rect x="22" y="607" width="346" height="359" rx="7" fill="#E2BA83"></rect>
<rect x="22" y="607" width="346" height="359" rx="7" fill="url(#pattern2_2_12)" fill-opacity="0.95"></rect><rect x="22" y="607" width="346" height="359" rx="7" y="0.72" fill="url(#ini-q-cel)"></rect>
<path d="M24 617L31 610H77.36L84.36 609H153.48L162.48 611L239.98 610L252.98 611L309.18 609L357 611L366 619L365 700.34L366 704.34L364 854.71L366 859.71L365 954L357 962L302.26 963L294.26 964L222.68 961L212.68 963H143.1L133.1 961L70.44 963L32 962L25 955L26 865.48L24 859.48L25 725.47L24 719.47V617Z" stroke-width="1.05" stroke="#74492D" stroke-opacity="0.7"></path>
<path d="M29 641L32 625L40 617L62 616M30 633L39 620M329 616L349 618L359 628L360 645M351 619L359 633M31 926L33 944L44 956L64 957M33 940L41 953M328 957L352 953L359 945L360 929M356 945L346 955" stroke-width="0.8" stroke="#74492D" stroke-opacity="0.56"></path>



</g>
<rect x="22.5" y="607.5" width="345" height="358" rx="6.5" stroke="#7D4A33"></rect>
</g>
</g>
<g clip-path="url(#clip16_2_12)">
<mask id="path-229-inside-1_2_12" fill="white">
<path d="M22 1248H368V1487H22V1248Z"></path>
</mask>
<g transform="translate(-98 0)"><path d="M226 1423L254 1421L296 1423L344 1421L361 1422L357 1431L360 1442L355 1448H291L252 1450L225 1449L229 1438L226 1423Z" fill="#DDB581" stroke="#A7734C"></path><path d="M226 1423L254 1421L296 1423L344 1421L361 1422L357 1431L360 1442L355 1448H291L252 1450L225 1449L229 1438L226 1423Z" fill="url(#pattern2_2_12)" fill-opacity="0.75"></path><path d="M226 1423L254 1421L296 1423L344 1421L361 1422L357 1431L360 1442L355 1448H291L252 1450L225 1449L229 1438L226 1423Z" fill="url(#ini-q-cel)"></path>
<path opacity="0.55" d="M233 1426L283 1425L344 1426M234 1445L270 1444H346" stroke-width="0.65" stroke="#9C6149"></path></g>
<g transform="matrix(0.96648 0 0 1 6.536 0)"><path d="M16 1268L23 1260L71.92 1261L78.92 1260L151.56 1259L160.56 1261L242.06 1260L255.06 1261L314.46 1259L365 1262L374 1269L373 1297.56L374 1301.56L372 1364.64L374 1369.64L373 1401L365 1409H307.22L299.22 1410L223.96 1408L213.96 1410H140.7L130.7 1408L64.68 1410L24 1408L17 1402L18 1369.32L16 1363.32L17 1308.48L16 1302.48V1268Z" fill="#DABA8F" stroke-width="1.5" stroke="#9B6E4B"></path><path d="M16 1268L23 1260L71.92 1261L78.92 1260L151.56 1259L160.56 1261L242.06 1260L255.06 1261L314.46 1259L365 1262L374 1269L373 1297.56L374 1301.56L372 1364.64L374 1369.64L373 1401L365 1409H307.22L299.22 1410L223.96 1408L213.96 1410H140.7L130.7 1408L64.68 1410L24 1408L17 1402L18 1369.32L16 1363.32L17 1308.48L16 1302.48V1268Z" fill="url(#pattern2_2_12)" fill-opacity="0.75"></path><path d="M16 1268L23 1260L71.92 1261L78.92 1260L151.56 1259L160.56 1261L242.06 1260L255.06 1261L314.46 1259L365 1262L374 1269L373 1297.56L374 1301.56L372 1364.64L374 1369.64L373 1401L365 1409H307.22L299.22 1410L223.96 1408L213.96 1410H140.7L130.7 1408L64.68 1410L24 1408L17 1402L18 1369.32L16 1363.32L17 1308.48L16 1302.48V1268Z" fill="url(#ini-q-cel)"></path>
<path opacity="0.65" d="M25 1273L31 1265L111.74 1264L220.34 1265H362M28 1402L158.8 1404L296.36 1405L359 1402" stroke-width="0.8" stroke="#975F45"></path>
</g>
<g transform="translate(14 0)"><g clip-path="url(#clip17_2_12)">
<g clip-path="url(#clip18_2_12)">
<rect x="22.5" y="1267.5" width="35" height="35" rx="5.5" fill="#775072" fill-opacity="0.1"></rect>
<rect x="22.5" y="1267.5" width="35" height="35" rx="5.5" stroke="#9A6440"></rect>
<path d="M43.17 1292.13V1290.54C43.17 1289.7 42.83 1288.9 42.24 1288.3C41.65 1287.71 40.84 1287.38 40 1287.38H35.25C34.41 1287.38 33.6 1287.71 33.01 1288.3C32.42 1288.9 32.08 1289.7 32.08 1290.54V1292.13M47.92 1292.13V1290.54C47.94 1289.82 47.72 1289.12 47.28 1288.54C46.85 1287.97 46.24 1287.55 45.54 1287.38M44.75 1277.88C45.59 1277.88 46.4 1278.21 46.99 1278.8C47.58 1279.4 47.92 1280.2 47.92 1281.04C47.92 1281.88 47.58 1282.69 46.99 1283.28C46.4 1283.87 45.59 1284.21 44.75 1284.21M41.58 1281.04C41.58 1281.88 41.25 1282.69 40.66 1283.28C40.06 1283.87 39.26 1284.21 38.42 1284.21C37.58 1284.21 36.77 1283.87 36.18 1283.28C35.58 1282.69 35.25 1281.88 35.25 1281.04C35.25 1280.2 35.58 1279.4 36.18 1278.8C36.77 1278.21 37.58 1277.88 38.42 1277.88C39.26 1277.88 40.06 1278.21 40.66 1278.8C41.25 1279.4 41.58 1280.2 41.58 1281.04Z" stroke-width="1.1875" stroke-linecap="round" stroke-linejoin="round" stroke="#4B2558"></path>

</g>
<g clip-path="url(#clip19_2_12)">
<rect x="22.5" y="1317.5" width="35" height="35" rx="5.5" fill="#775072" fill-opacity="0.1"></rect>
<rect x="22.5" y="1317.5" width="35" height="35" rx="5.5" stroke="#9A6440"></rect>
<path d="M40 1330.25V1342.12M40 1342.12C42.37 1339.75 44.75 1339.75 47.92 1340.54V1328.67C45.54 1327.87 42.37 1327.87 40 1330.25C37.62 1327.87 34.46 1327.87 32.08 1328.67V1340.54C35.25 1339.75 37.62 1339.75 40 1342.12Z" stroke-width="1.1875" stroke-linecap="round" stroke-linejoin="round" stroke="#4B2558"></path>

</g>
<g clip-path="url(#clip20_2_12)">
<rect x="22.5" y="1367.5" width="35" height="35" rx="5.5" fill="#775072" fill-opacity="0.1"></rect>
<rect x="22.5" y="1367.5" width="35" height="35" rx="5.5" stroke="#9A6440"></rect>
<path d="M37.62 1389.75L32.88 1392.12V1379.46C32.88 1379.04 33.04 1378.64 33.34 1378.34C33.64 1378.04 34.04 1377.88 34.46 1377.88H36.83L37.62 1378.33M42.38 1381.04L47.12 1378.67V1389.75L42.38 1392.12L37.62 1389.75M37.62 1389.75V1378.33M42.38 1392.12V1381.04M42.38 1381.04L37.62 1378.33M37.62 1378.33V1377.88" stroke-width="1.1875" stroke-linecap="round" stroke-linejoin="round" stroke="#4B2558"></path>

</g>
</g></g>
<g transform="translate(-98 0)"><g clip-path="url(#clip21_2_12)">
<path d="M252 1429.17L253.17 1433.83L257.83 1435L253.17 1436.17L252 1440.83L250.83 1436.17L246.17 1435L250.83 1433.83L252 1429.17Z" stroke-width="0.875" stroke-linecap="round" stroke-linejoin="round" stroke="#4B2558"></path>
</g></g>


</g>
<path d="M22 1248V1249H368V1248V1247H22V1248Z" fill="#604952" mask="url(#path-229-inside-1_2_12)"></path>
<circle opacity="0.42" cx="195" cy="427.52" r="187" fill="url(#paint1_radial_2_12)" class="ini-aura"></circle>
<g opacity="0.39" clip-path="url(#clip23_2_12)">
<path opacity="0.48" d="M327 427.52C327 500.42 267.9 559.52 195 559.52C122.1 559.52 63 500.42 63 427.52C63 354.62 122.1 295.52 195 295.52C267.9 295.52 327 354.62 327 427.52Z" stroke="#E9C782"></path>
<path opacity="0.43" d="M318 426.53C318 426.86 318 427.19 318 427.52C318 427.85 318 428.18 318 428.51M317.86 421.61C317.83 420.95 317.79 420.29 317.75 419.63M317.34 414.73C317.27 414.07 317.2 413.41 317.12 412.76M316.44 407.88C316.34 407.23 316.23 406.58 316.11 405.93M315.16 401.1C315.01 400.46 314.87 399.82 314.72 399.18M313.49 394.4C313.31 393.77 313.13 393.14 312.95 392.51M311.45 387.81C311.24 387.19 311.02 386.57 310.8 385.95M309.04 381.35C308.79 380.74 308.54 380.13 308.29 379.53M306.27 375.03C305.99 374.44 305.7 373.84 305.41 373.25M303.15 368.88C302.83 368.3 302.51 367.72 302.19 367.15M299.68 362.91C299.34 362.35 298.99 361.79 298.63 361.24M295.89 357.14C295.51 356.61 295.13 356.07 294.75 355.54M291.78 351.6C291.38 351.08 290.96 350.57 290.55 350.06M287.37 346.3C286.94 345.8 286.5 345.31 286.06 344.83M282.67 341.25C282.21 340.78 281.74 340.31 281.27 339.85M277.69 336.46C277.21 336.02 276.72 335.58 276.22 335.15M272.46 331.97C271.95 331.56 271.44 331.14 270.92 330.74M266.98 327.77C266.45 327.39 265.91 327.01 265.38 326.63M261.28 323.89C260.73 323.53 260.17 323.18 259.61 322.84M255.37 320.33C254.8 320 254.22 319.69 253.64 319.37M249.27 317.11C248.68 316.82 248.09 316.53 247.49 316.25M242.99 314.23C242.39 313.98 241.78 313.73 241.17 313.48M236.57 311.72C235.95 311.5 235.33 311.28 234.71 311.07M230.01 309.57C229.38 309.39 228.75 309.21 228.12 309.03M223.34 307.8C222.7 307.65 222.06 307.5 221.42 307.36M216.59 306.41C215.94 306.29 215.29 306.18 214.64 306.08M209.76 305.4C209.11 305.32 208.45 305.25 207.79 305.18M202.89 304.77C202.23 304.73 201.57 304.69 200.91 304.66M195.99 304.52C195.66 304.52 195.33 304.52 195 304.52C194.67 304.52 194.34 304.52 194.01 304.52M189.09 304.66C188.43 304.69 187.77 304.73 187.11 304.77M182.21 305.18C181.55 305.25 180.89 305.32 180.24 305.4M175.36 306.08C174.71 306.18 174.06 306.29 173.41 306.41M168.58 307.36C167.94 307.5 167.3 307.65 166.66 307.8M161.88 309.03C161.25 309.21 160.62 309.39 159.99 309.57M155.29 311.07C154.67 311.28 154.05 311.5 153.43 311.72M148.83 313.48C148.22 313.73 147.61 313.98 147.01 314.23M142.51 316.25C141.91 316.53 141.32 316.82 140.73 317.11M136.36 319.37C135.78 319.69 135.2 320 134.63 320.33M130.39 322.84C129.83 323.18 129.27 323.53 128.72 323.89M124.62 326.63C124.09 327.01 123.55 327.39 123.02 327.77M119.08 330.74C118.56 331.14 118.05 331.56 117.54 331.97M113.78 335.15C113.28 335.58 112.79 336.02 112.31 336.46M108.73 339.85C108.26 340.31 107.79 340.78 107.33 341.25M103.94 344.83C103.5 345.31 103.06 345.8 102.63 346.3M99.45 350.06C99.03 350.57 98.62 351.08 98.22 351.6M95.25 355.54C94.87 356.07 94.49 356.61 94.11 357.14M91.37 361.24C91.01 361.79 90.66 362.35 90.32 362.91M87.81 367.15C87.49 367.72 87.17 368.3 86.85 368.88M84.59 373.25C84.3 373.84 84.01 374.44 83.73 375.03M81.71 379.53C81.46 380.13 81.21 380.74 80.96 381.35M79.2 385.95C78.98 386.57 78.76 387.19 78.55 387.81M77.05 392.51C76.87 393.14 76.69 393.77 76.51 394.4M75.28 399.18C75.13 399.82 74.98 400.46 74.84 401.1M73.89 405.93C73.77 406.58 73.66 407.23 73.56 407.88M72.88 412.76C72.8 413.41 72.73 414.07 72.66 414.73M72.25 419.63C72.21 420.29 72.17 420.95 72.14 421.61M72 426.53C72 426.86 72 427.19 72 427.52C72 427.85 72 428.18 72 428.51M72.14 433.44C72.17 434.09 72.21 434.75 72.25 435.41M72.66 440.31C72.73 440.97 72.8 441.63 72.88 442.28M73.56 447.16C73.66 447.81 73.77 448.46 73.89 449.11M74.84 453.94C74.98 454.58 75.13 455.22 75.28 455.86M76.51 460.64C76.69 461.27 76.87 461.9 77.05 462.53M78.55 467.23C78.76 467.85 78.98 468.47 79.2 469.09M80.96 473.69C81.21 474.3 81.46 474.91 81.71 475.51M83.73 480.01C84.01 480.61 84.3 481.2 84.59 481.79M86.85 486.16C87.17 486.74 87.49 487.32 87.81 487.89M90.32 492.13C90.66 492.69 91.01 493.25 91.37 493.8M94.11 497.89C94.49 498.43 94.87 498.97 95.25 499.5M98.22 503.44C98.62 503.95 99.03 504.47 99.45 504.98M102.63 508.74C103.06 509.24 103.5 509.73 103.94 510.21M107.33 513.79C107.79 514.26 108.26 514.73 108.73 515.19M112.31 518.58C112.79 519.02 113.28 519.46 113.78 519.89M117.54 523.07C118.05 523.49 118.56 523.9 119.08 524.3M123.02 527.27C123.55 527.65 124.09 528.03 124.62 528.41M128.72 531.15C129.27 531.51 129.83 531.86 130.39 532.2M134.63 534.71C135.2 535.03 135.78 535.35 136.36 535.67M140.73 537.93C141.32 538.22 141.91 538.51 142.51 538.79M147.01 540.81C147.61 541.06 148.22 541.31 148.83 541.56M153.43 543.32C154.05 543.54 154.67 543.76 155.29 543.97M159.99 545.47C160.62 545.65 161.25 545.83 161.88 546.01M166.66 547.24C167.3 547.39 167.94 547.53 168.58 547.68M173.41 548.63C174.06 548.75 174.71 548.86 175.36 548.96M180.24 549.64C180.89 549.72 181.55 549.79 182.21 549.86M187.11 550.27C187.77 550.31 188.43 550.35 189.09 550.38M194.01 550.52C194.34 550.52 194.67 550.52 195 550.52C195.33 550.52 195.66 550.52 195.99 550.52M200.91 550.38C201.57 550.35 202.23 550.31 202.89 550.27M207.79 549.86C208.45 549.79 209.11 549.72 209.76 549.64M214.64 548.96C215.29 548.86 215.94 548.75 216.59 548.63M221.42 547.68C222.06 547.53 222.7 547.39 223.34 547.24M228.12 546.01C228.75 545.83 229.38 545.65 230.01 545.47M234.71 543.97C235.33 543.76 235.95 543.54 236.57 543.32M241.17 541.56C241.78 541.31 242.39 541.06 242.99 540.81M247.49 538.79C248.09 538.51 248.68 538.22 249.27 537.93M253.64 535.67C254.22 535.35 254.8 535.03 255.37 534.71M259.61 532.2C260.17 531.86 260.73 531.51 261.28 531.15M265.38 528.41C265.91 528.03 266.45 527.65 266.98 527.27M270.92 524.3C271.44 523.9 271.95 523.49 272.46 523.07M276.22 519.89C276.72 519.46 277.21 519.02 277.69 518.58M281.27 515.19C281.74 514.73 282.21 514.26 282.67 513.79M286.06 510.21C286.5 509.73 286.94 509.24 287.37 508.74M290.55 504.98C290.96 504.47 291.38 503.95 291.78 503.44M294.75 499.5C295.13 498.97 295.51 498.43 295.89 497.89M298.63 493.8C298.99 493.25 299.34 492.69 299.68 492.13M302.19 487.89C302.51 487.32 302.83 486.74 303.15 486.16M305.41 481.79C305.7 481.2 305.99 480.61 306.27 480.01M308.29 475.51C308.54 474.91 308.79 474.3 309.04 473.69M310.8 469.09C311.02 468.47 311.24 467.85 311.45 467.23M312.95 462.53C313.13 461.9 313.31 461.27 313.49 460.64M314.72 455.86C314.87 455.22 315.01 454.58 315.16 453.94M316.11 449.11C316.23 448.46 316.34 447.81 316.44 447.16M317.12 442.28C317.2 441.63 317.27 440.97 317.34 440.31M317.75 435.41C317.79 434.75 317.83 434.09 317.86 433.44" stroke="#E9C782"></path>
<path opacity="0.46" d="M306 427.52C306 488.82 256.3 538.52 195 538.52C133.7 538.52 84 488.82 84 427.52C84 366.22 133.7 316.52 195 316.52C256.3 316.52 306 366.22 306 427.52Z" stroke="#E9C782"></path>
<path opacity="0.48" d="M50 427.52H73M317 427.52H340M195 283.52V305.52M195 549.52V571.52" stroke="#E9C782"></path>
<path opacity="0.87" d="M71 316L72.5 320.5L77 322L72.5 323.5L71 328L69.5 323.5L65 322L69.5 320.5L71 316Z" fill="#E9C782" class="ini-brilho b3"></path>
<path opacity="0.62" d="M346 323.65C346.91 323.65 347.65 322.91 347.65 322C347.65 321.09 346.91 320.35 346 320.35C345.09 320.35 344.35 321.09 344.35 322C344.35 322.91 345.09 323.65 346 323.65Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M299 323.65C299.91 323.65 300.65 322.91 300.65 322C300.65 321.09 299.91 320.35 299 320.35C298.09 320.35 297.35 321.09 297.35 322C297.35 322.91 298.09 323.65 299 323.65Z" fill="#E9C782"></path>
<path opacity="0.87" d="M53 482L54.5 486.5L59 488L54.5 489.5L53 494L51.5 489.5L47 488L51.5 486.5L53 482Z" fill="#E9C782" class="ini-brilho b0"></path>
<path opacity="0.62" d="M252 323.65C252.91 323.65 253.65 322.91 253.65 322C253.65 321.09 252.91 320.35 252 320.35C251.09 320.35 250.35 321.09 250.35 322C250.35 322.91 251.09 323.65 252 323.65Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M328 488.9C328.5 488.9 328.9 488.5 328.9 488C328.9 487.5 328.5 487.1 328 487.1C327.5 487.1 327.1 487.5 327.1 488C327.1 488.5 327.5 488.9 328 488.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M82 405.9C82.5 405.9 82.9 405.5 82.9 405C82.9 404.5 82.5 404.1 82 404.1C81.5 404.1 81.1 404.5 81.1 405C81.1 405.5 81.5 405.9 82 405.9Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M35 399L36.5 403.5L41 405L36.5 406.5L35 411L33.5 406.5L29 405L33.5 403.5L35 399Z" fill="#E9C782" class="ini-brilho b1"></path>
<path opacity="0.62" d="M111 323.65C111.91 323.65 112.65 322.91 112.65 322C112.65 321.09 111.91 320.35 111 320.35C110.09 320.35 109.35 321.09 109.35 322C109.35 322.91 110.09 323.65 111 323.65Z" fill="#E9C782"></path>
<path opacity="0.62" d="M310 405.9C310.5 405.9 310.9 405.5 310.9 405C310.9 404.5 310.5 404.1 310 404.1C309.5 404.1 309.1 404.5 309.1 405C309.1 405.5 309.5 405.9 310 405.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M64 323.65C64.91 323.65 65.65 322.91 65.65 322C65.65 321.09 64.91 320.35 64 320.35C63.09 320.35 62.35 321.09 62.35 322C62.35 322.91 63.09 323.65 64 323.65Z" fill="#AF80FF"></path>
<path opacity="0.87" d="M339 316L340.5 320.5L345 322L340.5 323.5L339 328L337.5 323.5L333 322L337.5 320.5L339 316Z" fill="#E9C782" class="ini-brilho b2"></path>
<path opacity="0.62" d="M93 488.9C93.5 488.9 93.9 488.5 93.9 488C93.9 487.5 93.5 487.1 93 487.1C92.5 487.1 92.1 487.5 92.1 488C92.1 488.5 92.5 488.9 93 488.9Z" fill="#E9C782"></path>
<path opacity="0.62" d="M292 323.65C292.91 323.65 293.65 322.91 293.65 322C293.65 321.09 292.91 320.35 292 320.35C291.09 320.35 290.35 321.09 290.35 322C290.35 322.91 291.09 323.65 292 323.65Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M46 488.9C46.5 488.9 46.9 488.5 46.9 488C46.9 487.5 46.5 487.1 46 487.1C45.5 487.1 45.1 487.5 45.1 488C45.1 488.5 45.5 488.9 46 488.9Z" fill="#AF80FF"></path>
<path opacity="0.62" d="M245 323.65C245.91 323.65 246.65 322.91 246.65 322C246.65 321.09 245.91 320.35 245 320.35C244.09 320.35 243.35 321.09 243.35 322C243.35 322.91 244.09 323.65 245 323.65Z" fill="#E9C782"></path>
<path opacity="0.87" d="M321 482L322.5 486.5L327 488L322.5 489.5L321 494L319.5 489.5L315 488L319.5 486.5L321 482Z" fill="#E9C782" class="ini-brilho b3"></path>
<path d="M47.36 468.89L60.88 472.5L64.19 484.04L54.64 494.27L41.12 490.65L37.81 479.12L47.36 468.89Z" fill="#211337"></path>
<path opacity="0.72" d="M64.19 484.04L60.88 472.5L47.36 468.89L37.81 479.12L41.12 490.65L54.64 494.27L64.19 484.04ZM47.36 468.89L46.38 476.66M60.88 472.5L46.38 476.66M60.88 472.5L57.26 485.12M64.19 484.04L57.26 485.12M54.64 494.27L57.26 485.12M54.64 494.27L46.37 486.82M45.23 485.8L45.07 487.02L54.64 494.27M37.81 479.12L46.38 476.66M37.81 479.12L45.23 485.8M46.38 476.66L45.23 485.8M45.23 485.8L46.37 486.82M45.07 487.02L46.37 486.82M46.37 486.82L57.26 485.12" stroke-width="0.96" stroke="#E9C782"></path>
<path d="M345.14 361.07L353.22 371.03L349.45 381.37L336.86 383.81L328.78 373.85L332.54 363.51L345.14 361.07Z" fill="#211337"></path>
<path opacity="0.72" d="M349.45 381.37L353.22 371.03L345.14 361.07L332.54 363.51L328.78 373.85L336.86 383.81L349.45 381.37ZM345.14 361.07L340.22 366.3M353.22 371.03L340.22 366.3M353.22 371.03L343.74 378.44M349.45 381.37L343.74 378.44M336.86 383.81L343.74 378.44M336.86 383.81L334.74 373.83M334.45 372.46L333.67 373.28L336.86 383.81M332.54 363.51L340.22 366.3M332.54 363.51L334.45 372.46M340.22 366.3L334.45 372.46M334.45 372.46L334.74 373.83M333.67 373.28L334.74 373.83M334.74 373.83L343.74 378.44" stroke-width="0.88" stroke="#E9C782"></path>
</g>
<circle cx="195" cy="427.52" r="101.3" fill="url(#pattern10_2_12)" stroke="#E6B778" stroke-width="1.4"></circle>
<g transform="translate(330 17) scale(0.86364) translate(-324 -2)"><g filter="url(#filter6_d_2_12)">
<rect x="324" y="2" width="44" height="44" rx="8" fill="#603860"></rect>
<rect x="324" y="2" width="44" height="44" rx="8" fill="url(#pattern11_2_12)" fill-opacity="0.32"></rect>
<rect x="324.5" y="2.5" width="43" height="43" rx="7.5" stroke="#C99C68"></rect>
<path d="M344.65 13.35H347.51L348.01 15.37L349.69 16.12L351.46 15.12L353.47 17.13L352.46 18.9L353.14 20.58L355.15 21.08V23.94L353.14 24.44L352.46 26.12L353.47 27.88L351.46 29.9L349.69 28.89L348.01 29.56L347.51 31.58H344.65L344.15 29.56L342.47 28.89L340.7 29.9L338.69 27.88L339.7 26.12L339.02 24.44L337.01 23.94V21.08L339.02 20.58L339.7 18.9L338.69 17.13L340.7 15.12L342.47 16.12L344.15 15.37L344.65 13.35Z" stroke-width="1.386" stroke-linejoin="round" stroke="#EDC584"></path>
<path d="M349 22.5C349 24.16 347.66 25.5 346 25.5C344.34 25.5 343 24.16 343 22.5C343 20.84 344.34 19.5 346 19.5C347.66 19.5 349 20.84 349 22.5Z" stroke-width="1.65" stroke-linejoin="round" stroke="#EDC584"></path>
</g></g>
<g filter="url(#filter7_d_2_12)">
<rect x="22" y="970" width="346" height="242" rx="7" fill="#E2BA83"></rect>
<rect x="22" y="970" width="346" height="242" rx="7" fill="url(#pattern12_2_12)" fill-opacity="0.95"></rect><rect x="22" y="970" width="346" height="242" rx="7" y="0.72" fill="url(#ini-q-cel)"></rect>
<rect x="22.5" y="970.5" width="345" height="241" rx="6.5" stroke="#7D4A33"></rect>


</g>
<g class="ini-txt"><text fill="#EDC584" font-family="Sk Alegreya" font-weight="700" font-size="9.88"><tspan x="44.23" y="113.44" textLength="144.17" lengthAdjust="spacing">O PORTAL DA SUA MESA</tspan></text><text fill="#2D1930" font-family="Sk Caveat" font-weight="700" font-size="31.36"><tspan x="22.35" y="237.83">Seu hub de RPG</tspan></text><text fill="#FBE0AE" font-family="Sk Alegreya" font-weight="400" font-size="15.08"><tspan x="22.23" y="272.87">Organize sua campanha, reúna seu grupo e jogue sem</tspan><tspan x="22.23" y="293.18">limites.</tspan></text><text fill="#633051" font-family="Sk Alegreya" font-weight="700" font-size="9.94"><tspan x="38.21" y="632.25" textLength="87.12" lengthAdjust="spacing">01 / SISTEMAS</tspan></text><text fill="#2D1930" font-family="Sk Alegreya" font-weight="800" font-size="25.98"><tspan x="38.7" y="663.71">Escolha seu sistema</tspan></text><text fill="#2D1930" font-family="Sk Alegreya" font-weight="400" font-size="12.06"><tspan x="82.20" y="1289.6">Jogue com seus amigos em mesas online.</tspan></text><text fill="#2D1930" font-family="Sk Alegreya" font-weight="400" font-size="12.07"><tspan x="82.84" y="1339.6">Acesse seus livros e fichas em um só lugar.</tspan></text><text fill="#2D1930" font-family="Sk Alegreya" font-weight="400" font-size="12.07"><tspan x="82.08" y="1389.6">Tudo o que você precisa para sua campanha.</tspan></text><text fill="#2D1930" font-family="Sk Caveat" font-weight="700" font-size="23.17"><tspan x="165.5" y="1444.09">Bora jogar?</tspan></text><text fill="#EDC584" font-family="Sk Alegreya" font-weight="700" font-size="8.95"><tspan x="138.79" y="1465" textLength="112.43" lengthAdjust="spacing">SKETCHER / RPG HUB</tspan></text><text fill="#633051" font-family="Sk Alegreya" font-weight="700" font-size="9.94"><tspan x="38.21" y="995.25" textLength="68.01" lengthAdjust="spacing">02 / CONTA</tspan></text><text fill="#2D1930" font-family="Sk Alegreya" font-weight="800" font-size="24.96"><tspan x="38.67" y="1025.45">Bem-vindo ao Sketcher!</tspan></text><text fill="#EDC584" font-family="Sk Alegreya" font-weight="700" font-size="9.88"><tspan x="123.41" y="578.88" textLength="135.75" lengthAdjust="spacing">GUARDIÃO DO PORTAL</tspan></text><path d="M6.5 0L8 4.9L13 6.5L8 8L6.5 13L5 8L0 6.5L5 4.9Z" transform="translate(102.51 570.69) scale(0.6434000000000001)" fill="#EDC584"></path><path d="M6.5 0L8 4.9L13 6.5L8 8L6.5 13L5 8L0 6.5L5 4.9Z" transform="translate(272.46 570.69) scale(0.6434000000000001)" fill="#EDC584"></path><text fill="#EDC584" font-family="Sk Alegreya" font-weight="700" font-size="8.95"><tspan x="143.4" y="1479" textLength="117.47" lengthAdjust="spacing">FEITO PARA A SUA MESA</tspan></text><path d="M6.5 0L8 4.9L13 6.5L8 8L6.5 13L5 8L0 6.5L5 4.9Z" transform="translate(129.2 1472.4) scale(0.6308)" fill="#EDC584"></path></g></g>
<defs><radialGradient id="ini-q-cel" cx=".5" cy=".5" r=".72"><stop offset=".5" stop-color="#6B3A18" stop-opacity="0"/><stop offset="1" stop-color="#6B3A18" stop-opacity=".42"/></radialGradient><path id="ini-cel-c1" d="M35.26 186.82C32.68 186.82 30.36 186.57 28.32 186.07C26.28 185.57 24.67 185.09 23.5 184.64C22.36 184.14 21.8 183.89 21.8 183.89L21.12 182.67C21.12 182.67 21.23 182.31 21.46 181.58C21.68 180.85 21.95 179.93 22.27 178.79C22.59 177.61 22.91 176.39 23.22 175.12C23.54 173.81 23.79 172.58 23.97 171.45L32.61 170.84C32.47 172.24 32.54 173.47 32.81 174.51C33.13 175.55 33.67 176.37 34.44 176.96C35.21 177.5 36.21 177.77 37.44 177.77C38.75 177.77 39.82 177.5 40.63 176.96C41.45 176.37 41.86 175.62 41.86 174.71C41.86 173.53 41.18 172.56 39.82 171.79C38.46 170.97 36.85 170.13 34.99 169.27C33.4 168.5 31.79 167.62 30.16 166.62C28.57 165.62 27.26 164.38 26.22 162.88C25.17 161.34 24.65 159.41 24.65 157.1C24.65 153.88 25.56 151.09 27.37 148.74C29.19 146.33 31.72 144.47 34.99 143.16C38.25 141.84 42.08 141.19 46.48 141.19C48.93 141.19 51.13 141.35 53.08 141.66C55.07 141.98 56.66 142.3 57.84 142.62C59.01 142.93 59.6 143.09 59.6 143.09L60.28 144.59C60.28 144.59 60.1 145.16 59.74 146.29C59.38 147.38 58.95 148.83 58.45 150.64C57.95 152.45 57.5 154.38 57.09 156.42L49.06 156.96L48.32 156.42C48.32 156.42 48.34 156.28 48.38 156.01C48.43 155.74 48.45 155.44 48.45 155.13C48.5 154.81 48.52 154.61 48.52 154.52C48.52 153.2 48.13 152.23 47.36 151.59C46.64 150.91 45.62 150.57 44.3 150.57C43.03 150.57 41.99 150.89 41.18 151.52C40.41 152.16 40.02 152.95 40.02 153.9C40.02 154.86 40.45 155.67 41.31 156.35C42.22 157.03 43.33 157.69 44.64 158.32C45.91 158.91 47.27 159.57 48.72 160.3C50.22 160.98 51.6 161.79 52.87 162.74C54.19 163.7 55.25 164.88 56.07 166.28C56.88 167.64 57.29 169.32 57.29 171.31C57.29 174.53 56.41 177.3 54.64 179.61C52.87 181.92 50.33 183.71 47.02 184.98C43.76 186.2 39.84 186.82 35.26 186.82ZM71.51 172.6L72.19 171.31C72.19 171.31 72.44 171.2 72.94 170.97C73.48 170.75 74.1 170.41 74.78 169.95C75.5 169.45 76.11 168.86 76.61 168.18C77.16 167.5 77.43 166.71 77.43 165.8C77.43 165.26 77.32 164.88 77.09 164.65C76.91 164.42 76.59 164.31 76.14 164.31C75.59 164.31 74.87 164.94 73.96 166.21C73.05 167.44 72.06 169.16 70.97 171.38C69.93 173.56 68.86 176.07 67.77 178.93L67.3 182.94C67.21 183.57 66.69 184.16 65.73 184.71C64.78 185.25 63.56 185.68 62.06 186C60.56 186.32 58.96 186.48 57.23 186.48L55.87 184.91C55.87 184.91 55.99 184.23 56.21 182.87C56.44 181.47 56.73 179.61 57.1 177.3C57.51 174.98 57.94 172.44 58.39 169.68C58.89 166.87 59.36 164.04 59.82 161.18C60.27 158.32 60.68 155.67 61.04 153.22C61.45 150.78 61.77 148.74 61.99 147.1C62.22 145.47 62.33 144.5 62.33 144.18C62.33 142.68 61.59 141.94 60.09 141.94H58.19L59 136.36C60.54 136.36 62.2 136.31 63.97 136.22C65.73 136.13 67.41 136.04 69 135.95C70.63 135.86 71.94 135.77 72.94 135.68C73.98 135.59 74.5 135.54 74.5 135.54L75.53 136.97C75.53 136.97 75.39 137.56 75.12 138.74C74.89 139.87 74.57 141.44 74.17 143.43C73.76 145.43 73.3 147.67 72.81 150.16C72.35 152.61 71.88 155.15 71.38 157.78C70.88 160.41 70.42 162.97 70.02 165.46L70.49 165.4C71.9 162.18 73.26 159.53 74.57 157.44C75.93 155.31 77.25 153.84 78.52 153.02C81.87 153.02 84.5 153.7 86.41 155.06C88.31 156.38 89.26 158.21 89.26 160.57C89.26 162.65 88.6 164.72 87.29 166.76C86.02 168.8 84.14 170.75 81.64 172.6C82.14 173.69 82.71 174.89 83.34 176.21C83.98 177.52 84.59 178.77 85.18 179.95C85.77 181.13 86.25 182.1 86.61 182.87C87.02 183.6 87.22 183.96 87.22 183.96L86.95 185.39L75.93 186.88L75.05 186.41L71.51 172.6ZM114.11 160.77C114.11 162.86 113.54 164.67 112.41 166.21C111.27 167.75 109.46 169.16 106.97 170.43C104.52 171.65 101.25 172.88 97.17 174.1C97.36 175.19 97.74 176.03 98.33 176.62C98.97 177.16 99.83 177.43 100.92 177.43C102.09 177.43 103.18 177.05 104.18 176.28C105.18 175.5 106.15 174.28 107.1 172.6L108.6 172.81L112.14 176.75C111.36 178.61 110.16 180.31 108.53 181.85C106.9 183.39 105.04 184.62 102.95 185.52C100.92 186.38 98.83 186.82 96.7 186.82C93.34 186.82 90.65 185.68 88.61 183.42C86.57 181.1 85.55 178.04 85.55 174.24C85.55 171.34 86.05 168.62 87.04 166.08C88.04 163.54 89.42 161.29 91.19 159.34C92.96 157.4 95 155.88 97.31 154.79C99.62 153.7 102.09 153.16 104.72 153.16C107.62 153.16 109.91 153.84 111.59 155.2C113.27 156.56 114.11 158.41 114.11 160.77ZM102.21 161.32C101.39 161.32 100.67 161.59 100.03 162.13C99.4 162.68 98.85 163.49 98.4 164.58C97.95 165.62 97.61 166.94 97.38 168.52C99.51 167.71 101.12 166.82 102.21 165.87C103.34 164.88 103.91 163.88 103.91 162.88C103.91 161.84 103.34 161.32 102.21 161.32ZM131.63 173.01L133.06 176.41C131.61 178.5 130.18 180.33 128.78 181.92C127.37 183.46 126.1 184.66 124.97 185.52C123.88 186.38 123 186.82 122.31 186.82C119.14 186.82 116.76 186.02 115.17 184.44C113.63 182.8 113.02 180.54 113.34 177.64L116.33 160.77L115.72 160.23H112.05L111.84 159.89L112.39 155.4L117.28 154.65C117.46 153.47 117.62 152.32 117.76 151.18C117.89 150 118.01 149.03 118.1 148.26C118.19 147.49 118.23 147.1 118.23 147.1L129.66 144.72L130.61 145.54C130.61 145.54 130.5 145.99 130.27 146.9C130.04 147.76 129.77 148.9 129.46 150.3C129.14 151.66 128.82 153.11 128.5 154.65H134.96L135.44 155.13L134.62 160.23L128.23 160.16L127.35 160.7L124.97 173.76C124.83 175.12 125.24 175.8 126.19 175.8C126.64 175.8 127.17 175.57 127.75 175.12C128.34 174.67 129.14 173.87 130.13 172.74L131.63 173.01ZM146 161.32C145.14 161.32 144.37 161.79 143.69 162.74C143.05 163.65 142.53 164.9 142.12 166.48C141.76 168.07 141.58 169.91 141.58 171.99C141.58 173.72 141.85 175.03 142.4 175.94C142.98 176.84 143.8 177.3 144.84 177.3C145.75 177.3 146.63 176.87 147.5 176C148.4 175.14 149.22 173.9 149.94 172.26L151.37 172.47L154.91 176.41C154.18 178.32 153.05 180.06 151.51 181.65C149.97 183.19 148.24 184.44 146.34 185.39C144.44 186.34 142.55 186.82 140.69 186.82C137.34 186.82 134.66 185.73 132.67 183.55C130.68 181.33 129.68 178.36 129.68 174.64C129.68 171.7 130.18 168.93 131.18 166.35C132.17 163.72 133.56 161.43 135.32 159.48C137.09 157.49 139.11 155.94 141.38 154.86C143.69 153.72 146.16 153.16 148.79 153.16C150.15 153.16 151.48 153.31 152.8 153.63C154.16 153.9 155.29 154.29 156.2 154.79L156.47 156.01L153 164.78L150.08 164.85C148.94 162.5 147.59 161.32 146 161.32ZM181.41 175.32C181.55 175.32 181.71 175.28 181.89 175.19C182.07 175.05 182.39 174.78 182.84 174.37C183.34 173.96 184.04 173.35 184.95 172.54L186.58 172.81L187.87 176.07C185.52 178.75 183.5 180.85 181.82 182.4C180.19 183.94 178.72 185.03 177.4 185.66C176.13 186.29 174.86 186.61 173.59 186.61C170.6 186.61 169.11 185.28 169.11 182.6C169.11 182.01 169.24 181.17 169.51 180.08C169.79 178.95 170.13 177.7 170.53 176.34C170.99 174.98 171.42 173.62 171.83 172.26C172.23 170.9 172.57 169.68 172.85 168.59C173.12 167.5 173.25 166.71 173.25 166.21C173.25 165.58 173.14 165.1 172.91 164.78C172.73 164.47 172.44 164.31 172.03 164.31C171.53 164.31 170.87 164.94 170.06 166.21C169.24 167.44 168.34 169.16 167.34 171.38C166.34 173.56 165.34 176.07 164.35 178.93L163.87 182.94C163.78 183.57 163.26 184.16 162.31 184.71C161.35 185.25 160.13 185.68 158.63 186C157.14 186.32 155.53 186.48 153.81 186.48L152.45 184.91C152.45 184.91 152.54 184.28 152.72 183.01C152.94 181.74 153.22 180.06 153.53 177.98C153.9 175.84 154.28 173.49 154.69 170.9C155.1 168.28 155.51 165.62 155.91 162.95C156.37 160.23 156.78 157.64 157.14 155.2C157.55 152.75 157.89 150.62 158.16 148.8C158.47 146.94 158.7 145.63 158.84 144.86C158.97 143.77 158.86 143.02 158.5 142.62C158.18 142.16 157.57 141.94 156.66 141.94H154.76L155.57 136.36C157.12 136.36 158.77 136.31 160.54 136.22C162.31 136.13 163.98 136.04 165.57 135.95C167.2 135.86 168.52 135.77 169.51 135.68C170.56 135.59 171.08 135.54 171.08 135.54L172.1 136.97C172.1 136.97 171.96 137.56 171.69 138.74C171.46 139.87 171.15 141.44 170.74 143.43C170.33 145.43 169.88 147.67 169.38 150.16C168.92 152.61 168.45 155.15 167.95 157.78C167.45 160.41 167 162.97 166.59 165.46L167.07 165.4C168.52 162.09 169.9 159.41 171.21 157.37C172.57 155.29 173.87 153.84 175.09 153.02C178.26 153.02 180.73 153.68 182.5 154.99C184.31 156.26 185.22 158.03 185.22 160.3C185.22 160.98 185.04 162 184.68 163.36C184.31 164.72 183.88 166.17 183.39 167.71C182.93 169.25 182.48 170.7 182.03 172.06C181.62 173.38 181.35 174.4 181.21 175.12L181.41 175.32ZM213.2 160.77C213.2 162.86 212.63 164.67 211.5 166.21C210.37 167.75 208.55 169.16 206.06 170.43C203.61 171.65 200.35 172.88 196.27 174.1C196.45 175.19 196.83 176.03 197.42 176.62C198.06 177.16 198.92 177.43 200.01 177.43C201.19 177.43 202.27 177.05 203.27 176.28C204.27 175.5 205.24 174.28 206.19 172.6L207.69 172.81L211.23 176.75C210.46 178.61 209.25 180.31 207.62 181.85C205.99 183.39 204.13 184.62 202.05 185.52C200.01 186.38 197.92 186.82 195.79 186.82C192.44 186.82 189.74 185.68 187.7 183.42C185.66 181.1 184.64 178.04 184.64 174.24C184.64 171.34 185.14 168.62 186.13 166.08C187.13 163.54 188.51 161.29 190.28 159.34C192.05 157.4 194.09 155.88 196.4 154.79C198.71 153.7 201.19 153.16 203.81 153.16C206.72 153.16 209 153.84 210.68 155.2C212.36 156.56 213.2 158.41 213.2 160.77ZM201.3 161.32C200.48 161.32 199.76 161.59 199.12 162.13C198.49 162.68 197.94 163.49 197.49 164.58C197.04 165.62 196.7 166.94 196.47 168.52C198.6 167.71 200.21 166.82 201.3 165.87C202.43 164.88 203 163.88 203 162.88C203 161.84 202.43 161.32 201.3 161.32ZM211.41 184.91C211.41 184.91 211.5 184.44 211.68 183.48C211.86 182.49 212.09 181.22 212.36 179.68C212.63 178.09 212.91 176.41 213.18 174.64C213.5 172.83 213.79 171.06 214.06 169.34C214.33 167.62 214.56 166.12 214.74 164.85C214.92 163.58 215.01 162.72 215.01 162.27C215.01 161.63 214.83 161.13 214.47 160.77C214.11 160.41 213.54 160.23 212.77 160.23H210.87L211.68 154.65C213.18 154.65 214.79 154.61 216.51 154.52C218.28 154.43 219.93 154.34 221.47 154.24C223.06 154.15 224.35 154.06 225.35 153.97C226.35 153.88 226.85 153.84 226.85 153.84L227.8 155.26C227.8 155.26 227.69 155.72 227.46 156.62C227.23 157.49 226.96 158.6 226.64 159.96C226.37 161.27 226.12 162.65 225.89 164.1L226.37 164.04C227.41 161.86 228.5 159.98 229.63 158.39C230.81 156.76 232.01 155.49 233.24 154.58C234.51 153.68 235.82 153.22 237.18 153.22C237.54 153.41 237.93 153.7 238.34 154.11C238.75 154.52 239.04 154.95 239.22 155.4C239.09 156.67 238.84 158.21 238.47 160.02C238.11 161.79 237.7 163.54 237.25 165.26C236.84 166.98 236.48 168.41 236.16 169.54C235.84 170.68 235.69 171.24 235.69 171.24H230.86C231.18 169.61 231.24 168.48 231.06 167.84C230.93 167.16 230.61 166.82 230.11 166.82C229.29 166.82 228.3 167.8 227.12 169.75C225.94 171.7 224.72 174.4 223.45 177.84L222.83 182.94C222.74 183.57 222.22 184.16 221.27 184.71C220.32 185.25 219.09 185.68 217.6 186C216.1 186.32 214.49 186.48 212.77 186.48L211.41 184.91Z"/>

<filter id="filter0_d_2_12" x="22" y="17" width="38" height="40" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"></feFlood>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"></feColorMatrix>
<feOffset dy="2"></feOffset>
<feColorMatrix type="matrix" values="0 0 0 0 0.0666667 0 0 0 0 0.0509804 0 0 0 0 0.0901961 0 0 0 0.75 0"></feColorMatrix>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_12"></feBlend>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_12" result="shape"></feBlend>
</filter>
<pattern id="pattern1_2_12" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image0_2_12" transform="translate(-0.423077) scale(0.00192308)"/>
</pattern>
<filter id="filter1_d_2_12" x="20.4124" y="134.864" width="219.473" height="55.6922" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"></feFlood>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"></feColorMatrix>
<feOffset dy="3"></feOffset>
<feColorMatrix type="matrix" values="0 0 0 0 0.0901961 0 0 0 0 0.0588235 0 0 0 0 0.12549 0 0 0 0.9 0"></feColorMatrix>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_12"></feBlend>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_12" result="shape"></feBlend>
</filter>
<filter id="filter2_d_2_12" x="21" y="607" width="348" height="364" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"></feFlood>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"></feColorMatrix>
<feOffset dy="4"></feOffset>
<feGaussianBlur stdDeviation="0.5"></feGaussianBlur>
<feColorMatrix type="matrix" values="0 0 0 0 0.0784314 0 0 0 0 0.0509804 0 0 0 0 0.0941176 0 0 0 0.75 0"></feColorMatrix>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_12"></feBlend>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_12" result="shape"></feBlend>
</filter>
<pattern id="pattern2_2_12" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image1_2_12" transform="matrix(0.00199533 0 0 0.00192308 -0.457759 0)"/>
</pattern>










<pattern id="pattern10_2_12" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image3_2_12" transform="scale(0.00195312)"/>
</pattern>
<filter id="filter6_d_2_12" x="324" y="2" width="44" height="46" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"></feFlood>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"></feColorMatrix>
<feOffset dy="2"></feOffset>
<feColorMatrix type="matrix" values="0 0 0 0 0.0666667 0 0 0 0 0.0509804 0 0 0 0 0.0901961 0 0 0 0.75 0"></feColorMatrix>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_12"></feBlend>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_12" result="shape"></feBlend>
</filter>
<pattern id="pattern11_2_12" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image0_2_12" transform="translate(-0.423077) scale(0.00192308)"/>
</pattern>
<filter id="filter7_d_2_12" x="21" y="970" width="348" height="247" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"></feFlood>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"></feColorMatrix>
<feOffset dy="4"></feOffset>
<feGaussianBlur stdDeviation="0.5"></feGaussianBlur>
<feColorMatrix type="matrix" values="0 0 0 0 0.0784314 0 0 0 0 0.0509804 0 0 0 0 0.0941176 0 0 0 0.75 0"></feColorMatrix>
<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_2_12"></feBlend>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_2_12" result="shape"></feBlend>
</filter>
<pattern id="pattern12_2_12" patternContentUnits="objectBoundingBox" width="1" height="1">
<use xlink:href="#image1_2_12" transform="matrix(0.00134504 0 0 0.00192308 -0.14562 0)"/>
</pattern>




<radialGradient id="paint0_radial_2_12" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(195 439.52) scale(187)">
<stop stop-color="#6A20D1" stop-opacity="0.56"></stop>
<stop offset="0.62" stop-color="#4E1F92" stop-opacity="0.39"></stop>
<stop offset="1" stop-color="#2A1244" stop-opacity="0"></stop>
</radialGradient>
<radialGradient id="paint1_radial_2_12" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(195 427.52) scale(187)">
<stop stop-color="#6A20D1" stop-opacity="0.56"></stop>
<stop offset="0.62" stop-color="#4E1F92" stop-opacity="0.39"></stop>
<stop offset="1" stop-color="#2A1244" stop-opacity="0"></stop>
</radialGradient>
<clipPath id="clip0_2_12">
<rect width="390" height="1509" fill="white"></rect>
</clipPath>
<clipPath id="clip1_2_12">
<rect width="133" height="38" fill="white" transform="translate(22 17)"></rect>
</clipPath>
<clipPath id="clip2_2_12">
<rect width="346" height="197" fill="white" transform="translate(22 103)"></rect>
</clipPath>
<clipPath id="clip3_2_12">
<rect width="168" height="13" fill="white" transform="translate(22 103)"></rect>
</clipPath>
<clipPath id="clip4_2_12">
<rect width="13" height="13" fill="white" transform="translate(22 103)"></rect>
</clipPath>
<use href="#ini-cel-c1" id="stroke0_2_12"/>
<clipPath id="clip5_2_12">
<rect width="346" height="274" fill="white" transform="translate(22 308)"></rect>
</clipPath>
<clipPath id="clip6_2_12">
<rect width="346" height="274" fill="white" transform="translate(22 308)"></rect>
</clipPath>
<clipPath id="clip7_2_12">
<rect width="346" height="646" fill="white" transform="translate(22 602)"></rect>
</clipPath>
<clipPath id="clip8_2_12">
<rect x="22" y="607" width="346" height="359" rx="7" fill="white"></rect>
</clipPath>







<clipPath id="clip16_2_12">
<path d="M22 1248H368V1487H22V1248Z" fill="white"></path>
</clipPath>
<clipPath id="clip17_2_12">
<rect width="346" height="136" fill="white" transform="translate(22 1267)"></rect>
</clipPath>
<clipPath id="clip18_2_12">
<rect width="346" height="36" fill="white" transform="translate(22 1267)"></rect>
</clipPath>
<clipPath id="clip19_2_12">
<rect width="346" height="36" fill="white" transform="translate(22 1317)"></rect>
</clipPath>
<clipPath id="clip20_2_12">
<rect width="346" height="36" fill="white" transform="translate(22 1367)"></rect>
</clipPath>
<clipPath id="clip21_2_12">
<rect width="14" height="14" fill="white" transform="translate(245 1428)"></rect>
</clipPath>

<clipPath id="clip23_2_12">
<rect width="346" height="274" fill="white" transform="translate(22 296)"></rect>
</clipPath>





<image id="image0_2_12" width="960" height="520" preserveAspectRatio="none" href="inicio/fundo.webp"></image>
<image id="image1_2_12" width="960" height="520" preserveAspectRatio="none" href="inicio/papel.webp"></image>

<image id="image3_2_12" width="512" height="512" preserveAspectRatio="none" href="inicio/mascote.webp"></image>
</defs>
</svg>`, moldura: `<svg class="ini-moldura" aria-hidden="true" focusable="false" viewBox="0 0 390 1509" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg"><path vector-effect="non-scaling-stroke" opacity="0.66" d="M14 23L21 14L70.56 16L77.56 15L151.08 13L160.08 15L195 14L229.92 15L238.92 13L312.44 15L319.44 16L369 14L376 23L376 495.71L375 501.71L376 1075.64L374 1081.64L375 1487L368 1492L326.76 1495L259.9 1493L249.9 1495L195 1495L140.1 1495L130.1 1493L63.24 1495L22 1492L15 1487L16 1081.64L14 1075.64L15 501.71L14 495.71L14 23Z" stroke-width="1.15" stroke="#AF805D"></path><path vector-effect="non-scaling-stroke" opacity="0.44" d="M18.5 76V1429M371.5 76V1429M69 19.5H321M69 1489.5H321" stroke-width="0.7" stroke="#A96B6B"></path></svg>` },
};
// os sistemas do desenho, na ordem dele (o que não está em SISTEMAS aparece como "chegando")
const CARDS_INICIO = [
  { id: 'cpr', nome: 'Cyberpunk RED', sub: 'Futuro distópico', icone: `<svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><path fill="#2e1735" fill-rule="evenodd" d="M239.5 89.2L238 88.0L235.2 89.2L231 92.2L230 93.8L230.2 94.5L231.8 95.8L234.5 94.5L238.8 91.5L239.8 90.0ZM54.2 129.2L54.2 130.5L57 132.8L57 151.0L56 152.5L48 160.2L47 161.8L47 234.0L48 235.8L48.2 241.5L53 241.8L54.8 240.8L63 240.8L64.8 239.8L69 239.8L70.8 240.8L73 240.8L74.8 241.8L77 241.8L78.8 242.8L82 242.8L83.8 243.8L86 243.8L87.8 244.8L90 244.8L91.8 245.8L98 245.8L99.8 244.8L106 244.8L107.8 243.8L114 243.8L115.8 242.8L122 242.8L123.8 241.8L127 241.8L128.8 242.8L133 242.8L134.8 243.8L139 243.8L140.8 244.8L144 244.8L145.8 245.8L150 245.8L151.8 246.8L156 246.8L157.8 247.8L162 247.8L163.8 246.8L166 246.8L167.8 245.8L171 245.8L172.8 244.8L176 244.8L177.8 243.8L180 243.8L181.8 242.8L185 242.8L186.8 241.8L195 241.8L196.8 242.8L213 242.8L214.8 243.8L227 243.8L228.8 242.8L234 242.8L235.8 241.8L241 241.8L242.8 240.8L248 240.8L249.8 239.8L251.5 239.5L251.8 224.8L250.8 223.0L250.8 171.8L249.8 170.2L248 169.0L241.8 169.0L240.8 168.0L240.5 129.2L237.8 125.2L233.8 121.5L230.8 116.2L226.5 113.2L223.8 112.0L222 113.8L222.5 115.8L220 118.2L218 121.5L214 125.2L211 129.8L211 168.0L210 169.0L205.8 169.0L204.2 170.0L203 171.8L203 227.0L202 228.0L200.8 228.0L198.8 226.0L198.8 147.8L199.8 146.8L202.5 146.5L204.8 144.0L204.8 127.8L203.8 126.2L202 125.0L167.8 125.0L167 124.5L166.8 95.8L165.5 93.2L163.8 91.5L162.5 89.2L160.8 87.5L159.5 85.2L154 78.5L153.8 75.8L152.8 74.0L152.8 72.8L151.8 71.0L151.8 68.8L150.8 67.0L150.8 64.8L148.8 60.0L148.8 57.8L146.5 55.2L145.2 55.2L143.2 57.2L143 60.2L142.2 61.0L139.8 57.0L139.8 55.8L138.5 53.2L137.2 53.2L137 55.0L135 58.8L134.8 60.5L133.5 61.8L129 64.0L127.8 64.0L125.2 65.2L125.2 66.5L127 66.8L130.8 68.8L132 68.8L133.8 70.2L136 74.8L136 76.0L137.2 78.5L138.5 78.5L138.8 76.8L140.8 73.0L141 71.2L142 70.2L143 71.0L143 80.0L139.2 85.2L137.8 88.5L134.2 93.2L133 95.8L133 226.0L132.5 226.8L131.2 226.8L130.8 226.0L130.8 115.8L129.5 113.2L120 99.5L119.2 97.8L119.2 97.0L122.5 92.5L123.8 90.0L123.5 89.2L122 88.0L121.2 88.2L119.2 90.2L116.5 94.8L111.2 97.2L109.5 98.8L106.2 100.2L104.5 101.8L99.2 104.2L97.5 105.8L94.2 107.2L90.2 110.0L89.2 111.2L89 155.8L88.2 156.5L85.2 155.0L80.8 150.0L80.8 127.8L79.5 126.0L78 125.0L64.8 125.0L64 124.5L63.5 123.2L61.8 122.0L60.2 123.0ZM135 236.0L133 238.0L125.8 238.0L124 239.0L115.8 239.0L114.8 237.8L116.8 235.8L124 235.8L125.8 234.8L134 234.8ZM243 234.0L241 236.0L238.8 236.0L237 237.0L233.8 237.0L232 238.0L229.8 238.0L228 239.0L223.8 239.0L222.8 237.8L224.8 235.8L227 235.8L228.8 234.8L232 234.8L233.8 233.8L236 233.8L237.8 232.8L242 232.8ZM203 234.0L201 236.0L192.8 236.0L191 237.0L181.8 237.0L180.8 235.8L182.8 233.8L191 233.8L192.8 232.8L202 232.8ZM56.8 233.8L58.8 231.8L81 231.8L82.8 233.2L83 234.0L81 236.0L58.8 236.0L57 234.5ZM193 222.0L191 224.0L189.8 224.0L185 226.0L182.8 226.0L178 228.0L175.8 228.0L174 229.0L171.8 229.0L170.8 227.8L172.8 225.8L174 225.8L178.8 223.8L181 223.8L182.8 222.8L184 222.8L188.8 220.8L192 220.8ZM229 213.2L229.8 212.8L231 212.8L241.5 218.0L242.8 219.2L242.8 220.5L242 221.0L240.8 221.0L230.2 215.8L229 214.5ZM120.8 213.2L120.8 214.5L119 216.0L117.8 216.0L116 217.0L114.8 217.0L113 218.0L111.8 218.0L110 219.0L108.8 219.0L107 220.0L105.8 220.0L104 221.0L102.8 221.0L98 223.0L95.8 223.0L95 222.5L95 221.2L96.8 219.8L98 219.8L99.8 218.8L101 218.8L102.8 217.8L104 217.8L105.8 216.8L107 216.8L108.8 215.8L110 215.8L111.8 214.8L113 214.8L117.8 212.8L120 212.8ZM214.2 208.0L221 207.8L221.8 208.2L222 217.0L221.5 217.8L214.8 218.0L214 217.5L213.8 208.8ZM178.2 200.0L185 199.8L185.8 200.2L186 211.0L185.5 211.8L178.8 212.0L178 211.5L177.8 200.8ZM58.2 200.0L65 199.8L65.8 200.2L66 209.0L65.5 209.8L58.8 210.0L58 209.5L57.8 200.8ZM99.8 198.8L100.8 197.8L119 197.8L120 198.8L120 203.0L119 204.0L100.8 204.0L99.8 203.0ZM144.8 189.8L155 189.8L156 190.8L156 217.0L155 218.0L144.8 218.0L143.8 217.0L143.8 190.8ZM232.8 181.8L239 181.8L240 182.8L240 197.0L239 198.0L232.8 198.0L231.8 197.0L231.8 182.8ZM214.8 181.8L221 181.8L222 182.8L222 197.0L221 198.0L214.8 198.0L213.8 197.0L213.8 182.8ZM72.8 181.8L77 181.8L78 182.8L78 195.0L77 196.0L72.8 196.0L71.8 195.0L71.8 182.8ZM178.2 178.0L185 177.8L185.8 178.2L186 189.0L185.5 189.8L178.8 190.0L178 189.5L177.8 178.8ZM114.8 171.8L119 171.8L120 172.8L120 181.0L119 182.0L114.8 182.0L113.8 181.0L113.8 172.8ZM144.2 168.0L155 167.8L155.8 168.2L156 179.0L155.5 179.8L144.8 180.0L144 179.5L143.8 168.8ZM58.8 167.8L65 167.8L66 168.8L66 187.0L65 188.0L58.8 188.0L57.8 187.0L57.8 168.8ZM72.8 159.8L77 159.8L78 160.8L78 171.0L77 172.0L72.8 172.0L71.8 171.0L71.8 160.8ZM220.2 158.0L229 157.8L229.8 158.2L230 167.0L229.5 167.8L220.8 168.0L220 167.5L219.8 158.8ZM178.2 156.0L185 155.8L185.8 156.2L186 167.0L185.5 167.8L178.8 168.0L178 167.5L177.8 156.8ZM114.8 149.8L119 149.8L120 150.8L120 159.0L119 160.0L114.8 160.0L113.8 159.0L113.8 150.8ZM167.2 147.0L168.5 147.0L169 147.8L169 229.0L168.5 229.8L167.2 229.8L166.8 229.0L166.8 147.8ZM144.2 146.0L155 145.8L155.8 146.2L156 157.0L155.5 157.8L144.8 158.0L144 157.5L143.8 146.8ZM220.2 138.0L229 137.8L229.8 138.2L230 147.0L229.5 147.8L220.8 148.0L220 147.5L219.8 138.8ZM175.8 136.8L176.8 135.8L193 135.8L194 136.8L194 141.0L193 142.0L176.8 142.0L175.8 141.0ZM114.8 127.8L119 127.8L120 128.8L120 137.0L119 138.0L114.8 138.0L113.8 137.0L113.8 128.8ZM144.2 124.0L155 123.8L155.8 124.2L156 135.0L155.5 135.8L144.8 136.0L144 135.5L143.8 124.8ZM107.2 116.2L108 117.0L108 183.0L107 184.0L100.8 184.0L99.8 183.0L99.8 120.8L101.2 119.0ZM144.2 102.0L155 101.8L155.8 102.2L156 113.0L155.5 113.8L144.8 114.0L144 113.5L143.8 102.8ZM110 48.0L95.2 48.2L90.2 55.2L88.8 58.5L87.2 60.2L82.8 68.5L79.2 73.2L77.8 76.5L76.2 78.2L74.8 81.5L73.2 83.2L72 85.8L72.2 86.5L73.8 87.8L76 87.8L77.8 86.8L84 86.8L85.8 85.8L87 87.0L86 88.8L86 90.0L84 93.8L84 95.0L83 96.8L83 98.0L81 101.8L81 103.0L80 104.8L80 106.0L78 109.8L78 111.0L76 115.8L76.2 116.5L77.8 117.8L79.5 116.8L81.8 114.5L83.8 111.2L85.8 109.5L87.8 106.2L90.8 103.5L92 101.2L94.8 98.5L96.8 95.2L99.8 92.5L101 90.2L103.8 87.5L105.8 84.2L108.8 81.5L110 79.2L112.8 76.5L115.8 72.0L114.5 70.2L112.8 70.0L111 71.0L107.8 71.0L106 72.0L103.8 72.0L102 73.0L101 73.0L100.2 72.2L106 60.2L107.5 58.5L111.8 50.0L111.5 49.2ZM105.8 51.8L106.5 52.5L106 54.0L104.2 56.2L98.8 67.5L97.2 69.2L94 76.0L95.2 77.5L97 77.8L98.8 76.8L101 76.8L102.8 75.8L106.2 75.8L107.2 75.0L108 75.0L108.5 75.5L106.8 77.5L105 80.5L103 82.2L101 85.5L98 88.2L96 91.5L94 93.2L92 96.5L89 99.2L87.8 101.5L85.8 103.5L85.2 103.5L84.8 103.0L84.8 101.8L85.8 100.0L85.8 98.8L87.8 95.0L87.8 93.8L88.8 92.0L88.8 90.8L90.8 87.0L90.8 85.8L91.8 83.8L90 82.0L88.8 82.0L87 83.0L80.8 83.0L79 84.0L77.8 82.8L79 80.2L80.5 78.5L82 75.2L85.5 70.5L87 67.2L88.5 65.5L90 62.2L91.5 60.5L93 57.2L95.8 53.2L97.8 51.8Z"/><path fill="#c57691" stroke="#c57691" stroke-width="1.2" stroke-linejoin="round" fill-rule="evenodd" d="M134.8 236.0L134 235.0L125.8 235.0L124 236.0L116.8 236.0L115 237.8L115.8 238.8L124 238.8L125.8 237.8L133 237.8ZM242.8 234.0L242 233.0L237.8 233.0L236 234.0L233.8 234.0L232 235.0L228.8 235.0L227 236.0L224.8 236.0L223 237.8L223.8 238.8L228 238.8L229.8 237.8L232 237.8L233.8 236.8L237 236.8L238.8 235.8L241 235.8ZM202.8 234.0L202 233.0L192.8 233.0L191 234.0L182.8 234.0L181 235.8L181.8 236.8L191 236.8L192.8 235.8L201 235.8ZM57 233.8L57.2 234.5L58.8 235.8L81 235.8L82.8 234.0L82.5 233.2L81 232.0L58.8 232.0ZM192.8 222.0L192 221.0L188.8 221.0L187 222.0L185.8 222.0L181 224.0L178.8 224.0L177 225.0L175.8 225.0L174 226.0L172.8 226.0L171 227.8L171.8 228.8L174 228.8L175.8 227.8L178 227.8L182.8 225.8L185 225.8L186.8 224.8L188 224.8L189.8 223.8L191 223.8ZM229.2 213.2L229 214.0L230.2 215.5L240.8 220.8L242.5 220.5L242.8 219.8L241.5 218.2L231 213.0ZM120.5 213.2L117.8 213.0L116 214.0L114.8 214.0L113 215.0L111.8 215.0L110 216.0L108.8 216.0L107 217.0L105.8 217.0L104 218.0L102.8 218.0L101 219.0L99.8 219.0L98 220.0L96.8 220.0L95.2 221.2L95.2 222.5L98 222.8L99.8 221.8L101 221.8L102.8 220.8L104 220.8L105.8 219.8L107 219.8L108.8 218.8L110 218.8L111.8 217.8L113 217.8L114.8 216.8L116 216.8L117.8 215.8L119 215.8L120.5 214.5ZM214.2 208.2L214.2 217.5L221.5 217.5L221.5 208.2ZM178.2 200.2L178.2 211.5L185.5 211.5L185.5 200.2ZM58.2 200.2L58.2 209.5L65.5 209.5L65.5 200.2ZM100 198.8L100 203.0L100.8 203.8L119 203.8L119.8 203.0L119.8 198.8L119 198.0L100.8 198.0ZM144.8 190.0L144 190.8L144 217.0L144.8 217.8L155 217.8L155.8 217.0L155.8 190.8L155 190.0ZM232.8 182.0L232 182.8L232 197.0L232.8 197.8L239 197.8L239.8 197.0L239.8 182.8L239 182.0ZM214.8 182.0L214 182.8L214 197.0L214.8 197.8L221 197.8L221.8 197.0L221.8 182.8L221 182.0ZM72.8 182.0L72 182.8L72 195.0L72.8 195.8L77 195.8L77.8 195.0L77.8 182.8L77 182.0ZM178.2 178.2L178.2 189.5L185.5 189.5L185.5 178.2ZM114.8 172.0L114 172.8L114 181.0L114.8 181.8L119 181.8L119.8 181.0L119.8 172.8L119 172.0ZM144.2 168.2L144.2 179.5L155.5 179.5L155.5 168.2ZM58.8 168.0L58 168.8L58 187.0L58.8 187.8L65 187.8L65.8 187.0L65.8 168.8L65 168.0ZM72.8 160.0L72 160.8L72 171.0L72.8 171.8L77 171.8L77.8 171.0L77.8 160.8L77 160.0ZM220.2 158.2L220.2 167.5L229.5 167.5L229.5 158.2ZM178.2 156.2L178.2 167.5L185.5 167.5L185.5 156.2ZM114.8 150.0L114 150.8L114 159.0L114.8 159.8L119 159.8L119.8 159.0L119.8 150.8L119 150.0ZM144.2 146.2L144.2 157.5L155.5 157.5L155.5 146.2ZM220.2 138.2L220.2 147.5L229.5 147.5L229.5 138.2ZM176 136.8L176 141.0L176.8 141.8L193 141.8L193.8 141.0L193.8 136.8L193 136.0L176.8 136.0ZM114.8 128.0L114 128.8L114 137.0L114.8 137.8L119 137.8L119.8 137.0L119.8 128.8L119 128.0ZM144.2 124.2L144.2 135.5L155.5 135.5L155.5 124.2ZM107.2 116.5L101.2 119.2L100 120.8L100 183.0L100.8 183.8L107 183.8L107.8 183.0L107.8 117.0ZM144.2 102.2L144.2 113.5L155.5 113.5L155.5 102.2ZM207 54.0L204.2 54.2L201.8 59.5L200.2 61.2L194.8 72.5L193.2 74.2L190 80.8L190 83.0L190.8 83.8L195 83.8L196.8 82.8L199 82.8L200.8 81.8L202.5 82.0L203 83.0L194 100.8L194 103.0L194.8 103.8L197.5 103.5L209.8 79.0L209.8 76.8L209 76.0L204.8 76.0L203 77.0L200.8 77.0L199 78.0L198 78.0L197.2 77.2L203 65.2L204.5 63.5L207.8 57.0L207.8 54.8ZM105.8 52.0L97.8 52.0L96 53.2L93.2 57.2L91.8 60.5L90.2 62.2L88.8 65.5L87.2 67.2L85.8 70.5L82.2 75.2L80.8 78.5L79.2 80.2L78 82.8L79 83.8L80.8 82.8L87 82.8L88.8 81.8L90 81.8L92 83.8L91 85.8L91 87.0L89 90.8L89 92.0L88 93.8L88 95.0L86 98.8L86 100.0L85 101.8L85.2 103.2L85.8 103.2L87.5 101.5L88.8 99.2L91.8 96.5L93.8 93.2L95.8 91.5L97.8 88.2L100.8 85.5L102 83.2L104.8 80.5L106.5 77.5L108.2 75.5L107.2 75.2L106.2 76.0L102.8 76.0L101 77.0L98.8 77.0L97 78.0L95.2 77.8L93.8 76.0L97 69.2L98.5 67.5L104 56.2L105.5 54.5L106.2 52.8Z"/></svg>` },
  { id: 'dnd', nome: 'Dungeons & Dragons', sub: 'Fantasia épica', icone: `<svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><path fill="#2e1735" fill-rule="evenodd" d="M121.5 191.2L121 192.0L124.2 195.8L125.5 196.8L126.2 196.8L126.8 195.8L122.5 191.2ZM121.5 179.2L121 180.0L125.2 184.5L126.2 184.5L126.8 183.8L125.8 182.2L122.5 179.2ZM225.5 52.2L223 51.0L212.8 51.0L211 52.0L206.8 52.0L205 53.0L203.8 53.0L202 54.0L200.8 54.0L194.2 57.2L190.2 60.0L188.5 61.8L186.2 63.0L183 66.2L181.8 68.5L180 70.0L178 69.0L176.8 69.0L175 68.0L173.8 68.0L172 67.0L170.8 67.0L169 66.0L167.8 66.0L166 65.0L164 66.2L163 68.0L164 69.8L164 73.0L165 74.8L165 77.0L166 78.8L166 82.0L167 83.8L167 85.0L166 86.5L162 90.2L159.2 94.2L157 98.8L157 100.0L155 104.8L155 107.0L154 108.8L154 117.0L155 118.8L155 122.0L156 123.8L156 125.0L157 126.8L157 128.0L159 131.8L159 140.0L158 141.0L153.8 141.0L153 140.5L152.8 129.8L150.5 127.2L133.8 127.0L131.2 129.2L131 133.2L130.2 134.0L126 129.5L125.5 128.2L124 126.5L123.8 124.8L122.8 123.0L122.8 111.8L123.8 110.0L123.8 108.8L127 102.2L130.8 98.5L132.2 96.0L134.5 94.8L137.2 91.8L143.5 87.5L143.5 84.2L141 83.0L134.8 83.0L133 82.0L129.8 82.0L128 81.0L125.8 81.0L124 80.0L122.8 80.0L121 79.0L119.8 79.0L118 78.0L116.8 78.0L106.2 72.8L99.2 68.0L97.5 66.0L94.2 64.0L89.8 59.5L87.8 56.2L85.5 54.2L82.2 54.2L81 56.8L81 60.0L80 61.8L80 66.0L79 67.8L79 73.0L78 74.8L78 102.0L79 103.8L79 108.0L80 109.8L80 112.0L81 113.8L81 115.0L83 118.8L83 120.0L88.5 130.0L88 131.8L88 136.0L87 137.8L86.8 139.5L85.5 140.5L84.8 139.8L84.8 129.8L83.5 128.0L81.8 127.0L79.2 128.2L76.5 131.0L73.2 133.0L68 138.2L66.8 140.5L61.2 147.2L55 159.8L55 161.0L53 165.8L53 168.0L52 169.8L52 175.0L51 176.8L51 188.0L52 189.8L52 195.0L53 196.8L53 199.0L54 200.8L54 202.0L55 203.8L55 205.0L56 206.8L56 208.0L61.2 218.5L64 222.5L65.8 224.2L67 226.5L68.5 228.0L68.5 229.8L70 231.2L71.8 231.2L80.2 237.5L87.5 241.0L88.8 242.2L89 244.0L90 245.2L91.8 244.8L96 244.8L97.8 245.8L99 245.8L103.8 247.8L106 247.8L107.8 248.8L110 248.8L111.8 249.8L115 249.8L116.8 250.8L122 250.8L123.8 251.8L151 251.8L152.8 250.8L159 250.8L160.8 249.8L164 249.8L165.8 248.8L169 248.8L170.8 247.8L173 247.8L174.8 246.8L176 246.8L177.8 245.8L179 245.8L180.8 244.8L182 244.8L183.8 243.8L185 243.8L188.8 241.8L190 241.8L204.5 234.5L211.5 229.8L214.2 227.0L216.5 225.8L223.8 218.5L225 216.2L227.5 213.5L229 210.2L230.5 208.5L233 203.2L234.2 202.0L237 201.8L238.8 200.8L240 200.8L241.8 199.8L243 199.8L244.5 198.8L245.2 197.8L245.2 197.0L244 195.5L241.5 190.2L240 188.5L238.5 185.5L238.2 184.0L239.2 182.8L242.5 180.8L245.2 177.8L248.5 175.5L248.8 172.8L248.5 172.2L243.2 169.8L241.5 168.2L236.2 165.8L235.8 165.0L235.8 163.8L237.8 159.0L237.8 156.8L238.8 155.0L238.8 153.8L240.8 149.0L240.5 145.2L239.8 144.5L236.8 145.0L235 146.0L232.8 146.0L228 148.0L225.8 148.0L224.2 147.0L212.2 134.8L213 133.8L221 133.8L222.8 132.8L224 132.8L225.8 131.8L227 131.8L228.8 130.8L230 130.8L234.5 128.5L235.5 127.5L235.5 124.2L226.8 124.0L225 123.0L220.8 123.0L219 122.0L216.8 122.0L215 121.0L213.8 121.0L209.2 118.8L205.2 116.0L199.8 110.5L195.8 104.0L195.8 102.2L196.2 101.8L201 101.8L202.8 102.8L206 102.8L207.8 103.8L212 103.8L213.8 104.8L215 104.8L217.5 106.0L219.2 107.5L224.5 110.0L226 111.2L228 114.8L228 116.0L230.2 120.5L231.8 121.8L233.5 120.5L233.8 118.8L231.8 115.0L231.8 113.8L230.8 112.0L231 111.2L231.8 110.8L233 110.8L234.8 109.8L236 109.8L237.8 108.8L240 108.8L242.5 107.5L243.5 106.5L243.8 105.8L242.5 104.2L240.8 104.0L239 105.0L236.8 105.0L232 107.0L229.8 107.0L228 107.5L219.2 102.8L218.2 101.8L219 99.2L220.8 97.5L222 95.2L227.5 88.5L228.8 86.0L228.5 85.2L226 83.0L224.8 83.0L223 82.0L221.8 82.0L220 81.0L218.8 81.0L217 80.0L215.8 80.0L214 79.0L212.8 79.0L211 78.0L209.8 78.0L204.2 75.8L203.8 75.0L203.8 73.8L202.8 72.0L202.8 69.8L203.8 68.2L210.2 63.0L211.5 62.5L213.2 61.0L219.8 57.8L221 57.8L225.5 55.5ZM168 232.8L167.5 233.8L165.8 234.0L164 235.0L158.8 235.0L157 236.0L145.5 236.0L141.8 235.5L142 235.0L144.8 235.0L146.8 233.8L150 233.8L151.8 232.8L154 232.8L155.8 231.8L158 231.8L159.8 230.8L162 230.8L163.8 229.8L166.5 230.0ZM110.8 228.0L111.8 226.8L115 226.8L116.8 227.8L119 227.8L121 229.8L120 231.0L116.8 231.0L115 230.0L112.8 230.0ZM184 227.8L183.8 228.5L182 230.0L180.8 230.0L179 231.0L177.8 231.0L173 233.0L171.2 232.8L169.8 230.0L169.8 228.8L170.2 228.0L180.8 223.8L182.8 225.2ZM92.8 222.0L93.8 220.8L97 220.8L98.8 221.8L101 221.8L103 223.8L102 225.0L98.8 225.0L97 224.0L94.8 224.0ZM196.2 215.2L199.8 219.2L199.8 220.5L195.5 223.8L189 227.0L187.2 226.8L186 225.5L184.8 223.0L185 222.2L189.2 219.0L192.5 217.5L194.2 216.0ZM77.2 209.0L79.5 209.0L84 213.2L85 214.8L85 216.0L84.5 216.8L82.2 216.8L77.8 212.5L76.8 211.0L76.8 209.8ZM208 204.8L211.8 208.0L212.5 209.0L212.5 209.8L206.5 216.0L202.8 218.0L199.8 215.5L198.8 214.0L198.8 212.8L199.8 211.2L205.2 205.8L206.8 204.8ZM211.8 194.8L214 194.8L215.8 195.8L217 195.8L218.8 196.8L219.8 196.8L220.5 197.5L219.8 199.5L218.2 201.2L216.8 204.5L215 206.0L213.2 205.8L208.8 202.0L208.8 199.8L211 195.2ZM70 192.8L71.8 194.2L72 196.0L73 197.8L73 200.0L71.8 201.0L70 199.5L69.8 197.8L68.8 196.0L68.8 193.8ZM212 185.2L212.8 184.8L216 184.8L217.8 183.8L223.5 184.0L224 184.8L224 189.0L223 190.8L222.8 192.5L221.5 193.8L219.8 194.0L218 193.0L215.8 193.0L214 192.0L212.2 191.8L211.8 191.0ZM74.5 175.0L75 175.8L75 177.0L71.8 183.5L70.5 184.8L69.2 184.8L68.8 184.0L68.8 182.8L72 176.2L73.2 175.0ZM119 174.2L119.8 173.8L127.5 174.0L128 174.8L128 182.0L129.8 183.8L130.5 183.5L131.8 182.0L131.8 174.8L132.8 173.8L146.5 174.0L155.8 179.8L162.2 177.2L163 178.0L163 197.0L162.5 197.8L152.8 198.0L152 197.5L151.8 181.8L150 179.5L149.2 177.8L147.8 176.2L144.8 174.8L143 174.8L139.2 177.0L136 181.8L136 199.0L136.8 199.8L149 199.8L151.8 201.8L162.5 202.0L163 202.8L162.8 216.5L162 217.0L158.2 216.8L157.8 216.0L157.8 211.8L156.5 210.2L155.8 210.0L154 211.8L154 217.0L153.5 217.8L152.2 217.8L150.8 215.2L147.5 212.2L145 211.0L141.8 211.0L138.2 213.0L132.5 219.0L131 220.0L125.8 220.0L124 219.0L119.2 218.8L118.8 218.0L119 202.2L119.8 201.8L132 201.8L133.5 200.5L133.8 199.8L132 198.0L119.8 198.0L119 197.5ZM220.8 170.2L222 171.8L222 173.0L224 177.8L223.8 180.5L223 181.0L217.8 181.0L216 182.0L212.2 181.8L211.8 181.0L211.8 179.8L210.8 178.0L210.2 175.0L211.2 174.0L217.8 170.8ZM118.8 169.0L118.8 164.8L119.8 163.8L142 163.8L143 164.8L143 166.0L142 167.8L142 169.0L141 170.0L119.8 170.0ZM213 158.8L213.8 159.2L214.2 160.5L216 162.2L219 166.8L218.5 167.8L212 171.0L209 171.5L204.2 164.8L204.2 164.0L211.2 159.0ZM179 156.8L180.5 157.8L193.8 171.2L197 177.8L197 179.0L198 180.8L198 188.0L197 189.8L197 192.0L194.8 196.5L193 198.2L191 201.5L188.5 204.0L181.5 208.8L171 214.0L169.8 214.0L168.8 213.0L168.8 175.8L170.2 174.0L174.8 171.8L176 171.8L181.8 168.8L183.5 168.5L185.8 166.0L185 164.5L182.2 163.8L180 161.5L177.8 158.0ZM200.8 147.8L206.5 151.8L210 155.8L208.5 158.0L202.8 161.5L202 161.5L199.8 159.5L197.8 156.2L194.2 152.8L194.2 152.0L195.2 151.0ZM97.5 140.2L104.8 145.2L105 156.0L107 159.5L112 164.2L113 165.8L113 216.8L112.2 217.5L111 217.0L108.8 217.0L107 216.0L105.8 216.0L104 215.0L102.8 215.0L101 214.0L99.8 214.0L91.2 209.0L89.5 207.0L86.2 205.0L85 203.5L84.5 202.2L81 197.5L80.8 195.8L79.8 194.0L79.8 192.8L78.8 191.0L78.8 176.8L79.8 175.0L79.8 172.8L80.8 171.0L80.8 168.8L85 160.2L86.5 158.5L89 154.2L90.8 152.5L93.5 148.5L95.8 144.0L95.8 142.8ZM189.8 137.8L191 137.8L192.5 138.8L198.5 145.0L198.5 145.8L197.5 146.8L192.8 149.5L192 149.5L188.8 146.5L185.8 142.0L186 140.2ZM110.8 133.8L111.8 132.8L118 132.8L118.8 133.2L119 144.0L121.2 146.5L134 146.8L135.5 145.8L136.8 144.0L137 133.2L137.8 132.8L146 132.8L147 133.8L147 144.0L149.2 146.5L162 146.8L163.8 145.5L164.8 144.2L165 143.0L165.5 142.8L172 149.2L173 150.8L173 152.0L172.5 152.8L167.8 155.5L166.5 156.8L165.5 156.8L165.2 156.0L166.8 154.0L166.2 153.2L165.2 153.2L159.5 159.0L158 160.0L149.8 160.0L146 158.0L143 160.0L115.8 160.0L114.2 159.0L110.8 155.0ZM182.8 124.8L184 124.8L184.8 125.2L185 127.0L189 134.8L188.5 135.8L184 138.0L182 136.5L180.8 134.0L180.8 132.8L179.8 131.0L179.8 129.8L178.8 128.0L180.2 126.0ZM196 119.8L196.8 119.2L197.5 119.8L199 119.8L200.8 120.8L204 120.8L213.8 125.8L215 125.8L216.8 126.8L219 126.8L221 128.5L220.2 129.0L215.8 129.0L214 130.0L211.8 130.0L210 129.0L205.8 129.0L202.2 127.0L196 120.5ZM170 112.8L171.8 114.2L172 116.0L173 117.8L173 120.0L171.8 121.0L170 119.5L169.8 117.8L168.8 116.0L168.8 113.8ZM185.5 107.2L185.8 108.5L185 109.5L185 111.0L184 112.8L184 120.0L182.5 122.0L179.5 123.5L178.8 122.8L178.8 117.8L180.8 114.0L181 112.2L182.5 110.5L183 109.2L185 107.2ZM191.2 106.5L192 107.0L193 109.2L194.8 111.2L196 113.5L199.5 117.2L199 117.8L197 117.0L194 117.5L192 115.5L191.8 113.8L192.8 111.8L190.2 108.8L190.2 108.0ZM174.5 95.0L175 95.8L175 97.0L171.8 103.5L170.5 104.8L169.2 104.8L168.8 104.0L168.8 102.8L172 96.2L173.2 95.0ZM92 86.8L94 88.8L94 92.0L95 93.8L95 98.0L96 99.8L96 103.0L97 104.8L97 108.0L98 109.8L98 114.0L99 115.8L99 118.0L100.2 120.5L102 122.2L103.2 124.5L106 127.8L104.2 130.5L103 129.5L102.5 128.2L97 121.5L95.8 119.0L95.8 115.8L94.8 114.0L94.8 110.8L93.8 109.0L93.8 104.8L92.8 103.0L92.8 99.8L91.8 98.0L91.8 94.8L90.8 93.0L90.8 87.8ZM190.2 86.5L191 85.8L193 85.8L194.8 86.8L200 86.8L201.8 87.8L202.5 88.8L201.5 89.8L198.2 91.2L196.5 92.8L194 93.5L193 92.5ZM91.5 73.2L95.5 75.0L97.2 76.5L107.8 81.8L109 81.8L112.8 83.8L114 83.8L115.8 84.8L118 84.8L122.8 86.8L126 86.8L126.8 87.2L126.8 88.5L126 89.0L122.8 89.0L121 90.0L117.8 90.0L116 91.0L112.8 91.0L110.2 92.2L110 92.8L110 97.0L111 98.8L111 111.0L112 112.8L112 117.2L111.5 118.0L110 116.5L107.8 112.0L107.8 110.8L102.8 101.0L102.8 99.8L96.8 88.0L96.8 86.8L91.8 77.0L91.8 75.8L91 74.5L91 73.8ZM210 57.2L209.2 58.2L206.2 60.0L202 64.0L201 63.5L200.2 60.0L201.2 59.0L203.8 57.8L206 57.8L207.8 56.8L209.2 56.8Z"/><path fill="#ba9d68" stroke="#ba9d68" stroke-width="1.2" stroke-linejoin="round" fill-rule="evenodd" d="M167.8 232.8L166.5 230.2L163.8 230.0L162 231.0L159.8 231.0L158 232.0L155.8 232.0L154 233.0L151.8 233.0L150 234.0L146.8 234.0L144.8 235.2L142 235.5L157 235.8L158.8 234.8L164 234.8L165.8 233.8L167.5 233.5ZM111 228.0L112.8 229.8L115 229.8L116.8 230.8L120 230.8L120.8 229.8L119 228.0L116.8 228.0L115 227.0L111.8 227.0ZM182.5 225.2L180.8 224.0L170.2 228.2L170 230.0L171.2 232.5L173 232.8L174.8 231.8L176 231.8L177.8 230.8L179 230.8L180.8 229.8L182.5 229.5L183.8 228.0ZM93 222.0L94.8 223.8L97 223.8L98.8 224.8L102 224.8L102.8 223.8L101 222.0L98.8 222.0L97 221.0L93.8 221.0ZM199.5 219.2L196 215.5L186.2 221.2L185 223.0L186.2 225.5L187.2 226.5L189 226.8L195.5 223.5L197.2 222.0L198.5 221.5L199.8 220.0ZM77.2 209.2L77 211.0L78 212.5L82.2 216.5L84.5 216.5L84.8 214.8L83.8 213.2L79.5 209.2ZM208 205.0L206.8 205.0L205.2 206.0L200 211.2L199 212.8L199.2 214.5L201.2 216.8L202.8 217.8L206.5 215.8L212.2 209.8L212.2 209.0L211.5 208.0ZM211.8 195.0L211.2 195.2L209 199.8L209 202.0L213.2 205.5L215 205.8L216.5 204.5L218 201.2L219.5 199.5L220.2 197.5L219.8 197.0L218.8 197.0L217 196.0L215.8 196.0L214 195.0ZM70 193.0L69 193.8L69 196.0L70 197.8L70.2 199.5L71.8 200.8L72.8 200.0L72.8 197.8L71.8 196.0L71.5 194.2ZM212.2 185.2L212.2 191.5L214 191.8L215.8 192.8L218 192.8L219.8 193.8L221 193.8L222.5 192.5L222.8 190.8L223.8 189.0L223.5 184.2L217.8 184.0L216 185.0ZM74.5 175.2L73.8 175.0L72.2 176.2L69 182.8L69.2 184.5L70 184.8L71.5 183.5L74.8 177.0ZM119.2 174.2L119.2 197.5L132 197.8L134 199.8L133.8 200.5L132 202.0L119.2 202.2L119.2 218.5L124 218.8L125.8 219.8L131 219.8L132.5 218.8L138.2 212.8L141.8 210.8L145 210.8L147.5 212.0L151 215.2L152.2 217.5L153.5 217.5L153.8 211.8L155.8 209.8L156.5 210.0L158 211.8L158.2 216.5L162.5 216.5L162.5 202.2L151.8 202.0L149 200.0L136.8 200.0L135.8 199.0L135.8 181.8L138.8 177.2L143 174.5L144.8 174.5L147.8 176.0L149.5 177.8L150.2 179.5L152 181.8L152.2 197.5L162.5 197.5L162.8 178.0L162.2 177.5L155.8 180.0L146.5 174.2L132.8 174.0L132 174.8L132 182.0L130.5 183.8L129.8 184.0L127.8 182.0L127.5 174.2ZM121.5 191.0L122.5 191.0L126 194.2L127 195.8L126.2 197.0L125.5 197.0L121.8 193.5L120.8 192.0ZM121.5 179.0L122.5 179.0L126 182.2L127 183.8L126.2 184.8L125.2 184.8L121.8 181.5L120.8 180.0ZM220.8 170.5L217.8 171.0L211.2 174.2L210.5 175.0L211 178.0L212 179.8L212.2 181.5L216 181.8L217.8 180.8L223.5 180.5L223.8 177.8L222.8 176.0L222.8 174.8L221.8 173.0L221.8 171.8ZM119 169.0L119.8 169.8L141 169.8L141.8 169.0L141.8 167.8L142.8 166.0L142.8 164.8L142 164.0L119.8 164.0L119 164.8ZM213 159.0L211.2 159.2L204.5 164.0L204.5 164.8L209 171.2L212 170.8L218.5 167.5L218.8 166.8L216.5 163.2ZM200.8 148.0L195.2 151.2L194.5 152.0L194.5 152.8L198 156.2L200 159.5L202 161.2L202.8 161.2L208.5 157.8L209.8 155.8L206.5 152.0ZM189.8 138.0L186.2 140.2L186 142.0L189 146.5L192 149.2L192.8 149.2L197.5 146.5L198.2 145.8L198.2 145.0L192.5 139.0L191 138.0ZM111 133.8L111 155.0L112 156.5L115.8 159.8L143 159.8L145.8 157.8L149.8 159.8L158 159.8L159.5 158.8L165.2 153.0L166.2 153.0L167 154.0L165.5 156.0L165.5 156.5L166.5 156.5L167.8 155.2L169.5 154.5L172.8 152.0L172.8 150.8L171.8 149.2L165.5 143.0L164 145.5L162 147.0L149.2 146.8L146.8 144.0L146.8 133.8L146 133.0L137.2 133.2L137 144.0L136 145.5L134 147.0L121.2 146.8L118.8 144.0L118.5 133.2L111.8 133.0ZM182.8 125.0L180.2 126.2L179 128.0L180 129.8L180 131.0L182.2 136.5L184 137.8L188.5 135.5L188.8 134.8L184.8 127.0L184.5 125.2ZM196.2 119.8L196.2 120.5L202.2 126.8L205.8 128.8L210 128.8L211.8 129.8L214 129.8L215.8 128.8L220.8 128.5L219 127.0L216.8 127.0L215 126.0L213.8 126.0L204 121.0L200.8 121.0L199 120.0L197.5 120.0L196.8 119.5ZM170 113.0L169 113.8L169 116.0L170 117.8L170.2 119.5L171.8 120.8L172.8 120.0L172.8 117.8L171.8 116.0L171.5 114.2ZM185.5 107.5L185 107.5L183.2 109.2L182.8 110.5L181.2 112.2L181 114.0L179 117.8L179 122.8L179.5 123.2L182.5 121.8L183.8 120.0L183.8 112.8L184.8 111.0L184.8 109.5L185.5 108.5ZM191.2 106.8L190.5 108.8L193 111.8L192 113.8L192.2 115.5L194 117.2L197 116.8L199 117.5L199 116.8L195.8 113.5L194.5 111.2L192.8 109.2L192.2 107.8ZM174.5 95.2L173.8 95.0L172.2 96.2L169 102.8L169.2 104.5L170 104.8L171.5 103.5L174.8 97.0ZM92 87.0L91 87.8L91 93.0L92 94.8L92 98.0L93 99.8L93 103.0L94 104.8L94 109.0L95 110.8L95 114.0L96 115.8L96 119.0L97.2 121.5L99 123.2L100.2 125.5L102.8 128.2L103.2 129.5L104.2 130.2L105.8 127.8L103 124.5L101.8 122.2L100 120.5L98.8 118.0L98.8 115.8L97.8 114.0L97.8 109.8L96.8 108.0L96.8 104.8L95.8 103.0L95.8 99.8L94.8 98.0L94.8 93.8L93.8 92.0L93.8 88.8ZM190.5 86.5L193.2 92.5L194 93.2L196.5 92.5L198.2 91.0L201.5 89.5L202.2 88.8L201.8 88.0L200 87.0L194.8 87.0L193 86.0L191 86.0ZM91.5 73.5L91.2 74.5L92 75.8L92 77.0L97 86.8L97 88.0L103 99.8L103 101.0L108 110.8L108 112.0L110.2 116.5L111.5 117.8L111.8 112.8L110.8 111.0L110.8 98.8L109.8 97.0L109.8 92.8L110.2 92.0L112.8 90.8L116 90.8L117.8 89.8L121 89.8L122.8 88.8L126 88.8L126.5 88.5L126.5 87.2L122.8 87.0L118 85.0L115.8 85.0L114 84.0L112.8 84.0L109 82.0L107.8 82.0L97.2 76.8L95.5 75.2ZM209.8 57.2L207.8 57.0L206 58.0L203.8 58.0L201.2 59.2L200.5 60.0L201.2 63.5L202.5 63.5L206.2 59.8L209.2 58.0Z"/></svg>` },
  { id: 'op', nome: 'Ordem Paranormal', sub: 'Horror investigativo', icone: `<svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><path fill="#2e1735" fill-rule="evenodd" d="M147.8 230.0L147 230.8L146.8 233.5L142 240.0L144.2 244.5L145.8 246.2L147 248.8L147.2 250.5L148.2 251.8L150 252.8L152.5 250.5L152.8 248.8L157.8 239.8L153 233.5L152.5 230.2ZM206.2 206.0L205 207.8L206 209.5L218.2 221.8L219.8 222.8L221.5 221.8L222.8 220.0L221.8 218.2L209.5 206.0L208 205.0ZM93.5 206.0L92 205.0L90.2 206.0L78 218.2L77 220.0L78.2 221.8L79.8 222.8L81.5 221.8L93.8 209.5L94.8 207.8ZM173.2 167.2L173.2 168.5L174.8 169.8L176 169.8L177.8 170.8L180.5 170.5L180.5 169.2L179 168.0L177.8 168.0L176 167.0ZM120.5 167.2L117.8 167.0L116 168.0L114.8 168.0L113.2 169.2L113.2 170.5L116 170.8L117.8 169.8L119 169.8L120.5 168.5ZM200.5 153.2L198.2 153.2L196.5 155.0L193.2 157.0L191.2 159.2L191.2 160.5L193.5 160.5L195.2 158.8L198.5 156.8L200.5 154.5ZM97.2 153.2L97.2 154.5L99.2 156.8L101.5 158.0L104.2 160.5L106.5 160.5L106.5 159.2L104.5 157.0L102.2 155.8L99.5 153.2ZM113.2 151.2L113.2 152.5L115.2 154.5L118.8 156.8L120.5 156.5L120.5 155.2L118.5 153.2L115 151.0ZM239.8 142.0L233.5 146.8L230.2 147.2L230 152.0L230.8 152.8L233.5 153.0L240 157.8L244.5 155.5L246.2 154.0L248.8 152.8L250.5 152.5L251.8 151.5L252.8 149.8L250.5 147.2L248.8 147.0ZM59.8 142.0L55.2 144.2L53.5 145.8L51 147.0L49.2 147.2L48 148.2L47 150.0L49.2 152.5L51 152.8L60 157.8L66.2 153.0L69.5 152.5L69.8 147.8L69 147.0L66.2 146.8ZM90.5 147.0L90.5 147.5L91.5 147.5L93.5 146.5L95.2 145.0L111.8 136.8L113 136.8L114.8 135.8L116 135.8L117.8 134.8L119 134.8L123.8 132.8L126 132.8L127.8 131.8L129.5 132.0L130 133.0L128 136.8L128 139.0L127 140.8L127 144.0L126 145.8L126 154.0L127 155.8L127 159.0L128 160.8L128 163.0L132.2 171.5L138.2 177.8L143.8 180.8L146 180.8L148 182.0L151.8 182.0L153.8 180.8L156 180.8L161.5 177.8L165.8 173.5L168.5 169.5L171.8 163.0L171.8 160.8L172.8 159.0L173 157.2L173.8 156.8L175 156.8L178.5 154.5L180.8 152.0L180.5 151.2L178.8 151.0L176.5 152.8L174.8 153.5L173.8 152.8L173.8 145.8L172.8 144.0L172.8 140.8L171.8 139.0L171.8 136.8L169.8 133.0L170.2 132.0L172 131.8L173.8 132.8L176 132.8L177.8 133.8L179 133.8L180.8 134.8L182 134.8L183.8 135.8L185 135.8L188.8 137.8L190 137.8L204.5 145.0L206.2 146.5L208.2 147.5L209.2 147.5L209.2 147.0L201.5 139.0L199.2 137.8L196.5 135.0L189.5 130.2L179 125.0L177.8 125.0L176 124.0L174.8 124.0L170 122.0L166.8 122.0L165 121.0L159.8 121.0L156 119.0L153.8 119.0L151.8 117.8L148 117.8L146 119.0L143.8 119.0L140 121.0L134.8 121.0L133 122.0L129.8 122.0L128 123.0L126.8 123.0L125 124.0L123.8 124.0L122 125.0L120.8 125.0L110.2 130.2L108.5 131.8L104.2 134.2L102.5 136.0L99.2 138.0ZM158.8 133.8L161.5 134.0L164 136.8L163.8 139.5L161 142.0L158.2 141.8L155.5 138.8L155.8 136.5L157.2 134.8ZM149.8 126.8L151.8 128.2L153 130.8L153 132.0L154 133.8L154 135.0L155.2 137.0L155 141.0L156 142.8L156 157.0L155 158.8L155 163.0L154 164.8L154 166.0L153 167.8L153 169.0L151.8 171.5L150 173.0L148 171.5L146.8 169.0L146.8 167.8L144.8 163.0L144.8 158.8L143.8 157.0L143.8 142.8L144.8 141.0L144.8 136.8L145.8 135.0L145.8 133.8L146.8 132.0L146.8 130.8L148 128.2ZM221.5 78.0L220 77.0L218.2 78.0L206 90.2L205 92.0L206.2 93.8L207.8 94.8L209.5 93.8L221.8 81.5L222.8 79.8ZM78.2 78.0L77 79.8L78 81.5L90.2 93.8L91.8 94.8L93.5 93.8L94.8 92.0L93.8 90.2L81.5 78.0L80 77.0ZM149.8 47.0L147.2 49.2L147 51.0L144.8 55.5L143.2 57.2L142 59.8L143.5 62.0L143.5 62.8L140 68.8L140 75.0L141.5 78.0L140.8 79.0L138.8 79.0L137 80.0L133.8 80.0L132 81.0L130.8 81.0L130 80.5L129.5 79.2L127.8 78.0L126 79.8L126.5 81.8L125.5 82.8L123 84.0L121.8 84.0L113.2 88.2L111.8 89.5L111 89.5L108.8 86.5L106.2 87.2L106 88.0L107.2 90.2L107.5 91.8L103.5 96.0L102 97.0L100.8 97.0L98 95.0L96.2 96.0L95 98.0L96.8 100.2L97 102.0L96 103.5L93.8 105.5L93 105.5L92 104.5L90.5 102.0L88.2 100.8L86.5 99.0L84.2 97.8L82.5 96.0L80.2 94.8L78.5 93.0L74.5 90.2L73.2 90.2L72 92.0L73 93.8L73 97.0L74 98.8L74 102.0L75 103.8L75 107.0L76 108.8L76 111.0L83 124.8L83 126.0L82 127.8L82 129.0L80 133.8L80 137.0L79 138.8L79 146.0L76.8 148.5L76 148.5L74.8 147.5L74 148.0L74 151.8L74.8 152.2L76 151.2L76.8 151.2L79 153.8L79 161.0L80 162.8L80 166.0L81 167.8L81 170.0L82 171.8L82 173.0L84 176.8L84 178.0L88.2 186.5L93 193.5L96 196.2L97 197.8L97 199.0L95 201.8L95.2 202.5L97.8 204.8L100.8 202.8L102.5 203.0L107.5 208.0L106.5 211.8L108 213.2L108.8 213.2L111 210.2L112.5 210.5L115.2 212.5L121.8 215.8L123 215.8L125.5 217.0L126.5 218.0L126 219.8L126.2 220.5L127.8 221.8L129.2 221.2L131.8 223.8L146.8 223.8L148 225.8L151.8 225.8L153 223.8L168 223.8L169.5 222.8L171.5 220.5L171.8 219.8L171.2 218.5L172 217.8L173 217.8L176.8 215.8L178 215.8L186.5 211.5L188 210.2L188.8 210.2L191 213.2L193 212.8L193.8 211.8L192.5 209.5L192.2 208.0L196.2 203.8L197.8 202.8L199 202.8L202 204.8L204.5 202.5L204.8 201.8L203 199.5L202.8 197.8L203.8 196.2L206.8 193.5L209.5 189.5L215.8 178.0L215.8 176.8L216.8 175.0L216.8 173.8L217.8 172.0L217.8 170.8L219.8 166.0L219.8 162.8L220.8 161.0L220.8 153.8L223 151.2L223.8 151.2L225 152.2L225.8 151.8L225.8 148.0L225 147.5L223.8 148.5L223 148.5L220.8 146.0L220.8 138.8L219.8 137.0L219.8 133.8L218.8 132.0L218.8 129.8L217.8 128.0L217.8 126.8L216.8 125.0L216.8 123.8L218.5 121.5L222 114.2L223.8 112.0L223.8 108.8L224.8 107.0L224.8 103.8L225.8 102.0L225.8 98.8L226.8 97.0L226.8 93.8L227.8 91.8L226.5 90.2L225.2 90.2L221.2 93.0L219.5 94.8L217.2 96.0L215.5 97.8L213.2 99.0L211.5 100.8L209.2 102.0L207.8 104.5L206.8 105.5L206 105.5L203.8 103.5L202.8 102.0L202.8 100.8L204.8 98.0L204.5 97.2L202 95.0L199 97.0L197.8 97.0L196.2 96.0L192.2 91.8L193.2 88.0L191.8 86.5L191 86.5L189.8 88.5L188.8 89.5L188 89.5L186.2 88.8L184.5 87.2L178 84.0L176.8 84.0L175 83.0L172.8 82.5L171.2 81.2L171.8 79.8L170 78.0L169.2 78.2L167.2 80.5L166 80.0L162.8 80.0L161 79.0L157.2 78.8L156.8 77.8L158.8 74.0L158.8 70.8L156.5 66.2L154.8 63.8L157.8 59.8L155.5 55.2L154 53.5L152.8 51.0L152.5 49.2L151.5 48.0ZM148.8 195.8L151 195.8L152 196.8L152 213.0L151 214.0L148.8 214.0L147.8 213.0L147.8 196.8ZM213 164.0L213 165.0L212 166.8L212 169.0L211 170.8L211 172.0L204.8 184.5L203 186.2L201 189.5L199 191.2L197 194.5L193.5 198.0L182.5 205.8L174 210.0L172.8 210.0L171 211.0L169.8 211.0L167.8 210.0L165 212.0L164 211.5L163.8 188.8L164.2 188.0L166 187.8L167.8 186.8L170 186.8L171.8 185.8L174 185.8L175.8 184.8L177 184.8L178.8 183.8L180 183.8L194.5 176.5L205.5 168.8L209.2 165.0L212 163.2ZM86.8 164.0L87.8 163.2L90.2 165.5L92.5 166.8L94.2 168.8L105.2 176.5L117.8 182.8L119 182.8L122.8 184.8L124 184.8L125.8 185.8L128 185.8L129.8 186.8L132 186.8L133.8 187.8L135.5 188.0L136 188.8L135.8 211.5L135 212.0L132.8 212.0L130 210.0L127.8 211.0L115.2 204.8L113.5 203.0L110.2 201.0L108.5 199.0L105.2 197.0L101.8 193.5L94 182.5L89.8 174.0L89.8 172.8L88.8 171.0L88.8 169.8L87.8 168.0L87.8 166.8L86.8 165.0ZM201.2 127.2L202.5 127.0L210.5 131.0L211.8 132.2L213 134.8L213 135.8L212 136.5L209.5 134.2L207.2 133.0L204.2 130.0L203.2 129.8L201.2 127.8ZM98.5 127.2L98.5 127.8L96.5 129.8L94.2 131.0L90.5 134.8L87.8 136.5L86.8 135.8L86.8 134.8L88 132.2L89.2 131.0L97.2 127.0ZM83.8 149.8L84.8 148.2L94.2 138.8L97.5 136.8L100.2 134.0L114.8 124.8L116 124.8L121.8 121.8L123 121.8L127.8 119.8L130 119.8L131.8 118.8L134 118.8L135.8 117.8L141 117.8L142.8 116.8L157 116.8L158.8 117.8L164 117.8L165.8 118.8L168 118.8L169.8 119.8L172 119.8L173.8 120.8L175 120.8L176.8 121.8L178 121.8L192.5 129.0L196.5 131.8L198.2 133.5L200.5 134.8L202.2 136.8L205.5 138.8L215 148.2L216 150.0L215 151.5L205.5 161.0L202.2 163.0L199.5 165.8L185 175.0L183.8 175.0L178 178.0L176.8 178.0L172 180.0L169.8 180.0L168 181.0L165.8 181.0L164 182.0L158.8 182.0L157 183.0L142.8 183.0L141 182.0L135.8 182.0L134 181.0L131.8 181.0L130 180.0L127.8 180.0L126 179.0L124.8 179.0L123 178.0L121.8 178.0L107.2 170.8L103.2 168.0L101.5 166.2L99.2 165.0L97.5 163.0L94.2 161.0L84.8 151.5ZM216.5 112.5L216.8 114.5L216 115.5L216 118.0L215 119.8L214.5 122.0L213 123.5L211.2 122.8L210.2 121.8L210.2 121.0L214 115.2ZM85.2 112.5L87.8 115.2L91.5 121.0L91.5 121.8L90.5 122.8L88.8 123.5L87.2 122.0L86.8 119.8L85.8 118.0L85.8 115.5L85 114.5ZM148.8 93.8L151 93.8L152 94.8L152 109.0L151 110.0L148.8 110.0L147.8 109.0L147.8 94.8ZM158 86.2L158.8 85.8L160 85.8L161.8 86.8L165 86.8L167.8 89.8L169.8 88.8L172 88.8L184.5 95.0L186.2 96.8L189.5 98.8L191.2 100.8L194.5 102.8L198 106.2L199.2 108.5L201.8 111.2L203 113.8L198 123.8L198 124.5L197.5 125.0L196.8 125.0L194.5 123.2L182 117.0L180.8 117.0L177 115.0L175.8 115.0L174 114.0L171.8 114.0L170 113.0L167.2 112.8L165.8 111.0L165.8 95.8L164 94.0L158.8 94.0L158 93.5ZM141.8 86.2L141.8 93.5L141 94.0L135.8 94.0L134 95.8L134 111.0L132.5 112.8L129.8 113.0L128 114.0L125.8 114.0L124 115.0L122.8 115.0L121 116.0L119.8 116.0L105.2 123.2L103 125.0L102.2 125.0L101.8 124.5L101.8 123.8L96.8 113.8L98.8 110.2L100.8 108.5L102.8 105.2L106.2 101.8L117.2 94.0L125.8 89.8L128 89.2L130 89.8L132.2 88.0L134.8 86.8L138 86.8L139.8 85.8L141 85.8ZM149.5 60.2L151 61.8L151 63.0L152 64.8L152.2 66.5L155 69.8L155 75.0L154 76.5L151 79.0L148.8 79.0L146.2 77.8L143.8 75.5L142.8 74.0L142.8 70.8L145 66.2Z"/><path fill="#a792b3" stroke="#a792b3" stroke-width="1.2" stroke-linejoin="round" fill-rule="evenodd" d="M92 203.8L93 205.5L98.2 210.8L109.2 218.5L112.5 220.0L113 220.8L113 222.0L110 227.8L110 229.0L108 232.8L108 234.0L105 239.8L105 241.0L104 242.8L104 245.0L104.8 245.8L107.5 245.5L108.8 243.0L108.8 241.8L111.8 236.0L111.8 234.8L113.8 231.0L113.8 229.8L117 223.2L117.8 222.8L119 222.8L122.8 224.8L124 224.8L128.8 226.8L131 226.8L132.8 227.8L136 227.8L137.8 228.8L145 228.8L146.8 229.8L152 229.8L153.8 228.8L162 228.8L163.8 227.8L167 227.8L168.8 226.8L171 226.8L172.8 225.8L174 225.8L175.8 224.8L177 224.8L181.8 222.8L182.8 223.2L185 227.8L185 229.0L188 234.8L188 236.0L190 239.8L190 241.0L192.2 245.5L195 245.8L195.8 245.0L195.8 242.8L194.8 241.0L194.8 239.8L192.8 236.0L192.8 234.8L189.8 229.0L189.8 227.8L187.8 224.0L187.8 222.8L186.8 221.0L187.2 220.0L190.5 218.5L201.5 210.8L206.8 205.5L207.8 204.0L206.5 202.2L205.2 202.2L200.5 207.0L198.2 208.2L195.5 210.8L194.2 211.2L193.5 212.8L177 221.0L175.8 221.0L174 222.0L172.8 222.0L168 224.0L164.8 224.0L163 225.0L157.8 225.0L156 226.0L143.8 226.0L142 225.0L136.8 225.0L135 224.0L131.8 224.0L130 223.0L128.8 223.0L127 222.0L125.8 222.0L124 221.0L122.8 221.0L121 220.0L119.8 220.0L117.5 218.2L115.8 218.0L113.2 216.8L111.5 215.2L108.2 213.8L106.5 212.0L103.2 210.0L101.5 208.0L98.2 206.0L94.5 202.2L93.2 202.2ZM148.8 196.0L148 196.8L148 213.0L148.8 213.8L151 213.8L151.8 213.0L151.8 196.8L151 196.0ZM218 182.8L218.2 185.5L220.8 186.8L222 186.8L227.8 189.8L229 189.8L232.8 191.8L234 191.8L239.8 194.8L241 194.8L242.8 195.8L245 195.8L245.8 195.0L245.5 192.2L243 191.0L241.8 191.0L236 188.0L234.8 188.0L231 186.0L229.8 186.0L224 183.0L222.8 183.0L221 182.0L218.8 182.0ZM81.8 182.8L81 182.0L78.8 182.0L77 183.0L75.8 183.0L72 185.0L70.8 185.0L65 188.0L63.8 188.0L60 190.0L58.8 190.0L54.2 192.2L54 195.0L54.8 195.8L57 195.8L58.8 194.8L60 194.8L63.8 192.8L65 192.8L70.8 189.8L72 189.8L75.8 187.8L77 187.8L81.5 185.5ZM158.8 134.0L156 136.5L155.8 138.8L158.2 141.5L161 141.8L163.5 139.5L163.8 136.8L161.5 134.2ZM149.8 127.0L148.2 128.2L147 130.8L147 132.0L145 136.8L145 141.0L144 142.8L144 157.0L145 158.8L145 163.0L146 164.8L146 166.0L147 167.8L147 169.0L148.2 171.5L150 172.8L151.5 171.5L152.8 169.0L152.8 167.8L154.8 163.0L154.8 158.8L155.8 157.0L155.8 142.8L154.8 141.0L155 137.2L153.8 135.0L153.8 133.8L152.8 132.0L152.8 130.8L151.5 128.2ZM223.8 124.0L222.2 125.2L222 127.0L224 131.8L224 135.0L225 136.8L225 141.0L226 142.8L226 157.0L225 158.8L225 163.0L224 164.8L224 168.0L223 169.8L223 172.0L222 173.8L222.2 174.5L224 175.8L225.8 174.0L225.8 172.8L226.8 171.0L226.8 168.8L227.8 167.0L227.8 164.8L228.8 163.0L228.8 155.8L229.8 154.0L229.8 145.8L228.8 144.0L228.8 136.8L227.8 135.0L227.8 131.8L226.8 130.0L226.8 128.8L225.8 127.0L225.5 125.2ZM75.8 124.0L74 125.8L74 127.0L73 128.8L73 131.0L72 132.8L72 135.0L71 136.8L71 144.0L70 145.8L70 154.0L71 155.8L71 163.0L72 164.8L72 168.0L73 169.8L73 171.0L74 172.8L74.2 174.5L76 175.8L77.5 174.5L77.8 172.8L75.8 168.0L75.8 164.8L74.8 163.0L74.8 158.8L73.8 157.0L73.8 142.8L74.8 141.0L74.8 136.8L75.8 135.0L75.8 131.8L76.8 130.0L76.8 127.8L77.8 126.0L77.5 125.2ZM84 149.8L85 151.5L94.2 160.8L96.5 162.0L99.2 164.8L101.5 166.0L103.2 167.8L107.2 170.5L121.8 177.8L123 177.8L127.8 179.8L130 179.8L131.8 180.8L134 180.8L135.8 181.8L141 181.8L142.8 182.8L157 182.8L158.8 181.8L164 181.8L165.8 180.8L168 180.8L169.8 179.8L172 179.8L173.8 178.8L175 178.8L176.8 177.8L178 177.8L183.8 174.8L185 174.8L199.5 165.5L202.2 162.8L205.5 160.8L214.8 151.5L215.8 150.0L214.8 148.2L205.5 139.0L203.2 137.8L200.5 135.0L198.2 133.8L196.5 132.0L192.5 129.2L178 122.0L176.8 122.0L172 120.0L169.8 120.0L168 119.0L165.8 119.0L164 118.0L158.8 118.0L157 117.0L142.8 117.0L141 118.0L135.8 118.0L134 119.0L131.8 119.0L130 120.0L127.8 120.0L126 121.0L124.8 121.0L123 122.0L121.8 122.0L116 125.0L114.8 125.0L100.2 134.2L97.5 137.0L94.2 139.0L85 148.2ZM173 167.2L173.8 166.8L176 166.8L177.8 167.8L179 167.8L180.8 169.2L180.8 170.5L180 171.0L177.8 171.0L176 170.0L174.8 170.0L173 168.5ZM120.8 167.2L120.8 168.5L119 170.0L117.8 170.0L116 171.0L113.8 171.0L113 170.5L113 169.2L114.8 167.8L116 167.8L117.8 166.8L120 166.8ZM200.8 153.2L201 154.0L200 155.5L193.5 160.8L191.8 161.0L191 160.5L190.8 159.8L191.8 158.2L198.2 153.0L200 152.8ZM97 153.2L97.8 152.8L99.5 153.0L106 158.2L107 159.8L106.8 160.5L106 161.0L104.2 160.8L97.8 155.5L96.8 154.0ZM113 151.2L113.8 150.8L115 150.8L118.5 153.0L120.8 155.2L120.8 156.5L120 157.0L118.8 157.0L115.2 154.8L113 152.5ZM90.2 147.0L99.2 137.8L101.5 136.5L104.2 134.0L105.5 133.5L110.2 130.0L120.8 124.8L122 124.8L123.8 123.8L125 123.8L129.8 121.8L133 121.8L134.8 120.8L140 120.8L143.8 118.8L146 118.8L148 117.5L151.8 117.5L153.8 118.8L156 118.8L159.8 120.8L165 120.8L166.8 121.8L170 121.8L171.8 122.8L173 122.8L174.8 123.8L176 123.8L177.8 124.8L179 124.8L189.5 130.0L196.5 134.8L199.2 137.5L201.5 138.8L209.5 147.0L209.5 147.5L208.2 147.8L206.2 146.8L204.5 145.2L190 138.0L188.8 138.0L185 136.0L183.8 136.0L182 135.0L180.8 135.0L176 133.0L173.8 133.0L172 132.0L170.2 132.2L170 133.0L172 136.8L172 139.0L173 140.8L173 144.0L174 145.8L174 152.8L174.5 153.2L176 152.8L178.8 150.8L180.5 151.0L181 152.0L178.5 154.8L175 157.0L173.2 157.2L173 159.0L172 160.8L172 163.0L168.8 169.5L166 173.5L161.5 178.0L156 181.0L153.8 181.0L151.8 182.2L148 182.2L146 181.0L143.8 181.0L138.2 178.0L132 171.5L127.8 163.0L127.8 160.8L126.8 159.0L126.8 155.8L125.8 154.0L125.8 145.8L126.8 144.0L126.8 140.8L127.8 139.0L127.8 136.8L129.8 133.0L129.5 132.2L127.8 132.0L126 133.0L123.8 133.0L122 134.0L120.8 134.0L119 135.0L117.8 135.0L116 136.0L114.8 136.0L113 137.0L111.8 137.0L95.2 145.2L93.5 146.8L91.5 147.8L90.5 147.8ZM216.5 112.8L214.2 115.2L210.5 121.0L210.5 121.8L211.2 122.5L213.2 123.2L214.2 122.0L214.8 119.8L215.8 118.0L215.8 115.5L216.5 114.5ZM85.2 112.8L85.2 114.5L86 115.5L86 118.0L87 119.8L87.5 122.0L88.5 123.2L90.5 122.5L91.2 121.8L91.2 121.0L87.5 115.2ZM245.5 104.2L242.8 104.0L241 105.0L239.8 105.0L236 107.0L234.8 107.0L229 110.0L227.8 110.0L225.2 111.2L222.2 114.2L221.2 117.0L221.8 117.2L222.5 116.8L224 116.8L227.8 114.8L229 114.8L234.8 111.8L236 111.8L239.8 109.8L241 109.8L245.5 107.5ZM54.2 104.2L54.2 107.5L56.8 108.8L58 108.8L63.8 111.8L65 111.8L68.8 113.8L70 113.8L75.8 116.8L77.2 116.8L78 117.2L78.5 117.0L78.5 116.2L76.5 112.2L72 110.0L70.8 110.0L67 108.0L65.8 108.0L60 105.0L58.8 105.0L57 104.0ZM148.8 94.0L148 94.8L148 109.0L148.8 109.8L151 109.8L151.8 109.0L151.8 94.8L151 94.0ZM149.5 60.5L145.2 66.2L143 70.8L143 74.0L144 75.5L146.2 77.5L148.8 78.8L151 78.8L152.5 77.8L154.8 75.0L154.8 69.8L152 66.5L151.8 64.8L150.8 63.0L150.8 61.8ZM159.2 71.2L159.2 74.5L163 74.8L164.8 75.8L168 75.8L169.8 76.8L171 76.8L172.8 77.8L174 77.8L175.8 78.8L177 78.8L178.8 79.8L180 79.8L182.2 81.5L184 81.8L186.5 83.0L188.2 84.5L191.5 86.0L193.2 87.8L196.5 89.8L198.2 91.8L201.5 93.8L205.2 97.5L206 97.8L207.5 96.5L207.8 95.8L206.8 94.2L201.5 89.0L190.5 81.2L187.2 79.8L186.8 79.0L186.8 77.8L189.8 72.0L189.8 70.8L191.8 67.0L191.8 65.8L194.8 60.0L194.8 58.8L195.8 57.0L195.5 54.2L192.2 54.2L191 56.8L191 58.0L188 63.8L188 65.0L186 68.8L186 70.0L182.8 76.5L182 77.0L180.8 77.0L177 75.0L175.8 75.0L171 73.0L168.8 73.0L167 72.0L163.8 72.0L162 71.0ZM139.5 71.2L137.8 71.0L136 72.0L132.8 72.0L131 73.0L128.8 73.0L127 74.0L125.8 74.0L124 75.0L122.8 75.0L118 77.0L117.2 76.8L114.8 72.0L114.8 70.8L111.8 65.0L111.8 63.8L109.8 60.0L109.8 58.8L107.5 54.2L104.2 54.2L104 57.0L105 58.8L105 60.0L107 63.8L107 65.0L110 70.8L110 72.0L112 75.8L112 77.0L113 78.8L112.5 79.8L109.2 81.2L98.2 89.0L93 94.2L92 95.8L92.2 96.5L93.8 97.8L94.5 97.5L99.2 92.8L101.5 91.5L104.2 89.0L105.5 88.5L106.2 87.0L122.8 78.8L124 78.8L125.8 77.8L127 77.8L131.8 75.8L135 75.8L136.8 74.8L139.5 74.5Z"/></svg>` },
];

const escolhaRpg = (() => {
  const raiz = document.documentElement;
  const primeiraVez = () => raiz.classList.contains('sk-escolher');
  const EFEITOS = 'sk-inicio-efeitos', CONTA_VISTA = 'sk-conta-vista';
  let tela = null, palco = null, modo = null, voltarFoco = null, marcado = null, conta, cfg = null;

  function el(tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'onclick') e.addEventListener('click', v);
      else e.setAttribute(k, v);
    }
    e.append(...filhos.flat().filter((f) => f != null));
    return e;
  }
  const svg = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const ler = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const pronto = (id) => !!SISTEMAS[id];
  const efeitosLigados = () => { const v = ler(EFEITOS); return v ? v === '1' : !matchMedia('(prefers-reduced-motion: reduce)').matches; };

  // ícones pequenos do desenho (contorno roxo)
  const IC_INFO = '<svg viewBox="116 739 13 13" aria-hidden="true" fill="none"><path d="M122.5 744.875V748M122.5 743V743.063M128.75 745.5A6.25 6.25 0 1 1 116.25 745.5A6.25 6.25 0 1 1 128.75 745.5Z" stroke="currentColor" stroke-width=".97" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const IC_MAIS = '<svg viewBox="776 632 13.6 12.6" aria-hidden="true" fill="none"><path d="M782.8 632.167V643.833M776.967 638H788.633" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
  const IC_OK = '<svg viewBox="0 0 15.6 15.6" aria-hidden="true"><circle cx="7.8" cy="7.8" r="7.8" fill="var(--ini-check)"/><path d="M4.26 7.8l2.13 2.13 4.96-4.96" fill="none" stroke="var(--ini-check-ink)" stroke-width="1.42" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const IC_GOOGLE = '<svg viewBox="1114.7 614.4 14.4 14.2" width="14.4" height="14.2" aria-hidden="true"><path d="M1129.08 621.642C1129.08 621.146 1129.01 620.65 1128.94 620.154H1122V622.988H1125.97C1125.88 623.435 1125.7 623.859 1125.45 624.236C1125.19 624.614 1124.86 624.936 1124.48 625.183V627.025H1126.89C1128.3 625.75 1129.08 623.838 1129.08 621.642Z" fill="#4285F4"/><path d="M1122 628.583C1123.98 628.583 1125.68 627.946 1126.89 626.812L1124.48 624.971C1123.84 625.396 1122.99 625.679 1122 625.679C1120.09 625.679 1118.46 624.404 1117.89 622.633H1115.41V624.546C1116.03 625.763 1116.97 626.785 1118.13 627.498C1119.3 628.21 1120.64 628.586 1122 628.583Z" fill="#34A853"/><path d="M1117.89 622.633C1117.69 621.892 1117.69 621.108 1117.89 620.367V618.454H1115.41C1114.96 619.406 1114.72 620.446 1114.72 621.5C1114.72 622.554 1114.96 623.594 1115.41 624.546L1117.89 622.633Z" fill="#FBBC05"/><path d="M1122 617.321C1123.06 617.321 1123.98 617.675 1124.69 618.383L1126.75 616.329C1125.47 615.104 1123.77 614.419 1122 614.417C1120.64 614.414 1119.3 614.79 1118.13 615.502C1116.97 616.215 1116.03 617.237 1115.41 618.454L1117.89 620.367C1118.46 618.596 1120.09 617.321 1122 617.321Z" fill="#EA4335"/></svg>';
  const IC_X = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  // ---------- conta: o que o fb.js sabe (e, até ele chegar, a última vista neste aparelho) ----------
  try { conta = JSON.parse(ler(CONTA_VISTA) || 'null'); } catch { conta = null; }
  let semConta = false;
  (window.__fbPronto || Promise.resolve(null)).then((a) => {
    semConta = !a;
    conta = a ? window.__cmConta || null : null;
    if (tela && !tela.hidden) pintarConta();
  });

  // ---------- montagem ----------
  function cartao(c) {
    const b = el('button', { type: 'button', class: `ini-card ${c.id} sk-rpg-cartao`, 'data-rpg': c.id, 'aria-pressed': 'false',
      'aria-label': `${c.nome}, ${c.sub}${pronto(c.id) ? '' : ' (chegando em breve)'}`, onclick: () => marcar(c.id) },
    el('span', { class: 'ini-card-ic', html: c.icone }), el('span', { class: 'ini-card-nome', text: c.nome }),
    el('span', { class: 'ini-card-sub', text: c.sub }), el('span', { class: 'ini-card-ok', html: IC_OK }));
    b.addEventListener('dblclick', () => { if (pronto(c.id)) comecar(); });
    return b;
  }

  function montar() {
    if (tela) return;
    palco = el('div', { class: 'ini-palco' },
      el('h1', { class: 'ini-sr', id: 'sk-rpg-tit', text: 'Sketcher, seu hub de RPG' }),
      el('p', { class: 'ini-sr', text: 'Organize sua campanha, reúna seu grupo e jogue sem limites.' }),
      el('button', { type: 'button', class: 'ini-engrenagem', 'aria-label': 'Configurações', title: 'Configurações', 'aria-expanded': 'false', 'aria-controls': 'ini-config', onclick: () => alternarConfig() }),
      el('section', { class: 'ini-sist', 'aria-labelledby': 'ini-sist-tit' },
        el('h2', { class: 'ini-sr', id: 'ini-sist-tit', text: 'Escolha seu sistema' }),
        el('div', { class: 'ini-cards' }, CARDS_INICIO.map(cartao),
          el('div', { class: 'ini-card breve', role: 'note', 'aria-label': 'Em breve: novos mundos' },
            el('span', { class: 'ini-card-ic', html: IC_MAIS }), el('span', { class: 'ini-card-nome', text: 'Em breve' }), el('span', { class: 'ini-card-sub', text: 'Novos mundos' }))),
        el('p', { class: 'ini-dica', role: 'status', 'aria-live': 'polite', html: IC_INFO }, el('span', { class: 'ini-dica-txt' })),
        el('button', { type: 'button', class: 'ini-bt roxo ini-comecar', text: 'Começar', onclick: () => comecar() })),
      el('section', { class: 'ini-conta', 'aria-labelledby': 'ini-conta-tit' }),
      el('button', { type: 'button', class: 'ini-bora', 'aria-label': 'Bora jogar? Começar', title: 'Começar', onclick: () => comecar() }),
      el('div', { class: 'ini-config', id: 'ini-config', role: 'dialog', 'aria-labelledby': 'ini-config-tit', hidden: '' }));
    const pagina = el('div', { class: 'ini-pagina' });
    tela = el('div', { id: 'sk-rpg', class: 'sk-rpg ini', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sk-rpg-tit', tabindex: '-1', hidden: '' }, pagina);
    for (const c of ['c1', 'c2', 'c3', 'c4']) { const s = svg(`<svg class="ini-canto" aria-hidden="true" focusable="false" viewBox="14 15 58 56" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M18 54C20.6667 36.6667 26.3333 29.6667 35 33C40.3333 37.6667 39 40.6667 31 42C25.6667 40.6667 25 36.3333 29 29C33.6667 24.3333 42 21 54 19M21 67C22.3333 50.3333 27 40.3333 35 37M38 28C41.3333 24.6667 51.3333 22 68 20M20 32C20 24.6667 24.3333 20.3333 33 19" stroke-width="0.8" stroke="#C99665"></path><path opacity="0.35" d="M31 29C41.6667 31.6667 45.6667 37.3333 43 46C36.3333 40 32.3333 34.3333 31 29Z" fill="#C99665" stroke-width="0.8" stroke="#C99665"></path></svg>`); s.classList.add(c); pagina.append(s); }
    pagina.append(palco);
    cfg = palco.querySelector('.ini-config');
    // Tab não sai da tela enquanto ela está aberta (com as configurações abertas, fica nelas)
    tela.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const caixa = cfg && !cfg.hidden ? cfg : tela;
      const fs = [...caixa.querySelectorAll('button:not([disabled]),a[href],input')].filter((x) => x.getClientRects().length);
      const i = fs.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); fs[fs.length - 1].focus(); }
      else if (!e.shiftKey && i === fs.length - 1) { e.preventDefault(); fs[0].focus(); }
    });
    document.body.append(tela);
    new ResizeObserver(() => ajustar()).observe(tela);
  }

  // escolhe a composição (computador, tablet ou celular) e o zoom pra caber na tela
  function ajustar() {
    if (!tela || tela.hidden) return;
    const vw = tela.clientWidth, vh = tela.clientHeight;
    const m = vw >= 1100 ? 'pc' : vw >= 600 ? 'tab' : 'cel';
    const { W, H } = ARTE_INICIO[m];
    // celular: ocupa a largura; maiores: cabe na largura e, sobrando altura, cresce até caber em pé
    const z = m === 'cel' ? vw / W : Math.min(vw / W, Math.max(vh / H, 1));
    if (m !== modo) {
      modo = m;
      tela.dataset.modo = m;
      const pagina = tela.querySelector('.ini-pagina');
      pagina.querySelector('.ini-moldura')?.remove();
      pagina.prepend(svg(ARTE_INICIO[m].moldura));
      palco.querySelector('.ini-arte')?.remove();
      palco.prepend(svg(ARTE_INICIO[m].arte));
    }
    tela.style.setProperty('--ini-z', String(Math.round(z * 10000) / 10000));
    tela.querySelector('.ini-pagina').style.height = Math.max(vh, Math.ceil(H * z)) + 'px';
  }

  // ---------- sistemas ----------
  function marcar(id, quieto) {
    marcado = id;
    for (const b of tela.querySelectorAll('button.ini-card')) {
      const on = b.dataset.rpg === id;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    }
    const c = CARDS_INICIO.find((x) => x.id === id);
    const dica = tela.querySelector('.ini-dica'), txt = dica.querySelector('.ini-dica-txt');
    const bt = tela.querySelector('.ini-comecar');
    dica.classList.remove('aviso', 'pisca');
    if (!c) { txt.textContent = 'Escolha um sistema para começar.'; bt.setAttribute('aria-disabled', 'true'); return; }
    if (!pronto(id)) {
      txt.textContent = `${c.nome}: em breve no Sketcher.`;
      dica.classList.add('aviso'); bt.setAttribute('aria-disabled', 'true');
    } else {
      txt.textContent = id === SISTEMA.id && !primeiraVez() ? `Você já está no ${c.nome}.` : `${c.nome} escolhido.`;
      bt.removeAttribute('aria-disabled');
    }
    if (!quieto) tela.querySelector(`button.ini-card[data-rpg="${id}"]`)?.focus({ preventScroll: true });
  }

  function comecar() {
    if (!marcado || !pronto(marcado)) {
      const dica = tela.querySelector('.ini-dica');
      dica.classList.remove('pisca'); void dica.offsetWidth; dica.classList.add('pisca');
      (tela.querySelector('button.ini-card.on') || tela.querySelector('button.ini-card')).focus({ preventScroll: true });
      return;
    }
    escolher(marcado);
  }

  // ---------- conta ----------
  function pintarConta() {
    const sec = tela.querySelector('.ini-conta');
    const tit = el('h2', { class: 'ini-sr', id: 'ini-conta-tit', text: 'Bem-vindo ao Sketcher!' });
    if (semConta) { sec.replaceChildren(tit, el('p', { class: 'ini-conta-msg', text: 'A conta não está disponível neste endereço. A ficha funciona normalmente neste aparelho.' })); return; }
    if (conta) {
      const ini = (conta.nome || conta.email || '?').trim().charAt(0).toUpperCase();
      const av = el('span', { class: 'ini-avatar', 'aria-hidden': 'true' }, conta.foto ? el('img', { src: conta.foto, alt: '', referrerpolicy: 'no-referrer' }) : ini);
      sec.replaceChildren(tit,
        el('div', { class: 'ini-perfil' }, av, el('div', { class: 'ini-perfil-txt' }, el('b', { text: conta.nome || 'Sua conta' }), el('small', { text: conta.email || '' }))),
        el('p', { class: 'ini-conta-nota', text: 'Suas sessões te esperam depois de Começar.' }),
        el('button', { type: 'button', class: 'ini-bt claro', text: 'Sair da conta', onclick: () => sair() }));
      return;
    }
    const google = el('button', { type: 'button', class: 'ini-bt claro ini-google', html: IC_GOOGLE, onclick: () => entrarGoogle() }, 'Entrar com Google');
    sec.replaceChildren(tit, google, el('div', { class: 'ini-ou', text: 'ou' }),
      el('button', { type: 'button', class: 'ini-bt roxo', text: 'Criar conta', onclick: () => contaEmail.abrir('criar') }),
      el('p', { class: 'ini-ja' }, 'Já tem uma conta?', el('button', { type: 'button', class: 'ini-link', text: 'Entrar', onclick: () => contaEmail.abrir('entrar') })));
  }
  // o __cmLogin já existe antes do Firebase chegar (scripts/cabeca/firebase.js): ele carrega e entra
  function entrarGoogle() { if (window.__cmLogin) window.__cmLogin(); }
  async function sair() {
    if (!(await confirmar('Sair da conta neste aparelho? A ficha continua aqui.', 'Sair'))) return;
    if (window.__cmLogout) window.__cmLogout();
  }

  // ---------- configurações (engrenagem) ----------
  function pintarConfig() {
    const lig = efeitosLigados();
    const x = el('button', { type: 'button', class: 'ini-x', 'aria-label': 'Fechar', title: 'Fechar (Esc)', html: IC_X, onclick: () => alternarConfig(false) });
    const contaG = conta
      ? [el('p', { text: `Conectado como ${conta.nome || conta.email || 'você'}.` }), el('button', { type: 'button', class: 'ini-bt claro', text: 'Sair da conta', onclick: () => sair() })]
      : semConta ? [el('p', { text: 'A conta não está disponível neste endereço.' })]
        : [el('p', { text: 'Você está navegando como visitante.' }), el('button', { type: 'button', class: 'ini-bt roxo', text: 'Entrar na conta', onclick: () => { alternarConfig(false); contaEmail.abrir('entrar'); } })];
    cfg.replaceChildren(x, el('span', { class: 'ini-rot', text: 'Preferências gerais' }), el('h2', { class: 'ini-tit', id: 'ini-config-tit', text: 'Configurações' }),
      el('p', { class: 'ini-txt', text: 'Personalize a aparência da tela inicial e gerencie sua conta.' }),
      el('div', { class: 'ini-grupo' }, el('span', { class: 'ini-rot', text: 'Aparência' }),
        el('button', { type: 'button', class: 'ini-bt claro ini-efeitos', 'aria-pressed': String(lig), text: `Efeitos arcanos: ${lig ? 'ligados' : 'desligados'}`,
          onclick: () => { try { localStorage.setItem(EFEITOS, lig ? '0' : '1'); } catch { /* ok */ } aplicarEfeitos(); pintarConfig(); cfg.querySelector('.ini-efeitos').focus(); } })),
      el('div', { class: 'ini-grupo' }, el('span', { class: 'ini-rot', text: 'Conta' }), ...contaG));
  }
  function alternarConfig(abrir) {
    const bt = tela.querySelector('.ini-engrenagem');
    const abre = abrir === undefined ? cfg.hidden : abrir;
    if (abre) { pintarConfig(); cfg.hidden = false; bt.setAttribute('aria-expanded', 'true'); cfg.querySelector('.ini-efeitos').focus({ preventScroll: true }); }
    else if (!cfg.hidden) { cfg.hidden = true; bt.setAttribute('aria-expanded', 'false'); bt.focus({ preventScroll: true }); }
  }
  const aplicarEfeitos = () => tela.classList.toggle('efeitos', efeitosLigados());

  // ---------- abrir e fechar ----------
  function barraDoCelular(c, aberta) { const m = document.querySelector('meta[name="theme-color"]'); if (m && c) m.content = c; document.documentElement.classList.toggle('ini-aberta', !!aberta); }
  function abrir() {
    montar();
    if (typeof openMenu === 'function') openMenu(false);
    if (tela.hidden) voltarFoco = document.activeElement;
    cfg.hidden = true; tela.querySelector('.ini-engrenagem').setAttribute('aria-expanded', 'false');
    tela.hidden = false;
    barraDoCelular('#24132B', true); // a barra de cima do celular no roxo do fundo, não na cor do site
    modo = null; ajustar();
    aplicarEfeitos();
    pintarConta();
    // já deixa marcado o RPG aberto (quem volta só toca em Começar); primeira vez de todas, nada marcado
    const ultimo = primeiraVez() ? ler('sk-sistema') : SISTEMA.id;
    marcar(ultimo && pronto(ultimo) ? ultimo : null, true);
    tela.scrollTop = 0;
    (marcado ? tela.querySelector('.ini-comecar') : tela).focus({ preventScroll: true });
  }

  // na primeira visita não tem pra onde voltar: só fecha escolhendo
  function fechar() {
    if (!tela || tela.hidden || primeiraVez()) return false;
    tela.hidden = true;
    barraDoCelular(typeof corDaFicha === 'function' ? corDaFicha() : null);
    const v = voltarFoco; voltarFoco = null;
    if (v && v.isConnected && v.getClientRects().length && !v.closest('#menu:not(.open)')) v.focus({ preventScroll: true });
    return true;
  }

  function escolher(id) {
    if (id !== SISTEMA.id) { trocarSistema(id); return; }
    // o RPG que já está carregado: só anota a escolha e segue
    try { localStorage.setItem('sk-sistema', id); } catch { /* sem armazenamento */ }
    const primeira = primeiraVez();
    raiz.classList.remove('sk-escolher');
    fechar();
    // primeira visita: depois do RPG vem a entrada da Comunidade (sessões); os Termos já vieram antes (nucleo/termos.js)
    if (primeira) dispatchEvent(new Event('sk-rpg-escolhido'));
  }

  aoEsc(90, () => {
    if (!tela || tela.hidden) return false;
    if (!cfg.hidden) { alternarConfig(false); return true; }
    fechar();
    return true; // na primeira visita o Esc não passa pra trás da tela
  });
  // clicar fora das configurações fecha
  document.addEventListener('pointerdown', (e) => {
    if (cfg && !cfg.hidden && !cfg.contains(e.target) && !e.target.closest('.ini-engrenagem')) alternarConfig(false);
  });

  for (const b of document.querySelectorAll('#btn-rpg')) b.addEventListener('click', abrir);
  // os Termos abrem por cima desta tela; aceitos, o foco volta pra ela (Começar, se já tem RPG marcado)
  addEventListener('sk-termos-aceito', () => { if (tela && !tela.hidden) (marcado ? tela.querySelector('.ini-comecar') : tela).focus({ preventScroll: true }); });
  if (primeiraVez()) abrir();
  return { abrir, fechar, aberta: () => !!tela && !tela.hidden };
})();
function abrirEscolhaRpg() { escolhaRpg.abrir(); }
// ---------- Termos de Uso e Política de Privacidade: aceite obrigatório ----------
// Na primeira visita (e quando a versão dos termos muda) uma tela cobre o site até a pessoa marcar que leu e
// aceita. O aceite fica neste navegador (sk-termos) e, com a conta, no documento usuarios/{uid} (fb.js), pra
// valer de comprovante. As páginas são termos.html e privacidade.html (src/publico). Mudou o texto de um
// jeito relevante? Suba TERMOS_VERSAO junto com a versão escrita na página que mudou (todo mundo aceita de novo).
const TERMOS_VERSAO = '2026-12-22';
const TERMOS_KEY = 'sk-termos';
const termosAceitos = () => {
  try { const t = JSON.parse(localStorage.getItem(TERMOS_KEY) || 'null'); return t && t.v === TERMOS_VERSAO ? t : null; } catch { return null; }
};

const telaTermos = (() => {
  let tela = null;
  function abrir() {
    if (tela || termosAceitos()) return;
    const el = (tag, attrs, ...filhos) => {
      const e = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs || {})) {
        if (k === 'text') e.textContent = v; else if (k === 'onclick') e.addEventListener('click', v); else e.setAttribute(k, v);
      }
      e.append(...filhos.filter((f) => f != null));
      return e;
    };
    const marca = el('input', { type: 'checkbox', id: 'sk-termos-ok' });
    const ok = el('button', { type: 'button', class: 'ini-bt roxo sk-termos-ir', disabled: '' }, 'Aceitar e continuar');
    marca.addEventListener('change', () => { ok.disabled = !marca.checked; });
    ok.addEventListener('click', aceitar);
    const link = (href, txt) => el('a', { href, target: '_blank', rel: 'noopener' }, txt);
    // visual da marca Sketcher (o mesmo das janelas da conta por e-mail: escolha-rpg.css), não o do Cyberpunk
    tela = el('div', { id: 'sk-termos', class: 'ini-janela-fundo sk-termos', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sk-termos-tit' },
      el('div', { class: 'ini-janela sk-termos-caixa' },
        el('span', { class: 'ini-rot' }, 'Antes de começar'),
        el('h2', { class: 'ini-tit', id: 'sk-termos-tit' }, 'Termos e privacidade'),
        el('p', { class: 'ini-txt sk-termos-oi' }, 'O Sketcher é não oficial e, atualmente, gratuito. Para utilizá-lo, leia e aceite as condições abaixo:'),
        el('ul', { class: 'sk-termos-lista' },
          el('li', null, 'A ficha, as anotações e os livros em PDF são armazenados somente neste aparelho. Recomenda-se o uso do backup disponível no menu.'),
          el('li', null, 'A Comunidade utiliza a sua conta Google. O conteúdo publicado em uma sessão fica visível aos participantes dela.'),
          el('li', null, 'É proibido publicar conteúdo ilícito, discurso de ódio, assédio, dados pessoais de terceiros ou livros sem autorização para compartilhá-los.'),
          el('li', null, 'O uso é permitido a partir de 13 anos; menores de 18 anos precisam de autorização do responsável legal.')),
        el('p', { class: 'sk-termos-links' }, 'Documentos completos: ', link('termos.html', 'Termos de Uso'), ' e ', link('privacidade.html', 'Política de Privacidade'), '.'),
        el('label', { class: 'sk-termos-marca', for: 'sk-termos-ok' }, marca,
          el('span', null, 'Li e aceito os Termos de Uso e a Política de Privacidade e declaro ter 13 anos ou mais (ou utilizar o serviço com autorização do meu responsável legal).')),
        ok));
    tela.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return; }
      if (e.key !== 'Tab') return;
      const f = [...tela.querySelectorAll('a, input, button:not([disabled])')];
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }, true);
    document.documentElement.classList.add('sk-termos-aberto');
    document.body.append(tela);
    setTimeout(() => marca.focus(), 30);
  }
  function aceitar() {
    const t = { v: TERMOS_VERSAO, ts: Date.now() };
    try { localStorage.setItem(TERMOS_KEY, JSON.stringify(t)); } catch { /* navegador sem armazenamento: vale só nesta visita */ }
    if (window.__cmRegistrarTermos) window.__cmRegistrarTermos(t);
    tela.remove(); tela = null;
    document.documentElement.classList.remove('sk-termos-aberto');
    dispatchEvent(new Event('sk-termos-aceito'));
  }
  return { abrir };
})();
// os Termos são a primeira coisa que a pessoa vê: abrem por cima de tudo (inclusive da tela inicial de escolher o RPG)
telaTermos.abrir();
/* ================= backup completo (ficha + anotações + quadros) ================= */
// Um formato só pra tudo: o arquivo baixado, o que vai pro Google Drive e o que a ficha rápida do mestre salva
// ({ app: 'cpr-ficha', versao, sistema, salvoEm, ficha, notas?, quadro?, tema?, livros? }).
// Carregar é tudo ou nada: o arquivo é lido e limpo inteiro antes, a pessoa confirma a troca, e se uma gravação
// falhar no meio (armazenamento cheio) o que estava antes volta.

const nomeDaFicha = (f) => String((f && f.NOME) || '').trim();
const nomeArquivo = (sis, ficha, resto = 'completa') => {
  const nome = (nomeDaFicha(ficha) || 'personagem').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60);
  return `ficha-${sis === 'cpr' ? '' : sis + '-'}${nome}-${resto}.json`;
};
const lerLocal = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };

// o backup de um sistema; o aberto agora sai da tela (pega o que ainda não foi salvo), os outros do navegador
function montarBackup(sis = SISTEMA.id) {
  const aberto = sis === SISTEMA.id;
  return {
    app: 'cpr-ficha',
    versao: 1,
    sistema: sis,
    salvoEm: new Date().toISOString(),
    ficha: aberto ? (window.__fichaRemota ? window.__fichaLocal() : collect()) : (lerLocal(chaveDe(sis, 'ficha')) || {}),
    notas: aberto && window.__notesData ? window.__notesData() : lerLocal(chaveDe(sis, 'notas')),
    quadro: aberto && window.__boardData ? window.__boardData() : lerLocal(chaveDe(sis, 'quadro')),
    tema: localStorage.getItem(THEME_KEY) || null,
    livros: aberto && window.__livrosData ? window.__livrosData() : lerLocal(chaveDe(sis, 'livros'))
  };
}
// só a ficha (a ficha rápida do mestre: player, NPC ou monstro)
const backupSoFicha = (dados, sis = SISTEMA.id) => ({ app: 'cpr-ficha', versao: 1, sistema: sis, salvoEm: new Date().toISOString(), ficha: dados || {} });

function baixarArquivo(nome, obj) {
  const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' });
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// uma ficha guardada da página Fichas está aberta (comunidade/fichas-guardadas.js): o menu ☰ mexe só nela
const comGuardada = () => document.body.classList.contains('cm-guardada');
function salvarBackup(sis = SISTEMA.id) {
  if (comGuardada()) { const f = collect(); baixarArquivo(nomeArquivo(sis, f, 'ficha'), backupSoFicha(f, sis)); status.textContent = 'Arquivo da ficha guardada baixado'; return; }
  try {
    const b = montarBackup(sis);
    baixarArquivo(nomeArquivo(sis, b.ficha), b);
    status.textContent = 'Backup completo salvo (ficha + anotações + quadros)';
  } catch (e) {
    console.error(e);
    status.textContent = 'Deu ruim ao gerar o backup — tenta de novo';
  }
}

// ----- ler e limpar um arquivo que veio de fora -----
const ehObjeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
function limparFicha(f) {
  const out = {};
  for (const [k, v] of Object.entries(f)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (k === '__img') { if (imagemDentro(v)) out[k] = v; continue; }
    if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) out[k] = v;
    else if (typeof v === 'object') out[k] = JSON.parse(JSON.stringify(v)); // dado da ficha (vai pra campos, nunca vira HTML)
  }
  return out;
}
function limparNotas(n) {
  if (!ehObjeto(n) || !Array.isArray(n.pages) || !n.pages.length) return null;
  const pages = n.pages.filter(ehObjeto).slice(0, 500).map((p) => ({
    title: String(p.title || '').slice(0, 200),
    html: limparHtml(String(p.html || '')),
    imgs: (Array.isArray(p.imgs) ? p.imgs : []).filter((im) => ehObjeto(im) && imagemDentro(im.src))
      .map((im) => ({ ...im, x: +im.x || 0, y: +im.y || 0, w: +im.w || 0 }))
  }));
  return pages.length ? { cur: Math.min(n.cur | 0, pages.length - 1), pages } : null;
}
const itemOk = (it) => ehObjeto(it) && (it.t !== 'img' || imagemDentro(it.src)) && (it.src === undefined || imagemDentro(it.src));
function limparQuadro(q) {
  if (!ehObjeto(q)) return null;
  if (q.v === 2 && ehObjeto(q.tiles)) {
    const tiles = {};
    for (const [k, v] of Object.entries(q.tiles)) if (/^-?\d+,-?\d+$/.test(k) && imagemDentro(v)) tiles[k] = v;
    return { v: 2, fundo: String(q.fundo || 'grade').slice(0, 30), lim: ehObjeto(q.lim) ? q.lim : undefined, tiles,
      items: Array.isArray(q.items) ? q.items.filter(itemOk) : [], links: Array.isArray(q.links) ? q.links.filter(ehObjeto) : [] };
  }
  if (Array.isArray(q.pages) && q.pages.length) {
    // quadro de páginas (backup antigo): vira áreas lado a lado quando o quadro abrir
    const pages = q.pages.filter(ehObjeto).map((p) => ({ ...p, items: Array.isArray(p.items) ? p.items.filter(itemOk) : [] }));
    return { cur: q.cur | 0, pages };
  }
  return null;
}
// texto do arquivo -> backup pronto pra gravar (ou erro com a frase pra pessoa)
function lerBackup(texto) {
  let d;
  try { d = JSON.parse(texto); } catch { throw new Error('Esse arquivo não é uma ficha do Sketcher.'); }
  if (!ehObjeto(d) || d.app !== 'cpr-ficha' || !ehObjeto(d.ficha)) throw new Error('Esse arquivo não é uma ficha do Sketcher.');
  // o backup volta pro sistema de onde saiu (os de antes do Sketcher são do Cyberpunk RED)
  const sis = SISTEMAS[d.sistema] ? d.sistema : 'cpr';
  return {
    sistema: sis,
    ficha: limparFicha(d.ficha),
    notas: limparNotas(d.notas),
    quadro: limparQuadro(d.quadro),
    tema: typeof d.tema === 'string' && /^#[0-9a-f]{3,8}$|^[a-z-]{1,30}$/i.test(d.tema) ? d.tema : null,
    livros: Array.isArray(d.livros) ? d.livros.filter(ehObjeto) : null,
    soFicha: !d.notas && !d.quadro && !d.livros
  };
}
// grava tudo ou nada (se uma gravação falha, o que estava antes volta)
function gravarBackup(b) {
  const chave = (nome) => chaveDe(b.sistema, nome);
  const novos = [[chave('ficha'), JSON.stringify(b.ficha)]];
  if (b.notas) novos.push([chave('notas'), JSON.stringify(b.notas)]);
  if (b.quadro) novos.push([chave('quadro'), JSON.stringify(b.quadro)]);
  if (b.livros) novos.push([chave('livros'), JSON.stringify(b.livros)]);
  if (b.tema) novos.push([THEME_KEY, b.tema]);
  const antes = novos.map(([k]) => [k, localStorage.getItem(k)]);
  try {
    for (const [k, v] of novos) localStorage.setItem(k, v);
  } catch (e) {
    for (const [k, v] of antes) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* ok */ } }
    throw new Error('Não coube no armazenamento deste navegador. Nada foi trocado.');
  }
}
// pergunta antes de trocar a ficha que já existe neste aparelho
async function confirmarTroca(b) {
  const atual = lerLocal(chaveDe(b.sistema, 'ficha'));
  const temAtual = atual && Object.values(atual).some((v) => v !== '' && v !== false && v != null);
  if (!temAtual) return true;
  const nomeAtual = nomeDaFicha(atual) || 'sem nome', nomeNovo = nomeDaFicha(b.ficha) || 'sem nome';
  const oque = b.soFicha ? 'a ficha' : 'a ficha, as anotações e o quadro';
  return confirmar(`Trocar ${oque} de ${SISTEMAS[b.sistema].nome} deste aparelho (${nomeAtual}) pela do arquivo (${nomeNovo})? A atual sai daqui, então baixe ela antes se quiser guardar.`, 'Trocar', 'Cancelar');
}
// texto do arquivo -> confirma -> grava -> reabre. Devolve true se trocou
// depois de gravar, nada da tela salva por cima até recarregar (persistencia.js olha window.__gravandoBackup)
async function aplicarBackupTexto(texto, aviso = (t) => { status.textContent = t; }) {
  let b;
  try { b = lerBackup(texto); } catch (e) { aviso(e.message); return false; }
  if (comGuardada()) return trocarGuardada(b, aviso);
  if (!(await confirmarTroca(b))) return false;
  if (window.__fichaRemota) window.__fichaRemota.sair();
  clearTimeout(saveTimer); saveTimer = null;
  try { gravarBackup(b); } catch (e) { aviso(e.message); return false; }
  window.__gravandoBackup = true;
  if (b.sistema !== SISTEMA.id) {
    aviso(`Ficha do ${SISTEMAS[b.sistema].nome} carregada — abrindo o ${SISTEMAS[b.sistema].nome}…`);
    setTimeout(() => trocarSistema(b.sistema), 500);
    return true;
  }
  aviso('Ficha carregada — reabrindo…');
  try { sessionStorage.setItem('sk-pular-rpg', '1'); } catch { /* ok */ }
  setTimeout(() => location.reload(), 500);
  return true;
}
// com uma ficha guardada aberta, o arquivo troca só a ficha dela (as anotações e o quadro do arquivo ficam de fora)
async function trocarGuardada(b, aviso) {
  if (b.sistema !== SISTEMA.id) { aviso(`Esse arquivo é de ${SISTEMAS[b.sistema].nome}. Abra ele pela página Fichas.`); return false; }
  const atual = collect();
  const nomeAtual = nomeDaFicha(atual) || 'sem nome', nomeNovo = nomeDaFicha(b.ficha) || 'sem nome';
  if (Object.values(atual).some((v) => v !== '' && v !== false && v != null)
    && !(await confirmar(`Trocar esta ficha guardada (${nomeAtual}) pela do arquivo (${nomeNovo})? Só esta cópia muda; a ficha das suas sessões fica igual.`, 'Trocar', 'Cancelar'))) return false;
  clearTimeout(saveTimer); saveTimer = null;
  window.__fichaAplicar(b.ficha);
  save();
  aviso(`Ficha guardada trocada pela do arquivo (${nomeNovo}).`);
  return true;
}
const LIMITE_ARQUIVO = 30 * 1024 * 1024;
function carregarBackup(file, aviso = (t) => { status.textContent = t; }) {
  if (file.size > LIMITE_ARQUIVO) { aviso('Arquivo grande demais pra ser uma ficha.'); return; }
  const rd = new FileReader();
  rd.onload = () => aplicarBackupTexto(String(rd.result), aviso);
  rd.readAsText(file);
}
// escolher um arquivo do aparelho e carregar
function escolherArquivo(aviso) {
  const i = el('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.addEventListener('change', () => { const f = i.files && i.files[0]; if (f) carregarBackup(f, aviso); });
  i.click();
}

// só o texto de um arquivo escolhido no aparelho (a página Fichas guarda como ficha nova, sem trocar nada)
function escolherTexto(aviso = (t) => { status.textContent = t; }) {
  return new Promise((ok) => {
    const i = el('input'); i.type = 'file'; i.accept = '.json,application/json';
    i.addEventListener('change', () => {
      const f = i.files && i.files[0];
      if (!f) { ok(null); return; }
      if (f.size > LIMITE_ARQUIVO) { aviso('Arquivo grande demais pra ser uma ficha.'); ok(null); return; }
      const rd = new FileReader();
      rd.onload = () => ok(String(rd.result));
      rd.onerror = () => { aviso('Não deu pra ler esse arquivo.'); ok(null); };
      rd.readAsText(f);
    });
    i.click();
  });
}

// ----- Google Drive (nucleo/drive.js) -----
async function salvarNoDrive(sis = SISTEMA.id, aviso = (t) => { status.textContent = t; }) {
  if (comGuardada()) { const f = collect(); return enviarProDrive(nomeArquivo(sis, f, 'ficha'), backupSoFicha(f, sis), aviso); }
  const b = montarBackup(sis);
  return enviarProDrive(nomeArquivo(sis, b.ficha), b, aviso);
}
async function enviarProDrive(nome, obj, aviso) {
  try {
    aviso('Abrindo o Google Drive…');
    const r = await driveSketcher.salvar(nome, obj);
    if (r) aviso(`Salvo no seu Google Drive, na pasta Sketcher: ${r.nome}`);
    else aviso('');
    return r;
  } catch (e) { aviso(e.message || 'Não deu pra salvar no Drive.'); return null; }
}
async function textoDoDrive(aviso = (t) => { status.textContent = t; }) {
  try { return await driveSketcher.abrir(); } catch (e) { aviso(e.message || 'Não deu pra abrir o Drive.'); return null; }
}
async function carregarDoDrive(aviso = (t) => { status.textContent = t; }) {
  try {
    const texto = await driveSketcher.abrir();
    if (texto != null) return aplicarBackupTexto(texto, aviso);
  } catch (e) { aviso(e.message || 'Não deu pra abrir o Drive.'); }
  return false;
}
window.__backup = { montarBackup, backupSoFicha, nomeArquivo, nomeDaFicha, baixarArquivo, salvarBackup, lerBackup, aplicarBackupTexto, escolherArquivo, escolherTexto, textoDoDrive, salvarNoDrive, enviarProDrive, carregarDoDrive, lerLocal };
/* ================= Google Drive: salvar e abrir fichas no Drive da própria pessoa ================= */
// Nada passa pelo Sketcher: o navegador fala direto com o Google. Permissão "drive.file": o site só enxerga os arquivos
// que ele mesmo criou (a pasta Sketcher e o que vai nela) e os que a pessoa escolher na janela do Drive (Google Picker).
// Configuração no firebase-config.js: driveClientId (cliente OAuth "Aplicativo da Web"), e opcionais driveApiKey
// (padrão: a apiKey do Firebase, com a Google Picker API liberada) e driveAppId (padrão: o número do projeto,
// messagingSenderId). Sem driveClientId os botões avisam que o Drive ainda não foi ligado. Passo a passo: docs/FIREBASE.md.
// Os scripts do Google só são baixados quando a pessoa encosta num botão do Drive (preparar()).
const driveSketcher = (() => {
  const cfg = () => window.FIREBASE_CONFIG || {};
  const ESCOPO = 'https://www.googleapis.com/auth/drive.file';
  const PASTA = 'Sketcher', PASTA_KEY = 'sk-drive-pasta';
  const API = 'https://www.googleapis.com/drive/v3', UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
  const LIMITE = 30 * 1024 * 1024;
  let token = null, expira = 0, cliente = null, espera = null;
  const scripts = {};

  const configurado = () => !!cfg().driveClientId;
  const naoLigado = () => new Error('O Google Drive ainda não foi ligado no Sketcher.');
  function script(src) {
    return scripts[src] || (scripts[src] = new Promise((ok, erro) => {
      const s = document.createElement('script');
      s.src = src; s.async = true; s.onload = ok;
      s.onerror = () => { delete scripts[src]; s.remove(); erro(new Error('Não deu pra falar com o Google. Confira a internet e tente de novo.')); };
      document.head.append(s);
    }));
  }
  let pronto = null;
  function preparar() {
    if (!configurado()) return Promise.resolve();
    if (!pronto) {
      pronto = Promise.all([
        script('https://accounts.google.com/gsi/client'),
        script('https://apis.google.com/js/api.js').then(() => new Promise((ok) => window.gapi.load('picker', ok)))
      ]).catch((e) => { pronto = null; throw e; });
    }
    return pronto;
  }

  // ----- permissão (janela do Google; a primeira vez pergunta, depois só confirma) -----
  function pedirToken() {
    if (token && Date.now() < expira - 60000) return Promise.resolve(token);
    return new Promise((ok, erro) => {
      espera = { ok, erro };
      if (!cliente) {
        cliente = window.google.accounts.oauth2.initTokenClient({
          client_id: cfg().driveClientId, scope: ESCOPO,
          callback: (r) => {
            const e = espera; espera = null; if (!e) return;
            if (r.error || !window.google.accounts.oauth2.hasGrantedAllScopes(r, ESCOPO)) {
              e.erro(new Error(r.error === 'access_denied' || !r.error ? 'Sem a sua permissão o Sketcher não consegue usar o Drive.' : 'O Google recusou o acesso ao Drive.'));
              return;
            }
            token = r.access_token; expira = Date.now() + (+r.expires_in || 3600) * 1000; e.ok(token);
          },
          error_callback: (x) => {
            const e = espera; espera = null; if (!e) return;
            if (x && x.type === 'popup_closed') { e.ok(null); return; } // fechou a janela: desistiu
            e.erro(new Error(x && x.type === 'popup_failed_to_open' ? 'O navegador bloqueou a janela do Google. Toque de novo.' : 'Não deu pra abrir a janela do Google.'));
          }
        });
      }
      cliente.requestAccessToken({ prompt: '' });
    });
  }
  async function api(url, opcoes = {}) {
    const r = await fetch(url, { ...opcoes, headers: { ...(opcoes.headers || {}), Authorization: 'Bearer ' + token } });
    if (r.status === 401) { token = null; throw new Error('A permissão do Drive venceu. Tente de novo.'); }
    if (!r.ok) throw new Error(r.status === 403 ? 'O Google não deixou mexer nesse arquivo.' : r.status === 404 ? 'O arquivo não está mais no Drive.' : 'O Drive não respondeu. Tente de novo.');
    return r;
  }
  const aspas = (t) => String(t).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const buscar = async (q) => (await (await api(`${API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&spaces=drive&pageSize=10`)).json()).files || [];

  // a pasta Sketcher no Meu Drive (criada pelo site na primeira vez)
  async function pasta() {
    let id = null;
    try { id = localStorage.getItem(PASTA_KEY); } catch { /* ok */ }
    if (id) {
      try { const f = await (await api(`${API}/files/${encodeURIComponent(id)}?fields=id,trashed`)).json(); if (f && !f.trashed) return id; } catch { /* sumiu: procura ou cria */ }
    }
    const achou = await buscar(`name='${PASTA}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    if (achou.length) id = achou[0].id;
    else {
      const r = await api(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: PASTA, mimeType: 'application/vnd.google-apps.folder' }) });
      id = (await r.json()).id;
    }
    try { localStorage.setItem(PASTA_KEY, id); } catch { /* ok */ }
    return id;
  }

  // grava o arquivo na pasta Sketcher; se já tem um com o mesmo nome lá, atualiza ele (não cria cópia)
  async function salvar(nome, obj) {
    if (!configurado()) throw naoLigado();
    await preparar();
    if (!(await pedirToken())) return null;
    const dir = await pasta();
    const [velho] = await buscar(`name='${aspas(nome)}' and '${aspas(dir)}' in parents and trashed=false`);
    const meta = velho ? { name: nome } : { name: nome, mimeType: 'application/json', parents: [dir] };
    const corpo = new FormData();
    corpo.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
    corpo.append('file', new Blob([JSON.stringify(obj)], { type: 'application/json' }));
    const url = velho ? `${UPLOAD}/files/${encodeURIComponent(velho.id)}?uploadType=multipart&fields=id,name,webViewLink`
      : `${UPLOAD}/files?uploadType=multipart&fields=id,name,webViewLink`;
    const f = await (await api(url, { method: velho ? 'PATCH' : 'POST', body: corpo })).json();
    return { id: f.id, nome: f.name || nome, link: f.webViewLink || '' };
  }

  // abre a janela do Drive pra pessoa escolher um .json e devolve o texto dele (null se desistiu)
  async function abrir() {
    if (!configurado()) throw naoLigado();
    await preparar();
    if (!(await pedirToken())) return null;
    const P = window.google.picker;
    const id = await new Promise((ok) => {
      const vista = new P.DocsView(P.ViewId.DOCS).setMimeTypes('application/json').setIncludeFolders(true).setMode(P.DocsViewMode.LIST);
      const janela = new P.PickerBuilder()
        .setAppId(String(cfg().driveAppId || cfg().messagingSenderId || ''))
        .setOAuthToken(token)
        .setDeveloperKey(cfg().driveApiKey || cfg().apiKey)
        .setLocale('pt-BR')
        .setTitle('Escolha a ficha (.json)')
        .addView(vista)
        .setCallback((d) => {
          if (d.action === P.Action.PICKED) ok(d.docs && d.docs[0] && d.docs[0].id);
          else if (d.action === P.Action.CANCEL) ok(null);
        })
        .build();
      janela.setVisible(true);
      // a janela do Google tem z-index baixo: passa por cima da Comunidade e do menu (estilo na própria janela)
      const subir = () => document.querySelectorAll('.picker-dialog-bg, .picker-dialog').forEach((e) => { e.style.zIndex = e.classList.contains('picker-dialog') ? '2147483001' : '2147483000'; });
      subir(); setTimeout(subir, 50); setTimeout(subir, 400);
    });
    if (!id) return null;
    const meta = await (await api(`${API}/files/${encodeURIComponent(id)}?fields=size,name`)).json();
    if (+meta.size > LIMITE) throw new Error('Esse arquivo é grande demais pra ser uma ficha.');
    return (await api(`${API}/files/${encodeURIComponent(id)}?alt=media`)).text();
  }

  return { configurado, preparar, salvar, abrir };
})();
window.__drive = driveSketcher;
// botão do Drive: encostar já começa a baixar o Google (a janela de permissão precisa abrir logo depois do toque)
const prepararDrive = (b) => { const p = () => { driveSketcher.preparar().catch(() => {}); }; b.addEventListener('pointerdown', p); b.addEventListener('focus', p); return b; };
/* ================= retrato ================= */
function setupPortrait() {
  const box = $('#portrait'), file = $('#portrait-file'), img = $('#portrait-img');
  if (!box) return; // ficha sem retrato
  const open = () => file.click();
  box.addEventListener('click', open);
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  file.addEventListener('change', () => {
    const f = file.files && file.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const max = 900; const k = Math.min(1, max / Math.max(im.width, im.height));
        if (k < 1) {
          const cv = document.createElement('canvas');
          cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          img.src = cv.toDataURL('image/jpeg', 0.85);
        } else img.src = rd.result;
        box.classList.add('hasimg');
        scheduleSave();
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  });
}

/* ================= celular deitado: a ficha inteira cabe na tela + editor grande do campo tocado ================= */
let landOn = false;
let qeField = null;
const coarseQ = window.matchMedia('(pointer: coarse)');
// o aparelho está deitado? (pela orientação do aparelho, não da área da página — o teclado não engana)
function deviceLandscape() {
  const t = screen.orientation && screen.orientation.type;
  if (t) return t.startsWith('landscape');
  if (typeof window.orientation === 'number') return Math.abs(window.orientation) === 90;
  return window.innerWidth > window.innerHeight;
}
// celular deitado = tela de toque, lado menor do aparelho com até 600px, e aparelho na horizontal
function phoneLandscape() {
  return (coarseQ.matches || navigator.maxTouchPoints > 0) && Math.min(screen.width, screen.height) <= 600 && deviceLandscape();
}
const wantLand = () => phoneLandscape();
function updateLayout() {
  const l = wantLand();
  if (l) setMob(false); else setMob(wantMob());
  setLand(l);
  applyScale();
}
function setLand(on) {
  if (on === landOn) return;
  landOn = on;
  document.body.classList.toggle('land', on);
  if (!on) closeQedit();
  applyScale();
}

// editor grande: o campo tocado na ficha é editado numa caixa no topo da tela
const QE_SEL = '.pdflayer .fx input:not([type=checkbox]), .pdflayer .fx textarea';
function qeList() { return [...qeField.closest('.pdflayer').querySelectorAll(QE_SEL)]; }
function openQedit(f) {
  if (qeField) qeField.closest('.fx')?.classList.remove('qe-on');
  qeField = f;
  const host = f.closest('.fx');
  host.classList.add('qe-on');
  const box = $('#qe-box');
  box.innerHTML = '';
  const ctl = f.tagName === 'TEXTAREA' ? el('textarea') : el('input');
  if (ctl.tagName === 'INPUT') {
    ctl.type = f.type === 'number' ? 'number' : 'text';
    if (f.type === 'number') ctl.inputMode = 'numeric';
    ctl.enterKeyHint = 'next';
  }
  ctl.value = f.value;
  ctl.setAttribute('aria-label', host.dataset.label || f.dataset.f);
  ctl.addEventListener('input', () => {
    f.value = ctl.value;
    f.dispatchEvent(new Event('input', { bubbles: true })); // salva e recalcula como se digitasse na ficha
  });
  ctl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && ctl.tagName === 'INPUT') { e.preventDefault(); qeMove(1); }
    else if (e.key === 'Escape') { e.preventDefault(); closeQedit(); }
  });
  box.append(ctl);
  $('#qe-lbl').textContent = host.dataset.label || f.dataset.f;
  $('#qedit').classList.add('open');
  document.body.classList.add('qe-open'); // a ficha desce pra nada ficar escondido atrás do editor
  ctl.focus({ preventScroll: true });
  const r = host.getBoundingClientRect(); // o campo fica visível logo abaixo do editor
  if (r.top < 84 || r.bottom > window.innerHeight) window.scrollBy(0, r.top - 90);
  if (ctl.tagName === 'INPUT') { try { ctl.select(); } catch { /* número não seleciona em alguns aparelhos */ } }
}
function qeMove(d) {
  const list = qeList();
  const n = list[list.indexOf(qeField) + d];
  if (n) openQedit(n); else closeQedit();
}
function closeQedit() {
  if (qeField) qeField.closest('.fx')?.classList.remove('qe-on');
  qeField = null;
  $('#qedit').classList.remove('open');
  document.body.classList.remove('qe-open');
  $('#qe-box').innerHTML = '';
}
document.addEventListener('focusin', (e) => {
  if (!landOn || $('#linkbar').classList.contains('open')) return;
  const f = e.target;
  if (f.matches && f.matches(QE_SEL)) openQedit(f);
});
document.addEventListener('pointerdown', (e) => {
  if (!qeField || e.target.closest('#qedit') || e.target.closest('.pdflayer .fx')) return;
  closeQedit(); // tocar fora fecha o editor
});
$('#qe-prev').addEventListener('click', () => qeMove(-1));
$('#qe-next').addEventListener('click', () => qeMove(1));
$('#qe-ok').addEventListener('click', closeQedit);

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
/* ================= boot ================= */
const fichaSalva = lerSalvo();
montarFicha(fichaSalva);
rotularAbas();
setMob(wantMob());
setLand(wantLand());
lerCampos();

load(fichaSalva);
recalc();

document.addEventListener('input', (e) => {
  if (!e.target.matches('[data-f]')) return;
  scheduleSave();
  if (FICHA.gatilhoCalculo && e.target.matches(FICHA.gatilhoCalculo)) recalc();
});
document.addEventListener('change', (e) => {
  if (e.target.matches('input[type=checkbox][data-f]')) scheduleSave();
});

// menu
$('#btn-menu').addEventListener('click', () => openMenu(true));
$('#btn-menu-close').addEventListener('click', () => openMenu(false));
$('#backdrop').addEventListener('click', () => openMenu(false));
aoEsc(40, () => { if (!$('#menu').classList.contains('open')) return false; openMenu(false); return true; });

// seções recolhíveis do menu
const FOLD_KEY = 'cpr-menu-fold';
let folds = {};
try { folds = JSON.parse(localStorage.getItem(FOLD_KEY) || '{}'); } catch { /* ok */ }
document.querySelectorAll('.m-sec.fold').forEach(h => {
  const body = document.getElementById(h.dataset.fold);
  dobrar(h, body, !!folds[h.dataset.fold], false);
  h.addEventListener('click', () => {
    const c = !h.classList.contains('closed'); // o cabeçalho muda na hora; o corpo pode estar no meio da animação
    dobrar(h, body, c);
    folds[h.dataset.fold] = c;
    try { localStorage.setItem(FOLD_KEY, JSON.stringify(folds)); } catch { /* ok */ }
  });
});

// abas (dentro do menu)
document.querySelectorAll('.tab').forEach((t, i) => t.addEventListener('click', () => { showPage(i); openMenu(false); }));

// zoom (lupa flutuante)
$('#zoom-fab').addEventListener('click', (e) => {
  e.stopPropagation();
  $('#zoom-pop').classList.toggle('open');
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('#zoom-pop') && !e.target.closest('#zoom-fab')) $('#zoom-pop').classList.remove('open');
});
aoEsc(50, () => { const z = $('#zoom-pop'); if (!z.classList.contains('open')) return false; z.classList.remove('open'); return true; });

$('#z-in').addEventListener('click', () => {
  if (zoomMode === 'fit') { const vw = document.documentElement.clientWidth - 16; zoomVal = Math.min(vw, 1920) / 1920; }
  zoomMode = 'manual'; zoomVal = Math.min(ZMAX, zoomVal * 1.15); applyScale();
});
$('#z-out').addEventListener('click', () => {
  if (zoomMode === 'fit') { const vw = document.documentElement.clientWidth - 16; zoomVal = Math.min(vw, 1920) / 1920; }
  zoomMode = 'manual'; zoomVal = Math.max(ZMIN, zoomVal / 1.15); applyScale();
});
$('#z-fit').addEventListener('click', () => { zoomMode = 'fit'; applyScale(); });
window.addEventListener('resize', updateLayout);
// ao girar o aparelho, confere de novo (alguns celulares avisam antes de terminar de girar)
const aoGirar = () => { updateLayout(); setTimeout(updateLayout, 350); };
window.addEventListener('orientationchange', aoGirar);
if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', aoGirar);
// imprimir sempre usa o desenho do PDF, mesmo no celular
let mobBeforePrint = false;
window.addEventListener('beforeprint', () => { mobBeforePrint = mobOn; if (mobOn) setMob(false); });
window.addEventListener('afterprint', () => { if (mobBeforePrint) setMob(true); });

// ações
$('#btn-savebak').addEventListener('click', () => { openMenu(false); salvarBackup(); });
$('#btn-loadbak').addEventListener('click', () => $('#backup-file').click());
$('#backup-file').addEventListener('change', (e) => {
  const f = e.target.files && e.target.files[0];
  if (f) { openMenu(false); carregarBackup(f); }
  e.target.value = '';
});
prepararDrive($('#btn-drive-salvar')).addEventListener('click', () => { openMenu(false); salvarNoDrive(); });
prepararDrive($('#btn-drive-abrir')).addEventListener('click', () => { openMenu(false); carregarDoDrive(); });
$('#btn-clear').addEventListener('click', async () => {
  if (window.__fichaRemota) return; // o botão some enquanto o mestre edita a ficha de um player
  if (!(await confirmar('Apagar TODA a ficha salva neste navegador? Isso não tem volta.'))) return;
  localStorage.removeItem(KEY);
  savedExtra = {};
  for (const f of fields) { if (f.type === 'checkbox') f.checked = false; else f.value = ''; }
  const img = $('#portrait-img');
  if (img) { img.removeAttribute('src'); $('#portrait').classList.remove('hasimg'); }
  if (window.__clearBoard) window.__clearBoard();
  if (window.__clearNotes) window.__clearNotes();
  recalc();
  openMenu(false);
  status.textContent = 'Ficha limpa — comece de novo';
});

setupPortrait();
showPage(0);


// ---------- voltar do celular e do navegador: anda pra trás dentro do Sketcher ----------
// O site é uma página só; sem isto, o voltar do aparelho (botão, gesto, seta do navegador) saía do site. Agora cada passo
// que a pessoa dá — trocar de tela (tela inicial, entrada, sessões, sala e as abas dela, páginas da ficha) ou abrir algo
// por cima (menu ☰, Criação rápida, janelas, painéis) — vira uma entrada no histórico do navegador, e o voltar desfaz o
// último: fecha o que está por cima (como o Esc) ou volta pra tela anterior. Do primeiro passo pra trás, sai do site.
// Só entra no histórico o que a pessoa fez (toque ou tecla): o Chrome pula as entradas criadas sem isso.
// O que mudou sozinho (sessão carregando, volta do login) atualiza a entrada atual em vez de criar outra.

(() => {
  // o que conta como "algo por cima" (fecha com o Esc); a Criação rápida e as janelas da conta também
  const CAMADAS = ['#menu.open', '#sk-cria:not([hidden])', '#sk-conta-email:not([hidden])', '#ini-config:not([hidden])', '.cfm-bg',
    '.jn-bg', '.cm-modal-fundo', '#bkmodal.open', 'body.reading #lvdrawer.aberta', '#zoom-pop.open', '.cm-sino-painel:not([hidden])',
    '.cm-fx-menu', '.cm-fx-barra'];
  const visivel = (e) => !!e && e.getClientRects().length > 0;
  const camadas = () => CAMADAS.reduce((n, s) => n + [...document.querySelectorAll(s)].filter(visivel).length, 0);
  const bloqueado = () => visivel(document.getElementById('sk-termos')); // os Termos não saem com o voltar

  // onde a pessoa está: tela inicial, Comunidade (entrada, sessões, sala e aba) ou a página da ficha
  function lugar() {
    if (typeof escolhaRpg !== 'undefined' && escolhaRpg.aberta()) return 'inicio';
    const c = window.__comuLugar && window.__comuLugar.atual();
    if (c) return c;
    const i = [...document.querySelectorAll('.sheet')].findIndex((x) => x.classList.contains('active'));
    return 'pag:' + Math.max(0, i);
  }
  function irPara(l) {
    if (l === lugar()) return;
    if (l === 'inicio') { abrirEscolhaRpg(); return; }
    if (typeof escolhaRpg !== 'undefined' && escolhaRpg.aberta()) escolhaRpg.fechar();
    if (l.startsWith('pag:')) {
      if (window.__comuLugar) window.__comuLugar.ir(null);
      const i = +l.slice(4);
      if (typeof showPage === 'function' && document.querySelectorAll('.sheet')[i]) showPage(i);
      return;
    }
    if (window.__comuLugar) window.__comuLugar.ir(l);
  }

  // ---------- histórico: cada entrada guarda o lugar e quantas camadas estavam abertas ----------
  const passos = {};
  let atual = 0, proximo = 1, navegando = false, ultimoGesto = 0;
  const agora = () => ({ l: lugar(), n: camadas() });
  const igual = (a, b) => a && b && a.l === b.l && a.n === b.n;
  const comGesto = () => (navigator.userActivation ? navigator.userActivation.isActive : false) || Date.now() - ultimoGesto < 2500;

  function registrar() {
    if (navegando || bloqueado()) return;
    const s = agora(), ant = passos[atual];
    if (igual(s, ant)) return;
    // fechou o que estava aberto sem usar o voltar: só atualiza (a entrada anterior continua servindo)
    if (ant && s.l === ant.l && s.n < ant.n) { passos[atual] = s; return; }
    if (ant && comGesto()) {
      atual = proximo++;
      passos[atual] = s;
      try { history.pushState({ sk: atual }, ''); } catch { /* sem histórico */ }
    } else {
      passos[atual] = s;
      try { history.replaceState({ ...(history.state || {}), sk: atual }, ''); } catch { /* ok */ }
    }
  }

  // fecha o de cima com um Esc de mentira; devolve se algo mudou na página
  function fecharUmaCamada() {
    const obs = new MutationObserver(() => {});
    obs.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
    const alvo = document.activeElement && document.activeElement !== document.body ? document.activeElement : document;
    alvo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    const mudou = obs.takeRecords().length > 0;
    obs.disconnect();
    return mudou;
  }

  addEventListener('popstate', (e) => {
    const id = e.state && typeof e.state.sk === 'number' ? e.state.sk : 0;
    const alvo = passos[id] || passos[0];
    if (!alvo) return;
    const antes = agora(), anterior = atual;
    atual = id;
    if (bloqueado()) return;
    navegando = true;
    try {
      // primeiro fecha o que estiver por cima a mais; depois troca de tela
      for (let k = 0; k < 8 && camadas() > alvo.n; k++) if (!fecharUmaCamada()) break;
      if (lugar() !== alvo.l) irPara(alvo.l);
    } finally {
      setTimeout(() => {
        navegando = false;
        const depois = agora();
        passos[atual] = depois;
        // nada mudou (o que essa entrada fazia já tinha sido desfeito por outro caminho): anda mais um pra trás
        if (igual(depois, antes) && id > 0 && id < anterior) history.back();
      }, 80);
    }
  });

  // gesto da pessoa: anota a hora e confere o passo logo depois do que o clique/tecla fizer
  const depoisDoGesto = () => { ultimoGesto = Date.now(); setTimeout(registrar, 60); setTimeout(registrar, 400); };
  addEventListener('click', depoisDoGesto, true);
  addEventListener('keyup', depoisDoGesto, true);
  addEventListener('sk:pagina', () => setTimeout(registrar, 0));
  addEventListener('cm-fechou', () => setTimeout(registrar, 0));
  setInterval(registrar, 700); // o que muda sozinho (sessão chegando, login) atualiza a entrada atual

  // começo: a entrada de agora é a 0
  setTimeout(() => {
    passos[0] = agora();
    try { history.replaceState({ ...(history.state || {}), sk: 0 }, ''); } catch { /* ok */ }
  }, 0);
  window.__voltar = { lugar, passos: () => ({ atual, passos: { ...passos } }) };
})();
/* ================= quadro livre (história): a mesa tática, que cresce conforme anda =================
   Sem páginas: é um quadro só, feito de pedaços de QT × QT pontos (como os chunks do Minecraft). Começa com a área
   de antes (2 × 1 pedaços) e, quando a tela chega perto da borda (arrastando com a Mão, com dois dedos, rolando ou
   afastando o zoom), ganha pedaços daquele lado. Desenhar ou arrastar uma coisa perto da borda também gera. Só os
   pedaços desenhados têm canvas e vão pro armazenamento (WebP; onde não tem, PNG): o resto é fundo.
   Coordenadas: tudo é guardado em pontos do mundo (x, y podem ser negativos). #board tem o tamanho dos pedaços
   gerados e, dentro, #qd-mundo é deslocado pra que o ponto (0, 0) do mundo caia no lugar certo; pedaços, linhas de
   link e coisas soltas ficam no mundo. O canvas de efeitos (laser, laço) cobre só a tela e desenha convertendo.
   Ferramentas: Caneta, Borracha, Laço (contorna: o desenho de dentro vira um pedaço solto e as coisas de dentro vão
   junto; arrasta, Apagar, Duplicar, Cor, OK), Link (toca numa coisa e noutra: uma linha de dados liga as duas),
   Ping (alvo numerado), Laser (some sozinho), Mão, Nota, Texto, Imagem, Desfazer/Refazer (Ctrl+Z / Ctrl+Y).
   Formato salvo (v 2): { v, fundo, lim: {x0,y0,x1,y1} (pedaços gerados), tiles: {"cx,cy": imagem}, items, links }.
   As páginas de antes ({cur, pages}) viram áreas lado a lado (a página i começa em x = i × 2·QT), com o título num
   texto em cima; o desenho em JPEG sobre branco das páginas bem antigas perde o branco. */
const BOARD_KEY = chaveLocal('quadro');
const BOARD_OLD = SISTEMA.id === 'cpr' ? 'cpr-quadro-v1' : null; // quadro da versão bem antiga (só do CPR)
const QT = 1024; // lado de um pedaço do quadro, em pontos
const QD_FUNDOS = [['grade', 'Grade tática'], ['relevo', 'Mapa de relevo'], ['hex', 'Hexágonos'], ['circuito', 'Circuito'], ['branco', 'Papel branco']];
const QD_CORES = [['ficha', 'Cor da ficha'], ['#4de1ff', 'Ciano'], ['#7cff6b', 'Verde'], ['#ffd23f', 'Amarelo'], ['#ffffff', 'Branco'], ['#111111', 'Preto']];
const QD_TRACOS = [[3, 'fino'], [6, 'médio'], [12, 'grosso'], [22, 'marcador']];
const QD_MAX = 64; // no máximo 64 × 64 pedaços

function setupBoard() {
  const board = $('#board');
  if (!board) return;
  const $$ = (q) => [...document.querySelectorAll(q)];
  const mundo = $('#qd-mundo'), area = $('#qd-area'), palco = $('#qd-palco'), tela = $('#qd-tela'), svgLinks = $('#qd-links');
  const fx = $('#board-fx'), fxc = fx.getContext('2d'), mira = $('#qd-mira');
  let tool = 'caneta', corEsc = 'ficha', espessura = 6, drawing = false, last = null;
  let saveT = null, topZ = 10, rendered = false;
  const desfazer = [], refazer = [];
  const cor = () => (corEsc === 'ficha' ? corDaFicha() : corEsc);
  const novoId = () => `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const vazio = () => ({ v: 2, fundo: 'grade', lim: { x0: 0, y0: 0, x1: 1, y1: 0 }, tiles: {}, items: [], links: [] });

  // ---------- os dados (formato novo, ou as páginas de antes, que viram áreas na primeira exibição) ----------
  let dado = vazio(), antigas = null;
  try {
    let d = JSON.parse(localStorage.getItem(BOARD_KEY) || 'null');
    if (!d) {
      const old = BOARD_OLD && JSON.parse(localStorage.getItem(BOARD_OLD) || 'null');
      if (old) { d = { cur: 0, pages: [old] }; localStorage.removeItem(BOARD_OLD); }
    }
    if (d && d.v === 2) dado = { ...vazio(), ...d, lim: { ...vazio().lim, ...(d.lim || {}) }, tiles: d.tiles || {}, items: d.items || [], links: d.links || [] };
    else if (d && Array.isArray(d.pages) && d.pages.length) antigas = d.pages;
  } catch { /* corrompido — começa do zero */ }
  let lim = { ...dado.lim };

  // ---------- os pedaços ----------
  const tiles = new Map(); // "cx,cy" → { c, x (contexto) }
  const sujos = new Set(); // pedaços mudados desde o último salvar
  const chave = (cx, cy) => `${cx},${cy}`;
  function tile(cx, cy, criar) {
    const kk = chave(cx, cy);
    let t = tiles.get(kk);
    if (t || !criar) return t;
    garantir(cx, cy);
    const c = el('canvas', 'qd-tile');
    c.width = QT; c.height = QT;
    Object.assign(c.style, { left: `${cx * QT}px`, top: `${cy * QT}px` });
    mundo.insertBefore(c, mundo.firstChild);
    t = { c, x: c.getContext('2d') };
    tiles.set(kk, t);
    return t;
  }
  // os pedaços que um retângulo do mundo toca (criar: gera os que faltam)
  function cadaTile(x0, y0, x1, y1, criar, fn) {
    for (let cy = Math.floor(y0 / QT); cy <= Math.floor(y1 / QT); cy++) {
      for (let cx = Math.floor(x0 / QT); cx <= Math.floor(x1 / QT); cx++) {
        const t = tile(cx, cy, criar);
        if (!t) continue;
        tocar(cx, cy);
        t.x.save(); t.x.translate(-cx * QT, -cy * QT);
        fn(t.x);
        t.x.restore();
      }
    }
  }
  // um pedaço que vai mudar: guarda como estava (pro desfazer) e marca pra salvar
  function tocar(cx, cy) {
    const kk = chave(cx, cy), op = desfazer[desfazer.length - 1];
    if (op && op.aberta && !op.tiles.has(kk)) op.tiles.set(kk, copia(kk));
    sujos.add(kk);
  }
  function copia(kk) {
    const t = tiles.get(kk);
    if (!t) return null;
    const c = document.createElement('canvas'); c.width = QT; c.height = QT;
    c.getContext('2d').drawImage(t.c, 0, 0);
    return c;
  }
  const temTinta = (t) => {
    const p = t.x.getImageData(0, 0, QT, QT).data;
    for (let i = 3; i < p.length; i += 32) if (p[i] > 4) return true;
    return false;
  };

  // ---------- o tamanho do quadro (os pedaços gerados) ----------
  let W = 0, H = 0, k = 1;
  function layout() {
    W = (lim.x1 - lim.x0 + 1) * QT; H = (lim.y1 - lim.y0 + 1) * QT;
    Object.assign(board.style, { width: `${W}px`, height: `${H}px`, backgroundPosition: `${-lim.x0 * QT}px ${-lim.y0 * QT}px`, transform: `scale(${k})` });
    Object.assign(mundo.style, { left: `${-lim.x0 * QT}px`, top: `${-lim.y0 * QT}px` });
    Object.assign(svgLinks.style, { left: `${lim.x0 * QT}px`, top: `${lim.y0 * QT}px`, width: `${W}px`, height: `${H}px` });
    svgLinks.setAttribute('viewBox', `${lim.x0 * QT} ${lim.y0 * QT} ${W} ${H}`);
    area.style.width = `${Math.round(W * k)}px`;
    area.style.height = `${Math.round(H * k)}px`;
  }
  // gera os pedaços até (cx, cy); se cresceu pra esquerda ou pra cima, a tela não pula
  function garantir(cx, cy) {
    const n = { x0: Math.min(lim.x0, cx), y0: Math.min(lim.y0, cy), x1: Math.max(lim.x1, cx), y1: Math.max(lim.y1, cy) };
    if (n.x1 - n.x0 >= QD_MAX || n.y1 - n.y0 >= QD_MAX) return false;
    if (n.x0 === lim.x0 && n.y0 === lim.y0 && n.x1 === lim.x1 && n.y1 === lim.y1) return false;
    const dx = (lim.x0 - n.x0) * QT * k, dy = (lim.y0 - n.y0) * QT * k;
    lim = n; layout();
    if (dx) palco.scrollLeft += dx;
    if (dy) palco.scrollTop += dy;
    return true;
  }
  // a tela perto da borda: gera mais pedaços daquele lado (e sempre sobra espaço pra rolar)
  function crescer() {
    if (!rendered || !palco.clientWidth) return;
    const mx = palco.clientWidth * 0.35, my = palco.clientHeight * 0.35;
    for (let i = 0; i < 12; i++) {
      let mudou = false;
      if (palco.scrollLeft < mx) mudou = garantir(lim.x0 - 1, lim.y0) || mudou;
      if (palco.scrollLeft + palco.clientWidth > palco.scrollWidth - mx) mudou = garantir(lim.x1 + 1, lim.y0) || mudou;
      if (palco.scrollTop < my) mudou = garantir(lim.x0, lim.y0 - 1) || mudou;
      if (palco.scrollTop + palco.clientHeight > palco.scrollHeight - my) mudou = garantir(lim.x0, lim.y1 + 1) || mudou;
      if (!mudou) break;
    }
  }
  palco.addEventListener('scroll', () => { crescer(); fxPedir(); });

  // ---------- coordenadas ----------
  const escala = () => board.getBoundingClientRect().width / W || 1; // pontos da tela por ponto do mundo
  const escalaPalco = () => { const r = palco.getBoundingClientRect(); return palco.offsetWidth ? r.width / palco.offsetWidth : 1; };
  const noMundo = (e) => {
    const r = board.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width) + lim.x0 * QT, y: (e.clientY - r.top) * (H / r.height) + lim.y0 * QT };
  };
  // ponto do mundo → ponto do palco (CSS), pro canvas de efeitos
  const naTela = (p) => ({ x: area.offsetLeft + (p.x - lim.x0 * QT) * k - palco.scrollLeft, y: area.offsetTop + (p.y - lim.y0 * QT) * k - palco.scrollTop });
  // o meio do que está na tela, em pontos do mundo (onde nasce a nota, o texto, a imagem)
  const meioDaVista = () => ({
    x: (palco.scrollLeft + palco.clientWidth / 2 - area.offsetLeft) / k + lim.x0 * QT,
    y: (palco.scrollTop + palco.clientHeight / 2 - area.offsetTop) / k + lim.y0 * QT,
  });

  // ---------- salvar ----------
  const scheduleBoardSave = () => { clearTimeout(saveT); saveT = setTimeout(saveBoard, 600); };
  function itensAgora() {
    return [...mundo.querySelectorAll('.bimg')].map((w) => {
      const base = { id: w.dataset.id, x: parseFloat(w.style.left), y: parseFloat(w.style.top), w: parseFloat(w.style.width) };
      if (w.classList.contains('bping')) return { t: 'ping', n: w.dataset.n, ...base };
      if (w.classList.contains('btxt')) {
        const o = { t: 'txt', text: w.querySelector('.bedit').innerText, color: w.querySelector('.bedit').style.color || '', ...base };
        if (w.classList.contains('nota')) o.nota = true;
        return o;
      }
      return { t: 'img', src: w.querySelector('img').src, ...base };
    });
  }
  function snapshot() {
    if (!rendered) return; // nunca exibido: o que está salvo ainda é a verdade
    const items = itensAgora(), ids = new Set(items.map((i) => i.id));
    // a seleção do laço entra no que é salvo, sem soltar ela da tela
    const tirar = sel && sel.c ? colarPorUmInstante() : null;
    for (const kk of sujos) {
      const t = tiles.get(kk);
      if (t && temTinta(t)) dado.tiles[kk] = t.c.toDataURL('image/webp', 0.92);
      else delete dado.tiles[kk];
    }
    if (tirar) tirar(); else sujos.clear();
    dado.items = items;
    dado.links = dado.links.filter((l) => ids.has(l.a) && ids.has(l.b));
    dado.lim = { ...lim };
  }
  function persist() {
    if (window.__gravandoBackup) return; // um arquivo acabou de ser carregado: a página vai recarregar com ele
    try {
      localStorage.setItem(BOARD_KEY, JSON.stringify(antigas && !rendered ? { cur: 0, pages: antigas } : dado));
      scheduleSave(); // atualiza o status "salvo às…"
    } catch { status.textContent = 'Quadro grande demais pro armazenamento do navegador'; }
  }
  function saveBoard() { snapshot(); persist(); }

  // ---------- desfazer / refazer: só os pedaços que mudaram, as coisas e os links ----------
  function guardar() {
    if (!rendered) return;
    const op = desfazer[desfazer.length - 1];
    if (op) op.aberta = false;
    desfazer.push({ aberta: true, tiles: new Map(), items: itensAgora(), links: JSON.parse(JSON.stringify(dado.links)) });
    if (desfazer.length > 20) desfazer.shift();
    refazer.length = 0;
    botoesHistoria();
  }
  // volta pro estado da op e devolve a op do estado de agora (pra ir e voltar)
  function aplicar(op) {
    op.aberta = false;
    const volta = { aberta: false, tiles: new Map(), items: itensAgora(), links: JSON.parse(JSON.stringify(dado.links)) };
    for (const [kk, c] of op.tiles) {
      volta.tiles.set(kk, copia(kk));
      const [cx, cy] = kk.split(',').map(Number);
      const t = c ? tile(cx, cy, true) : tiles.get(kk);
      if (t) { t.x.clearRect(0, 0, QT, QT); if (c) t.x.drawImage(c, 0, 0); }
      sujos.add(kk);
    }
    mundo.querySelectorAll('.bimg').forEach((w) => w.remove());
    dado.links = op.links;
    for (const it of op.items) addItem(it);
    desenharLinks();
    scheduleBoardSave();
    return volta;
  }
  function botoesHistoria() { $('#bt-undo').disabled = !desfazer.length; $('#bt-redo').disabled = !refazer.length; }
  $('#bt-undo').addEventListener('click', () => {
    soltarSelecao(true);
    const op = desfazer.pop();
    if (!op) return;
    refazer.push(aplicar(op)); botoesHistoria();
  });
  $('#bt-redo').addEventListener('click', () => {
    soltarSelecao(true);
    const op = refazer.pop();
    if (!op) return;
    desfazer.push(aplicar(op)); botoesHistoria();
  });
  // atalhos (só com o quadro na tela e fora de campo de texto, que tem o próprio desfazer)
  document.addEventListener('keydown', (e) => {
    if (!document.body.classList.contains('on-board') || e.defaultPrevented) return;
    const alvo = e.target;
    if (alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName))) return;
    const ctrl = e.ctrlKey || e.metaKey, tecla = e.key.toLowerCase();
    if (ctrl && tecla === 'z' && !e.shiftKey) { e.preventDefault(); $('#bt-undo').click(); }
    else if (ctrl && (tecla === 'y' || (tecla === 'z' && e.shiftKey))) { e.preventDefault(); $('#bt-redo').click(); }
    else if (sel && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); apagarSelecao(); }
  });

  // ---------- montar na primeira exibição ----------
  const carregar = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
  async function montar() {
    layout();
    board.dataset.fundo = dado.fundo || 'grade';
    $('#qd-fundo').value = board.dataset.fundo;
    for (const it of dado.items) addItem(it);
    await Promise.all(Object.entries(dado.tiles).map(async ([kk, src]) => {
      const im = await carregar(src);
      if (!im) return;
      const [cx, cy] = kk.split(',').map(Number);
      tile(cx, cy, true).x.drawImage(im, 0, 0);
    }));
    sujos.clear();
    if (antigas) await migrar();
    desenharLinks();
  }
  // as páginas de antes: lado a lado, cada uma em 2 × 1 pedaços, com o título num texto em cima
  async function migrar() {
    const pags = antigas;
    antigas = null;
    dado.fundo = pags[0].fundo || 'branco';
    board.dataset.fundo = dado.fundo; $('#qd-fundo').value = dado.fundo;
    for (let i = 0; i < pags.length; i++) {
      const pg = pags[i], ox = i * 2 * QT;
      garantir(2 * i + 1, 0);
      if (pg.draw) {
        const im = await carregar(pg.draw);
        if (im) {
          const c = document.createElement('canvas'); c.width = 1860; c.height = 840;
          const x = c.getContext('2d'); x.drawImage(im, 0, 0, 1860, 840);
          if (/^data:image\/jpe?g/.test(pg.draw)) semBranco(x);
          cadaTile(ox, 0, ox + 1859, 839, true, (t) => t.drawImage(c, ox, 0));
        }
      }
      for (const it of (pg.items || [])) addItem({ ...it, id: it.id || novoId(), x: (+it.x || 0) + ox, y: +it.y || 0 });
      if (pg.title) addItem({ t: 'txt', id: novoId(), text: pg.title, x: ox + 10, y: -110, w: 900 });
      dado.links.push(...(pg.links || []));
    }
    saveBoard();
  }
  // desenho antigo (JPEG sobre branco): o branco vira transparente
  function semBranco(x) {
    const d = x.getImageData(0, 0, 1860, 840), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const m = Math.min(p[i], p[i + 1], p[i + 2]);
      if (m > 200) p[i + 3] = Math.round(255 * Math.max(0, (245 - m) / 45));
    }
    x.putImageData(d, 0, 0);
  }
  function addItem(it) {
    if (!it.id) it.id = novoId();
    if (it.t === 'txt') addText(it);
    else if (it.t === 'ping') addPing(it);
    else addImage(it.src, it);
  }

  // ---------- fundo, zoom, tela cheia ----------
  $('#qd-fundo').replaceChildren(...QD_FUNDOS.map(([v, n]) => { const o = el('option', '', n); o.value = v; return o; }));
  $('#qd-fundo').value = dado.fundo || 'grade';
  board.dataset.fundo = dado.fundo || 'grade';
  $('#qd-fundo').addEventListener('change', (e) => { dado.fundo = e.target.value; board.dataset.fundo = e.target.value; persist(); });
  // o que tem no quadro (pedaços desenhados e coisas), em pontos do mundo; nada: a área do começo
  function conteudo() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const junta = (a, b, c, d) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); };
    for (const [kk] of tiles) if (dado.tiles[kk] || sujos.has(kk)) { const [cx, cy] = kk.split(',').map(Number); junta(cx * QT, cy * QT, (cx + 1) * QT, (cy + 1) * QT); }
    for (const w of mundo.querySelectorAll('.bimg')) { const x = parseFloat(w.style.left), y = parseFloat(w.style.top); junta(x, y, x + w.offsetWidth, y + w.offsetHeight); }
    return x0 === Infinity ? null : { x0, y0, x1, y1 };
  }
  function zoom(novo, cx, cy) {
    const antes = k;
    k = Math.max(0.08, Math.min(3, novo));
    // o ponto (cx, cy) do palco fica no lugar
    const px = cx == null ? palco.clientWidth / 2 : cx, py = cy == null ? palco.clientHeight / 2 : cy;
    const lx = (palco.scrollLeft + px - area.offsetLeft) / antes, ly = (palco.scrollTop + py - area.offsetTop) / antes;
    layout();
    palco.scrollLeft = lx * k - px + area.offsetLeft;
    palco.scrollTop = ly * k - py + area.offsetTop;
    crescer();
    $('#qd-encaixar').textContent = `${Math.round(k * 100)}%`;
    $('#qd-encaixar').setAttribute('aria-label', `Mostrar tudo o que tem no quadro (zoom ${Math.round(k * 100)}%)`);
    fxPedir();
  }
  // olha pra um ponto do mundo (no meio da tela)
  function olhar(x, y) {
    palco.scrollLeft = area.offsetLeft + (x - lim.x0 * QT) * k - palco.clientWidth / 2;
    palco.scrollTop = area.offsetTop + (y - lim.y0 * QT) * k - palco.clientHeight / 2;
    crescer();
  }
  // mostrar tudo o que tem no quadro; vazio: a área do começo (no celular em pé, ela enche a altura)
  function encaixar() {
    if (!palco.clientWidth) return;
    const c = conteudo();
    if (!c) {
      const emPe = document.body.classList.contains('mob') || palco.clientHeight > palco.clientWidth;
      zoom(emPe ? palco.clientHeight / QT : Math.min(palco.clientWidth / (2 * QT), palco.clientHeight / QT));
      if (emPe) { palco.scrollLeft = area.offsetLeft - lim.x0 * QT * k; palco.scrollTop = area.offsetTop - lim.y0 * QT * k; crescer(); } else olhar(QT, QT / 2);
      return;
    }
    zoom(Math.min(palco.clientWidth / (c.x1 - c.x0), palco.clientHeight / (c.y1 - c.y0)) * 0.92);
    olhar((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2);
  }
  if (window.ResizeObserver) new ResizeObserver(() => { tamanhoFx(); crescer(); fxPedir(); }).observe(palco);
  $('#qd-mais').addEventListener('click', () => zoom(k * 1.25));
  $('#qd-menos').addEventListener('click', () => zoom(k / 1.25));
  $('#qd-encaixar').addEventListener('click', encaixar);
  palco.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const r = palco.getBoundingClientRect(), s = escalaPalco();
    zoom(k * (e.deltaY < 0 ? 1.12 : 1 / 1.12), (e.clientX - r.left) / s, (e.clientY - r.top) / s);
  }, { passive: false });
  function cheia(on) {
    document.body.classList.toggle('qd-cheio', on);
    $('#qd-cheia').setAttribute('aria-pressed', String(on));
    requestAnimationFrame(() => { tamanhoFx(); crescer(); fxPedir(); });
  }
  $('#qd-cheia').addEventListener('click', () => cheia(!document.body.classList.contains('qd-cheio')));
  aoEsc(45, () => {
    if (sel) { soltarSelecao(); return true; }
    if (document.body.classList.contains('qd-cheio')) { cheia(false); return true; }
    return false;
  });
  // a moldura de HUD (a mesma da criação): a de trás pinta o painel, a da frente as linhas por cima
  setTimeout(() => {
    if (!window.__criacaoHud) return;
    window.__criacaoHud.moldura(tela).svg.classList.add('qd-hud-fundo');
    window.__criacaoHud.moldura(tela);
  }, 0);

  // ---------- ferramentas ----------
  function setTool(t) {
    if (t !== 'laco') soltarSelecao();
    tool = t; linkDe = null; marcarLink();
    board.dataset.tool = t;
    $$('#qd-dock .qd-t').forEach((b) => { const on = b.dataset.tool === t; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  }
  $$('#qd-dock .qd-t').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
  $('#qd-maisbt').addEventListener('click', () => {
    const d = $('#qd-dock'), on = !d.classList.contains('aberto');
    d.classList.toggle('aberto', on);
    $('#qd-maisbt').setAttribute('aria-expanded', String(on));
  });
  $('#qd-cores').replaceChildren(...QD_CORES.map(([v, n]) => {
    const b = el('button', `qd-cor${v === corEsc ? ' on' : ''}`);
    b.type = 'button'; b.title = n; b.setAttribute('aria-label', n); b.dataset.cor = v;
    b.style.setProperty('--c', v === 'ficha' ? 'var(--red)' : v);
    b.addEventListener('click', () => escolherCor(v));
    return b;
  }), (() => {
    const l = el('label', 'qd-cor qd-outra'); l.title = 'Outra cor';
    const i = el('input'); i.type = 'color'; i.value = '#ff3b4e'; i.setAttribute('aria-label', 'Outra cor');
    i.addEventListener('input', () => { l.style.setProperty('--c', i.value); escolherCor(i.value); });
    l.append(i);
    return l;
  })());
  function escolherCor(v) {
    corEsc = v;
    $$('#qd-cores .qd-cor').forEach((b) => b.classList.toggle('on', b.dataset.cor === v || (b.classList.contains('qd-outra') && !QD_CORES.some(([c]) => c === v))));
    if (sel && sel.c) pintarSelecao();
    else if (tool !== 'caneta') setTool('caneta');
  }
  $('#bt-traco').addEventListener('click', () => {
    const i = (QD_TRACOS.findIndex((t) => t[0] === espessura) + 1) % QD_TRACOS.length;
    espessura = QD_TRACOS[i][0];
    $('#bt-traco').textContent = `Traço: ${QD_TRACOS[i][1]}`;
  });
  $('#bt-clear').addEventListener('click', async () => {
    if (!(await confirmar('Limpar o quadro inteiro (desenhos, notas, pings, textos e imagens)?'))) return;
    soltarSelecao(true, true);
    guardar();
    for (const [kk, t] of tiles) { const [cx, cy] = kk.split(',').map(Number); tocar(cx, cy); t.x.clearRect(0, 0, QT, QT); }
    mundo.querySelectorAll('.bimg').forEach((w) => w.remove());
    dado.links = [];
    desenharLinks();
    saveBoard();
  });
  // nota e texto nascem no meio do que está na tela
  $('#bt-nota').addEventListener('click', () => { guardar(); const m = meioDaVista(); addText({ nova: true, x: m.x - 150, y: m.y - 60 }, { nota: true }); scheduleBoardSave(); });
  $('#bt-text').addEventListener('click', () => { guardar(); const m = meioDaVista(); addText({ nova: true, x: m.x - 230, y: m.y - 30 }); scheduleBoardSave(); });

  // ---------- desenhar ----------
  function tracar(a, b) {
    const borracha = tool === 'borracha', largura = borracha ? Math.max(30, espessura * 3) : espessura, r = largura / 2 + 2;
    cadaTile(Math.min(a.x, b.x) - r, Math.min(a.y, b.y) - r, Math.max(a.x, b.x) + r, Math.max(a.y, b.y) + r, !borracha, (c) => {
      c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = largura;
      c.globalCompositeOperation = borracha ? 'destination-out' : 'source-over';
      c.strokeStyle = borracha ? '#000' : cor();
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    });
  }

  // ---------- efeitos (laser, laço): o canvas cobre só a tela ----------
  const lasers = [];
  let laco = null, fxRaf = 0;
  function tamanhoFx() {
    const d = devicePixelRatio || 1;
    Object.assign(fx.style, { left: `${palco.offsetLeft}px`, top: `${palco.offsetTop}px`, width: `${palco.clientWidth}px`, height: `${palco.clientHeight}px` });
    fx.width = Math.max(1, Math.round(palco.clientWidth * d)); fx.height = Math.max(1, Math.round(palco.clientHeight * d));
  }
  function fxPedir() { if (!fxRaf) fxRaf = requestAnimationFrame(fxQuadro); }
  function linhaFx(pts, fechar) {
    pts.forEach((q, i) => { const s = naTela(q); if (i) fxc.lineTo(s.x, s.y); else fxc.moveTo(s.x, s.y); });
    if (fechar) fxc.closePath();
  }
  function fxQuadro() {
    fxRaf = 0;
    const agora = performance.now(), d = devicePixelRatio || 1;
    fxc.setTransform(d, 0, 0, d, 0, 0);
    fxc.clearRect(0, 0, fx.width, fx.height);
    for (let i = lasers.length - 1; i >= 0; i--) {
      const l = lasers[i], a = l.fim ? 1 - (agora - l.fim) / 1500 : 1;
      if (a <= 0) { lasers.splice(i, 1); continue; }
      if (l.p.length < 2) continue;
      fxc.save();
      fxc.globalAlpha = a; fxc.lineCap = 'round'; fxc.lineJoin = 'round';
      fxc.shadowColor = '#7cff6b'; fxc.shadowBlur = 16; fxc.strokeStyle = '#7cff6b'; fxc.lineWidth = Math.max(3, 8 * k);
      fxc.beginPath(); linhaFx(l.p); fxc.stroke();
      fxc.shadowBlur = 0; fxc.strokeStyle = '#fff'; fxc.lineWidth = Math.max(1.2, 2.5 * k); fxc.stroke();
      fxc.restore();
    }
    if (laco && laco.length > 1) {
      fxc.save();
      fxc.setLineDash([10, 8]); fxc.lineDashOffset = -agora / 25;
      fxc.strokeStyle = '#4de1ff'; fxc.lineWidth = 2.5; fxc.fillStyle = 'rgba(77,225,255,.08)';
      fxc.beginPath(); linhaFx(laco, true); fxc.fill(); fxc.stroke();
      fxc.restore();
    }
    if (lasers.length || laco) fxPedir();
  }

  // ---------- laço: o desenho de dentro vira um pedaço solto; as coisas de dentro vão junto ----------
  let sel = null; // { el, c (canvas do pedaço ou null), x, y (onde o pedaço está no mundo), coisas, bx, by }
  const dentroDe = (p, poly) => {
    let d = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) d = !d;
    }
    return d;
  };
  const centro = (w) => ({ x: parseFloat(w.style.left) + w.offsetWidth / 2, y: parseFloat(w.style.top) + w.offsetHeight / 2 });
  const caminho = (c, poly, dx = 0, dy = 0) => { c.beginPath(); poly.forEach((p, i) => (i ? c.lineTo(p.x - dx, p.y - dy) : c.moveTo(p.x - dx, p.y - dy))); c.closePath(); };
  function fecharLaco(poly) {
    const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
    const x0 = Math.floor(Math.min(...xs)), y0 = Math.floor(Math.min(...ys)), x1 = Math.ceil(Math.max(...xs)), y1 = Math.ceil(Math.max(...ys));
    const coisas = [...mundo.querySelectorAll('.bimg')].filter((w) => dentroDe(centro(w), poly));
    if ((x1 - x0 < 4 || y1 - y0 < 4) && !coisas.length) return;
    guardar();
    // copia o desenho de dentro do contorno (de todos os pedaços que ele toca) e apaga do quadro
    let c = null;
    if (x1 - x0 >= 4 && y1 - y0 >= 4 && (x1 - x0) * (y1 - y0) < 6e7) {
      c = document.createElement('canvas'); c.width = x1 - x0; c.height = y1 - y0;
      const x = c.getContext('2d');
      x.save(); caminho(x, poly, x0, y0); x.clip();
      for (let cy = Math.floor(y0 / QT); cy <= Math.floor(y1 / QT); cy++) for (let cx = Math.floor(x0 / QT); cx <= Math.floor(x1 / QT); cx++) {
        const t = tiles.get(chave(cx, cy));
        if (t) x.drawImage(t.c, cx * QT - x0, cy * QT - y0);
      }
      x.restore();
      const px = x.getImageData(0, 0, c.width, c.height).data;
      let tem = false;
      for (let i = 3; i < px.length; i += 16) if (px[i] > 8) { tem = true; break; }
      if (tem) cadaTile(x0, y0, x1, y1, false, (t) => { t.globalCompositeOperation = 'destination-out'; caminho(t, poly); t.fill(); });
      else c = null;
    }
    if (!c && !coisas.length) { desfazer.pop(); botoesHistoria(); return; }
    // a caixa da seleção abraça o pedaço e as coisas
    let bx0 = c ? x0 : 1e9, by0 = c ? y0 : 1e9, bx1 = c ? x1 : -1e9, by1 = c ? y1 : -1e9;
    for (const w of coisas) {
      const l = parseFloat(w.style.left), t = parseFloat(w.style.top);
      bx0 = Math.min(bx0, l); by0 = Math.min(by0, t); bx1 = Math.max(bx1, l + w.offsetWidth); by1 = Math.max(by1, t + w.offsetHeight);
      w.classList.add('qd-marcado');
    }
    const caixa = el('div', 'qd-sel');
    Object.assign(caixa.style, { left: `${bx0 - 8}px`, top: `${by0 - 8}px`, width: `${bx1 - bx0 + 16}px`, height: `${by1 - by0 + 16}px` });
    if (c) { c.className = 'qd-sel-px'; Object.assign(c.style, { left: `${x0 - bx0 + 8}px`, top: `${y0 - by0 + 8}px` }); caixa.append(c); }
    const n = (c ? 1 : 0) + coisas.length;
    const acoes = el('div', 'qd-sel-acoes');
    acoes.append(el('span', 'qd-sel-n', `SELEÇÃO · ${n} ${n === 1 ? 'ITEM' : 'ITENS'}`));
    [['Apagar', apagarSelecao], ['Duplicar', duplicarSelecao], ['Cor', pintarSelecao], ['OK', () => soltarSelecao()]].forEach(([t, f]) => {
      const b = el('button', 'qd-bt qd-mini', t); b.type = 'button';
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => { e.stopPropagation(); f(); });
      acoes.append(b);
    });
    caixa.append(acoes);
    mundo.append(caixa);
    sel = { el: caixa, c, x: x0, y: y0, coisas, bx: bx0 - 8, by: by0 - 8 };
    caixa.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault(); e.stopPropagation();
      const s = escala(), sx = e.clientX, sy = e.clientY, ox = sel.bx, oy = sel.by, oc = { x: sel.x, y: sel.y };
      const orig = sel.coisas.map((w) => [w, parseFloat(w.style.left), parseFloat(w.style.top)]);
      caixa.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        const dx = (ev.clientX - sx) / s, dy = (ev.clientY - sy) / s;
        sel.bx = ox + dx; sel.by = oy + dy; sel.x = oc.x + dx; sel.y = oc.y + dy;
        caixa.style.left = `${sel.bx}px`; caixa.style.top = `${sel.by}px`;
        for (const [w, l, t] of orig) { w.style.left = `${l + dx}px`; w.style.top = `${t + dy}px`; }
        desenharLinks();
      };
      const up = () => { caixa.removeEventListener('pointermove', mv); caixa.removeEventListener('pointerup', up); caixa.removeEventListener('pointercancel', up); scheduleBoardSave(); };
      caixa.addEventListener('pointermove', mv); caixa.addEventListener('pointerup', up); caixa.addEventListener('pointercancel', up);
    });
  }
  const colar = (c, x, y) => cadaTile(x, y, x + c.width - 1, y + c.height - 1, true, (t) => { t.globalCompositeOperation = 'source-over'; t.drawImage(c, x, y); });
  // pra salvar com a seleção no lugar sem soltar ela: cola, e devolve o que desfaz a colagem
  function colarPorUmInstante() {
    const x = Math.round(sel.x), y = Math.round(sel.y), antes = new Map();
    for (let cy = Math.floor(y / QT); cy <= Math.floor((y + sel.c.height - 1) / QT); cy++) for (let cx = Math.floor(x / QT); cx <= Math.floor((x + sel.c.width - 1) / QT); cx++) {
      const kk = chave(cx, cy); antes.set(kk, copia(kk)); sujos.add(kk);
    }
    for (const [kk] of antes) { const [cx, cy] = kk.split(',').map(Number); tile(cx, cy, true).x.drawImage(sel.c, x - cx * QT, y - cy * QT); }
    return () => {
      for (const [kk, c] of antes) { const t = tiles.get(kk); if (!t) continue; t.x.clearRect(0, 0, QT, QT); if (c) t.x.drawImage(c, 0, 0); }
      sujos.clear(); for (const [kk] of antes) sujos.add(kk);
    };
  }
  // solta o pedaço de volta no desenho (descartar: some com ele)
  function soltarSelecao(semSalvar, descartar) {
    if (!sel) return;
    if (sel.c && !descartar) colar(sel.c, Math.round(sel.x), Math.round(sel.y));
    sel.coisas.forEach((w) => w.classList.remove('qd-marcado'));
    sel.el.remove();
    sel = null;
    if (!semSalvar) scheduleBoardSave();
  }
  function apagarSelecao() {
    if (!sel) return;
    sel.coisas.forEach((w) => w.remove());
    soltarSelecao(false, true);
    desenharLinks();
  }
  function duplicarSelecao() {
    if (!sel) return;
    if (sel.c) colar(sel.c, Math.round(sel.x), Math.round(sel.y));
    const mapa = {}, agora = itensAgora();
    sel.coisas = sel.coisas.map((w) => {
      const it = agora.find((i) => i.id === w.dataset.id);
      w.classList.remove('qd-marcado');
      const novo = { ...it, id: novoId() };
      mapa[it.id] = novo.id;
      addItem(novo);
      const n = mundo.querySelector(`.bimg[data-id="${novo.id}"]`);
      n.classList.add('qd-marcado');
      return n;
    });
    dado.links.filter((l) => mapa[l.a] && mapa[l.b]).forEach((l) => dado.links.push({ a: mapa[l.a], b: mapa[l.b] }));
    const d = 30; // a cópia fica selecionada, um pouco pro lado
    sel.x += d; sel.y += d; sel.bx += d; sel.by += d;
    sel.el.style.left = `${sel.bx}px`; sel.el.style.top = `${sel.by}px`;
    sel.coisas.forEach((w) => { w.style.left = `${parseFloat(w.style.left) + d}px`; w.style.top = `${parseFloat(w.style.top) + d}px`; });
    desenharLinks();
    scheduleBoardSave();
  }
  function pintarSelecao() {
    if (!sel || !sel.c) return;
    const x = sel.c.getContext('2d');
    x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = cor(); x.fillRect(0, 0, sel.c.width, sel.c.height); x.restore();
    scheduleBoardSave();
  }

  // ---------- link: uma linha de dados entre duas coisas ----------
  let linkDe = null;
  function marcarLink() { mundo.querySelectorAll('.qd-de').forEach((w) => w.classList.remove('qd-de')); if (linkDe) linkDe.classList.add('qd-de'); }
  board.addEventListener('pointerdown', (e) => {
    if (tool !== 'link') return;
    const w = e.target.closest('.bimg');
    e.preventDefault(); e.stopPropagation();
    if (!w || e.target.closest('.bdel')) { linkDe = null; marcarLink(); return; }
    if (!linkDe || linkDe === w) { linkDe = linkDe === w ? null : w; marcarLink(); return; }
    const a = linkDe.dataset.id, b = w.dataset.id;
    if (!dado.links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) { guardar(); dado.links.push({ a, b }); scheduleBoardSave(); }
    linkDe = null; marcarLink(); desenharLinks();
  }, true);
  let linksRaf = 0;
  function desenharLinks() {
    if (linksRaf) return;
    linksRaf = requestAnimationFrame(() => {
      linksRaf = 0;
      const partes = [];
      dado.links.forEach((l, i) => {
        const a = mundo.querySelector(`.bimg[data-id="${l.a}"]`), b = mundo.querySelector(`.bimg[data-id="${l.b}"]`);
        if (!a || !b) return;
        const p = centro(a), q = centro(b), mx = (p.x + q.x) / 2 + (q.y - p.y) * 0.15, my = (p.y + q.y) / 2 - (q.x - p.x) * 0.15;
        const d = `M${p.x.toFixed(1)} ${p.y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
        partes.push(`<path class="qd-lk" d="${d}"/><circle class="qd-lk-luz" r="6"><animateMotion dur="${(2 + (i % 3) * 0.4).toFixed(1)}s" repeatCount="indefinite" path="${d}"/></circle>`);
      });
      svgLinks.innerHTML = partes.join('');
    });
  }

  // ---------- andar pela tela: a Mão, dois dedos (também dão zoom) ----------
  function rolar(dx, dy) { palco.scrollLeft += dx; palco.scrollTop += dy; crescer(); }
  const dedos = new Map();
  let gesto = null;
  palco.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.size === 2) {
      // o segundo dedo cancela o traço que o primeiro começou
      laco = null; fxPedir();
      if (drawing && tool !== 'laser') { drawing = false; $('#bt-undo').click(); refazer.length = 0; botoesHistoria(); }
      drawing = false;
      const [a, b] = [...dedos.values()];
      gesto = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    }
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (!dedos.has(e.pointerId)) return;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gesto || dedos.size < 2) return;
    const [a, b] = [...dedos.values()], r = palco.getBoundingClientRect(), s = escalaPalco();
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.hypot(a.x - b.x, a.y - b.y);
    rolar(-(mx - gesto.mx) / s, -(my - gesto.my) / s);
    if (gesto.d > 0 && Math.abs(d / gesto.d - 1) > 0.01) zoom(k * (d / gesto.d), (mx - r.left) / s, (my - r.top) / s);
    gesto.d = d; gesto.mx = mx; gesto.my = my;
  });
  const tiraDedo = (e) => { dedos.delete(e.pointerId); if (dedos.size < 2) gesto = null; };
  window.addEventListener('pointerup', tiraDedo);
  window.addEventListener('pointercancel', tiraDedo);

  // ---------- no quadro: cada ferramenta ----------
  const noFundo = (e) => !e.target.closest('.bimg, .qd-sel');
  board.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (gesto || tool === 'link' || !noFundo(e)) return;
    const p = noMundo(e);
    if (tool === 'mao') {
      let sx = e.clientX, sy = e.clientY;
      const s = escalaPalco();
      board.setPointerCapture(e.pointerId);
      const mv = (ev) => { rolar(-(ev.clientX - sx) / s, -(ev.clientY - sy) / s); sx = ev.clientX; sy = ev.clientY; };
      const up = () => { board.removeEventListener('pointermove', mv); board.removeEventListener('pointerup', up); board.removeEventListener('pointercancel', up); };
      board.addEventListener('pointermove', mv); board.addEventListener('pointerup', up); board.addEventListener('pointercancel', up);
      return;
    }
    if (sel) soltarSelecao();
    if (tool === 'ping') { guardar(); addPing({ x: p.x - 20, y: p.y - 20 }); scheduleBoardSave(); return; }
    board.setPointerCapture(e.pointerId);
    if (tool === 'laco') { laco = [p]; fxPedir(); return; }
    if (tool === 'laser') { lasers.push({ p: [p], fim: 0 }); drawing = true; fxPedir(); return; }
    guardar();
    drawing = true; last = p;
    tracar(p, { x: p.x + 0.01, y: p.y + 0.01 }); // ponto único
  });
  board.addEventListener('pointermove', (e) => {
    const p = noMundo(e);
    if (e.pointerType === 'mouse') { mira.hidden = false; mira.style.left = `${p.x}px`; mira.style.top = `${p.y}px`; mira.textContent = `X${Math.round(p.x)} Y${Math.round(p.y)}`; }
    if (laco) { laco.push(p); fxPedir(); return; }
    if (!drawing) return;
    if (tool === 'laser') { lasers[lasers.length - 1].p.push(p); fxPedir(); return; }
    tracar(last, p);
    last = p;
  });
  board.addEventListener('pointerleave', () => { mira.hidden = true; });
  const endStroke = () => {
    if (laco) { const poly = laco; laco = null; fxPedir(); if (poly.length > 2) fecharLaco(poly); return; }
    if (!drawing) return;
    drawing = false;
    if (tool === 'laser') { lasers[lasers.length - 1].fim = performance.now(); fxPedir(); return; }
    scheduleBoardSave();
  };
  board.addEventListener('pointerup', endStroke);
  board.addEventListener('pointercancel', endStroke);

  // ---------- imagens, textos, notas e pings soltos ----------
  $('#bt-img').addEventListener('click', () => $('#board-file').click());
  $('#board-file').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const max = 700; const kk = Math.min(1, max / Math.max(im.width, im.height));
        let src = rd.result;
        if (kk < 1) {
          const c2 = document.createElement('canvas');
          c2.width = Math.round(im.width * kk); c2.height = Math.round(im.height * kk);
          c2.getContext('2d').drawImage(im, 0, 0, c2.width, c2.height);
          src = c2.toDataURL('image/jpeg', 0.82);
        }
        guardar();
        const m = meioDaVista();
        addImage(src, { x: m.x - 260, y: m.y - 200 });
        scheduleBoardSave();
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  });

  function base(w, pos, larg) {
    w.dataset.id = (pos && pos.id) || novoId();
    const x = pos && pos.x != null ? +pos.x : 100, y = pos && pos.y != null ? +pos.y : 100;
    w.style.left = `${x}px`; w.style.top = `${y}px`;
    if (larg) w.style.width = `${pos && pos.w ? pos.w : larg}px`;
    mundo.append(w);
    garantir(Math.floor(x / QT), Math.floor(y / QT)); // a coisa nasce dentro do quadro gerado
  }
  function apagar(w) { w.remove(); desenharLinks(); scheduleBoardSave(); }
  function addImage(src, pos) {
    const w = el('div', 'bimg');
    const im = el('img'); im.src = src; im.alt = 'Imagem do quadro'; im.draggable = false;
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = 'Remover imagem';
    const rsz = el('span', 'brsz');
    w.append(im, del, rsz);
    base(w, pos, 520);
    del.addEventListener('click', () => { guardar(); apagar(w); });
    w.addEventListener('pointerdown', (e) => { if (e.target === del || e.target === rsz) return; startDrag(e, w, w); });
    rsz.addEventListener('pointerdown', (e) => e.stopImmediatePropagation(), true);
    resizify(rsz, w);
    im.addEventListener('load', desenharLinks);
  }
  function addPing(pos) {
    const n = (pos && pos.n) || String([...mundo.querySelectorAll('.bping')].length + 1).padStart(2, '0');
    const w = el('div', 'bimg bping', `<i class="qd-ping-alvo" aria-hidden="true"></i><b>PING ${n}</b>`);
    w.dataset.n = n;
    w.setAttribute('aria-label', `Ping ${n}`);
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = 'Remover ping';
    w.append(del);
    base(w, pos);
    del.addEventListener('click', () => { guardar(); apagar(w); });
    w.addEventListener('pointerdown', (e) => { if (e.target === del) return; startDrag(e, w, w); });
  }
  function startDrag(e, w, captureEl) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (tool === 'link') return;
    e.preventDefault();
    w.classList.add('moving');
    w.style.zIndex = ++topZ;
    const s = escala();
    const sx = e.clientX, sy = e.clientY, ox = parseFloat(w.style.left), oy = parseFloat(w.style.top);
    captureEl.setPointerCapture(e.pointerId);
    let mexeu = false;
    const mv = (ev) => {
      if (!mexeu) { mexeu = true; guardar(); }
      const x = ox + (ev.clientX - sx) / s, y = oy + (ev.clientY - sy) / s;
      w.style.left = `${x}px`; w.style.top = `${y}px`;
      garantir(Math.floor(x / QT), Math.floor(y / QT));
      desenharLinks();
    };
    const up = () => {
      w.classList.remove('moving');
      captureEl.removeEventListener('pointermove', mv);
      captureEl.removeEventListener('pointerup', up);
      captureEl.removeEventListener('pointercancel', up);
      if (mexeu) scheduleBoardSave();
    };
    captureEl.addEventListener('pointermove', mv);
    captureEl.addEventListener('pointerup', up);
    captureEl.addEventListener('pointercancel', up);
  }
  function dragify(handle, w) { handle.addEventListener('pointerdown', (e) => startDrag(e, w, handle)); }
  function resizify(rsz, w) {
    rsz.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      w.classList.add('moving');
      const s = escala();
      const sx = e.clientX, ow = parseFloat(w.style.width);
      rsz.setPointerCapture(e.pointerId);
      const mv = (ev) => { w.style.width = `${Math.max(120, ow + (ev.clientX - sx) / s)}px`; desenharLinks(); };
      const up = () => {
        w.classList.remove('moving');
        rsz.removeEventListener('pointermove', mv);
        rsz.removeEventListener('pointerup', up);
        rsz.removeEventListener('pointercancel', up);
        scheduleBoardSave();
      };
      rsz.addEventListener('pointermove', mv);
      rsz.addEventListener('pointerup', up);
      rsz.addEventListener('pointercancel', up);
    });
  }
  // texto solto e nota (painel de holograma: título em cima, a linha de baixo em ciano)
  function addText(pos, opts) {
    const w = el('div', 'bimg btxt');
    const nova = !!(pos && pos.nova), ehNota = !!((pos && pos.nota) || (opts && opts.nota));
    if (ehNota) w.classList.add('nota');
    const grip = el('span', 'bgrip', '<i class="ic ic-arrastar" aria-hidden="true"></i>');
    const edit = el('div', 'bedit');
    edit.contentEditable = 'true';
    edit.setAttribute('aria-label', ehNota ? 'Nota do quadro' : 'Bloco de texto do quadro');
    edit.innerText = !nova ? (pos.text || '') : (ehNota ? 'PISTA\nSetor 07' : 'Escreve aqui…');
    if (!nova && pos.color && !ehNota) edit.style.color = pos.color;
    else if (nova && !ehNota) edit.style.color = cor();
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = ehNota ? 'Remover nota' : 'Remover texto';
    const rsz = el('span', 'brsz');
    w.append(grip, edit, del, rsz);
    base(w, nova ? { x: pos.x, y: pos.y } : pos, ehNota ? 300 : 460);
    del.addEventListener('click', () => { guardar(); apagar(w); });
    edit.addEventListener('input', () => { scheduleBoardSave(); desenharLinks(); });
    edit.addEventListener('keydown', (e) => { e.stopPropagation(); });
    edit.addEventListener('pointerdown', () => { w.style.zIndex = ++topZ; });
    dragify(grip, w);
    resizify(rsz, w);
    if (nova) { // texto novo: já entra em edição (foco imediato, senão a barra de espaço re-dispara o botão)
      edit.focus({ preventScroll: true });
      document.getSelection()?.selectAllChildren(edit);
    }
  }

  // ---------- pro resto do site (impressão, backup, começar do zero) e pros testes ----------
  window.__clearBoard = () => {
    if (sel) soltarSelecao(true, true);
    dado = vazio(); antigas = null; lim = { ...dado.lim };
    localStorage.removeItem(BOARD_KEY);
    for (const [, t] of tiles) t.c.remove();
    tiles.clear(); sujos.clear();
    mundo.querySelectorAll('.bimg').forEach((w) => w.remove());
    board.dataset.fundo = 'grade'; $('#qd-fundo').value = 'grade';
    desfazer.length = 0; refazer.length = 0; botoesHistoria();
    if (rendered) { layout(); encaixar(); desenharLinks(); }
  };
  // a impressão: o quadro todo numa folha (ou as páginas de antes, se ele nunca foi aberto)
  window.__boardPages = () => {
    if (antigas && !rendered) return antigas;
    snapshot();
    return [{ mundo: true, T: QT, fundo: dado.fundo, tiles: { ...dado.tiles }, items: dado.items, links: dado.links }];
  };
  window.__boardData = () => { snapshot(); persist(); return antigas && !rendered ? { cur: 0, pages: antigas } : JSON.parse(JSON.stringify(dado)); };
  window.__quadroTeste = {
    pixel: (x, y) => { const t = tiles.get(chave(Math.floor(x / QT), Math.floor(y / QT))); return t ? [...t.x.getImageData(((x % QT) + QT) % QT, ((y % QT) + QT) % QT, 1, 1).data] : [0, 0, 0, 0]; },
    naTela: (x, y) => { const r = board.getBoundingClientRect(); return [r.left + (x - lim.x0 * QT) * (r.width / W), r.top + (y - lim.y0 * QT) * (r.height / H)]; },
    lim: () => ({ ...lim }), k: () => k, escala, pedacos: () => [...tiles.keys()], olhar,
  };

  // o quadro fica numa página oculta: monta na primeira exibição e mostra tudo o que tem
  window.__boardShow = async () => {
    const primeira = !rendered;
    if (primeira) { rendered = true; await montar(); }
    requestAnimationFrame(() => { tamanhoFx(); if (primeira) encaixar(); else crescer(); fxPedir(); });
  };
}

setupBoard();
/* ================= janelas dentro da página + modelos do dossiê ================= */
function janela(titulo, corpo) {
  const bg = el('div', 'jn-bg');
  const box = el('div', 'jn'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  const hd = el('div', 'jn-hd'); hd.append(el('span', '', titulo));
  const x = el('button', '', '<i class="ic ic-fechar" aria-hidden="true"></i>'); x.type = 'button'; x.setAttribute('aria-label', 'Fechar');
  hd.append(x);
  const bd = el('div', 'jn-bd'); bd.append(corpo);
  box.append(hd, bd); bg.append(box);
  const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
  function fechar() { bg.remove(); document.removeEventListener('keydown', tecla, true); }
  x.addEventListener('click', fechar);
  bg.addEventListener('click', (e) => { if (e.target === bg) fechar(); });
  document.addEventListener('keydown', tecla, true);
  document.body.append(bg);
  return { fechar, bd };
}
const hojeBR = () => new Date().toLocaleDateString('pt-BR');
const MODELOS = [
  { tipo: 'livre', nome: 'Página em branco', desc: 'Só o papel, sem estrutura', titulo: () => '', html: () => '' },
  { tipo: 'sessao', nome: 'Diário de sessão', desc: 'O que rolou na mesa: grana, XP e ganchos',
    titulo: () => `Sessão ${hojeBR()}`,
    campos: ['Data', 'Onde a gente parou', 'O que aconteceu', 'Eddies ganhos / gastos', 'XP ganho', 'Gente nova', 'Pontas soltas pra próxima'] },
  { tipo: 'gig', nome: 'Gig (trabalho)', desc: 'Contrato do fixer: alvo, pagamento e o que deu errado',
    titulo: () => 'Gig — ',
    campos: ['Fixer / contratante', 'Objetivo', 'Alvo', 'Local (distrito)', 'Pagamento combinado', 'Prazo', 'Plano', 'O que deu errado', 'Pago'] },
  { tipo: 'contato', nome: 'Contato (NPC)', desc: 'Quem é, onde achar e quem deve favor a quem',
    titulo: () => 'Contato — ',
    campos: ['Nome / alcunha', 'Papel', 'Onde encontrar', 'Como conheci', 'Relação (aliado, neutro, inimigo)', 'Me deve / eu devo', 'Notas'] },
  { tipo: 'lugar', nome: 'Lugar de Night City', desc: 'Distrito, quem manda e os perigos',
    titulo: () => 'Lugar — ',
    campos: ['Nome', 'Distrito / zona', 'Quem manda (gangue, corp, ninguém)', 'Perigos', 'Contatos aqui', 'Notas'] },
  { tipo: 'inimigo', nome: 'Inimigo / ameaça', desc: 'Quem quer te ver morto e por quê',
    titulo: () => 'Inimigo — ',
    campos: ['Quem é', 'Por que me odeia', 'O que pode fazer contra mim', 'Recursos (gangue, corp, grana)', 'Última vez que apareceu', 'Fraquezas'] }
];
function modeloHTML(m) {
  if (!m.campos) return '';
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const head = `<div><b><font size="5">${esc(m.nome.toUpperCase())}</font></b></div>`;
  const linhas = m.campos.map((c) => `<div><b>${esc(c)}:</b>&nbsp;${c === 'Data' ? hojeBR() : ''}</div>`).join('');
  return `${head}${linhas}<div><br></div>`;
}
function escolherModelo(titulo, cb, semBranco) {
  const lista = el('div'); lista.style.cssText = 'display:flex;flex-direction:column;gap:8px';
  let j;
  for (const m of MODELOS) {
    if (semBranco && !m.campos) continue;
    const b = el('button', 'jn-op'); b.type = 'button';
    b.append(el('b', '', m.nome), el('small', '', m.desc));
    b.addEventListener('click', () => { j.fechar(); cb(m); });
    lista.append(b);
  }
  j = janela(titulo, lista);
  lista.querySelector('button')?.focus();
}

/* ================= anotações: o terminal (aparência e animações) =================
   window.__tm, usado por editor.js:
   - ligar(): ao entrar na página, a linha de cima varre e o texto se decifra (caracteres embaralhados que assentam);
   - trocar(fazer, depois): troca de aba com um glitch rápido e o texto novo se decifrando;
   - apagar(fazer): as letras da página caem e somem; depois liga a página que ficou;
   - salvo(coube): "salvo 16:39" pisca na barra de baixo e, de vez em quando, uma varredura desce pela tela; se não
     coube no navegador, a barra diz que não salvou;
   - marcar(termo): depois da busca, as palavras achadas ganham uma mira amarela que some sozinha;
   - status(arq, palavras): a barra de baixo.
   Ao digitar, cada letra nova acende em ciano e esfria (uma cópia por cima: o texto de verdade não é mexido).
   Tudo isso é por cima do editor (cópias e camadas sem clique): o que se escreve nunca muda por causa da animação.
   Também: a luz que segue o mouse, a formatação que aparece sobre o texto selecionado e o Ctrl+F (busca).
   Com "menos movimento" no aparelho, nada anima. */
(() => {
  const tela = $('#tm-tela');
  if (!tela) return;
  const pad = $('#notepad'), edit = $('#npedit'), fx = tela.querySelector('.tm-fx');
  const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const G = '#%&*<>/\\|=+$@01{}[]';
  const sorteio = () => G[Math.random() * G.length | 0];
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  // a folha tem zoom no PC: medidas da tela (getBoundingClientRect) ÷ escala = pontos do CSS
  const escala = (e) => (e.offsetWidth ? e.getBoundingClientRect().width / e.offsetWidth : 1);
  let ocupado = false;

  // ---------- decifrar: uma cópia do texto por cima, embaralhada, que vai assentando ----------
  function decifrar(dur = 520) {
    if (calmo() || !pad.offsetParent) return Promise.resolve();
    pad.querySelector('.tm-fantasma')?.remove();
    const f = edit.cloneNode(true);
    f.removeAttribute('id'); f.removeAttribute('contenteditable'); f.setAttribute('aria-hidden', 'true');
    f.classList.add('tm-fantasma');
    pad.append(f); pad.classList.add('tm-cobre');
    const nos = [];
    const w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT);
    // só o que está à vista (as primeiras linhas): o resto aparece pronto
    const ate = pad.scrollTop + pad.clientHeight;
    while (w.nextNode() && nos.length < 90) {
      const n = w.currentNode;
      if (!n.textContent.trim()) continue;
      if (n.parentElement.offsetTop > ate) break;
      nos.push({ n, txt: n.textContent });
    }
    const passo = nos.length ? Math.min(45, 420 / nos.length) : 0, um = Math.max(180, dur - passo * nos.length);
    const t0 = performance.now();
    // o título também se decifra (só se ninguém estiver escrevendo nele)
    const tit = $('#np-title'), titTxt = tit.value;
    return new Promise((fim) => {
      (function quadro() {
        const t = performance.now() - t0;
        let pronto = true;
        nos.forEach((o, i) => {
          const p = Math.max(0, Math.min(1, (t - i * passo) / um));
          if (p < 1) pronto = false;
          const k = Math.floor(o.txt.length * p);
          o.n.textContent = o.txt.slice(0, k) + [...o.txt.slice(k)].map((c) => (c.trim() ? sorteio() : c)).join('');
        });
        if (document.activeElement !== tit) {
          const p = Math.min(1, t / 380), k = Math.floor(titTxt.length * p);
          tit.value = titTxt.slice(0, k) + [...titTxt.slice(k)].map((c) => (c.trim() ? sorteio() : c)).join('');
          if (p < 1) pronto = false;
        }
        if (!pronto) { requestAnimationFrame(quadro); return; }
        if (document.activeElement !== tit) tit.value = titTxt;
        f.remove(); pad.classList.remove('tm-cobre');
        fim();
      })();
    });
  }

  function varrerLinha() {
    if (calmo()) return;
    fx.querySelector('.tm-linha').animate([{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 0 }],
      { duration: 700, easing: 'ease-out' });
  }
  function ligar() { varrerLinha(); return decifrar(620); }

  async function trocar(fazer, depois) {
    if (calmo() || ocupado || !pad.offsetParent) { fazer(); if (depois) depois(); return; }
    ocupado = true;
    try {
      tela.classList.remove('tm-gl'); void tela.offsetWidth; tela.classList.add('tm-gl');
      await esperar(170);
      fazer();
      await decifrar(480);
      tela.classList.remove('tm-gl');
    } finally { ocupado = false; }
    if (depois) depois();
  }

  // ---------- apagar: as letras caem ----------
  async function apagar(fazer) {
    if (calmo() || ocupado || !pad.offsetParent) { fazer(); return; }
    ocupado = true;
    try {
      const f = edit.cloneNode(true);
      f.removeAttribute('id'); f.removeAttribute('contenteditable'); f.setAttribute('aria-hidden', 'true');
      f.classList.add('tm-fantasma');
      pad.append(f); pad.classList.add('tm-cobre');
      const letras = [];
      const w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT), nos = [];
      while (w.nextNode()) nos.push(w.currentNode);
      for (const n of nos) {
        if (letras.length > 700) { n.textContent = ''; continue; }
        const frag = document.createDocumentFragment();
        for (const c of n.textContent) { const s = document.createElement('span'); s.className = 'tm-cai'; s.textContent = c; frag.append(s); letras.push(s); }
        n.replaceWith(frag);
      }
      await esperar(30);
      for (const s of letras) {
        s.style.transitionDelay = `${(Math.random() * 0.35).toFixed(2)}s`;
        s.style.transform = `translate(${Math.round(Math.random() * 40 - 20)}px,${Math.round(120 + Math.random() * 220)}px) rotate(${Math.round(Math.random() * 120 - 60)}deg)`;
        s.style.opacity = '0';
      }
      await esperar(1250);
      f.remove(); pad.classList.remove('tm-cobre');
      fazer();
      await ligar();
    } finally { ocupado = false; }
  }

  // ---------- salvar ----------
  let ultimaVarredura = 0;
  function salvo(coube = true) {
    const st = $('#tm-st-salvo'), d = new Date();
    st.classList.toggle('erro', !coube);
    if (!coube) { st.textContent = 'não salvou: sem espaço no navegador'; return; }
    st.textContent = `salvo ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (calmo() || !pad.offsetParent) return;
    st.classList.remove('pisca'); void st.offsetWidth; st.classList.add('pisca');
    if (Date.now() - ultimaVarredura < 8000) return; // discreto: no máximo uma varredura a cada 8 s
    ultimaVarredura = Date.now();
    fx.querySelector('.tm-scan').animate([{ top: '-100px' }, { top: `${tela.offsetHeight}px` }], { duration: 900, easing: 'ease-in-out' });
  }
  function status(arq, palavras) {
    $('#tm-st-arq').textContent = arq;
    $('#tm-st-pal').textContent = palavras;
  }

  // ---------- buscar: mira nas palavras achadas ----------
  const semAcento = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function marcar(termo) {
    const alvo = semAcento(termo || '');
    if (alvo.length < 2) return;
    pad.querySelectorAll('.tm-mira').forEach((m) => m.remove());
    const pr = pad.getBoundingClientRect(), k = escala(pad);
    const w = document.createTreeWalker(edit, NodeFilter.SHOW_TEXT);
    let primeira = null, n = 0;
    while (w.nextNode() && n < 40) {
      const no = w.currentNode, txt = no.textContent;
      // letra a letra, pra posição bater com o texto original (acentos têm o mesmo tamanho)
      const plano = [...txt].map((c) => semAcento(c)[0] || c).join('');
      let at = plano.indexOf(alvo);
      while (at >= 0 && n < 40) {
        const r = document.createRange();
        r.setStart(no, at); r.setEnd(no, Math.min(txt.length, at + alvo.length));
        for (const q of r.getClientRects()) {
          const m = el('div', 'tm-mira');
          const x = (q.left - pr.left) / k + pad.scrollLeft, y = (q.top - pr.top) / k + pad.scrollTop;
          Object.assign(m.style, { left: `${x - 3}px`, top: `${y - 2}px`, width: `${q.width / k + 6}px`, height: `${q.height / k + 4}px` });
          pad.append(m);
          if (primeira == null) primeira = y;
          setTimeout(() => m.remove(), 2900);
        }
        n++;
        at = plano.indexOf(alvo, at + alvo.length);
      }
    }
    if (primeira != null && (primeira < pad.scrollTop || primeira > pad.scrollTop + pad.clientHeight - 40)) pad.scrollTop = Math.max(0, primeira - pad.clientHeight / 3);
  }

  // ---------- digitar: a letra nova acende em ciano e esfria ----------
  edit.addEventListener('input', (e) => {
    if (calmo() || e.inputType !== 'insertText' || !e.data || pad.querySelectorAll('.tm-faisca').length > 14) return;
    const s = document.getSelection();
    if (!s.rangeCount) return;
    const r = s.getRangeAt(0).cloneRange();
    const no = r.startContainer;
    if (no.nodeType !== 3 || r.startOffset < 1) return;
    const letra = e.data.slice(-1);
    // o retângulo da letra que acabou de entrar (antes do cursor)
    const q = document.createRange(); q.setStart(no, r.startOffset - 1); q.setEnd(no, r.startOffset);
    const b = q.getClientRects()[0];
    if (!b || !b.width) return;
    const pr = pad.getBoundingClientRect(), k = escala(pad), est = getComputedStyle(no.parentElement);
    const f = el('span', 'tm-faisca');
    f.textContent = letra;
    Object.assign(f.style, {
      left: `${(b.left - pr.left) / k + pad.scrollLeft}px`, top: `${(b.top - pr.top) / k + pad.scrollTop}px`,
      font: est.font, lineHeight: `${b.height / k}px`,
    });
    f.addEventListener('animationend', () => f.remove());
    pad.append(f);
  });

  // ---------- luz do mouse ----------
  tela.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = tela.getBoundingClientRect(), k = escala(tela);
    tela.style.setProperty('--mx', `${(e.clientX - r.left) / k}px`);
    tela.style.setProperty('--my', `${(e.clientY - r.top) / k}px`);
  });
  tela.addEventListener('pointerleave', () => { tela.style.setProperty('--mx', '-400px'); });

  // ---------- formatação sobre o texto selecionado ----------
  const barra = $('#tm-fmt');
  function posicionar() {
    const s = document.getSelection();
    if (!s.rangeCount || s.isCollapsed || !edit.contains(s.anchorNode) || !edit.contains(s.focusNode)) { barra.hidden = true; return; }
    barra.hidden = false;
    if (document.body.classList.contains('mob') || document.body.classList.contains('land')) return; // no celular fica presa embaixo
    const r = s.getRangeAt(0).getBoundingClientRect(), tr = tela.getBoundingClientRect(), k = escala(tela);
    let x = (r.left + r.width / 2 - tr.left) / k - barra.offsetWidth / 2;
    let y = (r.top - tr.top) / k - barra.offsetHeight - 12;
    if (y < 8) y = (r.bottom - tr.top) / k + 12;
    x = Math.max(10, Math.min(tela.offsetWidth - barra.offsetWidth - 10, x));
    barra.style.left = `${x}px`; barra.style.top = `${y}px`;
  }
  document.addEventListener('selectionchange', posicionar);
  pad.addEventListener('scroll', () => { if (!barra.hidden) posicionar(); });

  // ---------- Ctrl+F: busca nas anotações (com a página à vista) ----------
  const naPagina = () => !!tela.closest('.sheet.active') && !document.querySelector('.jn-bg, .cfm-bg');
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f' && naPagina()) {
      e.preventDefault(); e.stopPropagation();
      $('#nt-busca').click();
    }
  }, true);

  // entrar na página liga o terminal
  addEventListener('sk:pagina', (e) => { if (e.detail.pagina === 3) setTimeout(ligar, 30); });

  window.__tm = { ligar, trocar, apagar, salvo, status, marcar, decifrar };
})();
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
      return true;
    } catch { status.textContent = 'Anotações grandes demais pro armazenamento do navegador'; return false; }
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

/* ================= anotações: a cor da caneta =================
   A fileira de cores do terminal (#tm-pen), sempre à vista. A cor marcada é a que escreve: vale pro que for digitado
   dali em diante, em qualquer linha ou página, até trocar (fica em 'sk-caneta', neste navegador). Com texto
   selecionado, tocar numa cor pinta só o selecionado e a caneta continua como estava.
   O último botão abre o círculo cromático: ângulo = matiz, distância do meio = saturação, e a barra embaixo é o brilho.
   A cor entra no texto como style="color: rgb(…)" (execCommand), então salva, vai no backup e passa pelo limparHtml. */
(() => {
  const edit = $('#npedit'), fila = $('#tm-pen'), roda = $('#tm-roda');
  if (!edit || !fila || !roda) return;
  const GUARDA = 'sk-caneta';
  // o terminal é escuro no claro e no escuro: todas as prontas são claras
  const CORES = [['normal', 'Normal', 'var(--tm-tx)'], ['ficha', 'Cor da ficha', 'var(--hud)'], ['#4de1ff', 'Ciano'], ['#7aa8ff', 'Azul'],
    ['#7cff6b', 'Verde'], ['#ffd23f', 'Amarelo'], ['#ff9b4a', 'Laranja'], ['#ff7ac8', 'Rosa'], ['#c39bff', 'Roxo']];
  const pronta = (v) => CORES.some(([c]) => c === v);
  let caneta = 'normal';
  try { const g = localStorage.getItem(GUARDA); if (pronta(g) || /^#[0-9a-f]{6}$/.test(g || '')) caneta = g; } catch { /* ok */ }

  // ---------- contas de cor ----------
  const px = document.createElement('canvas'); px.width = px.height = 1;
  const ctx = px.getContext('2d', { willReadFrequently: true });
  const lidas = {};
  // qualquer cor do CSS (inclusive oklch) → [r, g, b]
  function rgbDe(css) {
    if (!lidas[css]) { ctx.fillStyle = '#000'; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1); lidas[css] = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3); }
    return lidas[css];
  }
  const hexDe = (rgb) => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
  const perto = (a, b) => a.every((n, i) => Math.abs(n - b[i]) <= 3);
  function hsvRgb(h, s, v) { return [5, 3, 1].map((n) => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); }); }
  function rgbHsv([r, g, b]) {
    const M = Math.max(r, g, b), d = M - Math.min(r, g, b);
    const h = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, M ? d / M : 0, M / 255];
  }

  // ---------- a fileira ----------
  const botoes = CORES.map(([v, nome, css]) => {
    const b = el('button', 'tm-pc'); b.type = 'button'; b.title = nome; b.setAttribute('aria-label', nome); b.dataset.cor = v;
    b.style.setProperty('--c', css || v);
    b.addEventListener('click', () => { abrirRoda(false); escolher(v); });
    return b;
  });
  const bRoda = el('button', 'tm-pc tm-pc-roda'); bRoda.type = 'button'; bRoda.title = 'Escolher no círculo cromático';
  bRoda.setAttribute('aria-label', 'Escolher no círculo cromático'); bRoda.setAttribute('aria-expanded', 'false');
  bRoda.append(el('i'));
  bRoda.addEventListener('click', () => abrirRoda(roda.hidden));
  fila.append(...botoes, bRoda);
  // tocar na fileira não tira o cursor (nem a seleção) do texto
  fila.addEventListener('pointerdown', (e) => e.preventDefault());

  // a cor de verdade: a normal e a da ficha saem do CSS (a da ficha acompanha a cor do site)
  const corDa = (v) => rgbDe(pronta(v) ? getComputedStyle(botoes[CORES.findIndex(([c]) => c === v)]).backgroundColor : v);
  function mostrar() {
    for (const b of botoes) { const on = b.dataset.cor === caneta; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    const livre = !pronta(caneta);
    bRoda.classList.toggle('on', livre); bRoda.setAttribute('aria-pressed', String(livre));
    if (livre) bRoda.style.setProperty('--c', caneta);
  }

  // ---------- escrever com a cor ----------
  const noTexto = () => {
    const s = document.getSelection();
    return document.activeElement === edit && s.rangeCount && edit.contains(s.anchorNode) && edit.contains(s.focusNode) ? s : null;
  };
  const pintar = (v) => document.execCommand('foreColor', false, hexDe(corDa(v)));
  function escolher(v) {
    const s = noTexto();
    if (s && !s.isCollapsed) { pintar(v); return; }
    caneta = v;
    try { localStorage.setItem(GUARDA, v); } catch { /* sem espaço: vale só até recarregar */ }
    mostrar();
    if (s) pintar(v);
  }
  // o cursor está no meio de uma palavra: é correção, a letra nova fica da cor da palavra
  function noMeio(s) {
    const n = s.anchorNode, o = s.anchorOffset, letra = /[\p{L}\p{N}]/u;
    return n.nodeType === 3 && o > 0 && letra.test(n.data[o - 1]) && letra.test(n.data[o] || '');
  }
  function corEscrita(no) {
    for (let e = no.nodeType === 1 ? no : no.parentElement; e && e !== edit; e = e.parentElement) if (e.style.color || e.hasAttribute('color')) return true;
    return false;
  }
  // o cursor mudou de lugar: o navegador esquece a cor escolhida, então ela é posta de novo
  let digitando = false, compondo = false;
  function firmar() {
    const s = noTexto();
    if (!s || !s.isCollapsed || compondo || noMeio(s)) return;
    if (caneta === 'normal' && !corEscrita(s.anchorNode)) return; // texto comum não precisa de cor escrita nele
    if (!perto(rgbDe(document.queryCommandValue('foreColor') || '#000'), corDa(caneta))) pintar(caneta);
  }
  edit.addEventListener('compositionstart', () => { compondo = true; });
  edit.addEventListener('compositionend', () => { compondo = false; });
  edit.addEventListener('input', (e) => { digitando = /^(insertText|insertCompositionText|delete)/.test(e.inputType || ''); });
  for (const t of ['keydown', 'pointerdown']) edit.addEventListener(t, () => { digitando = false; }, true);
  document.addEventListener('selectionchange', () => {
    // quem mexeu no cursor foi a digitação: a letra seguinte continua na mesma cor (menos se a linha ficou vazia)
    if (digitando) { digitando = false; const n = document.getSelection().anchorNode; if (n && n.nodeType === 3 && n.data) return; }
    firmar();
  });
  edit.addEventListener('focus', () => setTimeout(firmar, 0));

  // ---------- o círculo cromático ----------
  const disco = roda.querySelector('.tm-disco'), brilho = roda.querySelector('.tm-brilho'), amostra = roda.querySelector('.tm-amostra');
  let hsv = [190, 0.7, 1];
  function desenhar() {
    const [h, s, v] = hsv, a = h * Math.PI / 180, cor = hexDe(hsvRgb(h, s, v));
    disco.style.setProperty('--px', `${50 + Math.sin(a) * s * 50}%`); disco.style.setProperty('--py', `${50 - Math.cos(a) * s * 50}%`);
    disco.style.setProperty('--escuro', String(1 - v));
    brilho.style.setProperty('--px', `${v * 100}%`); brilho.style.setProperty('--cheia', hexDe(hsvRgb(h, s, 1)));
    amostra.style.setProperty('--c', cor); amostra.lastElementChild.textContent = cor;
    disco.setAttribute('aria-valuenow', String(Math.round(h))); disco.setAttribute('aria-valuetext', cor);
    brilho.setAttribute('aria-valuenow', String(Math.round(v * 100)));
    return cor;
  }
  function abrirRoda(sim) {
    if (sim === !roda.hidden) return;
    roda.hidden = !sim;
    bRoda.setAttribute('aria-expanded', String(sim));
    if (!sim) return;
    if (!pronta(caneta)) hsv = rgbHsv(rgbDe(caneta));
    desenhar();
    // logo abaixo da fileira, com a borda direita na do botão (no celular o CSS encosta nos dois lados)
    const t = roda.offsetParent, tr = t.getBoundingClientRect(), r = bRoda.getBoundingClientRect(), k = tr.width / t.offsetWidth;
    roda.style.top = `${Math.max(8, Math.min((r.bottom - tr.top) / k + 10, t.offsetHeight - roda.offsetHeight - 10))}px`;
    roda.style.left = `${Math.max(10, Math.min((r.right - tr.left) / k - roda.offsetWidth, t.offsetWidth - roda.offsetWidth - 10))}px`;
  }
  // arrastar no disco ou na barra: mostra na hora, e a cor vale ao soltar
  function arrastar(alvo, ler) {
    alvo.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      e.preventDefault(); // o cursor fica no texto
      alvo.setPointerCapture(e.pointerId);
      const mv = (ev) => { const r = alvo.getBoundingClientRect(); ler((ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height); desenhar(); };
      const fim = () => { for (const [t, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', fim]]) alvo.removeEventListener(t, f); };
      const up = (ev) => { mv(ev); fim(); escolher(desenhar()); };
      alvo.addEventListener('pointermove', mv); alvo.addEventListener('pointerup', up); alvo.addEventListener('pointercancel', fim);
      mv(e);
    });
  }
  arrastar(disco, (x, y) => {
    const dx = x * 2 - 1, dy = y * 2 - 1;
    hsv[0] = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360; hsv[1] = Math.min(1, Math.hypot(dx, dy));
  });
  arrastar(brilho, (x) => { hsv[2] = Math.max(0, Math.min(1, x)); });
  // pelo teclado: setas no disco (matiz e saturação) e na barra (brilho)
  const teclas = (alvo, i, passo, j, passo2) => alvo.addEventListener('keydown', (e) => {
    const d = { ArrowRight: [i, passo], ArrowLeft: [i, -passo], ArrowUp: [j, passo2], ArrowDown: [j, -passo2] }[e.key];
    if (!d) return;
    e.preventDefault(); e.stopPropagation();
    hsv[d[0]] = d[0] ? Math.max(0, Math.min(1, hsv[d[0]] + d[1])) : (hsv[0] + d[1] + 360) % 360;
    escolher(desenhar());
  });
  teclas(disco, 0, 5, 1, 0.05); teclas(brilho, 2, 0.05, 2, 0.05);
  document.addEventListener('pointerdown', (e) => { if (!roda.hidden && !roda.contains(e.target) && !fila.contains(e.target)) abrirRoda(false); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !roda.hidden) { e.stopPropagation(); abrirRoda(false); } }, true);
  addEventListener('sk:pagina', () => abrirRoda(false));

  mostrar();
})();
/* ================= leitor de livros: barra e painel que somem e se montam em cubos =================
   efeitoCubos(el, some, op): o elemento é dividido numa grade de quadradinhos (quase quadrados). Sumindo, numa
   varredura (com um pouco de sorte) cada quadradinho sai do elemento e vira um cubo que voa e some; montando,
   os cubos chegam espalhados e cada um que encaixa devolve aquele pedaço. O elemento só é recortado
   (clip-path: path() com um retângulo por quadradinho no lugar); os cubos vão num <canvas> por cima, leve
   mesmo com centenas. Quem chama já mudou o estado (classes, cliques); o efeito é só visual e, durante ele,
   op.classe mantém o elemento visível. Pra quem pede menos movimento, nada de cubos.
   Usos: a barra de cima (tocar na página esconde/mostra) e o painel de livros/páginas salvas/busca. */
(() => {
  const ativos = new Map(); // elemento → { raf, fim() }

  const corDe = (expr, ref) => {
    const s = document.createElement('i'); s.style.color = expr; s.style.display = 'none';
    ref.append(s); const c = getComputedStyle(s).color; s.remove(); return c;
  };

  // grade: quadradinhos de ~16–34px (maiores em elemento grande, pra não passar de umas 350 peças)
  function grade(r, op) {
    const lado = Math.max(16, Math.min(34, Math.sqrt((r.width * r.height) / 340)));
    const linhas = Math.max(2, Math.round(r.height / lado)), th = r.height / linhas;
    const cols = Math.max(2, Math.round(r.width / th)), tw = r.width / cols;
    const ts = [];
    for (let l = 0; l < linhas; l++) {
      for (let c = 0; c < cols; c++) {
        const [a, b] = op.eixo === 'y' ? [l / linhas, c / cols] : [c / cols, l / linhas];
        const ordem = Math.min(1, Math.max(0, a * 0.78 + b * 0.06 + Math.random() * 0.16));
        ts.push({ x: c * tw, y: l * th, w: tw, h: th, ordem, dentro: true, giro: (Math.random() * 2 - 1) * 5, cor2: Math.random() < 0.12,
          sai: op.sai(), vem: op.vem() });
      }
    }
    return ts;
  }
  const n2 = (v) => Math.round(v * 100) / 100;
  function recortar(el, ts) {
    const d = ts.filter((t) => t.dentro).map((t) => `M${n2(t.x)} ${n2(t.y)}h${n2(t.w)}v${n2(t.h)}h${n2(-t.w)}Z`).join('');
    el.style.clipPath = `path('${d || 'M0 0Z'}')`;
  }
  function tela() {
    const c = document.createElement('canvas');
    c.className = 'lv-cubos'; c.setAttribute('aria-hidden', 'true');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(innerWidth * dpr); c.height = Math.round(innerHeight * dpr);
    document.body.append(c);
    const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    return { c, ctx };
  }
  // um cubo em perspectiva simples: frente preta com borda na cor do site, topo na cor (às vezes na de
  // destaque) e lado na cor escurecida
  function cubo(ctx, cx, cy, s, giro, alfa, cores, cor2) {
    if (alfa <= 0.01 || s < 0.5) return;
    const m = s / 2, d = s * 0.28;
    ctx.save(); ctx.globalAlpha = alfa; ctx.translate(cx, cy); ctx.rotate(giro);
    ctx.fillStyle = cor2 ? cores.acc2 : cores.red;
    ctx.beginPath(); ctx.moveTo(-m, -m); ctx.lineTo(-m + d, -m - d); ctx.lineTo(m + d, -m - d); ctx.lineTo(m, -m); ctx.closePath(); ctx.fill();
    ctx.fillStyle = cores.red;
    ctx.beginPath(); ctx.moveTo(m, -m); ctx.lineTo(m + d, -m - d); ctx.lineTo(m + d, m - d); ctx.lineTo(m, m); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fill();
    ctx.fillStyle = '#0d0d0d'; ctx.fillRect(-m, -m, s, s);
    ctx.strokeStyle = cores.red; ctx.lineWidth = Math.max(1, s / 12); ctx.strokeRect(-m, -m, s, s);
    ctx.restore();
  }

  function pararCubos(el) {
    const a = ativos.get(el); if (!a) return;
    ativos.delete(el); cancelAnimationFrame(a.raf); a.fim();
  }
  function efeitoCubos(el, some, op) {
    pararCubos(el);
    if (!document.body.classList.contains('reading') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.classList.add(op.classe); // visível durante o efeito (mesmo já "fechado")
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) { el.classList.remove(op.classe); return; }
    const ts = grade(r, op);
    const cores = { red: corDe('var(--red)', el), acc2: corDe('var(--acc2, #fcee0a)', el) };
    const { c, ctx } = tela();
    if (!some) ts.forEach((t) => { t.dentro = false; });
    recortar(el, ts);
    const spread = op.spread || 260, voo = some ? 420 : 340, ini = performance.now();
    // no fim volta tudo sem transição (senão o elemento inteiro piscaria sumindo de novo)
    const fim = () => { c.remove(); el.style.transition = 'none'; el.classList.remove(op.classe); el.style.clipPath = ''; void el.offsetWidth; el.style.transition = ''; };
    const quadro = (agora) => {
      const t = agora - ini;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      let mudou = false;
      for (const q of ts) {
        const k = (t - q.ordem * spread) / voo;
        const cx = r.left + q.x + q.w / 2, cy = r.top + q.y + q.h / 2, s = Math.min(q.w, q.h) * 0.92;
        if (some) {
          if (k < 0) continue;
          if (q.dentro) { q.dentro = false; mudou = true; }
          if (k >= 1) continue;
          const tt = k * voo / 1000; // segundos de voo: impulso, gravidade e encolhendo
          cubo(ctx, cx + q.sai[0] * tt, cy + q.sai[1] * tt + 750 * tt * tt, s * (1 - 0.55 * k), q.giro * tt, 1 - k * k, cores, q.cor2);
        } else {
          if (k >= 1) { if (!q.dentro) { q.dentro = true; mudou = true; } continue; }
          if (k < 0) continue;
          const e = 1 - Math.pow(1 - k, 3); // chega freando
          cubo(ctx, cx + q.vem[0] * (1 - e), cy + q.vem[1] * (1 - e), s * (0.35 + 0.65 * e), q.giro * 0.25 * (1 - e), Math.min(1, k * 2.2), cores, q.cor2);
        }
      }
      if (mudou) recortar(el, ts);
      const a = ativos.get(el);
      if (!a) return;
      if (t < spread + voo + 20) a.raf = requestAnimationFrame(quadro);
      else pararCubos(el);
    };
    ativos.set(el, { fim, raf: requestAnimationFrame(quadro) });
  }
  const sorte = (a, b) => a + Math.random() * (b - a);

  // barra de cima: some da esquerda pra direita (cada pedaço pula e cai); volta subindo de baixo, espalhada
  function alternarBarraLeitura(mostrar) {
    const bar = document.getElementById('lvbar'); if (!bar) return;
    pararCubos(bar);
    const some = mostrar === undefined ? !bar.classList.contains('oculta') : !mostrar;
    if (some === bar.classList.contains('oculta')) return;
    bar.classList.toggle('oculta', some); // o estado (e os cliques) mudam na hora
    efeitoCubos(bar, some, { classe: 'lvb-cubos', eixo: 'x', sai: () => [sorte(-90, 90), sorte(-200, -60)], vem: () => [sorte(-110, 110), sorte(50, 200)] });
  }
  // painel (livros, páginas salvas, busca): monta de cima pra baixo (saindo do botão), os cubos vindo da
  // direita; desmonta na mesma ordem, os cubos voando pra direita e caindo
  function cubosGaveta(gaveta, some) {
    efeitoCubos(gaveta, some, { classe: 'lvd-cubos', eixo: 'y', spread: 320, sai: () => [sorte(60, 280), sorte(-180, 20)], vem: () => [sorte(80, 260), sorte(-50, 50)] });
  }
  window.alternarBarraLeitura = alternarBarraLeitura;
  window.cubosGaveta = cubosGaveta;
  window.pararCubos = pararCubos;
  // saiu da leitura no meio do efeito: limpa tudo
  addEventListener('sk:trocando-pagina', () => [...ativos.keys()].forEach(pararCubos));
})();
/* ================= livros + marcações vinculadas à ficha ================= */
const LIVROS_KEY = chaveLocal('livros');
// os livros que o sistema já conhece (registro); os PDFs adicionados entram aqui também (livros_local.js)
const LIVROS = Object.fromEntries(Object.entries(SISTEMA.livros || {}).map(([id, l]) => [id, { ...l }]));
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
  let curBook = Object.keys(LIVROS)[0] || null, curPage = 1;
  const temLivro = () => !!LIVROS[curBook]; // sem nenhum livro (estante vazia), o leitor só mostra o aviso
  // as listas de livros (leitor e janela da página salva) saem de LIVROS: os do sistema e os PDFs adicionados
  const opcoesLivros = (sel) => sel.replaceChildren(...Object.entries(LIVROS).map(([id, l]) => { const o = el('option'); o.value = id; o.textContent = l.nome; return o; }));
  opcoesLivros($('#lv-book'));
  let editing = null;
  let clickTimer = null;

  try {
    marks = JSON.parse(localStorage.getItem(LIVROS_KEY) || '[]');
    if (!Array.isArray(marks)) marks = [];
  } catch { marks = []; }

  const persist = () => {
    try { localStorage.setItem(LIVROS_KEY, JSON.stringify(marks)); scheduleSave(); }
    catch { status.textContent = 'Marcações grandes demais pro armazenamento'; }
  };

  let scrollMode = false;
  const view = $('#lv-view');

  function syncPageUi() {
    $('#lv-book').value = curBook || '';
    $('#lv-page').value = temLivro() ? curPage : '';
    $('#lv-total').textContent = temLivro() ? `/ ${LIVROS[curBook].paginas}` : '';
  }

  // ---- texto selecionável: uma camada invisível por página, alinhada à imagem ----
  const roTexto = new ResizeObserver((es) => es.forEach((e) => posTexto(e.target)));
  function posTexto(im) {
    const d = im._txt;
    if (!d || !d._pw) return;
    d.style.top = `${im.offsetTop}px`;
    d.style.left = `${im.offsetLeft}px`;
    d.style.setProperty('--total-scale-factor', im.offsetWidth / d._pw);
  }
  function poeTexto(im) {
    if (im._txt || !window.__livroTexto) return;
    const d = el('div', 'textLayer');
    im._txt = d;
    im.after(d);
    window.__livroTexto(im.dataset.book, +im.dataset.pg, d).then((pw) => {
      if (im._txt !== d) return; // a página ficou longe e soltou o texto
      d._pw = pw; posTexto(im); roTexto.observe(im);
    }).catch(() => { d.remove(); if (im._txt === d) im._txt = null; });
  }
  // marca "selecionando" enquanto arrasta (evita a seleção pular pro fim da página)
  view.addEventListener('pointerdown', (e) => { const d = e.target.closest('.textLayer'); if (d) d.classList.add('selecting'); });
  document.addEventListener('pointerup', () => view.querySelectorAll('.textLayer.selecting').forEach((d) => d.classList.remove('selecting')));

  function buildStack() {
    roTexto.disconnect();
    view.querySelector('.lv-stack')?.remove();
    if (!temLivro()) return;
    const [w, h] = LIVROS[curBook].dim;
    const stack = el('div', 'lv-stack');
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
      delete im.dataset.want;
      if (im.getAttribute('src')) { im.removeAttribute('src'); im.classList.remove('ok'); }
      if (im._txt) { roTexto.unobserve(im); im._txt.remove(); im._txt = null; }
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
      obs.observe(im);
      im.alt = `${LIVROS[curBook].nome} — página ${i}`;
      im.dataset.pg = i;
      im.style.aspectRatio = `${w} / ${h}`;
      // até carregar, a página aparece como um quadro "carregando"
      im.addEventListener('load', () => { if (!im.getAttribute('src')) return; falhas.delete(im); liberada.delete(im); im.classList.add('ok'); poeTexto(im); });
      im.addEventListener('error', () => { if (!im.getAttribute('src')) return; im.removeAttribute('src'); im.classList.remove('ok'); falhou(im); });
      frag.append(im);
    }
    stack.append(frag);
    view.append(stack);
  }

  function scrollToPage(p) {
    const im = view.querySelector(`.lv-stack img[data-pg="${p}"]`);
    if (!im) return;
    // offsetTop é em pixels de layout (imune ao zoom/escala da ficha)
    view.scrollTop = im.offsetTop - 4;
  }

  // mostrar=false: só troca o livro (a lista mudou sozinha), sem ir pra página dos Livros
  function openBook(book, page, mostrar = true) {
    if (!LIVROS[book]) book = temLivro() ? curBook : Object.keys(LIVROS)[0];
    if (!book) { syncPageUi(); if (window.__livroAviso) window.__livroAviso(null); return; } // estante vazia: fica onde está
    const trocou = book !== curBook;
    curBook = book;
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
  let scrollTick = null;
  // virar o celular (ou mudar o tamanho da janela) muda a altura das páginas: o mesmo scrollTop cai em outra página
  // (e às vezes o navegador zera a rolagem). Guarda onde estava (página e quanto dela já tinha passado) e volta pra lá
  // quando a tela assenta; enquanto isso, a rolagem não troca a página atual.
  let girando = 0, ancora = null, estavel = null; // estavel: o ponto medido com a tela parada (a última rolagem)
  function pontoAtual() {
    const im = view.querySelector(`.lv-stack img[data-pg="${curPage}"]`);
    if (!im || !im.offsetHeight) return { p: curPage, f: 0 };
    return { p: curPage, f: Math.min(1, Math.max(0, (view.scrollTop + view.clientHeight / 2 - im.offsetTop) / im.offsetHeight)) };
  }
  function voltarPraAncora() {
    const a = ancora; ancora = null;
    if (!a || !scrollMode) return;
    const im = view.querySelector(`.lv-stack img[data-pg="${a.p}"]`);
    if (!im) return;
    curPage = a.p; $('#lv-page').value = a.p; lvbPg();
    view.scrollTop = Math.max(0, im.offsetTop + a.f * im.offsetHeight - view.clientHeight / 2);
  }
  addEventListener('resize', () => {
    if (!scrollMode || !temLivro()) return;
    if (!ancora) ancora = estavel && estavel.p === curPage ? estavel : { p: curPage, f: 0 };
    clearTimeout(girando);
    girando = setTimeout(() => { girando = 0; voltarPraAncora(); }, 350);
  });
  view.addEventListener('scroll', () => {
    if (!scrollMode || scrollTick || girando) return;
    scrollTick = setTimeout(() => {
      scrollTick = null;
      const imgs = view.querySelectorAll('.lv-stack img');
      if (!imgs.length) return;
      // página que contém a linha do meio da área de leitura (offsetTop é relativo à view, que é posicionada)
      const mid = view.scrollTop + view.clientHeight / 2;
      let lo = 0, hi = imgs.length - 1, idx = 0;
      while (lo <= hi) {
        const m = (lo + hi) >> 1;
        if (imgs[m].offsetTop <= mid) { idx = m; lo = m + 1; } else hi = m - 1;
      }
      const best = +imgs[idx].dataset.pg;
      if (best !== curPage) { curPage = best; $('#lv-page').value = best; }
      estavel = pontoAtual();
    }, 120);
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
      view.querySelector('.lv-stack')?.remove();
      frame.style.display = '';
      if (temLivro()) setLivroSrc(frame, curBook, curPage);
    }
  });

  // ---------- modo leitura: tela cheia, rolagem contínua, letra ajustável ----------
  const ZOOMS = [1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  let lvz = 1;
  try { lvz = parseFloat(localStorage.getItem('cpr-lv-zoom')) || 1; } catch { /* ok */ }
  const casaView = { pai: view.parentNode, depois: view.nextSibling };
  let lendo = false;
  const lvbPg = () => {
    const inp = $('#lvb-pg');
    if (!temLivro()) { inp.value = ''; $('#lvb-tot').textContent = ''; return; }
    if (document.activeElement !== inp) inp.value = curPage;
    inp.max = LIVROS[curBook].paginas;
    $('#lvb-tot').textContent = `/ ${LIVROS[curBook].paginas}`;
  };
  const drawer = $('#lvdrawer');
  const moverDrawer = [$('#lv-book'), $('#lv-addrow'), $('#lv-mesa'), $('#lv-save'), document.querySelector('.p6 .lv-side')];
  const casas = moverDrawer.map((n) => ({ n, pai: n.parentNode, depois: n.nextSibling }));
  // abrir/fechar o painel muda a largura da página: mantém a página que estava sendo lida.
  // O painel monta e desmonta em cubos (livros/cubos.js); saindo da leitura, fecha sem efeito.
  const setDrawer = (on, animar = true) => {
    const p = curPage;
    drawer.classList.toggle('aberta', on);
    document.body.classList.toggle('gaveta', on);
    if (animar) cubosGaveta(drawer, !on); else pararCubos(drawer);
    if (lendo) irPara(p);
  };
  const fecharDrawer = (animar = true) => { if (drawer.classList.contains('aberta')) setDrawer(false, animar); };
  // a gaveta estica: puxa a borda da esquerda (fica guardado no aparelho; dois toques volta ao normal)
  {
    const GW_KEY = 'cpr-lv-gaveta';
    const limite = (w) => Math.round(Math.max(180, Math.min(w, innerWidth * 0.9)));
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
    for (const c of casas) drawer.append(c.n);
    $('#lvbar').classList.remove('oculta');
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
    requestAnimationFrame(() => requestAnimationFrame(() => { scrollToPage(p); curPage = p; lvbPg(); }));
    setTimeout(() => { scrollToPage(p); curPage = p; lvbPg(); }, 250);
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
    const p = curPage;
    const i = ZOOMS.indexOf(lvz);
    lvz = ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, (i < 0 ? 0 : i) + d))];
    aplicarZoom();
    irPara(p);
    requestAnimationFrame(() => { view.scrollLeft = 0; });
  }
  const noCelular = () => document.body.classList.contains('mob') || document.body.classList.contains('land')
    || window.innerWidth <= MOB_MAX
    || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 600);
  // abrir um livro vindo da busca, das páginas salvas ou do selo de um campo: no celular já abre em tela cheia
  const abrirLeitura = (b, p) => {
    if (lendo) { openBook(b, p); irPara(p); return; }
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
  $('#lvb-menu').addEventListener('click', () => setDrawer(!drawer.classList.contains('aberta')));
  // Adicionar PDF fica na barra de cima da leitura, pra todo mundo (o PDF fica só no aparelho)
  $('#lvb-add').addEventListener('click', () => { if (window.__livroEscolher) window.__livroEscolher(); });
  $('#lv-book').addEventListener('change', () => { if (lendo) irPara(1); });
  // tocar na página esconde/mostra a barra (mais espaço pra ler)
  view.addEventListener('click', () => { if (!lendo || drawer.classList.contains('aberta')) return; const s = getSelection(); if (s && !s.isCollapsed && view.contains(s.anchorNode)) return; alternarBarraLeitura(); }); // some e volta em cubos (livros/barra-cubos.js)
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
    if (d.abrir && LIVROS[d.abrir]) { curBook = d.abrir; curPage = 1; }
    if (!LIVROS[curBook]) curBook = Object.keys(LIVROS)[0] || null;
    if (!curBook) { syncPageUi(); try { lvbPg(); } catch { /* leitor ainda não montado */ } if (window.__livroAviso) window.__livroAviso(null); return; }
    curPage = Math.min(Math.max(1, curPage), LIVROS[curBook].paginas);
    syncPageUi();
    try { lvbPg(); } catch { /* leitor ainda não montado */ }
    const mexeu = d.abrir || (d.ids || []).includes(curBook);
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
    return new RegExp(pat);
  }

  function switchPane(which) {
    const search = which === 'search';
    $('#lv-tab-saved').classList.toggle('active', !search);
    $('#lv-tab-search').classList.toggle('active', search);
    $('#lv-pane-saved').classList.toggle('hide', search);
    $('#lv-pane-search').classList.toggle('hide', !search);
    if (search) $('#lv-q').focus();
  }
  $('#lv-tab-saved').addEventListener('click', () => switchPane('saved'));
  $('#lv-tab-search').addEventListener('click', () => switchPane('search'));

  async function runSearch() {
    const raw = $('#lv-q').value.trim();
    const box = $('#lv-results');
    box.innerHTML = '';
    const terms = norm(raw).split(/\s+/).filter(Boolean);
    if (!terms.length) { box.append(el('div', 'lv-empty', 'Digita uma palavra ou termo pra buscar.')); return; }
    const books = $('#lv-qall').checked ? Object.keys(LIVROS) : (temLivro() ? [curBook] : []);
    box.append(el('div', 'lv-empty', 'Buscando…'));
    let total = 0;
    const frag = document.createDocumentFragment();
    for (const b of books) {
      const pages = await loadIdx(b);
      for (let i = 0; i < pages.length; i++) {
        const t = norm(pages[i]);
        if (!terms.every(term => t.includes(term))) continue;
        total++;
        if (frag.childNodes.length >= 60) continue;
        const m = pages[i].match(termRegex(terms[0]));
        const at = m ? m.index : 0, len = m ? m[0].length : terms[0].length;
        const a = Math.max(0, at - 60), z = Math.min(pages[i].length, at + len + 100);
        const item = el('button', 'bres'); item.type = 'button';
        item.append(el('div', 'bp', `${LIVROS[b].nome} — pág. ${i + 1}`));
        const snip = el('div', 'bs');
        if (a > 0) snip.append('…');
        snip.append(document.createTextNode(pages[i].slice(a, at)));
        snip.append(el('b', '', pages[i].slice(at, at + len)));
        snip.append(document.createTextNode(pages[i].slice(at + len, z)));
        if (z < pages[i].length) snip.append('…');
        item.append(snip);
        item.addEventListener('click', () => abrirLeitura(b, i + 1));
        frag.append(item);
      }
    }
    box.innerHTML = '';
    if (!total) { box.append(el('div', 'lv-empty', `Nada encontrado pra “${raw}”.`)); return; }
    box.append(frag);
    if (total > 60) box.append(el('div', 'lv-empty', `Mais ${total - 60} resultados não mostrados — refina a busca pra achar mais rápido.`));
    status.textContent = `Busca: ${total} resultado${total > 1 ? 's' : ''} pra “${raw}”`;
  }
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
    cor.append(rc, barraCor(g.h, (h) => { g.h = Math.round(h); guardarGrupos(); const n = document.querySelector(`.lv-grupo[data-g="${CSS.escape(g.nome)}"] .lv-grupo-nome`); if (n) n.style.color = corDe(h); for (const c of document.querySelectorAll(`.bmark[data-g="${CSS.escape(g.nome)}"]`)) c.style.borderLeftColor = corDe(h); }));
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
      if (g) { item.dataset.g = g.nome; item.style.borderLeftWidth = '6px'; item.style.borderLeftColor = corDe(g.h); }
      const bt = el('div', 'bt'); bt.textContent = m.title || '(sem título)'; item.append(bt);
      const bi = el('div', 'bi'); bi.textContent = `${LIVROS[m.book] ? LIVROS[m.book].nome : m.book} · página ${m.page}`; item.append(bi);
      if (m.note) { const bn = el('div', 'bn'); bn.textContent = m.note; item.append(bn); }
      const btns = el('div', 'bbtns');
      const abrir = el('button', '', 'Abrir'); abrir.type = 'button';
      abrir.addEventListener('click', () => abrirLeitura(m.book, m.page));
      const vinc = el('button', 'bm-link'); vinc.type = 'button';
      vinc.title = m.link ? `Vinculado a “${m.linkLabel || m.link}” — toque pra trocar o campo` : 'Vincular a um campo da ficha';
      vinc.setAttribute('aria-label', vinc.title);
      if (m.link) item.classList.add('ligado');
      vinc.addEventListener('click', () => startLinkMode(m.id));
      const editar = el('button', '', 'Editar'); editar.type = 'button';
      editar.addEventListener('click', () => openModal(m.id));
      const del = el('button', 'danger bm-del', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = 'Excluir marcação'; del.setAttribute('aria-label', 'Excluir marcação');
      del.addEventListener('click', async () => {
        if (!(await confirmar(`Excluir a marcação “${m.title}”?`))) return;
        marks = marks.filter(x => x.id !== m.id);
        persist();
        renderMarks();
      });
      btns.append(abrir, editar);
      item.append(del, vinc);
      arrastavel(m, item);
      item.append(btns);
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
    cab.append(el('span', 'lv-grupo-seta', aberto ? '▾' : '▸'), nm, ct);
    cab.addEventListener('click', () => { if (cab.dataset.arrastou || cab.dataset.segurou) { delete cab.dataset.arrastou; delete cab.dataset.segurou; return; } if (abertos.has(nome)) abertos.delete(nome); else abertos.add(nome); renderMarks(); });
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
  function renderMarks() {
    const list = $('#lv-marks');
    list.innerHTML = '';
    const mais = el('button', 'lv-grupo-mais'); mais.type = 'button'; mais.textContent = '+';
    mais.setAttribute('aria-label', 'Criar grupo'); mais.title = 'Criar grupo';
    mais.addEventListener('click', () => { criando = true; renderMarks(); });
    const fimDaLista = () => list.append(criando ? criador((n) => { criando = false; abertos.add(n); renderMarks(); }, () => { criando = false; renderMarks(); }) : mais);
    if (!marks.length && !grupos.length) {
      list.append(el('div', 'lv-empty', 'Nenhuma página salva ainda. Vai pra página importante e toca em ★ Salvar página.'));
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
      if (cor) b.style.color = cor;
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
    opcoesLivros($('#bk-book'));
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

// ---------- puxador do livro no celular: a "barra de descer página" grande ----------
// No celular a barra de rolagem do navegador é fininha e quase não dá pra pegar. Na leitura do livro aparece um
// puxador na borda direita: arrastar desce e sobe o livro inteiro, com o número da página num balão do lado; tocar
// no trilho pula pra aquele ponto. Só no celular (no computador a barra normal já serve) e some com a gaveta aberta.

(() => {
  const view = document.getElementById('lv-view');
  if (!view) return;
  const trilho = document.createElement('div');
  trilho.className = 'lv-puxa';
  trilho.setAttribute('aria-hidden', 'true'); // a barra de cima já tem anterior, próxima e o número da página
  // a mão que aparece é pequena; a área de pegar com o dedo (.lv-puxa-pega, invisível) é maior que ela
  trilho.innerHTML = '<div class="lv-puxa-mov"><div class="lv-puxa-mao"><i></i><i></i><i></i></div><div class="lv-puxa-pega"></div><div class="lv-puxa-bal"></div></div>';
  document.body.append(trilho);
  const mov = trilho.querySelector('.lv-puxa-mov'), mao = trilho.querySelector('.lv-puxa-mao'), pegaEl = trilho.querySelector('.lv-puxa-pega'), bal = trilho.querySelector('.lv-puxa-bal');

  const noCelular = () => document.body.classList.contains('mob') || document.body.classList.contains('land')
    || innerWidth <= MOB_MAX || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 600);
  const ativo = () => document.body.classList.contains('reading') && noCelular() && view.scrollHeight > view.clientHeight + 40;
  const curso = () => Math.max(1, trilho.clientHeight - mao.offsetHeight); // quanto a mão anda no trilho
  const fim = () => Math.max(1, view.scrollHeight - view.clientHeight);

  // página no meio da tela (igual à conta do leitor)
  function paginaAgora() {
    const imgs = view.querySelectorAll('.lv-stack img');
    if (!imgs.length) return null;
    const meio = view.scrollTop + view.clientHeight / 2;
    let p = imgs[0];
    for (const im of imgs) { if (im.offsetTop <= meio) p = im; else break; }
    return [+p.dataset.pg, imgs.length];
  }

  let arrastando = false, sumir = 0;
  function pintar() {
    const on = ativo();
    document.body.classList.toggle('lv-puxa-on', on);
    if (!on) return;
    mov.style.transform = `translateY(${Math.round((view.scrollTop / fim()) * curso())}px)`;
    const p = paginaAgora();
    if (p) bal.textContent = `${p[0]} / ${p[1]}`;
    // aparece forte enquanto rola e fica discreto parado
    trilho.classList.add('vivo');
    clearTimeout(sumir);
    if (!arrastando) sumir = setTimeout(() => trilho.classList.remove('vivo'), 1400);
  }

  function irPraY(y, meio) {
    const r = trilho.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (y - r.top - meio) / curso()));
    view.scrollTop = f * fim();
    pintar();
  }
  let pega = 0; // onde o dedo pegou a mão (pra ela não pular)
  pegaEl.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    arrastando = true; trilho.classList.add('arrastando', 'vivo');
    pega = e.clientY - mao.getBoundingClientRect().top;
    pegaEl.setPointerCapture(e.pointerId);
  });
  pegaEl.addEventListener('pointermove', (e) => { if (arrastando) irPraY(e.clientY, pega); });
  const soltar = () => { if (!arrastando) return; arrastando = false; trilho.classList.remove('arrastando'); pintar(); };
  pegaEl.addEventListener('pointerup', soltar);
  pegaEl.addEventListener('pointercancel', soltar);
  // tocar no trilho (fora da mão) pula pra lá
  trilho.addEventListener('pointerdown', (e) => { if (e.target === trilho) { e.preventDefault(); irPraY(e.clientY, mao.offsetHeight / 2); } });

  view.addEventListener('scroll', () => { if (document.body.classList.contains('lv-puxa-on') || ativo()) pintar(); }, { passive: true });
  addEventListener('resize', () => setTimeout(pintar, 400));
  // entrou ou saiu da leitura, abriu a gaveta, livro novo: confere de novo
  new MutationObserver(() => setTimeout(pintar, 60)).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.__livroPuxador = { pintar, ativo };
})();
/* ================= Criação rápida: ler as tabelas de rolagem do PDF que a pessoa carregou =================
   Nada do livro vem no site: quando o mestre toca em "Ler do PDF", as tabelas saem do PDF que está no aparelho dele e
   viram um ponto de partida pra ele conferir e corrigir no editor. Cada pedaço de texto do PDF tem posição:
   - uma tabela começa no "Roll" do cabeçalho; outra tabela com "Roll" do lado limita a largura dela;
   - o cabeçalho (às vezes em duas ou três linhas) dá as colunas; cada pedaço vai pra coluna de centro mais perto
     (as células são centralizadas);
   - os números na coluna do "Roll" (1, 2, … ou 1-2, 3-4…) dão as linhas; o texto de uma linha vai do meio entre o
     número dela e o anterior até o meio com o seguinte;
   - quadros do lado (exemplos, citações) começam bem à direita do cabeçalho e ficam de fora.
   Não depende do resto do site (os testes usam com o pdf.js no Node).
   itens: [{ s: texto, x, y, w }] de uma página (y cresce pra cima, como no PDF). */
function tabelasDaPagina(itens) {
  const its = itens.filter((i) => i.s && i.s.trim()).map((i) => ({ s: i.s, x: i.x, y: i.y, w: i.w || 0, f: i.f || '' }));
  // junta pedaços da mesma linha: espaço só quando há folga entre eles (o PDF corta palavras: "Hon" + "ra")
  const juntar = (lista) => {
    const ord = lista.slice().sort((a, b) => (Math.abs(a.y - b.y) > 2.5 ? b.y - a.y : a.x - b.x));
    let t = '', fim = null, y = null;
    for (const it of ord) {
      const s = it.s.trim();
      if (fim == null) t = s;
      else if (Math.abs(it.y - y) > 2.5 || it.x - fim > 1.5) t += ' ' + s;
      else t += s;
      fim = it.x + it.w; y = it.y;
    }
    return t.replace(/\s+/g, ' ').replace(/\s+([.,;:!?)])/g, '$1').replace(/([(])\s+/g, '$1').trim();
  };
  const NUM = /^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?$/;
  const rolls = its.filter((i) => /^Roll\b/.test(i.s.trim()));
  const tabelas = [];
  for (const roll of rolls) {
    // números da coluna do Roll, de cima pra baixo, em sequência a partir do 1
    const nums = its.filter((i) => i !== roll && i.y < roll.y - 4 && i.x >= roll.x - 8 && i.x <= roll.x + 22 && NUM.test(i.s.trim()))
      .sort((a, b) => b.y - a.y);
    const linhas = [];
    // tabela de Nd6 (lesões críticas 2d6, andares da Arquitetura NET 3d6): "(Nd6)" logo embaixo do Roll, e as linhas
    // começam no N
    const nd = its.map((i) => /^\(?(\d)d(\d+)\)?$/i.exec(i.s.trim()) && Math.abs(i.y - (roll.y - 12)) < 8 && Math.abs(i.x - roll.x) < 20 ? /(\d)d(\d+)/i.exec(i.s) : null).find(Boolean);
    let esperado = nd ? +nd[1] : 1;
    for (const n of nums) {
      const m = NUM.exec(n.s.trim()), de = +m[1], ate = m[2] ? +m[2] : de;
      if (de !== esperado) { if (linhas.length) break; continue; }
      if (linhas.length && linhas[linhas.length - 1].y - n.y > 80) break; // longe demais: é outra coisa
      linhas.push({ de, ate, y: n.y, item: n });
      esperado = ate + 1;
    }
    if (linhas.length < 2) continue;
    // largura: até o próximo "Roll" à direita que comece antes de esta tabela acabar (tabelas lado a lado)
    const fimY = linhas[linhas.length - 1].y - 10;
    const vizinho = rolls.filter((r) => r !== roll && r.x > roll.x + 60 && r.y < roll.y + 80 && r.y > fimY).sort((a, b) => a.x - b.x)[0];
    const esq = roll.x - 12, dirMax = vizinho ? vizinho.x - 6 : Infinity;
    // cabeçalho: o que está na faixa do Roll (até 3 linhas) e acima da 1ª linha numerada
    const topoCab = roll.y + 16, baseCab = Math.max(linhas[0].y + 6, roll.y - 16);
    const cab = its.filter((i) => i !== roll && i.y <= topoCab && i.y >= baseCab && i.x > roll.x + 4 && i.x < dirMax && (!roll.f || i.f === roll.f) && !NUM.test(i.s.trim()) && !/▶|◀/.test(i.s));
    const restoRoll = roll.s.trim().replace(/^Roll\b\s*/, '');
    // colunas: pedaços do cabeçalho que se sobrepõem na horizontal são da mesma coluna
    const cols = [];
    const grupos = cab.slice().sort((a, b) => a.x - b.x);
    for (const it of grupos) {
      const c = cols.find((k) => it.x < k.fim + 4 && it.x + it.w > k.ini - 4);
      if (c) { c.itens.push(it); c.ini = Math.min(c.ini, it.x); c.fim = Math.max(c.fim, it.x + it.w); }
      else cols.push({ ini: it.x, fim: it.x + it.w, itens: [it] });
    }
    if (restoRoll) cols.unshift({ ini: roll.x + 20, fim: roll.x + roll.w, itens: [{ ...roll, s: restoRoll }] });
    if (!cols.length) continue;
    const dirCab = Math.max(...cols.map((c) => c.fim));
    const dir = Math.min(dirMax, dirCab + 38); // começo máximo de um pedaço que ainda é da tabela
    for (const c of cols) c.meio = (c.ini + c.fim) / 2;
    const colDe = (it) => { const m = it.x + it.w / 2; let k = 0, d = Infinity; cols.forEach((c, j) => { const dd = Math.abs(c.meio - m); if (dd < d) { d = dd; k = j; } }); return k; };
    // faixa de cada linha
    const passo = linhas.length > 1 ? (linhas[0].y - linhas[1].y) : 14;
    const baseCabReal = cab.length ? Math.min(...cab.map((i) => i.y)) : roll.y;
    const numeros = new Set(linhas.map((l) => l.item));
    const corpo = its.filter((i) => !numeros.has(i) && !cab.includes(i) && i !== roll && i.x >= esq && i.x < dir && !/▶|◀/.test(i.s));
    const saida = linhas.map((l, k) => {
      const cima = k === 0 ? Math.min(baseCabReal - 2, l.y + passo / 2 + 6) : (linhas[k - 1].y + l.y) / 2;
      const baixo = k === linhas.length - 1 ? l.y - Math.max(passo, 12) / 2 - 8 : (l.y + linhas[k + 1].y) / 2;
      const meus = corpo.filter((i) => i.y < cima && i.y >= baixo);
      const porCol = cols.map(() => []);
      for (const it of meus) porCol[colDe(it)].push(it);
      return { de: l.de, ate: l.ate, cols: porCol.map(juntar) };
    });
    // a última linha não pode engolir um parágrafo que vem depois: corta no 1º buraco grande
    // título: o "▶ … ◀" mais perto acima, na mesma faixa horizontal
    const setas = its.filter((i) => /▶/.test(i.s) && i.y > roll.y && i.y - roll.y < 200 && i.x < (vizinho ? vizinho.x : Infinity) && i.x + 220 > esq);
    const seta = setas.sort((a, b) => a.y - b.y)[0];
    let titulo = '';
    if (seta) titulo = juntar(its.filter((i) => Math.abs(i.y - seta.y) < 3 && i.x >= seta.x - 2 && i.x < Math.min(seta.x + 420, dirMax) && !/Role\s/i.test(i.s) && !/▶|◀/.test(i.s.trim())))
      .replace(/[▶◀]/g, '').trim();
    // dado: "Role 1dN" mais perto acima
    const roles = its.filter((i) => /Role\s+1?d\d+/i.test(i.s) && i.y > roll.y && i.y - roll.y < 90 && i.x < (vizinho ? vizinho.x : Infinity) && i.x + i.w > esq - 40);
    const role = roles.sort((a, b) => a.y - b.y)[0];
    const ult = linhas[linhas.length - 1];
    const dado = role ? +/Role\s+1?d(\d+)/i.exec(role.s)[1] : ult.ate;
    tabelas.push({ titulo, dado, ...(nd ? { rolagem: `${nd[1]}d${nd[2]}` } : {}), colunas: cols.map((c) => juntar(c.itens)), linhas: saida, y: roll.y, x: roll.x });
  }
  return tabelas.sort((a, b) => (Math.abs(a.y - b.y) > 60 ? b.y - a.y : a.x - b.x)).map(({ y, x, ...t }) => t);
}

/* Tabela "por Papel" (livro: perícias, armas, equipamento e cyberware de cada Papel): uma linha de cabeçalho com os
   nomes das opções (os Papéis), lado a lado, e embaixo de cada um a lista dele. nomes: os nomes das opções (de uma
   escolha), pra achar o cabeçalho (o livro às vezes escreve diferente: "Media"/"Mídia", "Nomad"/"Nômade").
   Devolve { 'nome da opção': { itens: [texto], niveis: [{ nome, nivel }], perda: { hum, emp } | null } }.
   - colunas: os nomes do cabeçalho; cada coluna vai até o meio com a vizinha
   - logo embaixo do cabeçalho, o que se repete em quase toda coluna ("Equipamento", "Habilidade Lvl") sai
   - niveis: quando a coluna tem números à direita, cada número é uma linha (perícia e nível)
   - itens: linha que quebra (vão pequeno, começa com "(", "ou" ou minúscula, ou a de cima acaba em "ou", "de"…)
     continua o item de cima; um vão grande na coluna acaba a tabela
   - "9 Humanidade Perdida (-1 EMP)" vira perda
   seguir(item, linha): o sistema pode dizer quando a linha de baixo ainda é o mesmo item (o livro quebra linhas de um
   jeito que só sabendo do que se trata: "Armadura Corporal" / "Blindagem Leve (SP11)") */
function gradeDaPagina(itens, nomes, seguir) {
  let its = itens.filter((i) => i.s && i.s.trim()).map((i) => ({ s: i.s, x: i.x, y: i.y, w: i.w || 0 }));
  const norm = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const dist = (a, b) => {
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  };
  const alvo = nomes.map((n) => [n, norm(n)]).filter(([, k]) => k.length >= 3);
  const qual = (t) => { const k = norm(t); if (k.length < 3) return null; const c = alvo.find(([, a]) => a === k) || alvo.find(([, a]) => dist(a, k) <= (a.length > 5 ? 2 : 1)); return c ? c[0] : null; };
  // junta os pedaços de uma linha (o PDF corta palavras: "Concentra" + "ção"; "ou" é sempre palavra)
  const juntar = (lista) => {
    const ord = lista.slice().sort((a, b) => a.x - b.x);
    let t = '', fim = null, ant = '';
    for (const it of ord) {
      const s = it.s.trim();
      const gap = fim == null ? 0 : it.x - fim, letra = /^[a-zà-ú]$/.test(s) && gap < 5; // "Agent" + "e"
      t = fim == null ? s : ((gap > 1.5 && !letra) || /^ou$/i.test(s) || /^ou$/i.test(ant) ? `${t} ${s}` : t + s);
      fim = it.x + it.w; ant = s;
    }
    return t.replace(/\s+/g, ' ').replace(/\s+([.,;:!?)])/g, '$1').replace(/([(])\s+/g, '$1').trim();
  };
  const linhasDe = (lista) => {
    const ord = lista.slice().sort((a, b) => b.y - a.y), out = [];
    for (const it of ord) { const l = out[out.length - 1]; if (l && Math.abs(l.y - it.y) <= 3) l.its.push(it); else out.push({ y: it.y, its: [it] }); }
    return out.map((l) => ({ y: l.y, its: l.its, x: Math.min(...l.its.map((i) => i.x)), s: juntar(l.its) }));
  };
  // linhas de cabeçalho: 3 ou mais nomes na mesma altura
  const cand = its.map((i) => ({ ...i, op: qual(i.s) })).filter((i) => i.op);
  const cabs = [];
  for (const c of cand.sort((a, b) => b.y - a.y)) {
    const r = cabs.find((x) => Math.abs(x.y - c.y) <= 3);
    if (r) { if (!r.cols.some((k) => k.op === c.op)) r.cols.push(c); } else cabs.push({ y: c.y, cols: [c] });
  }
  const linhasCab = cabs.filter((r) => r.cols.length >= 3);
  const out = {};
  linhasCab.forEach((cab, ci) => {
    const cols = cab.cols.sort((a, b) => a.x - b.x).map((c) => ({ ...c, meio: c.x + c.w / 2 }));
    const larg = cols.length > 1 ? (cols[cols.length - 1].meio - cols[0].meio) / (cols.length - 1) : 160;
    let baixo = ci + 1 < linhasCab.length ? linhasCab[ci + 1].y + 8 : -Infinity;
    let doCorpo = its.filter((i) => i.y < cab.y - 2 && i.y > baixo);
    // um pedaço só que atravessa colunas: se é o mesmo texto repetido (um por coluna), divide; senão é parágrafo e a
    // tabela acaba ali
    const novos = [];
    for (const it of doCorpo) {
      if (it.w < larg * 1.4) continue;
      const cs = cols.filter((c) => c.meio > it.x && c.meio < it.x + it.w), k = cs.length, t = it.s.trim();
      const u = k > 1 ? t.slice(0, Math.round((t.length - (k - 1)) / k)) : '';
      if (k > 1 && u && Array(k).fill(u).join(' ') === t) { it.dividido = true; cs.forEach((c) => novos.push({ s: u, x: c.meio - 20, y: it.y, w: 40 })); }
    }
    const paragrafo = linhasDe(doCorpo.filter((i) => !i.dividido && cab.y - i.y >= 34)).find((l) => {
      const ord = l.its.slice().sort((a, b) => a.x - b.x);
      let ini = ord[0].x, fim = ord[0].x + ord[0].w;
      for (const it of ord.slice(1)) { if (it.x - fim > 6) { if (fim - ini > larg * 1.6) return true; ini = it.x; } fim = Math.max(fim, it.x + it.w); }
      return fim - ini > larg * 1.6;
    });
    if (paragrafo) baixo = Math.max(baixo, paragrafo.y + 2);
    doCorpo = doCorpo.filter((i) => !i.dividido && i.y > baixo).concat(novos);
    const corpoDe = (k) => {
      const ini = k ? (cols[k - 1].meio + cols[k].meio) / 2 : cols[k].meio - larg / 2;
      const fim = k + 1 < cols.length ? (cols[k].meio + cols[k + 1].meio) / 2 : cols[k].meio + larg / 2;
      return doCorpo.filter((i) => i.x + i.w / 2 >= ini && i.x + i.w / 2 < fim);
    };
    const corpos = cols.map((c, k) => linhasDe(corpoDe(k)));
    // o subtítulo que se repete logo embaixo do cabeçalho (só a primeira linha da coluna)
    const sub = (l) => l.slice(0, 1).filter((x) => cab.y - x.y < 34);
    const conta = {};
    corpos.forEach((ls) => new Set(sub(ls).flatMap((x) => [norm(x.s), ...x.its.map((i) => norm(i.s))])).forEach((k) => { conta[k] = (conta[k] || 0) + 1; }));
    const repete = (t) => (conta[norm(t)] || 0) >= Math.min(3, cols.length);
    cols.forEach((c, k) => {
      let ls = corpos[k].filter((x, j) => !(j === 0 && cab.y - x.y < 34 && (repete(x.s) || x.its.every((i) => repete(i.s)))));
      const r = out[c.op] = out[c.op] || { itens: [], niveis: [], perda: null };
      // perda de Humanidade (cyberware): sai antes de procurar o fim da tabela
      const tudo = ls.map((l) => l.s).join(' '), pm = /(\d+)\s*Humanidade\s*Perdida\s*\(\s*[-–]\s*(\d+)\s*EMP\s*\)/i.exec(tudo);
      if (pm) { r.perda = { hum: +pm[1], emp: +pm[2] }; ls = ls.filter((l) => !/Humanidade|Perdida/i.test(l.s)); }
      // um vão grande acaba a tabela da coluna
      const ate = [];
      for (const l of ls) { if (ate.length && ate[ate.length - 1].y - l.y > 36) break; ate.push(l); }
      ls = ate;
      // níveis: números sozinhos na direita da coluna
      const nums = ls.flatMap((l) => l.its).filter((i) => /^\d{1,2}$/.test(i.s.trim()) && i.x > c.meio - 10).sort((a, b) => b.y - a.y);
      if (nums.length >= 3) {
        const resto = ls.flatMap((l) => l.its).filter((i) => !nums.includes(i));
        nums.forEach((n, j) => {
          const cima = j ? (nums[j - 1].y + n.y) / 2 : n.y + 14, bx = j + 1 < nums.length ? (n.y + nums[j + 1].y) / 2 : n.y - 14;
          const nome = linhasDe(resto.filter((i) => i.y < cima && i.y >= bx)).map((l) => l.s).join(' ').replace(/\s+/g, ' ').trim();
          if (nome) r.niveis.push({ nome, nivel: +n.s.trim() });
        });
        return;
      }
      // itens: a linha de baixo continua o item quando começa com "(", "ou", minúscula ou "x2", quando a de cima acaba
      // em "ou", "de", vírgula…, ou quando está bem mais perto que o normal da coluna (e não começa com "Rótulo:")
      const vaos = ls.slice(1).map((l, j) => ls[j].y - l.y).sort((a, b) => a - b), normal = vaos.length ? vaos[Math.floor(vaos.length / 2)] : 14;
      let atual = null, yAnt = null;
      for (const l of ls) {
        let continua = false;
        if (atual) {
          if (/^[A-ZÀ-Ú][^:]{0,24}:\s/.test(l.s)) continua = false;
          else if (/^(\(|ou\b|&|x\d|[a-zà-ú])/.test(l.s) || /(\bou|\bde|\bda|\bdo|\bdas|\bdos|\bcom|[\/&,:-])$/i.test(atual)) continua = true;
          else if (seguir && seguir(atual, l.s)) continua = true;
          else continua = yAnt - l.y < normal * 0.75;
        }
        if (continua) atual = `${atual} ${l.s}`; else { if (atual) r.itens.push(atual); atual = l.s; }
        yAnt = l.y;
      }
      if (atual) r.itens.push(atual);
      r.itens = r.itens.map((t) => t.replace(/\s+/g, ' ').replace(/\s+([,.)])/g, '$1').trim());
    });
  });
  return out;
}
/* ================= Geradores do mestre: ler o livro (o PDF que ele pôs em Livros) =================
   Nada do livro vem no site: as fichas prontas de inimigos e as tabelas de encontro saem do PDF na hora e ficam só na
   memória (a Arquitetura NET usa tabelasDaPagina, de criacao/pdf.js). Não depende do resto do site (os testes usam
   com o pdf.js no Node).
   itens: [{ s: texto, x, y, w, h, rot }] de uma página, na ordem em que estão no PDF (y cresce pra cima, como no PDF;
   rot: texto girado, como o nome na lateral das fichas; h: altura da letra). */

// junta pedaços da mesma linha: espaço só quando há folga entre eles (o PDF corta palavras: "Cybe" + "R" + "w")
function gerJuntar(lista) {
  const ord = lista.slice().sort((a, b) => a.x - b.x);
  let t = '', fim = null;
  for (const it of ord) { const s = it.s.trim(); t = fim == null ? s : (it.x - fim > 1.5 ? `${t} ${s}` : t + s); fim = it.x + it.w; }
  return t.replace(/\s+/g, ' ').trim();
}
// pedaços na mesma altura viram linhas, de cima pra baixo
function gerLinhas(lista, folga = 3) {
  const ord = lista.slice().sort((a, b) => b.y - a.y), ls = [];
  for (const it of ord) { const l = ls[ls.length - 1]; if (l && Math.abs(l.y - it.y) <= folga) l.its.push(it); else ls.push({ y: it.y, its: [it] }); }
  return ls.map((l) => ({ y: l.y, its: l.its, s: gerJuntar(l.its) }));
}
const gerNorm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/* Fichas prontas de inimigos. Cada ficha tem o nome girado na lateral, duas linhas de 5 números (INT REF DEX TECH COOL
   / WILL LUCK MOVE BODY EMP; "8 (6)" é o valor sem e com a armadura), a linha de Hit Points / Seriously Wounded /
   Death Save, a tabela de armas (nome e dano NdN, em duas colunas) e armadura (Head/Body n SP), Skill Bases e
   Cyberware & Special Equipment (e Cyberdeck Programs, no netrunner).
   O PDF traz embaixo de cada tabela de armas e armadura uma cópia escondida (a do modelo, com a armadura na esquerda):
   o que vale é o que vem depois no PDF (por cima), então com dois rótulos "Armor"/"Weapons" só conta o que vem depois
   dos últimos.
   O nível (mook, tenente, minichefe, chefe) sai das frases do livro ("… are considered Mooks").
   Devolve [{ nome, nivel, stats: { INT, REF, DES, TEC, COOL, FVO, SOR, MOV, TCO, EMP }, penalidade, hp, ferido, morte,
   armadura: { tipo, cabeca, corpo }, armas: [[nome, dano]], pericias: [[nome, base]], equipamento, programas, pag }] */
function npcsDasPaginas(paginas) {
  const out = [];
  const num = (t) => { const m = /-?\d+/.exec(String(t)); return m ? +m[0] : null; };
  // o rótulo pode vir sozinho ("Armor", ":", "Kevlar") ou junto com o tipo ("Armor : Kevlar")
  const ROT_ARM = /^(armor|armadura)\b(?!\s*piercing)/i, ROT_ARMAS = /^(weapons|armas)$/i, CAB = /^(head|cabe[çc]a)$/i, CORPO = /^(body|corpo)$/i;
  let texto = '';
  for (const { pag, itens } of paginas) {
    const its = itens.map((i, k) => ({ s: String(i.s || ''), x: i.x, y: i.y, w: i.w || 0, h: i.h || 0, rot: !!i.rot, k: i.k != null ? i.k : k }))
      .filter((i) => i.s.trim() && !/^[®™]$/.test(i.s.trim()));
    const retos = its.filter((i) => !i.rot);
    texto += ' ' + gerLinhas(retos).map((l) => l.s).join(' ');
    // as linhas de números das fichas: 5 números (ou "—") em fila, duas seguidas
    const ehNum = (i) => /^(\d+|—|–|-)(\s*\(\d+\))?$/.test(i.s.trim());
    const filas = gerLinhas(retos.filter(ehNum)).filter((l) => l.its.length === 5);
    const comecos = [];
    for (let k = 0; k + 1 < filas.length; k++) {
      const d = filas[k].y - filas[k + 1].y;
      if (d > 18 && d < 45 && !comecos.some((c) => c.b === filas[k])) comecos.push({ y: filas[k].y, a: filas[k], b: filas[k + 1] });
    }
    comecos.forEach((c, k) => {
      const topo = c.y + 30, fundo = k + 1 < comecos.length ? comecos[k + 1].y + 30 : -Infinity;
      const dentro = retos.filter((i) => i.y < topo && i.y > fundo);
      const nomeIt = its.filter((i) => i.rot && i.y < topo && i.y > fundo).sort((a, b) => b.w - a.w)[0];
      const vals = (l) => l.its.slice().sort((a, b) => a.x - b.x).map((i) => {
        const m = /^(\d+)(?:\s*\((\d+)\))?$/.exec(i.s.trim());
        return m ? { v: +m[1], com: m[2] != null ? +m[2] : null } : { v: null, com: null };
      });
      const va = vals(c.a), vb = vals(c.b);
      const [INT, REF, DES, TEC, COOL] = va.map((x) => x.v), [FVO, SOR, MOV, TCO, EMP] = vb.map((x) => x.v);
      const penalidade = Math.max(0, ...[...va, ...vb].filter((x) => x.com != null).map((x) => x.v - x.com));
      // Hit Points / Seriously Wounded / Death Save: a primeira linha de 3 números embaixo
      const vida = gerLinhas(dentro.filter((i) => /^\d+$/.test(i.s.trim()) && i.y < c.b.y - 5)).find((l) => l.its.length === 3);
      const [hp, ferido, morte] = vida ? vida.its.slice().sort((a, b) => a.x - b.x).map((i) => num(i.s)) : [null, null, null];

      // ----- armas e armadura -----
      const ultimo = (re) => dentro.filter((o) => re.test(o.s.trim())).sort((a, b) => b.k - a.k);
      const rArm = ultimo(ROT_ARM), rArmas = ultimo(ROT_ARMAS);
      const camadas = rArm.length > 1 || rArmas.length > 1;
      const kMin = camadas && rArm[0] && rArmas[0] ? Math.min(rArm[0].k, rArmas[0].k) : -1;
      const vis = dentro.filter((o) => o.k >= kMin);
      const daLinha = (i, f) => vis.filter((o) => o !== i && Math.abs(o.y - i.y) <= 3 && f(o));
      const armLbl = rArm[0] && rArm[0].k >= kMin ? rArm[0] : null;
      let tipoArm = '';
      if (armLbl) tipoArm = gerJuntar([{ ...armLbl, s: armLbl.s.replace(ROT_ARM, '') }, ...daLinha(armLbl, (o) => o.x > armLbl.x && o.x - armLbl.x < 200)])
        .replace(/^[:\s]+/, '').replace(/[®™]/g, '').trim();
      // a armadura fica na direita: Head/Body (os da camada de cima) marcam onde ela começa
      const cabs = vis.filter((o) => (CAB.test(o.s.trim()) || CORPO.test(o.s.trim())) && (!armLbl || o.x > armLbl.x - 120));
      const xArm = cabs.length ? Math.min(...cabs.map((o) => o.x)) - 3 : armLbl ? armLbl.x - 40 : Infinity;
      // a borda esquerda da ficha: o "▶" dos rótulos ou, sem ele, um pouco antes do primeiro número
      const esqTab = Math.min(Math.min(Infinity, ...dentro.filter((i) => /▶/.test(i.s)).map((i) => i.x)) - 12, Math.min(...c.a.its.map((i) => i.x)) - 50);
      const sp = (re) => {
        for (const i of vis.filter((o) => re.test(o.s.trim()) && o.x >= xArm)) {
          const m = /(\d+)\s*(?:SP|PB)/i.exec(gerJuntar(daLinha(i, (o) => o.x > i.x && o.x - i.x < 140)));
          if (m) return +m[1];
        }
        return null;
      };
      const armas = [];
      const lblArmas = rArmas[0] && rArmas[0].k >= kMin ? rArmas[0] : null;
      if (lblArmas) {
        const ehDano = (o) => /^\d+d\d+$/i.test(o.s.trim());
        const danos = vis.filter((o) => ehDano(o) && o.y < lblArmas.y - 4 && o.y > lblArmas.y - 90 && o.x < xArm).sort((a, b) => b.y - a.y || a.x - b.x);
        const ROTULO = (o) => ROT_ARM.test(o.s.trim()) || ROT_ARMAS.test(o.s.trim()) || CAB.test(o.s.trim()) || CORPO.test(o.s.trim()) || /▶/.test(o.s) || /^[:®]$/.test(o.s.trim()) || /\d+\s*(SP|PB)$/i.test(o.s.trim());
        for (const d of danos) {
          const antes = danos.filter((o) => o.x < d.x - 10).map((o) => o.x + o.w);
          const ini = antes.length ? Math.max(...antes) : esqTab;
          const perto = vis.filter((o) => !ehDano(o) && !ROTULO(o) && Math.abs(o.y - d.y) <= 10 && o.x >= ini - 2 && o.x + o.w <= d.x + 2 && o.y < lblArmas.y - 4);
          if (!perto.length) continue;
          const nome = gerLinhas(perto).map((l) => l.s).join(' ');
          armas.push([nome, d.s.trim()]);
        }
      }

      // ----- Skill Bases, Cyberware & Special Equipment, Cyberdeck Programs -----
      // os rótulos ficam no começo da linha (em pedaços: "s" + "kill" + "b" + "A" + "ses"), às vezes depois de um "▶"
      const rotulos = gerLinhas(dentro).map((l) => {
        const its2 = l.its.filter((i) => !/▶/.test(i.s)).sort((a, b) => a.x - b.x);
        if (!its2.length) return null;
        const x0 = its2[0].x;
        return { y: l.y, x: x0, nome: gerNorm(gerJuntar(its2.filter((i) => i.x < x0 + 100))) };
      }).filter((r) => r && /^(skillbases|bases|pericias|cyberware|cyberdeck|programas)/.test(r.nome)).sort((a, b) => b.y - a.y);
      const LIMPA = /^\s*(skill\s*bases|cyber\s*ware\s*&?\s*(special\s*equipment)?|special\s*equipment|cyberdeck\s*programs)\s*/i;
      const conteudo = (r, j) => {
        const ate = j + 1 < rotulos.length ? rotulos[j + 1].y + 4 : fundo;
        let cand = dentro.filter((i) => i.y <= r.y + 4 && i.y > ate && i.x >= r.x && !/▶/.test(i.s));
        // os pedaços do rótulo são de letra menor que o texto (a altura do texto: a maior na linha do rótulo)
        const hTxt = Math.max(0, ...cand.filter((i) => Math.abs(i.y - r.y) <= 4).map((i) => i.h));
        if (hTxt) cand = cand.filter((i) => !i.h || (i.h >= hTxt * 0.85 && i.h <= hTxt * 1.3));
        // o texto acaba no primeiro vão grande (depois vem o parágrafo do livro ou o número da página)
        const ls = gerLinhas(cand), fica = [];
        for (const l of ls) { if (fica.length && fica[fica.length - 1].y - l.y > 17) break; fica.push(l); }
        let t = '';
        for (const l of fica) t = /[A-Za-z]-$/.test(t) && /^[a-z]/.test(l.s) ? t.slice(0, -1) + l.s : `${t} ${l.s}`;
        return t.replace(LIMPA, '').replace(/\s+/g, ' ').trim();
      };
      let pericias = [], equipamento = '', programas = '';
      rotulos.forEach((r, j) => {
        const t = conteudo(r, j);
        if (/^(skillbases|bases|pericias)/.test(r.nome)) {
          pericias = t.split(/,\s*/).map((x) => { const m = /^(.*?)\s+(\d+)(?:\s*\(\d+\))?$/.exec(x.trim()); return m ? [m[1].trim(), +m[2]] : null; }).filter(Boolean);
        } else if (/^cyberdeck|^programas/.test(r.nome)) programas = t;
        else equipamento = t;
      });
      const nome = nomeIt ? nomeIt.s.replace(/\s+/g, ' ').trim() : '';
      out.push({ nome, nivel: null, stats: { INT, REF, DES, TEC, COOL, FVO, SOR, MOV, TCO, EMP }, penalidade, hp, ferido, morte,
        armadura: { tipo: tipoArm, cabeca: sp(CAB), corpo: sp(CORPO) }, armas, pericias, equipamento, programas, pag });
    });
  }
  // o nível de cada um, pelas frases do livro ("Bodyguards, … are considered Mooks", "The Cyberpsycho is built to be a
  // full on boss battle")
  const frases = texto.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/);
  const nivelDe = (f) => (/mini\s*-?\s*(boss|chefe)/i.test(f) ? 'minichefe' : /lieutenant|tenente/i.test(f) ? 'tenente' : /\bmooks?\b|capanga/i.test(f) ? 'mook' : /\bboss\b|chefe/i.test(f) ? 'chefe' : null);
  for (const n of out) {
    const chave = gerNorm(n.nome);
    const f = chave && frases.find((x) => nivelDe(x) && /consider|built to be|considerad/i.test(x) && gerNorm(x).includes(chave));
    n.nivel = f ? nivelDe(f) : null;
  }
  return out.filter((n) => n.nome);
}

/* Tabelas de encontro: texto corrido em colunas, com entradas "(1-5) Nome: texto". Cada vez que a numeração volta pro
   1 é outra tabela; o título é o que vem logo antes da primeira entrada (depois do último ponto). 00 = 100.
   Devolve [{ titulo, entradas: [{ de, ate, nome, texto }] }] */
function encontrosDasPaginas(paginas) {
  let corrido = '';
  // o cabeçalho e o rodapé de página (o mesmo texto na mesma altura em mais de uma página) e o número da página saem
  const chave = (i) => `${Math.round(i.y / 4)}|${String(i.s).trim()}`;
  const vezes = new Map();
  for (const { itens } of paginas) for (const k of new Set(itens.map(chave))) vezes.set(k, (vezes.get(k) || 0) + 1);
  const repete = (i) => paginas.length > 1 && String(i.s).trim().length >= 6 && vezes.get(chave(i)) > 1;
  for (const { itens } of paginas) {
    const its = itens.filter((i) => i.s && i.s.trim() && !i.rot && !/^[®™]$/.test(i.s.trim()) && !repete(i)).map((i) => ({ s: i.s, x: i.x, y: i.y, w: i.w || 0 }));
    // pedaços seguidos na mesma altura viram um trecho de linha
    const ord = its.slice().sort((a, b) => b.y - a.y || a.x - b.x), ls = [];
    for (const it of ord) {
      const l = ls.find((q) => Math.abs(q.y - it.y) <= 3 && it.x >= q.fim - 2 && it.x - q.fim < 12);
      if (l) { l.its.push(it); l.fim = Math.max(l.fim, it.x + it.w); } else ls.push({ y: it.y, x: it.x, fim: it.x + it.w, its: [it] });
    }
    // colunas: onde começam as linhas compridas
    const xs = [...new Set(ls.filter((l) => l.fim - l.x > 80).map((l) => Math.round(l.x / 10) * 10))].sort((a, b) => a - b);
    const cols = [];
    for (const x of xs) if (!cols.length || x - cols[cols.length - 1] > 100) cols.push(x);
    if (!cols.length) continue;
    // cada trecho vai pra coluna de onde ele começa; na coluna, os pedaços viram linhas de novo (pedaços soltos,
    // como as ligaduras "fi", ficam na linha deles)
    const colDe = (l) => { let k = 0; cols.forEach((c, j) => { if (l.x >= c - 20) k = j; }); return k; };
    const porCol = cols.map(() => []);
    for (const l of ls) if (!/^\d{1,4}$/.test(gerJuntar(l.its))) porCol[colDe(l)].push(...l.its);
    for (const c of porCol) {
      for (const l of gerLinhas(c)) {
        const t = l.s;
        if (/[A-Za-z]-$/.test(corrido) && /^[a-z]/.test(t)) corrido = corrido.slice(0, -1) + t;
        else corrido += ' ' + t;
      }
    }
  }
  corrido = corrido.replace(/\s+/g, ' ').trim();
  const ENT = /\((\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\)\s*([^:()]{2,50}?)\s*:/g;
  const achados = [...corrido.matchAll(ENT)];
  const tabelas = [];
  let atual = null;
  const cem = (n) => (+n === 0 ? 100 : +n);
  achados.forEach((e, j) => {
    const de = cem(e[1]), ate = e[2] != null ? cem(e[2]) : de;
    const fim = j + 1 < achados.length ? achados[j + 1].index : corrido.length;
    if (!atual || de <= atual.entradas[atual.entradas.length - 1].de) {
      const antes = corrido.slice(Math.max(0, e.index - 120), e.index);
      const titulo = antes.split(/[.!?:)]\s/).pop().replace(/\s+/g, ' ').trim();
      const ok = titulo.length > 3 && titulo.length < 80;
      // o título da tabela nova não é parte da última entrada da anterior
      const ult = atual && atual.entradas[atual.entradas.length - 1];
      if (ult && ok && ult.texto.endsWith(titulo)) ult.texto = ult.texto.slice(0, -titulo.length).trim();
      // título em versalete vem com as maiúsculas trocadas ("DAytime enCounteRs"): fica só a 1ª de cada palavra
      const arruma = (t) => (/[a-z][A-Z]|\b[A-Z]{2}[a-z]/.test(t) ? t.toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\s(In|Of|The|A|Da|De|Do|Em|Na|No)\b/g, (m) => m.toLowerCase()) : t);
      atual = { titulo: ok ? arruma(titulo) : '', entradas: [] };
      tabelas.push(atual);
    }
    let texto = corrido.slice(e.index + e[0].length, fim).trim();
    // a entrada acaba no "(Use …)" do fim: o que vem muito depois dele é outra parte do livro
    let nivel = 0, ini = -1, corte = -1;
    for (let i = 0; i < texto.length; i++) {
      if (texto[i] === '(') { if (!nivel) ini = i; nivel++; } else if (texto[i] === ')' && nivel) { nivel--; if (!nivel && /\buse\b|\busar?\b/i.test(texto.slice(ini, i))) corte = i + 1; }
    }
    if (corte > 0) texto = texto.slice(0, corte);
    atual.entradas.push({ de, ate, nome: e[3].replace(/\s+/g, ' ').trim(), texto });
  });
  return tabelas.filter((t) => t.entradas.length >= 5);
}

/* Os inimigos citados numa entrada de encontro ("(Use Security Operatives.)", "use Boosters"): o nome mais parecido
   com o que vem depois de "use" (o livro abrevia e põe no plural). npcs: os de npcsDasPaginas. Devolve os nomes. */
function npcsDoEncontro(texto, npcs) {
  const achou = [];
  for (const m of String(texto || '').matchAll(/\b(?:use|usar?)\s+([A-Za-zÀ-ú][A-Za-zÀ-ú ]{2,40}?)(?=\s*[;.,:)]|\s+on\b|\s+na\b|$)/gi)) {
    let c = gerNorm(m[1]);
    if (c.endsWith('s')) c = c.slice(0, -1);
    let melhor = null, nota = 0;
    for (const n of npcs) {
      const k = gerNorm(n.nome);
      let i = 0; while (i < c.length && i < k.length && c[i] === k[i]) i++;
      const v = i / c.length;
      if (i >= Math.min(5, k.length) && v >= 0.85 && v > nota) { melhor = n.nome; nota = v; }
    }
    if (melhor && !achou.includes(melhor)) achou.push(melhor);
  }
  return achou;
}
/* ================= Criação rápida: os dados que o mestre monta, a mesa e a roleta =================
   Nada vem pronto. O mestre monta a criação no Configurar (criacao-etapas.js): etapas, cada uma com blocos que
   escrevem nos campos da ficha. O guia (criacao.js) mostra as etapas na ordem e no fim preenche a ficha.
   Vale pra qualquer RPG do Sketcher: os campos são os da ficha do sistema aberto; o que for regra de um sistema
   (contas que a ficha não faz) vem de registrarCriacao() (ex.: sistemas/cpr/criacao-regras.js).
   Formato: { v: 2, etapas: [etapa] }
   - etapa: { id, nome, texto, conds, blocos }; cada cond = { bloco: 'etapa:bloco' de uma escolha, valores } e a
     etapa só aparece quando todas valem (a resposta daquela escolha é um dos valores); sem valores, a cond não conta
   - roleta e escolha: linha/opção "texto | CAMPO = valor | …" preenche mais campos junto; pontos: item com min próprio
   - bloco: texto { txt } · roleta { nome, dado, campo, linhas: [{ de, ate, txt }] } · escolha { nome, campo, opcoes }
     (opção "Elfo | NOTAS = Visão no escuro" preenche outros campos junto) · livre { nome,
     campo, dica } · pontos { nome, total, min, max, modo, itens: [{ campo, nome, custo }] } · valor { campo, valor,
     modo } · pagina { nome, pag } · porOpcao { nome, escolha, modo, destino, livro, total, min, max }: uma tabela do
     livro com uma coluna por opção de uma escolha (ex.: as perícias, armas e equipamento de cada Papel), lida do PDF na
     hora; modo niveis (nome e nível), pontos (os nomes viram pontos pra dividir) ou itens (lista, com "ou" pra marcar);
     o sistema diz em que campos cada coisa cai (SISTEMA.criacao.porOpcao). Campo terminado em + junta com os outros
     blocos que escrevem no mesmo campo. Qualquer bloco pode ter conds (como a etapa): só aparece quando valem.
   - roleta e texto livre podem ter livro: { pag, tab, col, campos?, segue? }: onde está a tabela no livro (página
     impressa, qual tabela da página, qual coluna; -1 = todas). Sem linhas, o guia lê essa tabela do PDF da pessoa na
     hora (nada do livro fica no site). campos: as colunas vão pra esses campos (atributos); segue: no texto livre, as
     opções saem da linha que a roleta "segue" (id na mesma etapa) tirou (ex.: as línguas da região).
   Fica no aparelho (localStorage, na chave de antes). Numa sessão, o mestre manda pra mesa (conteudo/criacao, pelo
   window.__cmCriacao da Comunidade) e os players passam a usar a criação da mesa.
   As configurações de antes (v1, com Tabelas de Lifepath por Papel) viram etapas "Tabelas antigas" com as roletas,
   pra nada do que o mestre digitou se perder. */
(function criacaoDados() {
  // o Cyberpunk RED guarda na chave de antes (as configurações de antes continuam)
  const CHAVE = SISTEMA.id === 'cpr' ? 'sk-cpr-criacao-tabelas' : `sk-${SISTEMA.id}-criacao`;
  const TAM_MESA = 1200000; // o servidor da sala aceita documentos de até 1,5 MB (com folga pro JSON dentro do JSON)
  const BLOCOS = [['texto', 'Texto'], ['roleta', 'Roleta'], ['escolha', 'Escolha'], ['livre', 'Texto livre'], ['pontos', 'Pontos'], ['valor', 'Valor'], ['pagina', 'Página do livro'], ['porOpcao', 'Tabela do livro por opção']];
  const ETAPAS_MAX = 60, BLOCOS_MAX = 80;
  const uid = () => Math.random().toString(36).slice(2, 9);
  const num = (x, min, max, pad) => { const n = Math.round(+x); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : pad; };
  const str = (x, n) => String(x == null ? '' : x).slice(0, n);
  const lista = (x) => (Array.isArray(x) ? x : []);

  // ---------- o formato ----------
  const linhas = (l) => lista(l).slice(0, 100).map((x) => ({ de: +x.de || 1, ate: +x.ate || +x.de || 1, txt: str(x.txt, 600) }));
  // onde está a tabela no livro (ver o formato acima)
  function noLivro(r) {
    if (!r || typeof r !== 'object' || !(+r.pag > 0)) return null;
    const o = { pag: num(r.pag, 1, 9999, 1), tab: num(r.tab, 0, 20, 0), col: num(r.col, -1, 20, 0) };
    if (+r.ate > o.pag) o.ate = num(r.ate, o.pag, o.pag + 10, o.pag); // a tabela continua até esta página
    const cs = lista(r.campos).map((c) => str(c, 80)).slice(0, 20);
    if (cs.length) o.campos = cs;
    if (r.segue) o.segue = str(r.segue, 40);
    return o;
  }
  const comLivro = (o, b) => { const r = noLivro(b.livro); if (r) o.livro = r; return o; };
  // condições (da etapa e de um bloco): { bloco: 'etapa:bloco' de uma escolha, valores }
  const condsDe = (l) => lista(l).filter((c) => c && typeof c === 'object' && c.bloco)
    .map((c) => ({ bloco: str(c.bloco, 90), valores: lista(c.valores).map((v) => str(v, 300).trim()).filter(Boolean).slice(0, 60) })).slice(0, 4);
  function bloco(b) {
    const o = blocoSo(b);
    if (o && b.conds && lista(b.conds).length) { const cs = condsDe(b.conds); if (cs.length) o.conds = cs; }
    return o;
  }
  function blocoSo(b) {
    if (!b || typeof b !== 'object' || !BLOCOS.some(([t]) => t === b.tipo)) return null;
    const id = str(b.id || uid(), 40), nome = str(b.nome, 120), campo = str(b.campo, 80);
    switch (b.tipo) {
      case 'porOpcao': {
        const min = num(b.min, 0, 99, 0);
        return comLivro({ tipo: 'porOpcao', id, nome, escolha: str(b.escolha, 90), modo: ['niveis', 'pontos', 'itens'].includes(b.modo) ? b.modo : 'itens', destino: str(b.destino, 40),
          total: num(b.total, 0, 999, 0), min, max: num(b.max, min, 99, Math.max(min, 6)) }, b);
      }
      case 'texto': return { tipo: 'texto', id, txt: str(b.txt, 2000) };
      case 'roleta': return comLivro({ tipo: 'roleta', id, nome, dado: num(b.dado, 2, 100, 10), campo, linhas: linhas(b.linhas) }, b);
      case 'escolha': return { tipo: 'escolha', id, nome, campo, opcoes: lista(b.opcoes).map((o) => str(o, 900).trim()).filter(Boolean).slice(0, 60) };
      case 'livre': return comLivro({ tipo: 'livre', id, nome, campo, dica: str(b.dica, 200) }, b);
      case 'pontos': {
        const min = num(b.min, 0, 99, 0);
        return { tipo: 'pontos', id, nome, total: num(b.total, 0, 999, 10), min, max: num(b.max, min, 99, Math.max(min, 6)), modo: b.modo === 'somar' ? 'somar' : 'definir',
          itens: lista(b.itens).filter((i) => i && typeof i === 'object').map((i) => ({ campo: str(i.campo, 80), nome: str(i.nome, 60), custo: num(i.custo, 1, 9, 1),
            min: i.min === '' || i.min == null ? null : num(i.min, 0, 99, null) })).slice(0, 80) };
      }
      case 'valor': return { tipo: 'valor', id, campo, valor: str(b.valor, 600), modo: b.modo === 'somar' ? 'somar' : 'definir' };
      default: return { tipo: 'pagina', id, nome, pag: num(b.pag, 1, 9999, 1) };
    }
  }
  function etapa(e) {
    if (!e || typeof e !== 'object') return null;
    return {
      id: str(e.id || uid(), 40), nome: str(e.nome, 60), texto: str(e.texto, 2000),
      // "cond" (uma só) é o formato de antes
      conds: condsDe([...lista(e.conds), ...(e.cond ? [e.cond] : [])]),
      blocos: lista(e.blocos).map(bloco).filter(Boolean).slice(0, BLOCOS_MAX),
    };
  }
  const vazio = () => ({ v: 2, etapas: [] });
  // v1: as tabelas que o mestre preencheu viram roletas (e o texto dos Papéis, um bloco de texto) em etapas "Tabelas antigas"
  function deV1(c) {
    const blocos = [];
    const temLinhas = (t) => t && lista(t.linhas).some((l) => String((l && l.txt) || '').trim());
    for (const t of lista(c.lifepath)) if (temLinhas(t)) blocos.push(bloco({ ...t, tipo: 'roleta', id: uid(), campo: String(t.campo || '').replace('#', '1') }));
    const papeis = c.papeis && typeof c.papeis === 'object' ? c.papeis : {};
    for (const [p, o] of Object.entries(papeis)) {
      if (!o || typeof o !== 'object') continue;
      for (const t of lista(o.lifepath)) if (temLinhas(t)) blocos.push(bloco({ ...t, tipo: 'roleta', id: uid(), nome: `${p}: ${t.nome || 'tabela'}`, campo: t.campo || 'FLUXO DE VIDA' }));
      const partes = [['atributos', 'Atributos'], ['pericias', 'Perícias'], ['armas', 'Armas'], ['armaduras', 'Armaduras'], ['equipamento', 'Equipamento'], ['moda', 'Moda'], ['cyber', 'Cyberware']]
        .map(([k, n]) => { const v = (Array.isArray(o[k]) ? o[k].join('\n') : String(o[k] || '')).trim(); return v ? `${n}:\n${v}` : ''; }).filter(Boolean);
      if (partes.length) blocos.push(bloco({ tipo: 'texto', txt: `${p}\n\n${partes.join('\n\n')}` }));
    }
    const out = [];
    for (let i = 0; i < blocos.length; i += BLOCOS_MAX) {
      out.push(etapa({ nome: out.length ? `Tabelas antigas ${out.length + 1}` : 'Tabelas antigas', blocos: blocos.slice(i, i + BLOCOS_MAX),
        texto: 'O que estava nas Tabelas antes de a criação ficar toda do mestre. Arrume, divida em etapas ou apague.' }));
    }
    return out;
  }
  // confere e completa o que veio do aparelho, da mesa ou de um arquivo
  function limpar(c) {
    if (!c || typeof c !== 'object') return vazio();
    const brutas = lista(c.etapas), etapas = brutas.map(etapa);
    // antes: "papeis" = só pra quem escolheu esse valor no campo PAPEL; vira condição na escolha que escreve em PAPEL
    let papel = null;
    for (const e of etapas) for (const b of (e && e.blocos) || []) if (!papel && b.tipo === 'escolha' && b.campo.replace(/\+$/, '') === 'PAPEL') papel = `${e.id}:${b.id}`;
    brutas.forEach((b, i) => {
      const e = etapas[i], p = b && lista(b.papeis).map((x) => str(x, 300).trim()).filter(Boolean);
      if (e && !e.conds.length && papel && p && p.length) e.conds.push({ bloco: papel, valores: p });
    });
    etapas.splice(0, etapas.length, ...etapas.filter(Boolean));
    if (c.v !== 2) etapas.push(...deV1(c));
    return { v: 2, etapas: etapas.slice(0, ETAPAS_MAX) };
  }
  function doAparelho() { try { return JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch { return null; } }
  let local = limpar(doAparelho());
  function guardar() { try { localStorage.setItem(CHAVE, JSON.stringify(local)); } catch { /* cheio: fica só nesta aba */ } }
  let sujo = false;
  const mudou = () => { guardar(); sujo = true; };
  function trocar(novo) { local = limpar(novo); mudou(); }

  // ---------- da mesa ----------
  const mesa = () => window.__cmCriacao || null;
  // criação que não tem por onde começar: nenhuma etapa com bloco, ou todas só aparecem depois de alguma escolha
  const semComeco = (c) => !c.etapas.some((e) => e.blocos.length && !e.conds.some((k) => k.valores.length));
  // a da mesa vazia (ou sem começo) não serve pra ninguém: vale a do aparelho, como numa mesa sem criação
  function daMesa() {
    const m = mesa();
    if (!m || !m.naSala()) return null;
    const d = m.tabelas();
    if (!d || !d.dados) return null;
    let c = null;
    try { c = limpar(JSON.parse(d.dados)); } catch { return null; }
    atualizarAntiga(c);
    return semComeco(c) ? null : c;
  }
  // criação guardada num modelo antigo (a da mesa, ou a do aparelho que escapou da troca): o sistema diz de que versão
  // ela é (SISTEMA.criacao.antiga) e passa pelos remendos dali pra frente, sem perder o que o mestre mexeu
  function atualizarAntiga(c) {
    const cr = SISTEMA.criacao;
    const de = cr && typeof cr.antiga === 'function' ? +cr.antiga(c) || 0 : 0;
    if (!de) return false;
    const rem = cr.remendos || {};
    for (let v = de + 1; v <= +cr.versao; v++) if (rem[v]) { try { rem[v](c); } catch { /* remendo que não serve: segue */ } }
    return true;
  }
  // a que vale agora: na sessão, a da mesa (se o mestre mandou); senão, a do aparelho
  function atual() { modeloPadrao(); return daMesa() || local; }
  // todo mundo começa com a criação pronta do sistema (o modelo, se o sistema tem um), uma vez só: se depois apagar
  // tudo pra montar do zero, não volta. Quando é mestre numa sessão sem criação, ela vai pra mesa sozinha.
  // Modelo novo (versao do sistema): quem está com o modelo de antes, sem etapas próprias, passa pro novo (as linhas
  // que o mestre leu do PDF nas roletas de mesmo id ficam); quem criou etapas próprias continua com a sua.
  const vazia = (c) => !c.etapas.some((e) => e.blocos.length);
  const MARCA = `${CHAVE}-modelo`;
  // troca: a última versão que trocou a criação inteira; as outras são remendos (SISTEMA.criacao.remendos[versão]):
  // mexem só no que mudou, sem perder o que o mestre editou.
  function modeloPadrao() {
    const modelo = SISTEMA.criacao && SISTEMA.criacao.modelo;
    if (!modelo) return;
    const versao = String(SISTEMA.criacao.versao || 1), troca = +SISTEMA.criacao.troca || +versao;
    let marca = null;
    try { marca = localStorage.getItem(MARCA); } catch { /* sem armazenamento */ }
    if (atualizarAntiga(local)) guardar();
    if (marca === versao) return;
    if (vazia(local)) {
      if (!marca) { local = limpar(modelo); guardar(); }
    } else if (marca && +marca >= troca) {
      const rem = SISTEMA.criacao.remendos || {};
      for (let v = +marca + 1; v <= +versao; v++) if (rem[v]) { try { rem[v](local); } catch { /* remendo que não serve: segue */ } }
      guardar();
    } else if (marca) {
      const novo = limpar(modelo), ids = new Set(novo.etapas.map((e) => e.id));
      if (local.etapas.every((e) => ids.has(e.id))) {
        for (const e of novo.etapas) {
          const velha = local.etapas.find((x) => x.id === e.id);
          for (const b of e.blocos) {
            const vb = velha && velha.blocos.find((x) => x.id === b.id && x.tipo === 'roleta');
            if (b.tipo === 'roleta' && vb && vb.linhas.length) b.linhas = vb.linhas;
          }
        }
        local = novo; guardar();
      }
    } else return; // montou a própria antes de existir modelo: fica como está
    try { localStorage.setItem(MARCA, versao); } catch { /* ok */ }
  }
  const mandadas = new Set();
  window.addEventListener('sk-criacao-mesa', () => {
    const m = mesa();
    if (!m || !m.naSala() || !m.mestre() || daMesa() || mandadas.has(m.nome())) return;
    modeloPadrao();
    if (semComeco(local)) return;
    // mandadas: só enquanto vai (depois, a da mesa já está lá e o daMesa() acima segura)
    const nome = m.nome();
    mandadas.add(nome);
    m.salvar({ dados: JSON.stringify(local) }).catch(() => {}).finally(() => setTimeout(() => mandadas.delete(nome), 3000));
  });
  function origem() {
    const m = mesa();
    if (daMesa()) return m.mestre() ? 'mesa-mestre' : 'mesa';
    return m && m.naSala() && m.mestre() ? 'local-mestre' : 'local';
  }
  // o player numa sessão com a criação do mestre não mexe nela
  const podeEditar = () => origem() !== 'mesa';
  // mudança feita direto no guia (lápis e + das opções): fn(config) muda a criação deste aparelho e, se a mesa já usa
  // a criação deste mestre, a da mesa também (manda na hora)
  async function editar(fn) {
    fn(local); mudou();
    const m = mesa();
    if (origem() !== 'mesa-mestre') return true;
    const c = daMesa();
    fn(c);
    const json = JSON.stringify(c);
    if (json.length > TAM_MESA) return false;
    try { await m.salvar({ dados: json }); return true; } catch { return false; }
  }

  // ---------- rolar ----------
  const ladoMax = (t) => Math.max(t.dado || 0, ...t.linhas.map((l) => l.ate));
  const linhaDo = (t, r) => t.linhas.find((l) => r >= l.de && r <= l.ate) || null;
  const d = (n) => 1 + Math.floor(Math.random() * n);
  // linhas no editor: "1 texto", "3-4 texto"
  const linhasTxt = (t) => t.linhas.map((l) => `${l.de}${l.ate !== l.de ? '-' + l.ate : ''} ${l.txt}`).join('\n');
  function lerLinhas(txt) {
    const out = [];
    let prox = 1;
    for (const bruto of String(txt).split('\n')) {
      const s = bruto.trim();
      if (!s) continue;
      const m = /^(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*[.:)\-–]?\s+(.+)$/.exec(s);
      if (m) { const de = +m[1], ate = m[2] ? Math.max(de, +m[2]) : de; out.push({ de, ate, txt: m[3].trim() }); prox = ate + 1; }
      else { out.push({ de: prox, ate: prox, txt: s }); prox++; }
    }
    return out;
  }
  const listaTxt = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);

  // ---------- a roleta: uma fita de palavras parada na linha que saiu, entre as linhas vermelhas ----------
  // (o sorteio em si, com a animação, é o de sorteio.js) itens: [{ n: '1', txt }]; devolve { el, mostrar(indice) }
  // ---------- peças de tela ----------
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'value') e.value = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c);
    return e;
  }
  // o mestre, numa sessão: manda a criação pra mesa (os players só usam depois disso)
  function caixaMesa(ctx, avisar) {
    const m = mesa();
    if (!(m && m.naSala() && m.mestre())) return null;
    const bt = (txt, fn, cls = '') => h('button', { type: 'button', class: 'sk-cria-bt mini ' + cls, onclick: fn }, h('span', { text: txt }));
    return h('div', { class: 'sk-cria-ed-mesa' },
      h('p', { text: daMesa() ? `A mesa "${m.nome()}" já usa a sua criação. Mande de novo quando mudar alguma coisa.` : `Os players da mesa "${m.nome()}" só usam esta criação depois que você mandar.` }),
      h('div', { class: 'sk-cria-linha' },
        bt('Mandar pra mesa', async () => {
          const json = JSON.stringify(local), grande = 'A criação ficou grande demais pra mandar pra mesa (passa de 1,2 MB). Tire linhas de roleta ou textos longos.';
          if (semComeco(local)) { avisar('A criação está vazia: falta uma etapa com bloco que apareça pra todo mundo (sem condição). Os players iam ver a tela vazia.'); return; }
          if (json.length > TAM_MESA) { avisar(grande); return; }
          try { await m.salvar({ dados: json }); sujo = false; ctx.avisar('Criação mandada pra mesa.'); ctx.repintar(); } catch (e) { avisar(e && e.sala === 'grande' ? grande : 'Não deu pra mandar. Tente de novo.'); }
        }, 'pri'),
        daMesa() ? bt('Trazer a da mesa', async () => { if (await confirmar('Trocar a criação deste aparelho pela que está na mesa?', 'Trocar')) { local = daMesa(); mudou(); ctx.repintar(); } }) : null));
  }

  window.__criacaoDados = {
    atual, local: () => local, trocar, mudou, origem, podeEditar, editar, limpar, vazio, bloco, uid, BLOCOS,
    ladoMax, linhaDo, d, lerLinhas, linhasTxt, listaTxt, h, caixaMesa, sujo: () => sujo,
  };
})();
/* ================= Criação rápida: o ícone de sorteio =================
   Girar (roleta), Sortear (escolha e pontos) e Sortear tudo (etapa) decidem na hora e põem o resultado no guia.
   A animação de sorteio (a grade de pontos de uns 10 segundos) saiu em dezembro de 2026, a pedido.
   Ícone: por enquanto o emoji 🎲. Quando o artista mandar o desenho: src/icones/sortear.svg, a linha em
   estilos/nucleo/icones.css e icone() passa a devolver o ícone de lá. */
(function criacaoSorteio() {
  const D = window.__criacaoDados;
  if (!D) return;
  window.__criacaoSorteio = { icone: () => D.h('span', { class: 'sk-sorte-ic', 'aria-hidden': 'true', text: '🎲' }) };
})();
/* ================= Criação rápida: a moldura de HUD =================
   A lâmina do guia ganha uma moldura de tela de HUD desenhada em SVG e refeita quando muda de tamanho: contorno com
   chanfros (o de baixo à direita é o canto cortado do site), uma aba em cima com listras, uma barra cheia embaixo, a
   moldura fina de dentro, uma faixa listrada na esquerda, cantoneiras grossas e, nas margens, os detalhes de visor
   (linhas de dados, setas, bolinhas, +, barrinhas de gráfico e os encaixes do lado direito). Tudo em currentColor:
   segue a cor do site. O conteúdo fica por cima, dentro da moldura de dentro (as margens estão em criacao.css).
   As peças vêm em três grupos (em cima, lados, embaixo) pra religar em pedaços depois de uma queda de energia
   (passagem.js). E a moldura se desgasta: a cada passo passado, mais pixels mortos no contorno e uma rachadura no canto
   de cima à direita que cresce (desgaste(n)); a rachadura acende quando a energia cai. */
(function criacaoHud() {
  const NS = 'http://www.w3.org/2000/svg';
  const P = (pts) => pts.map(([x, y]) => `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`).join(' ');
  const pol = (cls, pts) => `<polygon class="${cls}" points="${P(pts)}"/>`;
  const lin = (cls, pts) => `<polyline class="${cls}" points="${P(pts)}"/>`;
  const GRAFICO = [10, 6, 13, 4, 8, 15, 6, 11, 5, 9, 13, 7, 10, 4];
  // sorteio fixo (a mesma cicatriz no mesmo lugar toda vez que redesenha)
  function semente(n) { let a = n >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function pecas(w, h, desgaste) {
    const T = 12, B = h - 12, L = 1, R = w - 1, cima = [], lados = [], baixo = [], dano = [];
    const peq = w < 560;
    const ta = peq ? 24 : 34 + w * 0.04, tb = ta + Math.min(peq ? 120 : 250, w * 0.34);
    const bw = Math.min(peq ? 110 : 220, w * 0.3), ba = (w - bw) / 2;
    const ny = Math.max(T + 70, h * 0.38), nh = Math.min(76, h * 0.16);
    const fora = [[L, T + 22], [L + 22, T], [ta, T], [ta + 11, L], [tb, L], [tb + 11, T], [R - 30, T], [R, T + 30],
      [R, ny], [R - 6, ny + 6], [R - 6, ny + nh], [R, ny + nh + 6], [R, B - 24], [R - 24, B],
      [ba + bw + 11, B], [ba + bw, h - 1], [ba, h - 1], [ba - 11, B], [L + 14, B], [L, B - 14]];
    // em cima: a aba listrada, a cantoneira, as linhas de dados e as setas
    for (let x = ta + 18; x < tb - 8; x += 13) cima.push(pol('hd-f', [[x, T - 2], [x + 7, 3], [x + 12, 3], [x + 5, T - 2]]));
    cima.push(pol('hd-f', [[L, T + 22], [L + 22, T], [L + 72, T], [L + 72, T + 4], [L + 24, T + 4], [L + 4, T + 24], [L + 4, T + 72], [L, T + 72]]));
    [[30, 0], [16, 4], [23, 8]].forEach(([lw, dy]) => cima.push(`<rect class="hd-d" x="${L + 36}" y="${T + 12 + dy}" width="${lw}" height="2"/>`));
    for (let k = 0; k < 3; k++) { const x = R - 96 + k * 8, y = T + 18; cima.push(lin('hd-c', [[x, y - 5], [x + 5, y], [x, y + 5]])); }
    // lados: o contorno, a moldura fina de dentro, a faixa listrada da esquerda e os encaixes da direita
    lados.push(pol('hd-l', fora));
    lados.push(pol('hd-l2', [[L + 15, T + 24], [L + 31, T + 8], [R - 33, T + 8], [R - 11, T + 30], [R - 11, B - 26], [R - 29, B - 8], [L + 25, B - 8], [L + 15, B - 18]]));
    const y0 = h * 0.5, y1 = Math.min(B - 46, y0 + Math.max(90, h * 0.24));
    for (let y = y0; y < y1; y += 9) lados.push(pol('hd-f', [[L + 3, y + 7], [L + 11, y], [L + 11, y + 4], [L + 3, y + 11]]));
    for (let k = 0; k < 3; k++) lados.push(`<rect class="hd-f" x="${R - 4}" y="${Math.round(ny + 14 + k * 16)}" width="4" height="9"/>`);
    // embaixo: a barra, a cantoneira, as bolinhas, o + e o gráfico de barrinhas
    baixo.push(pol('hd-f', [[ba - 5, B + 3], [ba + bw + 5, B + 3], [ba + bw - 1, h - 4], [ba + 1, h - 4]]));
    baixo.push(pol('hd-f', [[R, B - 72], [R, B - 24], [R - 24, B], [R - 72, B], [R - 72, B - 4], [R - 26, B - 4], [R - 4, B - 26], [R - 4, B - 72]]));
    for (let k = 0; k < 4; k++) baixo.push(`<circle class="${k ? 'hd-c' : 'hd-f'}" cx="${L + 38 + k * 12}" cy="${B - 18}" r="3"/>`);
    baixo.push(lin('hd-c', [[L + 92, B - 18], [L + 102, B - 18]]), lin('hd-c', [[L + 97, B - 23], [L + 97, B - 13]]));
    if (!peq) GRAFICO.forEach((a, k) => baixo.push(`<rect class="hd-d" x="${R - 46 - k * 6}" y="${B - 12 - a}" width="2" height="${a}"/>`));
    // o desgaste: pixels mortos cortando o contorno e a rachadura no canto de cima à direita
    if (desgaste > 0) {
      const r = semente(97);
      const pontos = [() => [L + 30 + r() * (ta - 40), T], () => [tb + 20 + r() * (R - 60 - tb), T], () => [L, T + 80 + r() * (B - T - 180)],
        () => [R, T + 40 + r() * (ny - T - 50)], () => [L + 30 + r() * (ba - 50), B], () => [ba + bw + 20 + r() * (R - ba - bw - 110), B]];
      for (let i = 0; i < Math.min(24, desgaste * 3); i++) {
        const [x, y] = pontos[i % pontos.length](), s = 3 + Math.floor(r() * 4);
        dano.push(`<rect class="hd-morto" x="${Math.round(x - s / 2)}" y="${Math.round(y - s / 2)}" width="${s}" height="${s}"/>`);
        if (r() < 0.5) dano.push(`<rect class="hd-d" x="${Math.round(x + s)}" y="${Math.round(y - 1)}" width="2" height="2"/>`);
      }
      if (desgaste >= 2) {
        const passos = Math.min(9, 2 + desgaste), tr = [[R - 14, T + 15]];
        for (let i = 1; i <= passos; i++) tr.push([R - 14 - i * 15 - r() * 8, T + 15 + i * 11 + (r() - 0.5) * 14]);
        dano.push(lin('hd-trinca', tr));
        if (desgaste >= 4) { const m = tr[Math.floor(tr.length / 2)]; dano.push(lin('hd-trinca', [m, [m[0] - 20 - r() * 10, m[1] - 18], [m[0] - 34, m[1] - 24 - r() * 8]])); }
      }
    }
    return pol('hd-fd', fora) + `<g class="hd-g1">${cima.join('')}</g><g class="hd-g2">${lados.join('')}</g><g class="hd-g3">${baixo.join('')}</g><g class="hd-g4">${dano.join('')}</g>`;
  }

  // põe a moldura em el (que precisa de position) e refaz quando el muda de tamanho ou de desgaste
  function moldura(el) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'sk-hud');
    svg.setAttribute('aria-hidden', 'true');
    el.prepend(svg);
    let antes = '', desgaste = 0;
    const desenhar = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h || antes === `${w}x${h}x${desgaste}`) return;
      antes = `${w}x${h}x${desgaste}`;
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      svg.innerHTML = pecas(w, h, desgaste);
    };
    if (window.ResizeObserver) new ResizeObserver(desenhar).observe(el);
    else window.addEventListener('resize', desenhar);
    desenhar();
    return { svg, desgaste(n) { desgaste = Math.max(0, Math.min(8, n | 0)); desenhar(); }, nivel: () => desgaste };
  }

  window.__criacaoHud = { moldura };
})();
/* ================= Criação rápida: a passagem de passo (o túnel) =================
   Trocar de passo (Próximo, Voltar ou tocando num passo) atravessa um túnel de anéis por cima da tela de HUD, com a
   infraestrutura parecendo avariada. O passo novo já está na tela desde o começo (o guia pinta na hora); aqui é só o
   show por cima, uns 1,5 s:
   - números: o contador de passo rodando como placar (01 / 07 → 02 / 07), a profundidade em cada anel (Z-04.2),
     colunas de código nas margens, a barra de sincronização que trava em 87% antes de completar e o relógio T+;
   - piscadas: a energia cai e volta algumas vezes, a moldura religa em pedaços (em cima, lados, embaixo), uma linha
     de varredura desce e o brilho fica instável um instante depois que chega;
   - dano: anéis quebrados (um desalinhado e um que falha e some), faixas que escorregam, estática, avisos piscando,
     pixels mortos, faíscas nos encaixes da direita, tremor no meio do túnel e o título do passo chegando corrompido.
   O dano piora a cada passo (desgaste, que também deixa cicatriz na moldura: hud.js). Tocar de novo pula. Com "menos
   movimento" ligado no aparelho não tem animação. */
(function criacaoPassagem() {
  const DUR = 1500, TROCA = 0.55, ANEIS = 4; // anéis no túnel (eram 8: ficava carregado demais)
  const ERROS = ['ERR 0x3F · SINAL INSTÁVEL', 'PERDA DE PACOTE 12%', 'SETOR 07 SEM RESPOSTA', 'REROTEANDO ENERGIA…', 'FALHA NO NÚCLEO 0x1C'];
  const GLIFOS = '#%&01X7/\\<>';
  const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const leve = () => matchMedia('(max-width: 760px)').matches;
  const R = (a, b) => a + Math.random() * (b - a);
  const hex = (n = 4) => Math.floor(Math.random() * 16 ** n).toString(16).toUpperCase().padStart(n, '0');
  const dentro = (t, a, b) => t >= a && t < b;
  let atual = null;

  // a cor do site já resolvida (a --hud pode ser color-mix/oklch, que o canvas nem sempre entende)
  function corDe(el) {
    const s = getComputedStyle(el).color, c = document.createElement('canvas');
    c.width = c.height = 1;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#000'; x.fillStyle = s; x.fillRect(0, 0, 1, 1);
    const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
    return r + g + b > 30 ? [r, g, b] : [255, 77, 106];
  }

  function tocar(o) {
    if (atual) atual.fim();
    if (semMovimento()) return;
    atual = rodar(o);
  }

  function rodar({ raiz, vidro, corpo, velho, rolou, de, para, total, desgaste }) {
    const dir = para >= de ? 1 : -1, k = Math.min(1, 0.55 + 0.09 * desgaste), pouco = leve();
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = vidro.clientWidth, H = vidro.clientHeight;
    const svg = vidro.querySelector('.sk-hud');
    const [cr, cg, cb] = corDe(svg || vidro);
    const cor = (a) => `rgba(${cr},${cg},${cb},${a})`, clara = (a) => `rgba(${(cr + 255) >> 1},${(cg + 255) >> 1},${(cb + 255) >> 1},${a})`;
    const CIANO = (a) => `rgba(77,225,255,${a})`;
    const fonte = getComputedStyle(vidro).getPropertyValue('--font-titulo').trim() || 'sans-serif';

    // o passo que sai, por cima, indo embora; o que chega, por baixo, aparecendo
    // (uma caixa parada no lugar do corpo, que corta; dentro, a cópia do passo de antes, que cresce e some)
    let fantasma = null, sai = null;
    if (velho && velho.length) {
      fantasma = document.createElement('div');
      fantasma.className = 'sk-cria-fantasma' + (dir < 0 ? ' volta' : '');
      fantasma.setAttribute('aria-hidden', 'true');
      fantasma.inert = true;
      Object.assign(fantasma.style, { top: corpo.offsetTop + 'px', left: corpo.offsetLeft + 'px', width: corpo.offsetWidth + 'px', height: corpo.offsetHeight + 'px' });
      sai = document.createElement('div');
      sai.className = 'sk-cria-corpo';
      sai.append(...velho);
      fantasma.append(sai);
      vidro.append(fantasma);
      sai.scrollTop = rolou || 0;
    }
    corpo.classList.remove('chegando', 'volta');
    void corpo.offsetWidth;
    corpo.classList.add('chegando');
    if (dir < 0) corpo.classList.add('volta');
    const cv = document.createElement('canvas');
    cv.className = 'sk-cria-tunel';
    cv.setAttribute('aria-hidden', 'true');
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    vidro.append(cv);
    const x = cv.getContext('2d');

    // o título do passo novo chega corrompido
    const titulo = corpo.querySelector('h3'), certo = titulo ? titulo.textContent : '';
    // piscadas (queda de energia): janelas de tempo; com desgaste, mais uma
    const quedas = [[0.03, 0.07], [0.47, 0.5], [0.56, 0.59], [0.86, 0.9], ...(desgaste >= 3 ? [[0.71, 0.73]] : [])].map(([a, b]) => ({ a, b, vista: false }));
    const rajadas = [[0.1, 0.16], [0.5, 0.56], [0.7, 0.74]];
    const centro = [W / 2, H / 2 + 6], base = Math.min(W, H) * 0.34;
    const ny = Math.max(82, H * 0.38), faiscas = [];
    const ini = performance.now();
    let raf = 0, fechado = false, religou = false, corrompeu = false;
    const tPassado = desgaste * 1.5;

    function anel(i, t) {
      let z = 6 - ((t * 7 + i * (6.4 / ANEIS)) % 6.4);
      if (dir < 0) z = 6.2 - z;
      if (z <= 0.2) return;
      const r = (base * 0.28) / z * 3.4, a = Math.min(1, (6 - z) / 2) * Math.min(1, z / 0.6);
      if (i === ANEIS - 1 && t > 0.4 && (t > 0.48 || Math.random() < 0.5)) return; // o anel que falha e some
      const quebrado = i % 2 === 0 && Math.random() < 0.6 + 0.4 * k, rot = t * (i % 2 ? 2 : -1.5) + i;
      const dx = i === 2 ? R(-5, 5) * k : 0;
      x.save();
      x.globalAlpha = a * 0.9;
      x.strokeStyle = i % 2 ? cor(1) : clara(1);
      x.lineWidth = i % 3 === 0 ? 2 : 1.2;
      if (quebrado) {
        const n = 5, abre = 0.95 - 0.35 * k;
        for (let j = 0; j < n; j++) { const g = rot + (j * Math.PI * 2) / n; x.beginPath(); x.ellipse(centro[0] + dx, centro[1], r, r * 0.9, 0, g, g + abre); x.stroke(); }
      } else {
        if (i % 3 === 1) x.setLineDash([8, 6]);
        x.beginPath(); x.ellipse(centro[0] + dx, centro[1], r, r * 0.9, 0, 0, Math.PI * 2); x.stroke();
      }
      // a profundidade do anel
      if (r > 40 && r < Math.max(W, H)) {
        const g = t * 2 + i;
        x.setLineDash([]);
        x.globalAlpha = a * 0.85;
        x.fillStyle = clara(1);
        x.font = '11px monospace';
        x.fillText(`Z-${(z * 10).toFixed(1)}`, centro[0] + Math.cos(g) * r, centro[1] + Math.sin(g) * r * 0.9);
      }
      x.restore();
    }
    // o contador rodando como placar
    function contador(t) {
      const u = Math.max(0, Math.min(1, (t - 0.45) / 0.17)), sob = u < 1 ? 1 - Math.pow(1 - u, 3) : 1;
      const y = 42, alto = 30;
      x.save();
      x.font = `700 28px ${fonte}`;
      x.textAlign = 'right';
      x.textBaseline = 'middle';
      x.beginPath(); x.rect(centro[0] - 90, y - alto / 2 - 2, 70, alto + 4); x.clip();
      x.fillStyle = cor(1);
      x.shadowColor = cor(0.8); x.shadowBlur = 10;
      x.fillText(String(de).padStart(2, '0'), centro[0] - 24, y - sob * alto * dir);
      x.fillText(String(para).padStart(2, '0'), centro[0] - 24, y + (1 - sob) * alto * dir);
      x.restore();
      x.save();
      x.font = `700 28px ${fonte}`;
      x.textAlign = 'left'; x.textBaseline = 'middle';
      x.fillStyle = clara(0.9);
      x.fillText(`/ ${String(total).padStart(2, '0')}`, centro[0] - 14, y);
      x.restore();
    }
    function numeros(t, agora) {
      x.save();
      x.font = '11px monospace';
      x.textBaseline = 'middle';
      const linhas = Math.floor((H - 130) / 18);
      for (let i = 0; i < linhas; i++) {
        x.globalAlpha = 0.25 + 0.5 * Math.random();
        x.fillStyle = clara(1);
        x.fillText(`${hex()} ${hex(2)}`, 34, 70 + i * 18);
        if (!pouco) x.fillText(hex(), W - 74, 70 + i * 18);
      }
      x.globalAlpha = 1;
      // sincronização: sobe, trava em 87% e completa
      const pc = t < 0.35 ? Math.round((t / 0.35) * 87) : t < 0.55 ? 87 : Math.min(100, Math.round(87 + ((t - 0.55) / 0.25) * 13));
      const travado = t >= 0.35 && t < 0.55, bx = centro[0] - 110, by = H - 50;
      if (!travado || Math.floor(agora / 120) % 2) {
        x.fillStyle = travado ? CIANO(1) : cor(1);
        x.font = '12px monospace';
        x.fillText(`SINC ${String(pc).padStart(3, '0')}%${travado ? ' · AGUARDANDO' : ''}`, bx, by - 10);
      }
      for (let i = 0; i < 22; i++) { x.fillStyle = i < Math.round(pc / 100 * 22) ? cor(1) : cor(0.18); x.fillRect(bx + i * 10, by, 7, 6); }
      // relógio de missão
      x.fillStyle = clara(0.9);
      x.font = '12px monospace';
      x.fillText(`T+00:${String(Math.floor(tPassado + t * 1.5)).padStart(2, '0')}.${String(Math.floor(((tPassado + t * 1.5) % 1) * 100)).padStart(2, '0')}`, W < 560 ? W - 122 : W - 150, W < 560 ? 72 : 40);
      x.restore();
    }
    function dano(t, agora) {
      // faixas que escorregam e a linha do corte
      const forte = rajadas.some(([a, b]) => dentro(t, a, b));
      if (forte || Math.random() < 0.25 * k) {
        const n = (pouco ? 1 : 2) + Math.floor(Math.random() * (forte ? 4 : 2) * k);
        x.setTransform(1, 0, 0, 1, 0, 0);
        for (let i = 0; i < n; i++) {
          const y = R(0, cv.height), h = R(3, 22) * dpr, dx = R(-40, 40) * k * dpr;
          x.drawImage(cv, 0, y, cv.width, h, dx, y, cv.width, h);
          x.fillStyle = Math.random() < 0.5 ? cor(0.7) : CIANO(0.6);
          x.fillRect(R(0, cv.width * 0.6), y, R(40, 220) * dpr, dpr);
        }
        x.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      // estática
      if (dentro(t, 0.15, 0.35) || dentro(t, 0.7, 0.8)) {
        const n = (pouco ? 70 : 170) * k;
        for (let i = 0; i < n; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.35)' : cor(0.35); x.fillRect(R(0, W), R(0, H), R(1, 3), 1); }
      }
      // pixels mortos
      for (let i = 0; i < 6 * k; i++) { x.fillStyle = Math.random() < 0.3 ? CIANO(0.9) : cor(0.9); x.fillRect(R(0, W), R(0, H), R(4, 10), R(4, 10)); }
      // aviso piscando, com listras
      if (Math.floor(agora / 90) % 2) {
        const e = ERROS[(Math.floor(t * 4) + desgaste) % ERROS.length], ax = W - 300, ay = H - 76;
        x.fillStyle = cor(1);
        x.fillRect(ax, ay, 262, 22);
        x.fillStyle = 'rgba(0,0,0,.25)';
        for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(ax + 232 + i * 8, ay + 22); x.lineTo(ax + 240 + i * 8, ay); x.lineTo(ax + 244 + i * 8, ay); x.lineTo(ax + 236 + i * 8, ay + 22); x.fill(); }
        x.fillStyle = '#07070b';
        x.font = '700 12px monospace';
        x.textBaseline = 'middle';
        x.fillText(`⚠ ${e}`, ax + 8, ay + 11);
      }
      // faíscas nos encaixes da direita
      if (dentro(t, 0.45, 0.75) && !pouco) for (let i = 0; i < 3 * k; i++) {
        const j = Math.floor(R(0, 3));
        faiscas.push({ x: W - 4, y: ny + 18 + j * 16, vx: R(-260, -60), vy: R(-160, 60), v: 0, max: R(0.15, 0.4) });
      }
    }
    let antes = ini;
    function voar(agora) {
      const dt = Math.min(0.05, (agora - antes) / 1000);
      antes = agora;
      for (let i = faiscas.length - 1; i >= 0; i--) {
        const f = faiscas[i];
        f.v += dt;
        if (f.v > f.max) { faiscas.splice(i, 1); continue; }
        const px = f.x, py = f.y;
        f.vy += 600 * dt; f.x += f.vx * dt; f.y += f.vy * dt;
        x.strokeStyle = Math.random() < 0.3 ? 'rgba(255,255,255,.95)' : clara(1);
        x.lineWidth = 1.5;
        x.beginPath(); x.moveTo(px, py); x.lineTo(f.x, f.y); x.stroke();
      }
    }

    function quadro(agora) {
      if (fechado) return;
      const t = (agora - ini) / DUR;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.clearRect(0, 0, W, H);
      // escurece o meio enquanto atravessa
      if (t < 0.7) {
        const g = x.createRadialGradient(centro[0], centro[1], 0, centro[0], centro[1], Math.max(W, H) * 0.6);
        g.addColorStop(0, `rgba(0,0,0,${0.55 * Math.min(1, t * 6) * (1 - Math.max(0, (t - 0.55) / 0.15))})`); g.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = g; x.fillRect(0, 0, W, H);
      }
      if (t < 1) for (let i = 0; i < ANEIS; i++) anel(i, t);
      contador(t);
      numeros(t, agora);
      // linha de varredura
      if (dentro(t, 0.62, 0.9)) {
        const y = ((t - 0.62) / 0.28) * H, g = x.createLinearGradient(0, y - 40, 0, y + 4);
        g.addColorStop(0, cor(0)); g.addColorStop(1, clara(0.35));
        x.fillStyle = g; x.fillRect(0, y - 40, W, 44);
        x.fillStyle = clara(0.8); x.fillRect(0, y + 3, W, 1);
      }
      voar(agora);
      dano(t, agora);
      // queda de energia, rachadura acesa, moldura religando
      // (aparelho lento: cada queda apaga ao menos um quadro, mesmo se nenhum caiu dentro da janela)
      let apaga = false;
      for (const q of quedas) if (dentro(t, q.a, q.b) || (t >= q.b && !q.vista && t < 1)) { apaga = true; q.vista = true; break; }
      raiz.classList.toggle('apagada', apaga);
      vidro.classList.toggle('queda', dentro(t, 0.03, 0.95) && (apaga || Math.random() < 0.15));
      if (!religou && t >= 0.6) { religou = true; vidro.classList.add('religa'); }
      // tremor no meio do túnel
      vidro.style.translate = dentro(t, 0.45, 0.62) ? `${(R(-6, 6) * k).toFixed(1)}px ${(R(-4, 4) * k).toFixed(1)}px` : '';
      // o conteúdo treme separado em vermelho e ciano nas rajadas
      const gl = rajadas.some(([a, b]) => dentro(t, a, b)) || Math.random() < 0.06 * k;
      corpo.classList.toggle('gl', gl);
      if (sai) sai.classList.toggle('gl', gl);
      if (gl) vidro.style.setProperty('--gx', `${(R(-8, 8) * k).toFixed(1)}px`);
      // o título chega corrompido e vai se consertando
      if (titulo && certo) {
        let u = (t - TROCA) / 0.32;
        if (u >= 1 && !corrompeu) u = 0.2; // aparelho lento: corrompe ao menos um quadro
        if (u < 1) corrompeu = true;
        titulo.textContent = u >= 1 ? certo : [...certo].map((c, i) => (c === ' ' || (u > 0 && Math.random() < u + (i % 3) * 0.05) ? c : GLIFOS[Math.floor(Math.random() * GLIFOS.length)])).join('');
      }
      if (t >= 1.05) { fim(); return; }
      raf = requestAnimationFrame(quadro);
    }
    function fim() {
      if (fechado) return;
      fechado = true; atual = null;
      cancelAnimationFrame(raf);
      cv.remove();
      if (fantasma) fantasma.remove();
      if (titulo && certo) titulo.textContent = certo;
      raiz.classList.remove('apagada');
      vidro.classList.remove('queda', 'religa');
      vidro.style.translate = '';
      corpo.classList.remove('chegando', 'volta', 'gl');
      // o brilho fica instável um instante
      vidro.classList.remove('oscila'); void vidro.offsetWidth; vidro.classList.add('oscila');
    }
    raf = requestAnimationFrame(quadro);
    return { fim };
  }

  window.__criacaoPassagem = { tocar, pular: () => { if (atual) atual.fim(); }, ativa: () => !!atual };
})();
/* ================= Criação rápida: o editor do mestre (botão "Configurar") =================
   Nada vem pronto: o mestre monta a criação inteira aqui. Cada etapa vira um passo do guia, na ordem da lista, e
   junta blocos: texto, roleta (tabela com dado; dá pra ler a tabela do PDF carregado em Livros), escolha, texto
   livre, pontos pra dividir, valor fixo e página do livro. Cada bloco escreve num campo da ficha (qualquer um).
   Uma etapa pode aparecer só pra quem respondeu algo numa escolha de outra etapa (uma classe, uma origem…).
   Vale pra qualquer RPG: os campos vêm da ficha aberta e os exemplos das dicas são de temas sorteados.
   Duas abas: Etapas e Livro (uma página do PDF carregado em Livros, pra consultar enquanto monta).
   Os dados ficam em dados.js (aparelho, arquivo .json, "Mandar pra mesa"); o guia (guia.js) mostra e aplica. */
(function criacaoEtapas() {
  const T = window.__criacaoDados;
  if (!T) return;
  const { h, uid } = T;

  // ---------- os campos da ficha (pra escolher onde cada bloco escreve) ----------
  // os campos de texto e número da ficha montada (data-f), com o nome que a ficha mostra (aria-label)
  const CAMPOS = [];
  function campos() {
    if (CAMPOS.length) return CAMPOS;
    const vistos = new Set();
    for (const el of document.querySelectorAll('[data-f]')) {
      const k = el.dataset.f;
      if (!k || vistos.has(k) || el.type === 'checkbox' || el.type === 'file') continue;
      const lab = el.getAttribute('aria-label') || '';
      vistos.add(k); CAMPOS.push({ k, lab: lab && lab !== k ? lab : '', n: el.type === 'number' });
    }
    return CAMPOS;
  }
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  // o que a pessoa digitou → a chave do campo (aceita o nome mostrado também: CAR, BODY…)
  function acharCampo(txt) {
    const s = norm(txt);
    if (!s) return '';
    const c = campos().find((x) => norm(x.k) === s) || campos().find((x) => x.lab && norm(x.lab) === s);
    return c ? c.k : null;
  }
  const rotulo = (k) => { const c = campos().find((x) => x.k === k); return c && c.lab ? `${c.lab} (${k})` : k; };
  let lista = null;
  function listaCampos() {
    if (lista && document.body.contains(lista)) return lista;
    lista = h('datalist', { id: 'sk-cria-campos' }, campos().map((c) => h('option', { value: c.k, label: c.lab || null })));
    document.body.append(lista);
    return lista;
  }

  // ---------- exemplos das dicas: um tema sorteado (sorteia de novo cada vez que o Configurar abre) ----------
  const TEMAS = [
    { tema: 'fantasia', etapa: 'Raça', pergunta: 'Qual a sua raça?', opcoes: ['Elfo', 'Anão', 'Humano'], extra: 'Visão no escuro', livre: 'Quem te ensinou a lutar?', pontos: 'Treino na guilda', roleta: ['Um dragão queimou a sua vila', 'Você achou um mapa antigo', 'Seu mestre sumiu sem aviso'], pagina: 'Raças', valor: 'Corda de 15 m' },
    { tema: 'terror', etapa: 'Trauma', pergunta: 'O que você viu naquela noite?', opcoes: ['Um vulto', 'Uma voz', 'Nada, e foi pior'], extra: 'Medo do escuro', livre: 'Quem ainda acredita em você?', pontos: 'Sangue-frio', roleta: ['Acorda sempre às 3h', 'Ouve o próprio nome no rádio', 'Não aparece em fotos'], pagina: 'Sanidade', valor: 'Lanterna' },
    { tema: 'faroeste', etapa: 'Passado', pergunta: 'Por que tem a cabeça a prêmio?', opcoes: ['Roubo de trem', 'Duelo', 'Engano da lei'], extra: 'Procurado em Tombstone', livre: 'Quem te deve um favor?', pontos: 'Anos na estrada', roleta: ['Um xerife te persegue', 'Ganhou um cavalo no pôquer', 'Tem uma mina no mapa'], pagina: 'Duelos', valor: 'Revólver com 6 balas' },
    { tema: 'espacial', etapa: 'Origem', pergunta: 'Onde você nasceu?', opcoes: ['Estação orbital', 'Colônia em Marte', 'Nave cargueira'], extra: 'Acostumado com gravidade zero', livre: 'Qual o nome da sua nave?', pontos: 'Treino da academia', roleta: ['Sobreviveu a um motim', 'Deve créditos a um sindicato', 'Achou um sinal alienígena'], pagina: 'Naves', valor: 'Traje espacial' },
    { tema: 'pós-apocalipse', etapa: 'Abrigo', pergunta: 'De onde você veio?', opcoes: ['Bunker', 'Caravana', 'Ruínas da cidade'], extra: 'Resistente à radiação', livre: 'O que você perdeu no fim do mundo?', pontos: 'Sobrevivência', roleta: ['Tem um cão fiel', 'Carrega um rádio quebrado', 'Conhece uma fonte limpa'], pagina: 'Mutações', valor: '3 latas de comida' },
    { tema: 'samurai', etapa: 'Clã', pergunta: 'A qual clã você serve?', opcoes: ['Clã do Dragão', 'Clã da Garça', 'Ronin, sem clã'], extra: 'Juramento de lealdade', livre: 'Quem foi o seu sensei?', pontos: 'Caminho da espada', roleta: ['Seu senhor foi traído', 'Herdou uma espada antiga', 'Tem uma dívida de honra'], pagina: 'Honra', valor: 'Katana' },
    { tema: 'super-heróis', etapa: 'Poder', pergunta: 'Como ganhou seus poderes?', opcoes: ['Acidente no laboratório', 'Nasceu assim', 'Tecnologia'], extra: 'Identidade secreta', livre: 'Quem sabe quem você é de verdade?', pontos: 'Treino com o mentor', roleta: ['Um vilão sabe seu nome', 'Seu traje foi um presente', 'Você salvou o prefeito'], pagina: 'Poderes', valor: 'Máscara' },
    { tema: 'cyberpunk', etapa: 'Gangue', pergunta: 'Qual a sua gangue?', opcoes: ['Valentinos', 'Maelstrom', 'Tyger Claws'], extra: 'Tatuagem da gangue', livre: 'Quem te deve um favor?', pontos: 'Treino da gangue', roleta: ['Um fixer te quer morto', 'Tem um chip roubado', 'Deve dinheiro pra um ripperdoc'], pagina: 'Gangues', valor: 'Agenda' },
  ];
  let ex = TEMAS[Math.floor(Math.random() * TEMAS.length)];
  function sortearTema() { const outros = TEMAS.filter((t) => t !== ex); ex = outros[Math.floor(Math.random() * outros.length)]; }

  // ---------- peças do editor ----------
  const bt = (txt, fn, cls = '') => h('button', { type: 'button', class: 'sk-cria-bt mini ' + cls, onclick: fn }, h('span', { text: txt }));
  const btIc = (ic, rot, fn, desligado, cls = '') => h('button', { type: 'button', class: 'sk-cria-st ' + cls, 'aria-label': rot, title: rot, disabled: desligado || null, onclick: fn }, icone(ic));
  // input que grava no change
  function entrada(obj, k, props = {}, depois) {
    const e = h(props.area ? 'textarea' : 'input', { class: props.area ? 'sk-cria-area' : 'sk-cria-in mini ' + (props.cls || ''), type: props.area ? null : props.type || 'text', maxlength: props.max || 120,
      placeholder: props.ph || null, 'aria-label': props.rot, rows: props.rows || null, spellcheck: props.area ? 'false' : null, min: props.min, max: props.maxN });
    e.value = obj[k] == null ? '' : String(obj[k]);
    e.addEventListener('change', () => { obj[k] = props.type === 'number' ? +e.value || 0 : e.value; T.mudou(); if (depois) depois(e); });
    return e;
  }
  // campo da ficha: digita ou escolhe na lista; avisa quando não existe
  function campoFicha(obj, k, rot, junta) {
    listaCampos();
    const soma = String(obj[k] || '').endsWith('+');
    const e = h('input', { class: 'sk-cria-in mini campo', type: 'text', list: 'sk-cria-campos', maxlength: 80, placeholder: 'campo da ficha', 'aria-label': `${rot}: campo da ficha` });
    e.value = String(obj[k] || '').replace(/\+$/, '');
    const aviso = h('small', { class: 'sk-cria-et-erro', role: 'status' });
    const cb = junta ? h('input', { type: 'checkbox', checked: soma || null, 'aria-label': `${rot}: juntar com o que já tem no campo` }) : null;
    const gravar = () => {
      const achado = acharCampo(e.value);
      aviso.textContent = achado === null ? 'Esse campo não existe na ficha.' : '';
      if (achado === null) return;
      if (achado) e.value = achado;
      obj[k] = achado ? achado + (cb && cb.checked ? '+' : '') : '';
      T.mudou();
    };
    e.addEventListener('change', gravar);
    if (cb) cb.addEventListener('change', gravar);
    return h('span', { class: 'sk-cria-et-campo' }, e, cb ? h('label', { class: 'sk-cria-et-junta' }, cb, h('span', { text: 'juntar' })) : null, aviso);
  }
  const sel = (obj, k, ops, rot, depois) => {
    const s = h('select', { class: 'sk-cria-sel mini', 'aria-label': rot }, ops.map(([v, t]) => h('option', { value: String(v), selected: String(obj[k]) === String(v) || null, text: t })));
    s.addEventListener('change', () => { obj[k] = typeof obj[k] === 'number' ? +s.value : s.value; T.mudou(); if (depois) depois(); });
    return s;
  };
  const mover = (arr, i, d, ctx) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; T.mudou(); ctx.repintar(); };
  const NOME_BLOCO = Object.fromEntries(T.BLOCOS);
  const DADOS = [4, 6, 8, 10, 12, 20, 100].map((n) => [n, `1d${n}`]);

  // ---------- cada tipo de bloco ----------
  function corpoBloco(b, ctx, todas) {
    const rot = b.nome || NOME_BLOCO[b.tipo];
    switch (b.tipo) {
      case 'porOpcao': {
        const escolhas = escolhasDe(todas, null), livro = b.livro = b.livro || { pag: 1, tab: 0, col: 0 };
        const es = h('select', { class: 'sk-cria-sel mini', 'aria-label': `${rot}: de qual escolha são as colunas` }, h('option', { value: '', text: 'De qual escolha?' }),
          escolhas.map((x) => h('option', { value: x.chave, selected: x.chave === b.escolha || null, text: x.nome })));
        es.addEventListener('change', () => { b.escolha = es.value; T.mudou(); });
        const destinos = SISTEMA.criacao && SISTEMA.criacao.porOpcao ? [['', 'O sistema decide'], ['pericias', 'Perícias'], ['armas', 'Armas e armaduras'], ['equipamento', 'Equipamento'], ['cyberware', 'Cyberware']] : null;
        const n = (obj, k, r, min, max) => h('label', { class: 'sk-cria-et-num' }, h('span', { text: r }), entrada(obj, k, { type: 'number', cls: 'num', rot: `${rot}: ${r}`, min, maxN: max }));
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: 'Nome (ex.: Equipamento do Papel)', rot: 'Nome da tabela' })),
          h('p', { class: 'sk-cria-et-dica', text: 'Uma tabela do livro com uma coluna pra cada opção de uma escolha (ex.: o equipamento de cada Papel). É lida do PDF de quem cria, na hora; vale a coluna da opção que ele marcou.' }),
          h('div', { class: 'sk-cria-linha' }, es,
            sel(b, 'modo', [['itens', 'Lista (o que tem "ou", marca)'], ['niveis', 'Nome e nível'], ['pontos', 'Pontos pra dividir']], `${rot}: o que é a tabela`, () => ctx.repintar()),
            destinos ? sel(b, 'destino', destinos, `${rot}: onde cai na ficha`) : null),
          h('div', { class: 'sk-cria-linha' }, n(livro, 'pag', 'Da página', 1, 9999), n(livro, 'ate', 'até a página', 0, 9999)),
          b.modo === 'pontos' ? h('div', { class: 'sk-cria-linha' }, n(b, 'total', 'Pontos', 0, 999), n(b, 'min', 'Mínimo', 0, 99), n(b, 'max', 'Máximo', 0, 99)) : null];
      }
      case 'texto':
        return [h('p', { class: 'sk-cria-et-dica', text: 'Aparece na etapa como explicação.' }), entrada(b, 'txt', { area: true, rows: 3, max: 2000, rot: 'Texto' })];
      case 'roleta': {
        const area = h('textarea', { class: 'sk-cria-area', rows: Math.min(12, Math.max(4, b.linhas.length + 1)), spellcheck: 'false', 'aria-label': `Linhas da roleta ${rot}`, placeholder: `1 ${ex.roleta[0]}\n2 ${ex.roleta[1]}\n3-4 ${ex.roleta[2]}` });
        area.value = T.linhasTxt(b);
        const info = h('small', { text: b.linhas.length ? `${b.linhas.length} linhas` : 'vazia' });
        area.addEventListener('change', () => { b.linhas = T.lerLinhas(area.value); T.mudou(); info.textContent = b.linhas.length ? `${b.linhas.length} linhas` : 'vazia'; });
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: 'Nome da roleta', rot: 'Nome da roleta' }), sel(b, 'dado', DADOS, 'Dado'), info),
          h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Vai pro campo' }), campoFicha(b, 'campo', rot, true)),
          lerDoPdf(b, ctx),
          h('p', { class: 'sk-cria-et-dica', text: 'Uma linha por resultado, começando pelo número (ou pela faixa, como 3-4). O player gira ou escolhe. Pra preencher mais campos com a linha: 1 texto | NOME DO CAMPO = valor' }), area];
      }
      case 'escolha':
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: `Pergunta (ex.: ${ex.pergunta})`, rot: 'Pergunta da escolha' })),
          h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Vai pro campo' }), campoFicha(b, 'campo', rot, true)),
          h('p', { class: 'sk-cria-et-dica', text: `Uma opção por linha; o player toca numa. Pra preencher mais campos junto: ${ex.opcoes[0]} | NOME DO CAMPO = ${ex.extra}` }),
          (() => { const a = h('textarea', { class: 'sk-cria-area', rows: Math.min(10, Math.max(3, b.opcoes.length + 1)), spellcheck: 'false', 'aria-label': `Opções de ${rot}` }); a.value = b.opcoes.join('\n'); a.placeholder = ex.opcoes.join('\n'); a.addEventListener('change', () => { b.opcoes = T.listaTxt(a.value).slice(0, 60); T.mudou(); }); return a; })()];
      case 'livre':
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: `Pergunta (ex.: ${ex.livre})`, rot: 'Pergunta do texto livre' })),
          h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Vai pro campo' }), campoFicha(b, 'campo', rot, true)),
          h('div', { class: 'sk-cria-linha' }, entrada(b, 'dica', { cls: 'nome', max: 200, ph: 'Dica que aparece dentro da caixa (opcional)', rot: 'Dica do texto livre' }))];
      case 'pontos': {
        const itens = h('div', { class: 'sk-cria-et-itens' }, b.itens.map((it, i) => h('div', { class: 'sk-cria-linha' },
          campoFicha(it, 'campo', `Item ${i + 1}`, false),
          entrada(it, 'nome', { cls: 'curto', max: 60, ph: 'nome (opcional)', rot: `Item ${i + 1}: nome` }),
          sel(it, 'custo', [[1, 'custa 1'], [2, 'custa 2'], [3, 'custa 3']], `Item ${i + 1}: custo por ponto`),
          minItem(it, i),
          btIc('lixeira', `Tirar o item ${i + 1}`, () => { b.itens.splice(i, 1); T.mudou(); ctx.repintar(); }))));
        const n = (k, r, min, max) => h('label', { class: 'sk-cria-et-num' }, h('span', { text: r }), entrada(b, k, { type: 'number', cls: 'num', rot: `${rot}: ${r}`, min, maxN: max }));
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: `Nome (ex.: ${ex.pontos})`, rot: 'Nome dos pontos' })),
          h('div', { class: 'sk-cria-linha' }, n('total', 'Pontos', 0, 999), n('min', 'Mínimo', 0, 99), n('max', 'Máximo', 0, 99),
            sel(b, 'modo', [['definir', 'O valor vai pro campo'], ['somar', 'Soma ao que o campo já tem']], `${rot}: como vai pra ficha`)),
          h('p', { class: 'sk-cria-et-dica', text: 'O player divide os pontos entre os campos abaixo (ex.: os atributos ou as perícias da ficha).' }),
          itens, bt('+ Campo', () => { b.itens.push({ campo: '', nome: '', custo: 1 }); T.mudou(); ctx.repintar(); })];
      }
      case 'valor':
        return [h('p', { class: 'sk-cria-et-dica', text: `Vai pra ficha sem o player escolher (ex.: "${ex.valor}" num campo de equipamento, ou um número somado no dinheiro).` }),
          h('div', { class: 'sk-cria-linha' }, campoFicha(b, 'campo', 'Valor', false),
            sel(b, 'modo', [['definir', 'troca por'], ['somar', 'soma / junta']], 'Como vai pra ficha'),
            entrada(b, 'valor', { cls: 'nome', max: 600, ph: 'valor', rot: 'Valor' }))];
      default:
        return [h('div', { class: 'sk-cria-linha' }, entrada(b, 'nome', { cls: 'nome', ph: `Nome (ex.: ${ex.pagina})`, rot: 'Nome da página' }),
          h('label', { class: 'sk-cria-et-num' }, h('span', { text: 'Página impressa' }), entrada(b, 'pag', { type: 'number', cls: 'num', rot: 'Página impressa do livro', min: 1, maxN: 9999 }))),
          h('p', { class: 'sk-cria-et-dica', text: 'Vira um botão "No livro de regras" que mostra a página do PDF carregado em Livros.' })];
    }
  }
  // roleta: tira a tabela de uma página do PDF que o mestre carregou em Livros (criacao-pdf.js acha as tabelas)
  function lerDoPdf(b, ctx) {
    const pag = h('input', { class: 'sk-cria-in mini num', type: 'number', min: 1, max: 9999, placeholder: 'pág.', 'aria-label': `${b.nome || 'Roleta'}: página impressa da tabela no livro` });
    const qual = h('select', { class: 'sk-cria-sel mini', hidden: true, 'aria-label': `${b.nome || 'Roleta'}: qual tabela da página` });
    const msg = h('small', { class: 'sk-cria-et-erro', role: 'status' });
    let achadas = [];
    const usar = (i) => {
      const a = achadas[i];
      b.linhas = a.linhas.slice(0, 100);
      if (a.dado) b.dado = a.dado;
      if (!b.nome || b.nome === 'Nova roleta') b.nome = a.nome.slice(0, 120);
      T.mudou(); ctx.repintar();
    };
    qual.addEventListener('change', () => { if (qual.value !== '') usar(+qual.value); });
    const ler = async () => {
      const livro = ctx.livro(), n = Math.round(+pag.value);
      if (!livro) { msg.textContent = 'Adicione o PDF do livro na página 6 · Livros. Ele fica só no seu aparelho.'; return; }
      if (!n) { msg.textContent = 'Diga a página impressa no livro.'; pag.focus(); return; }
      if (!window.__livroItensPag || typeof tabelasDaPagina !== 'function') { msg.textContent = 'O leitor de PDF não carregou.'; return; }
      msg.textContent = 'Lendo a página…';
      try {
        const cr = window.__criacaoRapida, p = cr ? await cr.paginaNoPdf(livro, n) : n;
        achadas = [];
        for (const t of tabelasDaPagina(await window.__livroItensPag(livro, p))) {
          const de = (k) => t.linhas.map((l) => ({ de: l.de, ate: l.ate, txt: k == null ? l.cols.filter(Boolean).join(' — ') : l.cols[k] || '' })).filter((l) => l.txt);
          if (t.colunas.length > 1) achadas.push({ nome: `${t.titulo || 'Tabela'} (todas as colunas)`, dado: t.dado, linhas: de(null) });
          t.colunas.forEach((c, k) => achadas.push({ nome: [t.titulo, c].filter(Boolean).join(' · ') || 'Tabela', dado: t.dado, linhas: de(k) }));
          // colunas com nome de campo da ficha (INT, REF…): cada linha preenche os campos dela
          const cs = t.colunas.map((c) => acharCampo(c));
          if (cs.filter(Boolean).length >= 2) {
            achadas.unshift({ nome: `${t.titulo || 'Tabela'} (cada coluna no seu campo)`, dado: t.dado, linhas: t.linhas.map((l) => ({ de: l.de, ate: l.ate,
              txt: [t.colunas.map((c, k) => `${c} ${l.cols[k] || ''}`.trim()).join(' · '), ...cs.map((c, k) => (c && l.cols[k] ? `${c} = ${l.cols[k]}` : '')).filter(Boolean)].join(' | ') })) });
          }
        }
        achadas = achadas.filter((a) => a.linhas.length);
        if (!achadas.length) { msg.textContent = 'Não achei tabela nessa página.'; qual.hidden = true; return; }
        msg.textContent = '';
        if (achadas.length === 1) { usar(0); return; }
        qual.replaceChildren(h('option', { value: '', text: `${achadas.length} achadas: qual?` }), ...achadas.map((a, i) => h('option', { value: String(i), text: `${a.nome} (${a.linhas.length} linhas)` })));
        qual.hidden = false; qual.focus();
      } catch { msg.textContent = 'Não deu pra ler essa página.'; }
    };
    return h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Do PDF' }), pag, bt('Ler a tabela', ler), qual, msg);
  }
  // mínimo só desse item (vazio = o mínimo do bloco)
  function minItem(it, i) {
    const e = h('input', { class: 'sk-cria-in mini num', type: 'number', min: 0, max: 99, placeholder: 'mín.', title: 'Mínimo só deste (vazio = o do bloco)', 'aria-label': `Item ${i + 1}: mínimo só dele`, value: it.min == null ? null : String(it.min) });
    e.addEventListener('change', () => { it.min = e.value === '' ? null : Math.max(0, Math.round(+e.value) || 0); T.mudou(); });
    return e;
  }
  function novoBloco(tipo) {
    const id = uid();
    return T.bloco({ texto: { tipo, id }, roleta: { tipo, id, nome: 'Nova roleta', dado: 10 }, escolha: { tipo, id }, livre: { tipo, id }, pontos: { tipo, id, total: 10, min: 0, max: 6, itens: [{ campo: '', nome: '', custo: 1 }] },
      valor: { tipo, id }, pagina: { tipo, id, pag: 1 }, porOpcao: { tipo, id, nome: 'Tabela do livro', modo: 'itens', livro: { pag: 1 } } }[tipo]);
  }

  const abertas = new Set();
  // a etapa aparece só pra quem respondeu algo numa escolha de outra etapa (um bloco: de qualquer escolha, menos ele)
  const escolhasDe = (todas, e, menos) => todas.filter((x) => x !== e).flatMap((x) => x.blocos.filter((b) => b.tipo === 'escolha' && b.opcoes.length && b !== menos)
    .map((b) => ({ chave: `${x.id}:${b.id}`, nome: `${x.nome || 'Etapa'}: ${b.nome || 'escolha'}`, opcoes: [...new Set(b.opcoes.map((o) => o.split('|')[0].trim()).filter(Boolean))] })));
  // condições do bloco: aparece só quando valem (ex.: "Por que saiu do grupo" só pra quem já esteve num grupo)
  function condicaoBloco(b, todas, ctx) {
    const escolhas = escolhasDe(todas, null, b);
    if (!escolhas.length) return null;
    if (!b.conds || !b.conds.length) return h('div', { class: 'sk-cria-linha' }, bt('+ Só se…', () => { b.conds = [{ bloco: escolhas[0].chave, valores: [] }]; T.mudou(); ctx.repintar(); }));
    return h('div', { class: 'sk-cria-bl-cond' }, h('p', { class: 'sk-cria-et-rot', text: 'Quando este bloco aparece' }), condicao(b, todas, ctx, escolhas));
  }
  // condições: a etapa só aparece quando todas valem (ex.: jeito = Edgerunners E Papel = Solo)
  function condicao(e, todas, ctx, deBloco) {
    const escolhas = deBloco || escolhasDe(todas, e);
    if (!escolhas.length) return h('p', { class: 'sk-cria-et-dica', text: 'Aparece sempre. Pra aparecer só pra quem escolheu algo (uma classe, uma origem…), crie numa outra etapa um bloco de escolha.' });
    const linha = (c, n) => {
      const atual = escolhas.find((x) => x.chave === c.bloco);
      const s = h('select', { class: 'sk-cria-sel mini', 'aria-label': `Condição ${n + 1}: qual escolha` },
        !atual ? h('option', { value: '', text: 'Escolha apagada' }) : null,
        escolhas.map((x) => h('option', { value: x.chave, selected: (atual && atual.chave === x.chave) || null, text: `Só se: ${x.nome}` })));
      s.addEventListener('change', () => { c.bloco = s.value; c.valores = []; T.mudou(); ctx.repintar(); });
      return h('div', { class: 'sk-cria-et-cond' },
        h('div', { class: 'sk-cria-linha' }, n ? h('span', { text: 'e' }) : null, s, btIc('lixeira', `Tirar a condição ${n + 1}`, () => { e.conds.splice(n, 1); T.mudou(); ctx.repintar(); })),
        atual ? h('div', { class: 'sk-cria-et-chips', role: 'group', 'aria-label': `Condição ${n + 1}: pra quais respostas` }, atual.opcoes.map((o) => {
          const on = c.valores.includes(o);
          return h('button', { type: 'button', class: 'sk-cria-chip' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false',
            onclick: () => { c.valores = on ? c.valores.filter((v) => v !== o) : [...c.valores, o]; T.mudou(); ctx.repintar(); } }, o);
        })) : null,
        atual && !c.valores.length ? h('p', { class: 'sk-cria-et-dica', text: 'Marque pra quais respostas ela aparece (nenhuma marcada = não conta).' }) : null);
    };
    return [e.conds.length ? null : h('p', { class: 'sk-cria-et-dica', text: 'Aparece sempre.' }),
      e.conds.map(linha),
      e.conds.length < 4 ? h('div', { class: 'sk-cria-linha' }, bt(e.conds.length ? '+ E outra condição' : '+ Só se…', () => { e.conds.push({ bloco: escolhas[0].chave, valores: [] }); T.mudou(); ctx.repintar(); })) : null];
  }
  function cartaoEtapa(e, i, todas, ctx) {
    const aberta = abertas.has(e.id);
    const det = h('details', { class: 'sk-cria-et', open: aberta || null });
    det.addEventListener('toggle', () => { if (det.open) abertas.add(e.id); else abertas.delete(e.id); });
    const resumo = h('summary', null, h('b', { text: `${i + 1}. ${e.nome || 'Etapa sem nome'}` }), h('small', { text: `${e.blocos.length} bloco(s)${e.conds.some((c) => c.valores.length) ? ' · só se ' + e.conds.filter((c) => c.valores.length).map((c) => c.valores.join('/')).join(' e ') : ''}` }));
    const topo = h('div', { class: 'sk-cria-linha' },
      entrada(e, 'nome', { cls: 'nome', max: 60, ph: `Nome da etapa (ex.: ${ex.etapa})`, rot: 'Nome da etapa' }, () => { resumo.firstChild.textContent = `${i + 1}. ${e.nome || 'Etapa sem nome'}`; }),
      btIc('seta-baixo', 'Subir a etapa', () => mover(todas, i, -1, ctx), i === 0, 'cima'),
      btIc('seta-baixo', 'Descer a etapa', () => mover(todas, i, 1, ctx), i === todas.length - 1),
      btIc('lixeira', 'Apagar a etapa', async () => {
        if (e.blocos.length && !(await confirmar(`Apagar a etapa "${e.nome || 'sem nome'}" e os blocos dela?`, 'Apagar'))) return;
        todas.splice(i, 1); T.mudou(); ctx.repintar();
      }));
    const blocos = e.blocos.map((b, j) => h('section', { class: 'sk-cria-bl' },
      h('div', { class: 'sk-cria-bl-topo' }, h('i', { class: 'sk-cria-tag', text: NOME_BLOCO[b.tipo] }),
        btIc('seta-baixo', `Subir o bloco ${j + 1}`, () => mover(e.blocos, j, -1, ctx), j === 0, 'cima'),
        btIc('seta-baixo', `Descer o bloco ${j + 1}`, () => mover(e.blocos, j, 1, ctx), j === e.blocos.length - 1),
        btIc('lixeira', `Apagar o bloco ${j + 1}`, () => { e.blocos.splice(j, 1); T.mudou(); ctx.repintar(); })),
      corpoBloco(b, ctx, todas), condicaoBloco(b, todas, ctx)));
    const add = h('select', { class: 'sk-cria-sel mini', 'aria-label': 'Adicionar bloco' }, h('option', { value: '', text: '+ Bloco…' }), T.BLOCOS.map(([t, n]) => h('option', { value: t, text: n })));
    add.addEventListener('change', () => { if (!add.value) return; abertas.add(e.id); e.blocos.push(novoBloco(add.value)); T.mudou(); ctx.repintar(); });
    det.append(resumo, h('div', { class: 'sk-cria-et-corpo' },
      topo,
      h('p', { class: 'sk-cria-et-rot', text: 'Quando aparece' }), condicao(e, todas, ctx),
      h('p', { class: 'sk-cria-et-rot', text: 'Explicação (aparece no topo da etapa)' }), entrada(e, 'texto', { area: true, rows: 2, max: 2000, rot: 'Explicação da etapa' }),
      blocos, h('div', { class: 'sk-cria-linha' }, add)));
    return det;
  }

  // ctx: { repintar(), avisar(texto) }
  // aba Livro: qualquer página do PDF carregado em Livros, pra consultar enquanto monta
  let aba = 'etapas', ultimaPag = 0;
  function abaLivro(ctx) {
    const box = h('div', { class: 'sk-cria-livro', 'aria-live': 'polite' });
    const pag = h('input', { class: 'sk-cria-in mini num', type: 'number', min: 1, max: 9999, placeholder: 'pág.', 'aria-label': 'Página impressa no livro', value: ultimaPag || null });
    const ver = () => { const n = Math.round(+pag.value); if (!n) { pag.focus(); return; } ultimaPag = n; ctx.verLivro(box, n); };
    pag.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ver(); });
    if (ultimaPag) setTimeout(() => ctx.verLivro(box, ultimaPag));
    return [h('p', { class: 'sk-cria-txt', text: 'Veja qualquer página do livro enquanto monta as etapas. O PDF vem da página 6 · Livros e fica só no seu aparelho.' }),
      h('div', { class: 'sk-cria-linha' }, h('span', { text: 'Página' }), pag, bt('Ver', ver, 'pri')), box];
  }
  function editor(ctx) {
    const abas = h('div', { class: 'sk-cria-ed-abas', role: 'tablist', 'aria-label': 'Configurar' }, [['etapas', 'Etapas'], ['livro', 'Livro']].map(([k, n]) =>
      h('button', { type: 'button', role: 'tab', class: 'sk-cria-bt mini sk-cria-tabs' + (aba === k ? ' on' : ''), 'aria-selected': aba === k ? 'true' : 'false', onclick: () => { aba = k; ctx.repintar(); } }, h('span', { text: n }))));
    const topo = h('h3', { tabindex: '-1', text: 'Montar a criação' });
    if (aba === 'livro') return [topo, abas, abaLivro(ctx)];
    const c = T.local(), msg = h('p', { class: 'sk-cria-ed-msg', role: 'status' });
    const avisar = (t) => { msg.textContent = t; };
    const nova = bt('+ Etapa', () => {
      const e = { id: uid(), nome: 'Nova etapa', texto: '', conds: [], blocos: [] };
      c.etapas.push(e); abertas.add(e.id); T.mudou(); ctx.repintar();
    }, 'pri');
    // arquivo .json: levar pra outro aparelho ou guardar uma cópia
    const arq = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    arq.addEventListener('change', async () => {
      const f = arq.files[0]; arq.value = '';
      if (!f) return;
      let novo;
      try { novo = JSON.parse(await f.text()); } catch { avisar('Esse arquivo não é de uma criação.'); return; }
      if (c.etapas.length && !(await confirmar('Trocar a criação deste aparelho pela do arquivo?', 'Trocar'))) return;
      T.trocar(novo); ctx.repintar(); ctx.avisar('Criação carregada do arquivo.');
    });
    const salvar = bt('Salvar arquivo', () => {
      const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(T.local(), null, 1)], { type: 'application/json' })), download: `criacao-${SISTEMA.id}.json` });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    });
    return [
      topo, abas,
      h('p', { class: 'sk-cria-txt', text: 'Nada vem pronto. Cada etapa vira um passo pro player, na ordem desta lista; no fim, o passo Pronto confere e preenche a ficha. Cada etapa junta blocos: roleta, escolha, texto livre, pontos pra dividir, valor fixo, página do livro e texto. Cada bloco escreve num campo da ficha.' }),
      h('p', { class: 'sk-cria-txt', text: 'Fica salva neste aparelho. Dá pra levar num arquivo ou mandar pra mesa.' }),
      h('p', { class: 'sk-cria-et-dica sk-cria-tema' }, `Exemplos das dicas: tema ${ex.tema}. `, h('button', { type: 'button', class: 'sk-cria-link', onclick: () => { sortearTema(); ctx.repintar(); } }, 'Sortear outro tema')),
      h('div', { class: 'sk-cria-linha' }, salvar, bt('Abrir arquivo', () => arq.click()), arq),
      msg, T.caixaMesa(ctx, avisar),
      c.etapas.length ? null : h('div', { class: 'sk-cria-fonte falta' }, h('p', { text: 'Nenhuma etapa ainda. Toque em + Etapa.' })),
      c.etapas.map((e, i) => cartaoEtapa(e, i, c.etapas, ctx)),
      h('div', { class: 'sk-cria-linha' }, nova)];
  }

  // abrir(id): a etapa já vem aberta no Configurar (o + dos passos, no guia)
  window.__criacaoEtapas = { editor, rotulo, acharCampo, campos, sortearTema, tema: () => ex.tema, abrir: (id) => { abertas.add(id); aba = 'etapas'; } };
})();
/* ================= Criação rápida: o guia que o player segue pra preencher a ficha =================
   Nada vem pronto: o mestre monta a criação no Configurar (criacao-etapas.js). Cada etapa dele vira um passo
   do guia, na ordem, e no fim o passo Pronto confere e preenche a ficha. Os blocos de uma etapa: texto, roleta
   (tabela com dado), escolha, texto livre, pontos pra dividir, valor fixo e página do livro (mostra a página do
   PDF carregado em Livros). Cada um escreve num campo da ficha.
   Vale pra qualquer RPG do Sketcher. O que for regra de um sistema (contas que a ficha não faz sozinha) vem de
   SISTEMA.criacao.depois, registrado com registrarCriacao() (ex.: sistemas/cpr/criacao-regras.js).
   Os dados (aparelho, arquivo, mesa) e a roleta moram em dados.js; a leitura de tabelas do PDF em pdf.js.
   Sortear (o ícone de sorteio na roleta, na escolha, nos pontos e o "Sortear tudo" da etapa) decide o resultado e
   põe no guia na hora (sem animação).
   Roleta: as linhas pra marcar (ou "Outra coisa", pra escrever a sua). Sem linhas, se o bloco diz onde está a tabela
   no livro (livro: { pag, tab, col }; numa criação de antes ou da mesa, vale a do modelo do sistema com o mesmo id),
   a tabela é lida do PDF que a pessoa pôs na página Livros, na hora, e fica só na memória (nada do livro fica no site);
   sem o PDF, vira um campo pra escrever. Tabela de atributos (livro.campos): cada linha preenche os campos, e
   "Outros números" (ou sem o livro) são os valores à mão. */
(function criacaoRapida() {
  const D = window.__criacaoDados;
  if (!$('#btn-criar') || !D) return; // o botão "Criar personagem" fica no grupo Ficha do menu

  // ---------- estado (fica enquanto a página está aberta: fechar e abrir continua de onde parou) ----------
  let est, hudMoldura = null;
  // desgaste: a cada passo passado a infraestrutura fica mais avariada (passagem.js e a cicatriz na moldura, hud.js)
  function zerar() { est = { passo: 0, lp: {}, lpN: {}, lpR: {}, ex: {}, editando: false, desgaste: 0 }; if (hudMoldura) hudMoldura.desgaste(0); }
  zerar();
  const cfg = () => D.atual();
  const chaveBl = (e, b) => `${e.id}:${b.id}`;
  const semMais = (c) => String(c || '').replace(/\+$/, '');
  const acharCampo = (k) => (window.__criacaoEtapas ? window.__criacaoEtapas.acharCampo(k) : String(k || '').trim().toUpperCase());
  const rotuloCampo = (k) => (window.__criacaoEtapas ? window.__criacaoEtapas.rotulo(semMais(k)) : semMais(k));
  // opção de escolha: "Elfo | NOTAS = Visão no escuro | NIVEL = 2 | SOBRE = texto" (o texto e, depois das barras,
  // outros campos; SOBRE não vai pra ficha: é o que aparece embaixo da opção quando ela é marcada)
  function opcao(s) {
    const [txt, ...resto] = String(s).split('|').map((x) => x.trim());
    const pares = resto.map((r) => { const m = /^(.+?)\s*=\s*([\s\S]*)$/.exec(r); return m ? [m[1].trim(), m[2].trim()] : null; }).filter(Boolean);
    const sobre = pares.filter(([c]) => /^sobre$/i.test(c)).map(([, v]) => v).join('\n');
    return { txt, sobre, extras: pares.filter(([c]) => !/^sobre$/i.test(c)) };
  }
  const montarOpcao = (txt, extras, sobre) => [String(txt).replace(/\|/g, '/').trim(), ...extras.map(([c, v]) => `${c} = ${v}`),
    ...(String(sobre || '').trim() ? [`SOBRE = ${String(sobre).replace(/\|/g, '/').trim()}`] : [])].join(' | ');
  // uma etapa (ou um bloco) só aparece quando todas as condições dela valem: a resposta da escolha é um dos valores
  // (condição sem valores, ou de uma escolha que foi apagada, não conta). Bloco escondido não vai pra ficha.
  // a resposta de uma escolha escondida (a etapa dela não vale, ou o bloco não aparece) não conta
  function condVale() {
    const lugar = new Map(cfg().etapas.flatMap((e) => e.blocos.filter((b) => b.tipo === 'escolha').map((b) => [chaveBl(e, b), [e, b]])));
    const memo = new Map(), dentro = new Set();
    const aparece = (chave) => {
      if (memo.has(chave)) return memo.get(chave);
      if (dentro.has(chave)) return true; // condições em roda: não esconde
      dentro.add(chave);
      const [e, b] = lugar.get(chave), r = e.conds.every(vale) && (!b.conds || b.conds.every(vale));
      dentro.delete(chave); memo.set(chave, r);
      return r;
    };
    const vale = (c) => !c.valores.length || !lugar.has(c.bloco) || (aparece(c.bloco) && c.valores.includes(String(est.ex[c.bloco] || '')));
    return vale;
  }
  function etapasValendo() {
    const vale = condVale();
    return cfg().etapas.filter((e) => e.conds.every(vale));
  }
  function blocosValendo(e) {
    const vale = condVale();
    const bs = e.blocos.filter((b) => !b.conds || b.conds.every(vale));
    // o que "segue" uma roleta vem depois dela (as criações antigas tinham a língua antes da região cultural)
    for (let i = 0; i < bs.length; i++) {
      const ref = bs[i].tipo === 'livre' ? refDe(e, bs[i]) : null;
      const j = ref && ref.segue ? bs.findIndex((x) => x.id === ref.segue && x.tipo === 'roleta') : -1;
      if (j > i) { bs.splice(i, 0, bs.splice(j, 1)[0]); i++; }
    }
    return bs;
  }
  function passos() {
    const ex = etapasValendo();
    return ex.length ? [...ex.map((e) => ({ id: e.id, nome: e.nome || 'Etapa', fn: () => passoEtapa(e) })), { id: 'pronto', nome: 'Pronto', fn: passoPronto }] : [];
  }
  const numDo = (id) => passos().findIndex((p) => p.id === id) + 1;

  // ---------- montar a tela ----------
  let raiz = null, corpo = null, vidro = null, passosNav = null, btVoltar = null, btSeguir = null, btConfig = null, livroBox = null, volta = null, avisoTopo = null;
  function h(tag, props, ...kids) { return D.h(tag, props, ...kids); }
  function montar() {
    raiz = h('div', { class: 'sk-cria', id: 'sk-cria', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sk-cria-tit', hidden: true });
    passosNav = h('ol', { class: 'sk-cria-passos' });
    corpo = h('div', { class: 'sk-cria-corpo' });
    // a tela de HUD: a moldura (hud.js) e a luz do mouse ficam nela; o corpo dentro é o que rola
    vidro = h('div', { class: 'sk-cria-vidro' }, corpo);
    if (window.__criacaoHud) hudMoldura = window.__criacaoHud.moldura(vidro);
    btVoltar = h('button', { type: 'button', class: 'sk-cria-bt', onclick: () => { if (est.editando) { est.editando = false; pintar(); focarTitulo(); } else ir(est.passo - 1); } });
    btSeguir = h('button', { type: 'button', class: 'sk-cria-bt pri', onclick: () => (est.passo === passos().length - 1 ? aplicar() : ir(est.passo + 1)) });
    btConfig = h('button', { type: 'button', class: 'sk-cria-bt mini sk-cria-tabs', title: 'Monte a criação: etapas com roleta, escolha, pontos e o resto', 'aria-label': 'Configurar a criação',
      onclick: () => { est.editando = !est.editando; if (est.editando) window.__criacaoEtapas.sortearTema(); pintar(); corpo.scrollTop = 0; varrer(); focarTitulo(); } }, h('span', { text: 'Configurar' }));
    avisoTopo = h('p', { class: 'sk-cria-aviso', role: 'status', hidden: true });
    raiz.append(h('div', { class: 'sk-cria-folha' },
      h('div', { class: 'sk-cria-topo' },
        h('h2', { id: 'sk-cria-tit' }, h('small', { text: 'Criação rápida' }), h('span', { text: 'Criar personagem' })),
        h('div', { class: 'sk-cria-topo-bts' }, btConfig,
          h('button', { type: 'button', class: 'sk-cria-x', 'aria-label': 'Fechar a criação rápida', title: 'Fechar', onclick: () => fechar() }, icone('fechar')))),
      passosNav, avisoTopo, vidro,
      h('div', { class: 'sk-cria-rodape' }, btVoltar, btSeguir)));
    // a luz acompanha o mouse: no fundo e, mais forte, dentro da tela (acendendo a grade); no toque fica parada em cima
    let luzQuadro = 0, luzX = 0, luzY = 0;
    raiz.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      luzX = e.clientX; luzY = e.clientY;
      if (luzQuadro) return;
      luzQuadro = requestAnimationFrame(() => {
        luzQuadro = 0;
        const r = vidro.getBoundingClientRect();
        raiz.style.setProperty('--fx', `${Math.round(luzX)}px`);
        raiz.style.setProperty('--fy', `${Math.round(luzY)}px`);
        vidro.style.setProperty('--mx', `${Math.round(luzX - r.left)}px`);
        vidro.style.setProperty('--my', `${Math.round(luzY - r.top)}px`);
      });
    });
    vidro.addEventListener('animationend', () => vidro.classList.remove('liga'));
    document.body.append(raiz);
    volta = h('button', { type: 'button', class: 'sk-cria-volta', hidden: true, onclick: () => abrir() }, icone('anterior'), h('span', { text: 'Voltar pra criação' }));
    document.body.append(volta);
    aoEsc(45, () => { if (!raiz || raiz.hidden) return false; fechar(); return true; });
    // a mesa mandou (ou trocou) a criação: repinta
    window.addEventListener('sk-criacao-mesa', () => { if (raiz && !raiz.hidden) pintar(); });
  }
  let avisoT = 0;
  function avisar(t) { if (!avisoTopo) return; avisoTopo.textContent = t; avisoTopo.hidden = false; clearTimeout(avisoT); avisoT = setTimeout(() => { avisoTopo.hidden = true; }, 9000); }
  const focarTitulo = () => { const t = corpo.querySelector('h3'); if (t) t.focus(); };

  function abrir() {
    if (!raiz) montar();
    openMenu(false);
    volta.hidden = true;
    raiz.hidden = false;
    document.body.classList.add('sk-criando');
    pintar();
    varrer();
    requestAnimationFrame(() => { const f = raiz.querySelector('.sk-cria-corpo button, .sk-cria-corpo input'); if (f) f.focus(); });
  }
  function fechar(manter = false) {
    if (!raiz) return;
    raiz.hidden = true;
    document.body.classList.remove('sk-criando');
    if (manter) volta.hidden = false;
  }
  // trocar de passo atravessa o túnel (passagem.js); tocar de novo enquanto passa pula direto
  function ir(n) {
    const P = window.__criacaoPassagem, pulou = !!(P && P.ativa());
    if (pulou) P.pular();
    const de = est.passo, novo = Math.max(0, Math.min(passos().length - 1, n));
    const anima = !!(P && raiz && !raiz.hidden && !est.editando && novo !== de && !pulou);
    const velho = anima ? [...corpo.childNodes].map((c) => c.cloneNode(true)) : null, rolou = corpo.scrollTop;
    est.editando = false; est.passo = novo; pintar(); corpo.scrollTop = 0;
    if (anima) {
      if (novo > de) est.desgaste = Math.min(8, est.desgaste + 1);
      if (hudMoldura) hudMoldura.desgaste(est.desgaste);
      P.tocar({ raiz, vidro, corpo, velho, rolou, de: de + 1, para: novo + 1, total: passos().length, desgaste: est.desgaste });
    } else varrer();
    focarTitulo();
  }
  // trocou de passo (ou abriu): a moldura pisca como tela ligando
  function varrer() { vidro.classList.remove('liga'); void vidro.offsetWidth; vidro.classList.add('liga'); }

  // os passos devolvem listas com buracos (null quando uma parte não aparece)
  const limpos = (l) => l.flat(Infinity).filter((x) => x != null && x !== false);
  function pintar() {
    livroBox = null;
    const pode = D.podeEditar() && !!window.__criacaoEtapas;
    if (est.editando && !pode) est.editando = false;
    btConfig.hidden = !pode;
    btConfig.classList.toggle('on', !!est.editando);
    btConfig.setAttribute('aria-pressed', est.editando ? 'true' : 'false');
    btVoltar.hidden = false;
    if (est.editando) {
      passosNav.hidden = true;
      corpo.replaceChildren(...limpos(window.__criacaoEtapas.editor({ repintar: pintarMantendo, livro: livroEscolhido, verLivro: visor, avisar })));
      btVoltar.replaceChildren(icone('anterior'), h('span', { text: 'Voltar pra criação' }));
      btVoltar.disabled = false; btSeguir.hidden = true;
      return;
    }
    const ps = passos();
    if (!ps.length) {
      passosNav.hidden = true; btVoltar.hidden = true; btSeguir.hidden = true;
      corpo.replaceChildren(...limpos(criacaoVazia(pode)));
      return;
    }
    passosNav.hidden = false; btSeguir.hidden = false;
    btVoltar.replaceChildren(icone('anterior'), h('span', { text: 'Voltar' }));
    est.passo = Math.max(0, Math.min(est.passo, ps.length - 1));
    passosNav.style.setProperty('--n', ps.length);
    passosNav.style.setProperty('--prog', ((est.passo + 1) / ps.length).toFixed(4));
    // pro mestre, um + no fim dos passos: etapa nova dele, que já abre no Configurar pra montar
    const mais = mestreAqui();
    passosNav.classList.toggle('com-mais', mais);
    passosNav.replaceChildren(...ps.map((p, i) => h('li', { class: i === est.passo ? 'on' : i < est.passo ? 'feito' : null },
      h('button', { type: 'button', 'aria-current': i === est.passo ? 'step' : null, title: p.nome, onclick: () => ir(i) }, h('b', { text: String(i + 1) }), h('span', { text: p.nome })))),
      mais ? h('li', { class: 'sk-cria-passo-mais' }, h('button', { type: 'button', title: 'Montar uma etapa sua (só o mestre vê)', 'aria-label': 'Pôr uma etapa nova', onclick: etapaNova }, h('b', { text: '+' }))) : null);
    corpo.replaceChildren(...limpos(ps[est.passo].fn()));
    btVoltar.disabled = est.passo === 0;
    const fim = est.passo === ps.length - 1;
    btSeguir.replaceChildren(h('span', { text: fim ? 'Preencher a ficha' : 'Próximo' }), icone(fim ? 'concluido' : 'proximo'));
  }
  // etapa nova do mestre: entra na criação deste aparelho (antes do Pronto) e abre no Configurar, já aberta pra pôr os
  // blocos; numa sessão, vai pra mesa quando ele mandar (Configurar → Mandar pra mesa)
  function etapaNova() {
    const c = D.local(), e = { id: `e${Date.now().toString(36)}`, nome: 'Nova etapa', texto: '', conds: [], blocos: [] };
    c.etapas.push(e); D.mudou();
    window.__criacaoEtapas.abrir(e.id);
    est.editando = true; window.__criacaoEtapas.sortearTema();
    pintar(); varrer();
    // vai direto pro nome da etapa nova, pra já dar o nome
    const det = [...corpo.querySelectorAll('details.sk-cria-et[open]')].pop(), nome = det && det.querySelector('[aria-label="Nome da etapa"]');
    if (nome) { nome.focus({ preventScroll: true }); nome.select(); det.scrollIntoView({ block: 'center' }); } else focarTitulo();
  }
  function pintarMantendo() { const y = corpo.scrollTop; pintar(); corpo.scrollTop = y; }
  const titulo = (t, txt) => [h('h3', { tabindex: '-1', text: t }), txt ? h('p', { class: 'sk-cria-txt', text: txt }) : null];
  function criacaoVazia(pode) {
    const daMesa = D.origem() === 'mesa';
    return [...titulo('Criação vazia', daMesa ? 'O mestre da mesa ainda não montou a criação de personagem.'
      : 'Nada vem pronto: quem monta a criação é o mestre. Cada etapa criada no Configurar vira um passo pro player, com roleta, escolha, texto livre, pontos pra dividir, valor fixo e página do livro. No fim, o passo Pronto preenche a ficha.'),
    pode ? h('div', { class: 'sk-cria-linha' }, h('button', { type: 'button', class: 'sk-cria-bt pri', onclick: () => { est.editando = true; window.__criacaoEtapas.sortearTema(); pintar(); focarTitulo(); } }, h('span', { text: 'Montar no Configurar' }))) : null];
  }
  // referências ao livro: cada botão mostra a página aqui mesmo (do PDF carregado em Livros)
  function noLivro(refs) {
    livroBox = h('div', { class: 'sk-cria-livro', 'aria-live': 'polite' });
    return h('div', { class: 'sk-cria-refs' },
      h('p', { class: 'sk-cria-refs-tit', text: 'No livro de regras' }),
      h('div', { class: 'sk-cria-refs-bts' }, refs.map(([nome, pag]) => h('button', { type: 'button', class: 'sk-cria-ref', onclick: (e) => verPagina(pag, e.currentTarget) }, h('span', { text: nome }), h('b', { text: 'pág. ' + pag })))),
      livroBox);
  }

  // ---------- sortear: decide e põe no guia na hora ----------
  const iconeSorte = () => (window.__criacaoSorteio ? window.__criacaoSorteio.icone() : null);
  function botaoSorte(rot, txt, fn, mini = true) {
    return h('button', { type: 'button', class: `sk-cria-bt pri sk-sorte-bt${mini ? ' mini' : ''}`, 'aria-label': rot, title: 'Sortear', onclick: fn },
      iconeSorte(), h('span', { text: txt }));
  }
  // cada coisa sorteável: { sortear() → s, aplicar(s) } (o botão clicado continua com o foco)
  function sortear(lista) {
    if (!lista.length) return;
    const ativo = document.activeElement, rot = ativo && ativo.getAttribute && ativo.getAttribute('aria-label');
    lista.forEach((f) => f.aplicar(f.sortear()));
    if (raiz && !raiz.hidden && !est.editando) {
      pintarMantendo();
      const alvo = rot && corpo.querySelector(`.sk-sorte-bt[aria-label="${CSS.escape(rot)}"]`);
      if (alvo) alvo.focus({ preventScroll: true });
    }
  }

  // ---------- as tabelas do livro (do PDF da pessoa, lidas na hora e guardadas só na memória) ----------
  const lidas = {}; // `${livro}:${página impressa}` → tabelas da página · 'lendo' · null (não deu)
  // o bloco igual no modelo do sistema (mesma etapa, mesmo id e tipo): as criações guardadas e as da mesa de antes de
  // uma mudança no modelo pegam dele o que não têm (a página do livro, o "Sobre" das opções, as linhas de uma roleta)
  function blocoDoModelo(e, b) {
    const m = SISTEMA.criacao && SISTEMA.criacao.modelo, me = m && (m.etapas || []).find((x) => x.id === e.id);
    return (me && (me.blocos || []).find((x) => x.id === b.id && x.tipo === b.tipo)) || null;
  }
  function refDe(e, b) {
    if (b.livro) return b.livro;
    const mb = blocoDoModelo(e, b);
    return (mb && mb.livro) || null;
  }
  // opção sem "Sobre": o da mesma opção no modelo (pelo nome)
  function comSobre(e, b, op) {
    if (op.sobre) return op;
    const mb = blocoDoModelo(e, b), o = mb && (mb.opcoes || []).map(opcao).find((x) => x.txt === op.txt);
    return o && o.sobre ? { ...op, sobre: o.sobre } : op;
  }
  // a tabela (objeto) · 'lendo' · 'falta' (ainda não leu) · null (sem livro ou não achou)
  function tabelaDe(ref) {
    const L = ref && livroEscolhido();
    if (!L) return null;
    const t = lidas[`${L}:${ref.pag}`];
    if (t === undefined) return 'falta';
    return Array.isArray(t) ? t[ref.tab] || null : t;
  }
  function linhasDoLivro(ref) {
    const t = ref && tabelaDe(ref);
    if (!t || typeof t !== 'object') return [];
    return t.linhas.map((l) => {
      let txt;
      if (ref.campos) {
        const ps = ref.campos.map((c, k) => [c, String(l.cols[k] || '').trim()]).filter(([c, v]) => c && v);
        txt = [ps.map(([c, v]) => `${curtoCampo(c)} ${v}`).join(' · '), ...ps.map(([c, v]) => `${c} = ${v}`)].join(' | ');
      } else txt = ref.col < 0 ? l.cols.filter(Boolean).join(' — ') : String(l.cols[ref.col] || '');
      return { de: l.de, ate: l.ate, txt: txt.trim() };
    }).filter((l) => l.txt);
  }
  const curtoCampo = (c) => rotuloCampo(c).replace(/\s*\(.*\)$/, ''); // "CAR (COOL)" → "CAR"
  // as linhas da roleta: as dela, as do modelo (quando ele traz) ou as lidas do PDF
  const linhasDe = (e, b) => {
    if (b.linhas.length) return b.linhas;
    const mb = blocoDoModelo(e, b);
    return mb && mb.linhas && mb.linhas.length ? mb.linhas : linhasDoLivro(refDe(e, b));
  };
  async function lerDoLivro(refs) {
    const L = livroEscolhido();
    if (!L || !window.__livroItensPag || typeof tabelasDaPagina !== 'function') return;
    const pags = [...new Set(refs.map((r) => r.pag))].filter((p) => lidas[`${L}:${p}`] === undefined);
    if (!pags.length) return;
    pags.forEach((p) => { lidas[`${L}:${p}`] = 'lendo'; });
    await Promise.all(pags.map(async (p) => {
      try { lidas[`${L}:${p}`] = tabelasDaPagina(await window.__livroItensPag(L, await paginaNoPdf(L, p))); } catch { lidas[`${L}:${p}`] = null; }
    }));
    if (raiz && !raiz.hidden && !est.editando) pintarMantendo();
  }

  // ---------- peças dos blocos ----------
  // os valores à mão de uma tabela de atributos (um número por campo)
  function numeros(chave, campos, rotulo) {
    const v = (est.ex[`${chave}#n`] = est.ex[`${chave}#n`] || {});
    return h('div', { class: 'sk-cria-nums', role: 'group', 'aria-label': rotulo }, campos.map((c) => {
      const i = h('input', { class: 'sk-cria-in mini num', type: 'number', min: 0, max: 20, inputmode: 'numeric', value: v[c] == null ? '' : String(v[c]), 'aria-label': `${rotulo}: ${curtoCampo(c)}` });
      i.addEventListener('input', () => { v[c] = i.value; });
      return h('label', { class: 'sk-cria-num' }, h('span', { text: curtoCampo(c) }), i);
    }));
  }
  // roleta: nome, Girar, as linhas pra marcar e "Outra coisa" (o texto da pessoa); sem linhas, um campo pra escrever
  function cartaoRoleta(e, t, chave, sorteaveis) {
    const nome = t.nome || 'Roleta', ref = refDe(e, t), ls = linhasDe(e, t), campos = ref && ref.campos;
    const itens = ls.map((l) => ({ n: l.de === l.ate ? String(l.de) : `${l.de}-${l.ate}`, txt: opcao(l.txt).txt }));
    // o que a pessoa escreveu antes de a tabela aparecer vira "Outra coisa"
    if (est.lpN[chave] == null && est.lp[chave] && itens.length) { est.lpN[chave] = -1; est.ex[`${chave}#o`] = est.lp[chave]; }
    if (est.lpN[chave] == null && campos && itens.length && Object.values(est.ex[`${chave}#n`] || {}).some((x) => String(x).trim())) est.lpN[chave] = -1;
    const escrever = (ph) => {
      if (campos) return numeros(chave, campos, nome);
      const i = h('input', { class: 'sk-cria-in sk-cria-res', type: 'text', maxlength: 400, placeholder: ph, 'aria-label': itens.length ? `${nome}: outra coisa` : nome,
        value: (itens.length ? est.ex[`${chave}#o`] : est.lp[chave]) || '' });
      i.addEventListener('input', () => { est.lp[chave] = i.value; if (itens.length) est.ex[`${chave}#o`] = i.value; });
      return i;
    };
    if (!itens.length) {
      const st = ref ? tabelaDe(ref) : null;
      const nota = !ref ? 'sem tabela' : !livroEscolhido() ? 'sem o livro' : st === 'lendo' || st === 'falta' ? 'lendo o livro…' : 'tabela não achada';
      return h('div', { class: 'sk-cria-rcard vazio' }, h('div', { class: 'sk-cria-rtopo' }, h('b', { text: nome }), h('small', { text: nota })), escrever('Escreva aqui'));
    }
    // o dado: o do bloco; na tabela lida do livro, o da própria tabela (a última linha)
    const lado = t.linhas.length ? D.ladoMax(t) : Math.max(...ls.map((l) => l.ate)), atual = est.lpN[chave], outra = atual === -1;
    const saiu = est.lpR[chave];
    const res = h('span', { class: 'sk-cria-sr', 'aria-live': 'polite', text: !saiu ? '' : atual >= 0 ? `Saiu ${saiu} no 1d${lado}` : atual == null ? `Saiu ${saiu} no 1d${lado}: nenhuma linha tem esse número` : '' });
    const sorte = {
      sortear: () => { const r = D.d(lado), l = D.linhaDo({ linhas: ls }, r); return { r, i: l ? ls.indexOf(l) : -1 }; },
      aplicar: ({ r, i }) => {
        est.lpR[chave] = r;
        if (i < 0) { delete est.lpN[chave]; est.lp[chave] = ''; return; }
        est.lpN[chave] = i; est.lp[chave] = itens[i].txt;
      },
    };
    sorteaveis.push(sorte);
    const marcar = (i) => {
      if (est.lpN[chave] === i) { delete est.lpN[chave]; est.lp[chave] = ''; }
      else { est.lpN[chave] = i; est.lp[chave] = i >= 0 ? itens[i].txt : est.ex[`${chave}#o`] || ''; }
      delete est.lpR[chave];
      repintarFoco('.sk-cria-opc');
    };
    const rotOutra = campos ? 'Outros números' : 'Outra coisa';
    // linhas do mestre: lápis e + (as do livro não: são lidas do PDF de cada um)
    const doMestre = t.linhas.length > 0, mestre = mestreAqui() && doMestre;
    const ops = h('div', { class: 'sk-cria-opcs sk-cria-linhas', role: 'radiogroup', 'aria-label': nome },
      itens.flatMap((it, i) => {
        const on = atual === i, rot = `${nome}: ${it.n} · ${it.txt}`, ch = `${chave}#${i}`, op = opcao(ls[i].txt);
        const botao = h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc sk-cria-lin' + (on ? ' on' : ''), 'aria-checked': String(on), 'aria-label': rot, onclick: () => marcar(i) },
          h('b', { text: it.n }), op.sobre && on ? h('span', { class: 'sk-cria-lin-txt' }, ...nomeESobre({ ...op, txt: it.txt })) : h('span', { text: it.txt }));
        const mais = on && temMais({ ...op, sobre: '' });
        return [opcaoComMais(ch, botao, rot, mestre, mais), editandoOp(ch) || mais ? painelOpcao({ ...op, sobre: editandoOp(ch) ? op.sobre : '', livro: null }, mestre && {
          salvar: (n, ex, sobre) => gravarOpcao(e.id, t.id, (bl) => {
            if (!bl.linhas[i]) return;
            bl.linhas[i].txt = montarOpcao(n, ex, sobre);
            if (est.lpN[chave] === i) est.lp[chave] = n;
          }),
          apagar: () => gravarOpcao(e.id, t.id, (bl) => {
            bl.linhas.splice(i, 1);
            if (est.lpN[chave] === i) { delete est.lpN[chave]; est.lp[chave] = ''; } else if (est.lpN[chave] > i) est.lpN[chave]--;
          }),
        }, editandoOp(ch)) : null];
      }),
      h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc sk-cria-lin sk-cria-outra' + (outra ? ' on' : ''), 'aria-checked': String(outra), 'aria-label': `${nome}: ${rotOutra}`, onclick: () => marcar(-1) },
        h('b', { text: '+' }), h('span', { text: rotOutra })),
      mestre ? portalMais(nome, () => {
        abertaOp.k = `${chave}#${t.linhas.length}`; abertaOp.editando = true; abertaOp.nova = true;
        gravarOpcao(e.id, t.id, (bl) => { const u = bl.linhas[bl.linhas.length - 1], de = u ? u.ate + 1 : 1; bl.linhas.push({ de, ate: de, txt: 'Nova linha' }); });
      }) : null);
    return h('div', { class: 'sk-cria-rcard' }, h('div', { class: 'sk-cria-rtopo' }, h('b', { text: nome }), botaoSorte(`Girar: ${nome}`, `Girar 1d${lado}`, () => sortear([sorte]))),
      ops, outra ? escrever('Escreva a sua') : null, res);
  }
  // texto livre que segue uma roleta (ex.: a língua, das línguas da região que saiu): as opções pra marcar + "Outra coisa"
  function livreSegue(e, b, k, ref) {
    const nome = b.nome || 'Escreva';
    const rb = e.blocos.find((x) => x.id === ref.segue && x.tipo === 'roleta'), kr = rb && chaveBl(e, rb), i = kr != null ? est.lpN[kr] : null;
    const linha = rb && i != null && i >= 0 && linhasDe(e, rb)[i], t = tabelaDe(ref);
    const cel = linha && t && typeof t === 'object' && t.linhas.find((l) => l.de === linha.de);
    const ops = cel ? String(cel.cols[ref.col] || '').split(/\s*[,;]\s*/).map((x) => x.trim()).filter(Boolean) : [];
    const campo = (ph) => {
      const inp = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 400, placeholder: ph, 'aria-label': ops.length ? `${nome}: outra coisa` : nome, value: (ops.length ? est.ex[`${k}#o`] : est.ex[k]) || '' });
      inp.addEventListener('input', () => { est.ex[k] = inp.value; if (ops.length) est.ex[`${k}#o`] = inp.value; });
      return inp;
    };
    if (!ops.length) return h('label', { class: 'sk-cria-campo' }, h('span', { text: nome }), campo(t && livroEscolhido() && rb ? `Marque a ${rb.nome || 'linha'} primeiro, ou escreva` : b.dica || 'Escreva aqui'));
    const v = est.ex[k] || '', outra = est.ex[`${k}#outra`] === true || (!!v && !ops.includes(v));
    const marcar = (x) => {
      if (x == null) { const on = !outra; est.ex[`${k}#outra`] = on; est.ex[k] = on ? est.ex[`${k}#o`] || '' : ''; }
      else { est.ex[`${k}#outra`] = false; est.ex[k] = v === x && !outra ? '' : x; }
      repintarFoco('.sk-cria-opc');
    };
    return h('section', { class: 'sk-cria-grupo' }, h('div', { class: 'sk-cria-gtopo' }, h('h4', { text: nome })),
      h('div', { class: 'sk-cria-opcs', role: 'radiogroup', 'aria-label': nome },
        ops.map((o) => { const on = !outra && v === o; return h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc' + (on ? ' on' : ''), 'aria-checked': String(on), 'aria-label': `${nome}: ${o}`, onclick: () => marcar(o) }, o); }),
        h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc sk-cria-outra' + (outra ? ' on' : ''), 'aria-checked': String(outra), 'aria-label': `${nome}: Outra coisa`, onclick: () => marcar(null) }, 'Outra coisa')),
      outra ? campo('Escreva a sua') : null);
  }
  function stepper(valor, min, max, podeMais, mudar, rotulo) {
    const v = h('output', { class: 'sk-cria-v', text: String(valor) });
    const menos = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': `Diminuir ${rotulo}`, disabled: valor <= min || null, onclick: () => mudar(-1) }, icone('menos'));
    const mais = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': `Aumentar ${rotulo}`, disabled: valor >= max || !podeMais || null, onclick: () => mudar(1) }, icone('mais'));
    return h('span', { class: 'sk-cria-stepper' }, menos, v, mais);
  }
  // repinta mantendo o foco no mesmo botão (os botões são refeitos)
  function repintarFoco(sel) {
    const ativo = document.activeElement, rot = ativo && ativo.getAttribute('aria-label');
    pintarMantendo();
    const alvo = rot && corpo.querySelector(`${sel}[aria-label="${CSS.escape(rot)}"]`);
    if (alvo && !alvo.disabled) { alvo.focus(); return; }
    // chegou no limite: o foco vai pro botão do outro lado
    const oposto = rot && (rot.startsWith('Aumentar') ? rot.replace(/^Aumentar/, 'Diminuir') : rot.replace(/^Diminuir/, 'Aumentar'));
    const outro = oposto && corpo.querySelector(`${sel}[aria-label="${CSS.escape(oposto)}"]`);
    if (outro) outro.focus();
  }
  function contador(usados, total, oque) {
    const sobra = total - usados;
    return h('p', { class: 'sk-cria-cont' + (sobra < 0 ? ' passou' : sobra === 0 ? ' certo' : ''), role: 'status' },
      h('b', { text: `${usados} de ${total}` }), ` ${oque} · `, h('span', { text: sobra === 0 ? 'todos usados' : sobra > 0 ? `faltam ${sobra}` : `passou ${-sobra}` }),
      h('i', { class: 'sk-cria-medidor', 'aria-hidden': 'true', style: `--p:${total > 0 ? Math.max(0, usados / total).toFixed(4) : 0}` }));
  }
  // pontos: cada campo de min a max; gasta valor × custo
  // o mínimo pode ser do item (ex.: as perícias básicas começam em 2)
  const ptsLim = (b, it) => { const min = Math.max(0, it && it.min != null ? +it.min : +b.min || 0); return [min, Math.max(min, +b.max || 0)]; };
  const ptsVal = (e, b) => { const v = est.ex[chaveBl(e, b)] || {}; return (it) => { const [min, max] = ptsLim(b, it); return Math.max(min, Math.min(max, v[it.campo] == null ? min : +v[it.campo])); }; };
  const ptsUsados = (e, b) => { const val = ptsVal(e, b); return b.itens.filter((it) => it.campo).reduce((s, it) => s + val(it) * (it.custo || 1), 0); };
  // pontos ao acaso: cada item começa no mínimo e ganha um ponto por vez (uns com mais sorte que outros) até acabar
  // o total ou todos chegarem no máximo
  function ptsSortear(b) {
    const itens = b.itens.filter((it) => it.campo), v = {}, peso = new Map();
    let resta = b.total;
    for (const it of itens) { v[it.campo] = ptsLim(b, it)[0]; resta -= v[it.campo] * (it.custo || 1); peso.set(it, 0.3 + Math.random()); }
    for (let n = 0; n < 10000; n++) {
      const cands = itens.filter((it) => v[it.campo] < ptsLim(b, it)[1] && (it.custo || 1) <= resta);
      if (!cands.length) break;
      let x = Math.random() * cands.reduce((s, it) => s + peso.get(it), 0);
      const it = cands.find((c) => (x -= peso.get(c)) <= 0) || cands[cands.length - 1];
      v[it.campo]++; resta -= it.custo || 1;
    }
    return v;
  }

  // ---------- as opções: o complemento, o lápis ✏️ e o + do mestre ----------
  // Marcar uma opção abre embaixo o complemento dela: o "Sobre" (SOBRE = …) e o que mais ela põe na ficha (sem nada
  // disso, não abre). Quem pode mexer na criação (o mestre; sozinho, o dono dela) vê o lápis em cada opção e um + no
  // fim da lista: muda ali mesmo, sem abrir o Configurar (na sessão, a mesa recebe na hora: dados.js editar).
  const mestreAqui = () => D.podeEditar() && !!window.__criacaoEtapas;
  const abertaOp = { k: null, editando: false, nova: false }; // nova: veio do + (Cancelar tira)
  // o bloco certo (pelos ids), na criação que for: a deste aparelho ou a cópia da mesa
  const acharBl = (c, eid, bid) => { const e = c.etapas.find((x) => x.id === eid); return e && e.blocos.find((x) => x.id === bid); };
  async function gravarOpcao(eid, bid, fn) {
    const ok = await D.editar((c) => { const b = acharBl(c, eid, bid); if (b) fn(b, c); });
    if (!ok) avisar('Não deu pra mandar a mudança pra mesa. Use Configurar → Mandar pra mesa.');
    if (raiz && !raiz.hidden && !est.editando) pintarMantendo();
  }
  // um quadradinho de opção: o botão (marcar) e, pro mestre, o lápis
  const editandoOp = (chave) => abertaOp.k === chave && abertaOp.editando;
  // a opção marcada mostra o complemento quando tem algum
  const temMais = (op) => !!String(op.sobre || '').trim() || op.extras.some(([c]) => acharCampo(c));
  // o nome da opção e, embaixo em letra menor, o "Sobre" dela (fica sempre à vista: a pessoa lê antes de escolher)
  const nomeESobre = (op) => (op.sobre ? [h('span', { class: 'sk-cria-opc-nome', text: op.txt }), h('small', { class: 'sk-cria-opc-sobre', text: op.sobre })] : [op.txt]);
  function opcaoComMais(chave, botao, rot, temLapis, aberta) {
    const ed = editandoOp(chave);
    return h('div', { class: 'sk-cria-opcw' + (ed ? ' aberta editando' : aberta ? ' aberta' : '') }, botao,
      temLapis ? h('span', { class: 'sk-cria-opcmais' },
        h('button', { type: 'button', class: 'sk-cria-mini lapis', title: 'Editar (só o mestre vê)', 'aria-label': `Editar: ${rot}`, 'aria-expanded': String(ed),
          onclick: () => { abertaOp.k = ed ? null : chave; abertaOp.editando = !ed; repintarFoco('.sk-cria-mini'); } }, '✏️')) : null);
  }
  // o painel embaixo da opção aberta (ocupa a linha toda da grade)
  function painelOpcao({ txt, sobre, extras, livro }, edicao, ed) {
    if (ed && edicao) {
      const nome = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 200, value: txt, 'aria-label': 'Nome da opção' });
      const desc = h('textarea', { class: 'sk-cria-in sk-cria-area', rows: 3, maxlength: 500, 'aria-label': 'Sobre a opção' }); desc.value = sobre || '';
      const ficha = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 300, value: extras.map(([c, v]) => `${c} = ${v}`).join(' | '),
        placeholder: 'CAMPO = valor | OUTRO CAMPO = valor', 'aria-label': 'O que mais vai pra ficha' });
      const fechar = () => { const nova = abertaOp.nova; abertaOp.k = null; abertaOp.editando = false; abertaOp.nova = false; if (nova) edicao.apagar(); else pintarMantendo(); };
      return h('div', { class: 'sk-cria-mais editar', role: 'group', 'aria-label': `Editar: ${txt}` },
        h('label', { class: 'sk-cria-campo' }, h('span', { text: 'Nome' }), nome),
        h('label', { class: 'sk-cria-campo' }, h('span', { text: 'Sobre (aparece embaixo do nome da opção)' }), desc),
        edicao.semFicha ? null : h('label', { class: 'sk-cria-campo' }, h('span', { text: 'O que mais vai pra ficha (opcional)' }), ficha),
        h('div', { class: 'sk-cria-linha' },
          h('button', { type: 'button', class: 'sk-cria-bt mini pri', onclick: () => {
            const n = nome.value.trim();
            if (!n) { nome.focus(); return; }
            const ex = ficha.value.split('|').map((r) => /^(.+?)\s*=\s*(.*)$/.exec(r.trim())).filter(Boolean).map((m) => [m[1].trim(), m[2].trim()]);
            abertaOp.editando = false; abertaOp.nova = false;
            edicao.salvar(n, edicao.semFicha ? extras : ex, desc.value);
          } }, h('span', { text: 'Salvar' })),
          h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: async () => {
            if (!(await confirmar(`Tirar a opção "${txt}"?`, 'Tirar'))) return;
            abertaOp.k = null; abertaOp.editando = false; abertaOp.nova = false; edicao.apagar();
          } }, h('span', { text: 'Tirar a opção' })),
          h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: fechar }, h('span', { text: 'Cancelar' }))));
    }
    const vai = extras.filter(([c]) => acharCampo(c)).map(([c, v]) => `${rotuloCampo(acharCampo(c))}: ${v}`);
    return h('div', { class: 'sk-cria-mais', role: 'note' },
      sobre ? h('p', { class: 'sk-cria-txt sk-cria-bltxt', text: sobre }) : null,
      vai.length ? h('p', { class: 'sk-cria-mais-ficha' }, h('b', { text: 'Vai pra ficha: ' }), vai.join(' · ')) : null,
      livro ? h('p', { class: 'sk-cria-mais-ficha', text: `Da tabela do livro, pág. ${livro}.` }) : null,
      !sobre && !vai.length && !livro ? h('p', { class: 'sk-cria-mais-ficha', text: mestreAqui() ? 'Ainda sem mais nada. No lápis ✏️ dá pra escrever sobre esta opção.' : 'Sem mais nada sobre esta opção.' }) : null);
  }
  // o + do mestre no fim da lista
  const portalMais = (rot, fn) => h('button', { type: 'button', class: 'sk-cria-opc sk-cria-novo', title: 'Pôr mais uma opção (só o mestre vê)', 'aria-label': `Pôr opção: ${rot}`, onclick: fn }, '+');
  // condições de etapa que olham esta escolha: trocar o nome da opção (ou tirar) acompanha
  function trocarNasConds(c, chave, de, para) {
    for (const e of c.etapas) for (const cd of e.conds) if (cd.bloco === chave) cd.valores = cd.valores.flatMap((v) => (v === de ? (para ? [para] : []) : [v]));
  }

  // ---------- uma etapa do mestre ----------
  function passoEtapa(e) {
    const sorteaveis = [], refs = [];
    const partes = blocosValendo(e).map((b) => {
      const k = chaveBl(e, b);
      switch (b.tipo) {
        case 'texto': return b.txt.trim() ? h('p', { class: 'sk-cria-txt sk-cria-bltxt', text: b.txt }) : null;
        case 'roleta': return cartaoRoleta(e, b, k, sorteaveis);
        case 'escolha': {
          const v = est.ex[k] || '', nome = b.nome || 'Escolha';
          let bt = null;
          if (b.opcoes.length > 1) {
            const sorte = { sortear: () => opcao(b.opcoes[D.d(b.opcoes.length) - 1]), aplicar: (o) => { est.ex[k] = o.txt; } };
            sorteaveis.push(sorte);
            bt = botaoSorte(`Sortear: ${nome}`, 'Sortear', () => sortear([sorte]));
          }
          const mestre = mestreAqui();
          const grade = b.opcoes.flatMap((o, i) => {
            const op = comSobre(e, b, opcao(o)), on = v === op.txt, ch = `${k}#${i}`;
            const botao = h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc' + (on ? ' on' : ''), 'aria-checked': on ? 'true' : 'false', 'aria-label': op.txt,
              onclick: () => { est.ex[k] = on ? '' : op.txt; repintarFoco('.sk-cria-opc'); } }, ...nomeESobre(on ? op : { ...op, sobre: '' }));
            const mais = on && temMais({ ...op, sobre: '' });
            return [opcaoComMais(ch, botao, op.txt, mestre, mais), editandoOp(ch) || mais ? painelOpcao(editandoOp(ch) ? op : { ...op, sobre: '' }, mestre && {
              salvar: (n, ex, sobre) => gravarOpcao(e.id, b.id, (bl, c) => {
                const velho = opcao(bl.opcoes[i] || '').txt;
                if (bl.opcoes[i] == null) return;
                bl.opcoes[i] = montarOpcao(n, ex, sobre);
                if (velho !== n) { trocarNasConds(c, k, velho, n); if (est.ex[k] === velho) est.ex[k] = n; }
              }),
              apagar: () => gravarOpcao(e.id, b.id, (bl, c) => {
                const velho = opcao(bl.opcoes[i] || '').txt;
                bl.opcoes.splice(i, 1); trocarNasConds(c, k, velho, null); if (est.ex[k] === velho) est.ex[k] = '';
              }),
            }, editandoOp(ch)) : null];
          });
          const comResumo = b.opcoes.some((o) => comSobre(e, b, opcao(o)).sobre);
          if (mestre) grade.push(portalMais(nome, () => {
            abertaOp.k = `${k}#${b.opcoes.length}`; abertaOp.editando = true; abertaOp.nova = true;
            gravarOpcao(e.id, b.id, (bl) => { bl.opcoes.push('Nova opção'); });
          }));
          return h('section', { class: 'sk-cria-grupo' }, h('div', { class: 'sk-cria-gtopo' }, h('h4', { text: nome }), bt),
            grade.filter(Boolean).length ? h('div', { class: 'sk-cria-opcs' + (comResumo ? ' com-resumo' : ''), role: 'radiogroup', 'aria-label': b.nome || 'Escolha' }, grade) : null,
            !b.opcoes.length && !mestre ? h('p', { class: 'sk-cria-txt', text: 'O mestre ainda não pôs as opções.' }) : null);
        }
        case 'livre': {
          const ref = refDe(e, b);
          if (ref && ref.segue) return livreSegue(e, b, k, ref);
          const i = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 400, placeholder: b.dica || 'Escreva aqui', 'aria-label': b.nome || 'Texto livre', value: est.ex[k] || '' });
          i.addEventListener('input', () => { est.ex[k] = i.value; });
          return h('label', { class: 'sk-cria-campo' }, h('span', { text: b.nome || 'Escreva' }), i);
        }
        case 'pontos': return cartaoPontos(e, b, k, sorteaveis);
        case 'porOpcao': return cartaoPorOpcao(e, b, k, sorteaveis);
        case 'valor': return b.campo && String(b.valor).trim() ? h('p', { class: 'sk-cria-val' }, h('span', { text: `Vai pra ficha: ${rotuloCampo(b.campo)} ${b.modo === 'somar' ? '+' : '='} ${b.valor}` })) : null;
        case 'pagina': refs.push([b.nome || 'Página', b.pag]); return null;
        default: return null;
      }
    });
    // mais de uma coisa pra sortear: um botão pra todas
    const tudo = sorteaveis.length > 1 ? h('div', { class: 'sk-cria-linha' }, botaoSorte('Sortear tudo', 'Sortear tudo', () => sortear(sorteaveis), false)) : null;
    // as tabelas que vêm do livro: lê as que faltam; sem o PDF, um aviso só (não um por tabela)
    const semLinhas = (b) => !b.linhas.length && !((blocoDoModelo(e, b) || {}).linhas || []).length;
    const doLivro = blocosValendo(e).map((b) => ((b.tipo === 'roleta' && semLinhas(b)) || b.tipo === 'livre' ? refDe(e, b) : null)).filter(Boolean);
    if (doLivro.some((r) => tabelaDe(r) === 'falta')) lerDoLivro(doLivro);
    const semLivro = (doLivro.length || blocosValendo(e).some((b) => b.tipo === 'porOpcao')) && !livroEscolhido()
      ? h('p', { class: 'sk-cria-txt sk-cria-semlivro', text: 'Pondo o PDF do livro na página 6 · Livros, as tabelas aparecem aqui pra marcar. Ele fica só no seu aparelho.' }) : null;
    return [...titulo(e.nome || 'Etapa', e.texto.trim() || null), semLivro, tudo, ...juntarKits(partes), refs.length ? noLivro(refs) : null];
  }
  function cartaoPontos(e, b, k, sorteaveis) {
    const itens = b.itens.filter((it) => it.campo), val = ptsVal(e, b), sobra = b.total - ptsUsados(e, b), nome = b.nome || 'Pontos';
    let bt = null;
    if (itens.length) {
      const sorte = { sortear: () => ptsSortear(b), aplicar: (v) => { est.ex[k] = v; } };
      sorteaveis.push(sorte);
      bt = botaoSorte(`Sortear: ${nome}`, 'Sortear', () => sortear([sorte]));
    }
    return h('section', { class: 'sk-cria-grupo' }, h('div', { class: 'sk-cria-gtopo' }, b.nome ? h('h4', { text: b.nome }) : h('span'), bt),
      contador(ptsUsados(e, b), b.total, 'pontos'),
      itens.map((it) => {
        const nv = val(it), custo = it.custo || 1, rot = it.nome || rotuloCampo(it.campo), [min, max] = ptsLim(b, it);
        return h('div', { class: 'sk-cria-per' + (nv > min ? ' tem' : '') },
          h('span', { class: 'sk-cria-pn' }, rot, custo > 1 ? h('i', { class: 'x2', text: 'x' + custo }) : null),
          h('span', { class: 'sk-cria-base', text: b.modo === 'somar' ? `soma ${nv}` : '' }),
          stepper(nv, min, max, sobra >= custo, (dd) => { (est.ex[k] = est.ex[k] || {})[it.campo] = Math.max(min, Math.min(max, nv + dd)); repintarFoco('.sk-cria-st'); }, rot));
      }));
  }

  // ---------- tabela do livro por opção (as perícias, armas, equipamento e cyberware de cada Papel) ----------
  // Lida do PDF da pessoa na hora (gradeDaPagina, pdf.js), da página livro.pag até livro.ate; a coluna é a da opção
  // que a pessoa marcou na escolha (b.escolha = 'etapa:bloco'). O sistema diz em que campo cada coisa cai
  // (SISTEMA.criacao.porOpcao: pericia, custo, seguir, itens).
  const grades = {}; // `${livro}:${página impressa}` → grade da página · 'lendo' · null
  const porOp = () => (SISTEMA.criacao && SISTEMA.criacao.porOpcao) || {};
  function escolhaDe(chave) {
    const [eid, bid] = String(chave || '').split(':'), e = cfg().etapas.find((x) => x.id === eid);
    return (e && e.blocos.find((x) => x.id === bid && x.tipo === 'escolha')) || null;
  }
  const pagsDe = (r) => Array.from({ length: Math.max(1, (r.ate || r.pag) - r.pag + 1) }, (_, i) => r.pag + i);
  // o que a tabela tem pra opção marcada: { itens, niveis, perda } · 'lendo' · 'falta' · null (sem livro, sem a coluna)
  function colunaDe(b) {
    const L = livroEscolhido(), op = est.ex[b.escolha];
    if (!L || !b.livro || !op) return null;
    for (const p of pagsDe(b.livro)) {
      const g = grades[`${L}:${p}`];
      if (g === undefined) return 'falta';
      if (g === 'lendo') return 'lendo';
      if (g && g[op]) return g[op];
    }
    return null;
  }
  async function lerGrades(b) {
    const L = livroEscolhido(), es = escolhaDe(b.escolha);
    if (!L || !b.livro || !es || !window.__livroItensPag || typeof gradeDaPagina !== 'function') return;
    const nomes = es.opcoes.map((o) => opcao(o).txt), pags = pagsDe(b.livro).filter((p) => grades[`${L}:${p}`] === undefined);
    if (!pags.length) return;
    pags.forEach((p) => { grades[`${L}:${p}`] = 'lendo'; });
    await Promise.all(pags.map(async (p) => {
      try { grades[`${L}:${p}`] = gradeDaPagina(await window.__livroItensPag(L, await paginaNoPdf(L, p)), nomes, porOp().seguir); } catch { grades[`${L}:${p}`] = null; }
    }));
    if (raiz && !raiz.hidden && !est.editando) pintarMantendo();
  }
  // o bloco de pontos que a coluna vira (perícias do Papel, no Edgerunners)
  function pontosDaColuna(b, col) {
    const P = porOp(), vistos = new Set();
    const itens = (col.itens.length ? col.itens : col.niveis.map((x) => x.nome)).map((nome) => {
      const campo = P.pericia ? P.pericia(nome) : null;
      if (!campo || vistos.has(campo)) return null;
      vistos.add(campo);
      return { campo, nome: nome.replace(/\s*\(x\d\)\s*/i, '').trim(), custo: P.custo ? P.custo(campo) : (/\(x2\)/i.test(nome) ? 2 : 1), min: null };
    }).filter(Boolean);
    return { ...b, tipo: 'pontos', modo: 'definir', itens };
  }
  // os itens com o "ou" resolvido (o que a pessoa marcou); null onde falta marcar
  const partesOu = (t) => t.split(/\s+ou\s+/i).map((x) => x.trim()).filter(Boolean);
  const itensMarcados = (k, col) => col.itens.map((t, i) => { const ps = partesOu(t); if (ps.length < 2) return t; const m = est.ex[`${k}#${i}`]; return m == null ? null : ps[m]; });
  function cartaoPorOpcao(e, b, k, sorteaveis) {
    const nome = b.nome || 'Tabela do livro', es = escolhaDe(b.escolha), op = est.ex[b.escolha];
    const caixa = (...kids) => h('section', { class: 'sk-cria-grupo sk-cria-porop' }, h('div', { class: 'sk-cria-gtopo' }, h('h4', { text: nome })), ...kids);
    const aviso = (t) => caixa(h('p', { class: 'sk-cria-txt', text: t }));
    if (!es) return mestreAqui() ? aviso('Falta dizer no Configurar de qual escolha é esta tabela.') : null;
    if (!op) return aviso(`Escolha ${es.nome || 'a opção'} primeiro.`);
    if (!livroEscolhido()) return null; // o aviso de pôr o PDF fica no topo da etapa
    const col = colunaDe(b);
    if (col === 'falta') { lerGrades(b); return aviso('Lendo o livro…'); }
    if (col === 'lendo') return aviso('Lendo o livro…');
    if (!col) return aviso(`Não achei ${op} na tabela da pág. ${b.livro.pag} do livro. Preencha direto na ficha.`);
    if (b.modo === 'pontos') return cartaoPontos(e, pontosDaColuna(b, col), k, sorteaveis);
    if (b.modo === 'niveis') {
      const P = porOp();
      return caixa(h('ul', { class: 'sk-cria-kit' }, col.niveis.map((x) => {
        const campo = P.pericia ? P.pericia(x.nome) : null;
        return h('li', { class: campo ? null : 'fora' }, h('span', { text: x.nome }), h('b', { text: String(x.nivel) }), campo ? null : h('small', { text: 'não tem na ficha' }));
      })), h('p', { class: 'sk-cria-mais-ficha', text: 'Vai pra ficha com esses níveis.' }));
    }
    // itens: o que tem "ou" vira escolha (sortear escolhe ao acaso); o resto já vem com a opção
    const fixos = [];
    const linhas = col.itens.map((t, i) => {
      const ps = partesOu(t);
      if (ps.length < 2) { fixos.push(h('li', null, h('span', { text: t }))); return null; }
      const ch = `${k}#${i}`, m = est.ex[ch];
      sorteaveis.push({ sortear: () => D.d(ps.length) - 1, aplicar: (v) => { est.ex[ch] = v; } });
      return h('li', { class: 'escolha' + (m == null ? ' falta' : '') }, h('div', { class: 'sk-cria-opcs', role: 'radiogroup', 'aria-label': `${nome}: ${ps.join(' ou ')}` },
        ps.map((p, j) => h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc' + (m === j ? ' on' : ''), 'aria-checked': String(m === j), 'aria-label': p,
          onclick: () => { est.ex[ch] = m === j ? null : j; repintarFoco('.sk-cria-opc'); } }, p))));
    });
    const sec = caixa(h('ul', { class: 'sk-cria-kit' }, linhas.filter(Boolean), fixos));
    // juntarKits junta as tabelas de itens da etapa: as escolhas em cima, o que já vem num grupo fechado
    sec.__kit = { nome, escolhas: linhas.filter(Boolean), fixos,
      perda: col.perda ? h('p', { class: 'sk-cria-mais-ficha', text: `Perda de Humanidade: ${col.perda.hum} (EMP −${col.perda.emp}).` }) : null };
    return sec;
  }
  // as tabelas de itens de uma etapa (armas, equipamento, cyberware do Papel): as escolhas de todas juntas em cima e o
  // que já vem sem escolher num grupo só, fechado até a pessoa abrir (fica aberto entre um toque e outro)
  let ganhosAbertos = false;
  function juntarKits(partes) {
    const kits = partes.filter((x) => x && x.__kit);
    if (!kits.length) return partes;
    const sub = (t) => h('h5', { class: 'sk-cria-sub', text: t });
    const comEsc = kits.filter((x) => x.__kit.escolhas.length);
    const esc = comEsc.length ? h('section', { class: 'sk-cria-grupo sk-cria-porop' }, h('div', { class: 'sk-cria-gtopo' }, h('h4', { text: 'Suas escolhas' })),
      comEsc.map((x) => [comEsc.length > 1 ? sub(x.__kit.nome) : null, h('ul', { class: 'sk-cria-kit' }, x.__kit.escolhas)])) : null;
    const comFixo = kits.filter((x) => x.__kit.fixos.length || x.__kit.perda);
    let ganhos = null;
    if (comFixo.length) {
      ganhos = h('details', { class: 'sk-cria-grupo sk-cria-porop sk-cria-ganhos' }, h('summary', null, h('h4', { text: 'O que já vem com o Papel' })),
        comFixo.map((x) => [sub(x.__kit.nome), x.__kit.fixos.length ? h('ul', { class: 'sk-cria-kit' }, x.__kit.fixos) : null, x.__kit.perda]));
      ganhos.open = ganhosAbertos;
      ganhos.addEventListener('toggle', () => { ganhosAbertos = ganhos.open; });
    }
    const i = partes.indexOf(kits[0]);
    const out = partes.filter((x) => !kits.includes(x));
    out.splice(i, 0, esc, ganhos);
    return out;
  }

  // o que uma etapa manda pra ficha: [{ campo, nome, v, soma }]
  function valoresEtapa(e) {
    const out = [];
    for (const b of blocosValendo(e)) {
      const k = chaveBl(e, b);
      if (b.tipo === 'roleta') {
        const ref = refDe(e, b), ls = linhasDe(e, b), i = est.lpN[k];
        // tabela de atributos à mão ("Outros números", ou sem a tabela): um valor por campo
        if (ref && ref.campos && (i === -1 || !ls.length)) {
          const v = est.ex[`${k}#n`] || {};
          for (const c of ref.campos) if (String(v[c] == null ? '' : v[c]).trim()) out.push({ campo: c, nome: '', v: String(v[c]).trim() });
          continue;
        }
        out.push({ campo: b.campo, nome: b.nome, v: est.lp[k] });
        const l = i != null && i >= 0 && ls[i];
        if (l) for (const [c, v] of opcao(l.txt).extras) { const kk = acharCampo(c); if (kk) out.push({ campo: kk, nome: '', v }); }
      }
      else if (b.tipo === 'livre') out.push({ campo: b.campo, nome: b.nome, v: est.ex[k] });
      else if (b.tipo === 'escolha') {
        out.push({ campo: b.campo, nome: b.nome, v: est.ex[k] });
        const o = est.ex[k] && b.opcoes.map(opcao).find((x) => x.txt === est.ex[k]);
        if (o) for (const [c, v] of o.extras) { const kk = acharCampo(c); if (kk) out.push({ campo: kk, nome: '', v }); }
      } else if (b.tipo === 'porOpcao') {
        const col = colunaDe(b);
        if (!col || typeof col !== 'object') continue;
        const P = porOp();
        if (b.modo === 'pontos') {
          const vb = pontosDaColuna(b, col), val = ptsVal(e, vb);
          for (const it of vb.itens) out.push({ campo: it.campo, nome: it.nome, v: val(it) || '', vazio: true });
        } else if (b.modo === 'niveis') {
          for (const x of col.niveis) { const c = P.pericia ? P.pericia(x.nome) : null; if (c) out.push({ campo: c, nome: x.nome, v: x.nivel }); }
        } else if (P.itens) out.push(...P.itens(b.destino, itensMarcados(chaveBl(e, b), col).filter(Boolean), col.perda));
      } else if (b.tipo === 'pontos') {
        const val = ptsVal(e, b);
        // "o valor vai pro campo": zero apaga o campo (como no papel: perícia sem nível fica em branco)
        for (const it of b.itens) if (it.campo && !(b.modo === 'somar' && !val(it))) out.push({ campo: it.campo, nome: it.nome || rotuloCampo(it.campo), v: val(it) || '', soma: b.modo === 'somar', vazio: b.modo !== 'somar' });
      } else if (b.tipo === 'valor') out.push({ campo: b.campo, nome: '', v: b.valor, soma: b.modo === 'somar' });
    }
    return out.filter((x) => x.campo && (x.vazio || String(x.v == null ? '' : x.v).trim() !== ''));
  }
  function avisosEtapas() {
    const out = [];
    for (const e of etapasValendo()) for (const b of blocosValendo(e)) {
      const n = numDo(e.id);
      if (b.tipo === 'pontos' && b.itens.some((it) => it.campo)) {
        const sobra = b.total - ptsUsados(e, b);
        if (sobra > 0) out.push(`${sobra === 1 ? 'Sobrou 1 ponto' : `Sobraram ${sobra} pontos`} em ${b.nome || e.nome || 'pontos'} (passo ${n}).`);
      } else if (b.tipo === 'escolha' && b.opcoes.length && !est.ex[chaveBl(e, b)]) out.push(`Falta escolher: ${b.nome || 'escolha'} (passo ${n}).`);
      else if (b.tipo === 'porOpcao') {
        const col = colunaDe(b);
        if (!col || typeof col !== 'object') continue;
        if (b.modo === 'pontos') {
          const vb = pontosDaColuna(b, col), sobra = vb.total - ptsUsados(e, vb);
          if (sobra > 0) out.push(`${sobra === 1 ? 'Sobrou 1 ponto' : `Sobraram ${sobra} pontos`} em ${b.nome || e.nome || 'pontos'} (passo ${n}).`);
        } else if (b.modo === 'itens') {
          const faltam = itensMarcados(chaveBl(e, b), col).filter((x) => x === null).length;
          if (faltam) out.push(`Falta marcar ${faltam === 1 ? '1 opção' : `${faltam} opções`} em ${b.nome || 'itens'} (passo ${n}).`);
        }
      }
    }
    return out;
  }

  // ---------- Pronto ----------
  function passoPronto() {
    const avisos = avisosEtapas(), curto = (x) => (x.length > 60 ? x.slice(0, 58) + '…' : x);
    const resumo = etapasValendo().flatMap((e) => {
      const v = valoresEtapa(e);
      const cheios = v.filter((x) => String(x.v).trim() !== '');
      return [h('dt', { text: e.nome || 'Etapa' }), h('dd', { text: cheios.length ? cheios.map((x) => `${x.nome || rotuloCampo(x.campo)}: ${x.soma ? '+' : ''}${curto(String(x.v))}`).join(' · ') : 'nada pra ficha' })];
    });
    return [...titulo('Pronto', 'Confira e preencha a ficha. Depois dá pra mexer em tudo direto nela.'),
      avisos.length ? h('ul', { class: 'sk-cria-avisos' }, avisos.map((a) => h('li', { text: a }))) : null,
      h('dl', { class: 'sk-cria-resumo' }, resumo)];
  }

  // ---------- preencher a ficha ----------
  // troca; junta (campo com + no fim, Fluxo de Vida e Notas) com os outros blocos do mesmo campo; ou soma (números,
  // sobre o que já está na ficha quando a criação não pôs nada no campo). Devolve os campos mexidos.
  function dadosEtapas(o) {
    const mexeu = new Set();
    let ficha = null;
    const numero = (x) => /^\s*-?\d+([.,]\d+)?\s*$/.test(String(x));
    const n = (t) => parseFloat(String(t || 0).replace(',', '.'));
    for (const e of etapasValendo()) for (const x of valoresEtapa(e)) {
      const junta = x.campo.endsWith('+'), k = semMais(x.campo), lista = k === 'FLUXO DE VIDA' || k === 'NOTAS';
      const v = String(x.v).trim(), txt = lista && x.nome ? `${x.nome}: ${v}` : v;
      let antes = o[k];
      if (antes == null && x.soma) { ficha = ficha || collect(); antes = ficha[k]; }
      antes = String(antes == null ? '' : antes).trim();
      if (x.soma && numero(v) && (!antes || numero(antes))) o[k] = String(Math.round((n(antes) + n(v)) * 100) / 100);
      else if ((x.soma || junta || lista) && antes) o[k] = antes + (lista ? '\n' : ' · ') + txt;
      else o[k] = txt;
      mexeu.add(k);
    }
    return mexeu;
  }
  function dados() {
    const o = {}, mexeu = dadosEtapas(o), regras = SISTEMA.criacao;
    // as contas do sistema que a ficha não faz sozinha (ex.: Pontos de Vida a partir do BODY no Cyberpunk RED)
    if (regras && regras.depois && mexeu.size) regras.depois(o, mexeu, collect);
    for (const k of Object.keys(o)) if (k.startsWith('__')) delete o[k]; // contas do sistema (ex.: a Humanidade perdida)
    return o;
  }
  async function aplicar() {
    const novos = dados(), atual = collect();
    if (!Object.keys(novos).length) { avisar('Nada pra preencher ainda: as etapas não mandaram nenhum valor pra ficha.'); return; }
    const troca = Object.keys(novos).some((k) => String(atual[k] == null ? '' : atual[k]).trim() !== '' && String(atual[k]) !== novos[k]);
    if (troca && !(await confirmar('A ficha já tem coisas preenchidas. Trocar pelos valores da criação?', 'Preencher'))) return;
    window.__fichaAplicar({ ...atual, ...novos }, Object.keys(novos));
    save();
    fechar();
    zerar();
    showPage(0);
    status.textContent = 'Ficha preenchida pela Criação rápida';
  }

  // ---------- a página do livro aqui dentro ----------
  // o número impresso no rodapé quase nunca é o número da página no PDF (capa, sumário…): procura perto a página
  // que começa ou termina com o número impresso e guarda o achado
  const achadas = {};
  // a página do PDF com o número impresso n: o deslocamento (PDF − impresso) que mais aparece nas páginas em volta,
  // pelo número no começo ou no fim do texto da página ("Página 54" no fim é chamada pra outra página: não conta).
  // Sem nenhum número por perto, a página n mesmo.
  const textos = {};
  async function paginaNoPdf(b, n) {
    const L = LIVROS[b], memo = (achadas[b] = achadas[b] || {});
    if (memo[n]) return memo[n];
    if (!L || !L.local || !window.__livroTextoPag) return n;
    const tx = (textos[b] = textos[b] || {});
    const ler = async (i) => (tx[i] = tx[i] || window.__livroTextoPag(b, i).then((t) => t.split(' ')));
    try {
      const votos = new Map();
      const de = Math.max(1, n - 6), ate = Math.min(L.paginas || n + 20, n + 20);
      await Promise.all(Array.from({ length: ate - de + 1 }, (_, k) => de + k).map(async (i) => {
        const t = await ler(i), num = (x) => (/^\d{1,4}$/.test(x || '') ? +x : null);
        const ini = num(t[0]), fim = /^p?á?gina$/i.test(t[t.length - 2] || '') || /^ágina$/i.test(t[t.length - 2] || '') ? null : num(t[t.length - 1]);
        for (const v of new Set([ini, fim])) if (v != null && Math.abs(v - n) <= 20 && i - v >= -5 && i - v <= 40) votos.set(i - v, (votos.get(i - v) || 0) + 1 / (1 + Math.abs(v - n) / 4));
      }));
      let off = null, melhor = 0;
      for (const [o, p] of votos) if (p > melhor) { melhor = p; off = o; }
      const i = off == null ? n : n + off;
      return (memo[n] = i >= 1 && (!L.paginas || i <= L.paginas) ? i : n);
    } catch { return n; }
  }
  // só os livros com o PDF no aparelho; o padrão é o maior que o sistema conhece (o livro básico, quase sempre)
  const livrosComPdf = () => Object.keys(LIVROS).filter((id) => LIVROS[id].local);
  function livroEscolhido() {
    const ids = livrosComPdf();
    if (!ids.length) return null;
    let b = null;
    try { b = localStorage.getItem('sk-cria-livro'); } catch { /* ok */ }
    if (b && ids.includes(b)) return b;
    const doSistema = ids.filter((id) => SISTEMA.livros && SISTEMA.livros[id]), pag = (id) => LIVROS[id].paginas || 0;
    return (doSistema.length ? doSistema : ids).slice().sort((x, y) => pag(y) - pag(x))[0];
  }
  function verPagina(n, bt) {
    if (!livroBox) return;
    corpo.querySelectorAll('.sk-cria-ref.on').forEach((x) => x.classList.remove('on'));
    if (bt) bt.classList.add('on');
    visor(livroBox, n);
  }
  // a página n (impressa) do livro escolhido dentro de box, com troca de livro, anterior/próxima e "Abrir no leitor"
  async function visor(box, n) {
    const b = livroEscolhido();
    if (!b) {
      box.replaceChildren(h('p', { class: 'sk-cria-sem', text: `Pra ver a página ${n} aqui, adicione o PDF do livro na página 6 · Livros da ficha. O arquivo fica só no seu aparelho.` }));
      return;
    }
    const ids = livrosComPdf();
    const sel = ids.length > 1 ? h('select', { class: 'sk-cria-sel', 'aria-label': 'Livro' }, ids.map((id) => h('option', { value: id, selected: id === b || null, text: LIVROS[id].nome }))) : h('b', { text: LIVROS[b].nome });
    if (ids.length > 1) sel.addEventListener('change', () => { try { localStorage.setItem('sk-cria-livro', sel.value); } catch { /* ok */ } visor(box, n); });
    const img = h('img', { class: 'sk-cria-pag', alt: `Página ${n} do livro` });
    const info = h('span', { class: 'sk-cria-pinfo', text: 'Procurando a página…' });
    let atual = n;
    const mostrar = (p) => { atual = Math.max(1, Math.min(LIVROS[b].paginas || p, p)); info.textContent = `pág. ${atual} do PDF`; setLivroSrc(img, b, atual); };
    const ant = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': 'Página anterior', onclick: () => mostrar(atual - 1) }, icone('anterior'));
    const prox = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': 'Próxima página', onclick: () => mostrar(atual + 1) }, icone('proximo'));
    const leitor = h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: () => { if (!window.__livroAbrir) return; fechar(true); window.__livroAbrir(b, atual); } }, icone('livro'), h('span', { text: 'Abrir no leitor' }));
    box.replaceChildren(h('div', { class: 'sk-cria-lbar' }, sel, ant, info, prox, leitor), img);
    mostrar(await paginaNoPdf(b, n));
  }

  // ---------- menu ----------
  $('#btn-criar').addEventListener('click', () => abrir());
  // uma tabela do livro (página impressa e qual tabela dela), lida do PDF da pessoa; null sem o livro ou se não achou.
  // A Comunidade usa pras lesões críticas no Dano.
  async function tabelaDoLivro(pag, tab = 0) {
    if (!livroEscolhido()) return null;
    await lerDoLivro([{ pag }]);
    for (let i = 0; i < 150 && tabelaDe({ pag, tab }) === 'lendo'; i++) await new Promise((ok) => setTimeout(ok, 100)); // outro pedido lendo a mesma página
    const t = tabelaDe({ pag, tab });
    return t && typeof t === 'object' ? t : null;
  }
  window.__criacaoRapida = { abrir, fechar, pintar, estado: () => est, paginaNoPdf, livroEscolhido, dados, tabelaDoLivro };
})();
/* ================= impressão: materializa todas as páginas ================= */
// as cores da caneta das anotações são claras (o terminal é escuro): no papel, escurecem até dar pra ler no branco
function corNoPapel(cor) {
  let c = (cor.match(/^rgba?\(([^)]+)\)/) || [, ''])[1].split(/[\s,/]+/).slice(0, 3).map(Number);
  if (c.length < 3 || c.some(Number.isNaN)) return cor;
  const luz = () => { const [r, g, b] = c.map((n) => { n /= 255; return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  while (1.05 / (luz() + 0.05) < 4.5) c = c.map((n) => n * 0.92);
  return `rgb(${c.map(Math.round).join(', ')})`;
}
function buildPrintPages() {
  const root = el('div'); root.id = 'print-root';
  const notes = window.__notesPages ? window.__notesPages() : [];
  const boards = window.__boardPages ? window.__boardPages() : [];

  notes.forEach((pg, i) => {
    const sc = el('div', 'scaler print-pg');
    const sheet = el('section', 'sheet p4');
    const cab = el('div', 'phead'); cab.textContent = (notes.length > 1 ? `Anotações (${i + 1}/${notes.length})` : 'Anotações') + (pg.title ? ` — ${pg.title}` : '');
    sheet.append(cab);
    const pad2 = el('div', 'notepad');
    const ed = el('div', 'npedit');
    ed.innerHTML = limparHtml(pg.html);
    ed.querySelectorAll('[style]').forEach((e) => { if (e.style.color) e.style.color = corNoPapel(e.style.color); });
    pad2.append(ed);
    for (const im of (pg.imgs || [])) {
      const w = el('div', 'bimg');
      const img = el('img'); img.src = im.src; img.alt = '';
      w.append(img);
      w.style.left = `${im.x}px`; w.style.top = `${im.y}px`; w.style.width = `${im.w}px`;
      pad2.append(w);
    }
    sheet.append(pad2); sc.append(sheet); root.append(sc);
  });

  boards.forEach((pg, i) => {
    const sc = el('div', 'scaler print-pg');
    const sheet = el('section', 'sheet p5');
    sheet.append(el('div', 'phead', (boards.length > 1 ? `Quadro Livre (${i + 1}/${boards.length})` : 'Quadro Livre') + (pg.title ? ` — ${pg.title}` : '')));
    // a folha tem 1860 × 840; o quadro que cresce (mundo) entra inteiro, reduzido pra caber; as páginas de antes
    // (quadro nunca aberto) têm esse tamanho mesmo
    const bd = el('div', 'board');
    bd.dataset.fundo = pg.fundo || 'branco';
    bd.style.cssText = 'flex:none;width:1860px;height:840px;-webkit-print-color-adjust:exact;print-color-adjust:exact';
    let alvo = bd;
    if (pg.mundo) {
      alvo = el('div');
      alvo.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0';
      bd.append(alvo);
      for (const [k, src] of Object.entries(pg.tiles || {})) {
        const [cx, cy] = k.split(',').map(Number), im = el('img');
        im.src = src; im.alt = '';
        im.style.cssText = `position:absolute;left:${cx * pg.T}px;top:${cy * pg.T}px;width:${pg.T}px;height:${pg.T}px`;
        alvo.append(im);
      }
    }
    if (pg.draw) {
      const im = el('img'); im.src = pg.draw; im.alt = '';
      im.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
      bd.append(im);
    }
    const centros = {};
    for (const it of (pg.items || [])) {
      const w = el('div', it.t === 'txt' ? `bimg btxt${it.nota ? ' nota' : ''}` : it.t === 'ping' ? 'bimg bping' : 'bimg');
      if (it.t === 'txt') {
        const ed2 = el('div', 'bedit');
        ed2.innerText = it.text || '';
        if (it.color && !it.nota) ed2.style.color = it.color;
        w.append(ed2);
      } else if (it.t === 'ping') {
        w.innerHTML = `<i class="qd-ping-alvo"></i><b>PING ${String(it.n || '').replace(/[^\w-]/g, '')}</b>`;
      } else {
        const img = el('img'); img.src = it.src; img.alt = '';
        w.append(img);
      }
      w.style.left = `${it.x}px`; w.style.top = `${it.y}px`;
      if (it.w && it.t !== 'ping') w.style.width = `${it.w}px`;
      alvo.append(w);
      if (it.id) centros[it.id] = w;
    }
    // o mundo: mede o que tem (pedaços e coisas) e reduz pra caber na folha
    if (pg.mundo) {
      requestAnimationFrame(() => {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const w of alvo.children) { if (!(w instanceof HTMLElement)) continue; x0 = Math.min(x0, w.offsetLeft); y0 = Math.min(y0, w.offsetTop); x1 = Math.max(x1, w.offsetLeft + w.offsetWidth); y1 = Math.max(y1, w.offsetTop + w.offsetHeight); }
        if (x0 === Infinity) return;
        const m = 20, e = Math.min(1, (1860 - 2 * m) / (x1 - x0), (840 - 2 * m) / (y1 - y0));
        alvo.style.transform = `translate(${m - x0 * e}px,${m - y0 * e}px) scale(${e})`;
      });
    }
    // os links, como linhas retas entre os centros (medidos depois de as coisas entrarem na página)
    if ((pg.links || []).length) {
      const NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg');
      sv.setAttribute('viewBox', '0 0 1860 840');
      sv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible';
      if (pg.mundo) { sv.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:1px;pointer-events:none;overflow:visible'; sv.removeAttribute('viewBox'); }
      alvo.prepend(sv);
      requestAnimationFrame(() => {
        const c = (w) => ({ x: w.offsetLeft + w.offsetWidth / 2, y: w.offsetTop + w.offsetHeight / 2 });
        for (const l of pg.links) {
          const a = centros[l.a], b = centros[l.b];
          if (!a || !b) continue;
          const p = c(a), q = c(b), ln = document.createElementNS(NS, 'line');
          ln.setAttribute('x1', p.x); ln.setAttribute('y1', p.y); ln.setAttribute('x2', q.x); ln.setAttribute('y2', q.y);
          ln.setAttribute('stroke', '#4de1ff'); ln.setAttribute('stroke-width', '3'); ln.setAttribute('stroke-dasharray', '14 9');
          sv.append(ln);
        }
      });
    }
    sheet.append(bd); sc.append(sheet); root.append(sc);
  });

  document.body.append(root);
  document.body.classList.add('pm');
}

window.addEventListener('beforeprint', () => { if (!$('#print-root')) buildPrintPages(); });
window.addEventListener('afterprint', () => { $('#print-root')?.remove(); document.body.classList.remove('pm'); });

// PWA


