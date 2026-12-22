// Apoio dos testes do servidor: chaves RSA de mentira (no lugar das do Google), tokens assinados com elas e um
// fetch falso que responde as chaves e os documentos do Firestore.
const b64url = (u8) => Buffer.from(u8).toString('base64url');
const txt = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));

export async function gerarChaves(kid = 'k1') {
  const par = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pub = await crypto.subtle.exportKey('jwk', par.publicKey);
  return { kid, privada: par.privateKey, jwk: { kty: 'RSA', n: pub.n, e: pub.e, kid, alg: 'RS256', use: 'sig' } };
}

export async function token(chaves, dados = {}, cab = {}) {
  const s = Math.floor(Date.now() / 1000);
  const corpo = { iss: 'https://securetoken.google.com/ficha-cpr', aud: 'ficha-cpr', auth_time: s - 60, iat: s - 10, exp: s + 3600, sub: 'p1', ...dados };
  const a = txt({ alg: 'RS256', kid: chaves.kid, typ: 'JWT', ...cab }) + '.' + txt(corpo);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', chaves.privada, new TextEncoder().encode(a));
  return a + '.' + b64url(new Uint8Array(sig));
}

// documento no formato da API REST do Firestore
export function docRest(caminho, dados, hora = Date.now()) {
  const v = (x) => (typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
    : Number.isInteger(x) ? { integerValue: String(x) } : typeof x === 'number' ? { doubleValue: x }
    : Array.isArray(x) ? { arrayValue: { values: x.map(v) } } : x === null ? { nullValue: null }
    : { mapValue: { fields: Object.fromEntries(Object.entries(x).map(([k, y]) => [k, v(y)])) } });
  return { name: 'projects/ficha-cpr/databases/(default)/documents/' + caminho, updateTime: new Date(hora).toISOString(), fields: Object.fromEntries(Object.entries(dados).map(([k, y]) => [k, v(y)])) };
}

// fetch falso: chaves do Google + documentos (caminho → dados; horas: caminho → quando foi gravado) + chat antigo de
// cada sessão
export function fetchFalso({ jwks = [], docs = {}, chat = {}, quadro = {}, colecoes = {}, negar = [], horas = {}, falhar = false } = {}) {
  const pedidos = [];
  const f = async (url, op = {}) => {
    pedidos.push({ url, op });
    const resp = (status, corpo, h = {}) => ({ ok: status < 300, status, headers: new Map(Object.entries(h)), json: async () => corpo });
    if (url.includes('googleapis.com/service_accounts')) return resp(200, { keys: jwks }, { 'cache-control': 'public, max-age=3600' });
    if (falhar) return resp(500, {});
    const m = /\/documents\/(.+)$/.exec(url);
    if (!m) return resp(404, {});
    const caminho = decodeURIComponent(m[1]);
    const q = /^(.+):runQuery$/.exec(caminho);
    if (q) {
      const sq = JSON.parse(op.body).structuredQuery, colecao = sq.from[0].collectionId, ord = sq.orderBy && sq.orderBy[0];
      const sid = /^sessoes\/([^/]+)$/.exec(q[1]);
      const fonte = sid && colecao === 'chat' ? chat[sid[1]] : sid && colecao === 'quadro' ? quadro[sid[1]] : colecoes[q[1] + '/' + colecao];
      if (negar.includes(q[1] + '/' + colecao)) return resp(403, {});
      let l = (fonte || []).slice();
      if (ord) l.sort((a, b) => (ord.direction === 'DESCENDING' ? b.ts - a.ts : a.ts - b.ts));
      return resp(200, l.slice(0, sq.limit).map(({ id, ...x }) => ({ document: docRest(`${q[1]}/${colecao}/${id}`, x) })));
    }
    if (caminho in docs) return resp(200, docRest(caminho, docs[caminho], horas[caminho]));
    // um documento de uma das coleções (colecoes['pai/col'] = [{ id, ... }])
    const i = caminho.lastIndexOf('/'), achado = (colecoes[caminho.slice(0, i)] || []).find((x) => x.id === caminho.slice(i + 1));
    if (achado) { const { id: _id, ...x } = achado; return resp(200, docRest(caminho, x)); }
    return resp(404, { error: { code: 404 } });
  };
  f.pedidos = pedidos;
  return f;
}
