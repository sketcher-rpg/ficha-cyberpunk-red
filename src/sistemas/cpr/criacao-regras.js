/* Criação rápida (scripts/criacao/): o que é do Cyberpunk RED. A ficha não faz sozinha as contas que dependem dos
   atributos; quando uma etapa do mestre mexe num deles, a criação refaz essas contas (a não ser que a própria etapa
   ponha o valor). Os campos COOL, FVO e TCO aparecem na ficha como CAR, VON e BODY.
   modelo: a criação do jeito do livro (os 3 jeitos, Papéis, Lifepath, atributos, perícias, modelo do Papel, compras,
   estilo de vida, com as páginas), a de todo mundo até cada um mudar (e a que vai pra mesa de quem é mestre). As
   roletas e as tabelas por Papel vêm vazias: nada do texto do livro vai no site. Cada uma diz onde está a tabela no
   livro (livro: { pag, tab, col }) e o guia lê do PDF da pessoa na hora; o mestre também pode preencher com "Ler a
   tabela". versao: subir quando o modelo mudar (quem está com o de antes, sem etapas próprias, passa pro novo:
   dados.js).
   porOpcao: como as tabelas "por Papel" do livro (perícias, armas, equipamento, cyberware) caem na ficha. */
(function () {
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\(x\d\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const PERICIAS = () => {
    const m = SISTEMA.criacao && SISTEMA.criacao.modelo, e = m && m.etapas.find((x) => x.id === 'per-pc'), b = e && e.blocos.find((x) => x.tipo === 'pontos');
    return b ? b.itens : [];
  };
  // o livro chama algumas perícias de outro jeito que a ficha (a tradução da ficha é a oficial)
  const OUTRO_NOME = [
    [/^conversa/, 'NVL 50 SOCIAIS'], [/^(linguagem|idioma).*rua/, 'NVL SUB IDIOMA DAS RUAS'], [/^especialista local.*casa/, 'NVL SUB SUA CASA'],
    [/^armas? de uma mao/, 'NVL 46 ARMAS A'], [/^tocar instrumento/, 'NVL SUB INSTRUMENTO 1'], [/guarda roupa|roupa e estilo/, 'NVL 57 SOCIAIS'],
    [/^disparo automatico|^automatica/, 'NVL 45 ARMAS A'], [/^resist\w* (a )?tortura/, 'NVL 10 CORPORAIS'], [/^armas? de ombro/, 'NVL 48 ARMAS B'],
    [/^ta(c)?ticas?$/, 'NVL 35 EDUCAÇÃO B'], [/^(esconder|ocultar).*revelar/, 'NVL 2 ATENÇÃO'], [/^c[iy]bertecnologia/, 'NVL 60 TÉCNICAS'],
    [/^tecnologia ele(c)?tronica|^eletronica/, 'NVL 62 TÉCNICAS'], [/^pesquisa (em )?bibliotec/, 'NVL 29 EDUCAÇÃO B'],
    [/^tecnologia de veiculos? terrestres?/, 'NVL 65 TÉCNICAS'], [/^ciencias?/, 'NVL SUB CIÊNCIA 1'], [/^tecnologia de armas/, 'NVL 72 TÉCNICAS'],
    [/^paramedic/, 'NVL 67 TÉCNICAS'], [/^subornar|^suborno/, 'NVL 49 SOCIAIS'], [/^fotografia/, 'NVL 68 TÉCNICAS'],
    [/com animais/, 'NVL 17 EDUCAÇÃO A'], [/^dirigir veiculos? terrestres?/, 'NVL 12 CONDUÇÃO'], [/^deduc?cao/, 'NVL 23 EDUCAÇÃO A'],
  ];
  function pericia(nome) {
    const n = norm(nome);
    const s = OUTRO_NOME.find(([re]) => re.test(n));
    if (s) return s[1];
    const it = PERICIAS().find((i) => norm(i.nome.replace(/\(.*\)/, '')) === n.replace(/\s+/g, ' '));
    return it ? it.campo : null;
  }
  const custo = (campo) => { const it = PERICIAS().find((i) => i.campo === campo); return (it && it.custo) || 1; };

  // o livro quebra linhas de um jeito que só sabendo do que se trata: "Armadura Corporal" / "Blindagem Leve (SP11)",
  // "Munição Básica de Pistola" / "Muito Pesada x50"
  const NOVO = /^(Armadura|Arma\b|Pistola|Rifle|Espingarda|Gr[ae]nada|Escudo|Muni[cç][aã]o)/i;
  const seguir = (item, linha) => !NOVO.test(linha) && ((/^Muni[cç][aã]o/i.test(item.split(/\sou\s/).pop()) && !/x\d+\s*$/i.test(item))
    || (/^Armadura/i.test(item) && !/SP\s*\d+/i.test(item))
    || /^(Muito|Pesad[ao]|Leve|M[eé]di[ao]|B[aá]sic[ao]|Incendi[aá]ri[ao]|Blindagem|Espelhados|Superior|Inferior|Speedware)\b/.test(linha));

  // onde cada cyberware cai na ficha
  const CYBER = [
    [/link neural|plugs? de interface|sandevistan|kerenzikov|chipware|soquete|processador|braindance/i, 'EQUIPAMENTO NEURAL', 5],
    [/cyber ?audio|ciberaudio|audi[cç][aã]o|gravador de [aá]udio|analisador de estresse|detector de r[aá]dio|scrambler|rastreador/i, 'CIBERÁUDIO', 3],
    [/cyber ?olho|ciberolho|vis[aã]o|lente de aumento|tele[oó]ptic|anti.?ofusc|c[aâ]mera/i, 'CIBERÓPTICO ESQUERDO', 3],
    [/biomonitor|chemskin|tech ?cabelo|tatuagem|lentes de contato|rel[oó]gio subd|cabelo|unhas/i, 'CIBERMODA', 7],
    [/wolvers|ferramenta embutida|bra[cç]o|m[aã]o/i, 'CIBERBRAÇO DIREITO', 4],
    [/coldre|bolso subd|pele|armadura subd/i, 'CYBERWARE EXTERNO', 7],
  ];
  // os itens escolhidos (com o "ou" já resolvido) → campos da ficha
  function itens(destino, lista, perda) {
    const out = [], conta = {};
    const por = (base, max, v, nome) => { const n = (conta[base] = (conta[base] || 0) + 1); if (n <= max) out.push({ campo: `${base} ${n}`, nome, v }); return n; };
    if (destino === 'armas') {
      const armas = [], municoes = [];
      for (const t of lista) {
        if (/^armadura|escudo/i.test(t)) {
          const sp = /\(?\s*SP\s*(\d+)\s*\)?/i.exec(t), nome = t.replace(/\(?\s*SP\s*\d+\s*\)?/i, '').trim();
          const n = por('ARMADURA', 4, nome, 'Armadura');
          if (sp && n <= 4) out.push({ campo: `PB ${n}`, nome: 'PB', v: sp[1] });
        } else if (/^muni[cç][aã]o/i.test(t)) municoes.push(t);
        else if (armas.length < 6) { armas.push(t); por('ARMA', 6, t, 'Arma'); }
      }
      // a munição vai na linha da arma que ela serve (o nome da arma está no nome da munição)
      const usada = new Set(), sobra = [];
      for (const m of municoes) {
        const nm = norm(m), i = armas.findIndex((a, k) => !usada.has(k) && nm.includes(norm(a)));
        const j = i >= 0 ? i : armas.findIndex((a, k) => !usada.has(k) && norm(a).split(' ').some((w) => w.length > 4 && nm.includes(w)));
        if (j >= 0) { usada.add(j); out.push({ campo: `MUNIÇÃO ${j + 1}`, nome: 'Munição', v: m }); } else sobra.push(m);
      }
      if (sobra.length) out.push({ campo: 'MUNIÇÃO', nome: 'Munição', v: sobra.join(' · ') });
    } else if (destino === 'equipamento') {
      for (const t of lista) por('EQUIPAMENTO', 19, t, 'Equipamento');
    } else if (destino === 'cyberware') {
      for (const t of lista) {
        const c = CYBER.find(([re]) => re.test(t)) || [null, 'CYBERWARE INTERNO', 7];
        por(c[1], c[2], t, 'Cyberware');
      }
    } else if (destino === 'pericias') {
      for (const t of lista) { const c = pericia(t); if (c) out.push({ campo: c, nome: t, v: '' }); }
    }
    if (perda && perda.hum) out.push({ campo: '__PERDA_HUM', nome: 'Humanidade perdida', v: String(perda.hum) });
    if (perda && perda.emp) out.push({ campo: '__PERDA_EMP', nome: 'EMP perdida', v: String(perda.emp) });
    return out;
  }

  // v4: o remendo que põe a criação no caminho do livro mexendo só no que mudou: tira as explicações do Lifepath e dos
  // Atributos (as que vieram do modelo), põe os fluxogramas nos Lifepaths dos Papéis (guardando as linhas lidas do PDF),
  // troca as Perícias do Edgerunners, junta "Modelo do Papel" e "Equipamento" no modelo novo e põe o Estilo de Vida.
  // Etapa que o mestre apagou não volta; as próprias dele ficam (no fim).
  const ETAPAS_V3 = ['papel', 'lifepath', 'lp-rockerboy', 'lp-solo', 'lp-netrunner', 'lp-tech', 'lp-medtech', 'lp-mídia', 'lp-exec', 'lp-lawman', 'lp-fixer', 'lp-nômade',
    'atr-pc', 'atr-rockerboy', 'atr-solo', 'atr-netrunner', 'atr-tech', 'atr-medtech', 'atr-mídia', 'atr-exec', 'atr-lawman', 'atr-fixer', 'atr-nômade', 'per-pc', 'per-er', 'modelo-rr', 'equip', 'compras'];
  const TEXTOS_V3 = /^(A história do personagem:|A parte do Lifepath que é só d|Divida os pontos entre os 10 atributos|Gire ou marque uma linha da tabela de atributos)/;
  function remendo4(c) {
    const novo = window.__criacaoDados.limpar(SISTEMA.criacao.modelo);
    const tem = (chave) => { const [eid, bid] = chave.split(':'), e = c.etapas.find((x) => x.id === eid); return !!(e && e.blocos.some((b) => b.id === bid)); };
    const fora = new Set(['modelo-rr', 'equip']);
    const out = [];
    for (const n of novo.etapas) {
      const velha = c.etapas.find((x) => x.id === n.id);
      if (velha) {
        if (TEXTOS_V3.test(velha.texto || '')) velha.texto = '';
        // Lifepath de Papel e Perícias do Edgerunners: os blocos novos (as roletas guardam as linhas que o mestre leu)
        if (/^lp-/.test(n.id) || n.id === 'per-er') {
          velha.blocos = n.blocos.map((b) => { const vb = velha.blocos.find((x) => x.id === b.id && x.tipo === b.tipo); return b.tipo === 'roleta' && vb && vb.linhas.length ? { ...b, linhas: vb.linhas } : b; });
          if (n.id === 'per-er') velha.texto = n.texto;
        }
        out.push(velha);
      } else if (!ETAPAS_V3.includes(n.id) && [...n.conds, ...n.blocos.flatMap((b) => (b.escolha ? [{ bloco: b.escolha }] : []))].every((x) => tem(x.bloco))) out.push(n);
    }
    const proprias = c.etapas.filter((x) => !fora.has(x.id) && !novo.etapas.some((y) => y.id === x.id));
    c.etapas.splice(0, c.etapas.length, ...out, ...proprias);
  }

  registrarCriacao('cpr', {
    // versao 2 trocou a criação inteira (tabelas do livro); as outras são remendos: só o que mudou, sem perder o que o
    // mestre mexeu
    versao: 5,
    troca: 2,
    // de que versão é uma criação guardada (a da mesa não tem marca): com "Equipamento" ou "Modelo do Papel" do jeito
    // antigo e sem o "Modelo do Papel" novo (as listas do Papel, com as escolhas de kit), é da 3; senão, 0 (em dia)
    antiga(c) {
      const ids = new Set(c.etapas.map((e) => e.id));
      return !ids.has('modelo') && (ids.has('equip') || ids.has('modelo-rr')) ? 3 : 0;
    },
    remendos: {
      3: (c) => { // o nome do personagem: "Opcional" no lugar de "Dá pra deixar pra depois"
        const e = c.etapas.find((x) => x.id === 'papel'), b = e && e.blocos.find((x) => x.id === 'nome');
        if (b && b.dica === 'Dá pra deixar pra depois') b.dica = 'Opcional';
      },
      4: remendo4, // o caminho do livro (fluxogramas do Lifepath, perícias e modelo do Papel lidos do PDF, estilo de vida)
      5: (c) => { // a Região cultural antes da Língua de origem (a língua sai das da região), como no livro
        const e = c.etapas.find((x) => x.id === 'lifepath');
        if (!e) return;
        const io = e.blocos.findIndex((b) => b.id === 'origem' && b.tipo === 'roleta'), il = e.blocos.findIndex((b) => b.id === 'lingua' && b.tipo === 'livre');
        if (io > il && il >= 0) e.blocos.splice(il, 0, e.blocos.splice(io, 1)[0]);
        const l = e.blocos.find((b) => b.id === 'lingua' && b.tipo === 'livre');
        if (l && l.nome === 'Língua de origem (da sua região)') l.nome = 'Língua de origem';
      },
    },
    modelo: {{> sistemas/cpr/criacao-modelo.json}},
    porOpcao: { pericia, custo, seguir, itens },
    alfabetica: (campo) => /^NVL /.test(campo), // os níveis de perícia: o guia mostra em ordem alfabética
    depois(o, mexeu, ficha) {
      // a Humanidade que o cyberware do modelo tira (e a EMP que cai junto, como diz a tabela do Papel)
      const perdaH = +o.__PERDA_HUM || 0, perdaE = +o.__PERDA_EMP || 0;
      delete o.__PERDA_HUM; delete o.__PERDA_EMP;
      const ATRS = ['INT', 'REF', 'DES', 'TEC', 'COOL', 'FVO', 'SOR', 'MOV', 'TCO', 'EMP'];
      const f = ficha(), a = Object.fromEntries(ATRS.map((k) => [k, parseInt(o[k] != null ? o[k] : f[k], 10) || 0]));
      const por = (k, v) => { if (!mexeu.has(k)) o[k] = String(v); };
      // armadura trocada por outra: a marca de cabeça ou corpo era da antiga
      for (let n = 1; n <= 4; n++) if (o[`ARMADURA ${n}`] != null && f[`LOCAL ARMADURA ${n}`] && o[`ARMADURA ${n}`] !== f[`ARMADURA ${n}`]) o[`LOCAL ARMADURA ${n}`] = '';
      if (mexeu.has('TCO') || mexeu.has('FVO')) {
        const pv = 10 + 5 * Math.ceil((a.TCO + a.FVO) / 2);
        por('PONTOS DE VIDA', pv); por('PONTOS DE VIDA 1', pv); por('GRAVEMENTE FERIDO', Math.ceil(pv / 2)); por('RESISTÊNCIA A MORTE', a.TCO);
      }
      if (mexeu.has('EMP')) { por('HUMANIDADE', a.EMP * 10); por('HUMANIDADE TOTAL', a.EMP * 10); por('EMP TOTAL', a.EMP); }
      if (mexeu.has('SOR')) por('SOR TOTAL', a.SOR);
      if (perdaH || perdaE) {
        const total = parseInt(o['HUMANIDADE TOTAL'] != null ? o['HUMANIDADE TOTAL'] : f['HUMANIDADE TOTAL'], 10) || a.EMP * 10;
        o.HUMANIDADE = String(Math.max(0, total - perdaH));
        o['EMP TOTAL'] = String(Math.max(0, a.EMP - perdaE));
      }
    },
  });
})();
