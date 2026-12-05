"""Perícias de EMP usam o EMP atual (o quadrado pequeno "DE"); vazio, usam o EMP grande."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

ATR = "[...document.querySelectorAll('.calc.atr[data-stat=\"EMP\"]')].map(c => c.textContent)"
BASE_ORATORIA = ("(() => { const n = document.querySelector('input[data-nvl][data-atr=\"EMP\"]');"
                 " const c = [...document.querySelectorAll('.calc.base')].find(c => c.dataset.nvlf === n.dataset.f);"
                 " return c.textContent; })()")


async def digitar(pg, campo, valor):
    el = pg.locator(f'input[data-f="{campo}"]').first
    await el.fill(valor)
    await el.dispatch_event('input')
    await pg.wait_for_timeout(150)


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        erros = []
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html')
        await pg.wait_for_timeout(1200)
        await pg.evaluate('showPage(0)')

        await digitar(pg, 'EMP', '8')
        n = await pg.evaluate("document.querySelector('input[data-nvl][data-atr=\"EMP\"]').dataset.f")
        await digitar(pg, n, '2')
        atr = await pg.evaluate(ATR)
        assert atr and all(v == '8' for v in atr), f'sem DE, ATR de EMP devia ser 8: {atr}'
        assert await pg.evaluate(BASE_ORATORIA) == '10', 'BASE devia ser 2 + 8'

        await digitar(pg, 'EMP TOTAL', '5')
        atr = await pg.evaluate(ATR)
        assert all(v == '5' for v in atr), f'com DE = 5, ATR de EMP devia ser 5: {atr}'
        assert await pg.evaluate(BASE_ORATORIA) == '7', 'BASE devia ser 2 + 5'

        await digitar(pg, 'EMP TOTAL', '')
        atr = await pg.evaluate(ATR)
        assert all(v == '8' for v in atr), f'DE apagado, ATR volta pro EMP grande: {atr}'

        assert not erros, erros
        print('ok: perícias de EMP usam o EMP atual (DE)')
        await b.close()

asyncio.run(main())
