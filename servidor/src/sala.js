// Sketcher — a lógica da sala ao vivo (uma por sessão), sem nada da Cloudflare: o Durable Object (index.js) e a
// ponte dos testes (tests/ponte_sala.mjs) usam esta mesma classe, cada um com o seu "banco".
//
// Quem fala com a sala já foi conferido antes (token do Firebase + está na mesa): aqui chega `quem` = { uid, mestre }.
// mensagem(quem, dados) devolve { este, todos, alguns }: o que vai só pra quem mandou, o que vai pra sala toda e o que
// vai só pra quem pode ler ({ msg, pode(quem) }: a ficha de um player só pro mestre e pra ele, por exemplo).
//
// Etapa 1 da migração: o chat da mesa. Etapa 2: o quadro da História (textos, imagens, traços e o fundo).
// Etapa 3: os "documentos" da mesa que antes eram do Firestore, com as mesmas regras de quem lê e quem grava:
// cópia da ficha de cada player, fichas e estado do mestre (ordem, ocultas, mortas, favoritas), alertas, ataques e
// o "ao vivo" da sessão (em qual ficha o mestre está, o campo que ele aponta no modo ajuda). Etapa 4: a lista dos
// livros da mesa (o PDF em si fica no servidor de arquivos, arquivos.js). Depois: as reações do chat (os 5 ícones de
// reação do artista; cada pessoa deixa uma por mensagem).

export const CHAT_MAX = 1000; // letras por mensagem (igual à regra antiga do Firestore)
export const CHAT_MOSTRA = 100; // mensagens que vão pra quem entra
export const CHAT_GUARDA = 2000; // mensagens guardadas por sala (as mais antigas saem)
export const REACOES = ['curtir', 'risada', 'choque', 'fogo', 'caveira']; // os ícones de reação do artista
const REACOES_MAX = 200; // pessoas reagindo numa mensagem
export const QUADRO_MAX = 1000; // coisas no quadro (passou disso, o quadro não aceita mais até apagarem algo)
export const QUADRO_LOTE = 100; // coisas por mensagem (levar os recados antigos, apagar com a borracha)
const QUADRO_ENVIO = 400000; // tamanho de cada pedaço do quadro mandado pra quem entra (letras de JSON)
export const DOC_TAM = 1500000; // um documento (a ficha com retrato passa de 600 KB)

