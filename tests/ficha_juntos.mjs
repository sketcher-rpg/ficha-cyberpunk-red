// Vários aparelhos mexendo na mesma ficha quase ao mesmo tempo, sem navegador: o servidor da sala de verdade
// (servidor/src/sala.js) e o salvamento de verdade (sala-ao-vivo.js e fichas-players.js), com o tempo, a internet e o
// navegador de mentira. O tempo é simulado: horas de mesa rodam em segundos, e a mesma semente dá sempre a mesma partida.
//   node tests/ficha_juntos.mjs [partidas]          (quem roda no GitHub é tests/teste_ficha_juntos.py)
import fs from 'node:fs';
import { SalaLogica } from '../servidor/src/sala.js';

const ler = (f) => fs.readFileSync(new URL('../src/scripts/comunidade/' + f, import.meta.url), 'utf8');
const SALA = ler('sala-ao-vivo.js');
const FICHAS = ler('fichas-players.js').split('  // ----- mestre: abre uma ficha')[0]; // o lado do player (e o que o mestre usa pra gravar)
console.warn = () => {}; // "ficha unavailable" quando a internet cai: é esperado

function mundo(semente) {
  let rs = semente * 7919 + 1, agora = 1.79e12, n = 0;
  const sorte = () => { rs = (rs * 1103515245 + 12345) % 2147483648; return rs / 2147483648; };
  const fila = []; // o que ainda vai acontecer
  const depois = (f, ms) => { const t = { em: agora + Math.max(0, ms || 0), n: ++n, f }; fila.push(t); return t; };
  const cancelar = (t) => { const i = fila.indexOf(t); if (i >= 0) fila.splice(i, 1); };
  async function passar(ms) {
    const fim = agora + ms;
    await new Promise((r) => setImmediate(r)); // o que já estava pronto pra andar (o login, antes de conectar) anda antes de o tempo passar
    for (;;) {
      fila.sort((a, b) => a.em - b.em || a.n - b.n);
      if (!fila.length || fila[0].em > fim) break;
      const t = fila.shift(); agora = t.em; t.f();
      await new Promise((r) => setImmediate(r)); // as promessas andam
    }
    agora = fim;
  }

  const sala = new SalaLogica({ agora: () => Math.round(agora) }), conexoes = new Set();
  let gravacoes = 0;
  // uid: 'p1' (player) ou 'gm'; atraso: quanto cada mensagem demora; relogio: erro do relógio do aparelho
  function aparelho(uid, { ficha, guardado = {}, atraso = () => 30, relogio = 0 } = {}) {
    let vivo = true, online = true;
    const horaDele = () => Math.round(agora + relogio), sockets = new Set(), copias = [], ouvirDigitar = [];
    if (ficha) guardado['cpr-ficha-v1'] = JSON.stringify(ficha);
    const tela = JSON.parse(guardado['cpr-ficha-v1'] || '{}');
    const localStorage = { getItem: (k) => guardado[k] ?? null, setItem: (k, v) => { guardado[k] = v; }, removeItem: (k) => { delete guardado[k]; } };
    const window = {
      FIREBASE_CONFIG: { salaUrl: 'wss://sala.test' },
      __fichaLocal: () => JSON.parse(guardado['cpr-ficha-v1'] || 'null') || {},
      __fichaAplicar: (d, ks) => { for (const k of ks) if (d[k] === undefined) delete tela[k]; else tela[k] = d[k]; },
    };
    const save = () => { guardado['cpr-ficha-v1'] = JSON.stringify(tela); window.__fichaSalvouLocal(); };
    class WebSocket {
      constructor() {
        Object.assign(this, { readyState: 0, quem: { uid, mestre: uid === 'gm' }, ida: agora, volta: agora });
        sockets.add(this);
        depois(() => { if (!vivo) return this.close(); if (!online) return this.cair(); this.readyState = 1; if (this.onopen) this.onopen(); }, atraso());
      }
      receber(m) { // chega na ordem em que o servidor mandou
        const data = JSON.stringify(m); this.volta = Math.max(this.volta, agora + atraso());
        depois(() => { if (this.readyState === 1 && this.onmessage) this.onmessage({ data }); }, this.volta - agora);
      }
      send(texto) {
        this.ida = Math.max(this.ida, agora + atraso());
        depois(() => {
          if (this.readyState !== 1) return;
          const d = JSON.parse(texto);
          if (d.t === 'ping') return;
          if (d.t === 'oi') { conexoes.add(this); sala.entrar(this.quem).forEach((x) => this.receber(x)); return; }
          if (d.t === 'doc') gravacoes++;
          const r = sala.mensagem(this.quem, d);
          r.este.forEach((x) => this.receber(x));
          for (const c of conexoes) { r.todos.forEach((x) => c.receber(x)); (r.alguns || []).forEach((x) => { if (x.pode(c.quem)) c.receber(x.msg); }); }
        }, this.ida - agora);
      }
      close() { this.readyState = 3; conexoes.delete(this); sockets.delete(this); }
      cair() { this.close(); if (this.onclose) this.onclose({ code: 1006 }); }
    }
    const doSite = {
      window, localStorage, save, WebSocket, S: { user: { token: async () => 't' }, me: uid, db: {}, d: {}, carregou: new Set(),
        lob: { papel: uid === 'gm' ? 'mestre' : 'player', meusPedidos: { s1: {} }, sessDe: { s1: { id: 's1' } }, meuMembro: {} } },
      document: { hidden: false, addEventListener: (t, f) => { if (t === 'input') ouvirDigitar.push(f); } },
      fxVazia: (f) => !f || !Object.entries(f).some(([k, v]) => k !== '__layout' && v !== '' && v !== false && v != null),
      fichasGuardadas: () => copias, fxAdicionar: (sistema, dados) => copias.push({ sistema, dados }),
      SISTEMA: { id: 'cpr' }, CHAT_LIM: 50, agora: horaDele, Date: class extends Date { static now() { return horaDele(); } },
      acesso: () => 'ok', mestreDeVerdade: () => false, naSala: () => true,
      setTimeout: (f, ms) => depois(() => { if (vivo) f(); }, ms), clearTimeout: cancelar, setInterval: () => 0, clearInterval() {},
      toast() {}, mudou() {}, laserChegou() {}, recebeuAlertas() {}, recebeuAtaques() {}, addEventListener() {},
    };
    const site = new Function(...Object.keys(doSite), `${SALA};const naSessao = (sid, n) => salaAoVivo.col(sid, n);${FICHAS};
      return { sincFichas, naSessao, doMestre: typeof fichaDoMestre === 'function' ? fichaDoMestre : (dados) => ({ dados, ts: agora(), por: S.me, nome: '' }) };`)(...Object.values(doSite));
    const ap = {
      copias, guardado,
      get ficha() { return window.__fichaLocal(); },
      digitar(k, v) { tela[k] = v; ouvirDigitar.forEach((f) => f({ target: { dataset: { f: k } } })); save(); },
      botao(k, v) { tela[k] = v; save(); }, // dado, dano, caixinha: muda sem ninguém digitar no campo
      fechar() { vivo = false; for (const s of [...sockets]) s.close(); },
      cair() { online = false; for (const s of [...sockets]) s.cair(); },
      voltar() { online = true; },
    };
    if (uid !== 'gm') site.sincFichas();
    else {
      let vista = null; const ref = site.naSessao('s1', 'fichas').doc('p1');
      ref.onSnapshot((s) => { vista = s.data() || null; });
      let vez = Promise.resolve(); // uma mudança por vez: a próxima espera o servidor confirmar esta
      ap.mexer = (k, v) => { vez = vez.then(() => ref.set(site.doMestre({ ...vista.dados, [k]: v }, vista))).catch(() => {}); };
    }
    return ap;
  }
  return { passar, sorte, aparelho, naSala: () => sala.banco.docPegar('fichas', 'p1').dados, gravacoes: () => gravacoes };
}

