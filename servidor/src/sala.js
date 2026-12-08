// Sketcher — a lógica da sala ao vivo (uma por sessão), sem nada da Cloudflare: o Durable Object (index.js) e a
// ponte dos testes (tests/ponte_sala.mjs) usam esta mesma classe, cada um com o seu "banco".
//
// Quem fala com a sala já foi conferido antes (token do Firebase + está na mesa): aqui chega `quem` = { uid, mestre }.
// mensagem(quem, dados) devolve { este: [...], todos: [...] }: o que vai só pra quem mandou e o que vai pra sala toda.
//
// Etapa 1 da migração: o chat da mesa. Etapa 2: o quadro da História (textos, imagens, traços e o fundo).
// As próximas (fichas, alertas, ordem…) entram aqui do mesmo jeito.

export const CHAT_MAX = 1000; // letras por mensagem (igual à regra antiga do Firestore)
export const CHAT_MOSTRA = 100; // mensagens que vão pra quem entra
export const CHAT_GUARDA = 2000; // mensagens guardadas por sala (as mais antigas saem)
export const QUADRO_MAX = 1000; // coisas no quadro (passou disso, o quadro não aceita mais até apagarem algo)
export const QUADRO_LOTE = 100; // coisas por mensagem (levar os recados antigos, apagar com a borracha)
const QUADRO_ENVIO = 400000; // tamanho de cada pedaço do quadro mandado pra quem entra (letras de JSON)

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
  pts: (v) => (Array.isArray(v) && v.length >= 4 && v.length <= 4000 && v.every((n) => typeof n === 'number' && Number.isFinite(n)) ? v.slice(0, v.length - (v.length % 2)).map((n) => Math.round(Math.max(-5000, Math.min(10000, n)))) : null),
};
const Q_TIPOS = { texto: ['texto', 'x', 'y', 'w', 'cor', 'tam'], imagem: ['img', 'x', 'y', 'w', 'h'], traco: ['pts', 'cor', 'esp'] };
const Q_OBRIGA = { texto: ['texto', 'x', 'y'], imagem: ['img', 'x', 'y'], traco: ['pts'] };
const Q_MUDA = { texto: ['texto', 'x', 'y', 'w', 'cor', 'tam'], imagem: ['x', 'y', 'w', 'h'], traco: ['cor', 'esp'] };
function limparCampos(d, permitidos) {
  const o = {};
  for (const k of permitidos) if (d && d[k] !== undefined) { const v = Q_CAMPOS[k](d[k]); if (v !== null) o[k] = v; }
  return o;
}

// banco em memória (testes e ponte): o Durable Object usa o SQLite dele com a mesma interface
export function bancoNaMemoria() {
  const chat = new Map();
  const quadro = new Map();
  const meta = new Map();
  return {
    chatInserir(m) { if (!chat.has(m.id)) chat.set(m.id, { ...m }); },
    chatPegar(id) { const m = chat.get(id); return m ? { ...m } : null; },
    chatApagar(id) { chat.delete(id); },
    chatUltimas(n) { return [...chat.values()].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1)).slice(-n).map((m) => ({ ...m })); },
    chatContar() { return chat.size; },
    chatAparar(max) { const l = [...chat.values()].sort((a, b) => a.ts - b.ts); for (const m of l.slice(0, Math.max(0, l.length - max))) chat.delete(m.id); },
    chatIdsDe(uid) { return [...chat.values()].filter((m) => m.autor === uid).map((m) => m.id); },
    quadroTodos() { return [...quadro.values()].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1)).map((x) => JSON.parse(JSON.stringify(x))); },
    quadroPegar(id) { const x = quadro.get(id); return x ? JSON.parse(JSON.stringify(x)) : null; },
    quadroPor(it) { quadro.set(it.id, JSON.parse(JSON.stringify(it))); },
    quadroApagar(id) { quadro.delete(id); },
    quadroContar() { return quadro.size; },
    quadroIdsDe(uid) { return [...quadro.values()].filter((x) => x.autor === uid).map((x) => x.id); },
    metaPegar(k) { return meta.has(k) ? meta.get(k) : null; },
    metaPor(k, v) { meta.set(k, v); },
    tudoApagar() { chat.clear(); quadro.clear(); meta.clear(); },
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

  // quem acabou de entrar recebe a sala como ela está agora: o "ok" com o chat e o fundo do quadro, e o quadro
  // em pedaços (um quadro cheio de desenhos passa de 1 MB)
  entrar(quem) {
    const out = [{ t: 'ok', uid: quem.uid, mestre: !!quem.mestre, chat: this.banco.chatUltimas(CHAT_MOSTRA), quadroConf: this.quadroConf() }];
    let lote = [], tam = 0;
    for (const it of this.banco.quadroTodos()) {
      const n = JSON.stringify(it).length;
      if (lote.length && tam + n > QUADRO_ENVIO) { out.push({ t: 'quadro', itens: lote }); lote = []; tam = 0; }
      lote.push(it); tam += n;
    }
    out.push({ t: 'quadro', itens: lote, fim: true });
    return out;
  }

  mensagem(quem, d) {
    const este = [], todos = [];
    const erro = (codigo, ref) => { este.push({ t: 'erro', codigo, ref }); return { este, todos }; };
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
      case 'quadro+': {
        const lista = Array.isArray(d.itens) ? d.itens.slice(0, QUADRO_LOTE) : [d.item];
        if (this.banco.quadroContar() + lista.length > QUADRO_MAX) return erro('cheio', ref);
        const agora = this.agora(), novos = [];
        for (const x of lista) {
          // a ordem de desenho segue o ts: quem leva coisa antiga pro quadro (recados do mural) pode mandar o ts dela
          const ts = Number.isFinite(x && x.ts) && x.ts > 0 && x.ts <= agora ? Math.round(x.ts) : agora;
          const it = this.itemNovo(x, quem.uid, ts);
          if (!it) return erro('formato', ref);
          if (this.banco.quadroPegar(it.id)) return erro('existe', ref);
          novos.push(it);
        }
        for (const it of novos) this.banco.quadroPor(it);
        for (const it of novos) todos.push({ t: 'quadro+', item: it });
        if (ref) este.push({ t: 'feito', ref, ids: novos.map((x) => x.id) });
        break;
      }
      case 'quadro~': {
        const it = typeof d.id === 'string' ? this.banco.quadroPegar(d.id) : null;
        if (!it) return erro('nao-existe', ref);
        if (it.autor !== quem.uid && !quem.mestre) return erro('sem-permissao', ref);
        const campos = limparCampos(d.campos, Q_MUDA[it.tipo]);
        if (!Object.keys(campos).length) return erro('formato', ref);
        const novo = { ...it, ...campos };
        if (JSON.stringify(novo).length > 40000) return erro('formato', ref);
        this.banco.quadroPor(novo);
        todos.push({ t: 'quadro~', id: it.id, campos });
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
      case 'ping':
        este.push({ t: 'pong' });
        break;
      default:
        return erro('desconhecido', ref);
    }
    return { este, todos };
  }

  // a pessoa excluiu a conta: sai tudo o que ela escreveu nesta sala (chat e quadro)
  apagarDe(uid) {
    const ids = this.banco.chatIdsDe(uid), qs = this.banco.quadroIdsDe(uid);
    for (const id of ids) this.banco.chatApagar(id);
    for (const id of qs) this.banco.quadroApagar(id);
    return [...ids.map((id) => ({ t: 'chat-', id })), ...qs.map((id) => ({ t: 'quadro-', id }))];
  }
}
