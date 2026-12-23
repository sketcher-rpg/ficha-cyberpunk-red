/* ================= backup completo (ficha + anotações + quadros) ================= */
// Um formato só pra tudo: o arquivo baixado, o que vai pro Google Drive e o que a ficha rápida do mestre salva
// ({ app: 'cpr-ficha', versao, sistema, salvoEm, ficha, notas?, quadro?, tema?, livros? }).
// Carregar é tudo ou nada: o arquivo é lido e limpo inteiro antes, a pessoa confirma a troca, e se uma gravação
// falhar no meio (armazenamento cheio) o que estava antes volta.

const nomeDaFicha = (f) => String((f && f.NOME) || '').trim();
const nomeArquivo = (sis, ficha, resto = 'completa') => {
  const nome = (nomeDaFicha(ficha) || 'personagem').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60);
  return `ficha-${sis === 'cpr' ? '' : sis + '-'}${nome}-${resto}.json`;
};
const lerLocal = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };

// o backup de um sistema; o aberto agora sai da tela (pega o que ainda não foi salvo), os outros do navegador
function montarBackup(sis = SISTEMA.id) {
  const aberto = sis === SISTEMA.id;
  return {
    app: 'cpr-ficha',
    versao: 1,
    sistema: sis,
    salvoEm: new Date().toISOString(),
    ficha: aberto ? (window.__fichaRemota ? window.__fichaLocal() : collect()) : (lerLocal(chaveDe(sis, 'ficha')) || {}),
    notas: aberto && window.__notesData ? window.__notesData() : lerLocal(chaveDe(sis, 'notas')),
    quadro: aberto && window.__boardData ? window.__boardData() : lerLocal(chaveDe(sis, 'quadro')),
    tema: localStorage.getItem(THEME_KEY) || null,
    livros: aberto && window.__livrosData ? window.__livrosData() : lerLocal(chaveDe(sis, 'livros'))
  };
}
// só a ficha (a ficha rápida do mestre: player, NPC ou monstro)
const backupSoFicha = (dados, sis = SISTEMA.id) => ({ app: 'cpr-ficha', versao: 1, sistema: sis, salvoEm: new Date().toISOString(), ficha: dados || {} });

