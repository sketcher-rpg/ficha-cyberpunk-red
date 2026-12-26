// Proteção contra código malicioso (Content-Security-Policy): o navegador só roda e só conversa com o que está nesta lista.
// O GitHub Pages não deixa mandar cabeçalho, então ela vai num <meta> no começo da página. Código colado numa anotação, num
// nome ou num backup não está na lista e não roda. Passou a usar um serviço novo de fora? Ponha o endereço aqui, senão o
// navegador barra (o teste "protecao" e a bateria inteira acusam).
import { createHash } from 'node:crypto';
import vm from 'node:vm';

export function csp(html, fonteConfig) {
  const janela = {};
  vm.runInNewContext(fonteConfig, { window: janela });
  const cfg = janela.FIREBASE_CONFIG || {};
  const sala = String(cfg.salaUrl || '').replace(/\/+$/, '');
  // cada <script> escrito dentro da página entra pela impressão digital do conteúdo; mudou uma letra, não roda
  const daPagina = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].filter(([, attrs, codigo]) => !/\bsrc=/.test(attrs) && codigo)
    .map(([, , codigo]) => `'sha256-${createHash('sha256').update(codigo, 'utf8').digest('base64')}'`);
  const regras = {
    'default-src': ["'none'"],
    'script-src': ["'self'", ...new Set(daPagina),
      'https://www.gstatic.com/firebasejs/', // Firebase (fb.js)
      'https://www.google.com/recaptcha/enterprise.js', 'https://www.gstatic.com/recaptcha/releases/', // App Check
      'https://apis.google.com/js/', 'https://apis.google.com/_/scs/', // janela de entrar com o Google e a do Drive
      'https://accounts.google.com/gsi/client'], // permissão do Drive
    'connect-src': ["'self'", 'blob:', 'data:', // os dois são da própria página, não saem do aparelho
      sala && sala.replace(/^http/, 'ws'), sala && sala.replace(/^ws/, 'http'),
      'https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com', // conta
      'https://firestore.googleapis.com', 'https://content-firebaseappcheck.googleapis.com',
      'https://www.googleapis.com', // Drive
      'https://www.google.com/recaptcha/', 'https://apis.google.com', 'https://accounts.google.com/gsi/'],
    'frame-src': [cfg.authDomain && `https://${cfg.authDomain}`, 'https://www.google.com/recaptcha/', 'https://recaptcha.google.com/recaptcha/',
      'https://accounts.google.com', 'https://docs.google.com'],
    // o estilo escrito no elemento (style="…") é usado no site todo; estilo não roda código
    'style-src': ["'self'", "'unsafe-inline'", 'https://accounts.google.com/gsi/style'],
    'img-src': ["'self'", 'data:', 'blob:', 'https://*.googleusercontent.com'], // foto da conta Google
    'font-src': ["'self'", 'data:'], // letras de dentro do PDF
    'worker-src': ["'self'"],
    'manifest-src': ["'self'"],
    'form-action': ["'self'"],
    'base-uri': ["'none'"],
    'object-src': ["'none'"],
  };
  return Object.entries(regras).map(([k, v]) => `${k} ${v.filter(Boolean).join(' ')}`).join('; ');
}
