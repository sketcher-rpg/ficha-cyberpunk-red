// Firebase falso pra testes: mesma API modular usada em fb.js, dados no localStorage,
// e as regras de firestore.rules reproduzidas em JS (pra pegar fluxos que o servidor recusaria).
const W = window;
if (!W.__FAKE) {
  const u = (location.hash.match(/u=(\w+)/) || [])[1] || null;
  const NAMES = { gm: 'Matheus Mestre', p1: 'Ana Jogadora', p2: 'Beto', x: 'Intruso' };
  const _g = Storage.prototype.getItem, _s = Storage.prototype.setItem, _r = Storage.prototype.removeItem;
  const solo = /solo=1/.test(location.hash); // um aparelho de uma pessoa só: sem prefixo nas chaves (igual ao site de verdade)
  const pre = (st, k) => (!solo && st === localStorage && (String(k).startsWith('cpr-com') || String(k).startsWith('cpr-ficha')) ? (u || 'anon') + ':' + k : k);
  Storage.prototype.getItem = function (k) { return _g.call(this, pre(this, k)); };
  Storage.prototype.setItem = function (k, v) { return _s.call(this, pre(this, k), v); };
  Storage.prototype.removeItem = function (k) { return _r.call(this, pre(this, k)); };
  const KEY = 'fakefs';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
  const F = W.__FAKE = { store: load(), subs: new Set(), negados: [], user: null, logado: sessionStorage.getItem('fake-login') === '1' || /login=1/.test(location.hash) };
  // conta excluída não entra de novo pelo #login=1 do endereço (no site de verdade ela deixa de existir)
  try { if (JSON.parse(localStorage.getItem('fake-excluidas') || '[]').includes(u)) F.logado = false; } catch { /* ok */ }
  F.user = u && F.logado ? { uid: u, displayName: NAMES[u] || u, email: u + '@x', providerData: [{ providerId: 'google.com' }], getIdToken: async () => 'fake:' + u } : null;
  // contas de e-mail e senha (ficam no localStorage; quem entrou fica no sessionStorage, como o login do Google)
  F.contas = () => { try { return JSON.parse(_g.call(localStorage, 'fake-contas') || '{}'); } catch { return {}; } };
  F.gravarContas = (c) => _s.call(localStorage, 'fake-contas', JSON.stringify(c));
  F.deEmail = (email) => { const c = F.contas()[email]; return c ? { uid: c.uid, displayName: c.nome || null, email, providerData: [{ providerId: 'password' }], getIdToken: async () => 'fake:' + c.uid } : null; };
  const emailLogado = sessionStorage.getItem('fake-email');
  if (emailLogado && F.deEmail(emailLogado)) F.user = F.deEmail(emailLogado);
  F.save = () => { localStorage.setItem(KEY, JSON.stringify(F.store)); F.subs.forEach((f) => f()); };
  addEventListener('storage', (e) => { if (e.key === KEY) { F.store = load(); F.subs.forEach((f) => f()); } });
  F.u0 = u;
  // o mestre dos testes já foi liberado no console (u=m2 com #semchave testa a tela de quem não tem acesso)
  if (!/semchave/.test(location.hash) && !F.store['chaves/gm']) { F.store['chaves/gm'] = { ts: 1 }; localStorage.setItem(KEY, JSON.stringify(F.store)); }
}
const F = W.__FAKE;
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const segs = (p) => p.split('/');
const parent = (p) => segs(p).slice(0, -1).join('/');
let n = 0; const nid = () => 'f' + Date.now().toString(36) + (n++) + Math.random().toString(36).slice(2, 6);

