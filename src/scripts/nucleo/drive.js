/* ================= Google Drive: salvar e abrir fichas no Drive da própria pessoa ================= */
// Nada passa pelo Sketcher: o navegador fala direto com o Google. Permissão "drive.file": o site só enxerga os arquivos
// que ele mesmo criou (a pasta Sketcher e o que vai nela) e os que a pessoa escolher na janela do Drive (Google Picker).
// Configuração no firebase-config.js: driveClientId (cliente OAuth "Aplicativo da Web"), e opcionais driveApiKey
// (padrão: a apiKey do Firebase, com a Google Picker API liberada) e driveAppId (padrão: o número do projeto,
// messagingSenderId). Sem driveClientId os botões avisam que o Drive ainda não foi ligado. Passo a passo: docs/FIREBASE.md.
// Os scripts do Google só são baixados quando a pessoa encosta num botão do Drive (preparar()).
const driveSketcher = (() => {
  const cfg = () => window.FIREBASE_CONFIG || {};
  const ESCOPO = 'https://www.googleapis.com/auth/drive.file';
  const PASTA = 'Sketcher', PASTA_KEY = 'sk-drive-pasta';
  const API = 'https://www.googleapis.com/drive/v3', UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
  const LIMITE = 30 * 1024 * 1024;
  let token = null, expira = 0, cliente = null, espera = null;
  const scripts = {};

  const configurado = () => !!cfg().driveClientId;
  const naoLigado = () => new Error('O Google Drive ainda não foi ligado no Sketcher.');
  function script(src) {
    return scripts[src] || (scripts[src] = new Promise((ok, erro) => {
      const s = document.createElement('script');
      s.src = src; s.async = true; s.onload = ok;
      s.onerror = () => { delete scripts[src]; s.remove(); erro(new Error('Não deu pra falar com o Google. Confira a internet e tente de novo.')); };
      document.head.append(s);
    }));
  }
  let pronto = null;
  function preparar() {
    if (!configurado()) return Promise.resolve();
    if (!pronto) {
      pronto = Promise.all([
        script('https://accounts.google.com/gsi/client'),
        script('https://apis.google.com/js/api.js').then(() => new Promise((ok) => window.gapi.load('picker', ok)))
      ]).catch((e) => { pronto = null; throw e; });
    }
    return pronto;
  }

  // ----- permissão (janela do Google; a primeira vez pergunta, depois só confirma) -----
  function pedirToken() {
    if (token && Date.now() < expira - 60000) return Promise.resolve(token);
    return new Promise((ok, erro) => {
      espera = { ok, erro };
      if (!cliente) {
        cliente = window.google.accounts.oauth2.initTokenClient({
          client_id: cfg().driveClientId, scope: ESCOPO,
          callback: (r) => {
            const e = espera; espera = null; if (!e) return;
            if (r.error || !window.google.accounts.oauth2.hasGrantedAllScopes(r, ESCOPO)) {
              e.erro(new Error(r.error === 'access_denied' || !r.error ? 'Sem a sua permissão o Sketcher não consegue usar o Drive.' : 'O Google recusou o acesso ao Drive.'));
              return;
            }
            token = r.access_token; expira = Date.now() + (+r.expires_in || 3600) * 1000; e.ok(token);
          },
          error_callback: (x) => {
            const e = espera; espera = null; if (!e) return;
            if (x && x.type === 'popup_closed') { e.ok(null); return; } // fechou a janela: desistiu
            e.erro(new Error(x && x.type === 'popup_failed_to_open' ? 'O navegador bloqueou a janela do Google. Toque de novo.' : 'Não deu pra abrir a janela do Google.'));
          }
        });
      }
      cliente.requestAccessToken({ prompt: '' });
    });
  }
  async function api(url, opcoes = {}) {
    const r = await fetch(url, { ...opcoes, headers: { ...(opcoes.headers || {}), Authorization: 'Bearer ' + token } });
    if (r.status === 401) { token = null; throw new Error('A permissão do Drive venceu. Tente de novo.'); }
    if (!r.ok) throw new Error(r.status === 403 ? 'O Google não deixou mexer nesse arquivo.' : r.status === 404 ? 'O arquivo não está mais no Drive.' : 'O Drive não respondeu. Tente de novo.');
    return r;
  }
  const aspas = (t) => String(t).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const buscar = async (q) => (await (await api(`${API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&spaces=drive&pageSize=10`)).json()).files || [];

  // a pasta Sketcher no Meu Drive (criada pelo site na primeira vez)
  async function pasta() {
    let id = null;
    try { id = localStorage.getItem(PASTA_KEY); } catch { /* ok */ }
    if (id) {
      try { const f = await (await api(`${API}/files/${encodeURIComponent(id)}?fields=id,trashed`)).json(); if (f && !f.trashed) return id; } catch { /* sumiu: procura ou cria */ }
    }
    const achou = await buscar(`name='${PASTA}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    if (achou.length) id = achou[0].id;
    else {
      const r = await api(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: PASTA, mimeType: 'application/vnd.google-apps.folder' }) });
      id = (await r.json()).id;
    }
    try { localStorage.setItem(PASTA_KEY, id); } catch { /* ok */ }
    return id;
  }

  // grava o arquivo na pasta Sketcher; se já tem um com o mesmo nome lá, atualiza ele (não cria cópia)
  async function salvar(nome, obj) {
    if (!configurado()) throw naoLigado();
    await preparar();
    if (!(await pedirToken())) return null;
    const dir = await pasta();
    const [velho] = await buscar(`name='${aspas(nome)}' and '${aspas(dir)}' in parents and trashed=false`);
    const meta = velho ? { name: nome } : { name: nome, mimeType: 'application/json', parents: [dir] };
    const corpo = new FormData();
    corpo.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
    corpo.append('file', new Blob([JSON.stringify(obj)], { type: 'application/json' }));
    const url = velho ? `${UPLOAD}/files/${encodeURIComponent(velho.id)}?uploadType=multipart&fields=id,name,webViewLink`
      : `${UPLOAD}/files?uploadType=multipart&fields=id,name,webViewLink`;
    const f = await (await api(url, { method: velho ? 'PATCH' : 'POST', body: corpo })).json();
    return { id: f.id, nome: f.name || nome, link: f.webViewLink || '' };
  }

  // abre a janela do Drive pra pessoa escolher um .json e devolve o texto dele (null se desistiu)
  async function abrir() {
    if (!configurado()) throw naoLigado();
    await preparar();
    if (!(await pedirToken())) return null;
    const P = window.google.picker;
    const id = await new Promise((ok) => {
      const vista = new P.DocsView(P.ViewId.DOCS).setMimeTypes('application/json').setIncludeFolders(true).setMode(P.DocsViewMode.LIST);
      const janela = new P.PickerBuilder()
        .setAppId(String(cfg().driveAppId || cfg().messagingSenderId || ''))
        .setOAuthToken(token)
        .setDeveloperKey(cfg().driveApiKey || cfg().apiKey)
        .setLocale('pt-BR')
        .setTitle('Escolha a ficha (.json)')
        .addView(vista)
        .setCallback((d) => {
          if (d.action === P.Action.PICKED) ok(d.docs && d.docs[0] && d.docs[0].id);
          else if (d.action === P.Action.CANCEL) ok(null);
        })
        .build();
      janela.setVisible(true);
      // a janela do Google tem z-index baixo: passa por cima da Comunidade e do menu (estilo na própria janela)
      const subir = () => document.querySelectorAll('.picker-dialog-bg, .picker-dialog').forEach((e) => { e.style.zIndex = e.classList.contains('picker-dialog') ? '2147483001' : '2147483000'; });
      subir(); setTimeout(subir, 50); setTimeout(subir, 400);
    });
    if (!id) return null;
    const meta = await (await api(`${API}/files/${encodeURIComponent(id)}?fields=size,name`)).json();
    if (+meta.size > LIMITE) throw new Error('Esse arquivo é grande demais pra ser uma ficha.');
    return (await api(`${API}/files/${encodeURIComponent(id)}?alt=media`)).text();
  }

  return { configurado, preparar, salvar, abrir };
})();
window.__drive = driveSketcher;
// botão do Drive: encostar já começa a baixar o Google (a janela de permissão precisa abrir logo depois do toque)
const prepararDrive = (b) => { const p = () => { driveSketcher.preparar().catch(() => {}); }; b.addEventListener('pointerdown', p); b.addEventListener('focus', p); return b; };