const FICHA = Object.fromEntries([['NOME', 'Kira'], ...Array.from({ length: 12 }, (_, i) => ['CAMPO ' + i, String(i)])]);

// dois ou três aparelhos do mesmo player, cada um mexendo nos campos dele (ou, em `mesmosCampos`, todos nos mesmos)
async function partida(semente, op) {
  const m = mundo(semente), r = m.sorte, demora = 10 + r() * 150, varia = r() * 200, atraso = () => demora + r() * varia;
  const novo = (extra) => ({ atraso, relogio: op.relogios ? Math.round((r() - 0.5) * 600000) : 0, ...extra });
  const nomes = ['A', 'B', 'C'].slice(0, r() < 0.3 ? 3 : 2), aps = [m.aparelho('p1', novo({ ficha: FICHA }))];
  await m.passar(4000);
  for (const _ of nomes.slice(1)) aps.push(m.aparelho('p1', novo()));
  const gm = op.mestre ? m.aparelho('gm', novo()) : null;
  await m.passar(6000);
  const certo = {}, fora = new Set();
  for (let i = 0, passos = 4 + Math.floor(r() * 14); i < passos; i++) {
    const q = Math.floor(r() * aps.length), v = String(100 + i), k = `${op.mesmosCampos ? 'X' : nomes[q]}${Math.floor(r() * 3)}`;
    if (gm && r() < 0.3) { const g = 'G' + Math.floor(r() * 2); gm.mexer(g, v); certo[g] = v; }
    if (op.fecha && r() < 0.12) { // fecha a página (às vezes antes de mandar) e abre de novo
      if (r() < 0.5) await m.passar(500);
      const { guardado } = aps[q]; aps[q].fechar(); aps[q] = m.aparelho('p1', novo({ guardado })); await m.passar(r() * 400);
    }
    if (op.cai && fora.has(q) && r() < 0.5) { aps[q].voltar(); fora.delete(q); } else if (op.cai && r() < 0.12) { aps[q].cair(); fora.add(q); }
    aps[q][r() < 0.5 ? 'digitar' : 'botao'](k, v); certo[k] = v;
    await m.passar(r() < 0.4 ? r() * 60 : r() * 3000);
  }
  aps.forEach((a) => a.voltar());
  await m.passar(90000);
  const sala = m.naSala(), campos = [...new Set([...Object.keys(sala), ...Object.keys(certo)])];
  return {
    perdeu: op.mesmosCampos ? [] : Object.keys(certo).filter((k) => sala[k] !== certo[k]),
    diferentes: aps.flatMap((a) => campos.filter((k) => (a.ficha[k] ?? '') !== (sala[k] ?? ''))),
    copias: aps.reduce((s, a) => s + a.copias.length, 0), gravacoes: m.gravacoes(),
  };
}

