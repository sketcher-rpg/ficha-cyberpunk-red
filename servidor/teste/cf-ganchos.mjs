// Nos testes, "cloudflare:workers" vira o arquivo cf-workers.mjs (o Node não tem esse módulo)
export async function resolve(especificador, contexto, proximo) {
  if (especificador === 'cloudflare:workers') return { url: new URL('./cf-workers.mjs', import.meta.url).href, shortCircuit: true };
  return proximo(especificador, contexto);
}
