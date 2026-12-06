"""A conta aparece na barra da ficha mesmo antes de escolher Mestre/Player ou entrar numa sessão."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

ESTADO = ("(() => { const tb = document.querySelector('.toolbar .cm-tb'); const c = tb && tb.querySelector('.cm-conta');"
          " const s = tb && tb.querySelector('.cm-sino'); const vis = (x) => !!(x && x.offsetWidth);"
          " return tb && { barra: !tb.hidden, conta: !c.hidden, nome: c.querySelector('.cm-conta-nome').textContent, sino: !s.hidden, sinoVisivel: vis(s) }; })()")


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        erros = []
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#u=p1&login=1')
        await pg.wait_for_timeout(1500)
        e = await pg.evaluate(ESTADO)
        assert e and e['barra'] and e['conta'], f'conta devia estar na barra da ficha logo ao abrir: {e}'
        assert e['nome'] and e['nome'] != 'Entrar', f'conta logada devia mostrar o nome: {e}'
        assert not e['sino'] and not e['sinoVisivel'], f'sino só depois de escolher o papel: {e}'

        await pg.click('.sk-escolha.player')
        await pg.wait_for_timeout(400)
        e = await pg.evaluate(ESTADO)
        assert e['conta'] and e['sino'], f'depois de escolher Player, conta e sino: {e}'

        ctx2 = await b.new_context(viewport={'width': 1400, 'height': 900})
        await ctx2.route('**/*', handler)
        pg2 = await ctx2.new_page()
        await pg2.goto('https://ficha.test/index.html')
        await pg2.wait_for_timeout(1500)
        e = await pg2.evaluate(ESTADO)
        assert e and e['conta'] and e['nome'] == 'Entrar', f'sem login, a barra mostra "Entrar": {e}'

        assert not erros, erros
        print('ok: conta sempre na barra da ficha')
        await b.close()

asyncio.run(main())
