// confirmar(mensagem, sim, não): janela de confirmação no visual do site, no lugar do confirm() do navegador.
// Devolve uma Promise<boolean>; Esc ou clicar fora = não.

window.confirmar = function (msg, sim = 'Sim', nao = 'Cancelar') {
  return new Promise((resolve) => {
    const bg = document.createElement('div');
    bg.className = 'cfm-bg';
    bg.innerHTML = '<div class="cfm" role="alertdialog" aria-modal="true"><p></p><div class="cfm-bts"><button type="button" class="no"></button><button type="button" class="ok"></button></div></div>';
    bg.querySelector('p').textContent = msg;
    bg.querySelector('.no').textContent = nao;
    bg.querySelector('.ok').textContent = sim;
    const fim = (v) => { bg.remove(); document.removeEventListener('keydown', tecla, true); resolve(v); };
    const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fim(false); } };
    bg.addEventListener('click', (e) => { if (e.target === bg) fim(false); });
    bg.querySelector('.no').addEventListener('click', () => fim(false));
    bg.querySelector('.ok').addEventListener('click', () => fim(true));
    document.addEventListener('keydown', tecla, true);
    document.body.append(bg);
    bg.querySelector('.ok').focus();
  });
};

// pedirTexto(mensagem, { tipo, sim, nao, valor }): a mesma janela com um campo (tipo 'password' pra senha; valor já vem escrito).
// Devolve uma Promise<string|null>; Esc, clicar fora ou "não" = null.
window.pedirTexto = function (msg, { tipo = 'text', sim = 'OK', nao = 'Cancelar', auto = '', valor = '' } = {}) {
  return new Promise((resolve) => {
    const bg = document.createElement('div');
    bg.className = 'cfm-bg';
    bg.innerHTML = '<form class="cfm" role="alertdialog" aria-modal="true"><p></p><input><div class="cfm-bts"><button type="button" class="no"></button><button type="submit" class="ok"></button></div></form>';
    const f = bg.querySelector('form'), inp = bg.querySelector('input');
    bg.querySelector('p').textContent = msg;
    inp.type = tipo; inp.setAttribute('aria-label', msg); if (auto) inp.autocomplete = auto; if (valor) inp.value = valor;
    bg.querySelector('.no').textContent = nao;
    bg.querySelector('.ok').textContent = sim;
    const fim = (v) => { bg.remove(); document.removeEventListener('keydown', tecla, true); resolve(v); };
    const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fim(null); } };
    bg.addEventListener('click', (e) => { if (e.target === bg) fim(null); });
    bg.querySelector('.no').addEventListener('click', () => fim(null));
    f.addEventListener('submit', (e) => { e.preventDefault(); fim(inp.value); });
    document.addEventListener('keydown', tecla, true);
    document.body.append(bg);
    inp.focus(); if (valor) inp.select();
  });
};
