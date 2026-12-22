// TEMPORÁRIO: tira as fotos de mentira do opcoes.js (pra pôr nas fichas de teste)
import { readFileSync } from 'node:fs';
const s = readFileSync(new URL('./opcoes.js', import.meta.url), 'utf8');
const P = new Function(s.slice(s.indexOf('const uri'), s.indexOf('const At')) + ';return P')();
console.log(JSON.stringify(P));
// Tue Dec 22 04:55:34 UTC 2026
// Tue Dec 22 04:57:46 UTC 2026
// Tue Dec 22 05:12:12 UTC 2026
