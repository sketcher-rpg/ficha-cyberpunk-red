// ---------- puxador do livro no celular: a "barra de descer página" grande ----------
// No celular a barra de rolagem do navegador é fininha e quase não dá pra pegar. Na leitura do livro aparece um
// puxador na borda direita: arrastar desce e sobe o livro inteiro, com o número da página num balão do lado; tocar
// no trilho pula pra aquele ponto. Só no celular (no computador a barra normal já serve) e some com a gaveta aberta.

(() => {
  const view = document.getElementById('lv-view');
  if (!view) return;
  const trilho = document.createElement('div');
  trilho.className = 'lv-puxa';
  trilho.setAttribute('aria-hidden', 'true'); // a barra de cima já tem anterior, próxima e o número da página
  // a mão que aparece é pequena; a área de pegar com o dedo (.lv-puxa-pega, invisível) é maior que ela
  trilho.innerHTML = '<div class="lv-puxa-mov"><div class="lv-puxa-mao"><i></i><i></i><i></i></div><div class="lv-puxa-pega"></div><div class="lv-puxa-bal"></div></div>';
  document.body.append(trilho);
  const mov = trilho.querySelector('.lv-puxa-mov'), mao = trilho.querySelector('.lv-puxa-mao'), pegaEl = trilho.querySelector('.lv-puxa-pega'), bal = trilho.querySelector('.lv-puxa-bal');

  const noCelular = () => document.body.classList.contains('mob') || document.body.classList.contains('land')
    || innerWidth <= MOB_MAX || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 600);
  const ativo = () => document.body.classList.contains('reading') && noCelular() && view.scrollHeight > view.clientHeight + 40;
  const curso = () => Math.max(1, trilho.clientHeight - mao.offsetHeight); // quanto a mão anda no trilho
  const fim = () => Math.max(1, view.scrollHeight - view.clientHeight);

  // página no meio da tela (igual à conta do leitor)
  function paginaAgora() {
    const imgs = view.querySelectorAll('.lv-stack img');
    if (!imgs.length) return null;
    const meio = view.scrollTop + view.clientHeight / 2;
    let p = imgs[0];
    for (const im of imgs) { if (im.offsetTop <= meio) p = im; else break; }
    return [+p.dataset.pg, imgs.length];
  }

  let arrastando = false, sumir = 0;
  function pintar() {
    const on = ativo();
    document.body.classList.toggle('lv-puxa-on', on);
    if (!on) return;
    mov.style.transform = `translateY(${Math.round((view.scrollTop / fim()) * curso())}px)`;
    const p = paginaAgora();
    if (p) bal.textContent = `${p[0]} / ${p[1]}`;
    // aparece forte enquanto rola e fica discreto parado
    trilho.classList.add('vivo');
    clearTimeout(sumir);
    if (!arrastando) sumir = setTimeout(() => trilho.classList.remove('vivo'), 1400);
  }

  function irPraY(y, meio) {
    const r = trilho.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (y - r.top - meio) / curso()));
    view.scrollTop = f * fim();
    pintar();
  }
  let pega = 0; // onde o dedo pegou a mão (pra ela não pular)
  pegaEl.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    arrastando = true; trilho.classList.add('arrastando', 'vivo');
    pega = e.clientY - mao.getBoundingClientRect().top;
    pegaEl.setPointerCapture(e.pointerId);
  });
  pegaEl.addEventListener('pointermove', (e) => { if (arrastando) irPraY(e.clientY, pega); });
  const soltar = () => { if (!arrastando) return; arrastando = false; trilho.classList.remove('arrastando'); pintar(); };
  pegaEl.addEventListener('pointerup', soltar);
  pegaEl.addEventListener('pointercancel', soltar);
  // tocar no trilho (fora da mão) pula pra lá
  trilho.addEventListener('pointerdown', (e) => { if (e.target === trilho) { e.preventDefault(); irPraY(e.clientY, mao.offsetHeight / 2); } });

  view.addEventListener('scroll', () => { if (document.body.classList.contains('lv-puxa-on') || ativo()) pintar(); }, { passive: true });
  addEventListener('resize', () => setTimeout(pintar, 400));
  // entrou ou saiu da leitura, abriu a gaveta, livro novo: confere de novo
  new MutationObserver(() => setTimeout(pintar, 60)).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.__livroPuxador = { pintar, ativo };
})();
