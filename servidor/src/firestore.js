// Leituras no Firestore pela API REST, com o token da própria pessoa: as regras do banco (firebase/firestore.rules)
// valem igual valem pro site. Serve pra conferir se a pessoa está na mesa (a mesma conta de liberado() das regras)
// e pra trazer o chat antigo na primeira vez que a sala abre no servidor.
import { donoDoToken } from './token.js';

const base = (p) => `https://firestore.googleapis.com/v1/projects/${p}/databases/(default)/documents`;

// Credencial de quem pediu: o token do login e, com o App Check ligado no site, o sinal dele. Com o App Check
// aplicado no Firestore, pedido sem esse sinal é recusado, então ele vai junto (cabeçalho X-Firebase-AppCheck).
const AC_OK = /^[A-Za-z0-9_.-]{1,4096}$/;
export const credencial = (token, ac) => (typeof ac === 'string' && AC_OK.test(ac) ? { id: String(token || ''), ac } : String(token || ''));
export const idDe = (c) => (c && typeof c === 'object' ? c.id : c);
const autorizacao = (c) => (c && typeof c === 'object' ? { Authorization: 'Bearer ' + c.id, 'X-Firebase-AppCheck': c.ac } : { Authorization: 'Bearer ' + c });

function valor(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(valor);
  if ('mapValue' in v) return campos(v.mapValue.fields);
  return null;
}
export function campos(f) {
  const o = {};
  for (const [k, v] of Object.entries(f || {})) o[k] = valor(v);
  return o;
}