// ---------- regras (transcritas de firestore.rules) ----------
const D = () => F.store;
const uidAtual = () => (F.user ? F.user.uid : null);
function liberado(gm, sid) {
  const me = uidAtual(); if (!me) return false;
  if (me === gm) return true;
  const s = D()[`mestres/${gm}/sessoes/${sid}`]; if (!s) return false;
  if (s.encerrada === true) return false;
  const m = D()[`mestres/${gm}/sessoes/${sid}/membros/${me}`];
  const estado = m ? m.estado : 'nenhum';
  if (estado === 'aprovado') return true;
  const p = D()[`mestres/${gm}/sessoes/${sid}/pedidos/${me}`];
  return estado === 'nenhum' && s.aprovacao === 'automatica' && !!p && p.cancelado !== true && conviteBate(s, p);
}
const antiga = (s) => s.codigo != null; // sessão que ainda não renovou o código
const conviteBate = (s, p) => (antiga(s) ? p.codigo === s.codigo : s.codigoId != null && p.codigoId === s.codigoId);
function codigoVale(gm, sid, s, p) {
  if (!conviteBate(s, p) || (s.codigoExpira && Date.now() > s.codigoExpira)) return false;
  if (antiga(s)) return !('codigoId' in p);
  const it = ((D()['pedidos/' + uidAtual()] || {}).itens || {})[sid], c = it && D()['convites/' + it.codigo];
  return !('codigo' in p) && !!c && c.gm === gm && c.sid === sid && c.codigoId === s.codigoId;
}
const gmDe = (sid) => (D()['sessoes/' + sid] || {}).gm;
const membroSala = (sid) => !!uidAtual() && !!D()['sessoes/' + sid] && liberado(gmDe(sid), sid);
const mestreOk = () => !!uidAtual() && !!D()['chaves/' + uidAtual()];
const gmSala = (sid) => !!uidAtual() && !!D()['sessoes/' + sid] && gmDe(sid) === uidAtual() && mestreOk();
function pode(op, path, novo) {
  // op: get | list | create | update | delete
  const me = uidAtual(); if (!me) return false;
  const s = segs(path), old = D()[path];
  const leitura = op === 'get' || op === 'list';
  const autorNovo = () => novo && novo.autor === me;
  const autorAtual = () => old && old.autor === me;
  const [c0, a, c1, b, c2, c, c3] = s;
  const so = (o, ks) => !!o && Object.keys(o).every((k) => ks.includes(k));
  const txt = (o, k, max) => !(k in o) || o[k] == null || (typeof o[k] === 'string' && o[k].length <= max);
  // tetos de tamanho (firestore.rules): tipo e tamanho de cada campo
  const num = (o, k) => !(k in o) || o[k] == null || typeof o[k] === 'number';
  const sn = (o, k) => !(k in o) || o[k] == null || typeof o[k] === 'boolean';
  const ehMapa = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const VISTO = ['historia', 'npcs', 'chat', 'missoes', 'perfil', 'ferramentas', 'novidades', 'mural', 'mapa', 'pistas'];
  const itemQuadro = (d) => Object.keys(d).length <= 16 && txt(d, 'texto', 5000) && txt(d, 'img', 200) && txt(d, 'cor', 40)
    && (!('pts' in d) || d.pts == null || (Array.isArray(d.pts) && d.pts.length <= 8000)) && ['x', 'y', 'w', 'h', 'tam', 'esp', 'ts'].every((k) => num(d, k))
    && (d.tipo !== 'marca' || so(d, ['tipo', 'x', 'y', 'cor', 'autor', 'ts']));
  const resumoConversa = (d) => Object.keys(d).length <= 12 && txt(d, 'ultimoTexto', 300) && txt(d, 'ultimoNpc', 100) && txt(d, 'ultimoDe', 20) && num(d, 'ultimoTs') && num(d, 'ts');
  const msgNpc = (d) => so(d, ['npc', 'de', 'autor', 'texto', 'ts']) && txt(d, 'npc', 100) && txt(d, 'de', 20) && txt(d, 'autor', 128) && typeof d.texto === 'string' && d.texto.length <= 2000 && num(d, 'ts');
  // lugares antigos do que mudou pro servidor da sala: com ele ligado (salaUrl), ninguém grava mais; só lê e apaga. Sem
  // salaUrl, valem as regras de antes: é como os testes montam uma mesa antiga (sala_teste.py, site_antigo)
  if (!leitura && op !== 'delete' && (W.FIREBASE_CONFIG || {}).salaUrl && (c0 === 'assets'
    || (c0 === 'data' && s.length > 4 && !(c2 === 'convite' && c === 'atual' && s.length === 6 && so(novo, ['codigo', 'codigoId', 'ts'])))
    || (c0 === 'mestres' && s.length === 6 && !['membros', 'pedidos'].includes(c2))
    || (c0 === 'sessoes' && s.length === 4 && ['quadro', 'chat', 'aceites', 'fichas', 'alertas', 'ataques'].includes(c1)))) return false;
  if (c0 === 'usuarios' && s.length === 2) return op === 'get' || (op === 'delete' && a === me) || (!leitura && op !== 'delete' && a === me && so(novo, ['nome', 'ts', 'termos', 'termosTs']) && typeof novo.nome === 'string' && novo.nome.length <= 80 && txt(novo, 'termos', 40) && num(novo, 'ts') && num(novo, 'termosTs'));
  if (c0 === 'perfis' && s.length === 2) return op === 'get' || (op === 'delete' && a === me) || (!leitura && op !== 'delete' && a === me && so(novo, ['apelido', 'personagem', 'papelPj', 'bio', 'foto', 'ts']) && txt(novo, 'apelido', 60) && txt(novo, 'personagem', 80) && txt(novo, 'papelPj', 60) && txt(novo, 'bio', 2000) && txt(novo, 'foto', 200) && num(novo, 'ts'));
  if (c0 === 'pedidos' && s.length === 2) return a === me && (leitura || op === 'delete' || (so(novo, ['itens', 'ts']) && ehMapa(novo.itens || {}) && Object.keys(novo.itens || {}).length <= 300 && num(novo, 'ts')));
  if (c0 === 'assets' && s.length === 2) return op === 'get' || (op === 'create' && so(novo, ['dono', 'url', 'ts']) && novo.dono === me && typeof novo.url === 'string' && novo.url.length < 1000000 && /^data:image\/(jpeg|png|webp|gif|avif);base64,/.test(novo.url)) || (op === 'delete' && old && old.dono === me);
  if (c0 === 'data' && a === 'users') {
    if (c1 !== me) return false;
    if (leitura || op === 'delete') return true;
    if (s.length === 4) return /^visto-[A-Za-z0-9_-]{1,64}$/.test(b) && so(novo, VISTO) && VISTO.every((k) => num(novo, k));
    return mestreOk();
  }
  if (c0 === 'chaves' && s.length === 2) return a === me && op === 'get'; // só o console cria (firestore.rules)
  if (c0 === 'convites' && s.length === 2) return op === 'get' || (op === 'create' && mestreOk() && novo.gm === me && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(a)) || ((op === 'update' || op === 'delete') && old && old.gm === me);
  if (c0 === 'mestres' && c1 === 'sessoes') {
    const gm = a, sid = b;
    if (s.length === 4) return op === 'get' || (op === 'list' && gm === me) || (!leitura && mestreOk() && gm === me && (op === 'delete' || novo.gm === me));
    if (s.length === 6 && c2 === 'membros') return leitura || (gm === me && mestreOk());
    if (s.length === 6 && c2 === 'pedidos') {
      if (leitura) return true;
      if (c !== me || c === gm) return false;
      if (op === 'delete') return true;
      const ss = D()[`mestres/${gm}/sessoes/${sid}`];
      if (!ss || (novo.cancelado !== true && !codigoVale(gm, sid, ss, novo))) return false; // só com o código valendo
      return so(novo, ['gm', 'codigo', 'codigoId', 'nome', 'ts', 'cancelado']) && txt(novo, 'gm', 128) && txt(novo, 'codigo', 20) && txt(novo, 'codigoId', 40) && txt(novo, 'nome', 200) && num(novo, 'ts') && sn(novo, 'cancelado');
    }
    if (s.length === 6) return leitura ? liberado(gm, sid) && (c2 !== 'npcs' || gm === me || op === 'list' || !(old && old.oculto)) : // npcs: no servidor, a lista do player só com where oculto == false
       (gm === me && mestreOk());
    return false;
  }
  if (c0 === 'sessoes') {
    const sid = a;
    if (s.length === 2) return op === 'get' || (op === 'create' && mestreOk() && novo.gm === me && !!D()[`mestres/${me}/sessoes/${sid}`]) || (op === 'update' && old && old.gm === me && novo && novo.gm === me) || (op === 'delete' && old && old.gm === me);
    const col = c1, id = b;
    if (s.length === 4 && col === 'quadro') {
      if (leitura) return membroSala(sid);
      if (op === 'delete') return autorAtual() || gmSala(sid);
      if (op === 'create') return membroSala(sid) && autorNovo() && ['texto', 'imagem', 'traco', 'marca'].includes(novo.tipo) && (gmSala(sid) || novo.tipo === 'marca') && itemQuadro(novo);
      if (op === 'update') return membroSala(sid) && (autorAtual() || gmSala(sid)) && novo.autor === old.autor && novo.tipo === old.tipo && itemQuadro(novo);
      return false;
    }
    if (s.length === 4 && ['mural', 'comentarios', 'descobertas', 'aceites'].includes(col)) {
      if (leitura) return membroSala(sid);
      if (op === 'delete') return autorAtual() || gmSala(sid);
      if (col === 'mural' || col === 'comentarios' || col === 'descobertas') return false; // mural e pistas antigos: só ler e apagar
      if (col === 'aceites') return membroSala(sid) && autorNovo() && id === novo.missao + '_' + me && so(novo, ['missao', 'autor', 'estado', 'ts']) && txt(novo, 'missao', 100) && txt(novo, 'estado', 20) && num(novo, 'ts');
      if (op === 'create') return membroSala(sid) && autorNovo();
      return false;
    }
    if (col === 'chat' && s.length === 4) {
      if (leitura) return membroSala(sid);
      if (op === 'delete') return autorAtual() || gmSala(sid);
      if (op === 'create') return membroSala(sid) && autorNovo() && so(novo, ['autor', 'texto', 'ts']) && typeof novo.texto === 'string' && novo.texto.length > 0 && novo.texto.length <= 1000 && typeof novo.ts === 'number';
      return false;
    }
    if (col === 'conversas') {
      if (s.length === 4) {
        if (op === 'list') return gmSala(sid);
        if (leitura || op === 'delete') return (id === me && membroSala(sid)) || gmSala(sid);
        return resumoConversa(novo) && (gmSala(sid) || (id === me && membroSala(sid) && so(novo, ['ultimoTs', 'ultimoTexto', 'ultimoNpc', 'ultimoDe', 'ts'])));
      }
      if (s.length === 6 && c2 === 'msgs') {
        if (leitura) return (id === me && membroSala(sid)) || gmSala(sid);
        if (op === 'create') return msgNpc(novo) && ((id === me && membroSala(sid) && autorNovo() && novo.de === 'jogador') || gmSala(sid));
        if (op === 'delete') return gmSala(sid);
        return false;
      }
    }
    if (col === 'fichas' && s.length === 4) {
      if (op === 'get') return (id === me && membroSala(sid)) || gmSala(sid);
      if (op === 'list') return gmSala(sid);
      if (op === 'delete') return !!me && (id === me || gmSala(sid));
      return novo.por === me && ((id === me && membroSala(sid)) || gmSala(sid))
        && so(novo, ['dados', 'ts', 'por', 'nome']) && ehMapa(novo.dados || {}) && Object.keys(novo.dados || {}).length <= 1000 && txt(novo, 'nome', 200) && num(novo, 'ts');
    }
    if (col === 'alertas' && s.length === 4) {
      if (leitura) return membroSala(sid);
      if (op === 'create') return gmSala(sid) && novo.autor === me && so(novo, ['texto', 'ts', 'autor']) && txt(novo, 'texto', 1000) && num(novo, 'ts');
      if (op === 'delete') return gmSala(sid);
      return false;
    }
    if (col === 'ataques' && s.length === 4) {
      if (op === 'get') return (old && old.alvo === me && membroSala(sid)) || gmSala(sid);
      if (op === 'list') return gmSala(sid) || membroSala(sid); // no servidor: só com where alvo == eu
      if (op === 'create' || op === 'delete') return gmSala(sid);
      if (op === 'update') {
        if (gmSala(sid)) return true;
        const ks = [...new Set([...Object.keys(novo), ...Object.keys(old || {})])].filter((k) => JSON.stringify(novo[k]) !== JSON.stringify((old || {})[k]));
        return !!old && old.alvo === me && membroSala(sid) && old.estado === 'pendente' && ['aceito', 'contestado'].includes(novo.estado) && ks.every((k) => k === 'estado' || k === 'respTs') && num(novo, 'respTs');
      }
    }
    if (col === 'denuncias' && s.length === 4) { // eram do mural antigo: só ler e apagar
      if (op === 'get') return id === me || gmSala(sid);
      if (op === 'list') return gmSala(sid);
      if (op === 'delete') return id === me || gmSala(sid);
      return false;
    }
  }
  return false;
}
function checar(op, path, novo) {
  // F.bloquear = ['chat']: simula regras antigas publicadas, que ainda não conhecem essa coleção
  // window.__recusar = 'regex' do caminho: recusa desde a abertura ('.' = tudo, como o banco faz com quem vem sem o App Check)
  const bloq = (W.__recusar && new RegExp(W.__recusar).test(path)) || (F.bloquear || []).some((c) => path.includes('/' + c + '/'));
  if (bloq || !pode(op, path, novo)) {
    F.negados.push(op + ' ' + path + ' as ' + uidAtual());
    const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; throw e;
  }
}

