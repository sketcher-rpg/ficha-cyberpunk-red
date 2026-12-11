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

// troca o sistema e recarrega (o endereço perde só o rpg=… do #, pra não voltar pro anterior)
function trocarSistema(id) {
  if (!SISTEMAS[id]) return;
  try { localStorage.setItem('sk-sistema', id); } catch { /* sem armazenamento */ }
  try { sessionStorage.setItem('sk-pular-rpg', '1'); } catch { /* idem */ } // acabou de escolher: não pergunta de novo
  const resto = location.hash.slice(1).split('&').filter((p) => p && !p.startsWith('rpg='));
  history.replaceState(null, '', location.pathname + location.search + (resto.length ? '#' + resto.join('&') : ''));
  location.reload();
}
window.SK = { SISTEMAS, SISTEMA, chaveDe, chaveLocal, trocarSistema, registrarFicha };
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
   · 55 painel Ferramentas · 50 controles de zoom · 40 menu · 30 gaveta do leitor. */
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
      if (d.quadro && Array.isArray(d.quadro.pages) && d.quadro.pages.length) {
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


/* ================= quadro livre (história) — com páginas ================= */
const BOARD_KEY = chaveLocal('quadro');
const BOARD_OLD = SISTEMA.id === 'cpr' ? 'cpr-quadro-v1' : null; // quadro da versão bem antiga (só do CPR)

function setupBoard() {
  const cv = $('#board-canvas');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const board = $('#board');
  let tool = 'pen', color = '#111111', drawing = false, last = null;
  let saveT = null;
  let topZ = 10; // item tocado por último vem pra frente
  let espessura = 5;
  const desfazer = []; // fotos do quadro antes de cada traço/limpeza
  let bPages = [{ draw: '', items: [] }];
  let bCur = 0;
  // o desenho só é recodificado quando o traço mudou; senão reaproveita o salvo
  // (codificar a tela inteira a cada salvamento era o que deixava o quadro lento)
  let drawDirty = true;

  // carrega as páginas salvas (migra o formato antigo de quadro único)
  try {
    let d = JSON.parse(localStorage.getItem(BOARD_KEY) || 'null');
    if (!d) {
      const old = BOARD_OLD && JSON.parse(localStorage.getItem(BOARD_OLD) || 'null');
      if (old) { d = { cur: 0, pages: [old] }; localStorage.removeItem(BOARD_OLD); }
    }
    if (d && Array.isArray(d.pages) && d.pages.length) {
      bPages = d.pages;
      bCur = Math.min(Math.max(d.cur | 0, 0), bPages.length - 1);
    }
  } catch { /* corrompido — começa do zero */ }

  const toCanvas = (e) => {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (cv.width / r.width), y: (e.clientY - r.top) * (cv.height / r.height) };
  };
  const scheduleBoardSave = () => { clearTimeout(saveT); saveT = setTimeout(saveBoard, 600); };

  // JPEG sobre branco: o fundo do quadro já é branco, então o resultado é igual ao visto,
  // e o JPEG é menor e mais rápido de codificar que PNG/WebP (e vai direto pro PDF sem recodificação)
  function encodeDraw() {
    const c = document.createElement('canvas');
    c.width = cv.width; c.height = cv.height;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(cv, 0, 0);
    return c.toDataURL('image/jpeg', 0.9);
  }
  function snapshot() {
    if (!cv.dataset.sized) return; // quadro nunca exibido: o conteúdo salvo ainda é a verdade
    const items = itensAgora();
    const draw = drawDirty ? encodeDraw() : (bPages[bCur]?.draw || '');
    drawDirty = false;
    bPages[bCur] = { ...(bPages[bCur] || {}), draw, items };
  }
  function itensAgora() {
    return [...board.querySelectorAll('.bimg')].map(w => {
      const base = { x: parseFloat(w.style.left), y: parseFloat(w.style.top), w: parseFloat(w.style.width) };
      if (w.classList.contains('btxt')) {
        const o = { t: 'txt', text: w.querySelector('.bedit').innerText, color: w.querySelector('.bedit').style.color || '', ...base };
        if (w.classList.contains('nota')) o.nota = true;
        return o;
      }
      return { t: 'img', src: w.querySelector('img').src, ...base };
    });
  }
  function guardar() {
    if (!cv.dataset.sized) return;
    const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
    c.getContext('2d').drawImage(cv, 0, 0);
    desfazer.push({ c, items: itensAgora() });
    if (desfazer.length > 12) desfazer.shift();
    $('#bt-undo').disabled = false;
  }
  function persist() {
    try {
      localStorage.setItem(BOARD_KEY, JSON.stringify({ cur: bCur, pages: bPages }));
      scheduleSave(); // atualiza o status "salvo às…"
    } catch { status.textContent = 'Quadro grande demais pro armazenamento do navegador'; }
  }
  function saveBoard() { snapshot(); persist(); }

  function renderPage(i) {
    bCur = Math.max(0, Math.min(i, bPages.length - 1));
    desfazer.length = 0; $('#bt-undo').disabled = true;
    ctx.clearRect(0, 0, cv.width, cv.height);
    drawDirty = false; // a tela agora espelha exatamente o desenho salvo desta página
    board.querySelectorAll('.bimg').forEach(w => w.remove());
    const pg = bPages[bCur] || { draw: '', items: [] };
    if (pg.draw) {
      const im = new Image();
      im.onload = () => ctx.drawImage(im, 0, 0, cv.width, cv.height);
      im.src = pg.draw;
    }
    for (const it of (pg.items || [])) {
      if (it.t === 'txt') addText(it);
      else addImage(it.src, it);
    }
    updateBar();
    persist();
  }
  function updateBar() {
    $('#bp-label').textContent = `Página ${bCur + 1} de ${bPages.length}`;
    const sel = $('#bp-sel');
    sel.replaceChildren(...bPages.map((p, k) => { const o = el('option', '', `${k + 1} · ${p.title || 'Sem título'}`); o.value = k; return o; }));
    sel.value = bCur;
    if (document.activeElement !== $('#bp-title')) $('#bp-title').value = (bPages[bCur] && bPages[bCur].title) || '';
    $('#bp-prev').disabled = bCur === 0;
    $('#bp-next').disabled = bCur === bPages.length - 1;
    $('#bp-del').disabled = bPages.length <= 1;
  }
  function gotoPage(i) {
    if (i === bCur || i < 0 || i >= bPages.length) return;
    snapshot(); // guarda a página atual antes de trocar
    if (!cv.dataset.sized) { bCur = i; updateBar(); persist(); return; }
    renderPage(i);
  }
  $('#bp-prev').addEventListener('click', () => gotoPage(bCur - 1));
  $('#bp-next').addEventListener('click', () => gotoPage(bCur + 1));
  $('#bp-add').addEventListener('click', () => {
    snapshot();
    bPages.push({ draw: '', items: [], title: '' });
    if (!cv.dataset.sized) { bCur = bPages.length - 1; updateBar(); persist(); return; }
    renderPage(bPages.length - 1);
    $('#bp-title').focus();
  });
  $('#bp-del').addEventListener('click', async () => {
    if (bPages.length <= 1) return;
    if (!(await confirmar(`Apagar a página ${bCur + 1} do quadro? Isso não tem volta.`))) return;
    bPages.splice(bCur, 1);
    const alvo = Math.min(bCur, bPages.length - 1);
    if (!cv.dataset.sized) { bCur = alvo; updateBar(); persist(); return; }
    renderPage(alvo);
  });

  // --- desenho ---
  cv.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    guardar();
    drawing = true; drawDirty = true; last = toCanvas(e);
    cv.setPointerCapture(e.pointerId);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = color;
    ctx.lineWidth = tool === 'eraser' ? Math.max(30, espessura * 3) : espessura;
    ctx.beginPath(); ctx.moveTo(last.x, last.y);
    ctx.lineTo(last.x + 0.01, last.y + 0.01); ctx.stroke(); // ponto único
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const p = toCanvas(e);
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    last = p;
  });
  const endStroke = () => { if (drawing) { drawing = false; scheduleBoardSave(); } };
  cv.addEventListener('pointerup', endStroke);
  cv.addEventListener('pointercancel', endStroke);

  // --- ferramentas ---
  const setTool = (t) => {
    tool = t;
    $('#bt-pen').classList.toggle('active', t === 'pen');
    $('#bt-eraser').classList.toggle('active', t === 'eraser');
  };
  $('#bt-pen').addEventListener('click', () => setTool('pen'));
  $('#bt-eraser').addEventListener('click', () => setTool('eraser'));
  $('#bt-c1').addEventListener('click', () => { color = '#111111'; setTool('pen'); });
  $('#bt-c2').addEventListener('click', () => { color = corDaFicha(); setTool('pen'); });
  $('#bt-cor').addEventListener('input', (e) => { color = e.target.value; $('#bt-cor-lbl i').style.background = color; setTool('pen'); });
  const TRACOS = [[3, 'fino'], [5, 'médio'], [10, 'grosso'], [18, 'marcador']];
  $('#bt-traco').addEventListener('click', () => {
    const k = (TRACOS.findIndex((t) => t[0] === espessura) + 1) % TRACOS.length;
    espessura = TRACOS[k][0];
    $('#bt-traco').textContent = `Traço: ${TRACOS[k][1]}`;
  });
  $('#bt-undo').addEventListener('click', () => {
    const s = desfazer.pop();
    if (!s) return;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(s.c, 0, 0);
    board.querySelectorAll('.bimg').forEach(w => w.remove());
    for (const it of s.items) { if (it.t === 'txt') addText(it); else addImage(it.src, it); }
    drawDirty = true;
    $('#bt-undo').disabled = !desfazer.length;
    scheduleBoardSave();
  });
  $('#bt-nota').addEventListener('click', () => { guardar(); addText(null, { nota: true }); scheduleBoardSave(); });
  $('#bp-sel').addEventListener('change', (e) => gotoPage(+e.target.value));
  $('#bp-title').addEventListener('input', (e) => {
    if (!bPages[bCur]) bPages[bCur] = { draw: '', items: [] };
    bPages[bCur].title = e.target.value;
    const o = $('#bp-sel').options[bCur];
    if (o) o.textContent = `${bCur + 1} · ${e.target.value || 'Sem título'}`;
    persist();
  });
  $('#bp-title').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });
  $('#bt-clear').addEventListener('click', async () => {
    if (!(await confirmar('Limpar a página atual do quadro (desenhos, textos e imagens)?'))) return;
    guardar();
    drawDirty = true;
    ctx.clearRect(0, 0, cv.width, cv.height);
    board.querySelectorAll('.bimg').forEach(w => w.remove());
    saveBoard();
  });

  // --- imagens móveis ---
  $('#bt-img').addEventListener('click', () => $('#board-file').click());
  $('#board-file').addEventListener('change', (e) => {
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
        guardar(); addImage(src);
        scheduleBoardSave();
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  });

  function addImage(src, pos) {
    const w = el('div', 'bimg');
    const im = el('img'); im.src = src; im.alt = 'Imagem do quadro'; im.draggable = false;
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = 'Remover imagem';
    const rsz = el('span', 'brsz');
    w.append(im, del, rsz);
    const nI = board.querySelectorAll('.bimg').length;
    w.style.left = `${pos ? pos.x : 660 + (nI % 6) * 50}px`;
    w.style.top = `${pos ? pos.y : 240 + (nI % 6) * 50}px`;
    w.style.width = `${pos ? pos.w : 560}px`;
    board.append(w);

    del.addEventListener('click', () => { w.remove(); scheduleBoardSave(); });
    w.addEventListener('pointerdown', (e) => { if (e.target === del || e.target === rsz) return; startDrag(e, w, w); });
    rsz.addEventListener('pointerdown', (e) => e.stopImmediatePropagation(), true);
    resizify(rsz, w);
  }

  function startDrag(e, w, captureEl) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    w.classList.add('moving');
    w.style.zIndex = ++topZ;
    const s = board.getBoundingClientRect().width / cv.width;
    const sx = e.clientX, sy = e.clientY, ox = parseFloat(w.style.left), oy = parseFloat(w.style.top);
    captureEl.setPointerCapture(e.pointerId);
    const mv = (ev) => {
      w.style.left = `${ox + (ev.clientX - sx) / s}px`;
      w.style.top = `${oy + (ev.clientY - sy) / s}px`;
    };
    const up = () => {
      w.classList.remove('moving');
      captureEl.removeEventListener('pointermove', mv);
      captureEl.removeEventListener('pointerup', up);
      captureEl.removeEventListener('pointercancel', up);
      scheduleBoardSave();
    };
    captureEl.addEventListener('pointermove', mv);
    captureEl.addEventListener('pointerup', up);
    captureEl.addEventListener('pointercancel', up);
  }

  function dragify(handle, w) {
    handle.addEventListener('pointerdown', (e) => startDrag(e, w, handle));
  }

  function resizify(rsz, w) {
    rsz.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      w.classList.add('moving');
      const s = board.getBoundingClientRect().width / cv.width;
      const sx = e.clientX, ow = parseFloat(w.style.width);
      rsz.setPointerCapture(e.pointerId);
      const mv = (ev) => { w.style.width = `${Math.max(120, ow + (ev.clientX - sx) / s)}px`; };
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

  // --- blocos de texto móveis ---
  $('#bt-text').addEventListener('click', () => { guardar(); addText(); scheduleBoardSave(); });

  function addText(pos, opts) {
    const w = el('div', 'bimg btxt');
    const ehNota = !!((pos && pos.nota) || (opts && opts.nota));
    if (ehNota) w.classList.add('nota');
    const grip = el('span', 'bgrip', '<i class="ic ic-arrastar" aria-hidden="true"></i>');
    const edit = el('div', 'bedit');
    edit.contentEditable = 'true';
    edit.setAttribute('aria-label', 'Bloco de texto do quadro');
    edit.innerText = pos ? (pos.text || '') : (ehNota ? 'Pista…' : 'Escreve aqui…');
    if (pos && pos.color) edit.style.color = pos.color;
    else if (!pos) edit.style.color = ehNota ? '#111111' : color;
    const del = el('button', 'bdel', '<i class="ic ic-remover" aria-hidden="true"></i>'); del.type = 'button'; del.title = 'Remover texto';
    const rsz = el('span', 'brsz');
    w.append(grip, edit, del, rsz);
    const nT = board.querySelectorAll('.bimg').length;
    w.style.left = `${pos ? pos.x : 180 + (nT % 6) * 50}px`;
    w.style.top = `${pos ? pos.y : 220 + (nT % 6) * 50}px`;
    w.style.width = `${pos ? pos.w : (ehNota ? 320 : 480)}px`;
    board.append(w);
    del.addEventListener('click', () => { w.remove(); scheduleBoardSave(); });
    edit.addEventListener('input', scheduleBoardSave);
    edit.addEventListener('keydown', (e) => { e.stopPropagation(); });
    edit.addEventListener('pointerdown', () => { w.style.zIndex = ++topZ; });
    dragify(grip, w);
    resizify(rsz, w);
    if (!pos) { // texto novo: já entra em edição (foco imediato, senão a barra de espaço re-dispara o botão)
      edit.focus();
      document.getSelection()?.selectAllChildren(edit);
    }
  }

  window.__clearBoard = () => {
    bPages = [{ draw: '', items: [] }];
    bCur = 0;
    drawDirty = false;
    localStorage.removeItem(BOARD_KEY);
    if (cv.dataset.sized) { ctx.clearRect(0, 0, cv.width, cv.height); board.querySelectorAll('.bimg').forEach(w => w.remove()); }
    updateBar();
  };
  window.__boardPages = () => { snapshot(); return bPages; };
  window.__boardData = () => { snapshot(); persist(); return { cur: bCur, pages: bPages }; };

  // o quadro fica numa página oculta: mede e renderiza só na primeira exibição
  // (redimensionar o canvas apaga o conteúdo; depois disso ele fica vivo no DOM)
  window.__boardShow = () => {
    if (cv.dataset.sized) return;
    const sheet = cv.closest('.sheet');
    const sc = sheet.getBoundingClientRect().width / 1920 || 1;
    const r = board.getBoundingClientRect();
    if (r.width < 10) return;
    cv.width = Math.round(r.width / sc);
    cv.height = Math.round(r.height / sc);
    cv.dataset.sized = '1';
    renderPage(bCur);
  };

  updateBar();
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

/* ================= anotações (editor tipo word) — com páginas ================= */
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
  function saveNotes() { snapshot(); persist(); }

  function renderPage(i) {
    nCur = Math.max(0, Math.min(i, nPages.length - 1));
    const pg = nPages[nCur] || { html: '', imgs: [] };
    edit.innerHTML = pg.html || '';
    pad.querySelectorAll('.nimg').forEach(w => w.remove());
    for (const im of (pg.imgs || [])) addImg(im.src, im);
    updateBar();
    persist();
  }
  function updateBar() {
    $('#np-label').textContent = `Página ${nCur + 1} de ${nPages.length}`;
    const sel = $('#np-sel');
    sel.replaceChildren(...nPages.map((p, k) => { const o = el('option', '', `${k + 1} · ${p.title || 'Sem título'}`); o.value = k; return o; }));
    sel.value = nCur;
    if (document.activeElement !== $('#np-title')) $('#np-title').value = nPages[nCur].title || '';
    $('#np-prev').disabled = nCur === 0;
    $('#np-next').disabled = nCur === nPages.length - 1;
    $('#np-del').disabled = nPages.length <= 1;
  }
  function gotoPage(i) {
    if (i === nCur || i < 0 || i >= nPages.length) return;
    snapshot();
    renderPage(i);
  }
  $('#np-prev').addEventListener('click', () => gotoPage(nCur - 1));
  $('#np-next').addEventListener('click', () => gotoPage(nCur + 1));
  $('#np-add').addEventListener('click', () => {
    escolherModelo('Nova página', (m) => {
      snapshot();
      nPages.push({ html: modeloHTML(m), imgs: [], title: m.titulo(), tipo: m.tipo });
      renderPage(nPages.length - 1);
      if (m.campos && nPages[nCur].title.endsWith('— ')) { $('#np-title').focus(); } else edit.focus();
    });
  });
  $('#np-sel').addEventListener('change', (e) => gotoPage(+e.target.value));
  $('#np-title').addEventListener('input', (e) => {
    nPages[nCur].title = e.target.value;
    const o = $('#np-sel').options[nCur];
    if (o) o.textContent = `${nCur + 1} · ${e.target.value || 'Sem título'}`;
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
        b.addEventListener('click', () => { j.fechar(); gotoPage(k); });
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
    nPages.splice(nCur, 1);
    renderPage(Math.min(nCur, nPages.length - 1));
  });

  // --- formatação (pointerdown com preventDefault mantém a seleção do texto) ---
  try { document.execCommand('styleWithCSS', false, true); } catch { /* ok */ }
  for (const b of document.querySelectorAll('.notes-tools .btool')) {
    b.addEventListener('pointerdown', (e) => e.preventDefault());
  }
  for (const b of document.querySelectorAll('.notes-tools .fmt')) {
    b.addEventListener('click', () => { document.execCommand(b.dataset.cmd, false, null); scheduleNotesSave(); });
  }
  $('#nt-big').addEventListener('click', () => { document.execCommand('fontSize', false, '7'); scheduleNotesSave(); });
  $('#nt-small').addEventListener('click', () => { document.execCommand('fontSize', false, '3'); scheduleNotesSave(); });
  $('#nt-c1').addEventListener('click', () => { document.execCommand('foreColor', false, '#111111'); scheduleNotesSave(); });
  $('#nt-c2').addEventListener('click', () => { document.execCommand('foreColor', false, corDaFicha()); scheduleNotesSave(); });
  $('#nt-clearfmt').addEventListener('click', () => { document.execCommand('removeFormat', false, null); scheduleNotesSave(); });
  edit.addEventListener('input', scheduleNotesSave);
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
  view.addEventListener('scroll', () => {
    if (!scrollMode || scrollTick) return;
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

/* ================= Criação rápida (Cyberpunk RED): Pacote Completo (Calculado) =================
   Guia em 6 passos (Papel, Lifepath, Atributos, Perícias, Compras, Pronto) aberto pelo grupo "Criação rápida" do
   menu ☰. O site faz as contas e confere os limites do método Calculado (pontos de atributo, 86 de perícia, perícia
   x2 custa dobrado, básicas no mínimo 2, atributos derivados) e mostra a página do livro de cada passo, tirada do
   PDF que a pessoa carregou em Livros. Nada das tabelas do livro fica no site: só os nomes que estão na ficha
   oficial e os números de regra. No fim, "Preencher a ficha" grava tudo de uma vez (pergunta antes de trocar o
   que já estava preenchido). */
(function criacaoRapida() {
  const grupo = $('#menu [data-fold="fold-criacao"]'), corpoMenu = $('#fold-criacao');
  if (!grupo) return;
  if (SISTEMA.id !== 'cpr') { grupo.hidden = true; corpoMenu.hidden = true; return; }

  // ---------- regras e nomes (página impressa do livro de regras em cada referência) ----------
  const ATRS = [['INT', 'INT'], ['REF', 'REF'], ['DES', 'DES'], ['TEC', 'TEC'], ['COOL', 'CAR'], ['FVO', 'VON'], ['SOR', 'SOR'], ['MOV', 'MOV'], ['TCO', 'BODY'], ['EMP', 'EMP']];
  const ROT = Object.fromEntries(ATRS);
  const NIVEIS = [[50, 'Coadjuvante'], [62, 'Iniciante (padrão)'], [70, 'Coadjuvante maior'], [75, 'Herói menor'], [80, 'Herói maior']];
  const ATR_MIN = 2, ATR_MAX = 8, PER_PONTOS = 86, PER_MAX = 6, PER_BASICA = 2, PAPEL_NIVEL = 4, LINGUA_NIVEL = 4;
  const DINHEIRO = 2550, MODA = 800;
  // [Papel, habilidade do Papel, página do Lifepath do Papel]
  const PAPEIS = [
    ['Rockerboy', 'Impacto Carismático', 54], ['Solo', 'Consciência de Combate', 55], ['Netrunner', 'Interface', 56],
    ['Tech', 'Artífice', 58], ['Medtech', 'Medicina', 60], ['Mídia', 'Credibilidade', 62], ['Exec', 'Trabalho em Equipe', 63],
    ['Lawman', 'Reforços', 65], ['Fixer', 'Operador', 66], ['Nômade', 'Moto', 68],
  ];
  // [campo do nível, nome, atributo, marca] — marca: 'b' básica (mínimo 2), 'x2' custa dobrado, 'n:<campo do nome>'
  // perícia com nome escrito pela pessoa; 'lingua' é a língua de origem (4 níveis de graça, do Lifepath)
  const PERICIAS = [
    ['Atenção', [['NVL 1 ATENÇÃO', 'Concentração', 'FVO', 'b'], ['NVL 2 ATENÇÃO', 'Ocultar/Revelar Objeto', 'INT'], ['NVL 3 ATENÇÃO', 'Leitura Labial', 'INT'], ['NVL 4 ATENÇÃO', 'Percepção', 'INT', 'b'], ['NVL 5 ATENÇÃO', 'Rastrear', 'INT']]],
    ['Corporais', [['NVL 6 CORPORAIS', 'Atletismo', 'DES', 'b'], ['NVL 7 CORPORAIS', 'Contorcionismo', 'DES'], ['NVL 8 CORPORAIS', 'Dançar', 'DES'], ['NVL 9 CORPORAIS', 'Resistência', 'FVO'], ['NVL 10 CORPORAIS', 'Resistência à Tortura/Drogas', 'FVO'], ['NVL 11 CORPORAIS', 'Furtividade', 'DES', 'b']]],
    ['Condução', [['NVL 12 CONDUÇÃO', 'Dirigir Veículo Terrestre', 'REF'], ['NVL 13 CONDUÇÃO', 'Pilotar Veículo Aéreo', 'REF', 'x2'], ['NVL 14 CONDUÇÃO', 'Pilotar Veículo Marítimo', 'REF'], ['NVL 15 CONDUÇÃO', 'Motocicleta', 'REF']]],
    ['Educação', [['NVL 16 EDUCAÇÃO A', 'Contabilidade', 'INT'], ['NVL 17 EDUCAÇÃO A', 'Lidar com Animais', 'INT'], ['NVL 18 EDUCAÇÃO A', 'Burocracia', 'INT'], ['NVL 19 EDUCAÇÃO A', 'Negócios', 'INT'], ['NVL 20 EDUCAÇÃO A', 'Composição', 'INT'], ['NVL 21 EDUCAÇÃO A', 'Criminologia', 'INT'], ['NVL 22 EDUCAÇÃO A', 'Criptografia', 'INT'], ['NVL 23 EDUCAÇÃO A', 'Dedução', 'INT'], ['NVL 24 EDUCAÇÃO A', 'Educação', 'INT', 'b'], ['NVL 25 EDUCAÇÃO A', 'Apostar', 'INT'],
      ['NVL SUB IDIOMA DAS RUAS', 'Idioma: Idioma das Ruas', 'INT', 'b'], ['NVL SUB IDIOMA 1', 'Idioma de origem', 'INT', 'lingua'], ['NVL SUB IDIOMA 2', 'Idioma', 'INT', 'n:IDIOMA 2'],
      ['NVL 29 EDUCAÇÃO B', 'Pesquisa em Biblioteca', 'INT'], ['NVL SUB SUA CASA', 'Especialista Local: Sua casa', 'INT', 'b'], ['NVL SUB ESPECIALISTA LOCAL 1', 'Especialista Local', 'INT', 'n:ESPECIALISTA LOCAL 1'], ['NVL SUB ESPECIALISTA LOCAL 2', 'Especialista Local', 'INT', 'n:ESPECIALISTA LOCAL 2'],
      ['NVL SUB CIÊNCIA 1', 'Ciência', 'INT', 'n:CIÊNCIA 1'], ['NVL SUB CIÊNCIA 2', 'Ciência', 'INT', 'n:CIÊNCIA 2'], ['NVL 35 EDUCAÇÃO B', 'Estratégia', 'INT'], ['NVL 36 EDUCAÇÃO B', 'Sobrevivência', 'INT']]],
    ['Luta', [['NVL 37 LUTA', 'Briga', 'DES', 'b'], ['NVL 38 LUTA', 'Evasão', 'DES', 'b'], ['NVL 39 LUTA', 'Artes Marciais', 'DES', 'x2'], ['NVL 40 LUTA', 'Armas Brancas', 'DES']]],
    ['Performance', [['NVL 41 PERFORMANCE', 'Atuação', 'COOL'], ['NVL SUB INSTRUMENTO 1', 'Tocar Instrumento', 'TEC', 'n:INSTRUMENTO 1'], ['NVL SUB INSTRUMENTO 2', 'Tocar Instrumento', 'TEC', 'n:INSTRUMENTO 2']]],
    ['Armas', [['NVL 44 ARMAS A', 'Arqueirismo', 'REF'], ['NVL 45 ARMAS A', 'Automática', 'REF', 'x2'], ['NVL 46 ARMAS A', 'Armas Curtas', 'REF'], ['NVL 47 ARMAS B', 'Armas Pesadas', 'REF', 'x2'], ['NVL 48 ARMAS B', 'Fuzil', 'REF']]],
    ['Sociais', [['NVL 49 SOCIAIS', 'Suborno', 'COOL'], ['NVL 50 SOCIAIS', 'Oratória', 'EMP', 'b'], ['NVL 51 SOCIAIS', 'Percepção Humana', 'EMP', 'b'], ['NVL 52 SOCIAIS', 'Interrogatório', 'COOL'], ['NVL 53 SOCIAIS', 'Persuasão', 'COOL', 'b'], ['NVL 54 SOCIAIS', 'Cuidados Pessoais', 'COOL'], ['NVL 55 SOCIAIS', 'Malandragem', 'COOL'], ['NVL 56 SOCIAIS', 'Negociação', 'COOL'], ['NVL 57 SOCIAIS', 'Roupa e Estilo', 'COOL']]],
    ['Técnicas', [['NVL 58 TÉCNICAS', 'Tecnologia de Veículos Aéreos', 'TEC'], ['NVL 59 TÉCNICAS', 'Tecnologia Básica', 'TEC'], ['NVL 60 TÉCNICAS', 'Cibertecnologia', 'TEC'], ['NVL 61 TÉCNICAS', 'Demolições', 'TEC', 'x2'], ['NVL 62 TÉCNICAS', 'Eletrônica/Tec. de Segurança', 'TEC', 'x2'], ['NVL 63 TÉCNICAS', 'Primeiros Socorros', 'TEC', 'b'], ['NVL 64 TÉCNICAS', 'Falsificação', 'TEC'], ['NVL 65 TÉCNICAS', 'Tecnologia de Veículo Terrestre', 'TEC'], ['NVL 66 TÉCNICAS', 'Pintar/Desenhar/Esculpir', 'TEC'], ['NVL 67 TÉCNICAS', 'Medicamentos', 'TEC', 'x2'], ['NVL 68 TÉCNICAS', 'Fotografia e Filmagem', 'TEC'], ['NVL 69 TÉCNICAS', 'Arrombamento', 'TEC'], ['NVL 70 TÉCNICAS', 'Furto', 'TEC'], ['NVL 71 TÉCNICAS', 'Tecnologia de Veículo Marítimo', 'TEC'], ['NVL 72 TÉCNICAS', 'Tecnologia de Armas/Armeiro', 'TEC']]],
  ];
  const TODAS = PERICIAS.flatMap(([, l]) => l);
  const ehBasica = (p) => p[3] === 'b', custoDe = (p) => (p[3] === 'x2' ? 2 : 1), nomeDe = (p) => (p[3] && p[3].startsWith('n:') ? p[3].slice(2) : null);
  const PASSOS = ['Papel', 'Lifepath', 'Atributos', 'Perícias', 'Compras', 'Pronto'];

  // ---------- estado (fica guardado enquanto a página está aberta: fechar e abrir continua de onde parou) ----------
  let est;
  function zerar() {
    est = { passo: 0, nome: '', papel: null, lingua: '', pool: 62, atr: {}, per: {}, nomes: {}, dinheiro: true };
    for (const [k] of ATRS) est.atr[k] = 6;
    for (const p of TODAS) if (ehBasica(p)) est.per[p[0]] = PER_BASICA;
  }
  zerar();
  const atrUsados = () => ATRS.reduce((s, [k]) => s + est.atr[k], 0);
  const perUsados = () => TODAS.reduce((s, p) => (p[3] === 'lingua' ? s : s + (est.per[p[0]] || 0) * custoDe(p)), 0);
  function derivados() {
    const pv = 10 + 5 * Math.ceil((est.atr.TCO + est.atr.FVO) / 2);
    return { pv, ferido: Math.ceil(pv / 2), morte: est.atr.TCO, hum: est.atr.EMP * 10 };
  }

  // ---------- DOM ----------
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
    return e;
  }
  let raiz = null, corpo = null, passosNav = null, btVoltar = null, btSeguir = null, livroBox = null, volta = null;

  function montar() {
    raiz = h('div', { class: 'sk-cria', id: 'sk-cria', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sk-cria-tit', hidden: true });
    passosNav = h('ol', { class: 'sk-cria-passos' });
    corpo = h('div', { class: 'sk-cria-corpo' });
    btVoltar = h('button', { type: 'button', class: 'sk-cria-bt', onclick: () => ir(est.passo - 1) }, icone('anterior'), h('span', { text: 'Voltar' }));
    btSeguir = h('button', { type: 'button', class: 'sk-cria-bt pri', onclick: () => (est.passo === PASSOS.length - 1 ? aplicar() : ir(est.passo + 1)) });
    raiz.append(h('div', { class: 'sk-cria-folha' },
      h('div', { class: 'sk-cria-topo' },
        h('h2', { id: 'sk-cria-tit' }, h('small', { text: 'Criação rápida' }), 'Pacote Completo'),
        h('button', { type: 'button', class: 'sk-cria-x', 'aria-label': 'Fechar a criação rápida', title: 'Fechar', onclick: () => fechar() }, icone('fechar'))),
      passosNav, corpo,
      h('div', { class: 'sk-cria-rodape' }, btVoltar, btSeguir)));
    document.body.append(raiz);
    volta = h('button', { type: 'button', class: 'sk-cria-volta', hidden: true, onclick: () => abrir() }, icone('anterior'), h('span', { text: 'Voltar pra criação' }));
    document.body.append(volta);
    aoEsc(45, () => { if (!raiz || raiz.hidden) return false; fechar(); return true; });
  }

  function abrir() {
    if (!raiz) montar();
    openMenu(false);
    volta.hidden = true;
    raiz.hidden = false;
    document.body.classList.add('sk-criando');
    pintar();
    requestAnimationFrame(() => { const f = raiz.querySelector('.sk-cria-corpo button, .sk-cria-corpo input'); if (f) f.focus(); });
  }
  function fechar(manter = false) {
    if (!raiz) return;
    raiz.hidden = true;
    document.body.classList.remove('sk-criando');
    if (manter) volta.hidden = false;
  }
  function ir(n) { est.passo = Math.max(0, Math.min(PASSOS.length - 1, n)); pintar(); corpo.scrollTop = 0; const t = corpo.querySelector('h3'); if (t) t.focus(); }

  // ---------- os passos ----------
  function pintar() {
    passosNav.replaceChildren(...PASSOS.map((n, i) => h('li', { class: i === est.passo ? 'on' : i < est.passo ? 'feito' : null },
      h('button', { type: 'button', 'aria-current': i === est.passo ? 'step' : null, disabled: (i > 0 && !est.papel) || null, onclick: () => ir(i) }, h('b', { text: String(i + 1) }), h('span', { text: n })))));
    livroBox = null;
    corpo.replaceChildren(...[passoPapel, passoLifepath, passoAtributos, passoPericias, passoCompras, passoPronto][est.passo]());
    btVoltar.disabled = est.passo === 0;
    const fim = est.passo === PASSOS.length - 1;
    btSeguir.replaceChildren(h('span', { text: fim ? 'Preencher a ficha' : 'Próximo' }), icone(fim ? 'concluido' : 'proximo'));
    btSeguir.disabled = !est.papel;
  }
  const titulo = (t, txt) => [h('h3', { tabindex: '-1', text: t }), txt ? h('p', { class: 'sk-cria-txt', text: txt }) : null];
  // referências ao livro: cada botão mostra a página aqui mesmo (do PDF carregado em Livros)
  function noLivro(refs) {
    livroBox = h('div', { class: 'sk-cria-livro', 'aria-live': 'polite' });
    return h('div', { class: 'sk-cria-refs' },
      h('p', { class: 'sk-cria-refs-tit', text: 'No livro de regras' }),
      h('div', { class: 'sk-cria-refs-bts' }, refs.map(([nome, pag]) => h('button', { type: 'button', class: 'sk-cria-ref', onclick: (e) => verPagina(pag, e.currentTarget) }, h('span', { text: nome }), h('b', { text: 'pág. ' + pag })))),
      livroBox);
  }

  function passoPapel() {
    const nome = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 60, placeholder: 'Nome do personagem (dá pra deixar pra depois)', 'aria-label': 'Nome do personagem', value: est.nome });
    nome.addEventListener('input', () => { est.nome = nome.value; });
    const grade = h('div', { class: 'sk-cria-papeis', role: 'radiogroup', 'aria-label': 'Papel' }, PAPEIS.map(([p, hab]) => h('button', {
      type: 'button', role: 'radio', class: 'sk-cria-papel' + (est.papel === p ? ' on' : ''), 'aria-checked': est.papel === p ? 'true' : 'false',
      onclick: () => { est.papel = p; pintar(); requestAnimationFrame(() => { const b = corpo.querySelector('.sk-cria-papel.on'); if (b) b.focus(); }); },
    }, h('b', { text: p }), h('small', { text: hab }))));
    return [...titulo('Escolha o Papel', `O Papel é a profissão do personagem em Night City. A habilidade do Papel começa no nível ${PAPEL_NIVEL}.`),
      nome, grade, noLivro([['Os Papéis', 29]])];
  }

  function passoLifepath() {
    const pp = PAPEIS.find(([p]) => p === est.papel);
    const lingua = h('input', { class: 'sk-cria-in', type: 'text', maxlength: 40, placeholder: 'Ex.: Inglês, Japonês, Espanhol…', 'aria-label': 'Língua da sua origem cultural', value: est.lingua });
    lingua.addEventListener('input', () => { est.lingua = lingua.value; });
    return [...titulo('Lifepath', 'Role (ou escolha) a história do personagem no livro: origem, personalidade, família, amigos, amores e inimigos. Ela vai nos campos da página 2 da ficha.'),
      h('label', { class: 'sk-cria-campo' }, h('span', { text: `Língua da sua origem cultural (entra como Idioma no nível ${LINGUA_NIVEL}, de graça)` }), lingua),
      noLivro([['Lifepath', 43], ...(pp ? [[`Lifepath de ${pp[0]}`, pp[2]]] : [])])];
  }

  function stepper(valor, min, max, podeMais, mudar, rotulo) {
    const v = h('output', { class: 'sk-cria-v', text: String(valor) });
    const menos = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': `Diminuir ${rotulo}`, disabled: valor <= min || null, onclick: () => mudar(-1) }, icone('menos'));
    const mais = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': `Aumentar ${rotulo}`, disabled: valor >= max || !podeMais || null, onclick: () => mudar(1) }, icone('mais'));
    return h('span', { class: 'sk-cria-stepper' }, menos, v, mais);
  }
  // repinta o passo mantendo o foco no mesmo botão (os botões de + e − são refeitos)
  function repintarFoco(sel) {
    const ativo = document.activeElement, rot = ativo && ativo.getAttribute('aria-label');
    pintar();
    const alvo = rot && corpo.querySelector(`${sel}[aria-label="${CSS.escape(rot)}"]`);
    if (alvo && !alvo.disabled) { alvo.focus(); return; }
    // chegou no limite: o foco vai pro botão do outro lado (o de diminuir, se não dá mais pra aumentar)
    const oposto = rot && (rot.startsWith('Aumentar') ? rot.replace(/^Aumentar/, 'Diminuir') : rot.replace(/^Diminuir/, 'Aumentar'));
    const outro = oposto && corpo.querySelector(`${sel}[aria-label="${CSS.escape(oposto)}"]`);
    if (outro) outro.focus();
  }

  function passoAtributos() {
    const usados = atrUsados(), sobra = est.pool - usados, d = derivados();
    const nivel = h('select', { class: 'sk-cria-sel', 'aria-label': 'Pontos de atributo (o mestre decide)' }, NIVEIS.map(([n, nome]) => h('option', { value: String(n), selected: n === est.pool || null, text: `${n} pontos · ${nome}` })));
    nivel.addEventListener('change', () => { est.pool = +nivel.value; pintar(); });
    const lista = h('div', { class: 'sk-cria-atrs' }, ATRS.map(([k, rot]) => h('div', { class: 'sk-cria-atr' },
      h('b', { text: rot }),
      stepper(est.atr[k], ATR_MIN, ATR_MAX, sobra > 0, (dd) => { est.atr[k] = Math.max(ATR_MIN, Math.min(ATR_MAX, est.atr[k] + dd)); repintarFoco('.sk-cria-st'); }, rot))));
    return [...titulo('Atributos', `Divida os pontos entre os 10 atributos. Cada um fica entre ${ATR_MIN} e ${ATR_MAX}.`),
      h('div', { class: 'sk-cria-linha' }, nivel, h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: () => { const base = Math.max(ATR_MIN, Math.min(ATR_MAX, Math.floor(est.pool / ATRS.length))); for (const [k] of ATRS) est.atr[k] = base; pintar(); } }, h('span', { text: 'Igual em todos' }))),
      contador(usados, est.pool, 'pontos de atributo'),
      lista,
      h('div', { class: 'sk-cria-deriv', 'aria-label': 'Calculados a partir dos atributos' },
        deriv('Pontos de Vida', d.pv, '10 + 5 × (BODY + VON) ÷ 2, arredondado pra cima'), deriv('Gravemente Ferido', d.ferido, 'metade dos Pontos de Vida'),
        deriv('Resistência à Morte', d.morte, 'igual ao BODY'), deriv('Humanidade', d.hum, 'EMP × 10')),
      noLivro([['O que é cada atributo', 72], ['Pacote Completo', 78], ['Atributos derivados', 79]])];
  }
  const deriv = (nome, v, como) => h('div', { class: 'sk-cria-d', title: como }, h('small', { text: nome }), h('b', { text: String(v) }), h('span', { text: como }));
  function contador(usados, total, oque) {
    const sobra = total - usados;
    return h('p', { class: 'sk-cria-cont' + (sobra < 0 ? ' passou' : sobra === 0 ? ' certo' : ''), role: 'status' },
      h('b', { text: `${usados} de ${total}` }), ` ${oque} · `, h('span', { text: sobra === 0 ? 'todos usados' : sobra > 0 ? `faltam ${sobra}` : `passou ${-sobra}` }));
  }

  function passoPericias() {
    const usados = perUsados(), sobra = PER_PONTOS - usados;
    const grupos = PERICIAS.map(([cat, lista]) => h('section', { class: 'sk-cria-cat' }, h('h4', { text: cat }), lista.map((p) => {
      const [k, nome, atr, marca] = p, campoNome = nomeDe(p);
      if (marca === 'lingua') {
        return h('div', { class: 'sk-cria-per fixa' }, h('span', { class: 'sk-cria-pn' }, `Idioma: ${est.lingua || 'língua de origem'}`, h('i', { text: 'de graça, do Lifepath' })),
          h('span', { class: 'sk-cria-base', text: `${ROT[atr]} ${est.atr[atr]} + ${LINGUA_NIVEL} = ${est.atr[atr] + LINGUA_NIVEL}` }), h('span', { class: 'sk-cria-stepper' }, h('output', { class: 'sk-cria-v', text: String(LINGUA_NIVEL) })));
      }
      const nv = est.per[k] || 0, min = ehBasica(p) ? PER_BASICA : 0, custo = custoDe(p);
      let entrada = null;
      if (campoNome) {
        entrada = h('input', { class: 'sk-cria-in mini', type: 'text', maxlength: 30, placeholder: 'qual?', 'aria-label': `${nome}: qual`, value: est.nomes[campoNome] || '' });
        entrada.addEventListener('input', () => { est.nomes[campoNome] = entrada.value; });
      }
      const rot = campoNome ? `${nome} (${campoNome.slice(-1)})` : nome;
      return h('div', { class: 'sk-cria-per' + (nv ? ' tem' : '') },
        h('span', { class: 'sk-cria-pn' }, nome, entrada, ehBasica(p) ? h('i', { class: 'bas', text: 'básica' }) : null, custo === 2 ? h('i', { class: 'x2', text: 'x2' }) : null),
        h('span', { class: 'sk-cria-base', text: nv ? `${ROT[atr]} ${est.atr[atr]} + ${nv} = ${est.atr[atr] + nv}` : ROT[atr] }),
        stepper(nv, min, PER_MAX, sobra >= custo, (dd) => { est.per[k] = Math.max(min, Math.min(PER_MAX, nv + dd)); repintarFoco('.sk-cria-st'); }, rot));
    })));
    return [...titulo('Perícias', `Você tem ${PER_PONTOS} pontos. Cada nível custa 1 ponto (as marcadas x2 custam 2). As 13 básicas começam no nível ${PER_BASICA}, que é o mínimo delas; nenhuma passa de ${PER_MAX}.`),
      h('div', { class: 'sk-cria-fixo' }, contador(usados, PER_PONTOS, 'pontos de perícia')),
      ...grupos, noLivro([['Lista de perícias', 81], ['Perícias no Pacote Completo', 90]])];
  }

  function passoCompras() {
    const din = h('input', { type: 'checkbox', checked: est.dinheiro || null });
    din.addEventListener('change', () => { est.dinheiro = din.checked; });
    return [...titulo('Compras', 'No Pacote Completo você compra tudo com dinheiro, na lista do livro, e anota na ficha.'),
      h('div', { class: 'sk-cria-grana' },
        h('div', null, h('b', { text: `${DINHEIRO.toLocaleString('pt-BR')} eb` }), h('span', { text: 'pra armas, armadura, equipamento e cyberware. O que sobrar fica com você.' })),
        h('div', null, h('b', { text: `${MODA} eb` }), h('span', { text: 'só pra roupas e fashionware. O que não gastar desses some.' }))),
      h('ul', { class: 'sk-cria-dicas' },
        h('li', { text: 'Cada cyberware custa Humanidade: a cada 10 pontos perdidos, a EMP cai 1.' }),
        h('li', { text: 'Deixe dinheiro pro cyberware: ele vem por último no livro, mas sai do mesmo dinheiro.' })),
      h('label', { class: 'sk-cria-check' }, din, h('span', { text: `Pôr ${DINHEIRO.toLocaleString('pt-BR')} eb no campo Dinheiro da ficha (você desconta o que comprar)` })),
      noLivro([['Compras no Pacote Completo', 104], ['Moda grátis', 105], ['Armas', 91], ['Armaduras', 96], ['Equipamento', 99], ['Moda', 102], ['Cyberware', 110], ['Perda de Humanidade', 111]])];
  }

  function passoPronto() {
    const d = derivados(), sa = est.pool - atrUsados(), sp = PER_PONTOS - perUsados();
    const pp = PAPEIS.find(([p]) => p === est.papel);
    const avisos = [
      !est.papel ? 'Falta escolher o Papel (passo 1).' : null,
      sa > 0 ? (sa === 1 ? 'Sobrou 1 ponto de atributo.' : `Sobraram ${sa} pontos de atributo.`) : null,
      sp > 0 ? (sp === 1 ? 'Sobrou 1 ponto de perícia.' : `Sobraram ${sp} pontos de perícia.`) : null,
      !est.lingua.trim() ? 'A língua de origem ficou sem nome (passo 2).' : null,
    ].filter(Boolean);
    const perTxt = TODAS.filter((p) => p[3] !== 'lingua' && (est.per[p[0]] || 0) > (ehBasica(p) ? PER_BASICA : 0))
      .map((p) => `${nomeDe(p) && est.nomes[nomeDe(p)] ? `${p[1]} (${est.nomes[nomeDe(p)]})` : p[1]} ${est.per[p[0]]}`);
    return [...titulo('Pronto', 'Confira e preencha a ficha. Depois dá pra mexer em tudo direto nela.'),
      avisos.length ? h('ul', { class: 'sk-cria-avisos' }, avisos.map((a) => h('li', { text: a }))) : null,
      h('dl', { class: 'sk-cria-resumo' },
        h('dt', { text: 'Personagem' }), h('dd', { text: [est.nome.trim() || 'sem nome', pp ? `${pp[0]} (${pp[1]} ${PAPEL_NIVEL})` : null].filter(Boolean).join(' · ') }),
        h('dt', { text: 'Atributos' }), h('dd', { text: ATRS.map(([k, r]) => `${r} ${est.atr[k]}`).join(' · ') }),
        h('dt', { text: 'Calculados' }), h('dd', { text: `Vida ${d.pv} · Gravemente Ferido ${d.ferido} · Resistência à Morte ${d.morte} · Humanidade ${d.hum}` }),
        h('dt', { text: 'Perícias' }), h('dd', { text: `Básicas no ${PER_BASICA}${perTxt.length ? ' · ' + perTxt.join(' · ') : ''}${est.lingua.trim() ? ` · Idioma ${est.lingua.trim()} ${LINGUA_NIVEL}` : ''}` }),
        h('dt', { text: 'Dinheiro' }), h('dd', { text: est.dinheiro ? `${DINHEIRO.toLocaleString('pt-BR')} eb no campo Dinheiro (+ ${MODA} eb pra moda)` : 'não mexe no campo Dinheiro' }))];
  }

  // ---------- preencher a ficha ----------
  function dados() {
    const d = derivados(), pp = PAPEIS.find(([p]) => p === est.papel), o = {};
    if (est.nome.trim()) o.NOME = est.nome.trim();
    if (pp) { o.PAPEL = pp[0]; o['HABILIDADE DO PAPEL'] = pp[1]; o.NIVEL = String(PAPEL_NIVEL); }
    for (const [k] of ATRS) o[k] = String(est.atr[k]);
    o['SOR TOTAL'] = String(est.atr.SOR); o['EMP TOTAL'] = String(est.atr.EMP);
    o.HUMANIDADE = o['HUMANIDADE TOTAL'] = String(d.hum);
    o['PONTOS DE VIDA'] = o['PONTOS DE VIDA 1'] = String(d.pv);
    o['GRAVEMENTE FERIDO'] = String(d.ferido); o['RESISTÊNCIA A MORTE'] = String(d.morte);
    for (const p of TODAS) {
      if (p[3] === 'lingua') { o['IDIOMA 1'] = est.lingua.trim(); o[p[0]] = est.lingua.trim() ? String(LINGUA_NIVEL) : ''; continue; }
      const nv = est.per[p[0]] || 0;
      o[p[0]] = nv ? String(nv) : '';
      const cn = nomeDe(p);
      if (cn) o[cn] = nv ? (est.nomes[cn] || '').trim() : '';
    }
    if (est.dinheiro) o.DINHEIRO = String(DINHEIRO);
    return o;
  }
  async function aplicar() {
    if (!est.papel) { ir(0); return; }
    const novos = dados(), atual = collect();
    const troca = Object.keys(novos).some((k) => String(atual[k] == null ? '' : atual[k]).trim() !== '' && String(atual[k]) !== novos[k]);
    if (troca && !(await confirmar('A ficha já tem coisas preenchidas. Trocar Papel, atributos, perícias e o resto que a criação preenche pelos valores novos?', 'Preencher'))) return;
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
  async function paginaNoPdf(b, n) {
    const L = LIVROS[b], memo = (achadas[b] = achadas[b] || {});
    if (memo[n]) return memo[n];
    if (!L || !L.local || !window.__livroTextoPag) return n;
    const marca = async (i, v) => { if (i < 1 || i > L.paginas) return false; const t = (await window.__livroTextoPag(b, i)).split(' '); return t[0] === String(v) || t[t.length - 1] === String(v); };
    const perto = async (v) => { for (let d = 0; d <= 14; d++) for (const s of d ? [d, -d] : [0]) if (await marca(v + s, v)) return v + s; return 0; };
    try {
      let i = await perto(n);
      // abertura de capítulo não traz o número: usa o deslocamento da página seguinte ou da anterior
      if (!i) { const v = (await perto(n + 1)) ? n + 1 : (await perto(n - 1)) ? n - 1 : 0; if (v) i = (await perto(v)) - (v - n); }
      return (memo[n] = i > 0 ? i : n);
    } catch { return n; }
  }
  // só os livros com o PDF no aparelho; o padrão é o Livro Básico do Cyberpunk RED (id "red" no registro)
  const livrosComPdf = () => Object.keys(LIVROS).filter((id) => LIVROS[id].local);
  function livroEscolhido() {
    const ids = livrosComPdf();
    if (!ids.length) return null;
    let b = null;
    try { b = localStorage.getItem('sk-cria-livro'); } catch { /* ok */ }
    if (b && ids.includes(b)) return b;
    return ids.includes('red') ? 'red' : ids.find((id) => /b[aá]sico|core|rulebook/i.test(LIVROS[id].nome || '')) || ids[0];
  }
  async function verPagina(n, bt) {
    if (!livroBox) return;
    corpo.querySelectorAll('.sk-cria-ref.on').forEach((x) => x.classList.remove('on'));
    if (bt) bt.classList.add('on');
    const b = livroEscolhido();
    if (!b) {
      livroBox.replaceChildren(h('p', { class: 'sk-cria-sem', text: `Pra ver a página ${n} aqui, adicione o PDF do Livro Básico do Cyberpunk RED na página 6 · Livros da ficha. O arquivo fica só no seu aparelho.` }));
      return;
    }
    const ids = livrosComPdf();
    const sel = ids.length > 1 ? h('select', { class: 'sk-cria-sel', 'aria-label': 'Livro' }, ids.map((id) => h('option', { value: id, selected: id === b || null, text: LIVROS[id].nome }))) : h('b', { text: LIVROS[b].nome });
    if (ids.length > 1) sel.addEventListener('change', () => { try { localStorage.setItem('sk-cria-livro', sel.value); } catch { /* ok */ } verPagina(n, bt); });
    const img = h('img', { class: 'sk-cria-pag', alt: `Página ${n} do livro` });
    const info = h('span', { class: 'sk-cria-pinfo', text: 'Procurando a página…' });
    let atual = n;
    const mostrar = (p) => { atual = Math.max(1, Math.min(LIVROS[b].paginas || p, p)); info.textContent = `pág. ${atual} do PDF`; setLivroSrc(img, b, atual); };
    const ant = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': 'Página anterior', onclick: () => mostrar(atual - 1) }, icone('anterior'));
    const prox = h('button', { type: 'button', class: 'sk-cria-st', 'aria-label': 'Próxima página', onclick: () => mostrar(atual + 1) }, icone('proximo'));
    const leitor = h('button', { type: 'button', class: 'sk-cria-bt mini', onclick: () => { if (!window.__livroAbrir) return; fechar(true); window.__livroAbrir(b, atual); } }, icone('livro'), h('span', { text: 'Abrir no leitor' }));
    livroBox.replaceChildren(h('div', { class: 'sk-cria-lbar' }, sel, ant, info, prox, leitor), img);
    mostrar(await paginaNoPdf(b, n));
  }

  // ---------- menu ----------
  $('#btn-criar-completo').addEventListener('click', abrir);
  window.__criacaoRapida = { abrir, fechar, pintar, estado: () => est, paginaNoPdf, regras: { ATRS, PERICIAS, PAPEIS } };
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
    const bd = el('div', 'board');
    if (pg.draw) {
      const im = el('img'); im.src = pg.draw; im.alt = '';
      im.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
      bd.append(im);
    }
    for (const it of (pg.items || [])) {
      const w = el('div', it.t === 'txt' ? `bimg btxt${it.nota ? ' nota' : ''}` : 'bimg');
      if (it.t === 'txt') {
        const ed2 = el('div', 'bedit');
        ed2.innerText = it.text || '';
        if (it.color) ed2.style.color = it.color;
        w.append(ed2);
      } else {
        const img = el('img'); img.src = it.src; img.alt = '';
        w.append(img);
      }
      w.style.left = `${it.x}px`; w.style.top = `${it.y}px`; w.style.width = `${it.w}px`;
      bd.append(w);
    }
    sheet.append(bd); sc.append(sheet); root.append(sc);
  });

  document.body.append(root);
  document.body.classList.add('pm');
}

window.addEventListener('beforeprint', () => { if (!$('#print-root')) buildPrintPages(); });
window.addEventListener('afterprint', () => { $('#print-root')?.remove(); document.body.classList.remove('pm'); });

// PWA