// o documento como a API devolve: { fields, updateTime (a hora do Google, que ninguém forja) }
async function lerBruto(projeto, token, caminho, buscar) {
  const r = await buscar(base(projeto) + '/' + caminho, { headers: autorizacao(token) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('firestore ' + r.status);
  return r.json();
}
async function lerDoc(projeto, token, caminho, buscar) {
  const d = await lerBruto(projeto, token, caminho, buscar);
  return d && campos(d.fields);
}

const idOk = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(s);

// entrada direta: o pedido vale com o código de agora, feito antes de ele vencer. Código trocado não abre mais: quem
// já tinha entrado com ele está nos membros (o site do mestre registra antes de trocar). A sessão e o pedido levam o
// número do convite (codigoId), que as regras do banco só deixam gravar com o código certo; sessão antiga, que ainda
// não renovou, tem o próprio código
export function pedidoVale(sess, pedido, gravadoEm) {
  if (!pedido || pedido.cancelado === true) return false;
  if (sess.codigo ? pedido.codigo !== sess.codigo : !sess.codigoId || pedido.codigoId !== sess.codigoId) return false;
  return !sess.codigoExpira || gravadoEm <= sess.codigoExpira;
}

// { ok, mestre, gm }: o mestre dono da sessão (com a chave de mestre), quem ele aprovou ou, na entrada direta,
// quem pediu com o código valendo; sessão encerrada só pro mestre
export async function conferirAcesso(projeto, token, sid, uid, buscar = fetch) {
  if (!idOk(sid) || !idOk(uid)) return { ok: false };
  const marca = await lerDoc(projeto, token, `sessoes/${sid}`, buscar);
  if (!marca || !idOk(marca.gm)) return { ok: false };
  const gm = marca.gm;
  const s = await lerDoc(projeto, token, `mestres/${gm}/sessoes/${sid}`, buscar);
  if (!s) return { ok: false };
  if (uid === gm) {
    if (donoDoToken(idDe(token))) return { ok: true, mestre: true, gm };
    const chave = await lerDoc(projeto, token, `chaves/${uid}`, buscar).catch(() => null);
    return { ok: true, mestre: !!chave, gm };
  }
  if (s.encerrada === true) return { ok: false };
  const m = await lerDoc(projeto, token, `mestres/${gm}/sessoes/${sid}/membros/${uid}`, buscar);
  const estado = m ? m.estado : 'nenhum';
  if (estado === 'aprovado') return { ok: true, mestre: false, gm };
  if (estado !== 'nenhum') return { ok: false };
  if (s.aprovacao === 'automatica') {
    const p = await lerBruto(projeto, token, `mestres/${gm}/sessoes/${sid}/pedidos/${uid}`, buscar);
    if (p && pedidoVale(s, campos(p.fields), Date.parse(p.updateTime))) return { ok: true, mestre: false, gm };
  }
  return { ok: false };
}

// uma coleção de dentro de um documento (pai: sessoes/{sid}, por exemplo), ordenada pelo ts se direcao vier
async function consultarEm(projeto, token, pai, colecao, direcao, limite, buscar) {
  const q = { from: [{ collectionId: colecao }], limit: limite };
  if (direcao) q.orderBy = [{ field: { fieldPath: 'ts' }, direction: direcao }];
  const r = await buscar(`${base(projeto)}/${pai}:runQuery`, {
    method: 'POST',
    headers: { ...autorizacao(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: q }),
  });
  if (!r.ok) throw new Error('firestore ' + r.status);
  const linhas = await r.json();
  return (Array.isArray(linhas) ? linhas : []).filter((l) => l && l.document).map((l) => ({ ...campos(l.document.fields), id: l.document.name.split('/').pop() }));
}
const consultar = (projeto, token, sid, colecao, direcao, limite, buscar) => consultarEm(projeto, token, `sessoes/${sid}`, colecao, direcao, limite, buscar);

// as últimas mensagens do chat que ficaram no Firestore (antes do servidor da sala), da mais velha pra mais nova
export async function lerChatAntigo(projeto, token, sid, buscar = fetch, limite = 200) {
  if (!idOk(sid)) return [];
  const l = await consultar(projeto, token, sid, 'chat', 'DESCENDING', limite, buscar);
  return l.map((d) => ({ id: d.id, autor: d.autor, texto: d.texto, ts: d.ts })).reverse();
}

// o quadro da História que ficou no Firestore: as coisas (sessoes/{sid}/quadro) e o fundo escolhido pelo mestre
// (mestres/{gm}/sessoes/{sid}/conteudo/quadro)
export async function lerQuadroAntigo(projeto, token, sid, gm, buscar = fetch, limite = 1000) {
  if (!idOk(sid) || !idOk(gm)) return { itens: [], conf: null };
  const [itens, conf] = await Promise.all([
    consultar(projeto, token, sid, 'quadro', 'ASCENDING', limite, buscar),
    lerDoc(projeto, token, `mestres/${gm}/sessoes/${sid}/conteudo/quadro`, buscar),
  ]);
  return { itens, conf };
}

// os documentos da mesa que ficaram no Firestore, lidos com o token do mestre (que vê tudo): fichas dos players,
// alertas recentes e ataques da sessão; fichas e estado do mestre (no espaço particular dele)
export async function lerDocsAntigos(projeto, token, sid, gm, buscar = fetch) {
  if (!idOk(sid) || !idOk(gm)) return {};
  const priv = `data/users/${gm}/s-${sid}`;
  // sem permissão numa parte (mestre sem a chave não lista as fichas, por exemplo) = nada daquela parte;
  // outra falha (rede, Firestore fora) sobe e a importação fica pra próxima vez
  const ou = (p) => p.catch((e) => { if (/firestore 403/.test(e && e.message)) return []; throw e; });
  const [livros, fichas, alertas, ataques, fichasMestre, ...estado] = await Promise.all([
    ou(lerLivrosAntigos(projeto, token, sid, gm, buscar)),
    ou(consultar(projeto, token, sid, 'fichas', null, 200, buscar)),
    ou(consultar(projeto, token, sid, 'alertas', 'DESCENDING', 3, buscar)),
    ou(consultar(projeto, token, sid, 'ataques', null, 300, buscar)),
    ou(consultarEm(projeto, token, priv, 'fichasMestre', null, 500, buscar)),
    ...['ordem', 'ocultas', 'mortas', 'favoritas'].map((d) => lerDoc(projeto, token, `${priv}/mestreEstado/${d}`, buscar).then((x) => (x ? { ...x, id: d } : null))),
  ]);
  return { livros, fichas, alertas, ataques, fichasMestre, mestreEstado: estado.filter(Boolean) };
}

// a cópia da ficha de um player (ele lê a dele): vem quando ele entra, se o mestre ainda não trouxe
export async function lerFichaAntiga(projeto, token, sid, uid, buscar = fetch) {
  if (!idOk(sid) || !idOk(uid)) return null;
  const d = await lerDoc(projeto, token, `sessoes/${sid}/fichas/${uid}`, buscar);
  return d ? { ...d, id: uid } : null;
}

// a lista dos livros da mesa (o mestre compartilhou; a mesa toda lê): os PDFs antigos estão em livrosPartes
export async function lerLivrosAntigos(projeto, token, sid, gm, buscar = fetch) {
  if (!idOk(sid) || !idOk(gm)) return [];
  return consultarEm(projeto, token, `mestres/${gm}/sessoes/${sid}`, 'livros', null, 100, buscar);
}

// uma imagem antiga (assets/{id}: data URL no próprio documento) → { tipo, bytes }
export async function lerImagemAntiga(projeto, token, fid, buscar = fetch) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(fid || '')) return null;
  const d = await lerDoc(projeto, token, `assets/${fid}`, buscar);
  const m = d && typeof d.url === 'string' && /^data:(image\/(?:jpeg|png|webp|gif|avif));base64,(.*)$/.exec(d.url);
  if (!m) return null;
  return { tipo: m[1], bytes: Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)) };
}

// os NPCs que ficaram no Firestore, com o token do mestre: o player não lista os ocultos
export async function lerNpcsAntigos(projeto, token, sid, gm, buscar = fetch) {
  if (!idOk(sid) || !idOk(gm)) return [];
  return consultarEm(projeto, token, `mestres/${gm}/sessoes/${sid}`, 'npcs', null, 500, buscar);
}

// o conteúdo do mestre que a mesa toda lê: conteudo/mapa, lugares, missões e reputação; e as missões aceitas. Os NPCs
// vêm à parte (lerNpcsAntigos)
export async function lerConteudoAntigo(projeto, token, sid, gm, buscar = fetch) {
  if (!idOk(sid) || !idOk(gm)) return {};
  const pai = `mestres/${gm}/sessoes/${sid}`;
  const ou = (p) => p.catch((e) => { if (/firestore 403/.test(e && e.message)) return []; throw e; });
  const [conteudo, locais, missoes, reputacao, aceites] = await Promise.all([
    ...['conteudo', 'locais', 'missoes', 'reputacao'].map((c) => ou(consultarEm(projeto, token, pai, c, null, 500, buscar))),
    ou(consultar(projeto, token, sid, 'aceites', null, 3000, buscar)),
  ]);
  return { conteudo, locais, missoes, reputacao, aceites };
}
