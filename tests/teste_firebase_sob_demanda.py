"""Firebase sob demanda (scripts/cabeca/firebase.js): quem não tem conta no aparelho abre o site, entra na Comunidade
e usa a ficha sem baixar o Firebase; ele só vem quando a pessoa pede pra entrar (Google ou e-mail), e depois do login
a página volta com ele. Quem tem conta guardada (sk-conta-vista) recebe o Firebase na abertura, como antes."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
sys.argv = ['x', 'ok']

falhas = []


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)
    if not cond:
        falhas.append(msg)


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        errs = []
        pedidos = []

        async def contar(route):
            if 'gstatic.com/firebasejs' in route.request.url or route.request.url.endswith('/fb.js'):
                pedidos.append(route.request.url)
            return await handler(route)

        # 1) sem conta neste aparelho: nada do Firebase na abertura nem na entrada da Comunidade
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}); await ctx.route('**/*', contar)
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('https://ficha.test/index.html#u=gm'); await pg.wait_for_timeout(1500)
        checar(not pedidos, f'abriu sem baixar o Firebase: {pedidos}')
        checar(await pg.evaluate("!window.__FAKE && !window.__cmFbApi"), 'o Firebase não rodou')
        await pg.wait_for_selector('.sk-escolha')
        lado = await pg.evaluate("document.querySelector('#comu .cm-lado-sessoes').innerText")
        checar('Entre pra ver suas sessões' in lado and 'Carregando' not in lado, f'Suas sessões sem conta convida a entrar: {lado!r}')
        checar(await pg.locator('#comu .cm-lado-sessoes button:visible').count() == 2, 'com os botões de Google e e-mail')
        await pg.click('.sk-escolha.mestre'); await pg.wait_for_timeout(500)
        await pg.mouse.move(700, 450); await pg.wait_for_timeout(300)  # o mouse por cima da caixa de entrar não baixa
        txt_comu = (await pg.evaluate("document.querySelector('#comu').innerText")).lower()
        checar('entrar com google' in txt_comu and 'conectando' not in txt_comu, f'Mestre sem conta mostra o Entrar: {txt_comu[:160]!r}')
        checar(not pedidos, f'escolher Mestre não baixou o Firebase: {pedidos}')
        # a ficha funciona sem ele
        checar(await pg.evaluate("!document.documentElement.classList.contains('cm-gate')"), 'a ficha ficou liberada')

        # 1b) o botão da entrada também entra, e a lista deixa o convite
        c2 = await b.new_context(viewport={'width': 1400, 'height': 900}); await c2.route('**/*', handler)
        p2 = await c2.new_page(); p2.on('pageerror', lambda e: errs.append(str(e)))
        await p2.goto('https://ficha.test/index.html#u=p1&solo=1'); await p2.wait_for_timeout(1500)
        await p2.click('#comu .cm-lado-sessoes button:has-text("Entrar com Google")'); await p2.wait_for_timeout(2500)
        lado = await p2.evaluate("document.querySelector('#comu .cm-lado-sessoes').innerText")
        checar(await p2.evaluate("__comuEstado.me") == 'p1' and 'Nenhuma sessão ainda' in lado, f'entrou por Suas sessões e a lista carregou: {lado!r}')
        await c2.close()

        # 2) Entrar com Google: baixa o Firebase, entra e a página volta já com ele (e com a conta)
        await pg.click('#comu button:has-text("Entrar com Google")'); await pg.wait_for_timeout(2500)
        checar(any('gstatic' in u for u in pedidos), 'o Entrar baixou o Firebase')
        checar(await pg.evaluate("__comuEstado && __comuEstado.me") == 'gm', 'entrou na conta e a Comunidade conectou')
        checar(await pg.evaluate("!!localStorage.getItem('sk-conta-vista')"), 'a conta ficou lembrada no aparelho')
        await ctx.close()

        # 3) conta já lembrada no aparelho: o Firebase vem na abertura (a lista de sessões aparece na hora)
        pedidos.clear()
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}); await ctx.route('**/*', contar)
        await ctx.add_init_script("try{localStorage.setItem('sk-conta-vista',JSON.stringify({nome:'Ana',email:'p1@x',foto:''}))}catch(e){}")
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('https://ficha.test/index.html#u=p1'); await pg.wait_for_timeout(1500)
        checar(any('gstatic' in u for u in pedidos), 'com conta lembrada, o Firebase vem na abertura')
        await ctx.close()

        # 4) Entrar com e-mail (tela inicial) também carrega na hora de entrar
        pedidos.clear()
        ctx = await b.new_context(primeira_visita=True, viewport={'width': 1440, 'height': 924}); await ctx.route('**/*', contar)
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1500)
        checar(not any('gstatic' in u for u in pedidos), 'tela inicial sem conta não baixa o Firebase')
        await pg.click('#sk-rpg .ini-conta button:has-text("Criar conta")'); await pg.wait_for_timeout(200)
        await pg.fill('#sk-conta-email input[name=nome]', 'Teste Leve')
        await pg.fill('#sk-conta-email input[name=email]', 'leve@exemplo.com')
        for nome in ('senha', 'senha2'):
            if await pg.locator(f'#sk-conta-email input[name={nome}]').count():
                await pg.fill(f'#sk-conta-email input[name={nome}]', 'segredo123')
        await pg.click('#sk-conta-email button[type=submit]'); await pg.wait_for_timeout(2500)
        checar(any('gstatic' in u for u in pedidos), 'criar conta baixou o Firebase')
        conta = await pg.evaluate("JSON.stringify(window.__cmConta)")
        checar('leve@exemplo.com' in (conta or ''), f'criou a conta e voltou logado: {conta}')
        await ctx.close()

        checar(not errs, f'sem erros na página: {errs}')
        await b.close()
    if falhas:
        print('FALHOU:', len(falhas), 'checagem(ns)')
        sys.exit(1)


asyncio.run(main())
