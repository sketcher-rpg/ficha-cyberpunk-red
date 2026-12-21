"""Tamanho dos botões (menu da conta → Aparência; scripts/cabeca/botoes.js + estilos/nucleo/botoes.css): uma barra
com 100% no meio, 50% no começo e 300% no fim; o padrão é 125%. Arrastar muda todos os botões na hora (a barra da leitura de livros cresce em altura e a gaveta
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
BARRA = """() => { const b = document.querySelector('#cm-conta-painel .cm-conta-tam-barra');
  return { pos: +b.value, max: +b.max, valor: document.querySelector('#cm-conta-painel .cm-conta-tam-v').textContent }; }"""
MOVER = """(s) => { const b = document.querySelector('#cm-conta-painel .cm-conta-tam-barra'); b.value = String(s);
  b.dispatchEvent(new Event('input', { bubbles: true })); return document.querySelector('#cm-conta-painel .cm-conta-tam-v').textContent; }"""
PRESO = """() => { const p = document.getElementById('cm-conta-painel').getBoundingClientRect(), b = [...document.querySelectorAll('#comu .cm-conta')].find((e) => e.getClientRects().length > 0).getBoundingClientRect();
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

        await pg.click('#comu .cm-conta:visible')  # no PC a entrada não tem a barra de cima: a conta fica no alto da direita; await pg.wait_for_timeout(1300)
        e = await pg.evaluate(BARRA)
        checar(e['valor'] == '125%' and 100 < e['pos'] < 120 and e['max'] == 200, f'Aparência mostra a barra em 125% (um pouco depois do meio): {e}')
        marcas = await pg.evaluate("[...document.querySelectorAll('#cm-conta-painel .cm-conta-tam-marcas span')].map(s => s.textContent)")
        checar(marcas == ['50%', '100%', '300%'], f'marcas 50% · 100% · 300%: {marcas}')
        for pos, esperado in ((100, '100%'), (0, '50%'), (200, '300%'), (150, '200%')):
            v = await pg.evaluate(MOVER, pos)
            z = await pg.evaluate(ZOOM)
            checar(v == esperado and abs(float(z['item']) - int(esperado[:-1]) / 100) < 0.001, f'barra em {pos}: {v}, botões em {z["item"]}')
        await pg.evaluate(MOVER, 125)  # 1 + 25/100*2 = 150%
        z = await pg.evaluate(ZOOM)
        checar(z['item'] == '1.5' and z['salvo'] == '1.5', f'150%: muda na hora e fica salvo: {z}')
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
        await pg.evaluate("window.__skBotoes(1)"); await pg.wait_for_timeout(300)
        l = await pg.evaluate(LEITURA)
        checar(l['alt'] == 40 and 0 <= l['gaveta'] <= 12, f'leitura em 100%: botões de 40px e a gaveta logo embaixo: {l}')
        z = await pg.evaluate(ZOOM)
        checar(z['item'] == '1' and z['salvo'] == '1', f'100%: botões no tamanho de antes: {z}')
        await pg.evaluate("window.__skBotoes(3)"); await pg.wait_for_timeout(300)
        l = await pg.evaluate(LEITURA)
        checar(l['alt'] == 120 and 0 <= l['gaveta'] <= 12, f'leitura em 300%: botões de 120px e a gaveta logo embaixo: {l}')
        await pg.evaluate("localStorage.setItem('sk-botoes', '9'); window.__skBotoes(window.__skBotoesAtual())")
        checar(await pg.evaluate("localStorage.getItem('sk-botoes')") == '3', 'valor fora da barra fica no limite (300%)')
        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

asyncio.run(main())
