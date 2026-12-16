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
/* ================= sistemas de RPG =================
   O Sketcher roda um sistema por vez, escolhido antes de a página carregar (ver cabeca/sistema.js) e
   anotado em <html data-sistema="…">. Trocar de sistema recarrega a página: cada um começa limpo.
   Cada sistema diz o nome e uma prévia bem curta (o bloco dele na tela de escolha, com o visual em .sk-rpg-<id>), os nomes das páginas da
   ficha (até 3: são as abas 1–3; Anotações, História e Livros vêm depois, iguais pra todos) e quais
   ferramentas da Comunidade valem pra ele. O conteúdo próprio (páginas, campos, regras) mora em
   src/sistemas/<id>/, e a ficha se registra com registrarFicha (ver nucleo/ficha.js). */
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
const FIELDMAP = {"0":[{"k":"NOME","t":"t","r":[35.0,315.0,365.0,30.0],"c":0,"f":18,"lab":"NOME"},{"k":"PAPEL","t":"t","r":[35.0,365.0,365.0,30.0],"c":0,"f":18,"lab":"PAPEL"},{"k":"HABILIDADE DO PAPEL","t":"t","r":[35.0,415.0,280.0,30.0],"c":0,"f":18,"lab":"HABILIDADE DO PAPEL"},{"k":"NIVEL","t":"n","r":[320.0,415.0,80.0,30.0],"c":1,"f":18,"lab":"Nível"},{"k":"NOTAS","t":"a","r":[35.0,465.0,365.0,260.0],"c":0,"f":17,"lab":"NOTAS"},{"k":"HUMANIDADE","t":"n","r":[35.0,760.0,180.0,70.0],"c":1,"f":36,"lab":"HUMANIDADE"},{"k":"HUMANIDADE TOTAL","t":"n","r":[220.0,760.0,180.0,70.0],"c":1,"f":36,"lab":"Humanidade (de)"},{"k":"PONTOS DE VIDA","t":"n","r":[35.0,865.0,120.0,35.0],"c":1,"f":22,"lab":"PONTOS DE VIDA"},{"k":"PONTOS DE VIDA 1","t":"n","r":[160.0,865.0,115.0,35.0],"c":1,"f":22,"lab":"Pontos de Vida (de)"},{"k":"GRAVEMENTE FERIDO","t":"n","r":[35.0,920.0,240.0,35.0],"c":1,"f":22,"lab":"GRAVEMENTE FERIDO"},{"k":"RESISTÊNCIA A MORTE","t":"n","r":[35.0,1010.0,240.0,35.0],"c":1,"f":22,"lab":"RESISTÊNCIA A MORTE"},{"k":"LESÕES CRÍTICAS","t":"a","r":[280.0,865.0,240.0,85.0],"c":1,"f":15,"lab":"LESÕES CRÍTICAS"},{"k":"VÍCIOS","t":"a","r":[280.0,970.0,240.0,75.0],"c":1,"f":15,"lab":"VÍCIOS"},{"k":"INT","t":"n","r":[420.0,55.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"INT"},{"k":"REF","t":"n","r":[420.0,135.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"REF"},{"k":"DES","t":"n","r":[420.0,215.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"DES"},{"k":"TEC","t":"n","r":[420.0,295.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"TEC"},{"k":"COOL","t":"n","r":[420.0,375.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"CAR"},{"k":"FVO","t":"n","r":[420.0,455.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"VON"},{"k":"SOR","t":"n","r":[420.0,535.0,55.0,55.0],"c":1,"stat":1,"f":36,"lab":"SOR"},{"k":"SOR TOTAL","t":"n","r":[480.0,550.0,40.0,40.0],"c":1,"f":26,"lab":"SOR (de)"},{"k":"MOV","t":"n","r":[420.0,615.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"MOV"},{"k":"TCO","t":"n","r":[420.0,695.0,100.0,55.0],"c":1,"stat":1,"f":36,"lab":"BODY"},{"k":"EMP","t":"n","r":[420.0,775.0,55.0,55.0],"c":1,"stat":1,"f":36,"lab":"EMP"},{"k":"EMP TOTAL","t":"n","r":[480.0,790.0,40.0,40.0],"c":1,"f":26,"lab":"EMP (de)"},{"k":"ARMADURA 1","t":"t","r":[540.0,900.0,270.0,25.0],"c":0,"f":16,"lab":"ARMADURA 1"},{"k":"ARMADURA 2","t":"t","r":[540.0,930.0,270.0,25.0],"c":0,"f":16,"lab":"ARMADURA 2"},{"k":"ARMADURA 3","t":"t","r":[540.0,960.0,270.0,25.0],"c":0,"f":16,"lab":"ARMADURA 3"},{"k":"PB 1","t":"t","r":[815.0,900.0,80.0,25.0],"c":1,"f":16,"lab":"PB 1"},{"k":"PB 2","t":"t","r":[815.0,930.0,80.0,25.0],"c":1,"f":16,"lab":"PB 2"},{"k":"PB 3","t":"t","r":[815.0,960.0,80.0,25.0],"c":1,"f":16,"lab":"PB 3"},{"k":"PENALIDADE 1","t":"t","r":[900.0,900.0,95.0,25.0],"c":1,"f":16,"lab":"PENALIDADE 1"},{"k":"PENALIDADE 2","t":"t","r":[900.0,930.0,95.0,25.0],"c":1,"f":16,"lab":"PENALIDADE 2"},{"k":"PENALIDADE 3","t":"t","r":[900.0,960.0,95.0,25.0],"c":1,"f":16,"lab":"PENALIDADE 3"},{"k":"ARMA 1","t":"t","r":[1000.0,870.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 1"},{"k":"ARMA 2","t":"t","r":[1000.0,900.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 2"},{"k":"ARMA 3","t":"t","r":[1000.0,930.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 3"},{"k":"ARMA 4","t":"t","r":[1000.0,960.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 4"},{"k":"ARMA 5","t":"t","r":[1000.0,990.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 5"},{"k":"DANO 1","t":"t","r":[1260.0,870.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 1"},{"k":"DANO 2","t":"t","r":[1260.0,900.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 2"},{"k":"DANO 3","t":"t","r":[1260.0,930.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 3"},{"k":"DANO 4","t":"t","r":[1260.0,960.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 4"},{"k":"DANO 5","t":"t","r":[1260.0,990.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 5"},{"k":"MUNIÇÃO 1","t":"t","r":[1350.0,870.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 1"},{"k":"MUNIÇÃO 2","t":"t","r":[1350.0,900.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 2"},{"k":"MUNIÇÃO 3","t":"t","r":[1350.0,930.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 3"},{"k":"MUNIÇÃO 4","t":"t","r":[1350.0,960.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 4"},{"k":"MUNIÇÃO 5","t":"t","r":[1350.0,990.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 5"},{"k":"CDT 1","t":"t","r":[1455.0,870.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 1"},{"k":"CDT 2","t":"t","r":[1455.0,900.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 2"},{"k":"CDT 3","t":"t","r":[1455.0,930.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 3"},{"k":"CDT 4","t":"t","r":[1455.0,960.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 4"},{"k":"CDT 5","t":"t","r":[1455.0,990.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 5"},{"k":"NOTAS 1","t":"t","r":[1535.0,870.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 1"},{"k":"NOTAS 2","t":"t","r":[1535.0,900.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 2"},{"k":"NOTAS 3","t":"t","r":[1535.0,930.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 3"},{"k":"NOTAS 4","t":"t","r":[1535.0,960.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 4"},{"k":"NOTAS 5","t":"t","r":[1535.0,990.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 5"},{"k":"NVL 1 ATENÇÃO","t":"n","nvl":1,"s":"FVO","pdf":"NVL 1","r":[800.5,62.3,54.8,22.2],"c":1,"f":15,"lab":"NVL 1 ATENÇÃO"},{"k":"","t":"atr","s":"FVO","r":[860.3,62.3,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 1 ATENÇÃO","r":[920.2,62.3,54.8,22.2],"f":15},{"k":"NVL 2 ATENÇÃO","t":"n","nvl":1,"s":"INT","pdf":"NVL 2","r":[800.5,89.6,54.8,22.1],"c":1,"f":15,"lab":"NVL 2 ATENÇÃO"},{"k":"","t":"atr","s":"INT","r":[860.3,89.6,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 2 ATENÇÃO","r":[920.2,89.6,54.8,22.1],"f":15},{"k":"NVL 3 ATENÇÃO","t":"n","nvl":1,"s":"INT","pdf":"NVL 3","r":[800.5,116.8,54.8,22.1],"c":1,"f":15,"lab":"NVL 3 ATENÇÃO"},{"k":"","t":"atr","s":"INT","r":[860.3,116.8,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 3 ATENÇÃO","r":[920.2,116.8,54.8,22.1],"f":15},{"k":"NVL 4 ATENÇÃO","t":"n","nvl":1,"s":"INT","pdf":"NVL 4","r":[800.5,144.0,54.8,22.2],"c":1,"f":15,"lab":"NVL 4 ATENÇÃO"},{"k":"","t":"atr","s":"INT","r":[860.3,144.0,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 4 ATENÇÃO","r":[920.2,144.0,54.8,22.2],"f":15},{"k":"NVL 5 ATENÇÃO","t":"n","nvl":1,"s":"INT","pdf":"NVL 5","r":[800.5,171.3,54.8,22.1],"c":1,"f":15,"lab":"NVL 5 ATENÇÃO"},{"k":"","t":"atr","s":"INT","r":[860.3,171.3,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 5 ATENÇÃO","r":[920.2,171.3,54.8,22.1],"f":15},{"k":"NVL 6 CORPORAIS","t":"n","nvl":1,"s":"DES","pdf":"NVL 6","r":[800.5,225.7,54.8,22.2],"c":1,"f":15,"lab":"NVL 6 CORPORAIS"},{"k":"","t":"atr","s":"DES","r":[860.3,225.7,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 6 CORPORAIS","r":[920.2,225.7,54.8,22.2],"f":15},{"k":"NVL 7 CORPORAIS","t":"n","nvl":1,"s":"DES","pdf":"NVL 7","r":[800.5,253.0,54.8,22.1],"c":1,"f":15,"lab":"NVL 7 CORPORAIS"},{"k":"","t":"atr","s":"DES","r":[860.3,253.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 7 CORPORAIS","r":[920.2,253.0,54.8,22.1],"f":15},{"k":"NVL 8 CORPORAIS","t":"n","nvl":1,"s":"DES","pdf":"NVL 8","r":[800.5,280.2,54.8,22.1],"c":1,"f":15,"lab":"NVL 8 CORPORAIS"},{"k":"","t":"atr","s":"DES","r":[860.3,280.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 8 CORPORAIS","r":[920.2,280.2,54.8,22.1],"f":15},{"k":"NVL 9 CORPORAIS","t":"n","nvl":1,"s":"FVO","pdf":"NVL 9","r":[800.5,307.4,54.8,22.2],"c":1,"f":15,"lab":"NVL 9 CORPORAIS"},{"k":"","t":"atr","s":"FVO","r":[860.3,307.4,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 9 CORPORAIS","r":[920.2,307.4,54.8,22.2],"f":15},{"k":"NVL 10 CORPORAIS","t":"n","nvl":1,"s":"FVO","pdf":"NVL 10","r":[800.5,334.7,54.8,22.1],"c":1,"f":15,"lab":"NVL 10 CORPORAIS"},{"k":"","t":"atr","s":"FVO","r":[860.3,334.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 10 CORPORAIS","r":[920.2,334.7,54.8,22.1],"f":15},{"k":"NVL 11 CORPORAIS","t":"n","nvl":1,"s":"DES","pdf":"NVL 11","r":[800.5,361.9,54.8,22.1],"c":1,"f":15,"lab":"NVL 11 CORPORAIS"},{"k":"","t":"atr","s":"DES","r":[860.3,361.9,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 11 CORPORAIS","r":[920.2,361.9,54.8,22.1],"f":15},{"k":"NVL 12 CONDUÇÃO","t":"n","nvl":1,"s":"REF","pdf":"NVL 12","r":[800.5,416.4,54.8,22.1],"c":1,"f":15,"lab":"NVL 12 CONDUÇÃO"},{"k":"","t":"atr","s":"REF","r":[860.3,416.4,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 12 CONDUÇÃO","r":[920.2,416.4,54.8,22.1],"f":15},{"k":"NVL 13 CONDUÇÃO","t":"n","nvl":1,"s":"REF","pdf":"NVL 13","r":[800.5,443.6,54.8,22.1],"c":1,"f":15,"lab":"NVL 13 CONDUÇÃO"},{"k":"","t":"atr","s":"REF","r":[860.3,443.6,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 13 CONDUÇÃO","r":[920.2,443.6,54.8,22.1],"f":15},{"k":"NVL 14 CONDUÇÃO","t":"n","nvl":1,"s":"REF","pdf":"NVL 14","r":[800.5,470.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 14 CONDUÇÃO"},{"k":"","t":"atr","s":"REF","r":[860.3,470.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 14 CONDUÇÃO","r":[920.2,470.8,54.8,22.2],"f":15},{"k":"NVL 15 CONDUÇÃO","t":"n","nvl":1,"s":"REF","pdf":"NVL 15","r":[800.5,498.1,54.8,22.1],"c":1,"f":15,"lab":"NVL 15 CONDUÇÃO"},{"k":"","t":"atr","s":"REF","r":[860.3,498.1,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 15 CONDUÇÃO","r":[920.2,498.1,54.8,22.1],"f":15},{"k":"NVL 16 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 16","r":[800.5,552.5,54.8,22.2],"c":1,"f":15,"lab":"NVL 16 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,552.5,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 16 EDUCAÇÃO A","r":[920.2,552.5,54.8,22.2],"f":15},{"k":"NVL 17 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 17","r":[800.5,579.8,54.8,22.1],"c":1,"f":15,"lab":"NVL 17 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,579.8,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 17 EDUCAÇÃO A","r":[920.2,579.8,54.8,22.1],"f":15},{"k":"NVL 18 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 18","r":[800.5,607.0,54.8,22.1],"c":1,"f":15,"lab":"NVL 18 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,607.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 18 EDUCAÇÃO A","r":[920.2,607.0,54.8,22.1],"f":15},{"k":"NVL 19 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 19","r":[800.5,634.2,54.8,22.2],"c":1,"f":15,"lab":"NVL 19 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,634.2,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 19 EDUCAÇÃO A","r":[920.2,634.2,54.8,22.2],"f":15},{"k":"NVL 20 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 20","r":[800.5,661.5,54.8,22.1],"c":1,"f":15,"lab":"NVL 20 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,661.5,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 20 EDUCAÇÃO A","r":[920.2,661.5,54.8,22.1],"f":15},{"k":"NVL 21 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 21","r":[800.5,688.7,54.8,22.1],"c":1,"f":15,"lab":"NVL 21 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,688.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 21 EDUCAÇÃO A","r":[920.2,688.7,54.8,22.1],"f":15},{"k":"NVL 22 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 22","r":[800.5,715.9,54.8,22.2],"c":1,"f":15,"lab":"NVL 22 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,715.9,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 22 EDUCAÇÃO A","r":[920.2,715.9,54.8,22.2],"f":15},{"k":"NVL 23 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 23","r":[800.5,743.2,54.8,22.1],"c":1,"f":15,"lab":"NVL 23 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,743.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 23 EDUCAÇÃO A","r":[920.2,743.2,54.8,22.1],"f":15},{"k":"NVL 24 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 24","r":[800.5,770.6,54.8,22.2],"c":1,"f":15,"lab":"NVL 24 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,770.6,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 24 EDUCAÇÃO A","r":[920.2,770.6,54.8,22.2],"f":15},{"k":"NVL 25 EDUCAÇÃO A","t":"n","nvl":1,"s":"INT","pdf":"NVL 25","r":[800.5,797.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 25 EDUCAÇÃO A"},{"k":"","t":"atr","s":"INT","r":[860.3,797.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 25 EDUCAÇÃO A","r":[920.2,797.8,54.8,22.2],"f":15},{"k":"__img","t":"img","r":[35.0,30.9,365.0,265.1],"f":36,"lab":"__img"},{"k":"NVL SUB IDIOMA DAS RUAS","t":"n","nvl":1,"s":"INT","pdf":"NVL 26","r":[1255.5,89.6,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB IDIOMA DAS RUAS"},{"k":"","t":"atr","s":"INT","r":[1315.3,89.6,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB IDIOMA DAS RUAS","r":[1375.2,89.6,54.8,22.1],"f":15},{"k":"NVL SUB IDIOMA 1","t":"n","nvl":1,"s":"INT","pdf":"NVL 27","r":[1255.5,116.8,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB IDIOMA 1"},{"k":"","t":"atr","s":"INT","r":[1315.3,116.8,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB IDIOMA 1","r":[1375.2,116.8,54.8,22.1],"f":15},{"k":"NVL SUB IDIOMA 2","t":"n","nvl":1,"s":"INT","pdf":"NVL 28","r":[1255.5,144.0,54.8,22.2],"c":1,"f":15,"lab":"NVL SUB IDIOMA 2"},{"k":"","t":"atr","s":"INT","r":[1315.3,144.0,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL SUB IDIOMA 2","r":[1375.2,144.0,54.8,22.2],"f":15},{"k":"NVL 29 EDUCAÇÃO B","t":"n","nvl":1,"s":"INT","pdf":"NVL 29","r":[1255.5,171.3,54.8,22.1],"c":1,"f":15,"lab":"NVL 29 EDUCAÇÃO B"},{"k":"","t":"atr","s":"INT","r":[1315.3,171.3,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 29 EDUCAÇÃO B","r":[1375.2,171.3,54.8,22.1],"f":15},{"k":"NVL SUB SUA CASA","t":"n","nvl":1,"s":"INT","pdf":"NVL 30","r":[1255.5,225.7,54.8,22.2],"c":1,"f":15,"lab":"NVL SUB SUA CASA"},{"k":"","t":"atr","s":"INT","r":[1315.3,225.7,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL SUB SUA CASA","r":[1375.2,225.7,54.8,22.2],"f":15},{"k":"NVL SUB ESPECIALISTA LOCAL 1","t":"n","nvl":1,"s":"INT","pdf":"NVL 31","r":[1255.5,253.0,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB ESPECIALISTA LOCAL 1"},{"k":"","t":"atr","s":"INT","r":[1315.3,253.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB ESPECIALISTA LOCAL 1","r":[1375.2,253.0,54.8,22.1],"f":15},{"k":"NVL SUB ESPECIALISTA LOCAL 2","t":"n","nvl":1,"s":"INT","pdf":"NVL 32","r":[1255.5,280.2,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB ESPECIALISTA LOCAL 2"},{"k":"","t":"atr","s":"INT","r":[1315.3,280.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB ESPECIALISTA LOCAL 2","r":[1375.2,280.2,54.8,22.1],"f":15},{"k":"NVL SUB CIÊNCIA 1","t":"n","nvl":1,"s":"INT","pdf":"NVL 33","r":[1255.5,334.7,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB CIÊNCIA 1"},{"k":"","t":"atr","s":"INT","r":[1315.3,334.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB CIÊNCIA 1","r":[1375.2,334.7,54.8,22.1],"f":15},{"k":"NVL SUB CIÊNCIA 2","t":"n","nvl":1,"s":"INT","pdf":"NVL 34","r":[1255.5,361.9,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB CIÊNCIA 2"},{"k":"","t":"atr","s":"INT","r":[1315.3,361.9,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB CIÊNCIA 2","r":[1375.2,361.9,54.8,22.1],"f":15},{"k":"NVL 35 EDUCAÇÃO B","t":"n","nvl":1,"s":"INT","pdf":"NVL 35","r":[1255.5,389.1,54.8,22.2],"c":1,"f":15,"lab":"NVL 35 EDUCAÇÃO B"},{"k":"","t":"atr","s":"INT","r":[1315.3,389.1,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 35 EDUCAÇÃO B","r":[1375.2,389.1,54.8,22.2],"f":15},{"k":"NVL 36 EDUCAÇÃO B","t":"n","nvl":1,"s":"INT","pdf":"NVL 36","r":[1255.5,416.4,54.8,22.1],"c":1,"f":15,"lab":"NVL 36 EDUCAÇÃO B"},{"k":"","t":"atr","s":"INT","r":[1315.3,416.4,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 36 EDUCAÇÃO B","r":[1375.2,416.4,54.8,22.1],"f":15},{"k":"NVL 37 LUTA","t":"n","nvl":1,"s":"DES","pdf":"NVL 37","r":[1255.5,470.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 37 LUTA"},{"k":"","t":"atr","s":"DES","r":[1315.3,470.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 37 LUTA","r":[1375.2,470.8,54.8,22.2],"f":15},{"k":"NVL 38 LUTA","t":"n","nvl":1,"s":"DES","pdf":"NVL 38","r":[1255.5,498.1,54.8,22.1],"c":1,"f":15,"lab":"NVL 38 LUTA"},{"k":"","t":"atr","s":"DES","r":[1315.3,498.1,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 38 LUTA","r":[1375.2,498.1,54.8,22.1],"f":15},{"k":"NVL 39 LUTA","t":"n","nvl":1,"s":"DES","pdf":"NVL 39","r":[1255.5,525.3,54.8,22.1],"c":1,"f":15,"lab":"NVL 39 LUTA"},{"k":"","t":"atr","s":"DES","r":[1315.3,525.3,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 39 LUTA","r":[1375.2,525.3,54.8,22.1],"f":15},{"k":"NVL 40 LUTA","t":"n","nvl":1,"s":"DES","pdf":"NVL 40","r":[1255.5,552.5,54.8,22.2],"c":1,"f":15,"lab":"NVL 40 LUTA"},{"k":"","t":"atr","s":"DES","r":[1315.3,552.5,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 40 LUTA","r":[1375.2,552.5,54.8,22.2],"f":15},{"k":"NVL 41 PERFORMANCE","t":"n","nvl":1,"s":"COOL","pdf":"NVL 41","r":[1255.5,607.0,54.8,22.1],"c":1,"f":15,"lab":"NVL 41 PERFORMANCE"},{"k":"","t":"atr","s":"COOL","r":[1315.3,607.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 41 PERFORMANCE","r":[1375.2,607.0,54.8,22.1],"f":15},{"k":"NVL SUB INSTRUMENTO 1","t":"n","nvl":1,"s":"TEC","pdf":"NVL 42","r":[1255.5,661.5,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB INSTRUMENTO 1"},{"k":"","t":"atr","s":"TEC","r":[1315.3,661.5,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB INSTRUMENTO 1","r":[1375.2,661.5,54.8,22.1],"f":15},{"k":"NVL SUB INSTRUMENTO 2","t":"n","nvl":1,"s":"TEC","pdf":"NVL 43","r":[1255.5,688.7,54.8,22.1],"c":1,"f":15,"lab":"NVL SUB INSTRUMENTO 2"},{"k":"","t":"atr","s":"TEC","r":[1315.3,688.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL SUB INSTRUMENTO 2","r":[1375.2,688.7,54.8,22.1],"f":15},{"k":"NVL 44 ARMAS A","t":"n","nvl":1,"s":"REF","pdf":"NVL 44","r":[1255.5,743.2,54.8,22.1],"c":1,"f":15,"lab":"NVL 44 ARMAS A"},{"k":"","t":"atr","s":"REF","r":[1315.3,743.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 44 ARMAS A","r":[1375.2,743.2,54.8,22.1],"f":15},{"k":"NVL 45 ARMAS A","t":"n","nvl":1,"s":"REF","pdf":"NVL 45","r":[1255.5,770.6,54.8,22.2],"c":1,"f":15,"lab":"NVL 45 ARMAS A"},{"k":"","t":"atr","s":"REF","r":[1315.3,770.6,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 45 ARMAS A","r":[1375.2,770.6,54.8,22.2],"f":15},{"k":"NVL 46 ARMAS A","t":"n","nvl":1,"s":"REF","pdf":"NVL 46","r":[1255.5,797.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 46 ARMAS A"},{"k":"","t":"atr","s":"REF","r":[1315.3,797.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 46 ARMAS A","r":[1375.2,797.8,54.8,22.2],"f":15},{"k":"NVL 47 ARMAS B","t":"n","nvl":1,"s":"REF","pdf":"NVL 47","r":[1710.5,62.3,54.8,22.2],"c":1,"f":15,"lab":"NVL 47 ARMAS B"},{"k":"","t":"atr","s":"REF","r":[1770.3,62.3,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 47 ARMAS B","r":[1830.2,62.3,54.8,22.2],"f":15},{"k":"NVL 48 ARMAS B","t":"n","nvl":1,"s":"REF","pdf":"NVL 48","r":[1710.5,89.6,54.8,22.1],"c":1,"f":15,"lab":"NVL 48 ARMAS B"},{"k":"","t":"atr","s":"REF","r":[1770.3,89.6,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 48 ARMAS B","r":[1830.2,89.6,54.8,22.1],"f":15},{"k":"NVL 49 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 49","r":[1710.5,144.0,54.8,22.2],"c":1,"f":15,"lab":"NVL 49 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,144.0,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 49 SOCIAIS","r":[1830.2,144.0,54.8,22.2],"f":15},{"k":"NVL 50 SOCIAIS","t":"n","nvl":1,"s":"EMP","pdf":"NVL 50","r":[1710.5,171.3,54.8,22.1],"c":1,"f":15,"lab":"NVL 50 SOCIAIS"},{"k":"","t":"atr","s":"EMP","r":[1770.3,171.3,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 50 SOCIAIS","r":[1830.2,171.3,54.8,22.1],"f":15},{"k":"NVL 51 SOCIAIS","t":"n","nvl":1,"s":"EMP","pdf":"NVL 51","r":[1710.5,198.5,54.8,22.1],"c":1,"f":15,"lab":"NVL 51 SOCIAIS"},{"k":"","t":"atr","s":"EMP","r":[1770.3,198.5,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 51 SOCIAIS","r":[1830.2,198.5,54.8,22.1],"f":15},{"k":"NVL 52 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 52","r":[1710.5,225.7,54.8,22.2],"c":1,"f":15,"lab":"NVL 52 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,225.7,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 52 SOCIAIS","r":[1830.2,225.7,54.8,22.2],"f":15},{"k":"NVL 53 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 53","r":[1710.5,253.0,54.8,22.1],"c":1,"f":15,"lab":"NVL 53 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,253.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 53 SOCIAIS","r":[1830.2,253.0,54.8,22.1],"f":15},{"k":"NVL 54 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 54","r":[1710.5,280.2,54.8,22.1],"c":1,"f":15,"lab":"NVL 54 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,280.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 54 SOCIAIS","r":[1830.2,280.2,54.8,22.1],"f":15},{"k":"NVL 55 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 55","r":[1710.5,307.4,54.8,22.2],"c":1,"f":15,"lab":"NVL 55 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,307.4,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 55 SOCIAIS","r":[1830.2,307.4,54.8,22.2],"f":15},{"k":"NVL 56 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 56","r":[1710.5,334.7,54.8,22.1],"c":1,"f":15,"lab":"NVL 56 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,334.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 56 SOCIAIS","r":[1830.2,334.7,54.8,22.1],"f":15},{"k":"NVL 57 SOCIAIS","t":"n","nvl":1,"s":"COOL","pdf":"NVL 57","r":[1710.5,361.9,54.8,22.1],"c":1,"f":15,"lab":"NVL 57 SOCIAIS"},{"k":"","t":"atr","s":"COOL","r":[1770.3,361.9,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 57 SOCIAIS","r":[1830.2,361.9,54.8,22.1],"f":15},{"k":"NVL 58 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 58","r":[1710.5,416.4,54.8,22.1],"c":1,"f":15,"lab":"NVL 58 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,416.4,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 58 TÉCNICAS","r":[1830.2,416.4,54.8,22.1],"f":15},{"k":"NVL 59 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 59","r":[1710.5,443.6,54.8,22.1],"c":1,"f":15,"lab":"NVL 59 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,443.6,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 59 TÉCNICAS","r":[1830.2,443.6,54.8,22.1],"f":15},{"k":"NVL 60 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 60","r":[1710.5,470.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 60 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,470.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 60 TÉCNICAS","r":[1830.2,470.8,54.8,22.2],"f":15},{"k":"NVL 61 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 61","r":[1710.5,498.1,54.8,22.1],"c":1,"f":15,"lab":"NVL 61 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,498.1,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 61 TÉCNICAS","r":[1830.2,498.1,54.8,22.1],"f":15},{"k":"NVL 62 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 62","r":[1710.5,525.3,54.8,22.1],"c":1,"f":15,"lab":"NVL 62 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,525.3,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 62 TÉCNICAS","r":[1830.2,525.3,54.8,22.1],"f":15},{"k":"NVL 63 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 63","r":[1710.5,552.5,54.8,22.2],"c":1,"f":15,"lab":"NVL 63 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,552.5,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 63 TÉCNICAS","r":[1830.2,552.5,54.8,22.2],"f":15},{"k":"NVL 64 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 64","r":[1710.5,579.8,54.8,22.1],"c":1,"f":15,"lab":"NVL 64 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,579.8,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 64 TÉCNICAS","r":[1830.2,579.8,54.8,22.1],"f":15},{"k":"NVL 65 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 65","r":[1710.5,607.0,54.8,22.1],"c":1,"f":15,"lab":"NVL 65 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,607.0,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 65 TÉCNICAS","r":[1830.2,607.0,54.8,22.1],"f":15},{"k":"NVL 66 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 66","r":[1710.5,634.2,54.8,22.2],"c":1,"f":15,"lab":"NVL 66 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,634.2,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 66 TÉCNICAS","r":[1830.2,634.2,54.8,22.2],"f":15},{"k":"NVL 67 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 67","r":[1710.5,661.5,54.8,22.1],"c":1,"f":15,"lab":"NVL 67 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,661.5,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 67 TÉCNICAS","r":[1830.2,661.5,54.8,22.1],"f":15},{"k":"NVL 68 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 68","r":[1710.5,688.7,54.8,22.1],"c":1,"f":15,"lab":"NVL 68 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,688.7,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 68 TÉCNICAS","r":[1830.2,688.7,54.8,22.1],"f":15},{"k":"NVL 69 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 69","r":[1710.5,715.9,54.8,22.2],"c":1,"f":15,"lab":"NVL 69 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,715.9,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 69 TÉCNICAS","r":[1830.2,715.9,54.8,22.2],"f":15},{"k":"NVL 70 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 70","r":[1710.5,743.2,54.8,22.1],"c":1,"f":15,"lab":"NVL 70 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,743.2,54.9,22.1],"f":15},{"k":"","t":"base","nk":"NVL 70 TÉCNICAS","r":[1830.2,743.2,54.8,22.1],"f":15},{"k":"NVL 71 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 71","r":[1710.5,770.6,54.8,22.2],"c":1,"f":15,"lab":"NVL 71 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,770.6,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 71 TÉCNICAS","r":[1830.2,770.6,54.8,22.2],"f":15},{"k":"NVL 72 TÉCNICAS","t":"n","nvl":1,"s":"TEC","pdf":"NVL 72","r":[1710.5,797.8,54.8,22.2],"c":1,"f":15,"lab":"NVL 72 TÉCNICAS"},{"k":"","t":"atr","s":"TEC","r":[1770.3,797.8,54.9,22.2],"f":15},{"k":"","t":"base","nk":"NVL 72 TÉCNICAS","r":[1830.2,797.8,54.8,22.2],"f":15},{"k":"IDIOMA 1","t":"t","r":[1030.0,116.8,220.5,22.1],"c":0,"f":15,"lab":"IDIOMA 1"},{"k":"IDIOMA 2","t":"t","r":[1030.0,144.0,220.5,22.2],"c":0,"f":15,"lab":"IDIOMA 2"},{"k":"ESPECIALISTA LOCAL 1","t":"t","r":[1030.0,253.0,220.5,22.1],"c":0,"f":15,"lab":"ESPECIALISTA LOCAL 1"},{"k":"ESPECIALISTA LOCAL 2","t":"t","r":[1030.0,280.2,220.5,22.1],"c":0,"f":15,"lab":"ESPECIALISTA LOCAL 2"},{"k":"CIÊNCIA 1","t":"t","r":[1030.0,334.7,220.5,22.1],"c":0,"f":15,"lab":"CIÊNCIA 1"},{"k":"CIÊNCIA 2","t":"t","r":[1030.0,361.9,220.5,22.1],"c":0,"f":15,"lab":"CIÊNCIA 2"},{"k":"INSTRUMENTO 1","t":"t","r":[1030.0,661.5,220.5,22.1],"c":0,"f":15,"lab":"INSTRUMENTO 1"},{"k":"INSTRUMENTO 2","t":"t","r":[1030.0,688.7,220.5,22.1],"c":0,"f":15,"lab":"INSTRUMENTO 2"},{"k":"ARMA 6","t":"t","r":[1000.0,1020.0,255.0,25.0],"c":0,"f":16,"lab":"ARMA 6"},{"k":"DANO 6","t":"t","r":[1260.0,1020.0,85.0,25.0],"c":1,"f":16,"lab":"DANO 6"},{"k":"MUNIÇÃO 6","t":"t","r":[1350.0,1020.0,100.0,25.0],"c":1,"f":16,"lab":"MUNIÇÃO 6"},{"k":"CDT 6","t":"t","r":[1455.0,1020.0,75.0,25.0],"c":1,"f":16,"lab":"CDT 6"},{"k":"NOTAS 6","t":"t","r":[1535.0,1020.0,350.0,25.0],"c":0,"f":16,"lab":"NOTAS 6"},{"k":"ARMADURA 4","t":"t","r":[540.0,990.0,270.0,25.0],"c":0,"f":16,"lab":"ARMADURA 4"},{"k":"PB 4","t":"t","r":[815.0,990.0,80.0,25.0],"c":1,"f":16,"lab":"PB 4"},{"k":"PENALIDADE 4","t":"t","r":[900.0,990.0,95.0,25.0],"c":1,"f":16,"lab":"PENALIDADE 4"}],"1":[{"k":"ALIADOS","t":"t","r":[35.0,50.0,915.0,25.0],"c":0,"f":16,"lab":"ALIADOS"},{"k":"PONTOS DE EXPERIÊNCIA","t":"n","r":[35.0,95.0,200.0,25.0],"c":1,"f":16,"lab":"PONTOS DE EXPERIÊNCIA"},{"k":"PONTOS DE EXPERIÊNCIA TOTAIS","t":"n","r":[240.0,95.0,200.0,25.0],"c":1,"f":16,"lab":"Pontos de Experiência (de)"},{"k":"REPUTAÇÃO","t":"t","r":[35.0,140.0,405.0,25.0],"c":1,"f":16,"lab":"REPUTAÇÃO"},{"k":"EVENTOS DE REPUTAÇÃO","t":"a","r":[445.0,95.0,505.0,70.0],"c":0,"f":15,"lab":"EVENTOS DE REPUTAÇÃO"},{"k":"ORIGENS CULTURAIS","t":"a","r":[35.0,235.0,455.0,45.0],"c":0,"f":15,"lab":"ORIGENS CULTURAIS"},{"k":"PERSONALIDADE","t":"a","r":[495.0,235.0,455.0,45.0],"c":0,"f":15,"lab":"PERSONALIDADE"},{"k":"ESTILO DAS ROUPAS","t":"a","r":[35.0,300.0,455.0,45.0],"c":0,"f":15,"lab":"ESTILO DAS ROUPAS"},{"k":"ESTILO DO CABELO","t":"a","r":[495.0,300.0,455.0,45.0],"c":0,"f":15,"lab":"ESTILO DO CABELO"},{"k":"O QUE VOCÊ MAIS VALORIZA?","t":"a","r":[35.0,365.0,455.0,45.0],"c":0,"f":15,"lab":"O QUE VOCÊ MAIS VALORIZA?"},{"k":"QUAL A SUA OPINIÃO EM RELAÇÃO A MAIORIA DAS PESSOAS?","t":"a","r":[495.0,365.0,455.0,45.0],"c":0,"f":15,"lab":"QUAL A SUA OPINIÃO EM RELAÇÃO A MAIORIA DAS PESSOAS?"},{"k":"PESSOA QUE MAIS VALORIZA","t":"a","r":[35.0,430.0,455.0,45.0],"c":0,"f":15,"lab":"PESSOA QUE MAIS VALORIZA"},{"k":"OBJETO QUE MAIS VALORIZA","t":"a","r":[495.0,430.0,455.0,45.0],"c":0,"f":15,"lab":"OBJETO QUE MAIS VALORIZA"},{"k":"ANTECEDENTE FAMILIAR","t":"a","r":[35.0,495.0,455.0,45.0],"c":0,"f":15,"lab":"ANTECEDENTE FAMILIAR"},{"k":"AMBIENTE DA SUA INFÂNCIA","t":"a","r":[495.0,495.0,455.0,45.0],"c":0,"f":15,"lab":"AMBIENTE DA SUA INFÂNCIA"},{"k":"TRAGÉDIA FAMILIAR","t":"a","r":[35.0,560.0,455.0,45.0],"c":0,"f":15,"lab":"TRAGÉDIA FAMILIAR"},{"k":"OBJETIVO DE VIDA","t":"a","r":[495.0,560.0,455.0,45.0],"c":0,"f":15,"lab":"OBJETIVO DE VIDA"},{"k":"AMIGOS 1","t":"a","r":[80.0,635.0,410.0,60.0],"c":0,"f":15,"lab":"AMIGOS 1"},{"k":"AMIGOS 2","t":"a","r":[80.0,700.0,410.0,60.0],"c":0,"f":15,"lab":"AMIGOS 2"},{"k":"AMIGOS 3","t":"a","r":[80.0,765.0,410.0,60.0],"c":0,"f":15,"lab":"AMIGOS 3"},{"k":"AMORES TRÁGICOS 1","t":"a","r":[540.0,635.0,410.0,60.0],"c":0,"f":15,"lab":"AMORES TRÁGICOS 1"},{"k":"AMORES TRÁGICOS 2","t":"a","r":[540.0,700.0,410.0,60.0],"c":0,"f":15,"lab":"AMORES TRÁGICOS 2"},{"k":"QUEM 1","t":"a","r":[130.0,855.0,175.0,60.0],"c":0,"f":15,"lab":"QUEM 1"},{"k":"QUEM 2","t":"a","r":[130.0,920.0,175.0,60.0],"c":0,"f":15,"lab":"QUEM 2"},{"k":"QUEM 3","t":"a","r":[130.0,985.0,175.0,60.0],"c":0,"f":15,"lab":"QUEM 3"},{"k":"O QUE CAUSOU ISSO 1","t":"a","r":[310.0,855.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE CAUSOU ISSO 1"},{"k":"O QUE CAUSOU ISSO 2","t":"a","r":[310.0,920.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE CAUSOU ISSO 2"},{"k":"O QUE CAUSOU ISSO 3","t":"a","r":[310.0,985.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE CAUSOU ISSO 3"},{"k":"COMO ELE(A) PODE TE CONFRONTAR 1","t":"a","r":[495.0,855.0,270.0,60.0],"c":0,"f":15,"lab":"COMO ELE(A) PODE TE CONFRONTAR 1"},{"k":"COMO ELE(A) PODE TE CONFRONTAR 2","t":"a","r":[495.0,920.0,270.0,60.0],"c":0,"f":15,"lab":"COMO ELE(A) PODE TE CONFRONTAR 2"},{"k":"COMO ELE(A) PODE TE CONFRONTAR 3","t":"a","r":[495.0,985.0,270.0,60.0],"c":0,"f":15,"lab":"COMO ELE(A) PODE TE CONFRONTAR 3"},{"k":"O QUE VAI ACONTECER 1","t":"a","r":[770.0,855.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE VAI ACONTECER 1"},{"k":"O QUE VAI ACONTECER 2","t":"a","r":[770.0,920.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE VAI ACONTECER 2"},{"k":"O QUE VAI ACONTECER 3","t":"a","r":[770.0,985.0,180.0,60.0],"c":0,"f":15,"lab":"O QUE VAI ACONTECER 3"},{"k":"EQUIPAMENTO 1","t":"t","r":[970.0,65.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 1"},{"k":"EQUIPAMENTO 2","t":"t","r":[970.0,95.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 2"},{"k":"EQUIPAMENTO 3","t":"t","r":[970.0,125.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 3"},{"k":"EQUIPAMENTO 4","t":"t","r":[970.0,155.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 4"},{"k":"EQUIPAMENTO 5","t":"t","r":[970.0,185.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 5"},{"k":"EQUIPAMENTO 6","t":"t","r":[970.0,215.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 6"},{"k":"EQUIPAMENTO 7","t":"t","r":[970.0,245.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 7"},{"k":"EQUIPAMENTO 8","t":"t","r":[970.0,275.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 8"},{"k":"EQUIPAMENTO 9","t":"t","r":[970.0,305.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 9"},{"k":"EQUIPAMENTO 10","t":"t","r":[970.0,335.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 10"},{"k":"EQUIPAMENTO 11","t":"t","r":[970.0,365.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 11"},{"k":"EQUIPAMENTO 12","t":"t","r":[970.0,395.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 12"},{"k":"EQUIPAMENTO 13","t":"t","r":[970.0,425.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 13"},{"k":"EQUIPAMENTO 14","t":"t","r":[970.0,455.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 14"},{"k":"EQUIPAMENTO 15","t":"t","r":[970.0,485.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 15"},{"k":"EQUIPAMENTO 16","t":"t","r":[970.0,515.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 16"},{"k":"NOTAS EQUIPAMENTO 1","t":"t","r":[1225.0,65.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 1"},{"k":"NOTAS EQUIPAMENTO 2","t":"t","r":[1225.0,95.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 2"},{"k":"NOTAS EQUIPAMENTO 3","t":"t","r":[1225.0,125.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 3"},{"k":"NOTAS EQUIPAMENTO 4","t":"t","r":[1225.0,155.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 4"},{"k":"NOTAS EQUIPAMENTO 5","t":"t","r":[1225.0,185.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 5"},{"k":"NOTAS EQUIPAMENTO 6","t":"t","r":[1225.0,215.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 6"},{"k":"NOTAS EQUIPAMENTO 7","t":"t","r":[1225.0,245.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 7"},{"k":"NOTAS EQUIPAMENTO 8","t":"t","r":[1225.0,275.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 8"},{"k":"NOTAS EQUIPAMENTO 9","t":"t","r":[1225.0,305.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 9"},{"k":"NOTAS EQUIPAMENTO 10","t":"t","r":[1225.0,335.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 10"},{"k":"NOTAS EQUIPAMENTO 11","t":"t","r":[1225.0,365.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 11"},{"k":"NOTAS EQUIPAMENTO 12","t":"t","r":[1225.0,395.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 12"},{"k":"NOTAS EQUIPAMENTO 13","t":"t","r":[1225.0,425.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 13"},{"k":"NOTAS EQUIPAMENTO 14","t":"t","r":[1225.0,455.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 14"},{"k":"NOTAS EQUIPAMENTO 15","t":"t","r":[1225.0,485.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 15"},{"k":"NOTAS EQUIPAMENTO 16","t":"t","r":[1225.0,515.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 16"},{"k":"MUNIÇÃO","t":"t","r":[1225.0,635.0,660.0,25.0],"c":0,"f":16,"lab":"MUNIÇÃO"},{"k":"DINHEIRO","t":"t","r":[1225.0,665.0,660.0,25.0],"c":0,"f":16,"lab":"DINHEIRO"},{"k":"MODA/ESTILO","t":"a","r":[970.0,725.0,915.0,70.0],"c":0,"f":15,"lab":"MODA/ESTILO"},{"k":"HABITAÇÃO","t":"t","r":[970.0,830.0,405.0,25.0],"c":0,"f":16,"lab":"HABITAÇÃO"},{"k":"ALUGUEL","t":"t","r":[1380.0,830.0,195.0,25.0],"c":0,"f":16,"lab":"ALUGUEL"},{"k":"ESTILO DE VIDA","t":"t","r":[1580.0,830.0,305.0,25.0],"c":0,"f":16,"lab":"ESTILO DE VIDA"},{"k":"FLUXO DE VIDA","t":"a","r":[970.0,890.0,915.0,155.0],"c":0,"f":17,"lab":"FLUXO DE VIDA"},{"k":"AMORES TRÁGICOS 3","t":"a","r":[540.0,765.0,410.0,60.0],"c":0,"f":15,"lab":"AMORES TRÁGICOS 3"},{"k":"EQUIPAMENTO 17","t":"t","r":[970.0,545.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 17"},{"k":"NOTAS EQUIPAMENTO 17","t":"t","r":[1225.0,545.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 17"},{"k":"EQUIPAMENTO 18","t":"t","r":[970.0,575.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 18"},{"k":"NOTAS EQUIPAMENTO 18","t":"t","r":[1225.0,575.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 18"},{"k":"EQUIPAMENTO 19","t":"t","r":[970.0,605.0,250.0,25.0],"c":0,"f":16,"lab":"EQUIPAMENTO 19"},{"k":"NOTAS EQUIPAMENTO 19","t":"t","r":[1225.0,605.0,660.0,25.0],"c":0,"f":16,"lab":"NOTAS EQUIPAMENTO 19"}],"2":[{"k":"CAIXA DE SELEÇÃO CIBERÁUDIO","t":"c","r":[200.0,270.0,40.0,30.0],"lab":"Ciberáudio","f":18},{"k":"CAIXA DE SELEÇÃO CIBERÓPTICO ESQUERDO","t":"c","r":[200.0,425.0,40.0,30.0],"lab":"Ciberóptico Esquerdo","f":18},{"k":"CAIXA DE SELEÇÃO CIBERBRAÇO ESQUERDO","t":"c","r":[200.0,580.0,40.0,30.0],"lab":"Ciberbraço Esquerdo","f":18},{"k":"CAIXA DE SELEÇÃO CIBERPERNA ESQUERDA","t":"c","r":[200.0,770.0,40.0,30.0],"lab":"Ciberperna Esquerda","f":18},{"k":"CAIXA DE SELEÇÃO CIBERPERNA DIREITA","t":"c","r":[1020.0,770.0,40.0,30.0],"lab":"Ciberperna Direita","f":18},{"k":"CAIXA DE SELEÇÃO CIBERBRAÇO DIREITO","t":"c","r":[1020.0,580.0,40.0,30.0],"lab":"Ciberbraço Direito","f":18},{"k":"CAIXA DE SELEÇÃO CIBERÓPTICO DIREITO","t":"c","r":[1020.0,425.0,40.0,30.0],"lab":"Ciberóptico Direito","f":18},{"k":"CAIXA DE SELEÇÃO EQUIPAMENTO NEURAL","t":"c","r":[1020.0,200.0,40.0,30.0],"lab":"Equipamento Neural","f":18},{"k":"CIBERÁUDIO 1","t":"t","r":[35.0,305.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÁUDIO 1"},{"k":"DADOS CIBERÁUDIO 1","t":"t","r":[245.0,305.0,295.0,30.0],"c":0,"pdf":"DADOS 1","f":18,"lab":"DADOS CIBERÁUDIO 1"},{"k":"CIBERÁUDIO 2","t":"t","r":[35.0,340.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÁUDIO 2"},{"k":"DADOS CIBERÁUDIO 2","t":"t","r":[245.0,340.0,295.0,30.0],"c":0,"pdf":"DADOS 2","f":18,"lab":"DADOS CIBERÁUDIO 2"},{"k":"CIBERÁUDIO 3","t":"t","r":[35.0,375.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÁUDIO 3"},{"k":"DADOS CIBERÁUDIO 3","t":"t","r":[245.0,375.0,295.0,30.0],"c":0,"pdf":"DADOS 3","f":18,"lab":"DADOS CIBERÁUDIO 3"},{"k":"CIBERÓPTICO ESQUERDO 1","t":"t","r":[35.0,460.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO ESQUERDO 1"},{"k":"DADOS CIBERÓPTICO ESQUERDO 1","t":"t","r":[245.0,460.0,295.0,30.0],"c":0,"pdf":"DADOS 4","f":18,"lab":"DADOS CIBERÓPTICO ESQUERDO 1"},{"k":"CIBERÓPTICO ESQUERDO 2","t":"t","r":[35.0,495.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO ESQUERDO 2"},{"k":"DADOS CIBERÓPTICO ESQUERDO 2","t":"t","r":[245.0,495.0,295.0,30.0],"c":0,"pdf":"DADOS 5","f":18,"lab":"DADOS CIBERÓPTICO ESQUERDO 2"},{"k":"CIBERÓPTICO ESQUERDO 3","t":"t","r":[35.0,530.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO ESQUERDO 3"},{"k":"DADOS CIBERÓPTICO ESQUERDO 3","t":"t","r":[245.0,530.0,295.0,30.0],"c":0,"pdf":"DADOS 6","f":18,"lab":"DADOS CIBERÓPTICO ESQUERDO 3"},{"k":"CIBERBRAÇO ESQUERDO 1","t":"t","r":[35.0,615.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO ESQUERDO 1"},{"k":"DADOS CIBERBRAÇO ESQUERDO 1","t":"t","r":[245.0,615.0,295.0,30.0],"c":0,"pdf":"DADOS 7","f":18,"lab":"DADOS CIBERBRAÇO ESQUERDO 1"},{"k":"CIBERBRAÇO ESQUERDO 2","t":"t","r":[35.0,650.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO ESQUERDO 2"},{"k":"DADOS CIBERBRAÇO ESQUERDO 2","t":"t","r":[245.0,650.0,295.0,30.0],"c":0,"pdf":"DADOS 8","f":18,"lab":"DADOS CIBERBRAÇO ESQUERDO 2"},{"k":"CIBERBRAÇO ESQUERDO 3","t":"t","r":[35.0,685.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO ESQUERDO 3"},{"k":"DADOS CIBERBRAÇO ESQUERDO 3","t":"t","r":[245.0,685.0,295.0,30.0],"c":0,"pdf":"DADOS 9","f":18,"lab":"DADOS CIBERBRAÇO ESQUERDO 3"},{"k":"CIBERBRAÇO ESQUERDO 4","t":"t","r":[35.0,720.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO ESQUERDO 4"},{"k":"DADOS CIBERBRAÇO ESQUERDO 4","t":"t","r":[245.0,720.0,295.0,30.0],"c":0,"pdf":"DADOS 10","f":18,"lab":"DADOS CIBERBRAÇO ESQUERDO 4"},{"k":"CIBERPERNA ESQUERDA 1","t":"t","r":[35.0,805.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA ESQUERDA 1"},{"k":"DADOS CIBERPERNA ESQUERDA 1","t":"t","r":[245.0,805.0,295.0,30.0],"c":0,"pdf":"DADOS 11","f":18,"lab":"DADOS CIBERPERNA ESQUERDA 1"},{"k":"CIBERPERNA ESQUERDA 2","t":"t","r":[35.0,840.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA ESQUERDA 2"},{"k":"DADOS CIBERPERNA ESQUERDA 2","t":"t","r":[245.0,840.0,295.0,30.0],"c":0,"pdf":"DADOS 12","f":18,"lab":"DADOS CIBERPERNA ESQUERDA 2"},{"k":"CIBERPERNA ESQUERDA 3","t":"t","r":[35.0,875.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA ESQUERDA 3"},{"k":"DADOS CIBERPERNA ESQUERDA 3","t":"t","r":[245.0,875.0,295.0,30.0],"c":0,"pdf":"DADOS 13","f":18,"lab":"DADOS CIBERPERNA ESQUERDA 3"},{"k":"EQUIPAMENTO NEURAL 1","t":"t","r":[855.0,235.0,205.0,30.0],"c":0,"f":18,"lab":"EQUIPAMENTO NEURAL 1"},{"k":"DADOS EQUIPAMENTO NEURAL 1","t":"t","r":[1065.0,235.0,295.0,30.0],"c":0,"pdf":"DADOS 14","f":18,"lab":"DADOS EQUIPAMENTO NEURAL 1"},{"k":"EQUIPAMENTO NEURAL 2","t":"t","r":[855.0,270.0,205.0,30.0],"c":0,"f":18,"lab":"EQUIPAMENTO NEURAL 2"},{"k":"DADOS EQUIPAMENTO NEURAL 2","t":"t","r":[1065.0,270.0,295.0,30.0],"c":0,"pdf":"DADOS 15","f":18,"lab":"DADOS EQUIPAMENTO NEURAL 2"},{"k":"EQUIPAMENTO NEURAL 3","t":"t","r":[855.0,305.0,205.0,30.0],"c":0,"f":18,"lab":"EQUIPAMENTO NEURAL 3"},{"k":"DADOS EQUIPAMENTO NEURAL 3","t":"t","r":[1065.0,305.0,295.0,30.0],"c":0,"pdf":"DADOS 16","f":18,"lab":"DADOS EQUIPAMENTO NEURAL 3"},{"k":"EQUIPAMENTO NEURAL 4","t":"t","r":[855.0,340.0,205.0,30.0],"c":0,"f":18,"lab":"EQUIPAMENTO NEURAL 4"},{"k":"DADOS EQUIPAMENTO NEURAL 4","t":"t","r":[1065.0,340.0,295.0,30.0],"c":0,"pdf":"DADOS 17","f":18,"lab":"DADOS EQUIPAMENTO NEURAL 4"},{"k":"EQUIPAMENTO NEURAL 5","t":"t","r":[855.0,375.0,205.0,30.0],"c":0,"f":18,"lab":"EQUIPAMENTO NEURAL 5"},{"k":"DADOS EQUIPAMENTO NEURAL 5","t":"t","r":[1065.0,375.0,295.0,30.0],"c":0,"pdf":"DADOS 18","f":18,"lab":"DADOS EQUIPAMENTO NEURAL 5"},{"k":"CIBERÓPTICO DIREITO 1","t":"t","r":[855.0,460.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO DIREITO 1"},{"k":"DADOS CIBERÓPTICO DIREITO 1","t":"t","r":[1065.0,460.0,295.0,30.0],"c":0,"pdf":"DADOS 19","f":18,"lab":"DADOS CIBERÓPTICO DIREITO 1"},{"k":"CIBERÓPTICO DIREITO 2","t":"t","r":[855.0,495.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO DIREITO 2"},{"k":"DADOS CIBERÓPTICO DIREITO 2","t":"t","r":[1065.0,495.0,295.0,30.0],"c":0,"pdf":"DADOS 20","f":18,"lab":"DADOS CIBERÓPTICO DIREITO 2"},{"k":"CIBERÓPTICO DIREITO 3","t":"t","r":[855.0,530.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERÓPTICO DIREITO 3"},{"k":"DADOS CIBERÓPTICO DIREITO 3","t":"t","r":[1065.0,530.0,295.0,30.0],"c":0,"pdf":"DADOS 21","f":18,"lab":"DADOS CIBERÓPTICO DIREITO 3"},{"k":"CIBERBRAÇO DIREITO 1","t":"t","r":[855.0,615.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO DIREITO 1"},{"k":"DADOS CIBERBRAÇO DIREITO 1","t":"t","r":[1065.0,615.0,295.0,30.0],"c":0,"pdf":"DADOS 22","f":18,"lab":"DADOS CIBERBRAÇO DIREITO 1"},{"k":"CIBERBRAÇO DIREITO 2","t":"t","r":[855.0,650.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO DIREITO 2"},{"k":"DADOS CIBERBRAÇO DIREITO 2","t":"t","r":[1065.0,650.0,295.0,30.0],"c":0,"pdf":"DADOS 23","f":18,"lab":"DADOS CIBERBRAÇO DIREITO 2"},{"k":"CIBERBRAÇO DIREITO 3","t":"t","r":[855.0,685.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO DIREITO 3"},{"k":"DADOS CIBERBRAÇO DIREITO 3","t":"t","r":[1065.0,685.0,295.0,30.0],"c":0,"pdf":"DADOS 24","f":18,"lab":"DADOS CIBERBRAÇO DIREITO 3"},{"k":"CIBERBRAÇO DIREITO 4","t":"t","r":[855.0,720.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERBRAÇO DIREITO 4"},{"k":"DADOS CIBERBRAÇO DIREITO 4","t":"t","r":[1065.0,720.0,295.0,30.0],"c":0,"pdf":"DADOS 25","f":18,"lab":"DADOS CIBERBRAÇO DIREITO 4"},{"k":"CIBERPERNA DIREITA 1","t":"t","r":[855.0,805.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA DIREITA 1"},{"k":"DADOS CIBERPERNA DIREITA 1","t":"t","r":[1065.0,805.0,295.0,30.0],"c":0,"pdf":"DADOS 26","f":18,"lab":"DADOS CIBERPERNA DIREITA 1"},{"k":"CIBERPERNA DIREITA 2","t":"t","r":[855.0,840.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA DIREITA 2"},{"k":"DADOS CIBERPERNA DIREITA 2","t":"t","r":[1065.0,840.0,295.0,30.0],"c":0,"pdf":"DADOS 27","f":18,"lab":"DADOS CIBERPERNA DIREITA 2"},{"k":"CIBERPERNA DIREITA 3","t":"t","r":[855.0,875.0,205.0,30.0],"c":0,"f":18,"lab":"CIBERPERNA DIREITA 3"},{"k":"DADOS CIBERPERNA DIREITA 3","t":"t","r":[1065.0,875.0,295.0,30.0],"c":0,"pdf":"DADOS 28","f":18,"lab":"DADOS CIBERPERNA DIREITA 3"},{"k":"CYBERWARE INTERNO 1","t":"t","r":[1380.0,70.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 1"},{"k":"DADOS CYBERWARE INTERNO 1","t":"t","r":[1590.0,70.0,295.0,25.0],"c":0,"pdf":"DADOS 29","f":16,"lab":"DADOS CYBERWARE INTERNO 1"},{"k":"CYBERWARE INTERNO 2","t":"t","r":[1380.0,100.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 2"},{"k":"DADOS CYBERWARE INTERNO 2","t":"t","r":[1590.0,100.0,295.0,25.0],"c":0,"pdf":"DADOS 30","f":16,"lab":"DADOS CYBERWARE INTERNO 2"},{"k":"CYBERWARE INTERNO 3","t":"t","r":[1380.0,130.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 3"},{"k":"DADOS CYBERWARE INTERNO 3","t":"t","r":[1590.0,130.0,295.0,25.0],"c":0,"pdf":"DADOS 31","f":16,"lab":"DADOS CYBERWARE INTERNO 3"},{"k":"CYBERWARE INTERNO 4","t":"t","r":[1380.0,160.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 4"},{"k":"DADOS CYBERWARE INTERNO 4","t":"t","r":[1590.0,160.0,295.0,25.0],"c":0,"pdf":"DADOS 32","f":16,"lab":"DADOS CYBERWARE INTERNO 4"},{"k":"CYBERWARE INTERNO 5","t":"t","r":[1380.0,190.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 5"},{"k":"DADOS CYBERWARE INTERNO 5","t":"t","r":[1590.0,190.0,295.0,25.0],"c":0,"pdf":"DADOS 33","f":16,"lab":"DADOS CYBERWARE INTERNO 5"},{"k":"CYBERWARE INTERNO 6","t":"t","r":[1380.0,220.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 6"},{"k":"DADOS CYBERWARE INTERNO 6","t":"t","r":[1590.0,220.0,295.0,25.0],"c":0,"pdf":"DADOS 34","f":16,"lab":"DADOS CYBERWARE INTERNO 6"},{"k":"CYBERWARE INTERNO 7","t":"t","r":[1380.0,250.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE INTERNO 7"},{"k":"DADOS CYBERWARE INTERNO 7","t":"t","r":[1590.0,250.0,295.0,25.0],"c":0,"pdf":"DADOS 35","f":16,"lab":"DADOS CYBERWARE INTERNO 7"},{"k":"CYBERWARE EXTERNO 1","t":"t","r":[1380.0,325.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 1"},{"k":"DADOS CYBERWARE EXTERNO 1","t":"t","r":[1590.0,325.0,295.0,25.0],"c":0,"pdf":"DADOS 36","f":16,"lab":"DADOS CYBERWARE EXTERNO 1"},{"k":"CYBERWARE EXTERNO 2","t":"t","r":[1380.0,355.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 2"},{"k":"DADOS CYBERWARE EXTERNO 2","t":"t","r":[1590.0,355.0,295.0,25.0],"c":0,"pdf":"DADOS 37","f":16,"lab":"DADOS CYBERWARE EXTERNO 2"},{"k":"CYBERWARE EXTERNO 3","t":"t","r":[1380.0,385.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 3"},{"k":"DADOS CYBERWARE EXTERNO 3","t":"t","r":[1590.0,385.0,295.0,25.0],"c":0,"pdf":"DADOS 38","f":16,"lab":"DADOS CYBERWARE EXTERNO 3"},{"k":"CYBERWARE EXTERNO 4","t":"t","r":[1380.0,415.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 4"},{"k":"DADOS CYBERWARE EXTERNO 4","t":"t","r":[1590.0,415.0,295.0,25.0],"c":0,"pdf":"DADOS 39","f":16,"lab":"DADOS CYBERWARE EXTERNO 4"},{"k":"CYBERWARE EXTERNO 5","t":"t","r":[1380.0,445.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 5"},{"k":"DADOS CYBERWARE EXTERNO 5","t":"t","r":[1590.0,445.0,295.0,25.0],"c":0,"pdf":"DADOS 40","f":16,"lab":"DADOS CYBERWARE EXTERNO 5"},{"k":"CYBERWARE EXTERNO 6","t":"t","r":[1380.0,475.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 6"},{"k":"DADOS CYBERWARE EXTERNO 6","t":"t","r":[1590.0,475.0,295.0,25.0],"c":0,"pdf":"DADOS 41","f":16,"lab":"DADOS CYBERWARE EXTERNO 6"},{"k":"CYBERWARE EXTERNO 7","t":"t","r":[1380.0,505.0,205.0,25.0],"c":0,"f":16,"lab":"CYBERWARE EXTERNO 7"},{"k":"DADOS CYBERWARE EXTERNO 7","t":"t","r":[1590.0,505.0,295.0,25.0],"c":0,"pdf":"DADOS 42","f":16,"lab":"DADOS CYBERWARE EXTERNO 7"},{"k":"CIBERMODA 1","t":"t","r":[1380.0,580.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 1"},{"k":"DADOS CIBERMODA 1","t":"t","r":[1590.0,580.0,295.0,25.0],"c":0,"pdf":"DADOS 43","f":16,"lab":"DADOS CIBERMODA 1"},{"k":"CIBERMODA 2","t":"t","r":[1380.0,610.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 2"},{"k":"DADOS CIBERMODA 2","t":"t","r":[1590.0,610.0,295.0,25.0],"c":0,"pdf":"DADOS 44","f":16,"lab":"DADOS CIBERMODA 2"},{"k":"CIBERMODA 3","t":"t","r":[1380.0,640.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 3"},{"k":"DADOS CIBERMODA 3","t":"t","r":[1590.0,640.0,295.0,25.0],"c":0,"pdf":"DADOS 45","f":16,"lab":"DADOS CIBERMODA 3"},{"k":"CIBERMODA 4","t":"t","r":[1380.0,670.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 4"},{"k":"DADOS CIBERMODA 4","t":"t","r":[1590.0,670.0,295.0,25.0],"c":0,"pdf":"DADOS 46","f":16,"lab":"DADOS CIBERMODA 4"},{"k":"CIBERMODA 5","t":"t","r":[1380.0,700.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 5"},{"k":"DADOS CIBERMODA 5","t":"t","r":[1590.0,700.0,295.0,25.0],"c":0,"pdf":"DADOS 47","f":16,"lab":"DADOS CIBERMODA 5"},{"k":"CIBERMODA 6","t":"t","r":[1380.0,730.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 6"},{"k":"DADOS CIBERMODA 6","t":"t","r":[1590.0,730.0,295.0,25.0],"c":0,"pdf":"DADOS 48","f":16,"lab":"DADOS CIBERMODA 6"},{"k":"CIBERMODA 7","t":"t","r":[1380.0,760.0,205.0,25.0],"c":0,"f":16,"lab":"CIBERMODA 7"},{"k":"DADOS CIBERMODA 7","t":"t","r":[1590.0,760.0,295.0,25.0],"c":0,"pdf":"DADOS 49","f":16,"lab":"DADOS CIBERMODA 7"},{"k":"BORGWARE 1","t":"t","r":[1380.0,835.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 1"},{"k":"DADOS BORGWARE 1","t":"t","r":[1590.0,835.0,295.0,25.0],"c":0,"pdf":"DADOS 50","f":16,"lab":"DADOS BORGWARE 1"},{"k":"BORGWARE 2","t":"t","r":[1380.0,865.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 2"},{"k":"DADOS BORGWARE 2","t":"t","r":[1590.0,865.0,295.0,25.0],"c":0,"pdf":"DADOS 51","f":16,"lab":"DADOS BORGWARE 2"},{"k":"BORGWARE 3","t":"t","r":[1380.0,895.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 3"},{"k":"DADOS BORGWARE 3","t":"t","r":[1590.0,895.0,295.0,25.0],"c":0,"pdf":"DADOS 52","f":16,"lab":"DADOS BORGWARE 3"},{"k":"BORGWARE 4","t":"t","r":[1380.0,925.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 4"},{"k":"DADOS BORGWARE 4","t":"t","r":[1590.0,925.0,295.0,25.0],"c":0,"pdf":"DADOS 53","f":16,"lab":"DADOS BORGWARE 4"},{"k":"BORGWARE 5","t":"t","r":[1380.0,955.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 5"},{"k":"DADOS BORGWARE 5","t":"t","r":[1590.0,955.0,295.0,25.0],"c":0,"pdf":"DADOS 54","f":16,"lab":"DADOS BORGWARE 5"},{"k":"BORGWARE 6","t":"t","r":[1380.0,985.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 6"},{"k":"DADOS BORGWARE 6","t":"t","r":[1590.0,985.0,295.0,25.0],"c":0,"pdf":"DADOS 55","f":16,"lab":"DADOS BORGWARE 6"},{"k":"BORGWARE 7","t":"t","r":[1380.0,1015.0,205.0,25.0],"c":0,"f":16,"lab":"BORGWARE 7"},{"k":"DADOS BORGWARE 7","t":"t","r":[1590.0,1015.0,295.0,25.0],"c":0,"pdf":"DADOS 56","f":16,"lab":"DADOS BORGWARE 7"}]};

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
  // EMP: as perícias usam só o valor atual (o quadrado pequeno, "DE"), que cai com a Humanidade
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
  if (window.__fichaRemota) { window.__fichaRemota.salvou(collect()); status.textContent = 'Salvo na ficha do player'; return; }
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
  saveTimer = setTimeout(save, 400);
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
   As interações (Ctrl + rodinha no ponto do mouse, botões e toque no celular) ficam em nucleo/nitidez.js. */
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

// ---------- escolha de RPG: a porta de entrada do Sketcher ----------
// Aparece sozinha toda vez que o site abre (html.sk-escolher, decidido em cabeca/sistema.js) e pelo
// "Trocar de RPG" (menu ☰, menu da conta e entrada da Comunidade). O título fica em cima, solto, e cada RPG do registro
// SISTEMAS é um bloco com o nome e uma prévia curta, no visual de vidro do menu ☰; o visual de cada bloco é do próprio
// RPG (classe sk-rpg-<id>: o do Cyberpunk RED é o padrão; um D&D, por exemplo, pode ter o dele).
// Escolher o RPG que já está aberto só fecha a tela; escolher outro chama trocarSistema (recarrega).

// o RPG aberto aparece no título da aba, na barra e no menu ☰
document.title = `Sketcher · ${SISTEMA.nome}`;
for (const id of ['marca-rpg', 'btn-rpg-nome']) { const e = document.getElementById(id); if (e) e.textContent = SISTEMA.nome; }

const escolhaRpg = (() => {
  const raiz = document.documentElement;
  const primeiraVez = () => raiz.classList.contains('sk-escolher');
  let tela = null, folha = null, voltarFoco = null;

  // <tag atributos…>filhos</tag> — text vira textContent, onclick vira ouvinte
  function el(tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k === 'onclick') e.addEventListener('click', v);
      else e.setAttribute(k, v);
    }
    e.append(...filhos.flat().filter((f) => f != null));
    return e;
  }

  // o bloco do RPG, como um grupo do menu ☰: faixa com o nome e, embaixo, a prévia curta e "Jogar" (tocar escolhe);
  // o aberto agora diz "Você está aqui"
  function cartao(s) {
    const atual = !primeiraVez() && s.id === SISTEMA.id;
    return el('button', { type: 'button', class: `sk-rpg-cartao sk-rpg-${s.id}` + (atual ? ' atual' : ''), 'data-rpg': s.id, 'aria-current': atual ? 'true' : null, onclick: () => escolher(s.id) },
      el('span', { class: 'sk-rpg-faixa' }, el('span', { class: 'sk-rpg-nome', text: s.nome }), el('span', { class: 'chev', 'aria-hidden': 'true' })),
      el('span', { class: 'sk-rpg-corpo' },
        s.previa ? el('span', { class: 'sk-rpg-previa', text: s.previa }) : null,
        atual ? el('span', { class: 'sk-rpg-aqui', text: 'Você está aqui' }) : el('span', { class: 'sk-rpg-ir' }, 'Jogar', icone('proximo'))));
  }

  function pintar() {
    const prim = primeiraVez();
    const wrap = el('div', { class: 'sk-rpg-wrap' },
      el('div', { class: 'sk-rpg-topo' },
        el('h1', { class: 'sk-rpg-tit', id: 'sk-rpg-tit', text: prim ? 'Escolha seu RPG' : 'Trocar de RPG' }),
        prim ? null : el('button', { type: 'button', class: 'sk-rpg-x', 'aria-label': 'Fechar', title: 'Fechar (Esc)', onclick: () => fechar() }, icone('fechar'))),
      el('div', { class: 'sk-rpg-lista' }, Object.values(SISTEMAS).map(cartao)));
    folha.replaceChildren(wrap);
  }

  function montar() {
    if (tela) return;
    folha = el('div', { class: 'sk-rpg-folha' });
    tela = el('div', { id: 'sk-rpg', class: 'sk-rpg', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sk-rpg-tit', tabindex: '-1', hidden: '' }, folha);
    // Tab não sai da tela enquanto ela está aberta
    tela.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const fs = [...tela.querySelectorAll('button')];
      const i = fs.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); fs[fs.length - 1].focus(); }
      else if (!e.shiftKey && i === fs.length - 1) { e.preventDefault(); fs[0].focus(); }
    });
    document.body.append(tela);
  }

  function abrir() {
    montar();
    if (typeof openMenu === 'function') openMenu(false);
    if (tela.hidden) voltarFoco = document.activeElement;
    pintar();
    tela.hidden = false;
    tela.scrollTop = 0;
    // foco no RPG aberto (Enter = continuar); na primeira visita, na própria tela, sem pré-escolher nada
    (tela.querySelector('.sk-rpg-cartao.atual') || tela).focus({ preventScroll: true });
  }

  // na primeira visita não tem pra onde voltar: só fecha escolhendo
  function fechar() {
    if (!tela || tela.hidden || primeiraVez()) return false;
    tela.hidden = true;
    // o foco volta pra quem abriu, se ainda estiver à vista (o menu ☰ fecha ao abrir a escolha)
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
    // primeira visita: depois do RPG vêm os Termos (nucleo/termos.js) e a entrada da Comunidade (sessões)
    if (primeira) dispatchEvent(new Event('sk-rpg-escolhido'));
  }

  aoEsc(90, () => {
    if (!tela || tela.hidden) return false;
    fechar();
    return true; // na primeira visita o Esc não passa pra trás da tela
  });

  for (const b of document.querySelectorAll('#btn-rpg')) b.addEventListener('click', abrir);
  if (primeiraVez()) abrir();
  return { abrir, fechar, aberta: () => !!tela && !tela.hidden };
})();
function abrirEscolhaRpg() { escolhaRpg.abrir(); }
// ---------- Termos de Uso e Política de Privacidade: aceite obrigatório ----------
// Na primeira visita (e quando a versão dos termos muda) uma tela cobre o site até a pessoa marcar que leu e
// aceita. O aceite fica neste navegador (sk-termos) e, com a conta, no documento usuarios/{uid} (fb.js), pra
// valer de comprovante. As páginas são termos.html e privacidade.html (src/publico). Mudou o texto de um
// jeito relevante? Suba TERMOS_VERSAO junto com a versão escrita na página que mudou (todo mundo aceita de novo).
const TERMOS_VERSAO = '2026-12-08';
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
    const ok = el('button', { type: 'button', class: 'sk-termos-ir', disabled: '' }, 'Aceitar e continuar');
    marca.addEventListener('change', () => { ok.disabled = !marca.checked; });
    ok.addEventListener('click', aceitar);
    const link = (href, txt) => el('a', { href, target: '_blank', rel: 'noopener' }, txt);
    tela = el('div', { id: 'sk-termos', class: 'sk-termos', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sk-termos-tit' },
      el('div', { class: 'sk-termos-caixa' },
        el('div', { class: 'sk-termos-faixa', id: 'sk-termos-tit' }, 'Antes de começar'),
        el('p', { class: 'sk-termos-oi' }, 'O Sketcher é gratuito e não oficial. Para utilizá-lo, leia e aceite as condições abaixo:'),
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
// primeira visita: a primeira tela é a escolha do RPG; os Termos aparecem logo depois de escolher
if (document.documentElement.classList.contains('sk-escolher')) addEventListener('sk-rpg-escolhido', () => telaTermos.abrir(), { once: true });
else telaTermos.abrir();
/* ================= backup completo (ficha + anotações + quadros) ================= */
function salvarBackup() {
  try {
    const payload = {
      app: 'cpr-ficha',
      versao: 1,
      sistema: SISTEMA.id,
      salvoEm: new Date().toISOString(),
      ficha: window.__fichaRemota ? window.__fichaLocal() : collect(),
      notas: window.__notesData ? window.__notesData() : null,
      quadro: window.__boardData ? window.__boardData() : null,
      tema: localStorage.getItem(THEME_KEY) || null,
      livros: window.__livrosData ? window.__livrosData() : null
    };
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const nome = ($('input[data-f="NOME"]').value || 'personagem').trim().replace(/[\\/:*?"<>|]+/g, '-');
    const a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ficha-${SISTEMA.id === 'cpr' ? '' : SISTEMA.id + '-'}${nome}-completa.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    status.textContent = 'Backup completo salvo (ficha + anotações + quadros)';
  } catch (e) {
    console.error(e);
    status.textContent = 'Deu ruim ao gerar o backup — tenta de novo';
  }
}

function carregarBackup(file) {
  if (window.__fichaRemota) window.__fichaRemota.sair();
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const d = JSON.parse(rd.result);
      if (!d || d.app !== 'cpr-ficha' || typeof d.ficha !== 'object' || !d.ficha) throw new Error('inválido');
      // o backup volta pro sistema de onde saiu (os de antes do Sketcher são do Cyberpunk RED)
      const sis = SISTEMAS[d.sistema] ? d.sistema : 'cpr';
      const chave = (nome) => chaveDe(sis, nome);
      localStorage.setItem(chave('ficha'), JSON.stringify(d.ficha));
      if (d.notas && Array.isArray(d.notas.pages) && d.notas.pages.length) {
        localStorage.setItem(chave('notas'), JSON.stringify({ cur: d.notas.cur | 0, pages: d.notas.pages }));
      }
      if (d.quadro && d.quadro.v === 2 && d.quadro.tiles && typeof d.quadro.tiles === 'object') {
        // quadro que cresce (pedaços)
        const q = d.quadro;
        localStorage.setItem(chave('quadro'), JSON.stringify({ v: 2, fundo: q.fundo, lim: q.lim, tiles: q.tiles, items: Array.isArray(q.items) ? q.items : [], links: Array.isArray(q.links) ? q.links : [] }));
      } else if (d.quadro && Array.isArray(d.quadro.pages) && d.quadro.pages.length) {
        // quadro de páginas (backup antigo): vira áreas lado a lado quando o quadro abrir
        localStorage.setItem(chave('quadro'), JSON.stringify({ cur: d.quadro.cur | 0, pages: d.quadro.pages }));
      }
      if (d.tema) localStorage.setItem(THEME_KEY, d.tema);
      if (Array.isArray(d.livros)) localStorage.setItem(chave('livros'), JSON.stringify(d.livros));
      if (sis !== SISTEMA.id) {
        status.textContent = `Backup do ${SISTEMAS[sis].nome} carregado — abrindo o ${SISTEMAS[sis].nome}…`;
        setTimeout(() => trocarSistema(sis), 500);
        return;
      }
      status.textContent = 'Backup carregado — reabrindo a ficha…';
      setTimeout(() => location.reload(), 500);
    } catch (e) {
      console.error(e);
      status.textContent = 'Esse arquivo não é um backup válido da ficha';
    }
  };
  rd.readAsText(file);
}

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
   - salvo(): "salvo 16:39" pisca na barra de baixo e, de vez em quando, uma varredura desce pela tela;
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
  function salvo() {
    const st = $('#tm-st-salvo'), d = new Date();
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
  function persist() {
    try {
      localStorage.setItem(NOTES_KEY, JSON.stringify({ cur: nCur, pages: nPages }));
      scheduleSave(); // atualiza o status "salvo às…"
    } catch { status.textContent = 'Anotações grandes demais pro armazenamento do navegador'; }
  }
  function saveNotes() { snapshot(); persist(); T().salvo(); }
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
    edit.innerHTML = pg.html || '';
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
      b.append(el('b', '', arq(k)), el('span', '', p.title || 'sem título'));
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
    const textos = nPages.map((p) => { tmp.innerHTML = p.html || ''; return `${p.title || ''}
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
        b.append(el('b', '', `Página ${k + 1} · ${nPages[k].title || 'Sem título'}`));
        const ini = Math.max(0, at - 40), fim = Math.min(t.length, at + termo.length + 60);
        const sp = el('span');
        sp.append((ini ? '…' : '') + t.slice(ini, at).replace(/\s+/g, ' '));
        sp.append(el('mark', '', t.slice(at, at + termo.length)));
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
    if ([...edit.childNodes].some((n) => n.nodeType === 3 && n.textContent)) {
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
      d._pw = pw; posTexto(im); roTexto.observe(im);
    }).catch(() => { d.remove(); im._txt = null; });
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
    const obs = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      obs.unobserve(e.target);
      setLivroSrc(e.target, e.target.dataset.book, +e.target.dataset.pg);
    }), { root: view, rootMargin: '1500px 0px' });
    for (let i = 1; i <= LIVROS[curBook].paginas; i++) {
      const im = el('img');
      im.dataset.book = curBook;
      obs.observe(im);
      im.loading = 'lazy'; // navegador só baixa as páginas perto da tela
      im.alt = `${LIVROS[curBook].nome} — página ${i}`;
      im.dataset.pg = i;
      im.style.aspectRatio = `${w} / ${h}`;
      im.addEventListener('load', () => poeTexto(im));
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

  function renderMarks() {
    const list = $('#lv-marks');
    list.innerHTML = '';
    if (!marks.length) {
      list.append(el('div', 'lv-empty', 'Nenhuma página salva ainda. Vai pra página importante e toca em ★ Salvar página.'));
      renderBadges();
      return;
    }
    for (const m of marks) {
      const item = el('div', 'bmark');
      item.append(el('div', 'bt', m.title || '(sem título)'));
      item.append(el('div', 'bi', `${LIVROS[m.book] ? LIVROS[m.book].nome : m.book} · página ${m.page}`));
      if (m.note) item.append(el('div', 'bn', m.note));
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
      item.append(btns);
      list.append(item);
    }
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

  // --- modal de edição ---
  function openModal(id) {
    const m = marks.find(x => x.id === id);
    if (!m) return;
    editing = id;
    $('#bk-title').value = m.title || '';
    opcoesLivros($('#bk-book'));
    $('#bk-book').value = m.book;
    $('#bk-page').value = m.page;
    $('#bk-note').value = m.note || '';
    $('#bk-linkinfo').textContent = m.link ? `Vinculado a “${m.linkLabel || m.link}” na ficha.` : 'Não vinculado a nenhum campo da ficha.';
    $('#bkmodal').classList.add('open');
  }
  function closeModal() { editing = null; $('#bkmodal').classList.remove('open'); }
  $('#bk-save').addEventListener('click', () => {
    const m = marks.find(x => x.id === editing);
    if (m) {
      m.title = $('#bk-title').value.trim();
      m.book = $('#bk-book').value;
      m.page = Math.max(1, parseInt($('#bk-page').value, 10) || 1);
      m.note = $('#bk-note').value;
      persist();
      renderMarks();
    }
    closeModal();
  });
  $('#bk-unlink').addEventListener('click', () => {
    const m = marks.find(x => x.id === editing);
    if (m) { m.link = null; m.linkLabel = null; persist(); renderMarks(); }
    closeModal();
  });
  $('#bk-del').addEventListener('click', async () => {
    const m = marks.find(x => x.id === editing);
    if (m && (await confirmar(`Excluir a marcação “${m.title}”?`))) {
      marks = marks.filter(x => x.id !== m.id);
      persist();
      renderMarks();
    }
    closeModal();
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
    return semComeco(c) ? null : c;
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
  const DUR = 1500, TROCA = 0.55;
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
      let z = 6 - ((t * 7 + i * 0.8) % 6.4);
      if (dir < 0) z = 6.2 - z;
      if (z <= 0.2) return;
      const r = (base * 0.28) / z * 3.4, a = Math.min(1, (6 - z) / 2) * Math.min(1, z / 0.6);
      if (i === 5 && t > 0.4 && (t > 0.48 || Math.random() < 0.5)) return; // o anel que falha e some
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
      if (t < 1) for (let i = 0; i < 8; i++) anel(i, t);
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
          h('b', { text: it.n }), op.sobre ? h('span', { class: 'sk-cria-lin-txt' }, ...nomeESobre({ ...op, txt: it.txt })) : h('span', { text: it.txt }));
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
              onclick: () => { est.ex[k] = on ? '' : op.txt; repintarFoco('.sk-cria-opc'); } }, ...nomeESobre(op));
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
    return [...titulo(e.nome || 'Etapa', e.texto.trim() || null), semLivro, tudo, ...partes, refs.length ? noLivro(refs) : null];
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
    // itens: o que tem "ou" vira escolha (sortear escolhe ao acaso)
    const linhas = col.itens.map((t, i) => {
      const ps = partesOu(t);
      if (ps.length < 2) return h('li', null, h('span', { text: t }));
      const ch = `${k}#${i}`, m = est.ex[ch];
      sorteaveis.push({ sortear: () => D.d(ps.length) - 1, aplicar: (v) => { est.ex[ch] = v; } });
      return h('li', { class: 'escolha' + (m == null ? ' falta' : '') }, h('div', { class: 'sk-cria-opcs', role: 'radiogroup', 'aria-label': `${nome}: ${ps.join(' ou ')}` },
        ps.map((p, j) => h('button', { type: 'button', role: 'radio', class: 'sk-cria-opc' + (m === j ? ' on' : ''), 'aria-checked': String(m === j), 'aria-label': p,
          onclick: () => { est.ex[ch] = m === j ? null : j; repintarFoco('.sk-cria-opc'); } }, p))));
    });
    return caixa(h('ul', { class: 'sk-cria-kit' }, linhas),
      col.perda ? h('p', { class: 'sk-cria-mais-ficha', text: `Perda de Humanidade: ${col.perda.hum} (EMP −${col.perda.emp}).` }) : null);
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
function buildPrintPages() {
  const root = el('div'); root.id = 'print-root';
  const notes = window.__notesPages ? window.__notesPages() : [];
  const boards = window.__boardPages ? window.__boardPages() : [];

  notes.forEach((pg, i) => {
    const sc = el('div', 'scaler print-pg');
    const sheet = el('section', 'sheet p4');
    sheet.append(el('div', 'phead', (notes.length > 1 ? `Anotações (${i + 1}/${notes.length})` : 'Anotações') + (pg.title ? ` — ${pg.title}` : '')));
    const pad2 = el('div', 'notepad');
    const ed = el('div', 'npedit');
    ed.innerHTML = pg.html || '';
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


