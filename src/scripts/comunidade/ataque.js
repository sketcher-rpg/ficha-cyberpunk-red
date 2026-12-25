  // ----- ataque: o mestre toca nas fichas de quem ataca e de quem recebe (inimigos e aliados, de qualquer lado) -----
  // Um toque no alvo já leva pro dano; "Atacar vários" marca mais de um. No player, o ataque chega pra ele aceitar ou não;
  // em NPC, monstro e ficha de demonstração, que são do mestre, o dano sai na hora.
  const MIRA = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5" stroke="currentColor" stroke-width="2"/></svg>';
  const partesF = (k) => { const i = k.indexOf(':'); return [k.slice(0, i), k.slice(i + 1)]; };
  const nomeF = (k) => (k ? nomeOrdem({ tipo: partesF(k)[0], id: partesF(k)[1] }) : 'Sem ficha');
  const dadosF = (k) => (k && (registroDe(...partesF(k)) || {}).dados) || {};
  const retratoF = (k, cls) => h('span', { class: `${cls} cm-oj-${k ? partesF(k)[0] : 'nada'}`, 'aria-hidden': 'true' }, retratoDe(dadosF(k)) ? h('img', { src: retratoDe(dadosF(k)), alt: '' }) : k ? iniciais(nomeF(k)) : '×');
  // quem ataca, sem o mestre escolher: a ficha aberta (de NPC ou monstro); no combate, quem está na vez
  function atacantePadrao() {
    if (R.id) return R.tipo !== 'player' ? `${R.tipo}:${R.id}` : '';
    const o = ordem(), v = o && o.lista[o.vez];
    return v && registroDe(v.tipo, v.id) ? `${v.tipo}:${v.id}` : '';
  }
  // os dois lugares do alto, iguais nas duas janelas: quem ataca, trocar, quem recebe
  function vagasDano({ de, al, vez, aoDe, aoAl, aoTrocar }) {
    const vaga = (rot, k, txt, on, fn, cls) => h('button', { type: 'button', class: 'cm-vaga ' + cls, 'aria-pressed': on == null ? null : String(on), onclick: fn }, retratoF(k, 'cm-vaga-foto'),
      h('span', { class: 'cm-vaga-txt' }, h('small', { text: rot }), h('b', { text: txt })));
    const troca = h('button', { type: 'button', class: 'cm-vaga-troca', title: 'Trocar os dois', 'aria-label': 'Trocar quem ataca com quem recebe', disabled: !aoTrocar, onclick: aoTrocar }, icone('trocar-conta'));
    return h('div', { class: 'cm-vagas' }, vaga('Quem ataca', de, nomeF(de), vez && vez === 'de', aoDe, 'cm-dano-de'), troca,
      vaga('Quem recebe', al[0] || '', al.length ? al.map(nomeF).join(', ') : 'Escolha', vez && vez === 'al', aoAl, 'cm-dano-alvo'));
  }
  function abrirAtaque(alvoFixo, op = {}) {
    if (alvoFixo) { abrirDano([`player:${alvoFixo}`], atacantePadrao()); return; }
    let de = op.de != null ? op.de : atacantePadrao(), vez = op.vez || 'al', varios = false; const marc = new Set();
    const { aliados, inimigos } = porLado();
    if (!aliados.length && !inimigos.length) { toast('Ataque', 'Nenhuma ficha na mesa ainda.'); return; }
    const o = ordem(), noComb = (x) => !!o && o.lista.some((y) => y.tipo === x.tipo && y.id === x.id);
    const peso = (x) => (noComb(x) ? 0 : 2) + (morta(x.tipo, x.id) ? 1 : 0);
    const chave = (x) => `${x.tipo}:${x.id}`;
    const topo = h('div', { style: 'display:contents' }), area = h('div', { class: 'cm-miras' });
    const seguir = (al) => { m.fechar(); abrirDano(al, de); };
    const alvo = (x) => {
      const k = chave(x), f = registroDe(x.tipo, x.id), d = (f && f.dados) || {}, on = vez === 'de' ? k === de : marc.has(k);
      const b = h('button', { type: 'button', class: 'cm-mira-alvo' + (on ? ' on' : '') + (morta(x.tipo, x.id) ? ' cm-mira-morto' : '') + (naVez(x.tipo, x.id) ? ' cm-vez' : ''), 'aria-pressed': String(on),
        onclick: () => { if (vez === 'de') { de = k; marc.delete(k); vez = 'al'; } else if (!varios) { seguir([k]); return; } else if (marc.has(k)) marc.delete(k); else marc.add(k); pinta(); } },
      retratoF(k, 'cm-mira-foto'),
      h('span', { class: 'cm-mira-txt' }, h('b', { text: tituloFicha(x.tipo, x.id) }),
        h('small', { text: [d[PV] ? `PV ${d[PV]}` : 'PV —', morta(x.tipo, x.id) ? 'morta' : null, noComb(x) ? 'no combate' : null, f ? null : 'ficha ainda não chegou'].filter(Boolean).join(' · ') })));
      const ic = h('span', { class: 'cm-mira-ic' }); ic.innerHTML = MIRA; b.append(ic);
      return b;
    };
    const grupo = (tit, cls, l) => {
      const v = l.filter((x) => (vez === 'de' || chave(x) !== de) && (noComb(x) || !oculta(x.tipo, x.id))).sort((a, b) => peso(a) - peso(b));
      return h('section', { class: 'cm-mira-lado' }, h('div', { class: `cm-faixa cm-faixa-${cls}`, text: `${tit} (${v.length})` }), v.length ? h('div', { class: 'cm-mira' }, v.map(alvo)) : h('div', { class: 'cm-vazio', text: 'Ninguém deste lado.' }));
    };
    const btCont = btn('Continuar', () => { if (!marc.size) { toast('Ataque', 'Toque nas fichas que vão ser atacadas.'); return; } seguir([...marc]); }, 'cm-mini cm-pri');
    const btVarios = btn('Atacar vários', () => { varios = !varios; vez = 'al'; marc.clear(); pinta(); }, 'cm-mini');
    const dica = h('div', { class: 'cm-sub cm-mira-dica' });
    const btSem = btn('Dano sem ficha (queda, explosão…)', () => { de = ''; vez = 'al'; pinta(); }, 'cm-mini');
    function pinta() {
      rc(topo, vagasDano({ de, al: [...marc], vez, aoDe: () => { vez = 'de'; pinta(); }, aoAl: () => { vez = 'al'; pinta(); } }));
      dica.textContent = vez === 'de' ? 'Toque na ficha de quem ataca. Vale qualquer lado.' : varios ? 'Toque em quem vai ser atacado e depois em Continuar.' : 'Toque em quem vai ser atacado. Vale qualquer lado.';
      btVarios.textContent = varios ? 'Atacar um só' : 'Atacar vários'; btCont.hidden = !varios; btCont.textContent = marc.size ? `Continuar (${marc.size})` : 'Continuar';
      btSem.hidden = vez !== 'de'; btVarios.hidden = vez === 'de';
      // o outro lado de quem ataca vem primeiro
      const inim = grupo('Inimigos', 'inimigo', inimigos), ali = grupo('Aliados', 'aliado', aliados);
      rc(area, de && ladoDe(...partesF(de)) === 'aliado' ? [inim, ali] : [ali, inim]);
    }
    const m = modal('Atacar', [topo, dica, area], [btVarios, btSem, h('span', { style: 'flex:1' }), btn('Cancelar', () => m.fechar(), 'cm-mini'), btCont], 'cm-modal-mira');
    pinta();
  }
  // ----- a conta do dano (livro, Combate): o que passa da armadura é dano − PB; na cabeça, o que passa dobra; quando
  // o dano passa da armadura, ela perde 1 de PB. A armadura é uma das 4 linhas de ARMAS E ARMADURA da ficha
  // ("PB 1"…"PB 4"); ataque antigo (sem `local`/`arm`) é o dano direto. Com `meia`
  // (arma branca, artes marciais), a armadura segura só metade do PB, arredondada pra cima; o desgaste segue no PB
  // inteiro. A lesão crítica vai pra LESÕES CRÍTICAS.
  const LESOES = 'LESÕES CRÍTICAS';
  function armadurasDe(dados) {
    return [1, 2, 3, 4].map((n) => ({ campo: `PB ${n}`, nome: String((dados || {})[`ARMADURA ${n}`] || '').trim(), pb: parseInt((dados || {})[`PB ${n}`], 10), ...localDaArmadura(dados, n) }))
      .filter((a) => !isNaN(a.pb));
  }
  function armaduraPadrao(dados, local) {
    const l = armadurasDe(dados); if (!l.length) return '';
    // nenhuma deste lugar: a primeira, menos as que a pessoa marcou como do outro (aí o golpe pega sem armadura)
    return (l.find((a) => a.cabeca === (local === 'cabeca')) || l.find((a) => !a.marcada) || { campo: '' }).campo;
  }
  function contaDano(dados, a, danoN) {
    const dano = Math.max(0, parseInt(danoN == null ? a.dano : danoN, 10) || 0);
    const r = { dano, passa: dano, pv0: parseInt((dados || {})[PV], 10), arm: '', nomeArm: '', meia: false, pbVale: 0, pb0: null, pb1: null, cabeca: a.local === 'cabeca' };
    const pb = a.arm ? parseInt((dados || {})[a.arm], 10) : NaN;
    if (!isNaN(pb)) {
      r.arm = a.arm; r.nomeArm = String(dados[a.arm.replace('PB', 'ARMADURA')] || '').trim();
      r.meia = !!a.meia; r.pbVale = r.meia ? Math.ceil(pb / 2) : pb;
      r.pb0 = pb; r.passa = Math.max(0, dano - r.pbVale); r.pb1 = dano > r.pbVale && pb > 0 ? pb - 1 : pb;
    }
    if (r.cabeca) r.passa *= 2;
    r.pv1 = isNaN(r.pv0) ? null : Math.max(0, r.pv0 - r.passa);
    return r;
  }
  // a ficha depois do dano: PV, PB da armadura e a lesão; devolve também os campos que mudaram
  function fichaComDano(dados, a, r) {
    const d = { ...dados }, mud = [];
    if (r.pv1 != null) { d[PV] = String(r.pv1); mud.push(PV); }
    if (r.arm && r.pb1 !== r.pb0) { d[r.arm] = String(r.pb1); mud.push(r.arm); }
    if (a.lesao) { d[LESOES] = [String(d[LESOES] || '').trim(), a.lesao].filter(Boolean).join('\n'); mud.push(LESOES); }
    return { dados: d, mud };
  }
  function textoConta(r, lesao) {
    const partes = [];
    const sobra = Math.max(0, r.dano - r.pbVale);
    if (r.arm && r.meia) partes.push(`${r.dano} − ${r.pbVale} (metade do PB ${r.pb0}${r.nomeArm ? `, ${r.nomeArm}` : ''}) = ${sobra}`);
    else if (r.arm) partes.push(`${r.dano} − PB ${r.pb0}${r.nomeArm ? ` (${r.nomeArm})` : ''} = ${sobra}`);
    else partes.push(`${r.dano} de dano`);
    if (r.cabeca) partes.push('×2 na cabeça');
    let t = partes.join(' · ') + ` → −${r.passa} PV`;
    if (r.pv1 != null) t += ` (${r.pv0} → ${r.pv1})`;
    if (r.arm && r.pb1 !== r.pb0) t += ` · PB ${r.pb0} → ${r.pb1}`;
    if (lesao) t += ` · Lesão: ${lesao}`;
    return t;
  }
  // o resultado desenhado, igual na janela do mestre e no aviso do player: rolado → o que segurou → final, a vida
  // caindo, a armadura e a lesão. A conta por extenso fica no rótulo, pra leitor de tela (e pros testes)
  const DN_IC = {
    escudo: '<svg viewBox="0 0 18 20" aria-hidden="true"><path d="M9 0l9 3v7c0 5-4 8.500-9 10-5-1.500-9-5-9-10V3z" fill="currentColor"/></svg>',
    lesao: '<svg viewBox="0 0 18 20" aria-hidden="true"><path d="M9 1l9 17H0z" fill="currentColor"/><path d="M8 7h2v5H8zM8 14h2v2H8z" fill="#101014"/></svg>',
    corpo: '<svg viewBox="0 0 28 32" aria-hidden="true"><path d="M9 1h10l8 5v11h-5v14H6V17H1V6z" fill="currentColor"/></svg>',
    cabeca: '<svg viewBox="0 0 28 32" aria-hidden="true"><path d="M7 2h14l5 6v11l-6 5v7H8v-7l-6-5V8zM6 11v4h16v-4z" fill="currentColor" fill-rule="evenodd"/></svg>',
  };
  const comIcone = (el, ic) => { el.insertAdjacentHTML('afterbegin', DN_IC[ic]); return el; };
  function painelDano(dados, a, r, nomeAlvo, comNome) {
    const semPv = r.pv1 == null, partes = 20;
    const max = Math.max(r.pv0 || 0, parseInt((dados || {})[`${PV} 1`], 10) || 0, 1);
    const seg = (v) => (v > 0 ? Math.max(1, Math.round((v / max) * partes)) : 0);
    const fica = semPv ? 0 : seg(r.pv1), tinha = semPv ? 0 : Math.max(seg(r.pv0), fica + (r.pv0 > r.pv1 && fica < partes ? 1 : 0));
    const via = [r.arm ? comIcone(h('em', { text: `−${r.pbVale}` }), 'escudo') : null, r.cabeca ? h('em', { text: '×2' }) : null];
    return h('div', { class: 'cm-dn' + (!semPv && r.pv1 <= 0 ? ' cm-dn-zero' : ''), role: 'group', 'aria-label': `${nomeAlvo ? nomeAlvo + ': ' : ''}${textoConta(r, a.lesao)}${semPv ? ' (PV em branco)' : ''}` },
      comNome ? h('div', { class: 'cm-dn-nome', text: nomeAlvo }) : null,
      h('div', { class: 'cm-at-dano' },
        h('span', { class: 'cm-dn-num' }, h('small', { text: r.cabeca ? 'Na cabeça' : 'Dano' }), h('b', { text: String(r.dano) })),
        h('span', { class: 'cm-dn-via', 'aria-hidden': 'true' }, h('span', null, via), h('i')),
        h('span', { class: 'cm-dn-num cm-at-final' }, h('small', { text: 'Final' }), h('b', { text: String(r.passa) }))),
      h('div', { class: 'cm-dn-vida' },
        h('span', null, h('small', { text: 'Pontos de vida' }), semPv ? h('s', { text: 'em branco na ficha' }) : h('b', null, h('s', { text: `${r.pv0} → ` }), String(r.pv1))),
        semPv ? null : h('div', { class: 'cm-dn-barra', 'aria-hidden': 'true' }, Array.from({ length: partes }, (_, i) => h('i', { class: i < fica ? 'on' : i < tinha ? 'sai' : '' })))),
      r.arm ? comIcone(h('div', { class: 'cm-dn-linha' },
        h('span', null, h('b', { text: r.nomeArm || 'Armadura' }), r.meia ? `Segura ${r.pbVale}, metade do PB ${r.pb0}` : `Segura ${r.pbVale}`),
        h('strong', { text: r.pb1 !== r.pb0 ? `PB ${r.pb0} → ${r.pb1}` : `PB ${r.pb0}` })), 'escudo')
        : comIcone(h('div', { class: 'cm-dn-linha' }, h('span', { text: armadurasDe(dados).length ? 'A armadura não conta neste golpe' : 'Sem armadura' })), 'escudo'),
      a.lesao ? comIcone(h('div', { class: 'cm-dn-linha cm-dn-lesao' }, h('span', null, 'Lesão crítica', h('b', { text: a.lesao }))), 'lesao') : null);
  }
  // as tabelas de lesão crítica do livro (pág. 187 corpo, 188 cabeça), lidas do PDF do mestre, se ele carregou
  const LESAO_PAG = { corpo: 187, cabeca: 188 };
  async function lesoesDoLivro(local) {
    const cr = window.__criacaoRapida;
    if (!cr || !cr.tabelaDoLivro) return [];
    try {
      const t = await cr.tabelaDoLivro(LESAO_PAG[local] || 187, 0);
      return t ? t.linhas.map((l) => ({ n: l.de, nome: String(l.cols[0] || '').trim(), efeito: String(l.cols[1] || '').trim() })).filter((l) => l.nome) : [];
    } catch { return []; }
  }

  // as armas da ficha de quem ataca: tocar rola os dados do dano escrito nela (3d6, 2d6+2…)
  const armasDe = (d) => [1, 2, 3, 4, 5, 6].map((n) => ({ nome: String(d[`ARMA ${n}`] || '').trim(), dano: String(d[`DANO ${n}`] || '').trim(), dados: /(\d+)\s*d\s*(\d+)\s*(?:\+\s*(\d+))?/i.exec(d[`DANO ${n}`] || '') })).filter((a) => a.nome && a.dados);
  function abrirDano(alvos, de = '') {
    const dano = h('input', { class: 'cm-in cm-dano-in', type: 'number', min: '0', max: '999', inputmode: 'numeric', placeholder: '0' });
    const dadosDe = dadosF, nomeCurto = nomeF;
    // onde acertou e a armadura (uma por alvo)
    let local = 'corpo';
    let usa = 'toda'; // da armadura: 'toda', 'metade' ou 'nada'
    const segArm = h('div', { class: 'cm-seg cm-dano-ign', role: 'group', 'aria-label': 'Armadura' });
    const segLocal = h('div', { class: 'cm-seg cm-dano-local', role: 'group', 'aria-label': 'Onde acertou' });
    const armSel = {};
    const armadura = h('div', { class: 'cm-dano-arms' });
    const pintaArmas = () => {
      rc(armadura, usa === 'nada' ? null : alvos.map((u) => {
        const l = armadurasDe(dadosDe(u)), padrao = armaduraPadrao(dadosDe(u), local);
        const sel = armSel[u] = h('select', { class: 'cm-in', 'aria-label': `Armadura de ${nomeCurto(u)}` },
          padrao ? null : h('option', { value: '', text: l.length ? `Sem armadura ${local === 'cabeca' ? 'na cabeça' : 'no corpo'}` : 'Sem armadura na ficha' }),
          l.map((a) => h('option', { value: a.campo, text: `${a.nome || a.campo.replace('PB', 'Armadura')} (PB ${a.pb})` })));
        sel.value = padrao;
        sel.addEventListener('change', () => pintaConta());
        return h('label', { class: 'cm-lbl' }, alvos.length > 1 ? `Armadura de ${nomeCurto(u)}` : 'Qual armadura', sel);
      }));
    };
    const pintaLocal = () => rc(segLocal, [['corpo', 'Corpo'], ['cabeca', 'Cabeça']].map(([k, n]) => h('button', { type: 'button', class: 'cm-seg-b' + (local === k ? ' on' : ''), 'aria-pressed': String(local === k),
      onclick: () => { if (local === k) return; local = k; pintaLocal(); pintaArmas(); pintaConta(); lerLesoes(); } }, comIcone(h('span', { style: 'display:contents' }), k), n)));
    const pintaUsa = () => rc(segArm, [['toda', 'Usar toda'], ['metade', 'Ignorar metade'], ['nada', 'Ignorar toda']].map(([k, n]) => h('button', { type: 'button', class: 'cm-seg-b' + (usa === k ? ' on' : ''), 'aria-pressed': String(usa === k),
      onclick: () => { if (usa === k) return; const some = usa === 'nada' || k === 'nada'; usa = k; pintaUsa(); if (some) pintaArmas(); pintaConta(); } }, n)));
    const ataqueDe = (u) => ({ dano: dano.value, local, arm: usa === 'nada' ? '' : ((armSel[u] && armSel[u].value) || ''), meia: usa === 'metade', lesao: lesaoAtual() });
    // lesão crítica: as linhas da tabela do livro (do local), "Outra coisa" pra escrever, ou nenhuma
    const lesaoSel = h('select', { class: 'cm-in', 'aria-label': 'Lesão crítica' });
    const lesaoOutra = h('input', { class: 'cm-in', maxlength: 120, placeholder: 'Qual lesão', hidden: true, 'aria-label': 'Outra lesão' });
    const lesaoDica = h('div', { class: 'cm-sub' });
    let lesoes = [];
    const lesaoAtual = () => (lesaoSel.value === '+' ? lesaoOutra.value.trim() : lesaoSel.value);
    const pintaLesoes = () => {
      const antes = lesaoSel.value;
      rc(lesaoSel, h('option', { value: '', text: 'Nenhuma' }), lesoes.map((l) => h('option', { value: l.nome, text: `${l.n} · ${l.nome}` })), h('option', { value: '+', text: 'Outra coisa…' }));
      lesaoSel.value = [...lesaoSel.options].some((o) => o.value === antes) ? antes : '';
      lesaoOutra.hidden = lesaoSel.value !== '+';
      const l = lesoes.find((x) => x.nome === lesaoSel.value);
      lesaoDica.textContent = l ? l.efeito : (lesoes.length ? '' : 'Pra escolher da tabela do livro, carregue o PDF do livro em Livros.');
    };
    lesaoSel.addEventListener('change', () => { pintaLesoes(); pintaConta(); if (lesaoSel.value === '+') lesaoOutra.focus(); });
    lesaoOutra.addEventListener('input', () => pintaConta());
    const sorteia = btn('2d6', () => {
      if (!lesoes.length) return;
      const n = 2 + Math.floor(Math.random() * 6) + Math.floor(Math.random() * 6);
      const l = lesoes.find((x) => x.n === n) || lesoes[0];
      lesaoSel.value = l.nome; pintaLesoes(); pintaConta();
    }, 'cm-mini');
    sorteia.title = 'Sortear na tabela (2d6)';
    let lendo = 0;
    const lerLesoes = async () => {
      const eu = ++lendo;
      const l = await lesoesDoLivro(local);
      if (eu !== lendo) return;
      lesoes = l; sorteia.hidden = !l.length; pintaLesoes();
    };
    let enviando = false;
    const enviar = async () => {
      const n = parseInt(dano.value, 10);
      if (!(n >= 0)) { dano.focus(); return; }
      const quem = de ? tituloFicha(...partesF(de)) : 'Mestre', deTipo = de ? partesF(de)[0] : 'mestre';
      const players = alvos.filter((k) => partesF(k)[0] === 'player'), doMestre = alvos.filter((k) => !players.includes(k));
      const base = (k) => { const a = ataqueDe(k); return { de: quem, deTipo, dano: n, local: a.local, arm: a.arm, ...(a.arm && a.meia ? { meia: true } : {}), ...(a.lesao ? { lesao: a.lesao } : {}), ts: agora() }; };
      if (enviando) return; enviando = true;
      const ditos = [];
      const ok = await salvar(async () => {
        for (const k of players) await col('ataques').add({ alvo: partesF(k)[1], ...base(k), estado: 'pendente' });
        for (const k of doMestre) ditos.push(await aplicarDanoFicha(k, base(k)));
      });
      enviando = false;
      if (!ok) return;
      m.fechar();
      if (players.length) toast('Ataque', players.length === 1 ? `Ataque enviado pra ${nome(partesF(players[0])[1])}. Agora é com o player: aceitar ou não aceitar.` : `Ataque enviado pra ${players.length} players.`);
      if (ditos.length) toast('Dano', ditos.join(' · '));
    };
    dano.addEventListener('keydown', (e) => { if (e.key === 'Enter') enviar(); });
    const conta = h('div', { class: 'cm-dano-conta' + (alvos.length > 1 ? ' cm-dano-curta' : '') });
    const pintaConta = () => rc(conta, alvos.map((u) => {
      const d = dadosDe(u), a = ataqueDe(u);
      return painelDano(d, a, contaDano(d, a), nomeCurto(u), alvos.length > 1);
    }));
    dano.addEventListener('input', pintaConta);
    pintaLocal(); pintaUsa(); pintaArmas(); pintaLesoes(); pintaConta(); lerLesoes();
    sorteia.hidden = true;
    // com vários alvos os resultados ficam compridos: a lesão vai pra coluna do golpe
    const varios = alvos.length > 1;
    const resto = [h('div', { class: 'cm-dano-col', style: 'gap:6px' }, h('div', { class: 'cm-lbl' }, 'Lesão crítica', h('div', { class: 'cm-row cm-dano-lesao' }, lesaoSel, sorteia), lesaoOutra), lesaoDica)];
    const armas = armasDe(dadosDe(de)), rolou = h('div', { class: 'cm-sub cm-dano-rolou', role: 'status' });
    const rolar = (a, b) => {
      const [, q, faces, mais] = a.dados, l = Array.from({ length: Math.min(+q, 20) }, () => 1 + Math.floor(Math.random() * Math.max(1, +faces)));
      dano.value = l.reduce((x, y) => x + y, 0) + (+mais || 0); pintaConta();
      for (const x of b.parentNode.children) x.setAttribute('aria-pressed', String(x === b));
      rolou.textContent = `${a.nome}: ${l.join(' + ')}${mais ? ` + ${mais}` : ''} = ${dano.value}`;
    };
    const mudar = (o) => { m.fechar(); abrirAtaque(null, { de, ...o }); };
    const doMestreSo = alvos.every((k) => partesF(k)[0] !== 'player');
    const m = modal('Dano', [
      vagasDano({ de, al: alvos, aoDe: () => mudar({ vez: 'de' }), aoAl: () => mudar({ vez: 'al' }), aoTrocar: de && !varios ? () => { m.fechar(); abrirDano([de], alvos[0]); } : null }),
      armas.length ? h('div', { class: 'cm-dano-armas', role: 'group', 'aria-label': `Rolar o dano de uma arma de ${nomeCurto(de)}` }, armas.map((a) => { const b = h('button', { type: 'button', class: 'cm-btn cm-mini', 'aria-pressed': 'false', onclick: () => rolar(a, b) }, h('span', { text: a.nome }), h('b', { text: a.dados[0] })); return b; })) : null,
      armas.length ? rolou : null,
      h('div', { class: 'cm-dano-grade' },
        h('div', { class: 'cm-dano-col' },
          h('div', { class: 'cm-dano-golpe' },
            h('label', { class: 'cm-lbl' }, 'Dano', dano),
            h('div', { class: 'cm-lbl' }, 'Onde acertou', segLocal)),
          h('div', { class: 'cm-lbl' }, 'Armadura', segArm),
          armadura, varios ? resto : null),
        conta),
      varios ? null : h('div', { class: 'cm-dano-grade' }, resto),
      h('div', { class: 'cm-sub', text: doMestreSo ? 'Esta ficha é sua: o dano sai na hora.' : 'O player vê o ataque na tela e escolhe aceitar ou não aceitar o dano. Se não aceitar, você decide se ele conseguiu se defender.' })],
    [btn('Voltar', () => mudar({}), 'cm-mini'), h('span', { style: 'flex:1' }), btn('Cancelar', () => m.fechar(), 'cm-mini'), btn(doMestreSo ? 'Aplicar dano' : 'Atacar', enviar, 'cm-mini cm-pri')], 'cm-modal-dano');
    setTimeout(() => dano.focus(), 50);
  }
  // dano numa ficha do mestre (NPC, monstro, demonstração): sai na hora e fica anotado em Últimos ataques. Devolve o recado
  async function aplicarDanoFicha(k, a) {
    const [tipo, id] = partesF(k), f = fichaM(id), n = nomeF(k); if (!f) return `${n}: ficha não encontrada.`;
    const r = contaDano(f.dados || {}, a), { dados, mud } = fichaComDano(f.dados || {}, a, r);
    if (mud.length) {
      if (R.tipo === tipo && R.id === id) { window.__fichaAplicar(dados, mud); R.base = assinatura(dados); }
      const { id: _i, ...resto } = f;
      await dok('fichasMestre', id).set({ ...resto, dados, ts: agora(), por: S.me, nome: dados.NOME || '' });
    }
    await col('ataques').add({ ...a, alvo: id, alvoTipo: tipo, alvoNome: n, estado: 'aplicado', danoFinal: r.pv1 == null ? 0 : r.pv0 - r.pv1, fimTs: agora() });
    return r.pv1 == null ? `${n} está sem Pontos de Vida na ficha. Ajuste na mão.` : r.passa ? `${n}: ${r.pv0} → ${r.pv1} PV` : `A armadura de ${n} segurou tudo.`;
  }
  const decidindo = new Set();
  function checarContestados() {
    if (!S.mestre) return;
    for (const a of (S.d.ataques || [])) if (a.estado === 'contestado' && !decidindo.has(a.id)) { decidindo.add(a.id); decidir(a); }
  }
  function decidir(a) {
    decidindo.add(a.id);
    const d = (fichaDe(a.alvo) || {}).dados || {};
    const dano = h('input', { class: 'cm-in', type: 'number', min: '0', inputmode: 'numeric', value: String(a.dano) });
    const conta = h('div', { class: 'cm-formula' });
    const pintaConta = () => { const r = contaDano(d, a, dano.value); conta.textContent = r.pv1 == null ? `${textoConta(r, a.lesao)} (PV em branco na ficha)` : textoConta(r, a.lesao); };
    dano.addEventListener('input', pintaConta); pintaConta();
    const m = modal(`${nome(a.alvo)} não aceitou`, [
      h('div', { class: 'cm-txt', text: `${a.de} atacou ${tituloFicha('player', a.alvo)} com ${a.dano} de dano${a.local === 'cabeca' ? ' na cabeça' : ''}.` }),
      a.texto ? h('div', { class: 'cm-alerta-txt cm-mini-txt', text: a.texto }) : null,
      h('div', { class: 'cm-txt' }, h('b', { text: 'Ele conseguiu se defender?' })),
      h('label', { class: 'cm-lbl' }, 'Dano que ele leva se não conseguiu', dano),
      conta],
    [btn('Depois', () => m.fechar(), 'cm-mini'),
      btn('Conseguiu', async () => { if (await salvar(() => dok('ataques', a.id).update({ estado: 'defendeu', danoFinal: 0, fimTs: agora() }))) m.fechar(); }, 'cm-mini'),
      btn('Não conseguiu', async () => {
        const n = Math.max(0, parseInt(dano.value, 10) || 0);
        const pv = await aplicarDanoPlayer(a.alvo, a, n);
        if (await salvar(() => dok('ataques', a.id).update({ estado: 'falhou', danoFinal: pv == null ? n : pv, fimTs: agora() }))) m.fechar();
      }, 'cm-mini cm-pri')], 'cm-modal-fixo');
  }
  // devolve os PV que ele perdeu (null se não deu pra aplicar)
  async function aplicarDanoPlayer(uid, a, n) {
    const f = fichaDe(uid); if (!f) return null;
    const r = contaDano(f.dados || {}, a, n);
    if (r.pv1 == null) { toast('Dano', `A ficha de ${nome(uid)} está sem Pontos de Vida. Ajuste na mão.`); return null; }
    if (!r.passa && !a.lesao && r.pb1 === r.pb0) return 0;
    const { dados, mud } = fichaComDano(f.dados || {}, a, r);
    const reg = fichaDoMestre(dados, f);
    if (R.tipo === 'player' && R.id === uid) { window.__fichaAplicar(dados, mud); R.base = assinatura(dados); R.horas = (reg.carimbos || {}).c || null; }
    await salvar(() => dok('fichas', uid).set(reg));
    return r.passa;
  }