// as coleções de documentos: quem lê, quem grava, quantos cabem. `autor` é o campo que o servidor preenche com
// quem gravou (a ficha diz quem mexeu por último: o player sabe que foi o mestre). Mesmas regras do firestore.rules.
const so = (q) => !!q.mestre;
export const COLS = {
  fichas: { ler: (q, id) => q.mestre || id === q.uid, gravar: (q, id) => q.mestre || id === q.uid, max: 200, autor: 'por' },
  fichasMestre: { ler: so, gravar: so, max: 500 },
  mestreEstado: { ler: so, gravar: so, max: 20 },
  alertas: { ler: () => true, gravar: (q, id, antes, op) => q.mestre && (op === 'delete' || !antes), max: 1000, guarda: 20, autor: 'autor' },
  ataques: {
    ler: (q, id, d) => q.mestre || (!!d && d.alvo === q.uid),
    // o atacado só responde (aceitar ou contestar) o que ainda está pendente, e só mexe nisso
    gravar: (q, id, antes, op, d) => q.mestre || (op === 'update' && !!antes && antes.alvo === q.uid && antes.estado === 'pendente'
      && ['aceito', 'contestado'].includes(d && d.estado) && Object.keys(d).every((k) => k === 'estado' || k === 'respTs')),
    max: 300,
  },
  vivo: { ler: () => true, gravar: so, max: 2 },
  // livros que o mestre compartilhou com a mesa (o PDF fica no servidor de arquivos; aqui, nome, páginas e o id dele)
  livros: { ler: () => true, gravar: so, max: 100 },
  // o conteúdo do mestre (etapa 5): a cidade (conteudo/mapa), lugares, NPCs, missões e a reputação dos players; a
  // mesa lê (menos o NPC oculto), o mestre grava
  conteudo: { ler: () => true, gravar: so, max: 20 },
  locais: { ler: () => true, gravar: so, max: 500 },
  // NPC oculto não sai do servidor: só o mestre recebe
  npcs: { ler: (q, id, d) => q.mestre || !(d && d.oculto), gravar: so, max: 500 },
  missoes: { ler: () => true, gravar: so, max: 500 },
  reputacao: { ler: () => true, gravar: so, max: 500 },
  // a missão que o player aceitou: o id é "<missão>_<uid>", o autor é ele; apaga o dele (ou o mestre, qualquer um)
  aceites: {
    ler: () => true,
    gravar: (q, id, antes, op, d, depois) => q.mestre || (op === 'delete' ? !!antes && antes.autor === q.uid
      : !!depois && depois.autor === q.uid && (!antes || antes.autor === q.uid) && id === `${depois.missao}_${q.uid}`),
    max: 3000,
  },
};
// o conteúdo do mestre vem do Firestore separado (qualquer um da mesa lê; quem entrar primeiro traz)
export const COLS_CONTEUDO = ['conteudo', 'locais', 'npcs', 'missoes', 'reputacao', 'aceites'];
const DOC_ENVIO = 400000;
const docIdOk = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
const simples = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(min, Math.min(max, v))) : null);
const idOk = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{6,40}$/.test(v);
const corOk = (v) => typeof v === 'string' && /^(auto|tema|#[0-9a-fA-F]{3,8})$/.test(v);
const imgOk = (v) => typeof v === 'string' && v.length <= 300 && !/^data:|^javascript:/i.test(v) && /^[\w./:%?=&-]+$/.test(v);

// o que cada tipo de coisa do quadro pode ter (o resto é jogado fora); posições em unidades do quadro (3200×2000)
const Q_CAMPOS = {
  x: (v) => num(v, -5000, 10000), y: (v) => num(v, -5000, 10000), w: (v) => num(v, 10, 8000), h: (v) => num(v, 10, 8000),
  texto: (v) => texto(v, 1500) || null, cor: (v) => (corOk(v) ? v : null), tam: (v) => num(v, 8, 200), esp: (v) => num(v, 1, 60),
  img: (v) => (imgOk(v) ? v : null),
  // nota: texto com cara de holograma; n: número da marca; liga: as coisas ligadas a esta por uma linha; cortes: onde o
  // traço recomeça em pts (a borracha apaga só um pedaço e o traço continua sendo um só)
  nota: (v) => (typeof v === 'boolean' ? v : null), n: (v) => num(v, 1, 9999),
  liga: (v) => (Array.isArray(v) && v.length <= 60 && v.every((x) => typeof x === 'string' && /^[\w-]{1,64}$/.test(x)) ? [...new Set(v)] : null),
  cortes: (v) => (Array.isArray(v) && v.length <= 2000 && v.every((n) => Number.isInteger(n) && n > 0 && n < 4000 && n % 2 === 0) ? v.slice() : null),
  pts: (v) => (Array.isArray(v) && v.length >= 4 && v.length <= 4000 && v.every((n) => typeof n === 'number' && Number.isFinite(n)) ? v.slice(0, v.length - (v.length % 2)).map((n) => Math.round(Math.max(-5000, Math.min(10000, n)))) : null),
};
// marca: o alvo que o player põe no quadro (o player só marca; texto, imagem e desenho são do mestre)
const Q_TIPOS = { texto: ['texto', 'x', 'y', 'w', 'cor', 'tam', 'nota', 'liga'], imagem: ['img', 'x', 'y', 'w', 'h', 'liga'], traco: ['pts', 'cortes', 'cor', 'esp'], marca: ['x', 'y', 'cor', 'n', 'liga'] };
const Q_OBRIGA = { texto: ['texto', 'x', 'y'], imagem: ['img', 'x', 'y'], traco: ['pts'], marca: ['x', 'y'] };
const Q_MUDA = { texto: ['texto', 'x', 'y', 'w', 'cor', 'tam', 'liga'], imagem: ['x', 'y', 'w', 'h', 'liga'], traco: ['pts', 'cortes', 'cor', 'esp'], marca: ['x', 'y', 'cor', 'liga'] };
const Q_SO_MESTRE = ['liga']; // o player não liga coisas (nem na marca dele)
const Q_DESENHOS = ['grade', 'relevo', 'hex', 'circuito', 'liso']; // o desenho do fundo do quadro
export const Q_DO_PLAYER = ['marca'];
export const LASER_PTS = 120; // pontos (x, y) por mensagem do laser
function limparCampos(d, permitidos) {
  const o = {};
  for (const k of permitidos) if (d && d[k] !== undefined) { const v = Q_CAMPOS[k](d[k]); if (v !== null) o[k] = v; }
  return o;
}

// banco em memória (testes e ponte): o Durable Object usa o SQLite dele com a mesma interface
export function bancoNaMemoria() {
  const chat = new Map();
  const quadro = new Map();
  const docs = new Map(); // "col/id" → { c, id, d, ts }
  const meta = new Map();
  const msg = (m) => (m.reac ? { ...m, reac: { ...m.reac } } : { ...m });
  return {
    chatInserir(m) { if (!chat.has(m.id)) chat.set(m.id, msg(m)); },
    chatPegar(id) { const m = chat.get(id); return m ? msg(m) : null; },
    chatApagar(id) { chat.delete(id); },
    chatUltimas(n) { return [...chat.values()].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1)).slice(-n).map(msg); },
    chatReagir(id, reac) { const m = chat.get(id); if (!m) return; if (Object.keys(reac).length) m.reac = { ...reac }; else delete m.reac; },
    chatComReacaoDe(uid) { return [...chat.values()].filter((m) => m.reac && m.reac[uid]).map(msg); },
    chatContar() { return chat.size; },
    chatAparar(max) { const l = [...chat.values()].sort((a, b) => a.ts - b.ts); for (const m of l.slice(0, Math.max(0, l.length - max))) chat.delete(m.id); },
    chatIdsDe(uid) { return [...chat.values()].filter((m) => m.autor === uid).map((m) => m.id); },
    quadroTodos() { return [...quadro.values()].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1)).map((x) => JSON.parse(JSON.stringify(x))); },
    quadroPegar(id) { const x = quadro.get(id); return x ? JSON.parse(JSON.stringify(x)) : null; },
    quadroPor(it) { quadro.set(it.id, JSON.parse(JSON.stringify(it))); },
    quadroApagar(id) { quadro.delete(id); },
    quadroContar() { return quadro.size; },
    quadroIdsDe(uid) { return [...quadro.values()].filter((x) => x.autor === uid).map((x) => x.id); },
    docsTodos() { return [...docs.values()].map((x) => JSON.parse(JSON.stringify(x))); },
    docPegar(c, id) { const x = docs.get(c + '/' + id); return x ? JSON.parse(JSON.stringify(x.d)) : null; },
    docPor(c, id, d, ts) { docs.set(c + '/' + id, JSON.parse(JSON.stringify({ c, id, d, ts }))); },
    docApagar(c, id) { docs.delete(c + '/' + id); },
    docContar(c) { return [...docs.values()].filter((x) => x.c === c).length; },
    docsDe(c) { return [...docs.values()].filter((x) => x.c === c).map((x) => JSON.parse(JSON.stringify(x))); },
    metaPegar(k) { return meta.has(k) ? meta.get(k) : null; },
    metaPor(k, v) { meta.set(k, v); },
    tudoApagar() { chat.clear(); quadro.clear(); docs.clear(); meta.clear(); },
  };
}

