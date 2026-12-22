// Ponte Firebase: oferece pra Comunidade o mesmo jeito de ler/gravar dados que ela usa no Claude
// (window.claude.use('db' | 'user' | 'assets')), só que guardando tudo no Firestore do seu projeto.
const V = '10.12.2';
const pronto = window.__fbResolver;
const cfg = window.FIREBASE_CONFIG;
// sem Firebase, sem os botões de entrar (o __cmLogin provisório de scripts/cabeca/firebase.js sai)
const semLogin = () => { if (window.__cmLogin && window.__cmLogin.provisorio) { try { delete window.__cmLogin; } catch { window.__cmLogin = undefined; } } };
if (!cfg || !cfg.apiKey || /COLE/i.test(cfg.apiKey)) {
  window.__cmSemConfig = true;
  semLogin();
  pronto(null);
} else {
  // reCAPTCHA Enterprise (o App Check usa): baixa junto com o Firebase e desiste em 6 s ou se o navegador bloquear
  let recaptchaPedido = null;
  const recaptchaCarregou = () => recaptchaPedido || (recaptchaPedido = new Promise((ok) => {
    try {
      if (window.grecaptcha && window.grecaptcha.enterprise) { ok(true); return; }
      const s = document.createElement('script');
      const t = setTimeout(() => ok(false), 6000);
      s.src = 'https://www.google.com/recaptcha/enterprise.js';
      s.onload = () => { clearTimeout(t); ok(!!(window.grecaptcha && window.grecaptcha.enterprise)); };
      s.onerror = () => { clearTimeout(t); ok(false); };
      document.head.appendChild(s);
    } catch { ok(false); }
  }));
  if (cfg.appCheckSiteKey) recaptchaCarregou();
  try {
    const [{ initializeApp }, A, F] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
    ]);
    const app = initializeApp(cfg);
    // App Check: com a chave do site do reCAPTCHA (Fraud Defense, o antigo reCAPTCHA Enterprise; o clássico foi descontinuado) no firebase-config.js, o Firebase só atende pedidos que vêm do
    // site (bots e scripts de fora ficam de fora quando a proteção estiver ligada no console). Sem chave, não faz nada.
    // O servidor da sala lê o Firestore em nome da pessoa: ele recebe o sinal do App Check junto com o token do login.
    // O script do reCAPTCHA é baixado antes, por nós, com prazo (recaptchaCarregou): se o navegador bloqueia o google.com
    // (prevenção de rastreamento do Edge, bloqueador de anúncio), o App Check esperaria pra sempre por ele, e o login do
    // Google nunca abriria a janela (o Firebase pede o sinal do App Check antes de abrir). Sem o script, fica sem App Check.
    // __cmSinal conta pra Comunidade se o sinal veio: 'ok', 'falta' ou 'travado' (comunidade/bloqueio.js mostra o aviso)
    let tokenAppCheck = async () => null;
    const sinal = (v) => { if (window.__cmSinal === v) return; window.__cmSinal = v; dispatchEvent(new Event('cm-sinal')); };
    if (cfg.appCheckSiteKey && await recaptchaCarregou()) {
      try {
        const C = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app-check.js`);
        const ac = C.initializeAppCheck(app, { provider: new C.ReCaptchaEnterpriseProvider(cfg.appCheckSiteKey), isTokenAutoRefreshEnabled: true });
        tokenAppCheck = async () => {
          try { const t = (await C.getToken(ac, false)).token || null; sinal(t ? 'ok' : 'falta'); return t; } catch { sinal('falta'); return null; }
        };
        // o script veio, mas a parte dele que faz a conferência foi bloqueada: o pedido do sinal nunca termina
        setTimeout(() => { if (!window.__cmSinal) sinal('travado'); }, 12000);
      } catch (e) { console.warn('App Check não carregou', e); sinal('falta'); }
    } else if (cfg.appCheckSiteKey) sinal('falta');
    const auth = A.getAuth(app);
    // cópia local do banco (IndexedDB, várias abas): recarregar a página não relê tudo do servidor, e a cota
    // grátis de leituras rende muito mais. Ao sair da conta a cópia é apagada (computador compartilhado).
    let fs;
    try {
      fs = F.initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
    } catch (e) {
      console.warn('Sem cópia local do banco neste navegador', e);
      fs = F.initializeFirestore(app, { ignoreUndefinedProperties: true });
    }
    const limparCopiaLocal = async () => { try { await F.terminate(fs); await F.clearIndexedDbPersistence(fs); } catch { /* outra aba aberta: fica pra próxima */ } };

    // ---------- erros no formato que a Comunidade entende ----------
    const MAPA = { 'permission-denied': 'invalid_argument', 'invalid-argument': 'invalid_argument', 'resource-exhausted': 'resource_exhausted', unauthenticated: 'invalid_argument' };
    const erro = (e) => ({ code: MAPA[e && e.code] || (e && e.code) || 'unknown', message: e && e.message });
    const tenta = (p) => p.catch((e) => { throw erro(e); });

    // ---------- leituras / gravações ----------
    const meta = (m) => ({ fromCache: !!(m && m.fromCache), hasPendingWrites: !!(m && m.hasPendingWrites) });
    const snapDoc = (s) => ({ id: s.id, exists: s.exists(), data: () => s.data(), metadata: meta(s.metadata) });
    const snapQ = (s) => { const docs = s.docs.map(snapDoc); return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: meta(s.metadata) }; };
    function docRef(path) {
      const ref = F.doc(fs, path);
      return {
        id: ref.id, path,
        get: () => tenta(F.getDoc(ref)).then(snapDoc),
        set: (d) => tenta(F.setDoc(ref, d)),
        update: (d) => tenta(F.setDoc(ref, d, { merge: true })),
        delete: () => tenta(F.deleteDoc(ref)),
        onSnapshot: (next, falha) => F.onSnapshot(ref, (s) => next(snapDoc(s)), (e) => falha && falha(erro(e))),
        collection: (c) => colRef(path + '/' + c),
      };
    }
    function consulta(path, partes) {
      const q = () => (partes.length ? F.query(F.collection(fs, path), ...partes) : F.collection(fs, path));
      return {
        where: (f, op, v) => consulta(path, [...partes, F.where(f, op, v)]),
        orderBy: (f, dir = 'asc') => consulta(path, [...partes, F.orderBy(f, dir)]),
        limit: (n) => consulta(path, [...partes, F.limit(n)]),
        get: () => tenta(F.getDocs(q())).then(snapQ),
        onSnapshot: (next, falha) => F.onSnapshot(q(), (s) => next(snapQ(s)), (e) => falha && falha(erro(e))),
      };
    }
    function colRef(path) {
      return Object.assign(consulta(path, []), {
        path,
        doc: (id) => docRef(id ? path + '/' + id : F.doc(F.collection(fs, path)).path),
        add: async (d) => { const r = await tenta(F.addDoc(F.collection(fs, path), d)); return docRef(r.path); },
      });
    }
    const db = { doc: docRef, collection: colRef };

    // ---------- conta (Google ou e-mail e senha) ----------
    const provedor = new A.GoogleAuthProvider();
    provedor.setCustomParameters({ prompt: 'select_account' });
    try { auth.languageCode = 'pt-BR'; } catch { /* e-mails do Firebase (senha nova) em português */ }
    // conta só com e-mail e senha (sem Google ligado nela): confirmar a conta pede a senha
    const deSenha = (u) => !!u && (u.providerData || []).some((p) => p.providerId === 'password') && !(u.providerData || []).some((p) => p.providerId === 'google.com');
    // e-mail e senha (janelas em nucleo/conta-email.js): depois de entrar, recarrega como no Google; os erros sobem com o código do Firebase
    window.__cmEntrarEmail = async (email, senha) => { await A.signInWithEmailAndPassword(auth, email, senha); location.reload(); };
    window.__cmCriarConta = async (nome, email, senha) => {
      const c = await A.createUserWithEmailAndPassword(auth, email, senha);
      try { await A.updateProfile(c.user, { displayName: String(nome).slice(0, 40) }); } catch { /* fica com o começo do e-mail */ }
      location.reload();
    };
    window.__cmEsqueciSenha = (email) => A.sendPasswordResetEmail(auth, email);
    // Login do Google sempre por janela (popup). O redirecionamento não serve: o login volta pelo ficha-cpr.firebaseapp.com,
    // outro domínio, e o Chrome, o Edge, o Firefox e o Safari separam o armazenamento por site, então a volta se perde
    // (erro "missing initial state"). A janela tem de abrir logo depois do toque, senão o navegador bloqueia: o que o
    // Firebase faz antes de abrir (o sinal do App Check e o iframe de login) é preparado com antecedência, e se ainda não
    // ficou pronto, ou se a janela foi bloqueada, pedimos um toque novo.
    let loginPronto = false;
    let preparo = null;
    const prepararLogin = () => preparo || (preparo = Promise.all([
      tokenAppCheck().catch(() => null),
      (async () => { try { const r = auth._popupRedirectResolver; if (r && r._initialize) await r._initialize(auth); } catch { /* abre no toque */ } })(),
    ]).then(() => { loginPronto = true; }));
    const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
    const codigo = (e) => (e && e.code) || '';
    const avisoLogin = (e) => {
      const c = codigo(e);
      if (c === 'auth/unauthorized-domain') return 'Este endereço ainda não foi autorizado no Firebase (Authentication → Configurações → Domínios autorizados).';
      if (/popup-blocked/.test(c)) return 'O navegador bloqueou a janela de login do Google. Permita pop-ups para este site (ícone na barra de endereço) e toque em “Entrar com Google” de novo.';
      if (/web-storage-unsupported|operation-not-supported/.test(c)) return 'Este navegador está bloqueando o login do Google (cookies ou prevenção de rastreamento). Libere este site nas configurações do navegador ou entre com e-mail.';
      if (/network-request-failed/.test(c)) return 'Sem conexão com o Google agora. Confira a internet e tente de novo.';
      return 'Não deu pra entrar com o Google agora. Tente de novo.';
    };
    // abre a janela; se o navegador segurar, pede um toque (vale como clique novo) e tenta mais uma vez
    async function janelaGoogle() {
      try { return await A.signInWithPopup(auth, provedor); }
      catch (e) {
        if (!/popup-blocked/.test(codigo(e))) throw e;
        const ok = await window.confirmar('O navegador segurou a janela do Google. Toque em Entrar para abrir.', 'Entrar');
        if (!ok) { const c = new Error('cancelado'); c.code = 'auth/cancelled-popup-request'; throw c; }
        return await A.signInWithPopup(auth, provedor);
      }
    }
    // preparo ainda não acabou: espera; se demorou, o toque já esfriou e pedimos outro antes de abrir
    async function aposPreparo() {
      if (loginPronto) return true;
      const t0 = Date.now();
      await Promise.race([prepararLogin(), pausa(6000)]);
      if (Date.now() - t0 < 600) return true;
      return window.confirmar('Tudo pronto pra entrar com o Google.', 'Entrar');
    }
    window.__cmLogin = async () => {
      try {
        if (!(await aposPreparo())) return;
        await janelaGoogle();
        location.reload();
      } catch (e) {
        if (/popup-closed|cancelled-popup/.test(codigo(e))) return;
        alertar(avisoLogin(e));
      }
    };
    window.__cmLogout = async () => { try { await A.signOut(auth); await limparCopiaLocal(); } finally { location.reload(); } };
    // trocar de conta: sai e já abre a escolha de conta do Google (conta de e-mail: sai e a tela inicial oferece entrar de novo)
    window.__cmTrocarConta = async () => {
      // conta de e-mail: sai e a tela inicial oferece entrar de novo
      if (deSenha(auth.currentUser)) {
        try { await A.signOut(auth); } catch { /* ok */ }
        await limparCopiaLocal();
        try { sessionStorage.removeItem('cpr-com-poslogin'); } catch { /* ok */ }
        location.reload(); return;
      }
      // Google: abre a escolha de conta primeiro, ainda no toque (sair antes atrasava a janela e o navegador bloqueava);
      // a conta escolhida substitui a atual. Fechou a janela: continua na conta de antes.
      const antes = auth.currentUser && auth.currentUser.uid;
      try {
        if (!(await aposPreparo())) return;
        const r = await janelaGoogle();
        const depois = (r && r.user && r.user.uid) || (auth.currentUser && auth.currentUser.uid);
        if (depois !== antes) await limparCopiaLocal();
        location.reload();
      } catch (e) {
        if (/popup-closed|cancelled-popup/.test(codigo(e))) return;
        alertar(avisoLogin(e));
      }
    };
    try { await A.getRedirectResult(auth); } catch { /* sem login pendente */ }
    const eu = await new Promise((res) => { const un = A.onAuthStateChanged(auth, (u) => { un(); res(u); }); });
    // sem conta: deixa a janela do Google pronta pra abrir no toque; com conta, só adianta o sinal do App Check
    if (!eu) prepararLogin(); else tokenAppCheck();
    // voltou do login por redirecionamento sem entrar (Safari/Firefox bloqueiam esse caminho): avisa
    let voltouRedir = false; try { voltouRedir = sessionStorage.getItem('cpr-fb-redir') === '1'; sessionStorage.removeItem('cpr-fb-redir'); } catch { /* ok */ }
    if (voltouRedir && !eu) setTimeout(() => alertar('O navegador bloqueou a janela de login. Permita pop-ups para este site (ícone na barra de endereço) e toque em “Entrar com Google” de novo.'), 800);
    window.__cmConta = eu ? { nome: eu.displayName || '', email: eu.email || '', foto: eu.photoURL || '', provedor: deSenha(eu) ? 'senha' : 'google' } : null;
    // a tela inicial mostra a conta na hora da próxima abertura (antes de o Firebase chegar); sem conta, apaga
    try { if (eu) localStorage.setItem('sk-conta-vista', JSON.stringify({ nome: eu.displayName || '', email: eu.email || '', foto: eu.photoURL || '' })); else localStorage.removeItem('sk-conta-vista'); } catch { /* ok */ }
    if (eu) {
      // nome que os outros veem nos avisos e listas
      // nome pra mesa e, se a pessoa já aceitou os Termos neste navegador, o comprovante do aceite (versão e quando)
      let aceite = null; try { aceite = JSON.parse(localStorage.getItem('sk-termos') || 'null'); } catch { /* ok */ }
      const reg = { nome: eu.displayName || (eu.email || '').split('@')[0] || 'Jogador', ts: Date.now() };
      if (aceite && typeof aceite.v === 'string') { reg.termos = aceite.v.slice(0, 40); reg.termosTs = Number(aceite.ts) || Date.now(); }
      F.setDoc(F.doc(fs, 'usuarios/' + eu.uid), reg, { merge: true }).catch(() => {});
    }
    const nomes = {};
    const user = {
      id: async () => (eu ? eu.uid : null),
      me: async () => (eu ? { id: eu.uid, name: eu.displayName || '' } : null),
      // token do login, pro servidor da sala conferir quem é (vale 1 hora; o Firebase renova sozinho)
      token: async (forcar) => (eu ? eu.getIdToken(!!forcar) : null),
      // sinal do App Check (null sem a chave no firebase-config.js): vai junto pro servidor da sala
      appCheck: () => tokenAppCheck(),
      can: async () => !!eu,
      isOwner: async () => false,
      canEdit: async () => !!eu,
      profiles: async (ids) => {
        const out = {};
        await Promise.all(ids.map(async (id) => {
          if (!(id in nomes)) { try { const s = await F.getDoc(F.doc(fs, 'usuarios/' + id)); nomes[id] = s.exists() ? s.data().nome || '' : ''; } catch { nomes[id] = ''; } }
          out[id] = { name: nomes[id] };
        }));
        return out;
      },
    };

    // ---------- imagens: guardadas no próprio banco (até ~700 KB cada) ----------
    const LIMITE = 900000; // tamanho máximo do texto da imagem
    const lerUrl = (b) => new Promise((r, j) => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = j; f.readAsDataURL(b); });
    async function caber(blob) {
      let url = await lerUrl(blob);
      if (url.length <= LIMITE) return url;
      const bmp = await createImageBitmap(blob);
      let lado = Math.max(bmp.width, bmp.height), q = 0.8;
      for (let i = 0; i < 8 && url.length > LIMITE; i++) {
        lado = Math.round(lado * 0.8); q = Math.max(0.5, q - 0.05);
        const k = Math.min(1, lado / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        url = c.toDataURL('image/jpeg', q);
      }
      if (url.length > LIMITE) throw { code: 'quota_exceeded' };
      return url;
    }
    const assets = {
      upload: async (blob) => {
        if (!eu) throw { code: 'invalid_argument' };
        // com o servidor da sala ligado, a imagem vai pra ele (comunidade/arquivos.js); senão, no próprio banco
        const A = window.__cmArquivos;
        if (A && A.ligado()) {
          const id = await A.enviarImagem(blob);
          cacheImg[id] = URL.createObjectURL(blob);
          return { id, url: cacheImg[id], sizeBytes: blob.size, contentType: blob.type || 'image/jpeg' };
        }
        const url = await caber(blob);
        const ref = F.doc(F.collection(fs, 'assets'));
        await tenta(F.setDoc(ref, { dono: eu.uid, url, ts: Date.now() }));
        cacheImg[ref.id] = url;
        return { id: ref.id, url, sizeBytes: url.length, contentType: 'image/jpeg' };
      },
    };
    // imagens da cidade de exemplo vêm junto com o site
    const EXEMPLO = { d047cb35c00e6aebc7ce5a6dd96966ae: './exemplo/mapa-exemplo.jpg', '1a34a15bc70349e8ef3f881527c06630': './exemplo/npc-exemplo.jpg' };
    const cacheImg = {}, pedindo = {};
    const VAZIA = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
    // enquanto a imagem chega, um marcador com o id; quando chega, troca em todo <img> que estiver esperando
    const espera = (id) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="4" height="3"><!--cm:${id}--></svg>`);
    window.__cmCarregarImg = (id) => {
      if (!id) return VAZIA;
      if (EXEMPLO[id]) return EXEMPLO[id];
      if (/^(https?:|data:|\.\/)/.test(id)) return id;
      if (cacheImg[id]) return cacheImg[id];
      if (!pedindo[id] && eu) {
        // pelo servidor da sala quando ligado (a antiga ele traz do Firestore uma vez só, pra todo mundo); senão, do banco
        const A = window.__cmArquivos;
        const busca = A && A.ligado() ? A.imagem(id).catch(() => null)
          : F.getDoc(F.doc(fs, 'assets/' + id)).then((s) => (s.exists() ? s.data().url : null));
        pedindo[id] = busca.then((url) => {
          if (!url) return;
          cacheImg[id] = url;
          const marca = espera(id);
          document.querySelectorAll('img').forEach((im) => { if (im.getAttribute('src') === marca) im.src = cacheImg[id]; });
          dispatchEvent(new Event('cm-asset'));
        }).catch(() => {});
      }
      return espera(id);
    };
    // aceite dos Termos com a página aberta (versão nova): grava o comprovante na hora
    window.__cmRegistrarTermos = (t) => { if (eu && t && t.v) F.setDoc(F.doc(fs, 'usuarios/' + eu.uid), { termos: String(t.v).slice(0, 40), termosTs: Number(t.ts) || Date.now() }, { merge: true }).catch(() => {}); };
    // excluir a conta (o resto dos dados a Comunidade apaga antes): o Google pede pra confirmar a conta; a de e-mail, a senha
    if (eu) {
      window.__cmReautenticar = (senha) => (deSenha(auth.currentUser)
        ? A.reauthenticateWithCredential(auth.currentUser, A.EmailAuthProvider.credential(auth.currentUser.email, senha || ''))
        : A.reauthenticateWithPopup(auth.currentUser, provedor));
      window.__cmExcluirConta = async () => { await A.deleteUser(auth.currentUser); await limparCopiaLocal(); };
    }
    window.__cmFbApi = { db, user, assets: eu ? assets : null };
    pronto(window.__cmFbApi);
  } catch (e) {
    console.error('Firebase não carregou', e);
    semLogin();
    pronto(null);
  }
}
function alertar(msg) {
  const d = document.createElement('div');
  d.className = 'cm-toast'; d.setAttribute('role', 'alert');
  d.style.cssText = 'position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:9999;max-width:min(92vw,460px)';
  const caixa = document.createElement('div'), t = document.createElement('b'), m = document.createElement('span');
  t.textContent = 'Login'; m.textContent = msg; caixa.append(t, m); d.append(caixa); d.onclick = () => d.remove();
  document.body.append(d); setTimeout(() => d.remove(), 9000);
}
