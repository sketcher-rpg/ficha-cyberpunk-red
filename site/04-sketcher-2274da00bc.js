// Sketcher: qual sistema de RPG esta página roda — decidido antes de tudo carregar.
// Ordem: #rpg=<id> no endereço → última escolha (sk-sistema) → quem já tinha ficha do Cyberpunk RED
// continua nele → ninguém escolheu ainda (por baixo carrega o CPR).
// Toda vez que o site abre, a primeira tela é a escolha do RPG (html.sk-escolher); depois vêm os Termos (se faltar
// aceitar), a entrada das sessões e só então a ficha. Não pergunta de novo quando a pessoa já está no meio de um
// caminho: link com #rpg= (convite), volta do login do Google (cpr-com-poslogin), entrada numa sessão de outro RPG
// (sk-entrar) e recarga pedida pelo próprio site, como a troca de RPG (sk-pular-rpg, vale uma vez).
(function () {
  var conhecidos = ['cpr'], d = document.documentElement, s = null, pular = false;
  try { s = localStorage.getItem('sk-sistema'); } catch (e) { /* sem armazenamento */ }
  var m = /(?:^#|[#&])rpg=([a-z0-9-]+)/.exec(location.hash);
  if (m && conhecidos.indexOf(m[1]) >= 0) { s = m[1]; pular = true; }
  if (conhecidos.indexOf(s) < 0) s = null;
  if (!s) { try { if (localStorage.getItem('cpr-ficha-v1')) s = 'cpr'; } catch (e) { /* idem */ } }
  try {
    var ss = window.sessionStorage;
    if (ss.getItem('sk-pular-rpg') === '1' || ss.getItem('cpr-com-poslogin') !== null || ss.getItem('sk-entrar')) pular = true;
    ss.removeItem('sk-pular-rpg');
  } catch (e) { /* idem */ }
  if (s) { try { localStorage.setItem('sk-sistema', s); } catch (e) { /* idem */ } }
  if (!s || !pular) d.classList.add('sk-escolher');
  d.setAttribute('data-sistema', s || 'cpr');
})();
// Tamanho dos botões (menu da conta → Aparência): o zoom vai na variável --zb, usada por estilos/nucleo/botoes.css.
// De 50% a 300%, de 5 em 5; o padrão é 125%. Fica neste aparelho (sk-botoes). Roda no <head> pra página já abrir
// no tamanho certo.
(function () {
  var d = document.documentElement, PADRAO = 1.25;
  function limpar(v) { v = parseFloat(v); if (!(v > 0)) return PADRAO; return Math.round(Math.min(3, Math.max(0.5, v)) * 20) / 20; }
  function atual() { var v = null; try { v = localStorage.getItem('sk-botoes'); } catch (e) { /* sem armazenamento */ } return v === null ? PADRAO : limpar(v); }
  function por(v) {
    v = limpar(v);
    d.style.setProperty('--zb', String(v));
    try { localStorage.setItem('sk-botoes', String(v)); } catch (e) { /* idem */ }
    try { dispatchEvent(new Event('sk-botoes')); } catch (e) { /* idem */ }
  }
  window.__skBotoes = por;
  window.__skBotoesAtual = atual;
  window.__skBotoesPadrao = PADRAO;
  d.style.setProperty('--zb', String(atual()));
})();
