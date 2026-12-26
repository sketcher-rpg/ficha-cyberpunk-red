/* ================= menu / abas ================= */
// Leva até uma página (0–2 ficha, 3 anotações, 4 história, 5 livros). No jeito Rolar como PDF, as de 0 a 4 ficam uma
// embaixo da outra e rolar também troca de página (nucleo/sequencia.js). f: quanto da página já passou do topo (o voltar usa; sem ele, o começo).
// Quem precisa reagir escuta os eventos em window, em vez de embrulhar esta função:
//   'sk:trocando-pagina' — antes da troca (fechar a Comunidade, sair da leitura…)
//   'sk:pagina'          — depois da troca (brilho das linhas, entrar na leitura, ajustar o zoom…)
// Os dois levam { detail: { pagina } }; quando a troca veio da rolagem, também rolando: true.
function showPage(i, f) {
  if (paginaSemUso(i)) i = 0;
  if (foraDaGuardada(i)) i = 0;
  dispatchEvent(new CustomEvent('sk:trocando-pagina', { detail: { pagina: i } }));
  sequencia.marcar(i);
  applyScale();
  sequencia.rolarPara(i, f);
  if (i === PAGINA_QUADRO && window.__boardShow) window.__boardShow();
  dispatchEvent(new CustomEvent('sk:pagina', { detail: { pagina: i } }));
}
// com uma ficha guardada aberta: só as páginas da ficha e os Livros (Anotações e Quadro seriam os do aparelho, não os dela)
const foraDaGuardada = (i) => i >= PAGINAS_FICHA && i !== PAGINA_LIVROS && document.body.classList.contains('cm-guardada');
// abas do menu: as páginas de ficha do sistema e depois Anotações, História e Livros, numeradas em ordem (as que aparecem:
// abrir ou fechar uma ficha guardada numera de novo)
function rotularAbas() {
  let n = 0;
  const folhas = document.querySelectorAll('#stage > .scaler > .sheet');
  document.querySelectorAll('#fold-paginas .tab').forEach((t, i) => {
    const nome = i < PAGINAS_FICHA ? SISTEMA.paginas[i] : t.textContent.split(' · ').pop();
    t.hidden = !nome;
    if (!nome || foraDaGuardada(i)) return;
    t.textContent = `${++n} · ${nome}`;
    if (folhas[i]) folhas[i].setAttribute('aria-label', `Página ${n} — ${nome}`);
  });
}
let menuDe = null; // de onde o menu foi aberto, pra devolver o foco de quem usa o teclado
function openMenu(o) {
  const m = $('#menu'), antes = m.classList.contains('open');
  if (o && !antes) menuDe = document.activeElement;
  const focoDentro = m.contains(document.activeElement);
  m.classList.toggle('open', o);
  if (o && !antes) $('#btn-menu-close').focus({ preventScroll: true });
  else if (!o && antes && focoDentro && menuDe) menuDe.focus({ preventScroll: true });
  if (antes !== !!o) menuQuebra(m, !!o); // abrindo, o caco do canto cai (nucleo/menu-quebra.js)
  $('#backdrop').classList.toggle('open', o);
  $('#zoom-fab').classList.toggle('hide', !o); // a lupa só aparece com o menu aberto
  if (!o) $('#zoom-pop').classList.remove('open');
}

