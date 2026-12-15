/* ================= Criação rápida: ler as tabelas de rolagem do PDF que a pessoa carregou =================
   Nada do livro vem no site: quando o mestre toca em "Ler do PDF", as tabelas saem do PDF que está no aparelho dele e
   viram um ponto de partida pra ele conferir e corrigir no editor. Cada pedaço de texto do PDF tem posição:
   - uma tabela começa no "Roll" do cabeçalho; outra tabela com "Roll" do lado limita a largura dela;
   - o cabeçalho (às vezes em duas ou três linhas) dá as colunas; cada pedaço vai pra coluna de centro mais perto
     (as células são centralizadas);
   - os números na coluna do "Roll" (1, 2, … ou 1-2, 3-4…) dão as linhas; o texto de uma linha vai do meio entre o
     número dela e o anterior até o meio com o seguinte;
   - quadros do lado (exemplos, citações) começam bem à direita do cabeçalho e ficam de fora.
   Não depende do resto do site (os testes usam com o pdf.js no Node).
   itens: [{ s: texto, x, y, w }] de uma página (y cresce pra cima, como no PDF). */
function tabelasDaPagina(itens) {
  const its = itens.filter((i) => i.s && i.s.trim()).map((i) => ({ s: i.s, x: i.x, y: i.y, w: i.w || 0, f: i.f || '' }));
  // junta pedaços da mesma linha: espaço só quando há folga entre eles (o PDF corta palavras: "Hon" + "ra")
  const juntar = (lista) => {
    const ord = lista.slice().sort((a, b) => (Math.abs(a.y - b.y) > 2.5 ? b.y - a.y : a.x - b.x));
    let t = '', fim = null, y = null;
    for (const it of ord) {
      const s = it.s.trim();
      if (fim == null) t = s;
      else if (Math.abs(it.y - y) > 2.5 || it.x - fim > 1.5) t += ' ' + s;
      else t += s;
      fim = it.x + it.w; y = it.y;
    }
    return t.replace(/\s+/g, ' ').replace(/\s+([.,;:!?)])/g, '$1').replace(/([(])\s+/g, '$1').trim();
  };
  const NUM = /^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?$/;
  const rolls = its.filter((i) => /^Roll\b/.test(i.s.trim()));
  const tabelas = [];
  for (const roll of rolls) {
    // números da coluna do Roll, de cima pra baixo, em sequência a partir do 1
    const nums = its.filter((i) => i !== roll && i.y < roll.y - 4 && i.x >= roll.x - 8 && i.x <= roll.x + 22 && NUM.test(i.s.trim()))
      .sort((a, b) => b.y - a.y);
    const linhas = [];
    // tabela de Nd6 (lesões críticas 2d6, andares da Arquitetura NET 3d6): "(Nd6)" logo embaixo do Roll, e as linhas
    // começam no N
    const nd = its.map((i) => /^\(?(\d)d(\d+)\)?$/i.exec(i.s.trim()) && Math.abs(i.y - (roll.y - 12)) < 8 && Math.abs(i.x - roll.x) < 20 ? /(\d)d(\d+)/i.exec(i.s) : null).find(Boolean);
    let esperado = nd ? +nd[1] : 1;
    for (const n of nums) {
      const m = NUM.exec(n.s.trim()), de = +m[1], ate = m[2] ? +m[2] : de;
      if (de !== esperado) { if (linhas.length) break; continue; }
      if (linhas.length && linhas[linhas.length - 1].y - n.y > 80) break; // longe demais: é outra coisa
      linhas.push({ de, ate, y: n.y, item: n });
      esperado = ate + 1;
    }
    if (linhas.length < 2) continue;
    // largura: até o próximo "Roll" à direita que comece antes de esta tabela acabar (tabelas lado a lado)
    const fimY = linhas[linhas.length - 1].y - 10;
    const vizinho = rolls.filter((r) => r !== roll && r.x > roll.x + 60 && r.y < roll.y + 80 && r.y > fimY).sort((a, b) => a.x - b.x)[0];
    const esq = roll.x - 12, dirMax = vizinho ? vizinho.x - 6 : Infinity;
    // cabeçalho: o que está na faixa do Roll (até 3 linhas) e acima da 1ª linha numerada
    const topoCab = roll.y + 16, baseCab = Math.max(linhas[0].y + 6, roll.y - 16);
    const cab = its.filter((i) => i !== roll && i.y <= topoCab && i.y >= baseCab && i.x > roll.x + 4 && i.x < dirMax && (!roll.f || i.f === roll.f) && !NUM.test(i.s.trim()) && !/▶|◀/.test(i.s));
    const restoRoll = roll.s.trim().replace(/^Roll\b\s*/, '');
    // colunas: pedaços do cabeçalho que se sobrepõem na horizontal são da mesma coluna
    const cols = [];
    const grupos = cab.slice().sort((a, b) => a.x - b.x);
    for (const it of grupos) {
      const c = cols.find((k) => it.x < k.fim + 4 && it.x + it.w > k.ini - 4);
      if (c) { c.itens.push(it); c.ini = Math.min(c.ini, it.x); c.fim = Math.max(c.fim, it.x + it.w); }
      else cols.push({ ini: it.x, fim: it.x + it.w, itens: [it] });
    }
    if (restoRoll) cols.unshift({ ini: roll.x + 20, fim: roll.x + roll.w, itens: [{ ...roll, s: restoRoll }] });
    if (!cols.length) continue;
    const dirCab = Math.max(...cols.map((c) => c.fim));
    const dir = Math.min(dirMax, dirCab + 38); // começo máximo de um pedaço que ainda é da tabela
    for (const c of cols) c.meio = (c.ini + c.fim) / 2;
    const colDe = (it) => { const m = it.x + it.w / 2; let k = 0, d = Infinity; cols.forEach((c, j) => { const dd = Math.abs(c.meio - m); if (dd < d) { d = dd; k = j; } }); return k; };
    // faixa de cada linha
    const passo = linhas.length > 1 ? (linhas[0].y - linhas[1].y) : 14;
    const baseCabReal = cab.length ? Math.min(...cab.map((i) => i.y)) : roll.y;
    const numeros = new Set(linhas.map((l) => l.item));
    const corpo = its.filter((i) => !numeros.has(i) && !cab.includes(i) && i !== roll && i.x >= esq && i.x < dir && !/▶|◀/.test(i.s));
    const saida = linhas.map((l, k) => {
      const cima = k === 0 ? Math.min(baseCabReal - 2, l.y + passo / 2 + 6) : (linhas[k - 1].y + l.y) / 2;
      const baixo = k === linhas.length - 1 ? l.y - Math.max(passo, 12) / 2 - 8 : (l.y + linhas[k + 1].y) / 2;
      const meus = corpo.filter((i) => i.y < cima && i.y >= baixo);
      const porCol = cols.map(() => []);
      for (const it of meus) porCol[colDe(it)].push(it);
      return { de: l.de, ate: l.ate, cols: porCol.map(juntar) };
    });
    // a última linha não pode engolir um parágrafo que vem depois: corta no 1º buraco grande
    // título: o "▶ … ◀" mais perto acima, na mesma faixa horizontal
    const setas = its.filter((i) => /▶/.test(i.s) && i.y > roll.y && i.y - roll.y < 200 && i.x < (vizinho ? vizinho.x : Infinity) && i.x + 220 > esq);
    const seta = setas.sort((a, b) => a.y - b.y)[0];
    let titulo = '';
    if (seta) titulo = juntar(its.filter((i) => Math.abs(i.y - seta.y) < 3 && i.x >= seta.x - 2 && i.x < Math.min(seta.x + 420, dirMax) && !/Role\s/i.test(i.s) && !/▶|◀/.test(i.s.trim())))
      .replace(/[▶◀]/g, '').trim();
    // dado: "Role 1dN" mais perto acima
    const roles = its.filter((i) => /Role\s+1?d\d+/i.test(i.s) && i.y > roll.y && i.y - roll.y < 90 && i.x < (vizinho ? vizinho.x : Infinity) && i.x + i.w > esq - 40);
    const role = roles.sort((a, b) => a.y - b.y)[0];
    const ult = linhas[linhas.length - 1];
    const dado = role ? +/Role\s+1?d(\d+)/i.exec(role.s)[1] : ult.ate;
    tabelas.push({ titulo, dado, ...(nd ? { rolagem: `${nd[1]}d${nd[2]}` } : {}), colunas: cols.map((c) => juntar(c.itens)), linhas: saida, y: roll.y, x: roll.x });
  }
  return tabelas.sort((a, b) => (Math.abs(a.y - b.y) > 60 ? b.y - a.y : a.x - b.x)).map(({ y, x, ...t }) => t);
}

