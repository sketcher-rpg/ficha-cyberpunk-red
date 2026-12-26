  // ---------- arquivos no servidor da sala: PDFs dos livros da mesa e imagens (servidor/src/arquivos.js) ----------
  // Com o servidor ligado (salaUrl), os livros e as imagens vão pra ele em vez do Firestore. Cada arquivo vai em pedaços
  // de 1 MB; o id é o SHA-256 da lista dos SHA-256 dos pedaços, então o mesmo livro enviado por outro mestre não sobe
  // de novo, e um envio que parou continua de onde estava. Livro: só quem é da mesa baixa, em blocos de 8 MB, 3 por vez.
  // Imagem nova tem id "i_<sha>"; as antigas (id do Firestore) o servidor traz do Firestore na primeira vez.
  const arquivos = (() => {
    const PEDACO = 1024 * 1024;
    const base = () => String((window.FIREBASE_CONFIG || {}).salaUrl || '').trim().replace(/\/+$/, '').replace(/^ws/, 'http');
    const ligado = () => salaAoVivo.ativo();
    const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const sha256 = async (d) => hex(await crypto.subtle.digest('SHA-256', d));
    const erroDe = (status) => ({ code: status === 429 ? 'cota_imagens' : status === 415 ? 'tipo_imagem' : status === 507 ? 'espaco_livros' : status === 403 || status === 401 || status === 400 || status === 413 ? 'invalid_argument' : status === 404 ? 'not-found' : 'unavailable', status });
    async function pedir(caminho, op = {}) {
      let tk = null; try { tk = await S.user.token(); } catch { /* sem login */ }
      if (!tk) throw erroDe(401);
      // sinal do App Check: o servidor repassa ao Firestore quando lê algo antigo em nome da pessoa
      let ac = null; try { ac = S.user.appCheck ? await S.user.appCheck() : null; } catch { /* desligado */ }
      let r;
      try { r = await fetch(base() + caminho, { ...op, headers: { ...(op.headers || {}), Authorization: 'Bearer ' + tk, ...(ac ? { 'X-Firebase-AppCheck': ac } : {}) } }); } catch { throw erroDe(0); }
      if (r.status === 507) throw { ...erroDe(507), ...(await r.json().catch(() => ({}))) }; // usado e limite
      if (!r.ok) throw erroDe(r.status);
      return r;
    }

    // envia (ou descobre que já está lá) e devolve o id; prog(0..1)
    // livro da mesa: sid e livro (o id na lista da sessão); imagem: sem os dois
    // imagem: com sid e sem livro (dentro da sala, só quem é da mesa envia; fora, a foto do perfil, só pequena)
    async function enviar(bytes, tipo, sid, prog, livro) {
      const u8 = new Uint8Array(bytes), n = Math.max(1, Math.ceil(u8.length / PEDACO));
      const pedacos = Array.from({ length: n }, (_, i) => u8.subarray(i * PEDACO, (i + 1) * PEDACO));
      const hashes = await Promise.all(pedacos.map((p) => sha256(p)));
      const id = await sha256(new TextEncoder().encode(hashes.join('')));
      const r = await pedir(`/arquivo/${id}/inicio${sid ? `?sala=${encodeURIComponent(sid)}${livro ? `&livro=${encodeURIComponent(livro)}` : ''}` : ''}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hashes, tamanho: u8.length, tipo }),
      });
      const { falta } = await r.json();
      let feitos = n - falta.length;
      if (prog) prog(feitos / n);
      for (const i of falta) {
        await pedir(`/arquivo/${id}/${i}`, { method: 'POST', body: pedacos[i].slice() });
        feitos++; if (prog) prog(feitos / n);
      }
      return id;
    }
    // os blocos vêm 3 por vez (o primeiro diz quantos são); um bloco que falhou tenta mais uma vez
    async function baixar(id, sid, prog) {
      const caminho = (b) => `/arquivo/${id}/bloco/${b}?sala=${encodeURIComponent(sid)}`;
      const pegar = async (b) => {
        try { return new Uint8Array(await (await pedir(caminho(b))).arrayBuffer()); } catch (e) {
          if (e && e.code !== 'unavailable') throw e;
          return new Uint8Array(await (await pedir(caminho(b))).arrayBuffer());
        }
      };
      const r0 = await pedir(caminho(0));
      const blocos = Number(r0.headers.get('X-Blocos')) || 1;
      const partes = new Array(blocos);
      partes[0] = new Uint8Array(await r0.arrayBuffer());
      let feitos = 1, prox = 1;
      if (prog) prog(feitos / blocos);
      const trabalhar = async () => {
        while (prox < blocos) { const b = prox++; partes[b] = await pegar(b); feitos++; if (prog) prog(feitos / blocos); }
      };
      await Promise.all(Array.from({ length: Math.min(3, blocos - 1) }, trabalhar));
      const out = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
      let pos = 0; for (const p of partes) { out.set(p, pos); pos += p.length; }
      return out.buffer;
    }
    // o mestre tirou o livro da sessão: o servidor apaga se nenhuma outra sessão usa
    const soltar = (id, sid, livro) => pedir(`/arquivo/${id}?sala=${encodeURIComponent(sid)}&livro=${encodeURIComponent(livro)}`, { method: 'DELETE' });

    async function enviarImagem(blob) {
      const tipo = /^image\/(jpeg|png|webp|gif|avif)$/.test(blob.type) ? blob.type : 'image/jpeg';
      return 'i_' + await enviar(await blob.arrayBuffer(), tipo, (S.sess && S.sess.id) || null);
    }
    // a imagem (nova ou antiga) como endereço pra <img>
    async function imagem(id) {
      const r = await pedir(/^i_[0-9a-f]{64}$/.test(id) ? `/img/${id.slice(2)}` : `/img/legado/${encodeURIComponent(id)}`);
      return URL.createObjectURL(await r.blob());
    }
    // quanto os livros do mestre ocupam no servidor, somando as sessões dele: { usado, limite } em bytes
    const espaco = async () => (await pedir('/espaco-livros')).json();
    // excluir conta: tudo o que a pessoa enviou (imagens e livros) perde ela como dona
    const apagarMeus = () => pedir('/apagar-arquivos', { method: 'POST' }).catch(() => {});

    return { ligado, enviar, baixar, soltar, espaco, enviarImagem, imagem, apagarMeus };
  })();
  window.__cmArquivos = arquivos;