function baixarArquivo(nome, obj) {
  const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' });
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// uma ficha guardada da página Fichas está aberta (comunidade/fichas-guardadas.js), solta ou como a padrão do mestre numa
// sessão: o menu ☰ mexe só nela
const comGuardada = () => ['cm-guardada', 'cm-padrao'].some((c) => document.body.classList.contains(c));
function salvarBackup(sis = SISTEMA.id) {
  if (comGuardada()) { const f = collect(); baixarArquivo(nomeArquivo(sis, f, 'ficha'), backupSoFicha(f, sis)); status.textContent = 'Arquivo da ficha guardada baixado'; return; }
  try {
    const b = montarBackup(sis);
    baixarArquivo(nomeArquivo(sis, b.ficha), b);
    status.textContent = 'Backup completo salvo (ficha + anotações + quadros)';
  } catch (e) {
    console.error(e);
    status.textContent = 'Deu ruim ao gerar o backup — tenta de novo';
  }
}

// ----- ler e limpar um arquivo que veio de fora -----
const ehObjeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
function limparFicha(f) {
  const out = {};
  for (const [k, v] of Object.entries(f)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (k === '__img') { if (imagemDentro(v)) out[k] = v; continue; }
    if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) out[k] = v;
    else if (typeof v === 'object') out[k] = JSON.parse(JSON.stringify(v)); // dado da ficha (vai pra campos, nunca vira HTML)
  }
  return out;
}
function limparNotas(n) {
  if (!ehObjeto(n) || !Array.isArray(n.pages) || !n.pages.length) return null;
  const pages = n.pages.filter(ehObjeto).slice(0, 500).map((p) => ({
    title: String(p.title || '').slice(0, 200),
    html: limparHtml(String(p.html || '')),
    imgs: (Array.isArray(p.imgs) ? p.imgs : []).filter((im) => ehObjeto(im) && imagemDentro(im.src))
      .map((im) => ({ ...im, x: +im.x || 0, y: +im.y || 0, w: +im.w || 0 }))
  }));
  return pages.length ? { cur: Math.min(n.cur | 0, pages.length - 1), pages } : null;
}
const itemOk = (it) => ehObjeto(it) && (it.t !== 'img' || imagemDentro(it.src)) && (it.src === undefined || imagemDentro(it.src));
function limparQuadro(q) {
  if (!ehObjeto(q)) return null;
  if (q.v === 2 && ehObjeto(q.tiles)) {
    const tiles = {};
    for (const [k, v] of Object.entries(q.tiles)) if (/^-?\d+,-?\d+$/.test(k) && imagemDentro(v)) tiles[k] = v;
    return { v: 2, fundo: String(q.fundo || 'grade').slice(0, 30), lim: ehObjeto(q.lim) ? q.lim : undefined, tiles,
      items: Array.isArray(q.items) ? q.items.filter(itemOk) : [], links: Array.isArray(q.links) ? q.links.filter(ehObjeto) : [] };
  }
  if (Array.isArray(q.pages) && q.pages.length) {
    // quadro de páginas (backup antigo): vira áreas lado a lado quando o quadro abrir
    const pages = q.pages.filter(ehObjeto).map((p) => ({ ...p, items: Array.isArray(p.items) ? p.items.filter(itemOk) : [] }));
    return { cur: q.cur | 0, pages };
  }
  return null;
}
// texto do arquivo -> backup pronto pra gravar (ou erro com a frase pra pessoa)
function lerBackup(texto) {
  let d;
  try { d = JSON.parse(texto); } catch { throw new Error('Esse arquivo não é uma ficha do Sketcher.'); }
  if (!ehObjeto(d) || d.app !== 'cpr-ficha' || !ehObjeto(d.ficha)) throw new Error('Esse arquivo não é uma ficha do Sketcher.');
  // o backup volta pro sistema de onde saiu (os de antes do Sketcher são do Cyberpunk RED)
  const sis = SISTEMAS[d.sistema] ? d.sistema : 'cpr';
  return {
    sistema: sis,
    ficha: limparFicha(d.ficha),
    notas: limparNotas(d.notas),
    quadro: limparQuadro(d.quadro),
    tema: typeof d.tema === 'string' && /^#[0-9a-f]{3,8}$|^[a-z-]{1,30}$/i.test(d.tema) ? d.tema : null,
    livros: Array.isArray(d.livros) ? d.livros.filter(ehObjeto) : null,
    soFicha: !d.notas && !d.quadro && !d.livros
  };
}
// grava tudo ou nada (se uma gravação falha, o que estava antes volta)
function gravarBackup(b) {
  const chave = (nome) => chaveDe(b.sistema, nome);
  const novos = [[chave('ficha'), JSON.stringify(b.ficha)]];
  if (b.notas) novos.push([chave('notas'), JSON.stringify(b.notas)]);
  if (b.quadro) novos.push([chave('quadro'), JSON.stringify(b.quadro)]);
  if (b.livros) novos.push([chave('livros'), JSON.stringify(b.livros)]);
  if (b.tema) novos.push([THEME_KEY, b.tema]);
  const antes = novos.map(([k]) => [k, localStorage.getItem(k)]);
  try {
    for (const [k, v] of novos) localStorage.setItem(k, v);
  } catch (e) {
    for (const [k, v] of antes) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* ok */ } }
    throw new Error('Não coube no armazenamento deste navegador. Nada foi trocado.');
  }
}
// pergunta antes de trocar a ficha que já existe neste aparelho
async function confirmarTroca(b) {
  const atual = lerLocal(chaveDe(b.sistema, 'ficha'));
  const temAtual = atual && Object.values(atual).some((v) => v !== '' && v !== false && v != null);
  if (!temAtual) return true;
  const nomeAtual = nomeDaFicha(atual) || 'sem nome', nomeNovo = nomeDaFicha(b.ficha) || 'sem nome';
  const oque = b.soFicha ? 'a ficha' : 'a ficha, as anotações e o quadro';
  return confirmar(`Trocar ${oque} de ${SISTEMAS[b.sistema].nome} deste aparelho (${nomeAtual}) pela do arquivo (${nomeNovo})? A atual sai daqui, então baixe ela antes se quiser guardar.`, 'Trocar', 'Cancelar');
}
// texto do arquivo -> confirma -> grava -> reabre. Devolve true se trocou
// depois de gravar, nada da tela salva por cima até recarregar (persistencia.js olha window.__gravandoBackup)
async function aplicarBackupTexto(texto, aviso = (t) => { status.textContent = t; }) {
  let b;
  try { b = lerBackup(texto); } catch (e) { aviso(e.message); return false; }
  if (comGuardada()) return trocarGuardada(b, aviso);
  if (!(await confirmarTroca(b))) return false;
  if (window.__fichaRemota) window.__fichaRemota.sair();
  clearTimeout(saveTimer); saveTimer = null;
  try { gravarBackup(b); } catch (e) { aviso(e.message); return false; }
  window.__gravandoBackup = true;
  if (b.sistema !== SISTEMA.id) {
    aviso(`Ficha do ${SISTEMAS[b.sistema].nome} carregada — abrindo o ${SISTEMAS[b.sistema].nome}…`);
    setTimeout(() => trocarSistema(b.sistema), 500);
    return true;
  }
  aviso('Ficha carregada — reabrindo…');
  try { sessionStorage.setItem('sk-pular-rpg', '1'); } catch { /* ok */ }
  setTimeout(() => location.reload(), 500);
  return true;
}
// com uma ficha guardada aberta, o arquivo troca só a ficha dela (as anotações e o quadro do arquivo ficam de fora)
async function trocarGuardada(b, aviso) {
  if (b.sistema !== SISTEMA.id) { aviso(`Esse arquivo é de ${SISTEMAS[b.sistema].nome}. Abra ele pela página Fichas.`); return false; }
  const atual = collect();
  const nomeAtual = nomeDaFicha(atual) || 'sem nome', nomeNovo = nomeDaFicha(b.ficha) || 'sem nome';
  if (Object.values(atual).some((v) => v !== '' && v !== false && v != null)
    && !(await confirmar(`Trocar esta ficha guardada (${nomeAtual}) pela do arquivo (${nomeNovo})? Só esta cópia muda; a ficha das suas sessões fica igual.`, 'Trocar', 'Cancelar'))) return false;
  clearTimeout(saveTimer); saveTimer = null;
  window.__fichaAplicar(b.ficha);
  save();
  aviso(`Ficha guardada trocada pela do arquivo (${nomeNovo}).`);
  return true;
}
const LIMITE_ARQUIVO = 30 * 1024 * 1024;
function carregarBackup(file, aviso = (t) => { status.textContent = t; }) {
  if (file.size > LIMITE_ARQUIVO) { aviso('Arquivo grande demais pra ser uma ficha.'); return; }
  const rd = new FileReader();
  rd.onload = () => aplicarBackupTexto(String(rd.result), aviso);
  rd.readAsText(file);
}
// escolher um arquivo do aparelho e carregar
function escolherArquivo(aviso) {
  const i = el('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.addEventListener('change', () => { const f = i.files && i.files[0]; if (f) carregarBackup(f, aviso); });
  i.click();
}

// só o texto de um arquivo escolhido no aparelho (a página Fichas guarda como ficha nova, sem trocar nada)
function escolherTexto(aviso = (t) => { status.textContent = t; }) {
  return new Promise((ok) => {
    const i = el('input'); i.type = 'file'; i.accept = '.json,application/json';
    i.addEventListener('change', () => {
      const f = i.files && i.files[0];
      if (!f) { ok(null); return; }
      if (f.size > LIMITE_ARQUIVO) { aviso('Arquivo grande demais pra ser uma ficha.'); ok(null); return; }
      const rd = new FileReader();
      rd.onload = () => ok(String(rd.result));
      rd.onerror = () => { aviso('Não deu pra ler esse arquivo.'); ok(null); };
      rd.readAsText(f);
    });
    i.click();
  });
}

// ----- Google Drive (nucleo/drive.js) -----
async function salvarNoDrive(sis = SISTEMA.id, aviso = (t) => { status.textContent = t; }) {
  if (comGuardada()) { const f = collect(); return enviarProDrive(nomeArquivo(sis, f, 'ficha'), backupSoFicha(f, sis), aviso); }
  const b = montarBackup(sis);
  return enviarProDrive(nomeArquivo(sis, b.ficha), b, aviso);
}
async function enviarProDrive(nome, obj, aviso) {
  try {
    aviso('Abrindo o Google Drive…');
    const r = await driveSketcher.salvar(nome, obj);
    if (r) aviso(`Salvo no seu Google Drive, na pasta Sketcher: ${r.nome}`);
    else aviso('');
    return r;
  } catch (e) { aviso(e.message || 'Não deu pra salvar no Drive.'); return null; }
}
async function textoDoDrive(aviso = (t) => { status.textContent = t; }) {
  try { return await driveSketcher.abrir(); } catch (e) { aviso(e.message || 'Não deu pra abrir o Drive.'); return null; }
}
async function carregarDoDrive(aviso = (t) => { status.textContent = t; }) {
  try {
    const texto = await driveSketcher.abrir();
    if (texto != null) return aplicarBackupTexto(texto, aviso);
  } catch (e) { aviso(e.message || 'Não deu pra abrir o Drive.'); }
  return false;
}
window.__backup = { montarBackup, backupSoFicha, nomeArquivo, nomeDaFicha, baixarArquivo, salvarBackup, lerBackup, aplicarBackupTexto, escolherArquivo, escolherTexto, textoDoDrive, salvarNoDrive, enviarProDrive, carregarDoDrive, lerLocal };