let seq = 0;
export const novoId = (agora = Date.now()) => agora.toString(36) + (seq++ % 1296).toString(36).padStart(2, '0') + Math.random().toString(36).slice(2, 8);

export class SalaLogica {
  constructor({ banco, agora = () => Date.now(), gerarId = novoId } = {}) {
    this.banco = banco || bancoNaMemoria();
    this.agora = agora;
    this.gerarId = gerarId;
    this.novas = 0; // aparar de vez em quando (contar a tabela toda a cada mensagem gasta leitura)
  }

  importado() { return this.banco.metaPegar('chatImportado') === '1'; }
  quadroImportado() { return this.banco.metaPegar('quadroImportado') === '1'; }

  // mensagens antigas do chat (do Firestore), uma vez só por sala; o que não tiver o formato certo fica de fora
  importar(antigas) {
    if (this.importado()) return 0;
    let n = 0;
    for (const m of Array.isArray(antigas) ? antigas.slice(0, CHAT_GUARDA) : []) {
      const t = texto(m && m.texto, CHAT_MAX);
      if (!m || typeof m.id !== 'string' || !m.id || typeof m.autor !== 'string' || !m.autor || !t || !Number.isFinite(m.ts)) continue;
      this.banco.chatInserir({ id: m.id.slice(0, 64), autor: m.autor.slice(0, 128), texto: t, ts: m.ts });
      n++;
    }
    this.banco.chatAparar(CHAT_GUARDA);
    this.banco.metaPor('chatImportado', '1');
    return n;
  }

