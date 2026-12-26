// Sketcher — arquivos da mesa (PDFs dos livros e imagens), sem nada da Cloudflare: o Durable Object `Arquivos`
// (index.js) e os testes usam esta mesma classe, cada um com o seu "banco".
//
// Cada arquivo é guardado em pedaços de 1 MB e tem como id o SHA-256 da lista dos SHA-256 dos pedaços: o mesmo
// livro enviado por vários mestres fica guardado uma vez só, e ninguém consegue pôr outro conteúdo no id de um
// arquivo (cada pedaço é conferido quando chega). Quem enviou fica como "dono" (a imagem: o uid; o livro:
// uid:sessão:livro);
// sem nenhum dono, o arquivo sai. As imagens antigas do Firestore (assets/{id}) entram como "legado-<id>".

export const PEDACO = 1024 * 1024;
export const BLOCO = 8; // pedaços por download (8 MB)
export const MAX_PEDACOS = { imagem: 4, livro: 300 }; // imagem até 4 MB; livro até 300 MB
const TIPOS = { 'image/jpeg': 'imagem', 'image/png': 'imagem', 'image/webp': 'imagem', 'image/gif': 'imagem', 'image/avif': 'imagem', 'application/pdf': 'livro' };
// livros de cada mestre, somando todas as sessões dele. Quem já passava disso quando o limite chegou não perde nada:
// só não envia livro novo até tirar algum. O mesmo PDF em duas sessões do mestre conta uma vez
export const LIVROS_POR_MESTRE = 1024 * PEDACO; // 1 GB
const INCOMPLETO_VALE = 24 * 3600e3; // envio que parou no meio: os pedaços saem depois de um dia
// imagens por conta, por dia (UTC): quantas novas e quantos bytes. Imagem que já existe (outra pessoa enviou) não conta
export const COTA_DIA = { n: 100, bytes: 40 * PEDACO };
// fora da mesa (a foto do perfil): só imagem pequena, e ficam só as últimas desta conta
export const FORA_DA_MESA = { max: 512 * 1024, guarda: 3 };

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha256 = async (dados) => hex(await crypto.subtle.digest('SHA-256', typeof dados === 'string' ? new TextEncoder().encode(dados) : dados));
export const idDeHashes = (hashes) => sha256(hashes.join(''));
const hashOk = (h) => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h);
export const idOk = (id) => hashOk(id) || (typeof id === 'string' && /^legado-[A-Za-z0-9_-]{1,64}$/.test(id));
export const tipoDe = (t) => TIPOS[t] || null;
// a imagem é mesmo do tipo que diz ser? Confere os primeiros bytes (o PDF não: o servidor não abre o livro)
export function assinaturaOk(tipo, b) {
  const s = (i, txt) => [...txt].every((c, k) => b[i + k] === c.charCodeAt(0));
  if (tipo === 'image/jpeg') return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (tipo === 'image/png') return b[0] === 0x89 && s(1, 'PNG\r\n\x1a\n');
  if (tipo === 'image/gif') return s(0, 'GIF87a') || s(0, 'GIF89a');
  if (tipo === 'image/webp') return s(0, 'RIFF') && s(8, 'WEBP');
  if (tipo === 'image/avif') { // caixa "ftyp" com a marca avif/avis (principal ou compatível)
    if (!s(4, 'ftyp')) return false;
    const fim = Math.min(b.length, ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0, 256);
    for (let i = 8; i + 4 <= fim; i += 4) if (s(i, 'avif') || s(i, 'avis')) return true;
    return false;
  }
  return tipoDe(tipo) === 'livro';
}
// em qual das 16 partes (Durable Objects) fica cada arquivo: o primeiro caractere do id; o legado, por uma conta simples
export function parteDe(id) {
  if (hashOk(id)) return id[0];
  let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (h % 16).toString(16);
}
const u8 = (x) => (x instanceof Uint8Array ? x : new Uint8Array(x));

