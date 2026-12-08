// Leituras no Firestore pela API REST, com o token da própria pessoa: as regras do banco (firebase/firestore.rules)
// valem igual valem pro site. Serve pra conferir se a pessoa está na mesa (a mesma conta de liberado() das regras)
// e pra trazer o chat antigo na primeira vez que a sala abre no servidor.

const base = (p) => `https://firestore.googleapis.com/v1/projects/${p}/databases/(default)/documents`;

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

async function lerDoc(projeto, token, caminho, buscar) {
  const r = await buscar(base(projeto) + '/' + caminho, { headers: { Authorization: 'Bearer ' + token } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('firestore ' + r.status);
  return campos((await r.json()).fields);
}

const idOk = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(s);

// { ok, mestre, gm }: o mestre dono da sessão (com a chave de mestre), quem ele aprovou ou, na entrada direta,
// quem pediu com um código aceito; sessão encerrada só pro mestre
export async function conferirAcesso(projeto, token, sid, uid, buscar = fetch) {
  if (!idOk(sid) || !idOk(uid)) return { ok: false };
  const marca = await lerDoc(projeto, token, `sessoes/${sid}`, buscar);
  if (!marca || !idOk(marca.gm)) return { ok: false };
  const gm = marca.gm;
  const s = await lerDoc(projeto, token, `mestres/${gm}/sessoes/${sid}`, buscar);
  if (!s) return { ok: false };
  if (uid === gm) {
    const chave = await lerDoc(projeto, token, `chaves/${uid}`, buscar).catch(() => null);
    return { ok: true, mestre: !!chave, gm };
  }
  if (s.encerrada === true) return { ok: false };
  const m = await lerDoc(projeto, token, `mestres/${gm}/sessoes/${sid}/membros/${uid}`, buscar);
  const estado = m ? m.estado : 'nenhum';
  if (estado === 'aprovado') return { ok: true, mestre: false, gm };
  if (estado !== 'nenhum') return { ok: false };
  if (s.aprovacao === 'automatica') {
    const p = await lerDoc(projeto, token, `mestres/${gm}/sessoes/${sid}/pedidos/${uid}`, buscar);
    if (p && p.cancelado !== true && (s.codigosAceitos || []).includes(p.codigo || '')) return { ok: true, mestre: false, gm };
  }
  return { ok: false };
}

// uma coleção de dentro da sessão (sessoes/{sid}/<colecao>), ordenada pelo ts
async function consultar(projeto, token, sid, colecao, direcao, limite, buscar) {
  const r = await buscar(`${base(projeto)}/sessoes/${sid}:runQuery`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: colecao }], orderBy: [{ field: { fieldPath: 'ts' }, direction: direcao }], limit: limite } }),
  });
  if (!r.ok) throw new Error('firestore ' + r.status);
  const linhas = await r.json();
  return (Array.isArray(linhas) ? linhas : []).filter((l) => l && l.document).map((l) => ({ ...campos(l.document.fields), id: l.document.name.split('/').pop() }));
}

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