  // o quadro antigo (do Firestore), uma vez só por sala: { itens, conf }
  importarQuadro({ itens = [], conf = null } = {}) {
    if (this.quadroImportado()) return 0;
    let n = 0;
    for (const d of Array.isArray(itens) ? itens.slice(0, QUADRO_MAX) : []) {
      const it = this.itemNovo(d, d && d.autor, Number.isFinite(d && d.ts) ? d.ts : 0, true);
      if (!it || this.banco.quadroPegar(it.id)) continue;
      this.banco.quadroPor(it); n++;
    }
    const c = this.confLimpa(conf);
    if (c && !this.banco.metaPegar('quadroConf')) this.banco.metaPor('quadroConf', JSON.stringify(c));
    this.banco.metaPor('quadroImportado', '1');
    return n;
  }

  confLimpa(c) {
    if (!c || typeof c !== 'object') return null;
    const o = {};
    if (corOk(c.fundo) && c.fundo !== 'auto' && c.fundo !== 'tema') o.fundo = c.fundo;
    if (corOk(c.grade) && c.grade !== 'auto') o.grade = c.grade;
    if (Q_DESENHOS.includes(c.des)) o.des = c.des;
    return Object.keys(o).length ? o : null;
  }
  quadroConf() { try { return JSON.parse(this.banco.metaPegar('quadroConf') || 'null'); } catch { return null; } }

  // coisa nova do quadro, já limpa; null se não tiver o formato certo
  itemNovo(d, autor, ts, manterId) {
    if (!d || typeof d !== 'object' || !Q_TIPOS[d.tipo] || typeof autor !== 'string' || !autor) return null;
    const c = limparCampos(d, Q_TIPOS[d.tipo]);
    if (!Q_OBRIGA[d.tipo].every((k) => k in c)) return null;
    const id = idOk(d.id) || (manterId && typeof d.id === 'string' && /^[\w-]{1,64}$/.test(d.id)) ? d.id : this.gerarId(ts);
    const it = { id, tipo: d.tipo, autor: autor.slice(0, 128), ts, ...c };
    return JSON.stringify(it).length <= 40000 ? it : null;
  }

  // ----- documentos -----
  docsImportados() { return this.banco.metaPegar('docsImportados') === '1'; }
  conteudoImportado() { return this.banco.metaPegar('conteudoImportado') === '1'; }
  marcarConteudo() { this.banco.metaPor('conteudoImportado', '1'); }
  // o que já veio do Firestore (o site do mestre só apaga as cópias antigas depois disso)
  importados() { return { chat: this.importado(), quadro: this.quadroImportado(), docs: this.docsImportados(), conteudo: this.conteudoImportado() }; }

  // o que estava no Firestore, uma vez só (lido com o token do mestre, que vê tudo): { fichas: [{id, ...}], ... }.
  // Só entra o que ainda não existe aqui: um player pode ter mandado a ficha antes de o mestre chegar.
  importarDocs(antigos, { marcar = true } = {}) {
    let n = 0;
    for (const [c, lista] of Object.entries(antigos || {})) {
      if (!COLS[c] || !Array.isArray(lista)) continue;
      for (const x of lista.slice(0, 1000)) {
        if (!x || !docIdOk(x.id)) continue;
        const { id, ...d } = x;
        if (this.banco.docPegar(c, id) || JSON.stringify(d).length > DOC_TAM) continue;
        this.banco.docPor(c, id, d, Number.isFinite(d.ts) ? d.ts : 0); n++;
      }
    }
    if (marcar) this.banco.metaPor('docsImportados', '1');
    return n;
  }

