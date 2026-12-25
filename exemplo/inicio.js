// Cópia pra testar: a sessão de exemplo vai pro aparelho na primeira vez, e a faixa de cima troca entre mestre e players.
(function () {
  var V = 'copia-sala-4', D = window.__copiaDados; window.__copiaDados = null;
  try { localStorage.getItem('x'); } catch (e) { // sem gravação neste navegador: guarda só na memória
    [['localStorage'], ['sessionStorage']].forEach(function (n) {
      var m = {}, o = Object.create(Storage.prototype);
      ['getItem', 'setItem', 'removeItem'].forEach(function (f) { Object.defineProperty(o, f, { value: f === 'getItem' ? function (k) { return k in m ? m[k] : null; } : f === 'setItem' ? function (k, v) { m[k] = String(v); } : function (k) { delete m[k]; } }); });
      try { Object.defineProperty(window, n[0], { value: o, configurable: true }); } catch (x) { /* ok */ }
    });
  }
  function semear() {
    for (var i = localStorage.length - 1; i >= 0; i--) { var k = localStorage.key(i); if (k && k !== 'cpr-escuro' && k !== 'sk-escuro-tom' && k !== 'copia-resumo' && k !== 'copia-some') localStorage.removeItem(k); }
    // os horários do exemplo andam até agora
    var t = {}, d = JSON.parse(D.fakefs), ts = 0, k;
    for (k in d) if (/\/chat\//.test(k)) ts = Math.max(ts, d[k].ts || 0);
    t = Date.now() - ts;
    for (k in d) if (/\/chat\//.test(k)) d[k].ts += t;
    for (k in D) localStorage.setItem(k, k === 'fakefs' ? JSON.stringify(d) : D[k]);
    localStorage.setItem('copia-versao', V);
  }
  try {
    if (D && localStorage.getItem('copia-versao') !== V) semear();
    sessionStorage.setItem('sk-pular-rpg', '1'); sessionStorage.setItem('sk-fb', '1');
  } catch (e) { /* ok */ }
  var quem = 'gm'; try { quem = sessionStorage.getItem('copia-quem') || 'gm'; } catch (e) { /* ok */ }
  window.__copiaQuem = quem;
  var trocar = function (u) { try { sessionStorage.setItem('copia-quem', u); } catch (e) { /* ok */ } location.reload(); };
  document.addEventListener('DOMContentLoaded', function () {
    var st = document.createElement('style');
    st.textContent = '#copia-faixa{position:fixed;inset:0 0 auto;height:36px;z-index:9999;display:flex;background:#dddcd6;color:#0b0b0b;font:600 13px/1 Arial,sans-serif}#copia-faixa span{flex:1;align-self:center;padding:0 12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#copia-faixa button{zoom:1;border:0;border-left:1px solid #aaa;background:none;color:inherit;font:inherit;padding:0 13px;cursor:pointer}#copia-faixa button[aria-pressed=true]{background:#0b0b0b;color:#fff}html:not(.copia-some) :is(#comu,.toolbar,.cm-modal-fundo){top:36px!important}html:not(.copia-some) body{padding-top:36px}.copia-some #copia-faixa{display:none}#copia-volta{display:none;position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:9999;width:72px;height:12px;padding:0;border:0;border-radius:0 0 6px 6px;background:#dddcd6;color:#0b0b0b;font:700 9px/12px Arial,sans-serif;opacity:.45;cursor:pointer}#copia-volta:hover,#copia-volta:focus-visible{opacity:1;height:22px;line-height:22px}.copia-some #copia-volta{display:block}@media(hover:none){#copia-volta{opacity:.7}#copia-volta::after{content:"";position:absolute;inset:0 -12px -16px}}#copia-faixa label{align-self:center;padding:0 12px;white-space:nowrap}#copia-faixa select{font:inherit;padding:2px}@media(max-width:1000px){#copia-faixa label{display:none}}@media(max-width:640px){#copia-faixa span{display:none}#copia-faixa button{flex:1;border-left-width:1px}}';
    document.head.append(st);
    var f = document.createElement('div'); f.id = 'copia-faixa';
    var s = document.createElement('span'); s.textContent = 'Rascunho pra testar: nada vai pro site'; f.append(s);
    [['gm', 'Mestre'], ['p1', 'Player Kira'], ['p2', 'Player Rex']].forEach(function (x) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = x[1]; b.setAttribute('aria-pressed', String(x[0] === quem));
      b.onclick = function () { if (x[0] !== quem) trocar(x[0]); }; f.append(b);
    });
    // onde fica o Resumo (só no PC): duas opções pra escolher
    var lugar = 'borda'; try { lugar = localStorage.getItem('copia-resumo') || 'borda'; } catch (e) { /* ok */ }
    var pc = document.createElement('label'); pc.className = 'copia-resumo'; pc.append('Resumo: ');
    var se = document.createElement('select'); [['borda', 'na beirada direita'], ['titulo', 'no título']].forEach(function (x) { var o = document.createElement('option'); o.value = x[0]; o.textContent = x[1]; o.selected = x[0] === lugar; se.append(o); });
    se.onchange = function () { lugar = se.value; try { localStorage.setItem('copia-resumo', lugar); } catch (e) { /* ok */ } var S = window.__comuEstado; if (S) { S.resumoLugar = lugar; if (S.sess && S.aberto) { if (S.ferrVer === 'combate' && S.sec === 'ferramentas') S.ferrVer = 'fichas'; window.__comuAbrir(S.sec); } } };
    pc.append(se); f.append(pc);
    var z = document.createElement('button'); z.type = 'button'; z.textContent = 'Recomeçar'; z.onclick = function () { try { localStorage.removeItem('copia-versao'); } catch (e) { /* ok */ } location.reload(); }; f.append(z);
    // esconder a faixa: some tudo e fica uma abinha no topo (lembra da escolha)
    var some = function (v) { document.documentElement.classList.toggle('copia-some', v); try { localStorage.setItem('copia-some', v ? '1' : ''); } catch (e) { /* ok */ } window.dispatchEvent(new Event('resize')); };
    var es = document.createElement('button'); es.type = 'button'; es.textContent = 'Esconder'; es.title = 'Esconder esta faixa'; es.onclick = function () { some(true); vo.focus({ preventScroll: true }); vo.blur(); }; f.append(es);
    var vo = document.createElement('button'); vo.type = 'button'; vo.id = 'copia-volta'; vo.textContent = 'faixa'; vo.title = 'Mostrar a faixa do rascunho'; vo.setAttribute('aria-label', 'Mostrar a faixa do rascunho'); vo.onclick = function () { some(false); };
    try { if (localStorage.getItem('copia-some') === '1') some(true); } catch (e) { /* ok */ }
    document.documentElement.append(f, vo);
    // entra direto na sala: o mestre no combate, o player no chat
    var n = 0, t = setInterval(function () {
      var S = window.__comuEstado; if (++n > 150) clearInterval(t);
      if (!S) return;
      S.resumoLugar = lugar;
      if (S.sess) { clearInterval(t); setTimeout(function () { S = window.__comuEstado; if (S.mestre) S.ferrVer = 'combate'; window.__comuAbrir(S.mestre ? 'ferramentas' : 'chat'); }, 500); return; }
      var c = document.querySelector('#comu .cm-continuar'); if (c && S.me) c.click();
    }, 200);
  });
  var clicar = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download')) { return; } return clicar.call(this); };
})();
