  // ===================== FICHAS DOS PLAYERS =====================
  // O player manda a ficha dele pra cada sessão em que está (sessoes/{sid}/fichas/{uid}, ou o servidor da sala).
  // O mestre abre a ficha de qualquer player pelas Ferramentas e mexe à vontade: a mudança chega no player na hora.
  const IMG_MAX = 600000; // retrato maior que isso não cabe no documento: fica só no aparelho
  const limparDados = (d) => { const o = { ...(d || {}) }; if (o.__img && o.__img.length > IMG_MAX) delete o.__img; return o; };
  const nv = (k, v) => (v === undefined || v === null || v === false ? '' : k === '__img' && v && !/^\d+:/.test(v) ? v.length + ':' + v.slice(-48) : v); // (retrato já resumido fica como está)
  const difere = (a, b) => { a = a || {}; b = b || {}; return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(nv(k, a[k])) !== JSON.stringify(nv(k, b[k]))); };
  const assinatura = (d) => { const o = { ...(d || {}) }; if (o.__img) o.__img = nv('__img', o.__img); return o; };
  const fichaLocal = () => limparDados(window.__fichaLocal ? window.__fichaLocal() : {});
  const fichaDe = (u) => (S.d.fichas || []).find((f) => f.id === u);

  // ----- a hora de cada campo -----
  // Cada gravação leva a ficha inteira. Se dois aparelhos (ou o player e o mestre) gravam quase juntos, a gravação que
  // chega por último ainda não tem a mudança da outra, e sem a hora de cada campo isso parecia "o outro apagou". Por isso
  // vai junto `carimbos: { ts, c: { campo: hora em que mudou } }`, e em cada campo vale o que mudou por último.
  // `ts` repete o do documento: gravação de página antiga pode levar os carimbos de outra, e aí eles não valem.
  let horaVista = 0; // a maior hora que já passou por aqui: relógio atrasado não faz uma mudança nova perder pra uma velha
  const verHoras = (c) => { for (const t of Object.values(c || {})) if (t > horaVista) horaVista = t; };
  const novaHora = () => (horaVista = Math.max(agora(), horaVista + 1));
  function carimbosDe(d) {
    const x = d && d.carimbos;
    if (!x || x.ts !== d.ts || !x.c || typeof x.c !== 'object') return null;
    verHoras(x.c);
    return x.c;
  }
  const comCarimbos = (reg, c) => (naSala('fichas') ? { ...reg, carimbos: { ts: reg.ts, c } } : reg); // (as regras do Firestore só aceitam os campos de sempre)
  // o que o mestre grava na ficha de um player: `antes` é a ficha em que ele mexeu ({ dados, ts, carimbos })
  function fichaDoMestre(dados, antes) {
    const c = { ...(carimbosDe(antes) || {}) }, mud = difere((antes || {}).dados, dados), t = novaHora();
    for (const k of mud) c[k] = t;
    return comCarimbos({ dados, ts: agora(), por: S.me, nome: dados.NOME || '' }, c);
  }

  // ----- player: manda a própria ficha e recebe o que o mestre mudou -----
  // A pessoa pode ter a mesma conta em dois aparelhos, cada um com a ficha no navegador dele. `base` é a última ficha que
  // este aparelho e o servidor tinham igual: comparando com ela dá pra saber o que mudou aqui e o que mudou lá, e juntar
  // os dois. Ficha vazia nunca vai por cima de uma preenchida; quando uma preenchida ia ser trocada por outra, a daqui
  // vai antes pra lista da página Fichas (fichas-guardadas.js).
  const PS = {}; // sid -> { ref, base, unsub, leu, indo, ... }
  const TROCA_GRANDE = 8; // campos preenchidos que mudam de uma vez: já é outra ficha, guarda a daqui antes
  const mandadas = new Set(); // o que esta aba mandou (o servidor devolve pra ela também)
  // quem é quem: só a hora não basta, dois aparelhos podem gravar no mesmo milésimo
  function identidade(por, ts, dados) {
    let n = 0;
    for (const k of Object.keys(dados || {}).sort()) { const v = nv(k, dados[k]); if (v !== '') for (const l of k + JSON.stringify(v)) n = (n * 31 + l.codePointAt(0)) | 0; }
    return `${por}:${ts}:${n}`;
  }
  let tPush = 0, ultimoTs = 0, aplicando = false, adotada = null;
  const cheio = (v) => v !== '' && v !== false && v !== undefined && v !== null;
  const BASE_KEY = (sid) => `cpr-ficha-base-${sid}-${S.me}`;
  // os carimbos da ficha deste aparelho: `c` = a hora de cada campo, `v` = a ficha como estava na última conta,
  // `p` = o que mudou aqui e o servidor ainda não confirmou. Ficam no navegador junto da ficha, que é uma só pra todas
  // as sessões (e pras abas)
  const HORAS_KEY = `cpr-com-ficha-horas-${SISTEMA.id}`;
  let horasMem = null;
  function lerHoras() {
    let h = null; try { h = JSON.parse(localStorage.getItem(HORAS_KEY) || 'null'); } catch { /* ok */ }
    h = h || horasMem;
    if (h) verHoras(h.c);
    return h;
  }
  function gravarHoras(h) {
    horasMem = h;
    try { localStorage.setItem(HORAS_KEY, JSON.stringify(h)); } catch { try { localStorage.removeItem(HORAS_KEY); } catch { /* fica só na memória */ } }
  }
  // o que mudou na ficha deste aparelho desde a última conta ganha a hora de agora
  function carimbar() {
    const h = lerHoras(), local = fichaLocal();
    if (!h) { const novo = { c: {}, v: assinatura(local), p: {} }; gravarHoras(novo); return novo.c; }
    const mud = difere(h.v, local);
    if (mud.length) { const t = novaHora(); for (const k of mud) h.c[k] = h.p[k] = t; h.v = assinatura(local); gravarHoras(h); }
    return h.c;
  }
  const semConfirmar = () => (lerHoras() || {}).p || {};
  function confirmado(c) { // o servidor guardou estes
    const h = lerHoras(); if (!h) return;
    for (const k of Object.keys(h.p)) if (h.p[k] <= (c[k] || 0)) delete h.p[k];
    gravarHoras(h);
  }
  // depois de juntar: o que veio de lá (e o que já era igual) fica com a hora de lá
  function carimbosDeLa(remoto, c, ts, vieram) {
    const h = lerHoras(), local = fichaLocal(), diferente = new Set(difere(local, remoto)), v = assinatura(local);
    const de = (k, hora) => { h.c[k] = hora; h.v[k] = v[k]; delete h.p[k]; };
    if (c) for (const k of Object.keys(c)) if (!diferente.has(k)) de(k, c[k]);
    for (const k of vieram) de(k, c ? c[k] || 0 : ts || 0);
    gravarHoras(h);
  }
  function sessoesOk() {
    if (S.lob.papel !== 'player' || !S.me || !S.db) return [];
    const out = new Set();
    for (const [sid, it] of Object.entries(S.lob.meusPedidos || {})) {
      if (!it || it.cancelado) continue;
      const ss = S.lob.sessDe[sid];
      if (ss && acesso(ss, S.lob.meuMembro[sid], it) === 'ok') out.add(sid);
    }
    if (S.sess && !mestreDeVerdade()) out.add(S.sess.id);
    return [...out];
  }
  function sincFichas() {
    const quer = new Set(sessoesOk());
    for (const sid of Object.keys(PS)) if (!quer.has(sid)) { PS[sid].unsub(); delete PS[sid]; }
    for (const sid of quer) {
      if (PS[sid]) continue;
      let base = null; try { base = JSON.parse(localStorage.getItem(BASE_KEY(sid)) || 'null'); } catch { /* ok */ }
      const st = PS[sid] = { ref: naSessao(sid, 'fichas').doc(S.me), base, unsub: () => {}, leu: false, indo: '', vistos: new Set(), ultimo: '', reenvios: 0, falhas: 0 };
      const us = [st.ref.onSnapshot((s) => recebeuMinha(sid, s), () => {}),
        naSessao(sid, 'alertas').orderBy('ts', 'desc').limit(3).onSnapshot((q) => recebeuAlertas(sid, q), () => {}),
        naSessao(sid, 'ataques').where('alvo', '==', S.me).onSnapshot((q) => recebeuAtaques(sid, q), () => {})];
      st.unsub = () => us.forEach((f) => f());
    }
  }
  function guardarBase(sid, d) {
    const st = PS[sid]; if (!st) return;
    st.base = assinatura(d);
    try { localStorage.setItem(BASE_KEY(sid), JSON.stringify(st.base)); } catch { /* cheio: fica só na memória */ }
  }
  function recebeuMinha(sid, s) {
    const st = PS[sid]; if (!st) return;
    if (!s.exists) { st.leu = true; enviarMinha(sid, fichaLocal(), true); return; }
    const d = s.data() || {}, remoto = d.dados || {}, meu = d.por === S.me || !d.por, chave = identidade(d.por || S.me, d.ts, remoto);
    if (st.indo === chave) return; // a minha, ainda indo: vale quando o servidor confirmar
    if (d.ts && st.vistos.has(chave) && st.ultimo !== chave) return; // uma antiga que voltou porque um envio falhou
    if (window.__fichaRemota || !window.__fichaAplicar) { st.adiado = s; return; } // outra ficha na tela: junta depois
    Object.assign(st, { leu: true, adiado: null, travado: false, ultimo: chave }); st.vistos.add(chave);
    const horas = carimbar(), deLa = carimbosDe(d);
    const local = fichaLocal(), difs = difere(local, remoto);
    if (!difs.length || mandadas.has(chave)) {
      carimbosDeLa(remoto, deLa, d.ts, []);
      guardarBase(sid, remoto);
      if (difs.length) agendarEnvio();
      return;
    }
    const vazia = fxVazia(local);
    if (vazia && st.base && !fxVazia(st.base)) return; // limpou a ficha aqui: a do servidor fica até escrever uma nova
    if (meu && !vazia && fxVazia(remoto)) { guardarBase(sid, remoto); reenviar(sid, local); return; } // aparelho vazio apagou a de lá
    // mudou lá? Com os carimbos, vale a hora do campo (empate: o mesmo lado ganha em todos os aparelhos). Sem eles (página
    // antiga, campo de antes dos carimbos), o que a do servidor tem diferente da base
    const daBase = new Set(st.base ? difere(st.base, remoto) : []);
    const mudouLa = (k) => {
      const r = (deLa && deLa[k]) || 0, m = horas[k] || 0;
      if (!deLa || (!r && !m)) return daBase.has(k);
      return r !== m ? r > m : JSON.stringify(nv(k, remoto[k])) > JSON.stringify(nv(k, local[k]));
    };
    let mud = difs, copiar = false;
    if (!vazia && !st.base) {
      // primeira vez deste aparelho na sessão e as duas preenchidas. Se a daqui acabou de chegar de outra sessão e é mais
      // nova, ela vale; senão vale a do servidor, que é a que o mestre vê
      if (adotada && (d.ts || 0) <= adotada.ts && !difere(adotada.dados, local).length) {
        if (difs.filter((k) => cheio(remoto[k])).length >= TROCA_GRANDE && !guardarCopia(sid, remoto)) return;
        guardarBase(sid, remoto); reenviar(sid, local); return;
      }
      copiar = true;
    } else if (!vazia) {
      const aqui = new Set(deLa ? Object.keys(semConfirmar()) : difere(st.base, local)), la = difs.filter(mudouLa);
      const choque = naoDigitando(la.filter((k) => aqui.has(k)));
      copiar = meu && choque.length > 0; // o mesmo campo mudou nos dois aparelhos
      if (!(copiar && choque.includes('NOME'))) mud = la; // nome diferente nos dois = duas fichas: não mistura
    }
    const troca = naoDigitando(mud), some = troca.filter((k) => cheio(local[k])).length;
    if (some >= (copiar ? 1 : TROCA_GRANDE) && !guardarCopia(sid, window.__fichaLocal())) return;
    if (troca.length) {
      aplicarNaMinha(remoto, troca, sid, vazia ? 'nova' : meu ? 'minha' : 'mestre');
      if (!difere(local, fichaLocal()).length) { travar(sid); return; } // não coube no navegador
    }
    carimbosDeLa(remoto, deLa, d.ts, troca);
    if (mud === difs) adotada = { dados: assinatura(fichaLocal()), ts: d.ts || 0 };
    guardarBase(sid, remoto);
    // o campo que a pessoa está digitando espera ela parar, e aí vale a hora de cada um (sem carimbos, vale o digitado)
    const espera = deLa ? mud.filter((k) => !troca.includes(k)) : [];
    if (espera.length) { clearTimeout(st.tEspera); st.tEspera = setTimeout(() => { if (PS[sid] === st && st.ultimo === chave) recebeuMinha(sid, s); }, 2600); }
    const agoraLocal = fichaLocal();
    if (difere(agoraLocal, remoto).some((k) => !espera.includes(k))) reenviar(sid, agoraLocal); // o que mudei aqui e o servidor ainda não tem
  }
  // resposta automática ao que chegou: poucas seguidas, pra dois aparelhos nunca ficarem regravando um por cima do outro
  // (a página antiga aberta em outro aparelho ainda faz isso). Mexer na ficha zera a conta.
  function reenviar(sid, dados) { const st = PS[sid]; if (!st.indo && ++st.reenvios <= 4) enviarMinha(sid, dados); } // (com uma indo, manda quando ela confirmar)
  function travar(sid) {
    PS[sid].travado = true;
    toast('Ficha', 'A sua ficha mudou em outro lugar e não coube no armazenamento deste navegador. Nada foi trocado aqui.');
  }
  // a ficha que ia ser trocada vai pra lista da página Fichas. false = não coube: aí nada muda
  function guardarCopia(sid, dados) {
    try {
      if (fichasGuardadas().some((x) => x.sistema === SISTEMA.id && !difere(x.dados, dados).length)) return true;
      fxAdicionar(SISTEMA.id, dados);
    } catch { travar(sid); return false; }
    toast('Ficha', 'Havia duas versões da sua ficha. Uma ficou na sessão e a outra está guardada na página Fichas.');
    return true;
  }
  // o campo que a pessoa acabou de digitar não é sobrescrito (o que ela digitou vai pro servidor logo depois)
  const digitado = {};
  document.addEventListener('input', (e) => { const k = e.target && e.target.dataset && e.target.dataset.f; if (k) digitado[k] = Date.now(); }, true);
  const naoDigitando = (ks) => ks.filter((k) => !(digitado[k] > Date.now() - 2500));
  // a ficha do aparelho é a mesma em todas as mesas do player: o que um mestre muda vai pras outras, e o aviso diz isso
  function avisoMestreMudou(sid, n) {
    const ss = S.lob.sessDe[sid] || (S.sess && S.sess.id === sid ? S.sess : null), outras = Object.keys(PS).length - 1;
    const campos = n === 1 ? '1 campo' : `${n} campos`;
    if (outras < 1) return `O mestre mudou ${campos} da sua ficha.`;
    return `O mestre de ${ss && ss.nome ? `“${ss.nome}”` : 'uma das suas mesas'} mudou ${campos} da sua ficha. Ela é a mesma em todas as suas mesas: a mudança vale também ${outras === 1 ? 'na outra' : `nas outras ${outras}`}.`;
  }
  function aplicarNaMinha(remoto, chaves, sid, de) {
    window.__fichaAplicar(remoto, chaves);
    aplicando = true;
    try { if (typeof save === 'function') save(); } finally { aplicando = false; }
    if (de === 'mestre') toast('Ficha', avisoMestreMudou(sid, chaves.length));
    else if (de === 'nova') toast('Ficha', 'A sua ficha da sessão chegou neste aparelho.');
  }
  function enviarMinha(sid, dados, forca) {
    const st = PS[sid]; if (!st || !st.leu || st.indo || st.travado) return; // antes de ler a do servidor, não manda nada
    if (!forca && st.base && (!difere(st.base, dados).length || (fxVazia(dados) && !fxVazia(st.base)))) return;
    const ts = ultimoTs = Math.max(agora(), ultimoTs + 1), c = { ...carimbar() };
    st.indo = identidade(S.me, ts, dados); mandadas.add(st.indo);
    st.ref.set(comCarimbos({ dados, ts, por: S.me, nome: dados.NOME || '' }, c)).then(() => {
      st.indo = ''; st.falhas = 0;
      confirmado(c);
      if (PS[sid] === st) { guardarBase(sid, dados); if (difere(fichaLocal(), dados).length) agendarEnvio(); }
      const k = `cpr-com-ficha-enviada-${sid}`;
      let ja = null; try { ja = localStorage.getItem(k); localStorage.setItem(k, '1'); } catch { /* ok */ }
      if (!ja) toast('Ficha', 'Sua ficha agora aparece pro mestre da sessão. O que ele mudar chega aqui na hora.');
    }).catch((e) => {
      st.indo = ''; console.warn('ficha', e && e.code);
      if (!st.avisouErro) { st.avisouErro = true; toast('Ficha', 'Não consegui mandar sua ficha pro mestre. Confira a internet e recarregue a página.'); }
      if (++st.falhas <= 5) setTimeout(agendarEnvio, 5000 * st.falhas);
    });
  }
  function agendarEnvio() {
    clearTimeout(tPush);
    tPush = setTimeout(() => {
      const d = fichaLocal();
      for (const [sid, st] of Object.entries(PS)) if (st.adiado) recebeuMinha(sid, st.adiado); else enviarMinha(sid, d);
    }, 1200);
  }
  window.__cmFichasSync = () => Object.fromEntries(Object.entries(PS).map(([k, v]) => [k, !!v.base]));
  window.__fichaSalvouLocal = () => {
    const l = Object.values(PS);
    if (l.length || horasMem || localStorage.getItem(HORAS_KEY)) carimbar(); // também fora da sessão: a hora é a da mudança
    if (!l.length) return;
    if (!aplicando) for (const st of l) st.reenvios = 0;
    agendarEnvio();
  };

  // ----- mestre: abre uma ficha (de player, NPC ou monstro) na própria tela da ficha -----
  // As de player ficam na sessão (o player recebe as mudanças); as de NPC e monstro são só do mestre.
  const TIPOS_FICHA = { player: 'Player', demo: 'Player demo', npc: 'NPC', monstro: 'Monstro' };
  const fichaM = (id) => (S.d.fichasM || []).find((f) => f.id === id);
  const registroDe = (tipo, id) => (tipo === 'player' ? fichaDe(id) : fichaM(id));
  const refFicha = (tipo, id) => (tipo === 'player' ? dok('fichas', id) : dok('fichasMestre', id));
  function tituloFicha(tipo, id) {
    const d = ((registroDe(tipo, id) || {}).dados) || {};
    if (tipo === 'player') return d.NOME ? `${d.NOME} (${nome(id)})` : nome(id);
    return d.NOME || `${TIPOS_FICHA[tipo]} sem nome`;
  }
  const R = { tipo: null, id: null, ref: null, unsub: null, base: null, horas: null, pend: null, t: 0 };
