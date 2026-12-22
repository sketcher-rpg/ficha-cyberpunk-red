// ---------- Termos de Uso e Política de Privacidade: aceite obrigatório ----------
// Na primeira visita (e quando a versão dos termos muda) uma tela cobre o site até a pessoa marcar que leu e
// aceita. O aceite fica neste navegador (sk-termos) e, com a conta, no documento usuarios/{uid} (fb.js), pra
// valer de comprovante. As páginas são termos.html e privacidade.html (src/publico). Mudou o texto de um
// jeito relevante? Suba TERMOS_VERSAO junto com a versão escrita na página que mudou (todo mundo aceita de novo).
const TERMOS_VERSAO = '2026-12-21';
const TERMOS_KEY = 'sk-termos';
const termosAceitos = () => {
  try { const t = JSON.parse(localStorage.getItem(TERMOS_KEY) || 'null'); return t && t.v === TERMOS_VERSAO ? t : null; } catch { return null; }
};

const telaTermos = (() => {
  let tela = null;
  function abrir() {
    if (tela || termosAceitos()) return;
    const el = (tag, attrs, ...filhos) => {
      const e = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs || {})) {
        if (k === 'text') e.textContent = v; else if (k === 'onclick') e.addEventListener('click', v); else e.setAttribute(k, v);
      }
      e.append(...filhos.filter((f) => f != null));
      return e;
    };
    const marca = el('input', { type: 'checkbox', id: 'sk-termos-ok' });
    const ok = el('button', { type: 'button', class: 'ini-bt roxo sk-termos-ir', disabled: '' }, 'Aceitar e continuar');
    marca.addEventListener('change', () => { ok.disabled = !marca.checked; });
    ok.addEventListener('click', aceitar);
    const link = (href, txt) => el('a', { href, target: '_blank', rel: 'noopener' }, txt);
    // visual da marca Sketcher (o mesmo das janelas da conta por e-mail: escolha-rpg.css), não o do Cyberpunk
    tela = el('div', { id: 'sk-termos', class: 'ini-janela-fundo sk-termos', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sk-termos-tit' },
      el('div', { class: 'ini-janela sk-termos-caixa' },
        el('span', { class: 'ini-rot' }, 'Antes de começar'),
        el('h2', { class: 'ini-tit', id: 'sk-termos-tit' }, 'Termos e privacidade'),
        el('p', { class: 'ini-txt sk-termos-oi' }, 'O Sketcher é não oficial e, atualmente, gratuito. Para utilizá-lo, leia e aceite as condições abaixo:'),
        el('ul', { class: 'sk-termos-lista' },
          el('li', null, 'A ficha, as anotações e os livros em PDF são armazenados somente neste aparelho. Recomenda-se o uso do backup disponível no menu.'),
          el('li', null, 'A Comunidade utiliza a sua conta Google. O conteúdo publicado em uma sessão fica visível aos participantes dela.'),
          el('li', null, 'É proibido publicar conteúdo ilícito, discurso de ódio, assédio, dados pessoais de terceiros ou livros sem autorização para compartilhá-los.'),
          el('li', null, 'O uso é permitido a partir de 13 anos; menores de 18 anos precisam de autorização do responsável legal.')),
        el('p', { class: 'sk-termos-links' }, 'Documentos completos: ', link('termos.html', 'Termos de Uso'), ' e ', link('privacidade.html', 'Política de Privacidade'), '.'),
        el('label', { class: 'sk-termos-marca', for: 'sk-termos-ok' }, marca,
          el('span', null, 'Li e aceito os Termos de Uso e a Política de Privacidade e declaro ter 13 anos ou mais (ou utilizar o serviço com autorização do meu responsável legal).')),
        ok));
    tela.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return; }
      if (e.key !== 'Tab') return;
      const f = [...tela.querySelectorAll('a, input, button:not([disabled])')];
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }, true);
    document.documentElement.classList.add('sk-termos-aberto');
    document.body.append(tela);
    setTimeout(() => marca.focus(), 30);
  }
  function aceitar() {
    const t = { v: TERMOS_VERSAO, ts: Date.now() };
    try { localStorage.setItem(TERMOS_KEY, JSON.stringify(t)); } catch { /* navegador sem armazenamento: vale só nesta visita */ }
    if (window.__cmRegistrarTermos) window.__cmRegistrarTermos(t);
    tela.remove(); tela = null;
    document.documentElement.classList.remove('sk-termos-aberto');
    dispatchEvent(new Event('sk-termos-aceito'));
  }
  return { abrir };
})();
// primeira visita: a primeira tela é a escolha do RPG; os Termos aparecem logo depois de escolher
if (document.documentElement.classList.contains('sk-escolher')) addEventListener('sk-rpg-escolhido', () => telaTermos.abrir(), { once: true });
else telaTermos.abrir();
