// O mínimo do runtime da Cloudflare pra rodar o Durable Object da sala no Node: SQLite de verdade (node:sqlite),
// WebSockets de mentira (guardam o que recebem) e a hibernação (attachment serializado).
import { DatabaseSync } from 'node:sqlite';

export class DurableObject {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; }
}

export class SocketFalso {
  constructor() { this.recebidas = []; this.fechou = null; this.att = null; }
  send(t) { if (this.fechou) throw new Error('fechado'); this.recebidas.push(JSON.parse(t)); }
  close(codigo, motivo) { if (!this.fechou) this.fechou = { codigo, motivo }; }
  serializeAttachment(v) { this.att = JSON.stringify(v); }
  deserializeAttachment() { return this.att ? JSON.parse(this.att) : null; }
  ultima() { return this.recebidas.at(-1); }
}

globalThis.WebSocketPair = class { constructor() { this[0] = new SocketFalso(); this[1] = new SocketFalso(); } };
globalThis.WebSocketRequestResponsePair = class { constructor(req, resp) { this.req = req; this.resp = resp; } };
if (typeof globalThis.Response === 'function') {
  const R = globalThis.Response;
  globalThis.Response = class extends R {
    constructor(corpo, op = {}) {
      const st = op.status;
      super(corpo, st === 101 ? { ...op, status: 200 } : op);
      if (st === 101) { Object.defineProperty(this, 'status', { value: 101 }); this.webSocket = op.webSocket; }
    }
  };
}

export function ctxFalso() {
  const db = new DatabaseSync(':memory:');
  const cursor = (linhas) => ({ toArray: () => linhas, one: () => { if (linhas.length !== 1) throw new Error('one'); return linhas[0]; } });
  const sql = {
    exec(q, ...b) {
      b = b.map((x) => (x instanceof ArrayBuffer ? new Uint8Array(x) : x)); // a Cloudflare guarda ArrayBuffer como BLOB
      const st = db.prepare(q);
      if (st.columns && st.columns().length) return cursor(st.all(...b).map((r) => ({ ...r })));
      st.run(...b); return cursor([]);
    },
  };
  const sockets = new Set();
  let alarme = null;
  return {
    sockets,
    storage: {
      sql,
      async getAlarm() { return alarme; },
      async setAlarm(t) { alarme = t; },
      async deleteAlarm() { alarme = null; }, // o alarme que toca some antes de chamar alarm()
      async deleteAll() { for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()) db.exec(`DROP TABLE IF EXISTS "${name}"`); },
    },
    acceptWebSocket(ws) { sockets.add(ws); },
    getWebSockets() { return [...sockets].filter((w) => !w.fechou); },
    setWebSocketAutoResponse(p) { this.auto = p; },
  };
}
