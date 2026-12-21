/* Ficha rápida do mestre (Comunidade › Mestre › Fichas e Combate): o que é do Cyberpunk RED. Tira dos dados da ficha
   completa só o que o mestre usa na hora. A janela é de scripts/comunidade/ficha-rapida.js. Aqui nada é gravado. */
(function () {
  if (!SISTEMAS.cpr) return;
  const n = (x) => { const v = parseInt(x, 10); return isNaN(v) ? null : v; };
  // [campo do nível na ficha, nome curto, atributo]
  const PERICIAS = [
    ['NVL 1 ATENÇÃO', 'Concentração', 'FVO'], ['NVL 2 ATENÇÃO', 'Ocultar objeto', 'INT'], ['NVL 3 ATENÇÃO', 'Leitura labial', 'INT'], ['NVL 4 ATENÇÃO', 'Percepção', 'INT'], ['NVL 5 ATENÇÃO', 'Rastrear', 'INT'],
    ['NVL 6 CORPORAIS', 'Atletismo', 'DES'], ['NVL 7 CORPORAIS', 'Contorcionismo', 'DES'], ['NVL 8 CORPORAIS', 'Dança', 'DES'], ['NVL 9 CORPORAIS', 'Resistência', 'FVO'], ['NVL 10 CORPORAIS', 'Resistir a drogas', 'FVO'], ['NVL 11 CORPORAIS', 'Furtividade', 'DES'],
    ['NVL 12 CONDUÇÃO', 'Dirigir', 'REF'], ['NVL 13 CONDUÇÃO', 'Pilotar (ar)', 'REF'], ['NVL 14 CONDUÇÃO', 'Pilotar (mar)', 'REF'], ['NVL 15 CONDUÇÃO', 'Montar', 'REF'],
    ['NVL 16 EDUCAÇÃO A', 'Contabilidade', 'INT'], ['NVL 17 EDUCAÇÃO A', 'Lidar com animais', 'INT'], ['NVL 18 EDUCAÇÃO A', 'Burocracia', 'INT'], ['NVL 19 EDUCAÇÃO A', 'Negócios', 'INT'], ['NVL 20 EDUCAÇÃO A', 'Composição', 'INT'],
    ['NVL 21 EDUCAÇÃO A', 'Criminologia', 'INT'], ['NVL 22 EDUCAÇÃO A', 'Criptografia', 'INT'], ['NVL 23 EDUCAÇÃO A', 'Dedução', 'INT'], ['NVL 24 EDUCAÇÃO A', 'Educação', 'INT'], ['NVL 25 EDUCAÇÃO A', 'Apostar', 'INT'],
    ['NVL SUB IDIOMA DAS RUAS', 'Idioma das ruas', 'INT'], ['NVL SUB IDIOMA 1', 'Idioma', 'INT', 'IDIOMA 1'], ['NVL SUB IDIOMA 2', 'Idioma', 'INT', 'IDIOMA 2'],
    ['NVL 29 EDUCAÇÃO B', 'Pesquisa', 'INT'], ['NVL SUB SUA CASA', 'Sua casa', 'INT'], ['NVL SUB ESPECIALISTA LOCAL 1', 'Especialista local', 'INT', 'ESPECIALISTA LOCAL 1'], ['NVL SUB ESPECIALISTA LOCAL 2', 'Especialista local', 'INT', 'ESPECIALISTA LOCAL 2'],
    ['NVL SUB CIÊNCIA 1', 'Ciência', 'INT', 'CIÊNCIA 1'], ['NVL SUB CIÊNCIA 2', 'Ciência', 'INT', 'CIÊNCIA 2'], ['NVL 35 EDUCAÇÃO B', 'Tática', 'INT'], ['NVL 36 EDUCAÇÃO B', 'Sobrevivência', 'INT'],
    ['NVL 37 LUTA', 'Briga', 'DES'], ['NVL 38 LUTA', 'Evasão', 'DES'], ['NVL 39 LUTA', 'Artes marciais', 'DES'], ['NVL 40 LUTA', 'Armas brancas', 'DES'],
    ['NVL 41 PERFORMANCE', 'Atuação', 'COOL'], ['NVL SUB INSTRUMENTO 1', 'Instrumento', 'TEC', 'INSTRUMENTO 1'], ['NVL SUB INSTRUMENTO 2', 'Instrumento', 'TEC', 'INSTRUMENTO 2'],
    ['NVL 44 ARMAS A', 'Arco', 'REF'], ['NVL 45 ARMAS A', 'Automática', 'REF'], ['NVL 46 ARMAS A', 'Armas curtas', 'REF'], ['NVL 47 ARMAS B', 'Armas pesadas', 'REF'], ['NVL 48 ARMAS B', 'Armas de ombro', 'REF'],
    ['NVL 49 SOCIAIS', 'Suborno', 'COOL'], ['NVL 50 SOCIAIS', 'Conversação', 'EMP'], ['NVL 51 SOCIAIS', 'Percepção humana', 'EMP'], ['NVL 52 SOCIAIS', 'Interrogatório', 'COOL'], ['NVL 53 SOCIAIS', 'Persuasão', 'COOL'],
    ['NVL 54 SOCIAIS', 'Cuidados pessoais', 'COOL'], ['NVL 55 SOCIAIS', 'Malandragem', 'COOL'], ['NVL 56 SOCIAIS', 'Negociação', 'COOL'], ['NVL 57 SOCIAIS', 'Roupa e estilo', 'COOL'],
    ['NVL 58 TÉCNICAS', 'Téc. aérea', 'TEC'], ['NVL 59 TÉCNICAS', 'Téc. básica', 'TEC'], ['NVL 60 TÉCNICAS', 'Cibertecnologia', 'TEC'], ['NVL 61 TÉCNICAS', 'Demolições', 'TEC'], ['NVL 62 TÉCNICAS', 'Eletrônica', 'TEC'], ['NVL 63 TÉCNICAS', 'Primeiros socorros', 'TEC'],
    ['NVL 64 TÉCNICAS', 'Falsificação', 'TEC'], ['NVL 65 TÉCNICAS', 'Téc. terrestre', 'TEC'], ['NVL 66 TÉCNICAS', 'Pintar e desenhar', 'TEC'], ['NVL 67 TÉCNICAS', 'Paramédico', 'TEC'], ['NVL 68 TÉCNICAS', 'Fotografia', 'TEC'],
    ['NVL 69 TÉCNICAS', 'Arrombamento', 'TEC'], ['NVL 70 TÉCNICAS', 'Furto', 'TEC'], ['NVL 71 TÉCNICAS', 'Téc. marítima', 'TEC'], ['NVL 72 TÉCNICAS', 'Téc. de armas', 'TEC'],
  ];
  // o número que soma na perícia: a EMP usa o valor atual, que cai com a Humanidade (chave "EMP TOTAL", ver ficha.js)
  const ATRIBUTOS = [['INT', 'INT'], ['REF', 'REF'], ['DES', 'DES'], ['TEC', 'TEC'], ['CAR', 'COOL'], ['VON', 'FVO'], ['SOR', 'SOR'], ['MOV', 'MOV'], ['BODY', 'TCO'], ['EMP', 'EMP TOTAL']];
  const atr = (d, k) => n(d[k === 'EMP' ? 'EMP TOTAL' : k]) || 0;
  // com que perícia cada arma ataca, pelo nome (as fichas prontas do livro vêm em inglês). Sem palpite certo, fica sem bônus
  const ARMAS = [
    [/lan[cç]a|granad|grenade|rocket|foguete|launcher|flame|pesad[ao] de apoio|metralhadora pesada/i, 'NVL 47 ARMAS B'],
    [/escopeta|espingarda|shotgun|fuzil|rifle|sniper|carabina/i, 'NVL 48 ARMAS B'],
    [/pistola|revolver|rev[oó]lver|pistol|submetralhadora|smg|handgun/i, 'NVL 46 ARMAS A'],
    [/\barco\b|besta|crossbow|\bbow\b/i, 'NVL 44 ARMAS A'],
    [/faca|l[aâ]mina|espada|katana|machado|taco|cassetete|bast[aã]o|chave|porrete|martelo|garra|melee|knife|sword|blade|baton|rippers|wolvers|scratchers|branca/i, 'NVL 40 LUTA'],
    [/soco|punho|briga|brawl|fist/i, 'NVL 37 LUTA'],
  ];
  const CABECA = /cabe|capacete|elmo|head|helm/i;
  const CYBER = ['EQUIPAMENTO NEURAL', 'CIBERÁUDIO', 'CIBERÓPTICO DIREITO', 'CIBERÓPTICO ESQUERDO', 'CIBERBRAÇO DIREITO', 'CIBERBRAÇO ESQUERDO', 'CIBERPERNA DIREITA', 'CIBERPERNA ESQUERDA', 'CYBERWARE INTERNO', 'CYBERWARE EXTERNO', 'BORGWARE', 'CIBERMODA'];
  const lista = (d, campo, ate) => Array.from({ length: ate }, (_, i) => String(d[`${campo} ${i + 1}`] || '').trim()).filter(Boolean);

  SISTEMAS.cpr.fichaRapida = {
    vida: 'PONTOS DE VIDA', // o campo que os botões de mais e menos mudam
    resumo(d) {
      d = d || {};
      const nivel = (campo) => n(d[campo]);
      const pericias = PERICIAS.map(([campo, nome, a, sub]) => ({ campo, nome: (sub && String(d[sub] || '').trim()) || nome, nivel: nivel(campo) || 0, total: (nivel(campo) || 0) + atr(d, a) }))
        .filter((p) => p.nivel > 0).sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
      const ataques = [1, 2, 3, 4, 5, 6].map((i) => {
        const nome = String(d[`ARMA ${i}`] || '').trim(); if (!nome) return null;
        const campo = (ARMAS.find(([re]) => re.test(nome)) || [])[1], p = campo && PERICIAS.find(([c]) => c === campo);
        return { nome, dano: String(d[`DANO ${i}`] || '').trim(), bonus: p && atr(d, p[2]) ? atr(d, p[2]) + (nivel(campo) || 0) : null };
      }).filter(Boolean);
      const arm = [1, 2, 3, 4].map((i) => ({ nome: String(d[`ARMADURA ${i}`] || ''), pb: n(d[`PB ${i}`]) })).filter((a) => a.pb != null);
      const cab = arm.find((a) => CABECA.test(a.nome)), corpo = arm.find((a) => !CABECA.test(a.nome));
      const pv = n(d['PONTOS DE VIDA']), max = n(d['PONTOS DE VIDA 1']);
      return {
        pv, max, ferido: n(d['GRAVEMENTE FERIDO']) != null ? n(d['GRAVEMENTE FERIDO']) : max != null ? Math.ceil(max / 2) : null,
        caixas: [['PB cabeça', cab && cab.pb], ['PB corpo', corpo && corpo.pb], ['Resist. morte', n(d['RESISTÊNCIA A MORTE'])]],
        atributos: ATRIBUTOS.map(([nome, k]) => [nome, n(d[k])]),
        ataques, pericias,
        extra: [...new Set([...CYBER.flatMap((c) => lista(d, c, 7)), ...lista(d, 'EQUIPAMENTO', 19)])],
      };
    },
  };
})();
