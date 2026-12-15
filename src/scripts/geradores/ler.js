/* ================= Geradores do mestre: ler o livro (o PDF que ele pôs em Livros) =================
   Nada do livro vem no site: as fichas prontas de inimigos e as tabelas de encontro saem do PDF na hora e ficam só na
   memória (a Arquitetura NET usa tabelasDaPagina, de criacao/pdf.js). Não depende do resto do site (os testes usam
   com o pdf.js no Node).
   itens: [{ s: texto, x, y, w, h, rot }] de uma página, na ordem em que estão no PDF (y cresce pra cima, como no PDF;
   rot: texto girado, como o nome na lateral das fichas; h: altura da letra). */

// junta pedaços da mesma linha: espaço só quando há folga entre eles (o PDF corta palavras: "Cybe" + "R" + "w")
function gerJuntar(lista) {
  const ord = lista.slice().sort((a, b) => a.x - b.x);
  let t = '', fim = null;
  for (const it of ord) { const s = it.s.trim(); t = fim == null ? s : (it.x - fim > 1.5 ? `${t} ${s}` : t + s); fim = it.x + it.w; }
  return t.replace(/\s+/g, ' ').trim();
}
// pedaços na mesma altura viram linhas, de cima pra baixo
function gerLinhas(lista, folga = 3) {
  const ord = lista.slice().sort((a, b) => b.y - a.y), ls = [];
  for (const it of ord) { const l = ls[ls.length - 1]; if (l && Math.abs(l.y - it.y) <= folga) l.its.push(it); else ls.push({ y: it.y, its: [it] }); }
  return ls.map((l) => ({ y: l.y, its: l.its, s: gerJuntar(l.its) }));
}
const gerNorm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/* Fichas prontas de inimigos. Cada ficha tem o nome girado na lateral, duas linhas de 5 números (INT REF DEX TECH COOL
   / WILL LUCK MOVE BODY EMP; "8 (6)" é o valor sem e com a armadura), a linha de Hit Points / Seriously Wounded /
   Death Save, a tabela de armas (nome e dano NdN, em duas colunas) e armadura (Head/Body n SP), Skill Bases e
   Cyberware & Special Equipment (e Cyberdeck Programs, no netrunner).
   O PDF traz embaixo de cada tabela de armas e armadura uma cópia escondida (a do modelo, com a armadura na esquerda):
   o que vale é o que vem depois no PDF (por cima), então com dois rótulos "Armor"/"Weapons" só conta o que vem depois
   dos últimos.
   O nível (mook, tenente, minichefe, chefe) sai das frases do livro ("… are considered Mooks").
   Devolve [{ nome, nivel, stats: { INT, REF, DES, TEC, COOL, FVO, SOR, MOV, TCO, EMP }, penalidade, hp, ferido, morte,
   armadura: { tipo, cabeca, corpo }, armas: [[nome, dano]], pericias: [[nome, base]], equipamento, programas, pag }] */
