"""Menu ☰: passar o mouse num item deixa o nome "fatiado" por uma linha, que vira um pulso com números
em volta (scripts/nucleo/menu-efeito.js). Tirar o mouse volta ao normal; o texto do item não muda.
"""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)


ESTADO = """(s) => { const it = document.querySelector(s); const t = it.querySelector('.m-txt');
  return { corte: it.classList.contains('m-corte'), linha: !!it.querySelector('.m-fx path'), nums: it.querySelectorAll('.m-fx i').length,
           txt: t ? t.dataset.txt : null, texto: it.textContent }; }"""


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        errs = []
        for escuro in ('0', '1'):
            ctx = await b.new_context(viewport={'width': 1300, 'height': 850})
            await ctx.route('**/*', handler)
            await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%s')}catch(e){}" % escuro)
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1500)
            await pg.click('.sk-escolha.player'); await pg.wait_for_timeout(300)
            await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(500)
            if escuro == '1':
                await pg.evaluate("applyTheme('#21a0cf')")
            await pg.evaluate("openMenu(true)"); await pg.wait_for_timeout(500)
            item = '#menu .tab[data-page="1"]'
            antes = await pg.evaluate("(s) => document.querySelector(s).textContent", item)
            await pg.hover(item); await pg.wait_for_timeout(700)
            e = await pg.evaluate(ESTADO, item)
            checar(e['corte'] and e['linha'] and e['nums'] > 0, f'mouse em cima: nome cortado, linha e números ({e["nums"]})')
            checar(e['txt'] == antes and e['texto'] == antes, 'o texto do item continua o mesmo')
            await pg.screenshot(path=f'tests/saida/menu_efeito_{escuro}.png', clip={'x': 0, 'y': 150, 'width': 330, 'height': 330})
            await pg.hover('#menu .tab[data-page="3"]'); await pg.wait_for_timeout(400)
            e2 = await pg.evaluate(ESTADO, item)
            checar(not e2['corte'] and not e2['linha'], 'passar pro próximo item tira o efeito do anterior')
            checar((await pg.evaluate(ESTADO, '#menu .tab[data-page="3"]'))['corte'], 'e liga no novo')
            await pg.mouse.move(900, 500); await pg.wait_for_timeout(300)
            checar(await pg.evaluate("!document.querySelector('#menu .m-corte, #menu .m-fx')"), 'tirar o mouse do menu volta ao normal')
            # item com contador/"Trocar" do lado: o efeito não passa por cima deles
            await pg.hover('#btn-rpg'); await pg.wait_for_timeout(500)
            r = await pg.evaluate("""(() => { const it = document.getElementById('btn-rpg'), s = it.querySelector('small').getBoundingClientRect();
              return [...it.querySelectorAll('.m-fx i')].every((d) => d.getBoundingClientRect().right <= s.left + 2); })()""")
            checar(r, 'no item do RPG os números ficam antes do "Trocar"')
            # toque não liga o efeito
            await pg.mouse.move(900, 500); await pg.wait_for_timeout(200)
            await pg.evaluate("""(() => { const it = document.querySelector('#menu .tab[data-page="2"]');
              it.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'touch' })); })()""")
            checar(await pg.evaluate("!document.querySelector('#menu .m-corte')"), 'no toque não tem efeito')
            await ctx.close()
        print('errors', errs)
        await b.close()

asyncio.run(main())
