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
  delete data.__img; // (o boneco, __boneco, é só um nome e fica no savedExtra)
  for (const f of fields) data[f.dataset.f] = f.type === 'checkbox' ? f.checked : f.value;
  const img = $('#portrait-img');
  if (img && img.src && img.src.startsWith('data:') && !img.dataset.boneco) data.__img = img.src;
  return data;
}
// o retrato da ficha: a foto da pessoa; sem foto, o boneco (nucleo/bonecos.js); sem os dois, a caixa vazia
function mostrarRetrato(foto, boneco) {
  const img = $('#portrait-img'), box = $('#portrait'), troca = $('#boneco-trocar'), src = retratoDe({ __img: foto, __boneco: boneco });
  if (!img) return;
  const b = !foto && src ? boneco : '';
  if (src) img.src = src; else img.removeAttribute('src');
  if (b) img.dataset.boneco = b; else delete img.dataset.boneco;
  box.classList.toggle('hasimg', !!src);
  box.title = b ? 'Clique para pôr a sua foto no lugar do boneco' : '';
  if (troca) troca.hidden = !b;
}
function save() {
  if (window.__gravandoBackup) return; // um arquivo acabou de ser carregado: a página vai recarregar com ele
  if (window.__fichaRemota) { status.textContent = window.__fichaRemota.salvou(collect()) || 'Salvo na ficha do player'; return; }
  try {
    localStorage.setItem(KEY, JSON.stringify(collect()));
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
  if (!data) return;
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
  if (data.__img || data.__boneco) mostrarRetrato(data.__img, data.__boneco);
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
  // só o boneco mudou: a foto que já está na tela continua
  if (!so || so.has('__img') || so.has('__boneco')) mostrarRetrato(!so || so.has('__img') ? data.__img : collect().__img, savedExtra.__boneco);
  recalc();
  if (window.__renderBadges) window.__renderBadges();
};
window.__fichaLocal = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch { return {}; } };
window.__fichaVoltarLocal = () => { window.__fichaAplicar(window.__fichaLocal()); status.textContent = 'Ficha deste aparelho'; };