// os dois gravam no mesmo milésimo
async function mesmoInstante() {
  const m = mundo(1), a = m.aparelho('p1', { ficha: FICHA }); await m.passar(4000);
  const b = m.aparelho('p1'); await m.passar(4000);
  a.botao('A0', 'do PC'); b.botao('B0', 'do celular'); await m.passar(15000);
  return [m.naSala(), a.ficha, b.ficha].every((f) => f.A0 === 'do PC' && f.B0 === 'do celular');
}

const N = Number(process.argv[2]) || 300;
let ruins = 0;
const checar = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALHA ') + msg); if (!ok) ruins++; };
checar(await mesmoInstante(), 'dois aparelhos no mesmo milésimo: ficam as duas mudanças');
for (const [nome, op] of Object.entries({
  'mexendo juntos': {}, 'com a internet caindo': { cai: true }, 'fechando e abrindo a página': { fecha: true },
  'com os relógios errados': { relogios: true }, 'com o mestre mexendo junto': { mestre: true },
  'tudo de uma vez': { mestre: true, relogios: true, fecha: true, cai: true }, 'todos nos mesmos campos': { mesmosCampos: true, relogios: true },
})) {
  const t = { perdas: 0, diferentes: 0, copias: 0, max: 0, ex: null };
  for (let s = 1; s <= N; s++) {
    const p = await partida(s, op);
    if (p.perdeu.length) { t.perdas++; t.ex = t.ex || `partida ${s}: ${p.perdeu}`; }
    if (p.diferentes.length) { t.diferentes++; t.ex = t.ex || `partida ${s}: ${p.diferentes}`; }
    t.copias += p.copias; t.max = Math.max(t.max, p.gravacoes);
  }
  checar(!t.perdas && !t.diferentes, `${nome}: ${t.perdas} de ${N} partidas perderam mudança, ${t.diferentes} terminaram com fichas diferentes${t.ex ? ' (' + t.ex + ')' : ''}`);
  if (!op.mesmosCampos) checar(!t.copias, `${nome}: ninguém ganha cópia sem precisar na página Fichas: ${t.copias}`);
  checar(t.max <= 90, `${nome}: ninguém fica gravando sem parar: no máximo ${t.max} numa partida`);
}
process.exit(ruins ? 1 : 0);