  // ler: pode(quem) de cada mudança vai junto, pra mandar só a quem pode ver. Quem via e deixou de poder ver (o mestre
  // ocultou o NPC) recebe como apagado, sem o conteúdo novo
  mudancaDoc(c, id, d, antes) {
    const regra = COLS[c], l = [{ msg: { t: 'doc', c, id, d: d || null }, pode: (q) => regra.ler(q, id, d || antes) }];
    if (d && antes) l.push({ msg: { t: 'doc', c, id, d: null }, pode: (q) => !regra.ler(q, id, d) && regra.ler(q, id, antes) });
    return l;
  }

  // set (troca o documento todo; novo: true = não pode existir), merge (junta, cria se não existir), update (junta,
  // precisa existir), delete
  gravarDoc(quem, d) {
    const regra = COLS[d.c], op = d.op;
    if (!regra || !docIdOk(d.id) || !['set', 'merge', 'update', 'delete'].includes(op)) return { erro: 'formato' };
    if (op !== 'delete' && !simples(d.d)) return { erro: 'formato' };
    const antes = this.banco.docPegar(d.c, d.id);
    // como o documento fica depois (a regra do aceite olha o resultado, como o request.resource das regras)
    const depois = op === 'delete' ? null : op === 'set' ? { ...d.d } : { ...(antes || {}), ...d.d };
    if (!regra.gravar(quem, d.id, antes, op, d.d, depois)) return { erro: 'sem-permissao' };
    if (op === 'delete') {
      if (!antes) return { feito: true };
      this.banco.docApagar(d.c, d.id);
      return { feito: true, mudou: this.mudancaDoc(d.c, d.id, null, antes) };
    }
    if (op === 'update' && !antes) return { erro: 'nao-existe' };
    if (op === 'set' && d.novo && antes) return { erro: 'existe' };
    if (!antes && this.banco.docContar(d.c) >= regra.max) return { erro: 'cheio' };
    const novo = depois;
    if (regra.autor) novo[regra.autor] = quem.uid;
    if (JSON.stringify(novo).length > DOC_TAM) return { erro: 'grande' };
    const ts = this.agora();
    this.banco.docPor(d.c, d.id, novo, ts);
    const sai = [];
    if (regra.guarda && !antes) {
      const l = this.banco.docsDe(d.c).sort((a, b) => (a.d.ts || a.ts) - (b.d.ts || b.ts));
      for (const x of l.slice(0, Math.max(0, l.length - regra.guarda))) { this.banco.docApagar(d.c, x.id); sai.push(...this.mudancaDoc(d.c, x.id, null, x.d)); }
    }
    return { feito: true, mudou: this.mudancaDoc(d.c, d.id, novo, antes), sai };
  }

  // quem acabou de entrar recebe a sala como ela está agora: o "ok" com o chat e o fundo do quadro, e o quadro
  // em pedaços (um quadro cheio de desenhos passa de 1 MB); depois, os documentos que a pessoa pode ler
  entrar(quem) {
    const out = [{ t: 'ok', uid: quem.uid, mestre: !!quem.mestre, chat: this.banco.chatUltimas(CHAT_MOSTRA), quadroConf: this.quadroConf(), importados: this.importados() }];
    let lote = [], tam = 0;
    for (const it of this.banco.quadroTodos()) {
      const n = JSON.stringify(it).length;
      if (lote.length && tam + n > QUADRO_ENVIO) { out.push({ t: 'quadro', itens: lote }); lote = []; tam = 0; }
      lote.push(it); tam += n;
    }
    out.push({ t: 'quadro', itens: lote, fim: true });
    lote = []; tam = 0;
    for (const x of this.banco.docsTodos()) {
      if (!COLS[x.c] || !COLS[x.c].ler(quem, x.id, x.d)) continue;
      const it = { c: x.c, id: x.id, d: x.d }, n = JSON.stringify(it).length;
      if (lote.length && tam + n > DOC_ENVIO) { out.push({ t: 'docs', itens: lote }); lote = []; tam = 0; }
      lote.push(it); tam += n;
    }
    out.push({ t: 'docs', itens: lote, fim: true });
    return out;
  }

