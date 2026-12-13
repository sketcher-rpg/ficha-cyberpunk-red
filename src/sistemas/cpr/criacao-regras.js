/* Criação rápida (scripts/criacao/): o que é do Cyberpunk RED. A ficha não faz sozinha as contas que dependem dos
   atributos; quando uma etapa do mestre mexe num deles, a criação refaz essas contas (a não ser que a própria etapa
   ponha o valor). Os campos COOL, FVO e TCO aparecem na ficha como CAR, VON e BODY.
   modelo: a criação do jeito do livro (os 3 jeitos, Papéis, Lifepath, atributos, perícias, compras, com as
   páginas), a de todo mundo até cada um mudar (e a que vai pra mesa de quem é mestre). As roletas vêm
   vazias: nada do texto do livro vai no site. Cada uma diz onde está a tabela no livro (livro: { pag, tab, col }) e o
   guia lê do PDF da pessoa na hora; o mestre também pode preencher com "Ler a tabela". versao: subir quando o modelo
   mudar (quem está com o de antes, sem etapas próprias, passa pro novo: dados.js). */
registrarCriacao('cpr', {
  // versao 2 trocou a criação inteira (tabelas do livro); a 3 é remendo: só o que mudou, sem perder o que o mestre mexeu
  versao: 3,
  troca: 2,
  remendos: {
    3: (c) => { // o nome do personagem: "Opcional" no lugar de "Dá pra deixar pra depois"
      const e = c.etapas.find((x) => x.id === 'papel'), b = e && e.blocos.find((x) => x.id === 'nome');
      if (b && b.dica === 'Dá pra deixar pra depois') b.dica = 'Opcional';
    },
  },
  modelo: {{> sistemas/cpr/criacao-modelo.json}},
  depois(o, mexeu, ficha) {
    const ATRS = ['INT', 'REF', 'DES', 'TEC', 'COOL', 'FVO', 'SOR', 'MOV', 'TCO', 'EMP'];
    if (!ATRS.some((k) => mexeu.has(k))) return;
    const f = ficha(), a = Object.fromEntries(ATRS.map((k) => [k, parseInt(o[k] != null ? o[k] : f[k], 10) || 0]));
    const por = (k, v) => { if (!mexeu.has(k)) o[k] = String(v); };
    if (mexeu.has('TCO') || mexeu.has('FVO')) {
      const pv = 10 + 5 * Math.ceil((a.TCO + a.FVO) / 2);
      por('PONTOS DE VIDA', pv); por('PONTOS DE VIDA 1', pv); por('GRAVEMENTE FERIDO', Math.ceil(pv / 2)); por('RESISTÊNCIA A MORTE', a.TCO);
    }
    if (mexeu.has('EMP')) { por('HUMANIDADE', a.EMP * 10); por('HUMANIDADE TOTAL', a.EMP * 10); por('EMP TOTAL', a.EMP); }
    if (mexeu.has('SOR')) por('SOR TOTAL', a.SOR);
  },
});
