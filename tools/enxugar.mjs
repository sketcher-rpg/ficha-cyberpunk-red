// Tira comentários e espaços do JS e do CSS na montagem, pra baixar menos. Só isso (minifyWhitespace): as regras do CSS e o
// código ficam os mesmos de src/, com os nomes de função no lugar pra dar pra ler um erro. A única troca de nome é a variável
// de dentro que repete o nome de uma de fora: ganha um número (nome → nome2).

let esbuild = null;
try { esbuild = await import('esbuild'); } catch (e) {
  if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
  console.warn('aviso: sem o esbuild o site sai com comentários e espaços, mais pesado (rode: npm ci)');
}

export function enxugar(codigo, ext) {
  if (!esbuild) return codigo;
  const { code, warnings } = esbuild.transformSync(codigo, { loader: ext, minifyWhitespace: true, charset: 'utf8', legalComments: 'inline', logLevel: 'silent' });
  // aviso num CSS costuma ser regra que ele não entendeu: melhor parar do que publicar diferente do que está em src/
  if (ext === 'css' && warnings.length) throw new Error('CSS com problema: ' + warnings.map((w) => `${w.text} (${(w.location?.lineText || '').slice(0, 160)})`).join('; '));
  return code.trimEnd();
}