/* Tabela "por Papel" (livro: perícias, armas, equipamento e cyberware de cada Papel): uma linha de cabeçalho com os
   nomes das opções (os Papéis), lado a lado, e embaixo de cada um a lista dele. nomes: os nomes das opções (de uma
   escolha), pra achar o cabeçalho (o livro às vezes escreve diferente: "Media"/"Mídia", "Nomad"/"Nômade").
   Devolve { 'nome da opção': { itens: [texto], niveis: [{ nome, nivel }], perda: { hum, emp } | null } }.
   - colunas: os nomes do cabeçalho; cada coluna vai até o meio com a vizinha
   - logo embaixo do cabeçalho, o que se repete em quase toda coluna ("Equipamento", "Habilidade Lvl") sai
   - niveis: quando a coluna tem números à direita, cada número é uma linha (perícia e nível)
   - itens: linha que quebra (vão pequeno, começa com "(", "ou" ou minúscula, ou a de cima acaba em "ou", "de"…)
     continua o item de cima; um vão grande na coluna acaba a tabela
   - "9 Humanidade Perdida (-1 EMP)" vira perda
   seguir(item, linha): o sistema pode dizer quando a linha de baixo ainda é o mesmo item (o livro quebra linhas de um
   jeito que só sabendo do que se trata: "Armadura Corporal" / "Blindagem Leve (SP11)") */
