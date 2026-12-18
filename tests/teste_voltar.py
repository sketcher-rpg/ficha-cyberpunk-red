"""Voltar do celular/navegador: anda pra trás dentro do Sketcher em vez de sair do site. Fecha o que está por cima
(menu ☰, Criação rápida) e volta de tela em tela: página da ficha → outra página → sessões → entrada → tela inicial.
Do primeiro passo pra trás, sai (não fica preso). O que a pessoa fechou sozinha não vira um voltar "morto"."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

URL = 'https://ficha.test/index.html#solo=1'
falhas = []


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)
    if not cond:
        falhas.append(msg)


LUGAR = "__voltar.lugar()"
MENU = "document.getElementById('menu').classList.contains('open')"


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        errs = []
        ctx = await b.new_context(primeira_visita=True, viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('https://ficha.test/index.html'); await pg.goto(URL); await pg.wait_for_timeout(1500)

        async def voltar(espera=500):
            await pg.go_back(); await pg.wait_for_timeout(espera)

        checar(await pg.evaluate(LUGAR) == 'inicio', 'começa na tela inicial')
        await comecar(pg); await pg.wait_for_timeout(500)
        checar(await pg.evaluate(LUGAR) == 'entrada', 'Começar → entrada das sessões')
        await pg.click('#comu .sk-escolha.player'); await pg.wait_for_timeout(500)
        checar(await pg.evaluate(LUGAR) == 'lobby:player', 'Player → sessões')
        # vai pra ficha e troca de página pelo menu ☰ (cada passo com toque)
        await pg.click('#comu .cm-app'); await pg.wait_for_timeout(300)
        await pg.click('#menu .tab >> nth=0'); await pg.wait_for_timeout(400)
        checar(await pg.evaluate(LUGAR) == 'pag:0', f'ficha, página 1 ({await pg.evaluate(LUGAR)})')
        await pg.click('#btn-menu'); await pg.wait_for_timeout(300)
        await pg.click('#menu .tab >> nth=3'); await pg.wait_for_timeout(400)
        checar(await pg.evaluate(LUGAR) == 'pag:3', 'Anotações')
        # abre o menu e volta: fecha só o menu
        await pg.click('#btn-menu'); await pg.wait_for_timeout(300)
        checar(await pg.evaluate(MENU), 'menu ☰ aberto')
        await voltar()
        checar(not await pg.evaluate(MENU) and await pg.evaluate(LUGAR) == 'pag:3', 'voltar fecha o menu e fica nas Anotações')
        await voltar()
        checar(await pg.evaluate(LUGAR) == 'pag:0', f'voltar → página 1 da ficha ({await pg.evaluate(LUGAR)})')
        await voltar()
        checar(await pg.evaluate(LUGAR) == 'lobby:player', f'voltar → sessões ({await pg.evaluate(LUGAR)})')
        await voltar()
        checar(await pg.evaluate(LUGAR) == 'entrada', f'voltar → entrada ({await pg.evaluate(LUGAR)})')
        await voltar()
        checar(await pg.evaluate(LUGAR) == 'inicio', f'voltar → tela inicial ({await pg.evaluate(LUGAR)})')
        checar(await pg.evaluate("document.querySelector('#sk-rpg .ini-card.on')?.dataset.rpg") == 'cpr', 'com o Cyberpunk RED marcado (é só Começar de novo)')
        # avançar também anda
        await pg.go_forward(); await pg.wait_for_timeout(500)
        checar(await pg.evaluate(LUGAR) == 'entrada', 'avançar → entrada de novo')
        await voltar()

        # Criação rápida fecha com o voltar; fechada no ✕, o voltar seguinte não fica "morto"
        await comecar(pg); await pg.wait_for_timeout(400)
        await pg.click('#comu .sk-escolha.player'); await pg.wait_for_timeout(400)
        await pg.click('#comu .cm-app'); await pg.wait_for_timeout(300)
        await pg.click('#menu .tab >> nth=0'); await pg.wait_for_timeout(400)
        await pg.click('#btn-menu'); await pg.wait_for_timeout(300)
        await pg.click('#btn-criar'); await pg.wait_for_timeout(500)
        checar(await pg.evaluate("!document.getElementById('sk-cria').hidden"), 'Criação rápida aberta')
        await voltar()
        checar(await pg.evaluate("document.getElementById('sk-cria').hidden") and await pg.evaluate(LUGAR) == 'pag:0', 'voltar fecha a Criação rápida e fica na ficha')
        await pg.click('#btn-menu'); await pg.wait_for_timeout(300)
        await pg.click('#btn-menu-close'); await pg.wait_for_timeout(300)
        await voltar(900)
        checar(await pg.evaluate(LUGAR) == 'lobby:player', f'menu fechado no ✕: o voltar vai direto pras sessões ({await pg.evaluate(LUGAR)})')

        # do primeiro passo pra trás, sai do site (não prende a pessoa)
        await voltar(); await voltar(); await voltar(800)
        checar(not pg.url.startswith(URL) or await pg.evaluate("location.href") != URL, f'do começo, o voltar sai do site ({pg.url})')
        await ctx.close()

        print('errors', errs)
        if falhas:
            print('FALHOU:', len(falhas), 'checagens')
        await b.close()

asyncio.run(main())