export function bancoNaMemoria() {
  const arqs = new Map(), pedacos = new Map(), donos = new Map(), contas = new Map();
  return {
    arqPegar(id) { const a = arqs.get(id); return a ? { ...a, hashes: [...a.hashes] } : null; },
    arqPor(a) { arqs.set(a.id, { ...a, hashes: [...a.hashes] }); },
    arqApagar(id) { arqs.delete(id); for (const k of [...pedacos.keys()]) if (k.startsWith(id + '#')) pedacos.delete(k); donos.delete(id); },
    contaPegar(uid) { const c = contas.get(uid); return c ? { ...c, fotos: [...c.fotos] } : null; },
    contaPor(uid, c) { contas.set(uid, { ...c, fotos: [...c.fotos] }); },
    contaApagar(uid) { contas.delete(uid); },
    pedacoPor(id, i, b) { pedacos.set(id + '#' + i, u8(b).slice()); },
    pedacoLer(id, i) { const b = pedacos.get(id + '#' + i); return b ? b.slice() : null; },
    pedacosTem(id) { return [...pedacos.keys()].filter((k) => k.startsWith(id + '#')).map((k) => Number(k.split('#')[1])); },
    donoPor(id, d) { if (!donos.has(id)) donos.set(id, new Set()); donos.get(id).add(d); },
    donoTirar(id, d) { const s = donos.get(id); if (s) s.delete(d); },
    donosDe(id) { return [...(donos.get(id) || [])]; },
    donosComeco(uid) { const out = []; for (const [id, s] of donos) for (const d of s) if (d === uid || d.startsWith(uid + ':')) out.push({ id, dono: d }); return out; },
    livrosDe(uid) { return [...donos].filter(([id, s]) => tipoDe(arqs.get(id).tipo) === 'livro' && [...s].some((d) => d.startsWith(uid + ':'))).map(([id]) => arqs.get(id).tamanho); },
    incompletosAntes(ts) { return [...arqs.values()].filter((a) => !a.completo && a.ts < ts).map((a) => a.id); },
  };
}

// quanto os livros do mestre ocupam (o envio que começou já reserva o tamanho todo). partes: todos os `Arquivos`
export const espacoDosLivros = async (partes, uid) => (await Promise.all(partes.map((p) => p.livrosDe(uid)))).reduce((s, n) => s + n, 0);
// começa o envio de um livro, se couber no limite do mestre. Primeiro reserva, depois soma: dois envios ao mesmo tempo
// não passam juntos do limite (no pior caso os dois são recusados)
export async function iniciarLivro({ arq, partes, uid, dono, envio, limite = LIVROS_POR_MESTRE }) {
  const antes = await arq.livroAntes(envio.id, uid, dono);
  const r = await arq.inicio({ ...envio, dono });
  if (r.erro || antes.guardado) return r;
  const usado = await espacoDosLivros(partes, uid);
  if (usado <= limite) return r;
  if (!antes.dono) await arq.soltar(envio.id, dono);
  return { erro: 'espaco', usado: usado - envio.tamanho, limite };
}

export class ArquivosLogica {
  constructor({ banco, agora = () => Date.now() } = {}) {
    this.banco = banco || bancoNaMemoria();
    this.agora = agora;
  }

  // começa um envio (ou descobre que o arquivo já existe): devolve os pedaços que faltam
  async inicio({ id, hashes, tamanho, tipo, dono }) {
    const classe = tipoDe(tipo);
    if (!hashOk(id) || !classe || typeof dono !== 'string' || !dono) return { erro: 'formato' };
    if (!Array.isArray(hashes) || !hashes.length || hashes.length > MAX_PEDACOS[classe] || !hashes.every(hashOk)) return { erro: 'formato' };
    if (!Number.isInteger(tamanho) || tamanho <= (hashes.length - 1) * PEDACO || tamanho > hashes.length * PEDACO) return { erro: 'formato' };
    if (await idDeHashes(hashes) !== id) return { erro: 'id' };
    this.limpar();
    let a = this.banco.arqPegar(id);
    if (!a) { a = { id, tipo, tamanho, n: hashes.length, hashes, completo: false, ts: this.agora() }; this.banco.arqPor(a); }
    this.banco.donoPor(id, dono);
    if (a.completo) return { falta: [] };
    const tem = new Set(this.banco.pedacosTem(id));
    return { falta: a.hashes.map((_, i) => i).filter((i) => !tem.has(i)) };
  }

  // um pedaço: confere o tamanho e o SHA-256 antes de guardar
  async pedaco(id, i, bytes) {
    const a = this.banco.arqPegar(id);
    if (!a || !Number.isInteger(i) || i < 0 || i >= a.n) return { erro: 'nao-existe' };
    if (a.completo) return { completo: true };
    const b = u8(bytes), esperado = i === a.n - 1 ? a.tamanho - (a.n - 1) * PEDACO : PEDACO;
    if (b.length !== esperado || await sha256(b) !== a.hashes[i]) return { erro: 'pedaco' };
    // o começo da imagem tem que ser de imagem: senão o envio todo sai (ninguém guarda outra coisa como imagem)
    if (i === 0 && !assinaturaOk(a.tipo, b)) { this.banco.arqApagar(id); return { erro: 'tipo' }; }
    this.banco.pedacoPor(id, i, b);
    if (this.banco.pedacosTem(id).length === a.n) { a.completo = true; this.banco.arqPor(a); }
    return { completo: !!a.completo };
  }

