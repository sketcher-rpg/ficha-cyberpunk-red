// Firebase sob demanda: o fb.js só é baixado quando precisa (o resto fica em nucleo/firebase.js; aqui é curto
// pra ficar dentro do index.html). Vem na abertura pra quem tem conta no aparelho ou se falta o firebase-config.js.
(function () {
  var res, pedido = false;
  window.__fbPronto = new Promise(function (r) { res = r; });
  window.__fbResolver = function (a) { res(a); };
  window.__fbPrecisa = new Promise(function (r) { window.__fbDecidir = r; });
  window.__fbCarregar = function () {
    if (!pedido) {
      pedido = true;
      try { sessionStorage.setItem('sk-fb', '1'); } catch (e) { /* ok */ }
      var s = document.createElement('script');
      s.type = 'module'; s.src = 'fb.js'; s.onerror = function () { res(null); };
      document.head.appendChild(s);
    }
    return window.__fbPronto;
  };
  window.__fbPedido = function () { return pedido; };
  window.claude = { use: function (n) { return window.__fbCarregar().then(function (a) { return a ? a[n] || null : Promise.reject({ code: 'sem_servidor' }); }); } };
  window.__fbPartida = function () {
    var c = window.FIREBASE_CONFIG, ja = !c || !c.apiKey || /COLE/i.test(c.apiKey);
    try { ja = ja || !!localStorage.getItem('sk-conta-vista') || sessionStorage.getItem('sk-fb') === '1' || sessionStorage.getItem('cpr-fb-redir') === '1'; } catch (e) { ja = true; }
    if (ja) { window.__fbCarregar(); window.__fbDecidir(true); }
  };
})();
