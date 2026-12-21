// Firebase sob demanda, a parte que não precisa estar no <head> (a outra é scripts/cabeca/firebase.js).
(function () {
  // Entrar com Google antes de o Firebase chegar: carrega e entra. A janela do Google precisa nascer perto do
  // toque (senão o navegador bloqueia); se a carga demorou, pede um toque de novo. Já tinha login salvo: só recarrega.
  const provisorio = window.__cmLogin = function () {
    const t0 = Date.now();
    return window.__fbCarregar().then((a) => {
      if (!a) return;
      if (window.__cmConta) { location.reload(); return; }
      if (window.__cmLogin === provisorio) return;
      if (Date.now() - t0 < 1000) return window.__cmLogin();
      return window.confirmar('Tudo pronto pra entrar com o Google.', 'Entrar').then((ok) => { if (ok) return window.__cmLogin(); });
    });
  };
  provisorio.provisorio = true; // o fb.js tira ele se o Firebase não vier (sem botões de entrar)

  // quem aperta (ou chega pelo teclado) num botão de entrar já começa a baixar, antes do clique terminar. Passar o
  // mouse não conta: a caixa de entrar aparece debaixo do mouse ao escolher Mestre/Player e baixaria pra todo mundo.
  const ENTRAR = '.ini-google, .ini-conta button, .cm-login-bts button, #cm-conta-painel button, #sk-conta-email';
  ['pointerdown', 'focusin'].forEach((ev) => addEventListener(ev, (e) => {
    if (!window.__fbPedido() && e.target && e.target.closest && e.target.closest(ENTRAR)) window.__fbCarregar();
  }, true));

  // login guardado pelo próprio Firebase neste navegador (IndexedDB dele): quem entrou antes de existir o
  // sk-conta-vista. Só abre o banco se ele já existe (abrir um que não existe criaria um vazio e atrapalharia o Firebase).
  async function loginGuardado() {
    try {
      if (!window.indexedDB || !indexedDB.databases) return false;
      const l = await indexedDB.databases();
      if (!l.some((d) => d.name === 'firebaseLocalStorageDb')) return false;
      return await new Promise((ok) => {
        const r = indexedDB.open('firebaseLocalStorageDb');
        r.onupgradeneeded = () => { try { r.transaction.abort(); } catch { /* ok */ } ok(false); };
        r.onerror = r.onblocked = () => ok(false);
        r.onsuccess = () => {
          const db = r.result;
          try {
            if (!db.objectStoreNames.contains('firebaseLocalStorage')) { db.close(); ok(false); return; }
            const q = db.transaction('firebaseLocalStorage', 'readonly').objectStore('firebaseLocalStorage').getAllKeys();
            q.onsuccess = () => { db.close(); ok(q.result.some((k) => String(k).startsWith('firebase:authUser:'))); };
            q.onerror = () => { db.close(); ok(false); };
          } catch { try { db.close(); } catch { /* ok */ } ok(false); }
        };
      });
    } catch { return false; }
  }
  // a cabeça não decidiu (sem conta lembrada): confere o login guardado; achou, carrega
  if (!window.__fbPedido()) loginGuardado().then((tem) => { if (tem) window.__fbCarregar(); window.__fbDecidir(tem); });
})();