  mensagem(quem, d) {
    const este = [], todos = [], alguns = [];
    const erro = (codigo, ref) => { este.push({ t: 'erro', codigo, ref }); return { este, todos, alguns }; };
    if (!d || typeof d !== 'object' || typeof d.t !== 'string') return erro('formato');
    const ref = typeof d.ref === 'string' ? d.ref.slice(0, 40) : undefined;
    switch (d.t) {
      case 'chat': {
        const t = texto(d.texto, CHAT_MAX);
        if (!t) return erro('vazio', ref);
        const ts = this.agora(), msg = { id: this.gerarId(ts), autor: quem.uid, texto: t, ts };
        this.banco.chatInserir(msg);
        if (++this.novas % 50 === 0) this.banco.chatAparar(CHAT_GUARDA);
        todos.push({ t: 'chat', msg });
        if (ref) este.push({ t: 'feito', ref, id: msg.id });
        break;
      }
      case 'chat-': {
        const m = typeof d.id === 'string' ? this.banco.chatPegar(d.id) : null;
        if (!m) { if (ref) este.push({ t: 'feito', ref }); break; } // já não existe: nada a fazer
        if (m.autor !== quem.uid && !quem.mestre) return erro('sem-permissao', ref);
        this.banco.chatApagar(m.id);
        todos.push({ t: 'chat-', id: m.id });
        if (ref) este.push({ t: 'feito', ref });
        break;
      }
      // reagir a uma mensagem: r é um dos ícones de reação; a mesma de novo (ou r vazio) tira, outra troca
      case 'reagir': {
        const m = typeof d.id === 'string' ? this.banco.chatPegar(d.id) : null;
        if (!m) return erro('nao-existe', ref);
        const r = d.r === null || d.r === undefined || d.r === '' ? null : d.r;
        if (r !== null && !REACOES.includes(r)) return erro('formato', ref);
        const reac = { ...(m.reac || {}) };
        if (r === null || reac[quem.uid] === r) delete reac[quem.uid]; else reac[quem.uid] = r;
        if (Object.keys(reac).length > REACOES_MAX) return erro('cheio', ref);
        this.banco.chatReagir(m.id, reac);
        todos.push({ t: 'chat~', id: m.id, reac });
        if (ref) este.push({ t: 'feito', ref });
        break;
      }
      case 'quadro+': {
        const lista = Array.isArray(d.itens) ? d.itens.slice(0, QUADRO_LOTE) : [d.item];
        if (this.banco.quadroContar() + lista.length > QUADRO_MAX) return erro('cheio', ref);
        const agora = this.agora(), novos = [];
        for (const x of lista) {
          // a ordem de desenho segue o ts: quem leva coisa antiga pro quadro (recados do mural) pode mandar o ts dela
          const ts = Number.isFinite(x && x.ts) && x.ts > 0 && x.ts <= agora ? Math.round(x.ts) : agora;
          const it = this.itemNovo(x, quem.uid, ts);
          if (!it) return erro('formato', ref);
          if (!quem.mestre && !Q_DO_PLAYER.includes(it.tipo)) return erro('sem-permissao', ref);
          if (!quem.mestre) for (const k of Q_SO_MESTRE) delete it[k];
          if (this.banco.quadroPegar(it.id)) return erro('existe', ref);
          novos.push(it);
        }
        for (const it of novos) this.banco.quadroPor(it);
        for (const it of novos) todos.push({ t: 'quadro+', item: it });
        if (ref) este.push({ t: 'feito', ref, ids: novos.map((x) => x.id) });
        break;
      }
      // uma coisa ({ id, campos }) ou várias de uma vez ({ itens: [{ id, campos }] }: mover o que o Laço pegou)
      case 'quadro~': {
        const varios = Array.isArray(d.itens), mudados = [];
        for (const x of varios ? d.itens.slice(0, QUADRO_LOTE) : [d]) {
          const it = x && typeof x.id === 'string' ? this.banco.quadroPegar(x.id) : null;
          if (!it) { if (varios) continue; return erro('nao-existe', ref); } // no lote, o que alguém já apagou fica de fora
          if (it.autor !== quem.uid && !quem.mestre) return erro('sem-permissao', ref);
          const campos = limparCampos(x.campos, Q_MUDA[it.tipo].filter((k) => quem.mestre || !Q_SO_MESTRE.includes(k)));
          if (campos.cortes && !campos.pts) delete campos.cortes; // os cortes só valem junto com os pontos deles
          if (!Object.keys(campos).length) return erro('formato', ref);
          const novo = { ...it, ...campos };
          if (JSON.stringify(novo).length > 40000) return erro('formato', ref);
          mudados.push([novo, campos]);
        }
        if (!mudados.length) return erro('nao-existe', ref);
        for (const [novo, campos] of mudados) { this.banco.quadroPor(novo); todos.push({ t: 'quadro~', id: novo.id, campos }); }
        if (ref) este.push({ t: 'feito', ref });
        break;
      }
      case 'quadro-': {
        const ids = (Array.isArray(d.ids) ? d.ids.slice(0, QUADRO_LOTE) : [d.id]).filter((x) => typeof x === 'string');
        const tirar = [];
        for (const id of ids) {
          const it = this.banco.quadroPegar(id);
          if (!it) continue; // já não existe: nada a fazer
          if (it.autor !== quem.uid && !quem.mestre) return erro('sem-permissao', ref);
          tirar.push(id);
        }
        for (const id of tirar) { this.banco.quadroApagar(id); todos.push({ t: 'quadro-', id }); }
        if (ref) este.push({ t: 'feito', ref });
        break;
      }
      case 'quadro-conf': {
        if (!quem.mestre) return erro('sem-permissao', ref);
        const c = this.confLimpa(d.conf);
        if (!c) return erro('formato', ref);
        this.banco.metaPor('quadroConf', JSON.stringify(c));
        todos.push({ t: 'quadro-conf', conf: c });
        if (ref) este.push({ t: 'feito', ref });
        break;
      }
      case 'doc': {
        const r = this.gravarDoc(quem, d);
        if (r.erro) return erro(r.erro, ref);
        if (r.mudou) alguns.push(...r.mudou);
        if (r.sai) alguns.push(...r.sai);
        if (ref) este.push({ t: 'feito', ref });
        break;
      }
      // laser: passa pra mesa na hora e não fica guardado (o traço some sozinho na tela de cada um)
      case 'laser': {
        const pts = Array.isArray(d.pts) ? d.pts.slice(0, LASER_PTS * 2) : [];
        if (pts.length % 2 || !pts.every((n) => typeof n === 'number' && Number.isFinite(n)) || typeof d.k !== 'string' || !/^[\w-]{1,24}$/.test(d.k)) return erro('formato', ref);
        todos.push({ t: 'laser', uid: quem.uid, k: d.k, pts: pts.map((n) => Math.round(Math.max(-5000, Math.min(10000, n)))), fim: !!d.fim });
        break;
      }
      case 'ping':
        este.push({ t: 'pong' });
        break;
      default:
        return erro('desconhecido', ref);
    }
    return { este, todos, alguns };
  }

