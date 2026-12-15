/* Geradores do mestre (Comunidade › Ferramentas › Geradores): o que é do Cyberpunk RED. Diz onde estão no Livro Básico
   as fichas prontas de inimigos, as tabelas de encontro e as da Arquitetura NET, e como um inimigo do livro vira ficha.
   Nada do livro vem no site: tudo sai do PDF do mestre na hora (scripts/geradores/ler.js e criacao/pdf.js). As fichas
   prontas do livro estão em inglês (perícias, armas, cyberware): o nome de cada perícia leva ao campo dela na ficha. */
(function () {
  if (!SISTEMAS.cpr) return;
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  // [nome no livro, campo da ficha, atributo da perícia]; "sub": perícia com nome (língua, especialista local…), vai
  // pro 1º espaço livre e o que está entre parênteses vira o nome
  const PERICIAS = [
    [/^concentration|^concentra/, 'NVL 1 ATENÇÃO', 'FVO'], [/^conceal|^ocultar|^esconder/, 'NVL 2 ATENÇÃO', 'INT'], [/^lip ?reading|^leitura labial/, 'NVL 3 ATENÇÃO', 'INT'],
    [/^perception|^percep[cç][aã]o$/, 'NVL 4 ATENÇÃO', 'INT'], [/^tracking|^rastrear/, 'NVL 5 ATENÇÃO', 'INT'],
    [/^athletics|^atletismo/, 'NVL 6 CORPORAIS', 'DES'], [/^contortion|^contorcion/, 'NVL 7 CORPORAIS', 'DES'], [/^danc/, 'NVL 8 CORPORAIS', 'DES'],
    [/^endurance|^resist[eê]ncia$/, 'NVL 9 CORPORAIS', 'FVO'], [/^resist/, 'NVL 10 CORPORAIS', 'FVO'], [/^stealth|^furtiv/, 'NVL 11 CORPORAIS', 'DES'],
    [/^drive|^dirigir/, 'NVL 12 CONDUÇÃO', 'REF'], [/^pilot air|^pilotar.*a[eé]re/, 'NVL 13 CONDUÇÃO', 'REF'], [/^pilot sea|^pilotar.*mar/, 'NVL 14 CONDUÇÃO', 'REF'], [/^riding|^montar|^cavalgar/, 'NVL 15 CONDUÇÃO', 'REF'],
    [/^accounting|^contabil/, 'NVL 16 EDUCAÇÃO A', 'INT'], [/^animal|com animais/, 'NVL 17 EDUCAÇÃO A', 'INT'], [/^bureaucracy|^burocracia/, 'NVL 18 EDUCAÇÃO A', 'INT'],
    [/^business|^neg[oó]cios/, 'NVL 19 EDUCAÇÃO A', 'INT'], [/^composition|^composi/, 'NVL 20 EDUCAÇÃO A', 'INT'], [/^criminolog/, 'NVL 21 EDUCAÇÃO A', 'INT'],
    [/^cryptograph|^criptograf/, 'NVL 22 EDUCAÇÃO A', 'INT'], [/^deduc/, 'NVL 23 EDUCAÇÃO A', 'INT'], [/^education|^educa[cç][aã]o/, 'NVL 24 EDUCAÇÃO A', 'INT'],
    [/^gambl|^apostar|^jogos de azar/, 'NVL 25 EDUCAÇÃO A', 'INT'],
    [/^(language|linguagem|idioma).*(street|rua)/, 'NVL SUB IDIOMA DAS RUAS', 'INT'], [/^(language|linguagem|idioma)/, 'IDIOMA', 'INT', 'sub'],
    [/^library|^pesquisa (em )?bibliotec/, 'NVL 29 EDUCAÇÃO B', 'INT'], [/^(local expert|especialista local).*(your home|sua casa)/, 'NVL SUB SUA CASA', 'INT'],
    [/^(local expert|especialista local)/, 'ESPECIALISTA LOCAL', 'INT', 'sub'], [/^scien|^ci[eê]ncia/, 'CIÊNCIA', 'INT', 'sub'],
    [/^tactics|^t[aá]tica/, 'NVL 35 EDUCAÇÃO B', 'INT'], [/^wilderness|^sobreviv/, 'NVL 36 EDUCAÇÃO B', 'INT'],
    [/^brawling|^briga/, 'NVL 37 LUTA', 'DES'], [/^evasion|^evas[aã]o/, 'NVL 38 LUTA', 'DES'], [/^martial|^artes marciais/, 'NVL 39 LUTA', 'DES'], [/^melee|^armas? brancas?|^arma corpo/, 'NVL 40 LUTA', 'DES'],
    [/^acting|^atua[cç]/, 'NVL 41 PERFORMANCE', 'COOL'], [/^play instrument|^tocar instrumento/, 'INSTRUMENTO', 'TEC', 'sub'],
    [/^archery|^arco/, 'NVL 44 ARMAS A', 'REF'], [/^autofire|^disparo autom|^autom[aá]tic/, 'NVL 45 ARMAS A', 'REF'], [/^handgun|^armas? de uma m[aã]o|^armas? curtas?/, 'NVL 46 ARMAS A', 'REF'],
    [/^heavy weapon|^armas? pesadas?/, 'NVL 47 ARMAS B', 'REF'], [/^shoulder|^armas? de ombro|^fuzil/, 'NVL 48 ARMAS B', 'REF'],
    [/^brib|^subornar|^suborno/, 'NVL 49 SOCIAIS', 'COOL'], [/^conversation|^conversa/, 'NVL 50 SOCIAIS', 'EMP'], [/^human perception|^percep[cç][aã]o humana/, 'NVL 51 SOCIAIS', 'EMP'],
    [/^interrogat/, 'NVL 52 SOCIAIS', 'COOL'], [/^persuas/, 'NVL 53 SOCIAIS', 'COOL'], [/^personal grooming|^cuidados pessoais|^higiene/, 'NVL 54 SOCIAIS', 'COOL'],
    [/^streetwise|^malandragem/, 'NVL 55 SOCIAIS', 'COOL'], [/^trading|^negocia[cç]/, 'NVL 56 SOCIAIS', 'COOL'], [/^wardrobe|guarda roupa|roupa e estilo/, 'NVL 57 SOCIAIS', 'COOL'],
    [/^air vehicle|^tecnologia de ve[ií]culos? a[eé]re/, 'NVL 58 TÉCNICAS', 'TEC'], [/^basic tech|^tecnologia b[aá]sica/, 'NVL 59 TÉCNICAS', 'TEC'], [/^cybertech|^c[iy]bertec/, 'NVL 60 TÉCNICAS', 'TEC'],
    [/^demoli/, 'NVL 61 TÉCNICAS', 'TEC'], [/^electronic|^tecnologia el[eé]tr|^eletr[oô]nic/, 'NVL 62 TÉCNICAS', 'TEC'], [/^first aid|^primeiros socorros/, 'NVL 63 TÉCNICAS', 'TEC'],
    [/^forgery|^falsifica/, 'NVL 64 TÉCNICAS', 'TEC'], [/^land vehicle|^tecnologia de ve[ií]culos? terrestre/, 'NVL 65 TÉCNICAS', 'TEC'], [/^paint|^pintar|^desenh/, 'NVL 66 TÉCNICAS', 'TEC'],
    [/^paramedic|^param[eé]dic/, 'NVL 67 TÉCNICAS', 'TEC'], [/^photo|^fotograf/, 'NVL 68 TÉCNICAS', 'TEC'], [/^pick ?lock|^arrombar|^arrombamento/, 'NVL 69 TÉCNICAS', 'TEC'],
    [/^pick ?pocket|^furtar|^furto|^bater carteira/, 'NVL 70 TÉCNICAS', 'TEC'], [/^sea vehicle|^tecnologia de ve[ií]culos? mar/, 'NVL 71 TÉCNICAS', 'TEC'], [/^weapons? ?tech|^tecnologia de armas/, 'NVL 72 TÉCNICAS', 'TEC'],
  ];
  // a primeira "perícia" das fichas de tenente pra cima é a habilidade do Papel
  const HABILIDADES = [
    [/^interface/, 'Netrunner', 'Interface'], [/^combat awareness|^consci[eê]ncia de combate/, 'Solo', 'Consciência de Combate'],
    [/^moto|^fam[ií]lia/, 'Nômade', 'Moto'], [/^charismatic|^impacto carism/, 'Rockerboy', 'Impacto Carismático'], [/^backup|^refor[cç]o/, 'Policial', 'Reforço'],
    [/^teamwork|^trabalho em equipe/, 'Executivo', 'Trabalho em Equipe'], [/^maker|^inventor|^fabricar/, 'Techie', 'Inventor'], [/^medicine|^medicina/, 'Medtech', 'Medicina'],
    [/^credibility|^credibilidade/, 'Mídia', 'Credibilidade'], [/^operator|^opera(dor|[cç][aã]o)/, 'Fixer', 'Operador'],
  ];
  // onde cada cyberware cai na ficha (o resto do "Cyberware & Special Equipment" é equipamento)
  const CYBER = [
    [/neural link|link neural|interface plug|plugs? de interface|chipware|kerenzikov|sandevistan|pain editor|tactile boost/i, 'EQUIPAMENTO NEURAL', 5, 'CAIXA DE SELEÇÃO EQUIPAMENTO NEURAL'],
    [/cyberaudio|ciber[aá]udio|amplified hearing|level damp|internal agent|homing tracer|voice stress|bug detector|radar detector/i, 'CIBERÁUDIO', 3, 'CAIXA DE SELEÇÃO CIBERÁUDIO'],
    [/cybereye|ciberolho|ciber[oó]ptic|targeting scope|tele ?optic|micro ?optic|low.?light|anti.?dazzle|image enhance/i, 'CIBERÓPTICO DIREITO', 3, 'CAIXA DE SELEÇÃO CIBERÓPTICO DIREITO'],
    [/cyberarm|ciberbra[cç]o|wolvers|rippers|scratchers|big knucks|popup|tool hand|grapple hand|superchrome/i, 'CIBERBRAÇO DIREITO', 4, 'CAIXA DE SELEÇÃO CIBERBRAÇO DIREITO'],
    [/cyberleg|ciberperna|jump booster|talon foot|grip foot/i, 'CIBERPERNA DIREITA', 3, 'CAIXA DE SELEÇÃO CIBERPERNA DIREITA'],
    [/subdermal armor|armadura subd|skin ?weave|body plating|hidden holster|subdermal pocket/i, 'CYBERWARE EXTERNO', 7],
    [/techhair|light tattoo|chemskin|biomonitor|skinwatch|shift tacts|cibermoda/i, 'CIBERMODA', 7],
    [/cybersnake|nasal filter|toxin binder|grafted muscle|bone lace|gills|independent air|vampyres|enhanced antibod|contraceptive|sonar|cyberware interno/i, 'CYBERWARE INTERNO', 7],
  ];
  const NIVEIS = {
    mook: { nome: 'Capangas', um: 'Capanga', porPlayer: 1 },
    tenente: { nome: 'Tenentes', um: 'Tenente', porPlayer: 1 / 2 },
    minichefe: { nome: 'Minichefes', um: 'Minichefe', porPlayer: 1 / 3 },
    chefe: { nome: 'Chefe', um: 'Chefe', total: 1 },
  };
  // separa por vírgula sem quebrar o que está entre parênteses: "Cyberarm x2 (Popup SMG, Wolvers), Cybersnake"
  function itensDe(t) {
    const out = []; let nivel = 0, atual = '';
    for (const c of String(t || '')) {
      if (c === '(') nivel++; else if (c === ')') nivel = Math.max(0, nivel - 1);
      if (c === ',' && !nivel) { if (atual.trim()) out.push(atual.trim()); atual = ''; } else atual += c;
    }
    if (atual.trim()) out.push(atual.trim());
    return out;
  }
  const titulo = (t) => String(t || '').replace(/\s+/g, ' ').trim().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase());
  const NATIVO = { native: 'Nativa', nativa: 'Nativa', nativo: 'Nativa' };
  // a perícia do livro → { campo, atr, nome? } (nome: o que vai no campo do nome, nas perícias com nome)
  function pericia(nomeLivro) {
    const n = norm(nomeLivro), dentro = (/\(([^)]*)\)/.exec(nomeLivro) || [])[1] || '';
    const p = PERICIAS.find(([re]) => re.test(n));
    if (p) return { campo: p[1], atr: p[2], sub: !!p[3], nome: NATIVO[norm(dentro)] || dentro.trim() };
    const cr = SISTEMAS.cpr.criacao && SISTEMAS.cpr.criacao.porOpcao;
    const campo = cr && cr.pericia ? cr.pericia(nomeLivro) : null;
    const achado = campo && PERICIAS.find((x) => x[1] === campo);
    return achado ? { campo, atr: achado[2] } : null;
  }
  // um inimigo do livro (npcsDasPaginas) → os dados de uma ficha
  function ficha(npc, nomeFicha) {
    const s = npc.stats || {}, d = {};
    const v = (x) => (x == null ? '' : String(x));
    Object.assign(d, { NOME: nomeFicha || titulo(npc.nome), INT: v(s.INT), REF: v(s.REF), DES: v(s.DES), TEC: v(s.TEC), COOL: v(s.COOL), FVO: v(s.FVO),
      SOR: v(s.SOR), 'SOR TOTAL': v(s.SOR), MOV: v(s.MOV), TCO: v(s.TCO), EMP: v(s.EMP), 'EMP TOTAL': v(s.EMP),
      HUMANIDADE: s.EMP != null ? String(s.EMP * 10) : '', 'HUMANIDADE TOTAL': s.EMP != null ? String(s.EMP * 10) : '',
      'PONTOS DE VIDA': v(npc.hp), 'PONTOS DE VIDA 1': v(npc.hp), 'GRAVEMENTE FERIDO': v(npc.ferido), 'RESISTÊNCIA A MORTE': v(npc.morte) });
    // armadura: o livro dá uma só pra cabeça e corpo
    const a = npc.armadura || {}, pen = npc.penalidade ? `-${npc.penalidade}` : '';
    let na = 0;
    if (a.corpo != null) { na++; Object.assign(d, { [`ARMADURA ${na}`]: `Corpo — ${a.tipo || 'armadura'}`, [`PB ${na}`]: String(a.corpo), [`PENALIDADE ${na}`]: pen }); }
    if (a.cabeca != null) { na++; Object.assign(d, { [`ARMADURA ${na}`]: `Cabeça — ${a.tipo || 'armadura'}`, [`PB ${na}`]: String(a.cabeca), [`PENALIDADE ${na}`]: pen }); }
    (npc.armas || []).slice(0, 6).forEach(([nome, dano], i) => { d[`ARMA ${i + 1}`] = nome; d[`DANO ${i + 1}`] = dano; });
    // perícias: o livro dá a base (atributo + nível); a ficha guarda o nível
    const subs = {}, fora = [];
    for (const [nome, base] of npc.pericias || []) {
      const hab = HABILIDADES.find(([re]) => re.test(norm(nome)));
      if (hab) { Object.assign(d, { PAPEL: hab[1], 'HABILIDADE DO PAPEL': hab[2], NIVEL: String(base) }); continue; }
      const p = pericia(nome);
      if (!p) { fora.push(`${nome} ${base}`); continue; }
      const nivel = String(Math.max(0, base - (s[p.atr] || 0)));
      if (p.sub) {
        const k = (subs[p.campo] = (subs[p.campo] || 0) + 1);
        if (k > 2) { fora.push(`${nome} ${base}`); continue; }
        d[`${p.campo} ${k}`] = p.nome || nome; d[`NVL SUB ${p.campo} ${k}`] = nivel;
      } else d[p.campo] = nivel;
    }
    // cyberware e equipamento
    const conta = {}, equip = [];
    for (const item of itensDe(npc.equipamento)) {
      const c = CYBER.find(([re]) => re.test(item));
      if (!c) { equip.push(item); continue; }
      const k = (conta[c[1]] = (conta[c[1]] || 0) + 1);
      if (k > c[2]) { equip.push(item); continue; }
      d[`${c[1]} ${k}`] = item;
      if (c[3]) d[c[3]] = true;
    }
    equip.slice(0, 19).forEach((e, i) => { d[`EQUIPAMENTO ${i + 1}`] = e; });
    const nivel = NIVEIS[npc.nivel];
    d.NOTAS = [nivel ? nivel.um : '', npc.pag ? `Ficha pronta do livro, pág. ${npc.pag}` : '', npc.programas ? `Programas do cyberdeck: ${npc.programas}` : '',
      fora.length ? `Perícias: ${fora.join(', ')}` : '', equip.length > 19 ? `Equipamento: ${equip.slice(19).join(', ')}` : ''].filter(Boolean).join('\n');
    return d;
  }
  SISTEMAS.cpr.geradores = {
    livro: 'red', // o Livro Básico (o que tem as páginas abaixo); sem ele, o livro escolhido na Criação rápida
    inimigos: { de: 412, ate: 416 }, // fichas prontas de inimigos
    encontros: { de: 417, ate: 425 }, // tabelas de encontro (d100)
    net: { pag: 211 }, // Arquitetura NET: a tabela do lobby (1d6) e a dos outros andares (3d6, uma coluna por dificuldade)
    niveis: NIVEIS,
    ficha,
    itensDe,
  };
})();
