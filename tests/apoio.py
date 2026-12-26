"""Apoio comum dos testes: serve o site gerado em https://ficha.test/ e troca o Firebase por um falso.

O Firebase falso (fake_firebase.js) guarda tudo no localStorage do navegador de teste e aplica as
mesmas regras de acesso do firestore.rules — dá pra testar mestre e players em abas do mesmo contexto.
Cada aba escolhe quem é pelo endereço: #u=gm&login=1 (u = id do usuário; login=1 já entra logado).
"""
import mimetypes
import os
import re
import sys

from playwright.async_api import async_playwright  # noqa: F401 (usado pelos testes)

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
ROOT = os.environ.get('SKETCHER_SITE', os.path.join(RAIZ, 'montado'))  # pasta com o site gerado (index.html)
if not os.path.isfile(os.path.join(ROOT, 'index.html')):
    sys.exit('FALHOU: o site não está montado. Rode antes: node tools/build.mjs')
FAKE = open(os.path.join(AQUI, 'fake_firebase.js'), encoding='utf-8').read()
TERMOS_VERSAO = re.search(r"TERMOS_VERSAO = '([^']+)'", open(os.path.join(RAIZ, 'src', 'scripts', 'nucleo', 'termos.js'), encoding='utf-8').read()).group(1)
SAIDA = os.path.join(AQUI, 'saida')                     # capturas de tela dos testes
os.makedirs(SAIDA, exist_ok=True)
CHROME = os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None)
CFG = sys.argv[1] if len(sys.argv) > 1 else 'ok'


async def handler(route):
    url = route.request.url
    if 'gstatic.com/firebasejs' in url:
        return await route.fulfill(body=FAKE, content_type='text/javascript', headers={'access-control-allow-origin': '*'})
    if not url.startswith('https://ficha.test/'):
        return await route.abort()
    path = url.split('https://ficha.test/', 1)[1].split('?')[0].split('#')[0] or 'index.html'
    if path == 'firebase-config.js' and CFG == 'ok':
        return await route.fulfill(body='window.FIREBASE_CONFIG={apiKey:"teste",projectId:"x"};', content_type='text/javascript')
    fp = os.path.join(ROOT, path)
    if path == 'index.html':  # a proteção (tools/csp.mjs) só conhece o servidor da sala de verdade: aqui entra o dos testes
        html = open(fp, encoding='utf-8').read().replace("connect-src 'self'", "connect-src 'self' wss://sala.test https://sala.test", 1)
        return await route.fulfill(body=html, content_type='text/html; charset=utf-8')
    if os.path.isfile(fp):
        ct = 'text/javascript' if fp.endswith('.js') else (mimetypes.guess_type(fp)[0] or 'application/octet-stream')
        await route.fulfill(path=fp, content_type=ct)
    else:
        await route.fulfill(status=404, body='nf')


async def lancar(p, **kw):
    """Abre o Chrome do sistema (se houver) ou o Chromium do Playwright.

    Os contextos saem com o service worker bloqueado (ele buscaria o site de teste na internet de verdade)
    e já com um RPG escolhido (Cyberpunk RED), pra tela de escolha de RPG (que abre toda vez) não cobrir a página.
    Pra testar a escolha (primeira visita ou abrir de novo): b.new_context(primeira_visita=True).
    Os Termos de Uso já vêm aceitos; pra testar a tela de aceite: b.new_context(termos=False).
    Se a proteção contra código malicioso (tools/csp.mjs) barrar algo do site, o teste falha; pra barrar de propósito:
    b.new_context(vigiar=False).
    """
    if CHROME:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'], **kw)
    else:
        b = await p.chromium.launch(**kw)
    original = b.new_context

    async def novo_contexto(primeira_visita=False, termos=True, vigiar=True, **opcoes):
        opcoes.setdefault('service_workers', 'block')
        ctx = await original(**opcoes)
        if vigiar:
            await ctx.add_init_script("addEventListener('securitypolicyviolation',(e)=>console.warn('[protecao] '+e.effectiveDirective+' '+e.blockedURI+' '+e.sourceFile+':'+e.lineNumber))")
            ctx.on('console', lambda m: print('FALHOU: a proteção barrou ' + m.text[11:]) if m.text.startswith('[protecao] ') else None)
        if termos:
            await ctx.add_init_script("try{if(!localStorage.getItem('sk-termos'))localStorage.setItem('sk-termos',JSON.stringify({v:%r,ts:1}))}catch(e){}" % TERMOS_VERSAO)
        # quem entra já logado (#login=1, ou o login falso desta aba) é como quem tem conta no aparelho: o Firebase
        # vem na abertura. Sem isso, o site só baixa o Firebase quando a pessoa pede pra entrar (cabeca/firebase.js).
        await ctx.add_init_script("try{if(/login=1/.test(location.hash)||sessionStorage.getItem('fake-login')==='1'||sessionStorage.getItem('fake-email'))sessionStorage.setItem('sk-fb','1')}catch(e){}")
        if not primeira_visita:
            # RPG já escolhido e sem a tela de escolha que abre toda vez (sk-pular-rpg vale uma carga; o script roda em todas)
            await ctx.add_init_script("try{if(!localStorage.getItem('sk-sistema'))localStorage.setItem('sk-sistema','cpr');sessionStorage.setItem('sk-pular-rpg','1')}catch(e){}")
        return ctx
    b.new_context = novo_contexto
    return b


async def txt(pg, sel): return await pg.evaluate(f"(()=>{{const e=document.querySelector({sel!r});return e?e.textContent:null}})()")
async def msgs(pg): return await pg.evaluate("[...document.querySelectorAll('#comu .cm-err, #comu [role=status]')].map(e=>e.textContent)")
async def toasts(pg): return await pg.evaluate("[...document.querySelectorAll('.cm-toast')].map(t=>t.textContent)")
async def neg(pg): return await pg.evaluate("window.__FAKE ? __FAKE.negados.splice(0) : 'sem fake'")


async def esperar(pg, expr, ms=30000):
    """Espera a expressão valer. No lugar do wait_for_function do Playwright, que usa eval, e a proteção do site não deixa."""
    for _ in range(ms // 50):
        if await pg.evaluate(f"!!({expr})"):
            return
        await pg.wait_for_timeout(50)
    raise TimeoutError(expr)


async def buscar(pg, code):
    await pg.fill('.cm-in-codigo', code)
    await pg.click('#comu button:has-text("Buscar sessão")')
    await pg.wait_for_timeout(500)

# da Comunidade pra ficha, como a pessoa faz: ☰ → a página da ficha que estava aberta por baixo
IR_FICHA = ("(()=>{document.querySelector('#comu .cm-app').click();"
            "const i=Math.max(0,[...document.querySelectorAll('.sheet')].findIndex((s)=>s.classList.contains('active')));"
            "document.querySelectorAll('#menu .tab')[i].click()})()")


async def comecar(pg, rpg='cpr'):
    """Tela inicial: marca o sistema e toca em Começar (o que a pessoa faz)."""
    await pg.click(f'#sk-rpg .ini-card[data-rpg="{rpg}"]')
    await pg.click('#sk-rpg .ini-comecar')