  // a pessoa excluiu a conta: sai tudo o que ela escreveu nesta sala (chat, quadro, a cópia da ficha e as missões
  // aceitas) e as reações dela nas mensagens dos outros
  apagarDe(uid) {
    const ids = this.banco.chatIdsDe(uid), qs = this.banco.quadroIdsDe(uid);
    for (const id of ids) this.banco.chatApagar(id);
    const reacs = [];
    for (const m of this.banco.chatComReacaoDe(uid)) {
      const reac = { ...m.reac }; delete reac[uid];
      this.banco.chatReagir(m.id, reac); reacs.push({ t: 'chat~', id: m.id, reac });
    }
    for (const id of qs) this.banco.quadroApagar(id);
    const alguns = [], ficha = this.banco.docPegar('fichas', uid);
    if (ficha) { this.banco.docApagar('fichas', uid); alguns.push(...this.mudancaDoc('fichas', uid, null, ficha)); }
    for (const x of this.banco.docsDe('aceites')) if (x.d && x.d.autor === uid) { this.banco.docApagar('aceites', x.id); alguns.push(...this.mudancaDoc('aceites', x.id, null, x.d)); }
    return { todos: [...ids.map((id) => ({ t: 'chat-', id })), ...reacs, ...qs.map((id) => ({ t: 'quadro-', id }))], alguns };
  }
}