function npcsDasPaginas(paginas) {
  const out = [];
  const num = (t) => { const m = /-?\d+/.exec(String(t)); return m ? +m[0] : null; };
  // o rótulo pode vir sozinho ("Armor", ":", "Kevlar") ou junto com o tipo ("Armor : Kevlar")
  const ROT_ARM = /^(armor|armadura)\b(?!\s*piercing)/i, ROT_ARMAS = /^(weapons|armas)$/i, CAB = /^(head|cabe[çc]a)$/i, CORPO = /^(body|corpo)$/i;
  let texto = '';
  for (const { pag, itens } of paginas) {
    const its = itens.map((i, k) => ({ s: String(i.s || ''), x: i.x, y: i.y, w: i.w || 0, h: i.h || 0, rot: !!i.rot, k: i.k != null ? i.k : k }))
      .filter((i) => i.s.trim() && !/^[®™]$/.test(i.s.trim()));
    const retos = its.filter((i) => !i.rot);
    texto += ' ' + gerLinhas(retos).map((l) => l.s).join(' ');
    // as linhas de números das fichas: 5 números (ou "—") em fila, duas seguidas
    const ehNum = (i) => /^(\d+|—|–|-)(\s*\(\d+\))?$/.test(i.s.trim());
    const filas = gerLinhas(retos.filter(ehNum)).filter((l) => l.its.length === 5);
    const comecos = [];
    for (let k = 0; k + 1 < filas.length; k++) {
      const d = filas[k].y - filas[k + 1].y;
      if (d > 18 && d < 45 && !comecos.some((c) => c.b === filas[k])) comecos.push({ y: filas[k].y, a: filas[k], b: filas[k + 1] });
    }
    comecos.forEach((c, k) => {
      const topo = c.y + 30, fundo = k + 1 < comecos.length ? comecos[k + 1].y + 30 : -Infinity;
      const dentro = retos.filter((i) => i.y < topo && i.y > fundo);
      const nomeIt = its.filter((i) => i.rot && i.y < topo && i.y > fundo).sort((a, b) => b.w - a.w)[0];
      const vals = (l) => l.its.slice().sort((a, b) => a.x - b.x).map((i) => {
        const m = /^(\d+)(?:\s*\((\d+)\))?$/.exec(i.s.trim());
        return m ? { v: +m[1], com: m[2] != null ? +m[2] : null } : { v: null, com: null };
      });
      const va = vals(c.a), vb = vals(c.b);
      const [INT, REF, DES, TEC, COOL] = va.map((x) => x.v), [FVO, SOR, MOV, TCO, EMP] = vb.map((x) => x.v);
      const penalidade = Math.max(0, ...[...va, ...vb].filter((x) => x.com != null).map((x) => x.v - x.com));
      // Hit Points / Seriously Wounded / Death Save: a primeira linha de 3 números embaixo
      const vida = gerLinhas(dentro.filter((i) => /^\d+$/.test(i.s.trim()) && i.y < c.b.y - 5)).find((l) => l.its.length === 3);
      const [hp, ferido, morte] = vida ? vida.its.slice().sort((a, b) => a.x - b.x).map((i) => num(i.s)) : [null, null, null];

      // ----- armas e armadura -----
      const ultimo = (re) => dentro.filter((o) => re.test(o.s.trim())).sort((a, b) => b.k - a.k);
      const rArm = ultimo(ROT_ARM), rArmas = ultimo(ROT_ARMAS);
      const camadas = rArm.length > 1 || rArmas.length > 1;
      const kMin = camadas && rArm[0] && rArmas[0] ? Math.min(rArm[0].k, rArmas[0].k) : -1;
      const vis = dentro.filter((o) => o.k >= kMin);
      const daLinha = (i, f) => vis.filter((o) => o !== i && Math.abs(o.y - i.y) <= 3 && f(o));
      const armLbl = rArm[0] && rArm[0].k >= kMin ? rArm[0] : null;
      let tipoArm = '';
      if (armLbl) tipoArm = gerJuntar([{ ...armLbl, s: armLbl.s.replace(ROT_ARM, '') }, ...daLinha(armLbl, (o) => o.x > armLbl.x && o.x - armLbl.x < 200)])
        .replace(/^[:\s]+/, '').replace(/[®™]/g, '').trim();
      // a armadura fica na direita: Head/Body (os da camada de cima) marcam onde ela começa
      const cabs = vis.filter((o) => (CAB.test(o.s.trim()) || CORPO.test(o.s.trim())) && (!armLbl || o.x > armLbl.x - 120));
      const xArm = cabs.length ? Math.min(...cabs.map((o) => o.x)) - 3 : armLbl ? armLbl.x - 40 : Infinity;
      // a borda esquerda da ficha: o "▶" dos rótulos ou, sem ele, um pouco antes do primeiro número
      const esqTab = Math.min(Math.min(Infinity, ...dentro.filter((i) => /▶/.test(i.s)).map((i) => i.x)) - 12, Math.min(...c.a.its.map((i) => i.x)) - 50);
      const sp = (re) => {
        for (const i of vis.filter((o) => re.test(o.s.trim()) && o.x >= xArm)) {
          const m = /(\d+)\s*(?:SP|PB)/i.exec(gerJuntar(daLinha(i, (o) => o.x > i.x && o.x - i.x < 140)));
          if (m) return +m[1];
        }
        return null;
      };
      const armas = [];
      const lblArmas = rArmas[0] && rArmas[0].k >= kMin ? rArmas[0] : null;
      if (lblArmas) {
        const ehDano = (o) => /^\d+d\d+$/i.test(o.s.trim());
        const danos = vis.filter((o) => ehDano(o) && o.y < lblArmas.y - 4 && o.y > lblArmas.y - 90 && o.x < xArm).sort((a, b) => b.y - a.y || a.x - b.x);
        const ROTULO = (o) => ROT_ARM.test(o.s.trim()) || ROT_ARMAS.test(o.s.trim()) || CAB.test(o.s.trim()) || CORPO.test(o.s.trim()) || /▶/.test(o.s) || /^[:®]$/.test(o.s.trim()) || /\d+\s*(SP|PB)$/i.test(o.s.trim());
        for (const d of danos) {
          const antes = danos.filter((o) => o.x < d.x - 10).map((o) => o.x + o.w);
          const ini = antes.length ? Math.max(...antes) : esqTab;
          const perto = vis.filter((o) => !ehDano(o) && !ROTULO(o) && Math.abs(o.y - d.y) <= 10 && o.x >= ini - 2 && o.x + o.w <= d.x + 2 && o.y < lblArmas.y - 4);
          if (!perto.length) continue;
          const nome = gerLinhas(perto).map((l) => l.s).join(' ');
          armas.push([nome, d.s.trim()]);
        }
      }

      // ----- Skill Bases, Cyberware & Special Equipment, Cyberdeck Programs -----
      // os rótulos ficam no começo da linha (em pedaços: "s" + "kill" + "b" + "A" + "ses"), às vezes depois de um "▶"
      const rotulos = gerLinhas(dentro).map((l) => {
        const its2 = l.its.filter((i) => !/▶/.test(i.s)).sort((a, b) => a.x - b.x);
        if (!its2.length) return null;
        const x0 = its2[0].x;
        return { y: l.y, x: x0, nome: gerNorm(gerJuntar(its2.filter((i) => i.x < x0 + 100))) };
      }).filter((r) => r && /^(skillbases|bases|pericias|cyberware|cyberdeck|programas)/.test(r.nome)).sort((a, b) => b.y - a.y);
      const LIMPA = /^\s*(skill\s*bases|cyber\s*ware\s*&?\s*(special\s*equipment)?|special\s*equipment|cyberdeck\s*programs)\s*/i;
      const conteudo = (r, j) => {
        const ate = j + 1 < rotulos.length ? rotulos[j + 1].y + 4 : fundo;
        let cand = dentro.filter((i) => i.y <= r.y + 4 && i.y > ate && i.x >= r.x && !/▶/.test(i.s));
        // os pedaços do rótulo são de letra menor que o texto (a altura do texto: a maior na linha do rótulo)
        const hTxt = Math.max(0, ...cand.filter((i) => Math.abs(i.y - r.y) <= 4).map((i) => i.h));
        if (hTxt) cand = cand.filter((i) => !i.h || (i.h >= hTxt * 0.85 && i.h <= hTxt * 1.3));
        // o texto acaba no primeiro vão grande (depois vem o parágrafo do livro ou o número da página)
        const ls = gerLinhas(cand), fica = [];
        for (const l of ls) { if (fica.length && fica[fica.length - 1].y - l.y > 17) break; fica.push(l); }
        let t = '';
        for (const l of fica) t = /[A-Za-z]-$/.test(t) && /^[a-z]/.test(l.s) ? t.slice(0, -1) + l.s : `${t} ${l.s}`;
        return t.replace(LIMPA, '').replace(/\s+/g, ' ').trim();
      };
      let pericias = [], equipamento = '', programas = '';
      rotulos.forEach((r, j) => {
        const t = conteudo(r, j);
        if (/^(skillbases|bases|pericias)/.test(r.nome)) {
          pericias = t.split(/,\s*/).map((x) => { const m = /^(.*?)\s+(\d+)(?:\s*\(\d+\))?$/.exec(x.trim()); return m ? [m[1].trim(), +m[2]] : null; }).filter(Boolean);
        } else if (/^cyberdeck|^programas/.test(r.nome)) programas = t;
        else equipamento = t;
      });
      const nome = nomeIt ? nomeIt.s.replace(/\s+/g, ' ').trim() : '';
      out.push({ nome, nivel: null, stats: { INT, REF, DES, TEC, COOL, FVO, SOR, MOV, TCO, EMP }, penalidade, hp, ferido, morte,
        armadura: { tipo: tipoArm, cabeca: sp(CAB), corpo: sp(CORPO) }, armas, pericias, equipamento, programas, pag });
    });
  }
  // o nível de cada um, pelas frases do livro ("Bodyguards, … are considered Mooks", "The Cyberpsycho is built to be a
  // full on boss battle")
  const frases = texto.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/);
  const nivelDe = (f) => (/mini\s*-?\s*(boss|chefe)/i.test(f) ? 'minichefe' : /lieutenant|tenente/i.test(f) ? 'tenente' : /\bmooks?\b|capanga/i.test(f) ? 'mook' : /\bboss\b|chefe/i.test(f) ? 'chefe' : null);
  for (const n of out) {
    const chave = gerNorm(n.nome);
    const f = chave && frases.find((x) => nivelDe(x) && /consider|built to be|considerad/i.test(x) && gerNorm(x).includes(chave));
    n.nivel = f ? nivelDe(f) : null;
  }
  return out.filter((n) => n.nome);
}

