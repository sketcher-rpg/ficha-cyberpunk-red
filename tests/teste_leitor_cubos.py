"""Barra do leitor de livros (scripts/livros/barra-cubos.js): tocar na página faz a barra sumir em cubos e
tocar de novo remonta em cubos. O estado (e os cliques) mudam na hora; no fim não sobra canvas nem recorte;
dois toques rápidos terminam no estado certo; pra quem pede menos movimento, só some/aparece."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)


ESTADO = """() => { const b = document.getElementById('lvbar'), cs = getComputedStyle(b);
  return { oculta: b.classList.contains('oculta'), cubos: b.classList.contains('lvb-cubos'), canvas: document.querySelectorAll('.lv-cubos').length,
           recorte: b.style.clipPath, opac: cs.opacity, clique: cs.pointerEvents }; }"""


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        errs = []
        for menos in (False, True):
            for tam in ([1300, 760], [390, 760]):
                ctx = await b.new_context(viewport={'width': tam[0], 'height': tam[1]}, reduced_motion='reduce' if menos else 'no-preference')
                await ctx.route('**/*', handler)
                pg = await ctx.new_page()
                pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto('https://ficha.test/index.html#u=p1&login=1&solo=1'); await pg.wait_for_timeout(1500)
                await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(600)
                await pg.evaluate('showPage(5)'); await pg.wait_for_timeout(1000)
                nome = f'{tam[0]}px{" (menos movimento)" if menos else ""}'
                st = await pg.evaluate(ESTADO)
                checar(not st['oculta'] and st['opac'] == '1', f'{nome}: barra aparecendo ao entrar na leitura')
                await pg.mouse.click(tam[0] // 2, tam[1] - 40)
                st = await pg.evaluate(ESTADO)
                if menos:
                    checar(st['oculta'] and not st['canvas'] and not st['cubos'], f'{nome}: some sem os cubos')
                else:
                    checar(st['oculta'] and st['canvas'] == 1 and st['cubos'] and st['clique'] == 'none' and st['opac'] == '1',
                           f'{nome}: sumindo em cubos (já sem clique, ainda visível recortada): {st["oculta"]} {st["canvas"]} {st["clique"]} {st["opac"]}')
                await pg.wait_for_timeout(900)
                st = await pg.evaluate(ESTADO)
                checar(st['oculta'] and not st['canvas'] and not st['cubos'] and not st['recorte'] and st['opac'] == '0', f'{nome}: sumiu e limpou: {st}')
                await pg.mouse.click(tam[0] // 2, tam[1] - 40)
                st = await pg.evaluate(ESTADO)
                if not menos:
                    checar(not st['oculta'] and st['canvas'] == 1 and st['cubos'] and 'path(' in st['recorte'], f'{nome}: remontando em cubos: {st["oculta"]} {st["canvas"]}')
                await pg.wait_for_timeout(900)
                st = await pg.evaluate(ESTADO)
                checar(not st['oculta'] and not st['canvas'] and not st['cubos'] and not st['recorte'] and st['opac'] == '1', f'{nome}: voltou inteira: {st}')
                if not menos:
                    # dois toques rápidos: termina visível e limpo
                    await pg.mouse.click(tam[0] // 2, tam[1] - 40); await pg.wait_for_timeout(120)
                    await pg.mouse.click(tam[0] // 2, tam[1] - 40); await pg.wait_for_timeout(900)
                    st = await pg.evaluate(ESTADO)
                    checar(not st['oculta'] and not st['canvas'] and not st['recorte'] and st['opac'] == '1', f'{nome}: dois toques rápidos: visível e limpa: {st}')
                    # sair da página no meio do efeito não deixa canvas
                    await pg.mouse.click(tam[0] // 2, tam[1] - 40); await pg.wait_for_timeout(80)
                    await pg.evaluate('showPage(0)'); await pg.wait_for_timeout(300)
                    st = await pg.evaluate(ESTADO)
                    checar(not st['canvas'] and not st['cubos'] and not st['recorte'], f'{nome}: trocar de página no meio limpa o efeito: {st}')
                await ctx.close()
        print('errors', errs)
        await b.close()

asyncio.run(main())
