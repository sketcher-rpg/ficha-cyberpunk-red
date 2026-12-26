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
    // onde começa cada coluna de cada página (px do desenho): no celular em pé a ficha para numa delas (nucleo/nitidez.js)
    colunas: [[0, 530, 992, 1370], [0, 485, 960, 1370], [0, 540, 845, 1370]],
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
