  // ---------- arquivos no servidor da sala: PDFs dos livros da mesa e imagens (servidor/src/arquivos.js) ----------
  // Com o servidor ligado (salaUrl), os livros e as imagens vão pra ele em vez do Firestore. Cada arquivo vai em pedaços
  // de 1 MB; o id é o SHA-256 da lista dos SHA-256 dos pedaços, então o mesmo livro enviado por outro mestre não sobe
  // de novo, e um envio que parou continua de onde estava. Livro: só quem é da mesa baixa, em blocos de 8 MB.
  // Imagem nova tem id "i_<sha>"; as antigas (id do Firestore) o servidor traz do Firestore na primeira vez.
  const arquivos = (() => {
    const PEDACO = 1024 * 1024;
    const base = () => String((window.FIREBASE_CONFIG || {}).salaUrl || '').trim().replace(/\/+$/, '').replace(/^ws/, 'http');
    const ligado = () => salaAoVivo.ativo();
    const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const sha256 = async (d) => hex(await crypto.subtle.digest('SHA-256', d));
    const erroDe = (status) => ({ code: status === 403 || status === 401 || status === 400 || status === 413 ? 'invalid_argument' : status === 404 ? 'not-found' : 'unavailable', status });
    async function pedir(caminho, op = {}) {
      let tk = null; try { tk = await S.user.token(); } catch { /* sem login */ }
      if (!tk) throw erroDe(401);
      let r;
      try { r = await fetch(base() + caminho, { ...op, headers: { ...(op.headers || {}), Authorization: 'Bearer ' + tk } }); } catch { throw erroDe(0); }
      if (!r.ok) throw erroDe(r.status);
      return r;
    }

    // envia (ou descobre que já está lá) e devolve o id; prog(0..1)
    // livro da mesa: sid e livro (o id na lista da sessão); imagem: sem os dois
    async function enviar(bytes, tipo, sid, prog, livro) {
      const u8 = new Uint8Array(bytes), n = Math.max(1, Math.ceil(u8.length / PEDACO));
      const pedacos = Array.from({ length: n }, (_, i) => u8.subarray(i * PEDACO, (i + 1) * PEDACO));
      const hashes = await Promise.all(pedacos.map((p) => sha256(p)));
      const id = await sha256(new TextEncoder().encode(hashes.join('')));
      const r = await pedir(`/arquivo/${id}/inicio${sid ? `?sala=${encodeURIComponent(sid)}&livro=${encodeURIComponent(livro)}` : ''}`, {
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
    async function baixar(id, sid, prog) {
      const partes = [];
      let b = 0, blocos = 1;
      do {
        const r = await pedir(`/arquivo/${id}/bloco/${b}?sala=${encodeURIComponent(sid)}`);
        blocos = Number(r.headers.get('X-Blocos')) || 1;
        partes.push(new Uint8Array(await r.arrayBuffer()));
        b++; if (prog) prog(b / blocos);
      } while (b < blocos);
      const out = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
      let pos = 0; for (const p of partes) { out.set(p, pos); pos += p.length; }
      return out.buffer;
    }
    // o mestre tirou o livro da sessão: o servidor apaga se nenhuma outra sessão usa
    const soltar = (id, sid, livro) => pedir(`/arquivo/${id}?sala=${encodeURIComponent(sid)}&livro=${encodeURIComponent(livro)}`, { method: 'DELETE' });

    async function enviarImagem(blob) {
      const tipo = /^image\/(jpeg|png|webp|gif|avif)$/.test(blob.type) ? blob.type : 'image/jpeg';
      return 'i_' + await enviar(await blob.arrayBuffer(), tipo, null);
    }
    // a imagem (nova ou antiga) como endereço pra <img>
    async function imagem(id) {
      const r = await pedir(/^i_[0-9a-f]{64}$/.test(id) ? `/img/${id.slice(2)}` : `/img/legado/${encodeURIComponent(id)}`);
      return URL.createObjectURL(await r.blob());
    }
    // excluir conta: tudo o que a pessoa enviou (imagens e livros) perde ela como dona
    const apagarMeus = () => pedir('/apagar-arquivos', { method: 'POST' }).catch(() => {});

    return { ligado, enviar, baixar, soltar, enviarImagem, imagem, apagarMeus };
  })();
  window.__cmArquivos = arquivos;
