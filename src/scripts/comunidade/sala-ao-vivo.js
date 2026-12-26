  // ---------- SALA AO VIVO (servidor da sala, na Cloudflare: pasta servidor/) ----------
  // Com FIREBASE_CONFIG.salaUrl preenchido, o que é ao vivo na sessão passa pelo servidor da sala, em vez de ler e
  // gravar no Firestore: o chat da mesa, o quadro da História e os "documentos" da mesa (cópia da ficha de cada
  // player, fichas e estado do mestre, alertas, ataques e o "ao vivo": em qual ficha o mestre está, o campo que ele
  // aponta). Chega na hora pra todo mundo e não gasta leitura do banco. Vazio = tudo no Firestore.
  // O servidor confere o login (token do Firebase) e se a pessoa está liberada na mesa, igual às regras do banco.
  //
  // Uma conexão por sessão: a da sala aberta e, pro player, as das outras sessões em que ele está (a ficha dele vai
  // pra todas, e alertas e ataques chegam de todas). Uma conexão fica aberta enquanto alguém usa (a sala aberta ou
  // um ouvinte). Os documentos imitam o jeito do Firestore — doc(id).onSnapshot/get/set/update/delete e
  // where/orderBy/limit/add na coleção —, então o resto do site usa igual (dados.js escolhe um ou outro).
  const salaAoVivo = (() => {
    const RELIGAR_S = [1, 2, 5, 10, 20, 30, 60];
    const PING_MS = 45000, RENOVAR_MS = 40 * 60000, ESPERA_MS = 8000;
    const base = () => String((window.FIREBASE_CONFIG || {}).salaUrl || '').trim().replace(/\/+$/, '');
    const ativo = () => !!base() && !!(S.user && S.user.token);
    const erroDe = (codigo) => ({ code: codigo === 'sem-permissao' || codigo === 'sem-acesso' ? 'invalid_argument' : codigo === 'devagar' ? 'resource_exhausted' : codigo === 'cheio' ? 'quota_exceeded' : codigo === 'nao-existe' ? 'not-found' : 'unavailable', sala: codigo });
    const token = async (forcar) => { try { return await S.user.token(forcar); } catch { return null; } };
    // sinal do App Check: o servidor repassa ao Firestore quando lê em nome da pessoa (null quando está desligado)
    const appCheck = async () => { try { return S.user.appCheck ? await S.user.appCheck() : null; } catch { return null; } };
    const comAppCheck = async (h) => { const ac = await appCheck(); return ac ? { ...h, 'X-Firebase-AppCheck': ac } : h; };
    const copia = (x) => (x === undefined || x === null ? x : typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));
    const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
    const conexoes = new Map(); // sid → Conexao
    let salaSid = null; // a sessão aberta: o chat e o quadro dela vão pro S.d
    let refN = 0;

    // ---------- leitura dos documentos, no formato do Firestore ----------
    const snapDoc = (id, d) => ({ id, exists: d !== undefined, data: () => copia(d), metadata: { hasPendingWrites: false, fromCache: false } });
    function snapCol(cx, c, q) {
      const pre = c + '/';
      let l = [];
      for (const [k, d] of cx.docs) if (k.startsWith(pre)) l.push([k.slice(pre.length), d]);
      for (const [campo, v] of q.filtros || []) l = l.filter(([, d]) => d && d[campo] === v);
      if (q.ordem) {
        const [campo, s] = q.ordem, val = (x) => (x[1] && x[1][campo] !== undefined ? x[1][campo] : 0);
        l.sort((a, b) => (val(a) > val(b) ? s : val(a) < val(b) ? -s : 0));
      }
      if (q.limite) l = l.slice(0, q.limite);
      const docs = l.map(([id, d]) => snapDoc(id, d));
      return { docs, size: docs.length, empty: !docs.length, forEach: (f) => docs.forEach(f) };
    }
    const disparar = (cx, o) => { try { o.fn(o.id !== undefined ? snapDoc(o.id, cx.docs.get(o.c + '/' + o.id)) : snapCol(cx, o.c, o.q || {})); } catch (e) { console.error('sala', e); } };

    class Conexao {
      constructor(sid) {
        Object.assign(this, { sid, ws: null, pronto: false, parado: false, tent: 0, abrindo: false, semLogin: false, semAcesso: 0, usos: 0, tRe: 0, tPing: 0, tRen: 0 });
        this.pendentes = new Map(); // ref → { ok, falha, t }
        this.esperando = []; // quem quer mandar enquanto a conexão volta
        this.chat = []; this.quadro = []; this.quadroConf = null; this.carregou = false; this.chegando = null;
        this.gravando = new Map(); // "col/id" → a última gravação daqui ainda sem confirmação
        this.docs = new Map(); this.docsProntos = false; this.chegandoDocs = null; // "col/id" → dados
        this.ouvintes = new Set();
      }
      ehSala() { return this.sid === salaSid; }
      usar() { this.usos++; this.parado = false; if (!this.ws) { clearTimeout(this.tRe); this.conectar(); } }
      soltar() { this.usos = Math.max(0, this.usos - 1); if (!this.usos) this.fechar(); }
      fechar() {
        this.parado = true; this.limparTimers(); this.falharTudo('conexao');
        if (this.ws) { const w = this.ws; this.ws = null; try { w.onclose = null; w.close(1000, 'saiu'); } catch { /* ok */ } }
        if (conexoes.get(this.sid) === this) conexoes.delete(this.sid);
      }
      limparTimers() { clearTimeout(this.tRe); clearInterval(this.tPing); clearInterval(this.tRen); this.tRe = this.tPing = this.tRen = 0; }
      falharTudo(codigo) {
        for (const p of this.pendentes.values()) { clearTimeout(p.t); p.falha(erroDe(codigo)); }
        this.pendentes.clear();
        this.esperando.splice(0).forEach((w) => w(false));
      }
      religar(espera) {
        clearTimeout(this.tRe);
        if (this.parado) return;
        this.tRe = setTimeout(() => this.conectar(), (espera !== undefined ? espera : RELIGAR_S[Math.min(this.tent++, RELIGAR_S.length - 1)]) * 1000);
      }
      mandar(obj) { try { this.ws.send(JSON.stringify(obj)); return true; } catch { return false; } }
      // o login vai junto com o pedido de conexão, na lista de "protocolos" (o navegador não deixa pôr cabeçalho): sem
      // ele o servidor nem abre a sala. Se a conexão nem abre, a tentativa seguinte vai sem ele (semLogin): é o que o
      // servidor de antes de 25/12/2026 entende, enquanto o site novo já subiu e o servidor novo ainda não
      async conectar() {
        if (this.parado || this.abrindo || !ativo()) return;
        this.abrindo = true;
        let t = 0;
        const tk = await Promise.race([token(this.tent > 2), new Promise((r) => { t = setTimeout(() => r(null), ESPERA_MS); })]);
        clearTimeout(t); this.abrindo = false;
        if (this.parado || !ativo()) return;
        if (!tk) { this.religar(); return; }
        if (this.ws) { try { this.ws.onclose = null; this.ws.close(1000, 'religar'); } catch { /* ok */ } }
        let w, abriu = false;
        const url = base() + '/sala/' + encodeURIComponent(this.sid);
        try { w = this.semLogin ? new WebSocket(url) : new WebSocket(url, ['sketcher', 'login.' + tk]); } catch { this.religar(); return; }
        this.ws = w; this.pronto = false;
        w.onopen = async () => {
          abriu = true; this.semLogin = false;
          const ac = await appCheck();
          if (this.ws !== w) return;
          this.mandar(ac ? { t: 'oi', token: tk, ac } : { t: 'oi', token: tk });
        };
        w.onmessage = (ev) => { if (this.ws === w) this.receber(ev.data); };
        w.onclose = (ev) => {
          if (this.ws !== w) return;
          if (!abriu) this.semLogin = !this.semLogin;
          this.ws = null; this.pronto = false; this.chegando = null; this.chegandoDocs = null; this.limparTimers();
          this.falharTudo('conexao');
          if (ev.code === 4004) { this.parado = true; return; } // a sala foi apagada
          if (ev.code === 4003) { if (this.semAcesso++ < 3) this.religar(65); return; } // ainda sem acesso: o mestre pode aprovar já já
          this.religar();
        };
      }
      // o chat e o quadro da sala aberta vão pro S.d (os de uma conexão de fundo ficam guardados aqui)
      publicar() {
        if (!this.ehSala() || !this.carregou) return;
        S.d.chat = this.chat; S.d.quadro = this.quadro; S.d.quadroConf = this.quadroConf;
        ['chat', 'quadro', 'quadroConf'].forEach((k) => S.carregou.add(k));
        S.lento = false;
        mudou();
      }
      avisarDocs(c, id) {
        if (!this.docsProntos) return;
        for (const o of this.ouvintes) if (o.c === c && (o.id === undefined || o.id === id)) disparar(this, o);
      }
      receber(bruto) {
        let d; try { d = JSON.parse(bruto); } catch { return; }
        if (!d || typeof d.t !== 'string') return;
        switch (d.t) {
          case 'ok':
            this.pronto = true; this.tent = 0; this.semAcesso = 0;
            this.chat = Array.isArray(d.chat) ? d.chat : [];
            this.quadroConf = d.quadroConf || null;
            this.importados = d.importados || null; // o que o servidor já trouxe do Firestore
            this.chegando = []; this.chegandoDocs = [];
            clearInterval(this.tPing); this.tPing = setInterval(() => { if (this.ws && this.ws.readyState === 1) this.ws.send('{"t":"ping"}'); }, PING_MS);
            clearInterval(this.tRen); this.tRen = setInterval(() => this.renovar(), RENOVAR_MS);
            this.esperando.splice(0).forEach((w) => w(true));
            break;
          case 'chat': {
            const m = d.msg; if (!m || !m.id) return;
            const l = this.chat.filter((x) => x.id !== m.id);
            l.push(m); l.sort((a, b) => (a.ts || 0) - (b.ts || 0));
            this.chat = l.slice(-CHAT_LIM); this.publicar();
            break;
          }
          case 'chat-':
            this.chat = this.chat.filter((x) => x.id !== d.id); this.publicar();
            break;
          case 'chat~': // reações de uma mensagem ({ uid: ícone })
            this.chat = this.chat.map((x) => (x.id === d.id ? { ...x, reac: d.reac || {} } : x)); this.publicar();
            break;
          // quadro da História: chega em pedaços ao entrar; depois, cada coisa nova, mexida ou apagada
          case 'quadro':
            if (!this.chegando) this.chegando = [];
            this.chegando.push(...(Array.isArray(d.itens) ? d.itens : []));
            if (d.fim) { this.quadro = this.chegando; this.chegando = null; this.carregou = true; this.publicar(); }
            break;
          case 'quadro+':
            if (d.item && d.item.id) { this.quadro = this.quadro.filter((x) => x.id !== d.item.id).concat(d.item); this.publicar(); }
            break;
          case 'quadro~':
            this.quadro = this.quadro.map((x) => (x.id === d.id ? { ...x, ...(d.campos || {}) } : x)); this.publicar();
            break;
          case 'quadro-':
            this.quadro = this.quadro.filter((x) => x.id !== d.id); this.publicar();
            break;
          case 'laser': // não fica guardado: só desenha (historia.js)
            if (this.ehSala()) laserChegou(d);
            break;
          case 'quadro-conf':
            this.quadroConf = d.conf || null; this.publicar();
            break;
          // documentos: chegam em pedaços ao entrar (só o que a pessoa pode ler); depois, cada mudança
          case 'docs':
            if (!this.chegandoDocs) this.chegandoDocs = [];
            this.chegandoDocs.push(...(Array.isArray(d.itens) ? d.itens : []));
            if (d.fim) {
              this.docs = new Map(this.chegandoDocs.map((x) => [x.c + '/' + x.id, x.d]));
              this.chegandoDocs = null; this.docsProntos = true;
              for (const o of this.ouvintes) disparar(this, o);
            }
            break;
          case 'doc':
            if (!d.c || !d.id) return;
            if (d.d === null || d.d === undefined) this.docs.delete(d.c + '/' + d.id); else this.docs.set(d.c + '/' + d.id, d.d);
            this.avisarDocs(d.c, d.id);
            break;
          case 'feito': {
            const p = this.pendentes.get(d.ref); if (!p) return;
            this.pendentes.delete(d.ref); clearTimeout(p.t); p.ok(d);
            break;
          }
          case 'erro': {
            if (d.codigo === 'renovar') this.renovar();
            const p = d.ref && this.pendentes.get(d.ref);
            if (p) { this.pendentes.delete(d.ref); clearTimeout(p.t); p.falha(erroDe(d.codigo)); }
            break;
          }
          case 'sala-apagada': this.parado = true; break;
          default: break;
        }
      }
      // o token do login vale 1 hora: manda um novo antes de vencer
      async renovar() {
        const tk = await token(false);
        const ac = tk ? await appCheck() : null;
        if (tk && this.ws && this.pronto) this.mandar(ac ? { t: 'oi', token: tk, ac } : { t: 'oi', token: tk });
      }
      // espera a conexão (que pode estar voltando) por alguns segundos
      conectada() {
        if (this.pronto && this.ws && this.ws.readyState === 1) return Promise.resolve(true);
        if (this.parado) return Promise.resolve(false);
        if (!this.ws) { clearTimeout(this.tRe); this.conectar(); }
        return new Promise((res) => {
          const t = setTimeout(() => { const i = this.esperando.indexOf(f); if (i >= 0) this.esperando.splice(i, 1); res(false); }, ESPERA_MS);
          const f = (ok) => { clearTimeout(t); res(ok); };
          this.esperando.push(f);
        });
      }
      // manda e espera a confirmação; falha vira o mesmo erro do Firestore (o salvar() mostra o aviso certo)
      async enviar(d) {
        if (!(await this.conectada())) throw erroDe('conexao');
        const ref = 'r' + (++refN);
        return new Promise((ok, falha) => {
          const t = setTimeout(() => { this.pendentes.delete(ref); falha(erroDe('conexao')); }, ESPERA_MS);
          this.pendentes.set(ref, { ok, falha, t });
          if (!this.mandar({ ...d, ref })) { this.pendentes.delete(ref); clearTimeout(t); falha(erroDe('conexao')); }
        });
      }
      // grava um documento: a tela muda na hora e volta atrás se o servidor recusar
      async gravar(op, c, id, d, novo) {
        const k = c + '/' + id, antes = this.docs.get(k);
        if (op === 'update' && antes === undefined && this.docsProntos) throw { code: 'not-found' };
        const depois = op === 'delete' ? undefined : op === 'set' ? copia(d) : { ...(antes || {}), ...copia(d) };
        const por = (v) => { if (v === undefined) this.docs.delete(k); else this.docs.set(k, v); this.avisarDocs(c, id); };
        por(depois); this.gravando.set(k, depois);
        try {
          await this.enviar({ t: 'doc', op, c, id, d: op === 'delete' ? undefined : d, novo: novo || undefined });
          // o que chegou antes desta confirmação é mais velho que ela (o eco da gravação anterior, por exemplo): sem isto,
          // a mudança seguinte partia da versão velha e desfazia esta
          if (op === 'set' && this.gravando.get(k) === depois && this.docs.get(k) !== depois) por(depois);
        } catch (e) { por(antes); throw e; } finally { if (this.gravando.get(k) === depois) this.gravando.delete(k); }
      }
    }
    const conexao = (sid) => { let cx = conexoes.get(sid); if (!cx) { cx = new Conexao(sid); conexoes.set(sid, cx); } return cx; };

    // ---------- documentos: o mesmo jeito do Firestore ----------
    function ouvir(sid, o) {
      const cx = conexao(sid);
      cx.ouvintes.add(o); cx.usar();
      if (cx.docsProntos) disparar(cx, o);
      let ativoOuv = true;
      return () => { if (!ativoOuv) return; ativoOuv = false; cx.ouvintes.delete(o); cx.soltar(); };
    }
    function lerUmaVez(sid, o) {
      return new Promise((ok, falha) => {
        let un = null;
        const t = setTimeout(() => { if (un) un(); falha(erroDe('conexao')); }, ESPERA_MS);
        un = ouvir(sid, { ...o, fn: (s) => { clearTimeout(t); setTimeout(() => un && un(), 0); ok(s); } });
      });
    }
    async function gravar(sid, op, c, id, d, novo) {
      const cx = conexao(sid); cx.usar();
      try { await cx.gravar(op, c, id, d, novo); } finally { cx.soltar(); }
    }
    function doc(sid, c, id) {
      return {
        id,
        onSnapshot: (fn, erro) => ouvir(sid, { c, id, fn, erro }),
        get: () => lerUmaVez(sid, { c, id }),
        set: (d, op) => gravar(sid, op && op.merge ? 'merge' : 'set', c, id, d),
        update: (d) => gravar(sid, 'update', c, id, d),
        delete: () => gravar(sid, 'delete', c, id),
      };
    }
    function col(sid, c, q = {}) {
      return {
        // só "==" (é o que o site usa)
        where: (campo, _op, v) => col(sid, c, { ...q, filtros: [...(q.filtros || []), [campo, v]] }),
        orderBy: (campo, dir) => col(sid, c, { ...q, ordem: [campo, dir === 'desc' ? -1 : 1] }),
        limit: (n) => col(sid, c, { ...q, limite: n }),
        doc: (id) => doc(sid, c, id),
        onSnapshot: (fn, erro) => ouvir(sid, { c, q, fn, erro }),
        get: () => lerUmaVez(sid, { c, q }),
        add: async (d) => { const id = novoId(); await gravar(sid, 'set', c, id, d, true); return doc(sid, c, id); },
      };
    }

    // ---------- a sala aberta ----------
    function entrar(id) {
      if (!ativo()) return false;
      if (salaSid === id) return true;
      sair();
      salaSid = id;
      const cx = conexao(id); cx.usar(); cx.publicar();
      return true;
    }
    function sair() {
      const cx = salaSid && conexoes.get(salaSid);
      salaSid = null;
      if (cx) cx.soltar();
    }
    const daSala = () => (salaSid ? conexao(salaSid) : null);
    async function enviar(d) { const cx = daSala(); if (!cx) throw erroDe('conexao'); return cx.enviar(d); }
    // manda sem esperar resposta (o laser): se a conexão não está pronta, é jogado fora
    function soltar(d) { const cx = daSala(); if (cx && cx.pronto) cx.mandar(d); }
    // o quadro mexido aqui na tela (antes de o servidor confirmar)
    function mexerQuadro(fn) { const cx = daSala(); if (cx) { cx.quadro = fn(cx.quadro); cx.publicar(); } }
    function quadroConfLocal(conf) { const cx = daSala(); if (cx) { cx.quadroConf = conf; cx.publicar(); } }
    // o chat mexido aqui na tela (a reação aparece na hora; o servidor confirma ou corrige)
    function mexerChat(fn) { const cx = daSala(); if (cx) { cx.chat = fn(cx.chat); cx.publicar(); } }

    // excluir conta: o servidor apaga o que a pessoa escreveu (ou a sala inteira, se for o mestre dono)
    async function apagar(qual, id) {
      if (!base() || !S.user || !S.user.token) return;
      const tk = await token(false); if (!tk) return;
      const url = base().replace(/^ws/, 'http') + '/sala/' + encodeURIComponent(id) + '/' + qual;
      try { await fetch(url, { method: 'POST', headers: await comAppCheck({ Authorization: 'Bearer ' + tk }) }); } catch { /* segue */ }
    }

    // várias gravações seguidas numa sessão que não é a aberta (a cidade de exemplo de uma sessão nova), numa conexão só
    async function com(sid, fn) {
      const cx = conexao(sid); cx.usar();
      try { return await fn((d) => cx.enviar(d)); } finally { cx.soltar(); }
    }

    // o mestre tirou alguém da mesa (já gravado no Firestore): o servidor fecha as conexões dessa pessoa na hora.
    // Usa a conexão da sessão (abre uma se o mestre não está na sala) e não trava a tela se falhar
    async function expulsar(sid, uid) {
      if (!ativo() || !sid || !uid) return false;
      const cx = conexao(sid); cx.usar();
      try { await cx.enviar({ t: 'expulsar', uid }); return true; } catch { return false; } finally { cx.soltar(); }
    }

    // a aba volta do segundo plano (celular dormiu) ou a internet volta: reconecta na hora
    const reconectar = () => { for (const cx of conexoes.values()) if (!cx.parado && !cx.ws) { clearTimeout(cx.tRe); cx.conectar(); } };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reconectar(); });
    addEventListener('online', reconectar);

    return {
      ativo, entrar, sair, enviar, soltar, doc, col, mexerQuadro, quadroConfLocal, mexerChat, expulsar, com,
      apagarMeus: (id) => apagar('apagar-meus', id), apagarSala: (id) => apagar('apagar-sala', id),
      pronto: () => { const cx = daSala(); return !!(cx && cx.pronto); },
      importados: () => { const cx = daSala(); return (cx && cx.importados) || null; },
      conexoes: () => [...conexoes.keys()],
    };
  })();
  window.__cmSala = salaAoVivo; // testes