/* Tabelas de encontro: texto corrido em colunas, com entradas "(1-5) Nome: texto". Cada vez que a numeração volta pro
   1 é outra tabela; o título é o que vem logo antes da primeira entrada (depois do último ponto). 00 = 100.
   Devolve [{ titulo, entradas: [{ de, ate, nome, texto }] }] */
function encontrosDasPaginas(paginas) {
  let corrido = '';
  // o cabeçalho e o rodapé de página (o mesmo texto na mesma altura em mais de uma página) e o número da página saem
  const chave = (i) => `${Math.round(i.y / 4)}|${String(i.s).trim()}`;
  const vezes = new Map();
  for (const { itens } of paginas) for (const k of new Set(itens.map(chave))) vezes.set(k, (vezes.get(k) || 0) + 1);
  const repete = (i) => paginas.length > 1 && String(i.s).trim().length >= 6 && vezes.get(chave(i)) > 1;
  for (const { itens } of paginas) {
    const its = itens.filter((i) => i.s && i.s.trim() && !i.rot && !/^[®™]$/.test(i.s.trim()) && !repete(i)).map((i) => ({ s: i.s, x: i.x, y: i.y, w: i.w || 0 }));
    // pedaços seguidos na mesma altura viram um trecho de linha
    const ord = its.slice().sort((a, b) => b.y - a.y || a.x - b.x), ls = [];
    for (const it of ord) {
      const l = ls.find((q) => Math.abs(q.y - it.y) <= 3 && it.x >= q.fim - 2 && it.x - q.fim < 12);
      if (l) { l.its.push(it); l.fim = Math.max(l.fim, it.x + it.w); } else ls.push({ y: it.y, x: it.x, fim: it.x + it.w, its: [it] });
    }
    // colunas: onde começam as linhas compridas
    const xs = [...new Set(ls.filter((l) => l.fim - l.x > 80).map((l) => Math.round(l.x / 10) * 10))].sort((a, b) => a - b);
    const cols = [];
    for (const x of xs) if (!cols.length || x - cols[cols.length - 1] > 100) cols.push(x);
    if (!cols.length) continue;
    // cada trecho vai pra coluna de onde ele começa; na coluna, os pedaços viram linhas de novo (pedaços soltos,
    // como as ligaduras "fi", ficam na linha deles)
    const colDe = (l) => { let k = 0; cols.forEach((c, j) => { if (l.x >= c - 20) k = j; }); return k; };
    const porCol = cols.map(() => []);
    for (const l of ls) if (!/^\d{1,4}$/.test(gerJuntar(l.its))) porCol[colDe(l)].push(...l.its);
    for (const c of porCol) {
      for (const l of gerLinhas(c)) {
        const t = l.s;
        if (/[A-Za-z]-$/.test(corrido) && /^[a-z]/.test(t)) corrido = corrido.slice(0, -1) + t;
        else corrido += ' ' + t;
      }
    }
  }
  corrido = corrido.replace(/\s+/g, ' ').trim();
  const ENT = /\((\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\)\s*([^:()]{2,50}?)\s*:/g;
  const achados = [...corrido.matchAll(ENT)];
  const tabelas = [];
  let atual = null;
  const cem = (n) => (+n === 0 ? 100 : +n);
  achados.forEach((e, j) => {
    const de = cem(e[1]), ate = e[2] != null ? cem(e[2]) : de;
    const fim = j + 1 < achados.length ? achados[j + 1].index : corrido.length;
    if (!atual || de <= atual.entradas[atual.entradas.length - 1].de) {
      const antes = corrido.slice(Math.max(0, e.index - 120), e.index);
      const titulo = antes.split(/[.!?:)]\s/).pop().replace(/\s+/g, ' ').trim();
      const ok = titulo.length > 3 && titulo.length < 80;
      // o título da tabela nova não é parte da última entrada da anterior
      const ult = atual && atual.entradas[atual.entradas.length - 1];
      if (ult && ok && ult.texto.endsWith(titulo)) ult.texto = ult.texto.slice(0, -titulo.length).trim();
      // título em versalete vem com as maiúsculas trocadas ("DAytime enCounteRs"): fica só a 1ª de cada palavra
      const arruma = (t) => (/[a-z][A-Z]|\b[A-Z]{2}[a-z]/.test(t) ? t.toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\s(In|Of|The|A|Da|De|Do|Em|Na|No)\b/g, (m) => m.toLowerCase()) : t);
      atual = { titulo: ok ? arruma(titulo) : '', entradas: [] };
      tabelas.push(atual);
    }
    let texto = corrido.slice(e.index + e[0].length, fim).trim();
    // a entrada acaba no "(Use …)" do fim: o que vem muito depois dele é outra parte do livro
    let nivel = 0, ini = -1, corte = -1;
    for (let i = 0; i < texto.length; i++) {
      if (texto[i] === '(') { if (!nivel) ini = i; nivel++; } else if (texto[i] === ')' && nivel) { nivel--; if (!nivel && /\buse\b|\busar?\b/i.test(texto.slice(ini, i))) corte = i + 1; }
    }
    if (corte > 0) texto = texto.slice(0, corte);
    atual.entradas.push({ de, ate, nome: e[3].replace(/\s+/g, ' ').trim(), texto });
  });
  return tabelas.filter((t) => t.entradas.length >= 5);
}

/* Os inimigos citados numa entrada de encontro ("(Use Security Operatives.)", "use Boosters"): o nome mais parecido
   com o que vem depois de "use" (o livro abrevia e põe no plural). npcs: os de npcsDasPaginas. Devolve os nomes. */
function npcsDoEncontro(texto, npcs) {
  const achou = [];
  for (const m of String(texto || '').matchAll(/\b(?:use|usar?)\s+([A-Za-zÀ-ú][A-Za-zÀ-ú ]{2,40}?)(?=\s*[;.,:)]|\s+on\b|\s+na\b|$)/gi)) {
    let c = gerNorm(m[1]);
    if (c.endsWith('s')) c = c.slice(0, -1);
    let melhor = null, nota = 0;
    for (const n of npcs) {
      const k = gerNorm(n.nome);
      let i = 0; while (i < c.length && i < k.length && c[i] === k[i]) i++;
      const v = i / c.length;
      if (i >= Math.min(5, k.length) && v >= 0.85 && v > nota) { melhor = n.nome; nota = v; }
    }
    if (melhor && !achou.includes(melhor)) achou.push(melhor);
  }
  return achou;
}
