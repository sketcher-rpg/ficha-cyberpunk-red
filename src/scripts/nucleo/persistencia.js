/* ================= persistência ================= */
const KEY = chaveLocal('ficha');
let fields = [];
const status = $('#savestatus');
let saveTimer = null;
let savedExtra = {}; // chaves salvas que não têm campo na tela (ex.: versões antigas) — continuam no salvamento

// os campos da ficha na tela (todo elemento com data-f); a ficha do sistema chama de novo quando refaz os campos
function lerCampos() { fields = Array.from(document.querySelectorAll('[data-f]')); }
function collect() {
  const data = Object.assign({}, savedExtra);
  delete data.__img;
  for (const f of fields) data[f.dataset.f] = f.type === 'checkbox' ? f.checked : f.value;
  const img = $('#portrait-img');
  if (img && img.src && img.src.startsWith('data:')) data.__img = img.src;
  return data;
}

// ----- a mesma ficha em outra aba deste navegador -----
// A ficha guardada é uma só pra todas as abas, e cada aba salva a ficha inteira da tela dela. Por isso cada uma lembra
// `vista` (o que estava guardado quando olhou pela última vez) e `naTela` (os campos dela nessa hora): o que mudou no
// guardado e não mudou aqui veio de outra aba e entra na tela, em vez de ser apagado pelo próximo salvamento.
let vista = null, naTela = {};
function guardada() { try { return localStorage.getItem(KEY); } catch { return null; } }
function marcarVista(texto) { vista = texto; naTela = collect(); }
function juntarOutraAba(texto) {
  if (texto === vista) return;
  let la, antes;
  try { la = JSON.parse(texto) || {}; antes = JSON.parse(vista) || {}; } catch { return; /* corrompido */ }
  const vazio = (v) => (v === undefined || v === null || v === false ? '' : v);
  const igual = (x, y) => vazio(x) === vazio(y) || JSON.stringify(vazio(x)) === JSON.stringify(vazio(y));
  const tela = collect();
  const vieram = [...new Set([...Object.keys(antes), ...Object.keys(la)])]
    .filter((k) => !igual(antes[k], la[k]) && igual(tela[k], naTela[k]) && !igual(la[k], tela[k]));
  vista = texto;
  if (!vieram.length) return;
  window.__fichaAplicar(la, vieram);
  const agora = collect();
  for (const k of vieram) naTela[k] = agora[k];
}
window.addEventListener('storage', (e) => {
  if ((e.key !== KEY && e.key !== null) || window.__fichaRemota || window.__gravandoBackup) return; // (com outra ficha na tela, a volta lê a atual)
  const texto = guardada();
  if (texto !== null || e.newValue === null) juntarOutraAba(texto); // null: a outra aba limpou a ficha
});

function save() {
  if (window.__gravandoBackup) return; // um arquivo acabou de ser carregado: a página vai recarregar com ele
  if (window.__fichaRemota) { status.textContent = window.__fichaRemota.salvou(collect()) || 'Salvo na ficha do player'; return; }
  try {
    const la = guardada();
    if (la !== null) juntarOutraAba(la);
    const texto = JSON.stringify(collect());
    localStorage.setItem(KEY, texto);
    marcarVista(texto);
    const h = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    status.textContent = `Salvo automaticamente às ${h}`;
    if (window.__fichaSalvouLocal) window.__fichaSalvouLocal();
  } catch (e) {
    status.textContent = 'Não consegui salvar (armazenamento cheio?)';
  }
}
function scheduleSave() {
  clearTimeout(saveTimer);
  status.textContent = 'Salvando…';
  saveTimer = setTimeout(() => { saveTimer = null; save(); }, 400);
}
// salva na hora o que foi digitado agora há pouco (sem nada esperando, não faz nada)
function salvarPendente() {
  if (saveTimer === null) return;
  clearTimeout(saveTimer); saveTimer = null;
  save();
}
// a ficha salva neste navegador (null se não tem)
function lerSalvo() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; /* corrompido */ }
}
function load(data = lerSalvo()) {
  if (!data) { marcarVista(guardada()); return; }
  // antes as notas do equipamento (pág. 2) e as das armas (pág. 1) dividiam a chave "NOTAS n": agora cada uma tem a sua
  for (let i = 1; i <= 19; i++) {
    const nk = `NOTAS EQUIPAMENTO ${i}`;
    if (data[nk] === undefined && data[`NOTAS ${i}`] !== undefined) data[nk] = data[`NOTAS ${i}`];
  }
  savedExtra = data;
  for (const f of fields) {
    const v = data[f.dataset.f];
    if (v === undefined) continue;
    if (f.type === 'checkbox') f.checked = !!v; else f.value = v;
  }
  if (data.__img && $('#portrait-img')) {
    $('#portrait-img').src = data.__img;
    $('#portrait').classList.add('hasimg');
  }
  marcarVista(guardada());
  status.textContent = 'Ficha carregada — salva automaticamente neste navegador';
}

// põe na tela os dados de outra ficha (a do player, quando o mestre abre) ou volta pra ficha deste aparelho
window.__fichaColetar = () => collect();
window.__fichaAplicar = (data, chaves) => {
  data = data || {};
  const so = chaves ? new Set(chaves) : null;
  // ficha de sistema que monta os campos a partir dos próprios dados (FICHA.remontar) refaz os campos antes
  if (FICHA.remontar && (!so || so.has('__layout'))) { FICHA.remontar(data); lerCampos(); }
  if (!so) savedExtra = Object.assign({}, data);
  else for (const k of so) { if (data[k] === undefined) delete savedExtra[k]; else savedExtra[k] = data[k]; }
  for (const f of fields) {
    const k = f.dataset.f;
    if (so && !so.has(k)) continue;
    const v = data[k];
    if (f.type === 'checkbox') f.checked = !!v; else f.value = v == null ? '' : v;
  }
  if ((!so || so.has('__img')) && $('#portrait-img')) {
    const img = $('#portrait-img');
    if (data.__img) { img.src = data.__img; $('#portrait').classList.add('hasimg'); }
    else { img.removeAttribute('src'); $('#portrait').classList.remove('hasimg'); }
  }
  recalc();
  if (window.__renderBadges) window.__renderBadges();
};
window.__fichaLocal = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch { return {}; } };
window.__fichaVoltarLocal = () => { window.__fichaAplicar(window.__fichaLocal()); marcarVista(guardada()); status.textContent = 'Ficha deste aparelho'; };

