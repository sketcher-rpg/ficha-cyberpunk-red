// Confere o "ID token" do login do Firebase (o mesmo que o site manda pro Firestore): assinatura RS256 com as chaves
// públicas do Google, projeto certo (aud/iss) e dentro da validade. Devolve o uid da pessoa ou lança erro.
// Referência: https://firebase.google.com/docs/auth/admin/verify-id-tokens (seção "using a third-party JWT library").

const CHAVES_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let cache = { chaves: null, ate: 0 };

const deB64url = (s) => {
  const b = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  return Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
};
const json = (s) => JSON.parse(new TextDecoder().decode(deB64url(s)));

async function chavesDoGoogle(buscar, agora) {
  if (cache.chaves && agora < cache.ate) return cache.chaves;
  const r = await buscar(CHAVES_URL);
  if (!r.ok) throw new Error('chaves ' + r.status);
  const j = await r.json();
  const idade = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
  cache = { chaves: j.keys || [], ate: agora + (idade ? Number(idade[1]) * 1000 : 3600e3) };
  return cache.chaves;
}

// a conta do responsável é mestre mesmo sem o documento chaves/{uid} (igual a donoDoSite() nas regras): o e-mail
// confirmado do login, lido do token (só use depois de verificarToken ter conferido a assinatura)
export const DONOS = ['matheus95533@gmail.com'];
export function donoDoToken(token) {
  try { const d = json(String(token).split('.')[1]); return d.email_verified === true && DONOS.includes(String(d.email || '').toLowerCase()); } catch { return false; }
}

export async function verificarToken(token, projeto, { buscar = fetch, agora = Date.now(), chaves = null } = {}) {
  const partes = String(token || '').split('.');
  if (partes.length !== 3 || !projeto) throw new Error('token');
  let cab, dados;
  try { cab = json(partes[0]); dados = json(partes[1]); } catch { throw new Error('token'); }
  if (cab.alg !== 'RS256' || !cab.kid) throw new Error('token');
  const lista = chaves || await chavesDoGoogle(buscar, agora);
  const jwk = lista.find((k) => k.kid === cab.kid);
  if (!jwk) throw new Error('token');
  const chave = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', chave, deB64url(partes[2]), new TextEncoder().encode(partes[0] + '.' + partes[1]));
  if (!ok) throw new Error('token');
  const s = agora / 1000;
  if (dados.aud !== projeto || dados.iss !== 'https://securetoken.google.com/' + projeto) throw new Error('token');
  if (!(dados.exp > s) || !(dados.iat <= s + 300) || (dados.auth_time !== undefined && !(dados.auth_time <= s + 300))) throw new Error('token');
  if (typeof dados.sub !== 'string' || !dados.sub || dados.sub.length > 128) throw new Error('token');
  return dados.sub;
}
