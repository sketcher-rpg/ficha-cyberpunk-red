// A arte da tela inicial vem em três tamanhos (src/inicio/arte-*.svg), cada um num arquivo próprio em site/. Aqui, cedo,
// o aparelho escolhe só o dele e já começa a baixar; ele entra na página logo antes do script principal, então a tela
// inicial nunca abre sem a arte. Mudou de tamanho (girar, janela): nucleo/escolha-rpg.js busca o outro na hora.
window.__skArte = { arquivos: __ARTES__, svg: {} };
window.__skArte.modo = matchMedia('(min-width:1100px)').matches ? 'pc' : matchMedia('(min-width:600px)').matches ? 'tab' : 'cel';
document.write('<link rel="preload" as="script" href="' + window.__skArte.arquivos[window.__skArte.modo] + '">');
