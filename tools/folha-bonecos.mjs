// A folha com todos os bonecos (src/scripts/nucleo/bonecos.js) lado a lado: montado/bonecos.html, pra escolher quais ficam.
// O build só faz em rascunho: no site publicado (a main, no GitHub) essa página não existe.
export const folhaBonecos = (codigo) => `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Bonecos do Sketcher</title>
<style>
:root{color-scheme:light}
body{margin:0;padding:20px clamp(12px,3vw,40px) 110px;background:#fff;color:#14110f;font:16px/1.45 system-ui,sans-serif}
h1{margin:0 0 4px;font-size:26px;text-wrap:balance}
p{margin:0 0 18px;max-width:60ch}
#lista{display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:18px 12px}
#lista button{display:block;width:100%;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;touch-action:manipulation}
#lista img{display:block;width:100%;height:auto;aspect-ratio:1}
#lista span{display:block;padding-top:5px}
#lista [aria-pressed=true] img{opacity:.2}
#lista [aria-pressed=true] span{text-decoration:line-through;color:#6b6560}
button:focus-visible{outline:3px solid #d4152f;outline-offset:3px}
#pe{position:fixed;inset:auto 0 0;padding:14px clamp(12px,3vw,40px);background:#14110f;color:#fff;max-height:30vh;overflow:auto}
</style></head><body>
<h1>Bonecos do Sketcher</h1>
<p>Toque nos que você quer tirar. A lista aparece embaixo: é só me mandar os números.</p>
<div id="lista"></div>
<div id="pe" role="status">Nenhum marcado pra tirar.</div>
<script>${codigo}
const pe = document.getElementById('pe'), fora = new Set();
BONECOS.forEach((b, i) => {
  const bt = document.createElement('button'), img = new Image(480, 480), s = document.createElement('span');
  img.src = bonecoUrl(b.id); img.alt = ''; s.textContent = (i + 1) + '. ' + b.nome;
  bt.type = 'button'; bt.setAttribute('aria-pressed', 'false'); bt.append(img, s);
  bt.onclick = () => {
    if (!fora.delete(i)) fora.add(i);
    bt.setAttribute('aria-pressed', fora.has(i));
    const l = [...fora].sort((a, c) => a - c);
    pe.textContent = l.length ? 'Tirar: ' + l.map((n) => (n + 1) + ' (' + BONECOS[n].nome + ')').join(', ') + '. Ficam ' + (BONECOS.length - l.length) + '.' : 'Nenhum marcado pra tirar.';
  };
  document.getElementById('lista').append(bt);
});
</script></body></html>
`;
