// Sketcher — service worker: permite instalar como app e abrir sem internet.
// A página (index.html) vem sempre da internet quando dá; sem conexão, abre a última cópia guardada.
// O CSS e o JS ficam em site/ com a impressão digital no nome: uma vez baixados, valem pra sempre, e os
// que a página nova não usa mais saem da cópia guardada. Firebase, Google e imagens de fora: direto.
const CACHE = 'sketcher-v2';
const MESMO_SITE = (u) => u.origin === location.origin;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));

// guarda a página e tira da cópia os arquivos de site/ que ela não usa mais
async function guardarPagina(resp) {
  const cache = await caches.open(CACHE);
  const texto = await resp.clone().text();
  await cache.put('./', resp);
  const usados = new Set([...texto.matchAll(/(?:href|src)="(site\/[^"]+)"/g)].map((m) => new URL(m[1], location.href).href));
  // a página também cita arquivos que só baixa se precisar (a arte da tela inicial de cada tamanho): não busca, mas não apaga
  const citados = new Set([...texto.matchAll(/"(site\/[^"]+)"/g)].map((m) => new URL(m[1], location.href).href));
  for (const req of await cache.keys()) if (req.url.includes('/site/') && !citados.has(req.url)) await cache.delete(req);
  // já deixa os arquivos da versão nova guardados (a próxima abertura sem internet funciona)
  for (const url of usados) if (!(await cache.match(url))) { try { const r = await fetch(url); if (r.ok) await cache.put(url, r); } catch { /* fica pra próxima */ } }
}

self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || !MESMO_SITE(u)) return;
  if (r.mode === 'navigate') {
    // a página pergunta sempre pro servidor se mudou (sem usar a cópia de até 10 min que o navegador guarda do
    // GitHub Pages): versão nova publicada aparece na próxima vez que abrir. Se vier de um redirecionamento,
    // pede do jeito normal (o navegador não aceita resposta redirecionada no lugar da página).
    const pagina = /\/(index\.html)?$/.test(u.pathname)
      ? fetch(u.href, { cache: 'no-cache', credentials: 'same-origin' }).then((x) => (x.redirected ? fetch(r) : x))
      : fetch(r);
    e.respondWith(pagina.then((resp) => {
      if (resp.ok && /\/(index\.html)?$/.test(u.pathname)) e.waitUntil(guardarPagina(resp.clone()));
      return resp;
    }).catch(() => caches.match(r).then((c) => c || caches.match('./')).then((c) => c || Response.error())));
    return;
  }
  if (u.pathname.includes('/site/')) {
    e.respondWith(caches.match(r).then((c) => c || fetch(r).then((resp) => {
      if (resp.ok) { const copia = resp.clone(); e.waitUntil(caches.open(CACHE).then((cache) => cache.put(r, copia))); }
      return resp;
    })));
    return;
  }
  // o resto do próprio site (fb.js, pdf.js, ícones…): internet primeiro, cópia guardada sem conexão
  e.respondWith(fetch(r).then((resp) => {
    if (resp.ok && !u.search) { const copia = resp.clone(); e.waitUntil(caches.open(CACHE).then((cache) => cache.put(r, copia))); }
    return resp;
  }).catch(() => caches.match(r).then((c) => c || Response.error())));
});
