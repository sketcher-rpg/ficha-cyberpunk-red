// Tamanho dos botões (menu da conta → Aparência): o zoom vai na variável --zb, usada por estilos/nucleo/botoes.css.
// Fica neste aparelho (sk-botoes); o padrão é 125%. Roda no <head> pra página já abrir no tamanho certo.
(function () {
  var d = document.documentElement, OK = ['1', '1.25', '1.5'];
  function atual() { var v = null; try { v = localStorage.getItem('sk-botoes'); } catch (e) { /* sem armazenamento */ } return OK.indexOf(v) >= 0 ? v : '1.25'; }
  function por(v) {
    v = String(v); if (OK.indexOf(v) < 0) v = '1.25';
    d.style.setProperty('--zb', v);
    try { localStorage.setItem('sk-botoes', v); } catch (e) { /* idem */ }
    try { dispatchEvent(new Event('sk-botoes')); } catch (e) { /* idem */ }
  }
  window.__skBotoes = por;
  window.__skBotoesAtual = atual;
  d.style.setProperty('--zb', atual());
})();
