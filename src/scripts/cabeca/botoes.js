// Tamanho dos botões (menu da conta → Aparência): o zoom vai na variável --zb, usada por estilos/nucleo/botoes.css.
// De 50% a 300%, de 5 em 5; o padrão é 125%. Fica neste aparelho (sk-botoes). Roda no <head> pra página já abrir
// no tamanho certo.
(function () {
  var d = document.documentElement, PADRAO = 1.25;
  function limpar(v) { v = parseFloat(v); if (!(v > 0)) return PADRAO; return Math.round(Math.min(3, Math.max(0.5, v)) * 20) / 20; }
  function atual() { var v = null; try { v = localStorage.getItem('sk-botoes'); } catch (e) { /* sem armazenamento */ } return v === null ? PADRAO : limpar(v); }
  function por(v) {
    v = limpar(v);
    d.style.setProperty('--zb', String(v));
    try { localStorage.setItem('sk-botoes', String(v)); } catch (e) { /* idem */ }
    try { dispatchEvent(new Event('sk-botoes')); } catch (e) { /* idem */ }
  }
  window.__skBotoes = por;
  window.__skBotoesAtual = atual;
  window.__skBotoesPadrao = PADRAO;
  d.style.setProperty('--zb', String(atual()));
})();
