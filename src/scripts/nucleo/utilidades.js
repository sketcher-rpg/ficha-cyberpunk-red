// ---------- atalhos de DOM usados por todo o script principal ----------
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};
// ícone do artista (src/icones/<nome>.svg); decorativo: o texto ou o aria-label do botão diz o que é
const icone = (nome, extra = '') => {
  const i = document.createElement('i');
  i.className = `ic ic-${nome}${extra ? ' ' + extra : ''}`;
  i.setAttribute('aria-hidden', 'true');
  return i;
};
window.icone = icone;

// ---------- HTML que veio de fora (backup, arquivo do Drive): só o que o editor das anotações escreve ----------
// Monta num documento à parte (nada roda nem carrega lá) e devolve só tags e atributos de texto. Tag desconhecida vira
// o texto dela; script, estilo, imagem, iframe, svg e companhia somem inteiros. Usado ao carregar e ao mostrar as anotações.
const HTML_TAGS_OK = new Set(['DIV', 'P', 'BR', 'B', 'I', 'U', 'S', 'STRIKE', 'STRONG', 'EM', 'SPAN', 'FONT', 'UL', 'OL', 'LI',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'CODE', 'SUB', 'SUP', 'HR', 'SMALL', 'MARK', 'A',
  'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH']);
const HTML_TAGS_FORA = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'FRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'TEMPLATE', 'NOSCRIPT',
  'IMG', 'VIDEO', 'AUDIO', 'SOURCE', 'PICTURE', 'LINK', 'META', 'BASE', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'CANVAS']);
const HTML_ATRS_OK = new Set(['style', 'color', 'face', 'size', 'align', 'dir', 'title', 'class', 'colspan', 'rowspan']);
function limparHtml(html) {
  if (!html || typeof html !== 'string') return '';
  if (!/[<&]/.test(html)) return html;
  const doc = document.implementation.createHTMLDocument('');
  const caixa = doc.createElement('div');
  caixa.innerHTML = html; // documento sem janela: nada executa nem baixa
  (function limpar(no) {
    for (const f of [...no.childNodes]) {
      if (f.nodeType === 3) continue;
      if (f.nodeType !== 1) { f.remove(); continue; }
      if (HTML_TAGS_FORA.has(f.tagName.toUpperCase())) { f.remove(); continue; } // dentro de um svg o nome vem em minúscula
      limpar(f);
      if (!HTML_TAGS_OK.has(f.tagName)) { f.replaceWith(...f.childNodes); continue; }
      for (const a of [...f.attributes]) {
        const n = a.name.toLowerCase(), v = a.value;
        if (n === 'href' && f.tagName === 'A' && /^(https?:|mailto:)/i.test(v.trim())) continue;
        if (!HTML_ATRS_OK.has(n) || (n === 'style' && /url\s*\(|expression|javascript:|@import|behavior/i.test(v))) f.removeAttribute(a.name);
      }
      if (f.tagName === 'A') { f.setAttribute('target', '_blank'); f.setAttribute('rel', 'noopener noreferrer'); }
    }
  })(caixa);
  return caixa.innerHTML;
}
window.limparHtml = limparHtml;
// imagem guardada (retrato, anotações, quadro): só as que já vêm dentro do arquivo (data:), nunca um endereço de fora
const imagemDentro = (s) => typeof s === 'string' && /^data:image\/(png|jpe?g|webp|gif|avif|bmp);base64,[a-z0-9+/=\s]+$/i.test(s);