// ---------- app / auth ----------
export const initializeApp = (cfg) => ({ cfg });
export const getAuth = () => ({ get currentUser() { return F.user; } });
export class GoogleAuthProvider { setCustomParameters() {} }
export const getRedirectResult = async () => null;
export const onAuthStateChanged = (auth, cb) => { setTimeout(() => cb(F.user), 5); return () => {}; };
export const signInWithPopup = async () => { sessionStorage.setItem('fake-login', '1'); F.user = { uid: F.u0, displayName: F.u0, getIdToken: async () => 'fake:' + F.u0 }; };
export const signInWithRedirect = signInWithPopup;
export const signOut = async () => { sessionStorage.removeItem('fake-login'); sessionStorage.removeItem('fake-email'); F.user = null; };
const erroAuth = (code) => Object.assign(new Error(code), { code });
export const createUserWithEmailAndPassword = async (auth, email, senha) => {
  if (!/^\S+@\S+\.\S+$/.test(email)) throw erroAuth('auth/invalid-email');
  if (String(senha).length < 6) throw erroAuth('auth/weak-password');
  const c = F.contas(); if (c[email]) throw erroAuth('auth/email-already-in-use');
  c[email] = { uid: 'e' + Object.keys(c).length + email.replace(/\W/g, '').slice(0, 8), senha, nome: '' }; F.gravarContas(c);
  sessionStorage.setItem('fake-email', email); F.user = F.deEmail(email);
  return { user: F.user };
};
export const signInWithEmailAndPassword = async (auth, email, senha) => {
  const c = F.contas()[email];
  if (!c || c.senha !== senha) throw erroAuth('auth/invalid-credential');
  sessionStorage.setItem('fake-email', email); F.user = F.deEmail(email);
  return { user: F.user };
};
export const updateProfile = async (user, { displayName }) => { const c = F.contas(); if (c[user.email]) { c[user.email].nome = displayName; F.gravarContas(c); } user.displayName = displayName; };
export const sendPasswordResetEmail = async (auth, email) => { F.senhasNovas = [...(F.senhasNovas || []), email]; };
export const EmailAuthProvider = { credential: (email, senha) => ({ email, senha }) };
export const reauthenticateWithCredential = async (user, cred) => {
  const c = F.contas()[cred.email]; if (!c || c.senha !== cred.senha) throw erroAuth('auth/invalid-credential');
  F.reautenticou = (F.reautenticou || 0) + 1;
};
export const reauthenticateWithPopup = async () => { F.reautenticou = (F.reautenticou || 0) + 1; };
export const deleteUser = async () => { const em = sessionStorage.getItem('fake-email'); if (em) { const c = F.contas(); delete c[em]; F.gravarContas(c); sessionStorage.removeItem('fake-email'); F.user = null; return; } F.contasExcluidas = [...(F.contasExcluidas || []), F.u0]; localStorage.setItem('fake-excluidas', JSON.stringify(F.contasExcluidas)); sessionStorage.removeItem('fake-login'); F.user = null; };

