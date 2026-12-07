// O Sketcher saiu de matheusbarraso.github.io e foi pra sketcher-rpg.github.io.
// O navegador guarda as fichas por endereço: quem usava o endereço antigo tem tudo salvo AQUI, não lá.
// Sem nada salvo, esta página leva direto pro endereço novo (com o #… do convite). Com fichas salvas, ela
// oferece baixar o backup (o mesmo arquivo do menu → Ficha → Salvar backup completo) pra carregar no novo.
(function () {
  var NOVO = 'https://sketcher-rpg.github.io/ficha-cyberpunk-red/';
  var DOWNLOADS = 'https://github.com/sketcher-rpg/ficha-cyberpunk-red/releases';
  var NOMES = { cpr: 'Cyberpunk RED', livre: 'Sistema livre' };
  var CPR = { ficha: 'cpr-ficha-v1', notas: 'cpr-notas-v2', quadro: 'cpr-quadro-v2', livros: 'cpr-livros-v1' };
  var PARTES = ['ficha', 'notas', 'quadro', 'livros'];
  var destino = NOVO + location.hash;

  function chave(s, n) { return s === 'cpr' ? CPR[n] : 'sk-' + s + '-' + n; }
  function ler(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }

  // RPGs com alguma coisa salva neste navegador
  var sistemas = [];
  try {
    if (PARTES.some(function (n) { return localStorage.getItem(CPR[n]); })) sistemas.push('cpr');
    for (var i = 0; i < localStorage.length; i++) {
      var m = /^sk-([a-z0-9]+)-(ficha|notas|quadro|livros)$/.exec(localStorage.key(i) || '');
      if (m && sistemas.indexOf(m[1]) < 0) sistemas.push(m[1]);
    }
  } catch (e) { /* navegador sem acesso ao armazenamento: segue pro endereço novo */ }
  if (!sistemas.length) { location.replace(destino); return; }

  function baixar(s) {
    var ficha = ler(chave(s, 'ficha')) || {};
    var dados = {
      app: 'cpr-ficha', versao: 1, sistema: s, salvoEm: new Date().toISOString(),
      ficha: ficha, notas: ler(chave(s, 'notas')), quadro: ler(chave(s, 'quadro')),
      tema: (function () { try { return localStorage.getItem('cpr-tema-v2'); } catch (e) { return null; } })(),
      livros: ler(chave(s, 'livros')),
    };
    var nome = String(ficha.NOME || 'personagem').trim().replace(/[\\/:*?"<>|]+/g, '-') || 'personagem';
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(dados)], { type: 'application/json' }));
    a.download = 'ficha-' + (s === 'cpr' ? '' : s + '-') + nome + '-completa.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }

  function montar() {
    var css = document.createElement('style');
    css.textContent = 'html,body{min-height:100%;margin:0;background:#0b0b0d;color:#ece8e2;font:16px/1.5 system-ui,"Segoe UI",sans-serif}'
      + 'main{min-height:100vh;box-sizing:border-box;display:grid;place-content:center;text-align:center;padding:24px;gap:6px}'
      + 'h1{margin:0 0 8px;font:italic 800 30px/1.1 system-ui,"Segoe UI",sans-serif;letter-spacing:.5px}h1 b{color:#cf2b21}'
      + 'p{margin:4px auto;max-width:520px;opacity:.85}small{display:block;margin:4px auto;max-width:520px;opacity:.55;font-size:13px}'
      + 'a{color:#fcee0a}.bts{display:flex;flex-direction:column;gap:10px;align-items:center;margin:18px 0}'
      + 'button{padding:12px 24px;border:0;background:#fcee0a;color:#0d0d0d;font:800 14px system-ui,"Segoe UI",sans-serif;letter-spacing:1.5px;text-transform:uppercase;cursor:pointer;'
      + 'clip-path:polygon(0 0,calc(100% - 12px) 0,100% 12px,100% 100%,0 100%)}button.ir{background:#cf2b21;color:#fff}button:hover{filter:brightness(1.08)}';
    document.head.appendChild(css);
    var main = document.createElement('main');
    main.innerHTML = '<h1>O SKETCHER <b>MUDOU DE ENDEREÇO</b></h1>'
      + '<p>Agora ele fica em <a></a>. As fichas que você salvou neste navegador ficaram no endereço antigo.</p>'
      + '<p><b>Baixe o backup</b> e, no endereço novo, abra o menu → <b>Ficha → Carregar backup</b>.</p>'
      + '<div class="bts"></div>'
      + '<small>Os PDFs que você adicionou nos Livros não vão no backup: adicione de novo no endereço novo.</small>'
      + '<small>Usa o app do Windows ou do Android? Instale a versão nova pela <a class="dl">página de downloads</a>.</small>';
    var link = main.querySelector('p a');
    link.href = destino; link.textContent = NOVO.replace('https://', '').replace(/\/$/, '');
    main.querySelector('a.dl').href = DOWNLOADS;
    var bts = main.querySelector('.bts');
    sistemas.forEach(function (s) {
      var b = document.createElement('button'); b.type = 'button';
      b.textContent = 'Baixar backup — ' + (NOMES[s] || s);
      b.onclick = function () { baixar(s); };
      bts.appendChild(b);
    });
    var ir = document.createElement('button'); ir.type = 'button'; ir.className = 'ir';
    ir.textContent = 'Ir pro Sketcher';
    ir.onclick = function () { location.href = destino; };
    bts.appendChild(ir);
    document.body.appendChild(main);
    document.title = 'Sketcher mudou de endereço';
  }
  if (document.body) montar(); else document.addEventListener('DOMContentLoaded', montar);
})();
