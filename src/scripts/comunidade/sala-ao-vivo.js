  // ---------- SALA AO VIVO (servidor da sala, na Cloudflare: pasta servidor/) ----------
  // Com FIREBASE_CONFIG.salaUrl preenchido, o chat da mesa e o quadro da História passam por uma conexão só com o
  // servidor da sala, em vez de ler e gravar no Firestore: chega na hora pra todo mundo e não gasta leitura do banco.
  // Vazio = tudo no Firestore.
  // O servidor confere o login (token do Firebase) e se a pessoa está liberada na mesa, igual às regras do banco.
  const salaAoVivo = (() => {
    const RELIGAR_S = [1, 2, 5, 10, 20, 30, 60];
    const PING_MS = 45000, RENOVAR_MS = 40 * 60000, ESPERA_MS = 8000;
    let ws = null, sid = null, pronto = false, parado = false, tent = 0, semAcesso = 0;
    let tRe = 0, tPing = 0, tRen = 0, refN = 0, chegando = null; // chegando: o quadro vindo em pedaços
    const pendentes = new Map(); // ref → { ok, falha, t }
    const esperando = []; // quem quer mandar enquanto a conexão volta

    const base = () => String((window.FIREBASE_CONFIG || {}).salaUrl || '').trim().replace(/\/+$/, '');
    const ativo = () => !!base() && !!(S.user && S.user.token);
    const erroDe = (codigo) => ({ code: codigo === 'sem-permissao' || codigo === 'sem-acesso' ? 'invalid_argument' : codigo === 'devagar' ? 'resource_exhausted' : codigo === 'cheio' ? 'quota_exceeded' : 'unavailable', sala: codigo });
    const token = async (forcar) => { try { return await S.user.token(forcar); } catch { return null; } };
    const mandar = (obj) => { try { ws.send(JSON.stringify(obj)); return true; } catch { return false; } };

    function limparTimers() { clearTimeout(tRe); clearInterval(tPing); clearInterval(tRen); tRe = tPing = tRen = 0; }
    function falharTudo(codigo) {
      for (const p of pendentes.values()) { clearTimeout(p.t); p.falha(erroDe(codigo)); }
      pendentes.clear();
      esperando.splice(0).forEach((w) => w(false));
    }
    function religar(espera) {
      clearTimeout(tRe);
      if (parado || !sid) return;
      tRe = setTimeout(conectar, (espera !== undefined ? espera : RELIGAR_S[Math.min(tent++, RELIGAR_S.length - 1)]) * 1000);
    }

    function conectar() {
      if (parado || !sid || !ativo()) return;
      if (ws) { try { ws.onclose = null; ws.close(1000, 'religar'); } catch { /* ok */ } }
      const meu = sid;
      let w;
      try { w = new WebSocket(base() + '/sala/' + encodeURIComponent(meu)); } catch { religar(); return; }
      ws = w; pronto = false;
      w.onopen = async () => {
        const tk = await token(tent > 2);
        if (ws !== w) return;
        if (!tk) { try { w.close(1000, 'sem-login'); } catch { /* ok */ } return; }
        mandar({ t: 'oi', token: tk });
      };
      w.onmessage = (ev) => { if (ws === w) receber(ev.data); };
      w.onclose = (ev) => {
        if (ws !== w) return;
        ws = null; pronto = false; chegando = null; limparTimers();
        falharTudo('conexao');
        if (ev.code === 4004) { parado = true; return; } // a sala foi apagada
        if (ev.code === 4003) { if (semAcesso++ < 3) religar(65); return; } // ainda sem acesso: o mestre pode aprovar já já
        religar();
      };
    }

    function receber(bruto) {
      let d; try { d = JSON.parse(bruto); } catch { return; }
      if (!d || typeof d.t !== 'string') return;
      switch (d.t) {
        case 'ok':
          pronto = true; tent = 0; semAcesso = 0;
          S.d.chat = Array.isArray(d.chat) ? d.chat : [];
          S.d.quadroConf = d.quadroConf || null;
          S.carregou.add('chat'); S.carregou.add('quadroConf'); S.lento = false;
          chegando = [];
          clearInterval(tPing); tPing = setInterval(() => { if (ws && ws.readyState === 1) ws.send('{"t":"ping"}'); }, PING_MS);
          clearInterval(tRen); tRen = setInterval(renovar, RENOVAR_MS);
          esperando.splice(0).forEach((w) => w(true));
          mudou();
          break;
        case 'chat': {
          const m = d.msg; if (!m || !m.id) return;
          const l = (S.d.chat || []).filter((x) => x.id !== m.id);
          l.push(m); l.sort((a, b) => (a.ts || 0) - (b.ts || 0));
          S.d.chat = l.slice(-CHAT_LIM);
          mudou();
          break;
        }
        case 'chat-':
          S.d.chat = (S.d.chat || []).filter((x) => x.id !== d.id);
          mudou();
          break;
        // quadro da História: chega em pedaços ao entrar; depois, cada coisa nova, mexida ou apagada
        case 'quadro':
          if (!chegando) chegando = [];
          chegando.push(...(Array.isArray(d.itens) ? d.itens : []));
          if (d.fim) { S.d.quadro = chegando; chegando = null; S.carregou.add('quadro'); mudou(); }
          break;
        case 'quadro+':
          if (d.item && d.item.id) { S.d.quadro = (S.d.quadro || []).filter((x) => x.id !== d.item.id).concat(d.item); mudou(); }
          break;
        case 'quadro~':
          S.d.quadro = (S.d.quadro || []).map((x) => (x.id === d.id ? { ...x, ...(d.campos || {}) } : x)); mudou();
          break;
        case 'quadro-':
          S.d.quadro = (S.d.quadro || []).filter((x) => x.id !== d.id); mudou();
          break;
        case 'quadro-conf':
          S.d.quadroConf = d.conf || null; mudou();
          break;
        case 'feito': {
          const p = pendentes.get(d.ref); if (!p) return;
          pendentes.delete(d.ref); clearTimeout(p.t); p.ok(d);
          break;
        }
        case 'erro': {
          if (d.codigo === 'renovar') { renovar(); }
          const p = d.ref && pendentes.get(d.ref);
          if (p) { pendentes.delete(d.ref); clearTimeout(p.t); p.falha(erroDe(d.codigo)); }
          break;
        }
        case 'sala-apagada': parado = true; break;
        default: break;
      }
    }

    // o token do login vale 1 hora: manda um novo antes de vencer
    async function renovar() {
      const tk = await token(false);
      if (tk && ws && pronto) mandar({ t: 'oi', token: tk });
    }

    // espera a conexão (que pode estar voltando) por alguns segundos
    function conectada() {
      if (pronto && ws && ws.readyState === 1) return Promise.resolve(true);
      if (parado || !sid) return Promise.resolve(false);
      if (!ws) { clearTimeout(tRe); conectar(); }
      return new Promise((res) => {
        const t = setTimeout(() => { const i = esperando.indexOf(f); if (i >= 0) esperando.splice(i, 1); res(false); }, ESPERA_MS);
        const f = (ok) => { clearTimeout(t); res(ok); };
        esperando.push(f);
      });
    }

    // manda e espera a confirmação; falha vira o mesmo erro do Firestore (o salvar() mostra o aviso certo)
    async function enviar(d) {
      if (!(await conectada())) throw erroDe('conexao');
      const ref = 'r' + (++refN);
      return new Promise((ok, falha) => {
        const t = setTimeout(() => { pendentes.delete(ref); falha(erroDe('conexao')); }, ESPERA_MS);
        pendentes.set(ref, { ok, falha, t });
        if (!mandar({ ...d, ref })) { pendentes.delete(ref); clearTimeout(t); falha(erroDe('conexao')); }
      });
    }

    function entrar(id) {
      if (!ativo()) return false;
      if (sid === id && ws) return true;
      sair();
      sid = id; parado = false; tent = 0; semAcesso = 0;
      conectar();
      return true;
    }
    function sair() {
      sid = null; pronto = false; chegando = null; limparTimers(); falharTudo('conexao');
      if (ws) { const w = ws; ws = null; try { w.onclose = null; w.close(1000, 'saiu'); } catch { /* ok */ } }
    }

    // excluir conta: o servidor apaga o que a pessoa escreveu (ou a sala inteira, se for o mestre dono)
    async function apagar(qual, id) {
      if (!base() || !S.user || !S.user.token) return;
      const tk = await token(false); if (!tk) return;
      const url = base().replace(/^ws/, 'http') + '/sala/' + encodeURIComponent(id) + '/' + qual;
      try { await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + tk } }); } catch { /* segue */ }
    }

    // a aba volta do segundo plano (celular dormiu): reconecta na hora
    document.addEventListener('visibilitychange', () => { if (!document.hidden && sid && !parado && !ws) { clearTimeout(tRe); conectar(); } });
    addEventListener('online', () => { if (sid && !parado && !ws) { clearTimeout(tRe); conectar(); } });

    return { ativo, entrar, sair, enviar, apagarMeus: (id) => apagar('apagar-meus', id), apagarSala: (id) => apagar('apagar-sala', id), pronto: () => pronto };
  })();
  window.__cmSala = salaAoVivo; // testes
