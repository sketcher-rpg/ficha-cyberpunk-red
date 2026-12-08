// Sketcher — a lógica da sala ao vivo (uma por sessão), sem nada da Cloudflare: o Durable Object (index.js) e a
// ponte dos testes (tests/ponte_sala.mjs) usam esta mesma classe, cada um com o seu "banco".
//
// Quem fala com a sala já foi conferido antes (token do Firebase + está na mesa): aqui chega `quem` = { uid, mestre }.
// mensagem(quem, dados) devolve { este: [...], todos: [...] }: o que vai só pra quem mandou e o que vai pra sala toda.
//
// Etapa 1 da migração: o chat da mesa. As próximas (quadro, alertas, ordem…) entram aqui do mesmo jeito.

export const CHAT_MAX = 1000; // letras por mensagem (igual à regra antiga do Firestore)
export const CHAT_MOSTRA = 100; // mensagens que vão pra quem entra
export const CHAT_GUARDA = 2000; // mensagens guardadas por sala (as mais antigas saem)

const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// banco em memória (testes e ponte): o Durable Object usa o SQLite dele com a mesma interface
export function bancoNaMemoria() {
  const chat = new Map();
  const meta = new Map();
  return {
    chatInserir(m) { if (!chat.has(m.id)) chat.set(m.id, { ...m }); },
    chatPegar(id) { const m = chat.get(id); return m ? { ...m } : null; },
    chatApagar(id) { chat.delete(id); },
    chatUltimas(n) { return [...chat.values()].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1)).slice(-n).map((m) => ({ ...m })); },
    chatContar() { return chat.size; },
    chatAparar(max) { const l = [...chat.values()].sort((a, b) => a.ts - b.ts); for (const m of l.slice(0, Math.max(0, l.length - max))) chat.delete(m.id); },
    chatIdsDe(uid) { return [...chat.values()].filter((m) => m.autor === uid).map((m) => m.id); },
    metaPegar(k) { return meta.has(k) ? meta.get(k) : null; },
    metaPor(k, v) { meta.set(k, v); },
    tudoApagar() { chat.clear(); meta.clear(); },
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

  // quem acabou de entrar recebe a sala como ela está agora
  entrar(quem) {
    return { t: 'ok', uid: quem.uid, mestre: !!quem.mestre, chat: this.banco.chatUltimas(CHAT_MOSTRA) };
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
      case 'ping':
        este.push({ t: 'pong' });
        break;
      default:
        return erro('desconhecido', ref);
    }
    return { este, todos };
  }

  // a pessoa excluiu a conta: sai tudo o que ela escreveu nesta sala
  apagarDe(uid) {
    const ids = this.banco.chatIdsDe(uid);
    for (const id of ids) this.banco.chatApagar(id);
    return ids.map((id) => ({ t: 'chat-', id }));
  }
}
