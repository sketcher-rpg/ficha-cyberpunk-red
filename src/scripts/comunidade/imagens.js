  // ---------- imagens (mestre) ----------
  async function reduzir(file, max) {
    // GIF e AVIF vão como estão, menos fora da sala (a foto do perfil tem que ser pequena: vira JPEG)
    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type) && (S.sess || file.size <= 512 * 1024)) return file;
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
  }
  async function enviarImagem(file, max = 1600) {
    if (!S.assets && S.me) { try { S.assets = await claude.use('assets'); } catch { /* sem servidor */ } } // fora da sala (foto do perfil)
    if (!S.assets) throw { code: 'invalid_argument' };
    const r = await S.assets.upload(await reduzir(file, max));
    return r.id;
  }
  // com `boneco` (o nome de um, ou ''), quem está sem foto mostra o boneco e ganha o botão de trocar
  function campoImagem(atual, rotulo = 'Imagem', { boneco } = {}) {
    let id = atual || null, bon = boneco;
    const prev = h('div', { class: 'cm-row' });
    const pinta = () => {
      if (!id && bon != null) {
        const foto = bon ? h('img', { src: bonecoUrl(bon), alt: '', width: '90', height: '90', style: 'display:block' }) : h('span', { class: 'cm-sub', text: 'sem retrato' });
        const troca = btn(bon ? 'Trocar boneco' : 'Pôr um boneco', () => { const era = bon; bon = bon ? trocarBoneco(bon) : sortearBoneco(); if (era) foto.src = bonecoUrl(bon); else { pinta(); prev.querySelector('button').focus(); } }, 'cm-mini cm-boneco-trocar');
        rc(prev, foto, troca);
        return;
      }
      rc(prev, id ? h('img', { src: imgSrc(id), alt: '', style: 'max-width:120px;max-height:90px;border:2px solid var(--red)' }) : h('span', { class: 'cm-sub', text: 'sem imagem' }), id ? btn('Tirar', () => { id = null; pinta(); }, 'cm-mini cm-perigo') : null);
    };
    const inp = h('input', { type: 'file', accept: 'image/*', style: 'display:none' });
    const st = h('span', { class: 'cm-sub' });
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      st.textContent = 'Enviando…';
      try { id = await enviarImagem(f); st.textContent = ''; pinta(); } catch (e) { st.textContent = ''; falhou(e); }
      inp.value = '';
    });
    pinta();
    const el = h('div', { class: 'cm-lbl' }, rotulo, prev, h('div', { class: 'cm-row' }, btn(boneco == null ? 'Escolher imagem' : 'Pôr uma foto', () => inp.click(), 'cm-mini'), st, inp));
    return { el, valor: () => id, boneco: () => bon };
  }