function gradeDaPagina(itens, nomes, seguir) {
  let its = itens.filter((i) => i.s && i.s.trim()).map((i) => ({ s: i.s, x: i.x, y: i.y, w: i.w || 0 }));
  const norm = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const dist = (a, b) => {
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  };
  const alvo = nomes.map((n) => [n, norm(n)]).filter(([, k]) => k.length >= 3);
  const qual = (t) => { const k = norm(t); if (k.length < 3) return null; const c = alvo.find(([, a]) => a === k) || alvo.find(([, a]) => dist(a, k) <= (a.length > 5 ? 2 : 1)); return c ? c[0] : null; };
  // junta os pedaços de uma linha (o PDF corta palavras: "Concentra" + "ção"; "ou" é sempre palavra)
  const juntar = (lista) => {
    const ord = lista.slice().sort((a, b) => a.x - b.x);
    let t = '', fim = null, ant = '';
    for (const it of ord) {
      const s = it.s.trim();
      const gap = fim == null ? 0 : it.x - fim, letra = /^[a-zà-ú]$/.test(s) && gap < 5; // "Agent" + "e"
      t = fim == null ? s : ((gap > 1.5 && !letra) || /^ou$/i.test(s) || /^ou$/i.test(ant) ? `${t} ${s}` : t + s);
      fim = it.x + it.w; ant = s;
    }
    return t.replace(/\s+/g, ' ').replace(/\s+([.,;:!?)])/g, '$1').replace(/([(])\s+/g, '$1').trim();
  };
  const linhasDe = (lista) => {
    const ord = lista.slice().sort((a, b) => b.y - a.y), out = [];
    for (const it of ord) { const l = out[out.length - 1]; if (l && Math.abs(l.y - it.y) <= 3) l.its.push(it); else out.push({ y: it.y, its: [it] }); }
    return out.map((l) => ({ y: l.y, its: l.its, x: Math.min(...l.its.map((i) => i.x)), s: juntar(l.its) }));
  };
  // linhas de cabeçalho: 3 ou mais nomes na mesma altura
  const cand = its.map((i) => ({ ...i, op: qual(i.s) })).filter((i) => i.op);
  const cabs = [];
  for (const c of cand.sort((a, b) => b.y - a.y)) {
    const r = cabs.find((x) => Math.abs(x.y - c.y) <= 3);
    if (r) { if (!r.cols.some((k) => k.op === c.op)) r.cols.push(c); } else cabs.push({ y: c.y, cols: [c] });
  }
  const linhasCab = cabs.filter((r) => r.cols.length >= 3);
  const out = {};
  linhasCab.forEach((cab, ci) => {
    const cols = cab.cols.sort((a, b) => a.x - b.x).map((c) => ({ ...c, meio: c.x + c.w / 2 }));
    const larg = cols.length > 1 ? (cols[cols.length - 1].meio - cols[0].meio) / (cols.length - 1) : 160;
    let baixo = ci + 1 < linhasCab.length ? linhasCab[ci + 1].y + 8 : -Infinity;
    let doCorpo = its.filter((i) => i.y < cab.y - 2 && i.y > baixo);
    // um pedaço só que atravessa colunas: se é o mesmo texto repetido (um por coluna), divide; senão é parágrafo e a
    // tabela acaba ali
    const novos = [];
    for (const it of doCorpo) {
      if (it.w < larg * 1.4) continue;
      const cs = cols.filter((c) => c.meio > it.x && c.meio < it.x + it.w), k = cs.length, t = it.s.trim();
      const u = k > 1 ? t.slice(0, Math.round((t.length - (k - 1)) / k)) : '';
      if (k > 1 && u && Array(k).fill(u).join(' ') === t) { it.dividido = true; cs.forEach((c) => novos.push({ s: u, x: c.meio - 20, y: it.y, w: 40 })); }
    }
    const paragrafo = linhasDe(doCorpo.filter((i) => !i.dividido && cab.y - i.y >= 34)).find((l) => {
      const ord = l.its.slice().sort((a, b) => a.x - b.x);
      let ini = ord[0].x, fim = ord[0].x + ord[0].w;
      for (const it of ord.slice(1)) { if (it.x - fim > 6) { if (fim - ini > larg * 1.6) return true; ini = it.x; } fim = Math.max(fim, it.x + it.w); }
      return fim - ini > larg * 1.6;
    });
    if (paragrafo) baixo = Math.max(baixo, paragrafo.y + 2);
    doCorpo = doCorpo.filter((i) => !i.dividido && i.y > baixo).concat(novos);
    const corpoDe = (k) => {
      const ini = k ? (cols[k - 1].meio + cols[k].meio) / 2 : cols[k].meio - larg / 2;
      const fim = k + 1 < cols.length ? (cols[k].meio + cols[k + 1].meio) / 2 : cols[k].meio + larg / 2;
      return doCorpo.filter((i) => i.x + i.w / 2 >= ini && i.x + i.w / 2 < fim);
    };
    const corpos = cols.map((c, k) => linhasDe(corpoDe(k)));
    // o subtítulo que se repete logo embaixo do cabeçalho (só a primeira linha da coluna)
    const sub = (l) => l.slice(0, 1).filter((x) => cab.y - x.y < 34);
    const conta = {};
    corpos.forEach((ls) => new Set(sub(ls).flatMap((x) => [norm(x.s), ...x.its.map((i) => norm(i.s))])).forEach((k) => { conta[k] = (conta[k] || 0) + 1; }));
    const repete = (t) => (conta[norm(t)] || 0) >= Math.min(3, cols.length);
    cols.forEach((c, k) => {
      let ls = corpos[k].filter((x, j) => !(j === 0 && cab.y - x.y < 34 && (repete(x.s) || x.its.every((i) => repete(i.s)))));
      const r = out[c.op] = out[c.op] || { itens: [], niveis: [], perda: null };
      // perda de Humanidade (cyberware): sai antes de procurar o fim da tabela
      const tudo = ls.map((l) => l.s).join(' '), pm = /(\d+)\s*Humanidade\s*Perdida\s*\(\s*[-–]\s*(\d+)\s*EMP\s*\)/i.exec(tudo);
      if (pm) { r.perda = { hum: +pm[1], emp: +pm[2] }; ls = ls.filter((l) => !/Humanidade|Perdida/i.test(l.s)); }
      // um vão grande acaba a tabela da coluna
      const ate = [];
      for (const l of ls) { if (ate.length && ate[ate.length - 1].y - l.y > 36) break; ate.push(l); }
      ls = ate;
      // níveis: números sozinhos na direita da coluna
      const nums = ls.flatMap((l) => l.its).filter((i) => /^\d{1,2}$/.test(i.s.trim()) && i.x > c.meio - 10).sort((a, b) => b.y - a.y);
      if (nums.length >= 3) {
        const resto = ls.flatMap((l) => l.its).filter((i) => !nums.includes(i));
        nums.forEach((n, j) => {
          const cima = j ? (nums[j - 1].y + n.y) / 2 : n.y + 14, bx = j + 1 < nums.length ? (n.y + nums[j + 1].y) / 2 : n.y - 14;
          const nome = linhasDe(resto.filter((i) => i.y < cima && i.y >= bx)).map((l) => l.s).join(' ').replace(/\s+/g, ' ').trim();
          if (nome) r.niveis.push({ nome, nivel: +n.s.trim() });
        });
        return;
      }
      // itens: a linha de baixo continua o item quando começa com "(", "ou", minúscula ou "x2", quando a de cima acaba
      // em "ou", "de", vírgula…, ou quando está bem mais perto que o normal da coluna (e não começa com "Rótulo:")
      const vaos = ls.slice(1).map((l, j) => ls[j].y - l.y).sort((a, b) => a - b), normal = vaos.length ? vaos[Math.floor(vaos.length / 2)] : 14;
      let atual = null, yAnt = null;
      for (const l of ls) {
        let continua = false;
        if (atual) {
          if (/^[A-ZÀ-Ú][^:]{0,24}:\s/.test(l.s)) continua = false;
          else if (/^(\(|ou\b|&|x\d|[a-zà-ú])/.test(l.s) || /(\bou|\bde|\bda|\bdo|\bdas|\bdos|\bcom|[\/&,:-])$/i.test(atual)) continua = true;
          else if (seguir && seguir(atual, l.s)) continua = true;
          else continua = yAnt - l.y < normal * 0.75;
        }
        if (continua) atual = `${atual} ${l.s}`; else { if (atual) r.itens.push(atual); atual = l.s; }
        yAnt = l.y;
      }
      if (atual) r.itens.push(atual);
      r.itens = r.itens.map((t) => t.replace(/\s+/g, ' ').replace(/\s+([,.)])/g, '$1').trim());
    });
  });
  return out;
}
