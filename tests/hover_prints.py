"""Prints do botão de voltar da entrada com o mouse em cima (PC, claro e escuro)."""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import handler, lancar, async_playwright  # noqa: E402
DEST = sys.argv[1]; sys.argv = ['x', 'ok']; os.makedirs(DEST, exist_ok=True)
async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        for escuro in (False, True):
            ctx = await b.new_context(viewport={'width': 1875, 'height': 936}, device_scale_factor=2)
            await ctx.route('**/*', handler)
            await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%s')}catch(e){}" % ('1' if escuro else '0'))
            pg = await ctx.new_page()
            await pg.goto('https://ficha.test/index.html#u=gm&login=1'); await pg.wait_for_timeout(2500)
            await pg.hover('.cm-esc-trocar'); await pg.wait_for_timeout(600)
            suf = '-escuro' if escuro else ''
            await pg.screenshot(path=os.path.join(DEST, f'hover{suf}.png'), clip={'x': 40, 'y': 20, 'width': 720, 'height': 140})
            await ctx.close()
        await b.close()
asyncio.run(main())