  // o envio vai gastar a cota? Não, se o arquivo já está completo ou se esta pessoa já começou ele (está retomando)
  gastaCota(id, dono) { const a = this.banco.arqPegar(id); return !(a && (a.completo || this.banco.donosDe(id).includes(dono))); }

  // ---- o limite de espaço dos livros (iniciarLivro, espacoDosLivros) ----
  livrosDe(uid) { this.limpar(); return this.banco.livrosDe(uid).reduce((s, n) => s + n, 0); }
  // guardado: o mestre já tem este livro inteiro (em outra sessão); dono: este envio já tinha começado
  livroAntes(id, uid, dono) {
    const a = this.banco.arqPegar(id), donos = a ? this.banco.donosDe(id) : [];
    return { guardado: !!(a && a.completo) && donos.some((d) => d.startsWith(uid + ':')), dono: donos.includes(dono) };
  }

  // ---- contas (num Arquivos à parte, "contas-<x>", só com isto): a cota do dia e as fotos de fora da mesa ----
  conta(uid) { const c = this.banco.contaPegar(uid); const dia = Math.floor(this.agora() / 864e5); return c && c.dia === dia ? c : { dia, n: 0, bytes: 0, fotos: c ? c.fotos : [] }; }
  gastar(uid, bytes) {
    const c = this.conta(uid);
    if (!(bytes > 0) || c.n + 1 > COTA_DIA.n || c.bytes + bytes > COTA_DIA.bytes) return false;
    this.banco.contaPor(uid, { ...c, n: c.n + 1, bytes: c.bytes + bytes });
    return true;
  }
  // mais uma foto de fora da mesa: devolve as que passaram das últimas FORA_DA_MESA.guarda (o Worker solta elas)
  foraDaMesa(uid, id) {
    const c = this.conta(uid), fotos = c.fotos.filter((x) => x !== id).concat(id);
    const sai = fotos.splice(0, Math.max(0, fotos.length - FORA_DA_MESA.guarda));
    this.banco.contaPor(uid, { ...c, fotos });
    return sai;
  }
  apagarConta(uid) { const c = this.banco.contaPegar(uid); this.banco.contaApagar(uid); return c ? c.fotos : []; }

  info(id) { const a = this.banco.arqPegar(id); return a && a.completo ? { tipo: a.tipo, tamanho: a.tamanho, n: a.n } : null; }

  // um bloco de pedaços (download do livro) ou o arquivo inteiro (imagem)
  ler(id, bloco = null) {
    const a = this.banco.arqPegar(id);
    if (!a || !a.completo) return null;
    const de = bloco === null ? 0 : bloco * BLOCO, ate = bloco === null ? a.n : Math.min(a.n, de + BLOCO);
    if (de >= a.n) return null;
    const partes = [];
    for (let i = de; i < ate; i++) { const p = this.banco.pedacoLer(id, i); if (!p) return null; partes.push(p); }
    const tam = partes.reduce((s, p) => s + p.length, 0), out = new Uint8Array(tam);
    let pos = 0; for (const p of partes) { out.set(p, pos); pos += p.length; }
    return { tipo: a.tipo, tamanho: a.tamanho, n: a.n, blocos: Math.ceil(a.n / BLOCO), bytes: out };
  }

  // imagem antiga do Firestore: guardada uma vez (quem pediu leu com o token dele) e servida daqui em diante
  guardarLegado(fid, tipo, bytes) {
    const id = 'legado-' + fid, b = u8(bytes);
    if (!/^legado-[A-Za-z0-9_-]{1,64}$/.test(id) || tipoDe(tipo) !== 'imagem' || !b.length || b.length > MAX_PEDACOS.imagem * PEDACO) return null;
    const n = Math.ceil(b.length / PEDACO);
    for (let i = 0; i < n; i++) this.banco.pedacoPor(id, i, b.subarray(i * PEDACO, (i + 1) * PEDACO));
    this.banco.arqPor({ id, tipo, tamanho: b.length, n, hashes: [], completo: true, ts: this.agora() });
    this.banco.donoPor(id, 'legado');
    return id;
  }

  // o dono larga o arquivo (o mestre tirou o livro da sessão); sem dono, sai
  soltar(id, dono) {
    if (!this.banco.arqPegar(id)) return false;
    this.banco.donoTirar(id, dono);
    if (!this.banco.donosDe(id).length) { this.banco.arqApagar(id); return true; }
    return false;
  }

  // excluir conta: tudo o que a pessoa enviou perde esse dono (e sai, se ninguém mais usa)
  apagarDono(uid) {
    let n = 0;
    for (const { id, dono } of this.banco.donosComeco(uid)) if (this.soltar(id, dono)) n++;
    return n;
  }

  limpar() { for (const id of this.banco.incompletosAntes(this.agora() - INCOMPLETO_VALE)) this.banco.arqApagar(id); }
}
