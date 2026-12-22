/* TEMPORÁRIO (não entra na main): desenhos da página Fichas pra escolher. __fo(opção, estado, cel) */
(() => {
  const uri = (s) => 'data:image/svg+xml,' + encodeURIComponent(s);
  const base = (c1, c2, faixas, resto) => uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="400" height="500" fill="url(#g)"/>${faixas}${resto}</svg>`);
  const rosto = (pele, sombra) => `<path d="M168 300h64v80l-32 34-32-34z" fill="${sombra}"/><path d="M136 190c0-84 128-84 128 0l-4 70c-6 52-38 78-60 78s-54-26-60-78z" fill="${pele}"/><path d="M200 338c-22 0-54-26-60-78l-4-70c0-42 32-63 64-63 -34 60-30 150 0 211z" fill="${sombra}"/>`;
  const P = {
    a: base('#0a1c2b', '#17708a', '<path d="M0 90h400v26H0zM0 330h400v10H0z" fill="#fff" opacity=".06"/><path d="M290 0h40v500h-40z" fill="#5ff0ff" opacity=".12"/>',
      `${rosto('#d9a27c', '#8d5b4a')}<path d="M200 74c-92 0-112 84-106 166l-14 90-52 170h344l-52-170-14-90c6-82-14-166-106-166zm0 46c54 0 72 44 68 104l-10 66-26 50-32 26-32-26-26-50-10-66c-4-60 14-104 68-104z" fill="#0b131c"/><path d="M200 74c92 0 112 84 106 166l14 90 52 170h-26l-50-166-12-94c4-70-14-146-84-166z" fill="#4fe3f4"/><path d="M124 196h152l-8 40h-52l-16-12-16 12h-52z" fill="#0a1016"/><path d="M132 203h136l-5 24h-44l-19-13-19 13h-44z" fill="#ff4f7b"/><path d="M182 292h38" stroke="#5d3428" stroke-width="6"/><path d="M120 420l80 50 80-50" fill="none" stroke="#4fe3f4" stroke-width="6"/>`),
    b: base('#e2743a', '#5e1622', '<circle cx="290" cy="150" r="120" fill="#ffd27a" opacity=".5"/><path d="M0 380l400-60v20L0 400z" fill="#fff" opacity=".1"/>',
      `<path d="M30 500l22-94 96-44h104l96 44 22 94z" fill="#23171c"/><path d="M252 362l96 44 22 94h-60z" fill="#ffb25a"/>${rosto('#c98a63', '#7e4636')}<path d="M126 214c-14-92 24-142 92-140 62 2 74 60 52 122l-14-42c-40 12-82 2-104-10l-8 70z" fill="#1a1216"/><path d="M218 74c62 2 74 60 52 122l-14-42c14-40-2-72-38-80z" fill="#4a2a2a"/><path d="M156 216l32 4M214 220l32-6" stroke="#1a1216" stroke-width="9"/><circle cx="172" cy="232" r="6" fill="#1a1216"/><circle cx="230" cy="231" r="10" fill="#fff2b0"/><circle cx="230" cy="231" r="4" fill="#d13b2a"/><path d="M236 250l14 34M178 298h40" stroke="#6a332b" stroke-width="6"/><path d="M142 350l58 62 58-62 14 60-72 60-72-60z" fill="#3a262b"/><path d="M200 470l72-60-6-26-66 60z" fill="#ffb25a" opacity=".8"/>`),
    c: base('#1d2b22', '#3e9a6c', '<path d="M40 0h12v500H40zM86 0h4v500h-4zM330 0h20v500h-20z" fill="#d6ffe4" opacity=".13"/>',
      `<path d="M96 200c-10-150 218-150 208 0l12 150c-40 20-70 20-100 4h-32c-30 16-60 16-100-4z" fill="#b8336f"/><path d="M200 88c70 0 108 40 104 112l12 150c-24 12-46 17-66 14z" fill="#ff7fb0"/><path d="M40 500l26-80 92-42h84l92 42 26 80z" fill="#16181d"/><path d="M242 378l92 42 26 80h-54z" fill="#8ef0b9"/>${rosto('#e6b595', '#a06a58')}<path d="M130 212c0-90 140-90 140 0-30-22-50-34-58-52-10 24-40 40-82 52z" fill="#b8336f"/><path d="M212 160c8 18 28 30 58 52 0-46-30-70-64-68z" fill="#ff7fb0"/><circle cx="170" cy="234" r="25" fill="#101216"/><circle cx="230" cy="234" r="25" fill="#101216"/><path d="M194 230h12" stroke="#101216" stroke-width="7"/><path d="M220 222l18 18" stroke="#8ef0b9" stroke-width="6"/><path d="M184 300q18 10 36-2" stroke="#8c2f3c" stroke-width="7" fill="none"/>`),
  };
  const At = 'INT REF DES TEC CAR VON SOR MOV BODY EMP'.split(' ');
  const F = [
    { n: 'RED', p: 'Netrunner', v: 4, d: '22/12', h: '01:11', img: P.a, pv: [28, 40], pb: 11, a: [8, 7, 6, 7, 5, 6, 5, 6, 6, 4] },
    { n: 'RED', p: 'Netrunner', v: 4, d: '22/12', h: '00:54', pv: [40, 40], pb: 11, a: [8, 7, 6, 7, 5, 6, 5, 6, 6, 4] },
    { n: 'RED', p: 'Netrunner', v: 4, d: '22/12', h: '00:42', pv: [40, 40], pb: 7, a: [8, 6, 6, 7, 5, 6, 5, 6, 6, 5] },
    { n: 'Yuii Tanaka', p: 'Solo', v: 4, d: '21/12', h: '22:30', img: P.b, pv: [45, 45], pb: 12, a: [5, 8, 7, 4, 4, 7, 5, 7, 8, 4] },
    { n: 'Doc Brasa', p: 'Medtech', v: 5, d: '19/12', h: '20:05', pv: [35, 40], pb: 11, a: [8, 5, 6, 8, 6, 6, 4, 5, 5, 7] },
    { n: 'Kira Volt', p: 'Fixer', v: 3, d: '14/12', h: '23:48', img: P.c, pv: [35, 35], pb: 7, a: [7, 5, 6, 4, 8, 6, 7, 5, 4, 7] },
  ];
  const MAIS = [['Pixel', 'Netrunner', 4], ['Noa Reis', 'Rockerboy', 6], ['Sargento Okada', 'Lawman', 4], ['Tio Ferrugem', 'Tech', 5], ['Lince', 'Nomad', 4], ['Marta Aço', 'Exec', 3], ['Bento Faísca', 'Tech', 4], ['Dália', 'Media', 5], ['Corvo', 'Solo', 6],
    ['Mina Sakura Albuquerque', 'Rockerboy', 4], ['Zé Voltagem', 'Nomad', 2], ['Íris', 'Fixer', 7], ['Doutora Lã', 'Medtech', 4], ['Gancho', 'Solo', 3], ['Neve', 'Netrunner', 5], ['Tito', 'Media', 4], ['Sombra', 'Lawman', 4], ['Carbono', 'Exec', 5]]
    .map(([n, p, v], i) => ({ n, p, v, d: `${String(13 - (i >> 1)).padStart(2, '0')}/12`, h: `${String(23 - i % 5).padStart(2, '0')}:${String(10 + i * 2)}`, img: i % 5 === 1 ? P.b : i % 5 === 3 ? P.c : i % 7 === 5 ? P.a : null, pv: [35, 35 + 5 * (i % 3)], pb: 7 + i % 5, a: At.map((_, k) => 4 + (i * 3 + k * 5) % 5) }));
  const ORIG = [['red', 'Sua ficha nas sessões, neste aparelho'], ['Cyberpunk Cyclone', 'Sua ficha nesta sessão, como o mestre vê']];

  const ic = (n) => `<i class="ic ic-${n}" aria-hidden="true"></i>`;
  const ini = (n) => { const w = n.split(' ').filter(Boolean); return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : w[0][0]).toUpperCase(); };
  const foto = (f, c = '') => (f.img ? `<span class="ft ${c}"><img src="${f.img}" alt=""></span>` : `<span class="ft sem ${c}"><b>${ini(f.n)}</b></span>`);
  const MAIS1 = '<i class="cruz p"></i>';
  const b = (t, c = '') => `<button type="button" class="b ${c}">${t}</button>`;
  const papel = (f) => `${f.p} ${f.v}`;
  const quando = (f) => `${f.d} às ${f.h}`;
  const nn = (x) => String(x).padStart(2, '0');
  const voltar = `<button type="button" class="volta">${ic('voltar')}<span>Entrar</span></button>`;
  const pontos = (c = '') => `<button type="button" class="pts ${c}" aria-label="Mais ações"><i></i><i></i><i></i></button>`;
  const menu = (f, c = '') => `<div class="mn ${c}"><p><b>${f.n}</b> ${quando(f)}</p><button type="button">Usar nas sessões</button><button type="button">Baixar</button><button type="button">Salvar no Drive</button><button type="button" class="sep">Apagar</button></div>`;
  const faixa = (t, n) => `<div class="fx1"><b>${t}</b>${n == null ? '' : `<i>${nn(n)}</i>`}</div>`;
  const cab = (t, n, extra = '') => `<header class="cab">${voltar}<h2>${t}</h2>${n == null ? '' : `<span class="qt">${nn(n)}</span>`}<span class="rg"></span>${extra}</header>`;
  const attrs = (f) => `<div class="at">${At.map((k, i) => `<span><small>${k}</small><b>${f.a[i]}</b></span>`).join('')}</div>`;
  const vida = (f) => `<div class="pv"><small>Vida</small><b>${f.pv[0]}<em>/${f.pv[1]}</em></b><span class="br">${Array.from({ length: 10 }, (_, i) => `<i class="${i < Math.round(f.pv[0] / f.pv[1] * 10) ? 'on' : ''}"></i>`).join('')}</span></div>`;
  const trazerLinhas = () => [...ORIG.map(([t, s]) => [t, s, 'Copiar']), ['Arquivo', 'Uma ficha que você baixou antes', 'Carregar'], ['Google Drive', 'Uma ficha salva no seu Drive', 'Carregar']];
  const trazerLista = (c = '') => `<div class="tl ${c}">${trazerLinhas().map(([t, s, a]) => `<button type="button" class="tr"><span><b>${t}</b><small>${s}</small></span><em>${a}</em></button>`).join('')}</div>`;

  const pop = (st) => (st === 'trazer' ? `<div class="pop">${faixa('Trazer uma ficha')}${trazerLista()}</div>` : '');
  const O = {
    // 1 ELENCO: grade de retratos, como tela de escolher personagem
    1: (L, st) => `${cab('Suas fichas', L.length, b(MAIS1 + 'Criar ficha', 'pri'))}
      <div class="g1">${L.map((f, i) => `<article class="c1${st === 'acao' && i === 1 ? ' on' : ''}">${foto(f, 'cheia')}<div class="pe"><b class="nm">${f.n}</b><span>${papel(f)}</span><small>${quando(f)}</small></div>${pontos()}${st === 'acao' && i === 1 ? menu(f) : ''}</article>`).join('')}
      ${L.length ? '' : `<article class="c1 novo"><i class="cruz"></i><b class="nm">Criar a primeira ficha</b><span>Começa em branco, sem sessão nenhuma</span></article>`}
      <article class="c1 tz">${faixa('Trazer uma ficha')}${trazerLista()}</article></div>`,
    // 2 LISTA E PAINEL
    2: (L, st, cel) => {
      const f = L[0];
      const painel = f ? `<section class="pn">${foto(f, 'gr')}<div class="qm"><h3>${f.n}</h3><p>${papel(f)} <i>·</i> Cyberpunk RED</p><p class="mx">Mexida em ${quando(f)}</p></div>
        <div class="nu">${vida(f)}<div class="pb"><small>Proteção</small><b>${f.pb}</b></div>${attrs(f)}</div>
        <div class="ac">${b('Abrir ficha', 'pri gd')}${b('Usar nas sessões', 'gd')}<div class="li">${b('Baixar', 'q')}${b('Salvar no Drive', 'q')}${b('Apagar', 'q')}</div></div></section>`
        : `<section class="pn vz"><h3>Nenhuma ficha guardada</h3><p>Crie uma em branco ou traga uma que você já tem.</p>${b(MAIS1 + 'Criar ficha', 'pri gd')}${trazerLista()}</section>`;
      return `<div class="d2${st === 'acao' ? ' ab' : ''}"><aside class="ls">${cab('Fichas', L.length)}<div class="rl">${L.map((x, i) => `<button type="button" class="r2${i === 0 && (!cel || st === 'acao') ? ' on' : ''}">${foto(x)}<span><b>${x.n}</b><small>${papel(x)}</small></span><time>${x.d}<br>${x.h}</time></button>`).join('')}</div>
        <div class="pe2">${L.length ? b(MAIS1 + 'Criar ficha', 'pri') + b('Trazer ficha') : ''}</div></aside>${pop(st)}${!cel || st === 'acao' || !f ? painel : ''}</div>`;
    },
    // 3 AQUI E NAS SESSÕES: dois lados
    3: (L, st, cel) => {
      const drag = st === 'acao' && !cel;
      const lin = (f, i) => `<div class="r3${drag && i === 3 ? ' ido' : ''}">${foto(f)}<span class="tx"><b>${f.n}</b><small>${papel(f)} · ${quando(f)}</small></span>${cel ? '' : b('Abrir')}${pontos()}<button type="button" class="ir" aria-label="Usar nas sessões">${ic('proximo')}</button>${st === 'acao' && cel && i === 1 ? menu(f) : ''}</div>`;
      const aqui = `<section class="ld aq"><div class="dica">${faixa('Guardadas aqui', L.length)}${L.length ? '<small>Usar nas sessões</small>' : ''}</div><div class="rl">${L.length ? L.map(lin).join('') : '<p class="nd">Nenhuma ficha guardada ainda.<br>Crie uma, ou copie a que está nas sessões.</p>'}</div>${b(MAIS1 + 'Criar ficha', 'pri lg')}</section>`;
      const la = `<section class="ld la">${faixa('Nas sessões')}<div class="vaga${drag ? ' alvo' : ''}">${foto({ n: 'red' })}<span class="tx"><small>Você joga com</small><b>red</b><small>Vale pra todas as suas sessões</small></span>${b(`${ic('anterior')} Copiar`)}${drag ? '<strong>Solte aqui pra usar nas sessões</strong>' : ''}</div>
        <div class="ss"><span class="tx"><b>Cyberpunk Cyclone</b><small>Sua ficha nesta sessão, como o mestre vê</small></span>${b(`${ic('anterior')} Copiar`)}</div>
        ${faixa('Fora do Sketcher')}<div class="ss"><span class="tx"><b>Arquivo</b><small>Uma ficha que você baixou antes</small></span>${b(`${ic('anterior')} Carregar`)}</div><div class="ss"><span class="tx"><b>Google Drive</b><small>Uma ficha salva no seu Drive</small></span>${b(`${ic('anterior')} Carregar`)}</div></section>`;
      return `${cab('Fichas')}<div class="d3">${aqui}${la}</div>${drag ? `<div class="r3 solta">${foto(L[3])}<span class="tx"><b>${L[3].n}</b><small>${papel(L[3])} · ${quando(L[3])}</small></span></div>` : ''}`;
    },
    // 4 TABELA: marca na lista, age na barra
    4: (L, st, cel) => {
      const n = st === 'acao' ? 3 : L.length ? 1 : 0;
      const marc = (i) => (st === 'acao' ? i < 3 : i === 0);
      const barra = `<div class="ba${n ? '' : ' off'}"><span class="mk">${n === 1 ? `<b>${L[0].n}</b> ${quando(L[0])}` : n ? `<b>${n} fichas</b> marcadas` : 'Marque uma ficha'}</span>${n < 2 ? b('Abrir', 'pri') + b('Usar nas sessões') : ''}${b('Baixar')}${b('Salvar no Drive')}${b('Apagar')}</div>`;
      return `${cab('Suas fichas', L.length, `<label class="bu">${ic('busca')}<input placeholder="Procurar por nome ou papel" aria-label="Procurar"></label>${b('Trazer ficha')}${b(MAIS1 + 'Criar ficha', 'pri')}`)}${pop(st)}${barra}
        <div class="tb"><div class="h4"><i></i><i></i><b>Nome</b><b>Papel</b><b>Nível</b><b>Vida</b><b>Proteção</b><b class="od">Mexida ▾</b></div>${L.length ? L.map((f, i) => `<button type="button" class="r4${marc(i) ? ' on' : ''}"><i class="ck"></i>${foto(f)}<b>${f.n}</b><span class="pa">${cel ? papel(f) : f.p}</span><span class="nv">${f.v}</span><span class="vi">${f.pv[0]}/${f.pv[1]}</span><span class="pr">${f.pb}</span><time>${quando(f)}</time></button>`).join('') : '<p class="nd">Nenhuma ficha guardada ainda. Crie uma ou traga uma que você já tem.</p>'}</div>`;
    },
    // 5 CAPA: a última ficha em destaque
    5: (L, st) => {
      const f = L[0];
      return `${f ? `<section class="cp">${foto(f, 'cheia')}<div class="ve"></div><div class="tp">${voltar}${b(MAIS1 + 'Criar ficha')}</div><div class="tt"><small>Última que você mexeu, ${quando(f)}</small><h2>${f.n}</h2><p>${papel(f)}</p><div class="ac">${b('Abrir ficha', 'pri gd')}${b('Usar nas sessões', 'gd')}${pontos('gd')}</div>${st === 'acao' ? menu(f) : ''}</div></section>`
        : `<section class="cp vz"><div class="tp">${voltar}</div><div class="tt"><h2>Sua primeira ficha</h2><p>Começa em branco, sem sessão nenhuma</p><div class="ac">${b(MAIS1 + 'Criar ficha', 'pri gd')}</div></div></section>`}
      <div class="bx">${L.length > 1 ? `${faixa('Outras fichas', L.length - 1)}<div class="g5">${L.slice(1).map((x) => `<article class="c5">${foto(x)}<span class="tx"><b>${x.n}</b><small>${papel(x)}</small><small>${quando(x)}</small></span>${pontos()}</article>`).join('')}</div>` : ''}
      ${faixa('Trazer uma ficha')}${trazerLista('lado')}</div>`;
    },
    // 6 SANFONA: tiras em pé, a escolhida abre
    6: (L, st, cel) => {
      const ab = st === 'acao' ? 3 : 0;
      return `${cab('Suas fichas', L.length, L.length ? b('Trazer ficha') + b(MAIS1 + 'Criar ficha', 'pri') : '')}${pop(st)}<div class="sf${L.length > 12 ? ' mt' : ''}">${L.map((f, i) => (i === ab
        ? `<article class="t6 on">${foto(f, 'cheia')}<div class="ve"></div><div class="dt"><h3>${f.n}</h3><p>${papel(f)} <i>·</i> ${quando(f)}</p>${vida(f)}<div class="ac">${b('Abrir ficha', 'pri gd')}${b('Usar nas sessões')}${b('Baixar')}${b('Salvar no Drive')}${b('Apagar')}</div></div></article>`
        : `<button type="button" class="t6">${foto(f, 'cheia')}<div class="ve"></div><span class="vt"><b>${f.n}</b><small>${papel(f)}</small></span><time>${f.d}<br>${f.h}</time></button>`)).join('')}
        ${L.length ? '' : `<article class="t6 on vz"><div class="dt"><h3>Criar a primeira ficha</h3><p>Começa em branco, sem sessão nenhuma</p><div class="ac">${b(MAIS1 + 'Criar ficha', 'pri gd')}</div></div></article><article class="t6 on vz tz"><div class="dt"><h3>Trazer uma que já existe</h3>${trazerLista()}</div></article>`}</div>`;
    },
    // 7 PERSONAGENS: cópias com o mesmo nome viram versões
    7: (L, st) => {
      const G = []; L.forEach((f) => { const g = G.find((x) => x[0].n === f.n); g ? g.push(f) : G.push([f]); });
      return `${cab('Personagens', G.length, b(MAIS1 + 'Criar ficha', 'pri'))}<div class="g7">${G.map((g, gi) => `<article class="p7${g.length > 1 ? ' vs' : ''}">${foto(g.find((x) => x.img) || g[0], 'gr')}<div class="qm"><h3>${g[0].n}</h3><p>${papel(g[0])}</p></div>
        <ol>${g.map((f, i) => `<li class="${i ? '' : 'nv1'}"><span class="tx"><b>${quando(f)}</b><small>${i ? 'Cópia anterior' : g.length > 1 ? 'A mais nova' : 'Única cópia'}</small></span>${b('Abrir', i ? '' : 'pri')}${pontos()}${st === 'acao' && gi === 0 && i === 1 ? menu(f) : ''}</li>`).join('')}</ol></article>`).join('')}
        ${G.length ? '' : '<p class="nd">Nenhum personagem guardado ainda.</p>'}</div><div class="bx">${faixa('Trazer uma ficha')}${trazerLista('lado')}</div>`;
    },
    // 8 ÍNDICE: mesma língua da entrada
    8: (L, st) => `${cab('Fichas')}<div class="d8"><section>${faixa('Suas fichas', L.length)}<div class="rl">${L.length ? L.map((f, i) => `<div class="r8${st === 'acao' && i === 1 ? ' on' : ''}"><b class="nr">${nn(i + 1)}</b><span class="tx"><b>${f.n}</b><small>${papel(f)} · ${quando(f)}</small></span>${foto(f)}${pontos()}${st === 'acao' && i === 1 ? menu(f) : ''}</div>`).join('') : '<p class="nd">Nenhuma ficha guardada ainda.</p>'}</div></section>
      <aside>${faixa('Nova')}<button type="button" class="cr"><i class="cruz"></i><span><b>Criar ficha</b><small>Em branco, sem sessão nenhuma</small></span></button>${faixa('Trazer uma ficha')}${trazerLista()}</aside></div>`,
  };
  // 9 CAPA COM TABELA (4 + 5): a linha escolhida vai pra capa; a caixinha marca várias
  O[9] = (L, st, cel) => {
    const sel = st === 'acao' ? 3 : 0, f = L[sel], marc = (i) => st === 'marcadas' && i < 3;
    const barra = (x) => { const k = Math.round(x.pv[0] / x.pv[1] * 100); return `<span class="vi"><b>${x.pv[0]}<em>/${x.pv[1]}</em></b><i style="--k:${k}%"></i></span>`; };
    const acoes = cel ? `${b('Abrir ficha', 'pri gd')}${b('Usar nas sessões', 'gd')}${pontos('gd')}` : `${b('Abrir ficha', 'pri gd')}${b('Usar nas sessões', 'gd')}<span class="mais3">${b('Baixar')}${b('Salvar no Drive')}${b('Apagar')}</span>`;
    const capa = !f ? `<section class="cp vz"><div class="tp">${voltar}</div><div class="tt"><h2>Sua primeira ficha</h2><p>Começa em branco, sem sessão nenhuma</p><div class="ac">${b(MAIS1 + 'Criar ficha', 'pri gd')}</div></div></section>`
      : st === 'marcadas' ? `<section class="cp mc"><div class="leque">${L.slice(0, 3).map((x) => foto(x)).join('')}</div><div class="ve"></div><div class="tp">${voltar}</div><div class="tt"><h2>3 fichas</h2><p>Marcadas na lista</p><div class="ac">${b('Baixar as 3', 'pri gd')}${b('Salvar no Drive', 'gd')}${b('Apagar as 3', 'gd')}${b('Desmarcar', 'q')}</div></div></section>`
      : `<section class="cp">${foto(f, 'cheia')}<div class="ve"></div><div class="tp">${voltar}</div><div class="tt"><small>${sel ? 'Mexida em' : 'Última que você mexeu,'} ${quando(f)}</small><h2 class="${f.n.length > 8 ? 'lg2' : ''}">${f.n}</h2><p>${papel(f)}</p>${cel ? '' : attrs(f)}<div class="ac">${acoes}</div>${st === 'menu' ? menu(f) : ''}</div></section>`;
    const fina = st === 'rolou' ? `<div class="fina">${foto(f)}<span class="tx"><b>${f.n}</b><small>${cel ? quando(f) : `${papel(f)} · ${quando(f)}`}</small></span>${b('Abrir ficha', 'pri')}${cel ? '' : b('Usar nas sessões')}${pontos()}</div>` : '';
    const topo = `<div class="to9">${faixa('Suas fichas', L.length)}<div class="fe">${L.length > 1 ? `<label class="bu">${ic('busca')}<input placeholder="Procurar" aria-label="Procurar"></label>` : ''}${b('Trazer ficha')}${b(MAIS1 + 'Criar ficha', 'pri')}</div>${pop(st)}</div>`;
    const linha = (x, i) => `<div class="r9${st !== 'marcadas' && i === sel ? ' on' : ''}${marc(i) ? ' mk9' : ''}"><i class="ck"></i>${foto(x)}<span class="no"><b>${x.n}</b><small>${cel ? `${papel(x)} · ${quando(x)}` : papel(x)}</small></span>${barra(x)}${cel ? '' : `<span class="pr"><b>${x.pb}</b></span><time>${quando(x)}</time>`}</div>`;
    return L.length ? `${capa}${fina}<div class="bx9">${topo}<div class="tb9">${cel ? '' : '<div class="h9"><i></i><i></i><b>Nome</b><b>Papel</b><b>Vida</b><b>Proteção</b><b class="od">Mexida ▾</b></div>'}${L.map(linha).join('')}</div></div>`
      : `${capa}<div class="bx">${faixa('Trazer uma ficha')}${trazerLista('lado')}</div>`;
  };
  // 10 CAPA COM MARCAR: a 5 como ela é, com a caixinha e a barra de ações da 4
  O[10] = (L, st, cel) => {
    const M = st === 'marcadas' || st === 'muitas' ? [0, 1, 2] : st === 'umamarc' ? [3] : [];
    const ck = (i) => `<button type="button" class="ck2${M.includes(i) ? ' sim' : ''}" role="checkbox" aria-checked="${M.includes(i)}" aria-label="Marcar ${L[i].n}"><i></i></button>`;
    const f = L[0], um = M.length === 1 ? L[M[0]] : null;
    const barra = `<div class="ba ba10"><span class="mk">${um ? `<b>${um.n}</b> ${quando(um)}` : `<b>${M.length} fichas</b> marcadas`}</span>${um ? b('Abrir', 'pri') + b('Usar nas sessões') : ''}${b('Baixar')}${b('Salvar no Drive')}${b('Apagar')}<button type="button" class="dm">Desmarcar</button></div>`;
    return `<section class="cp${M.includes(0) ? ' sel' : ''}">${foto(f, 'cheia')}<div class="ve"></div><div class="tp">${voltar}${b(MAIS1 + 'Criar ficha')}</div><div class="tt"><div class="lk">${ck(0)}<small>Última que você mexeu, ${quando(f)}</small></div><h2>${f.n}</h2><p>${papel(f)}</p><div class="ac">${b('Abrir ficha', 'pri gd')}${b('Usar nas sessões', 'gd')}${pontos('gd')}</div></div></section>
      <div class="bx"><div class="cb10${M.length ? ' com' : ''}">${M.length ? barra : faixa('Outras fichas', L.length - 1)}</div><div class="g5">${L.slice(1).map((x, i) => `<article class="c5${M.includes(i + 1) ? ' sel' : ''}">${ck(i + 1)}${foto(x)}<span class="tx"><b>${x.n}</b><small>${papel(x)}</small><small>${quando(x)}</small></span>${pontos()}</article>`).join('')}</div>
      ${faixa('Trazer uma ficha')}${trazerLista('lado')}</div>`;
  };
  window.__fo = (op, st, cel) => {
    const L = st === 'vazia' ? [] : st === 'uma' ? F.slice(0, 1) : st === 'muitas' || st === 'rolou' ? [...F, ...MAIS] : F;
    const w = document.querySelector('#comu .cm-wrap');
    const semRodape = [2, 6].includes(op) || (op === 9 && !cel);
    w.innerHTML = `<div class="fo o${op}${op === 10 ? ' o5' : ''} st-${st}${cel ? ' cel' : ''}">${O[op](L, st, cel)}</div>${semRodape ? '' : '<footer class="cm-rodape" aria-hidden="true"><b>00</b><span class="cm-estatica"></span><small>Comunidade</small></footer>'}`;
    w.className = `cm-wrap fo-w w${op === 10 ? 5 : op}`;
    document.querySelector('#comu .cm-body').scrollTop = st === 'rolou' ? 900 : 0;
  };
  // conferência: o que passa da tela, texto cortado e botões um em cima do outro
  window.__foConferir = () => {
    const st = (document.querySelector('.fo').className.match(/st-(\w+)/) || [])[1], W = innerWidth, r = [], q = (e) => `${e.tagName.toLowerCase()}.${String(e.className).replace(/ /g, '.')} "${(e.textContent || '').trim().slice(0, 24)}"`;
    const todos = [...document.querySelectorAll('.fo *')].filter((e) => e.getClientRects().length);
    const rola = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { if (/(auto|scroll)/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1 && !p.classList.contains('cm-body')) return true; } return false; };
    for (const e of todos) {
      const c = e.getBoundingClientRect();
      if ((c.right > W + 1 || c.left < -1) && !rola(e) && !e.closest('.ft')) r.push('fora ' + q(e));
      if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && /(hidden|clip)/.test(getComputedStyle(e).overflowX) && !e.matches('.ft,.t6,.c1,.cp,.fo')) r.push('cortado ' + q(e));
    }
    const bs = todos.filter((e) => e.matches('button') && !e.querySelector('button') && !e.closest('.mn,.solta,.pop') && !e.matches('.t6') && !((st === 'muitas' || st === 'rolou') && e.closest('.pe2,.ba,.fina')));
    const men = todos.find((e) => e.matches('.mn,.pop,.ab'));
    bs.forEach((x, i) => bs.slice(i + 1).forEach((y) => { const a = x.getBoundingClientRect(), z = y.getBoundingClientRect(); if (Math.min(a.right, z.right) - Math.max(a.left, z.left) > 1 && Math.min(a.bottom, z.bottom) - Math.max(a.top, z.top) > 1 && !men) r.push(`sobre ${q(x)} / ${q(y)}`); }));
    const cb = document.querySelector('#comu .cm-body');
    if (cb.scrollWidth > cb.clientWidth + 1) r.push(`rola de lado ${cb.scrollWidth}>${cb.clientWidth}`);
    return [...new Set(r)];
  };
})();
