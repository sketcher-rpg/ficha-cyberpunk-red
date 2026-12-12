/* ================= Criação rápida: o ícone de sorteio =================
   Girar (roleta), Sortear (escolha e pontos) e Sortear tudo (etapa) decidem na hora e põem o resultado no guia.
   A animação de sorteio (a grade de pontos de uns 10 segundos) saiu em dezembro de 2026, a pedido.
   Ícone: por enquanto o emoji 🎲. Quando o artista mandar o desenho: src/icones/sortear.svg, a linha em
   estilos/nucleo/icones.css e icone() passa a devolver o ícone de lá. */
(function criacaoSorteio() {
  const D = window.__criacaoDados;
  if (!D) return;
  window.__criacaoSorteio = { icone: () => D.h('span', { class: 'sk-sorte-ic', 'aria-hidden': 'true', text: '🎲' }) };
})();
