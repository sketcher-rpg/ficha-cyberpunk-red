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

  // ----- player: manda a própria ficha e recebe o que o mestre mudou -----
  // A pessoa pode ter a mesma conta em dois aparelhos, cada um com a ficha no navegador dele. `base` é a última ficha que
  // este aparelho e o servidor tinham igual: comparando com ela dá pra saber o que mudou aqui e o que mudou lá, e juntar
  // os dois. Ficha vazia nunca vai por cima de uma preenchida; quando uma preenchida ia ser trocada por outra, a daqui
  // vai antes pra lista da página Fichas (fichas-guardadas.js).
  const PS = {}; // sid -> { ref, base, unsub, leu, indo, ... }
  const TROCA_GRANDE = 8; // campos preenchidos que mudam de uma vez: já é outra ficha, guarda a daqui antes
  const meusTs = new Set(); // o que esta aba mandou (o servidor devolve pra ela também)
  let tPush = 0, ultimoTs = 0, aplicando = false, adotada = null;
  const cheio = (v) => v !== '' && v !== false && v !== undefined && v !== null;
  const BASE_KEY = (sid) => `cpr-ficha-base-${sid}-${S.me}`;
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
      const st = PS[sid] = { ref: naSessao(sid, 'fichas').doc(S.me), base, unsub: () => {}, leu: false, indo: 0, vistos: new Set(), ultimo: '', reenvios: 0, falhas: 0 };
      const us = [st.ref.onSnapshot((s) => recebeuMinha(sid, s), () => {}),
        naSessao(sid, 'alertas').orderBy('ts', 'desc').limit(3).onSnapshot((q) => recebeuAlertas(sid, q), () => {}),
        naSessao(sid, 'ataques').where('alvo', '==', S.me).onSnapshot((q) => recebeuAtaques(sid, q), () => {})];
      st.unsub = () => us.forEach((f) => f());
    }
  }
  // escolheu Player (ou saiu): num aparelho em que nada mais chega do banco, sem isto a ficha só ligaria ao entrar na sala
  addEventListener('cm-papel', () => setTimeout(sincFichas, 0));
  function guardarBase(sid, d) {
    const st = PS[sid]; if (!st) return;
    st.base = assinatura(d);
    try { localStorage.setItem(BASE_KEY(sid), JSON.stringify(st.base)); } catch { /* cheio: fica só na memória */ }
  }
  function recebeuMinha(sid, s) {
    const st = PS[sid]; if (!st) return;
    if (!s.exists) { st.leu = true; enviarMinha(sid, fichaLocal(), true); return; }
    const d = s.data() || {}, remoto = d.dados || {}, meu = d.por === S.me || !d.por, chave = `${d.por}:${d.ts}`;
    if (meu && st.indo && d.ts === st.indo) return; // a minha, ainda indo: vale quando o servidor confirmar
    if (d.ts && st.vistos.has(chave) && st.ultimo !== chave) return; // uma antiga que voltou porque um envio falhou
    if (window.__fichaRemota || !window.__fichaAplicar) { st.adiado = s; return; } // outra ficha na tela: junta depois
    Object.assign(st, { leu: true, adiado: null, travado: false, ultimo: chave }); st.vistos.add(chave);
    const local = fichaLocal(), difs = difere(local, remoto);
    if (!difs.length || (meu && meusTs.has(d.ts))) {
      guardarBase(sid, remoto);
      if (difs.length) agendarEnvio();
      return;
    }
    const vazia = fxVazia(local);
    if (vazia && st.base && !fxVazia(st.base)) return; // limpou a ficha aqui: a do servidor fica até escrever uma nova
    if (meu && !vazia && fxVazia(remoto)) { guardarBase(sid, remoto); reenviar(sid, local); return; } // aparelho vazio apagou a de lá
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
      const aqui = new Set(difere(st.base, local)), la = new Set(difere(st.base, remoto));
      const choque = naoDigitando(difs.filter((k) => aqui.has(k) && la.has(k)));
      copiar = meu && choque.length > 0; // o mesmo campo mudou nos dois aparelhos
      if (!(copiar && choque.includes('NOME'))) mud = difs.filter((k) => la.has(k)); // nome diferente nos dois = duas fichas: não mistura
    }
    const troca = naoDigitando(mud), some = troca.filter((k) => cheio(local[k])).length;
    if (some >= (copiar ? 1 : TROCA_GRANDE) && !guardarCopia(sid, window.__fichaLocal())) return;
    if (troca.length) {
      aplicarNaMinha(remoto, troca, sid, vazia ? 'nova' : meu ? 'minha' : 'mestre');
      if (!difere(local, fichaLocal()).length) { travar(sid); return; } // não coube no navegador
    }
    if (mud === difs) adotada = { dados: assinatura(fichaLocal()), ts: d.ts || 0 };
    guardarBase(sid, remoto);
    const agoraLocal = fichaLocal();
    if (difere(agoraLocal, remoto).length) reenviar(sid, agoraLocal); // o que mudei aqui e o servidor ainda não tem
  }
  // resposta automática ao que chegou: poucas seguidas, pra dois aparelhos nunca ficarem regravando um por cima do outro
  // (a página antiga aberta em outro aparelho ainda faz isso). Mexer na ficha zera a conta.
  function reenviar(sid, dados) { if (++PS[sid].reenvios <= 4) enviarMinha(sid, dados); }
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
    const ts = ultimoTs = Math.max(agora(), ultimoTs + 1);
    meusTs.add(ts); st.indo = ts;
    st.ref.set({ dados, ts, por: S.me, nome: dados.NOME || '' }).then(() => {
      st.indo = 0; st.falhas = 0;
      if (PS[sid] === st) { guardarBase(sid, dados); if (difere(fichaLocal(), dados).length) agendarEnvio(); }
      const k = `cpr-com-ficha-enviada-${sid}`;
      let ja = null; try { ja = localStorage.getItem(k); localStorage.setItem(k, '1'); } catch { /* ok */ }
      if (!ja) toast('Ficha', 'Sua ficha agora aparece pro mestre da sessão. O que ele mudar chega aqui na hora.');
    }).catch((e) => {
      st.indo = 0; console.warn('ficha', e && e.code);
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
    const l = Object.values(PS); if (!l.length) return;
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
  const R = { tipo: null, id: null, ref: null, unsub: null, base: null, pend: null, t: 0 };