// ---------- app check (window.__sinalTrava: o pedido do sinal nunca termina) ----------
export class ReCaptchaEnterpriseProvider {}
export const initializeAppCheck = () => ({});
export const getToken = () => (W.__sinalTrava ? new Promise(() => {}) : Promise.resolve({ token: 'sinal' }));

// ---------- firestore ----------
export const initializeFirestore = () => ({});
export const persistentLocalCache = (o) => ({ tipo: "persistente", ...o });
export const persistentMultipleTabManager = () => ({ tipo: "abas" });
export const terminate = async () => {};
export const clearIndexedDbPersistence = async () => { F.limpouCopia = (F.limpouCopia || 0) + 1; };
export function doc(base, path) {
  if (base && base.type === 'col' && path === undefined) return { type: 'doc', path: base.path + '/' + nid(), get id() { return segs(this.path).pop(); } };
  const p = base && base.type === 'col' ? base.path + '/' + path : path;
  if (segs(p).length % 2) throw new Error('doc parity ' + p);
  return { type: 'doc', path: p, id: segs(p).pop() };
}
export function collection(base, path) {
  const p = base && base.type === 'doc' ? base.path + '/' + path : path;
  if (segs(p).length % 2 === 0) throw new Error('col parity ' + p);
  return { type: 'col', path: p };
}
export const where = (f, op, v) => ({ k: 'where', f, op, v });
export const orderBy = (f, dir = 'asc') => ({ k: 'orderBy', f, dir });
export const limit = (n) => ({ k: 'limit', n });
export const query = (c, ...parts) => ({ type: 'q', path: c.path, parts });
const meta = { fromCache: false, hasPendingWrites: false };
const snapD = (path) => { const d = D()[path]; return { id: segs(path).pop(), exists: () => d !== undefined, data: () => clone(d), metadata: meta }; };
function rodar(q) {
  const parts = q.parts || [];
  let ds = Object.keys(D()).filter((p) => parent(p) === q.path).map(snapD);
  for (const w of parts.filter((x) => x.k === 'where')) ds = ds.filter((d) => { const x = d.data()[w.f]; return w.op === '==' ? x === w.v : w.op === '!=' ? x !== w.v : true; });
  const o = parts.find((x) => x.k === 'orderBy');
  if (o) ds = ds.filter((d) => d.data()[o.f] !== undefined).sort((a, b) => { const x = a.data()[o.f], y = b.data()[o.f]; return (x < y ? -1 : x > y ? 1 : 0) * (o.dir === 'desc' ? -1 : 1); });
  const l = parts.find((x) => x.k === 'limit'); if (l) ds = ds.slice(0, l.n);
  return { docs: ds, metadata: meta };
}
const tarde = () => new Promise((r) => setTimeout(r, 5));
export async function getDoc(r) { await tarde(); checar('get', r.path); return snapD(r.path); }
export async function getDocs(q) { await tarde(); checar('list', q.path + '/__x'); return rodar(q); }
function fundir(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') fundir(a[k], b[k]); else a[k] = b[k]; } return a; }
const semUndef = (d) => JSON.parse(JSON.stringify(d));
export async function setDoc(r, d, o) {
  await tarde();
  const old = D()[r.path];
  const novo = o && o.merge && old ? fundir(clone(old), semUndef(d)) : semUndef(d);
  checar(old === undefined ? 'create' : 'update', r.path, novo);
  D()[r.path] = novo; F.save();
}
export async function addDoc(c, d) { const r = doc(c); await setDoc(r, d); return r; }
export async function deleteDoc(r) { await tarde(); if (D()[r.path] === undefined) return; checar('delete', r.path); delete D()[r.path]; F.save(); }
export function onSnapshot(r, next, err) {
  let last, morto = false;
  const f = () => {
    if (morto) return;
    try {
      if (r.type === 'doc') { checar('get', r.path); const s = JSON.stringify(D()[r.path]) || '∅'; if (s !== last) { last = s; next(snapD(r.path)); } }
      else { checar('list', r.path + '/__x'); const q = r.type === 'q' ? r : { path: r.path, parts: [] }; const res = rodar(q); const s = JSON.stringify(res.docs.map((d) => [d.id, d.data()])); if (s !== last) { last = s; next(res); } }
    } catch (e) { morto = true; F.subs.delete(f); if (err) err(e); }
  };
  F.subs.add(f); setTimeout(f, 10);
  return () => { morto = true; F.subs.delete(f); };
}
