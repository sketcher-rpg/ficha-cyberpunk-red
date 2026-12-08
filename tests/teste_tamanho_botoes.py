"""Tamanho dos botões (menu da conta → Aparência; scripts/cabeca/botoes.js + estilos/nucleo/botoes.css): o padrão é
125%; escolher 100% ou 150% muda todos os botões na hora (a barra da leitura de livros cresce em altura e a gaveta
desce junto), o menu da conta continua preso no botão, a escolha fica no aparelho depois de recarregar e os cartões
grandes (Mestre/Player) não mudam."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)


ZOOM = """() => ({ item: getComputedStyle(document.querySelector('#menu .m-item')).zoom,
  cartao: document.querySelector('.sk-escolha') ? getComputedStyle(document.querySelector('.sk-escolha')).zoom : null,
  salvo: localStorage.getItem('sk-botoes') })"""
ESCOLHA = """() => [...document.querySelectorAll('#cm-conta-painel .cm-conta-tam .cm-seg-b')].map(b => b.textContent + (b.classList.contains('on') ? '*' : ''))"""
PRESO = """() => { const p = document.getElementById('cm-conta-painel').getBoundingClientRect(), b = document.querySelector('#comu .cm-bar .cm-conta').getBoundingClientRect();
  return { dx: Math.round(Math.abs(p.right - b.right)), dy: Math.round(p.top - b.bottom) }; }"""
LEITURA = """() => { const b = document.getElementById('lvb-menu').getBoundingClientRect(), d = document.getElementById('lvdrawer').getBoundingClientRect();
  return { alt: Math.round(b.height), gaveta: Math.round(d.top - b.bottom) }; }"""


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 820})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        erros = []
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#u=gm&login=1&solo=1'); await pg.wait_for_timeout(1500)
        z = await pg.evaluate(ZOOM)
        checar(z['item'] == '1.25' and z['cartao'] == '1' and z['salvo'] is None, f'padrão: botões em 125%, cartões grandes sem mudar: {z}')

        await pg.click('#comu .cm-bar .cm-conta'); await pg.wait_for_timeout(1300)
        e = await pg.evaluate(ESCOLHA)
        checar(e == ['100%', '125%*', '150%'], f'Aparência mostra o tamanho dos botões com 125% marcado: {e}')
        await pg.click('#cm-conta-painel .cm-conta-tam .cm-seg-b[data-zb="1.5"]'); await pg.wait_for_timeout(500)
        z = await pg.evaluate(ZOOM)
        checar(z['item'] == '1.5' and z['salvo'] == '1.5', f'150%: muda na hora e fica salvo: {z}')
        checar(await pg.evaluate(ESCOLHA) == ['100%', '125%', '150%*'], 'o 150% fica marcado')
        pr = await pg.evaluate(PRESO)
        checar(pr['dx'] <= 8 and 0 <= pr['dy'] <= 14, f'o menu da conta continua preso no botão (que cresceu): {pr}')

        await pg.reload(); await pg.wait_for_timeout(1500)
        z = await pg.evaluate(ZOOM)
        checar(z['item'] == '1.5', f'depois de recarregar continua em 150%: {z}')

        # leitura de livros: a barra cresce em altura e a gaveta desce junto
        await pg.click('.sk-escolha.mestre'); await pg.wait_for_timeout(500)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(500)
        await pg.evaluate('showPage(5)'); await pg.wait_for_timeout(800)
        await pg.evaluate("document.getElementById('lvb-menu').click()"); await pg.wait_for_timeout(1200)
        l = await pg.evaluate(LEITURA)
        checar(l['alt'] == 60 and 0 <= l['gaveta'] <= 12, f'leitura em 150%: botões de 60px e a gaveta logo embaixo: {l}')
        await pg.evaluate("window.__skBotoes('1')"); await pg.wait_for_timeout(300)
        l = await pg.evaluate(LEITURA)
        checar(l['alt'] == 40 and 0 <= l['gaveta'] <= 12, f'leitura em 100%: botões de 40px e a gaveta logo embaixo: {l}')
        z = await pg.evaluate(ZOOM)
        checar(z['item'] == '1' and z['salvo'] == '1', f'100%: botões no tamanho de antes: {z}')
        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

asyncio.run(main())
