"""Teclado: menu fechado fora do caminho do Tab, e o foco preso dentro da janela aberta, voltando pra quem abriu."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 850})
        await ctx.route('**/*', handler)
        errs = []
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1500)
        foco = lambda: pg.evaluate("document.activeElement.id || document.activeElement.className || document.activeElement.tagName")
        no_menu = lambda: pg.evaluate("document.getElementById('menu').contains(document.activeElement)")
        await pg.evaluate("showPage(0); document.getElementById('btn-menu').focus()")
        await pg.keyboard.press('Tab')
        checar(not await no_menu() and await foco() != 'zoom-fab', 'com o menu fechado o Tab não entra nele')
        await pg.evaluate("document.getElementById('btn-menu').focus()")
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(350)
        checar(await foco() == 'btn-menu-close', 'abrir o menu leva o foco pra dentro dele')
        await pg.evaluate("document.getElementById('btn-savebak').focus()")
        await pg.evaluate("(() => { window.__r = 'nada'; confirmar('Teste?').then((r) => { window.__r = r; }); })()")
        passou = []
        for _ in range(3):
            await pg.keyboard.press('Tab')
            passou.append(await pg.evaluate("!!document.activeElement.closest('.cfm')"))
        checar(all(passou), 'o Tab dá a volta dentro da confirmação')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(150)
        checar(await pg.evaluate('window.__r') is False and await foco() == 'btn-savebak', 'fechar a confirmação devolve o foco pro botão que abriu')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(350)
        checar(await foco() == 'btn-menu', 'fechar o menu devolve o foco pro botão do menu')
        await pg.evaluate("showPage(3)"); await pg.wait_for_timeout(400)
        await pg.evaluate("document.getElementById('nt-modelo').focus()")
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        await pg.keyboard.press('Shift+Tab'); await pg.keyboard.press('Shift+Tab')
        checar(await pg.evaluate("!!document.activeElement.closest('.jn')"), 'o Tab ao contrário também fica na janela de modelos')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(150)
        checar(await foco() == 'nt-modelo', 'fechar a janela de modelos devolve o foco')
        print('errors', errs)
        await b.close()

asyncio.run(main())
