"""Glitch ao passar o mouse (scripts/nucleo/glitch.js): o nome e o ícone ficam "fatiados" e o corte vira uma
linha com dentes e números. Vale pros itens do menu ☰ e pros botões menores (☰, sino, barras das páginas,
botões da Comunidade…). Tirar o mouse volta ao normal; o texto dos botões não muda.
"""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)


ESTADO = """(s) => { const it = document.querySelector(s); const t = it.querySelector('.gl-txt'), ic = it.querySelector(':scope > .ic');
  return { on: it.classList.contains('gl-on'), linha: !!it.querySelector('.gl-fx path'), nums: it.querySelectorAll('.gl-fx i').length + document.querySelectorAll('.gl-nums i').length,
           txt: t ? t.dataset.txt : null, texto: it.textContent,
           icone: ic ? getComputedStyle(ic, '::before').backgroundImage.startsWith('url') && getComputedStyle(ic).backgroundImage === 'none' : null }; }"""
LIMPO = "(s) => { const it = document.querySelector(s); return !it.classList.contains('gl-on') && !it.querySelector('.gl-fx, .gl-txt') && !document.querySelector('.gl-nums'); }"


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
            await pg.goto('https://ficha.test/index.html#u=p1&login=1'); await pg.wait_for_timeout(1500)
            await pg.click('.sk-escolha.player'); await pg.wait_for_timeout(300)
            await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(500)
            await pg.mouse.move(700, 600)
            if escuro == '1':
                await pg.evaluate("applyTheme('#21a0cf')")

            # ----- menu ☰ -----
            await pg.evaluate("openMenu(true)"); await pg.wait_for_timeout(500)
            item = '#menu .tab[data-page="1"]'
            antes = await pg.evaluate("(s) => document.querySelector(s).textContent", item)
            await pg.hover(item); await pg.wait_for_timeout(700)
            e = await pg.evaluate(ESTADO, item)
            checar(e['on'] and e['linha'] and e['nums'] > 0, f'menu: nome cortado, linha e números ({e["nums"]})')
            checar(e['txt'] == antes and e['texto'] == antes, 'menu: o texto do item continua o mesmo')
            await pg.screenshot(path=f'tests/saida/glitch_menu_{escuro}.png', clip={'x': 0, 'y': 150, 'width': 330, 'height': 330})
            await pg.hover('#menu .tab[data-page="3"]'); await pg.wait_for_timeout(400)
            checar(await pg.evaluate(LIMPO, item), 'menu: passar pro próximo item tira o efeito do anterior')
            checar((await pg.evaluate(ESTADO, '#menu .tab[data-page="3"]'))['on'], 'menu: e liga no novo')
            await pg.hover('#btn-rpg'); await pg.wait_for_timeout(500)
            r = await pg.evaluate("""(() => { const it = document.getElementById('btn-rpg'), s = it.querySelector('small').getBoundingClientRect();
              return [...it.querySelectorAll('.gl-fx i')].every((d) => d.getBoundingClientRect().right <= s.left + 2); })()""")
            checar(r, 'menu: no item do RPG os números ficam antes do "Trocar"')
            await pg.mouse.move(900, 500); await pg.wait_for_timeout(300)
            checar(await pg.evaluate("!document.querySelector('#menu .gl-on, #menu .gl-fx')"), 'menu: tirar o mouse volta ao normal')
            await pg.evaluate("openMenu(false)"); await pg.wait_for_timeout(400)

            # ----- botão só de ícone: ☰ da barra -----
            await pg.hover('#btn-menu'); await pg.wait_for_timeout(500)
            e = await pg.evaluate(ESTADO, '#btn-menu')
            checar(e['on'] and e['icone'] and e['linha'] and e['nums'] > 0, f'botão ☰: ícone fatiado, a linha dos lados e números ({e["nums"]})')
            capa = await pg.evaluate("""(() => { const b = document.querySelector('#btn-menu .ic').getBoundingClientRect();
              return [...document.querySelectorAll('.gl-nums i')].every((d) => { const r = d.getBoundingClientRect(), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
                return !(x > b.left && x < b.right && y > b.top && y < b.bottom); }); })()""")
            checar(capa, 'botão ☰: os números não cobrem o ícone')
            await pg.screenshot(path=f'tests/saida/glitch_hamb_{escuro}.png', clip={'x': 0, 'y': 0, 'width': 420, 'height': 70})
            await pg.mouse.move(700, 600); await pg.wait_for_timeout(200)
            checar(await pg.evaluate(LIMPO, '#btn-menu'), 'botão ☰: tirar o mouse volta ao normal')

            # ----- botão de texto da página Anotações -----
            await pg.evaluate("showPage(3)"); await pg.wait_for_timeout(600)
            bt = '#np-add'
            antes = await pg.evaluate("(s) => document.querySelector(s).textContent", bt)
            await pg.hover(bt); await pg.wait_for_timeout(500)
            e = await pg.evaluate(ESTADO, bt)
            checar(e['on'] and (e['txt'] or e['icone']) and e['nums'] > 0, 'barra de Anotações: botão fatiado, com números')
            checar(e['texto'] == antes, 'barra de Anotações: o texto do botão não muda')
            await pg.mouse.move(700, 700); await pg.wait_for_timeout(200)
            checar(await pg.evaluate(LIMPO, bt) and await pg.evaluate("(s) => document.querySelector(s).textContent", bt) == antes, 'barra de Anotações: volta igual')
            await pg.evaluate("showPage(0)"); await pg.wait_for_timeout(400)

            # ----- Comunidade: menu da conta (botão largo ganha dentes e números) -----
            await pg.evaluate("__comuAbrir()"); await pg.wait_for_timeout(800)
            await pg.evaluate("[...document.querySelectorAll('.cm-conta')].find(e=>e.offsetParent).click()"); await pg.wait_for_timeout(500)
            perfil = '.cm-conta-painel .cm-largo'
            await pg.hover(perfil); await pg.wait_for_timeout(700)
            e = await pg.evaluate(ESTADO, perfil)
            checar(e['on'] and e['linha'] and e['nums'] > 0, f'menu da conta: "{e["texto"]}" fatiado, com linha e números ({e["nums"]})')
            await pg.screenshot(path=f'tests/saida/glitch_conta_{escuro}.png', clip={'x': 880, 'y': 40, 'width': 420, 'height': 200})
            await pg.mouse.move(300, 600); await pg.wait_for_timeout(200)
            # clicar num botão que redesenha a tela não deixa sobra
            await pg.hover('.cm-conta-painel .cm-largo >> nth=1'); await pg.wait_for_timeout(300)
            await pg.click('.cm-conta-painel .cm-largo >> nth=1'); await pg.wait_for_timeout(600)
            checar(await pg.evaluate("!document.querySelector('.gl-on .gl-fx') || !!document.querySelector('.gl-on:hover')"), 'clicar e redesenhar não deixa o efeito preso')

            # ----- toque não liga -----
            await pg.mouse.move(300, 600); await pg.wait_for_timeout(200)
            await pg.evaluate("""(() => { const it = document.querySelector('#comu .cm-app');
              it.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'touch' })); })()""")
            checar(await pg.evaluate("!document.querySelector('.gl-on')"), 'no toque não tem efeito')
            await ctx.close()
        print('errors', errs)
        await b.close()

asyncio.run(main())
