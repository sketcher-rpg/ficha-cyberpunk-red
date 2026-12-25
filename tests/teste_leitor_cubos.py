"""Leitor de livros em cubos (scripts/livros/cubos.js): tocar na página faz as duas barras sumirem em cubos e
tocar de novo remonta; o painel (botão de livros) também monta e desmonta em cubos. O estado (e os cliques) mudam
na hora; no fim não sobra canvas nem recorte; dois toques rápidos terminam no estado certo; sair da leitura
no meio limpa; pra quem pede menos movimento, só some/aparece."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
from teste_livro_mesa import pdf_teste  # noqa: E402


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)


ESTADO = """() => { const b = document.getElementById('lvbar'), cs = getComputedStyle(b);
  return { oculta: b.classList.contains('oculta'), cubos: b.classList.contains('lvb-cubos'), canvas: document.querySelectorAll('.lv-cubos').length,
           recorte: b.style.clipPath, opac: cs.opacity, clique: cs.pointerEvents }; }"""


async def main():
    arq = os.path.join(SAIDA, 'Livro dos cubos.pdf')
    with open(arq, 'wb') as f:
        f.write(pdf_teste(5, 1000))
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
                await pg.evaluate('showPage(5)'); await pg.wait_for_timeout(600)
                await pg.set_input_files('input[type=file][accept*="pdf"]', arq); await pg.wait_for_timeout(1500)  # as barras só somem com um livro aberto
                nome = f'{tam[0]}px{" (menos movimento)" if menos else ""}'
                st = await pg.evaluate(ESTADO)
                checar(not st['oculta'] and st['opac'] == '1', f'{nome}: barra aparecendo ao entrar na leitura')
                await pg.mouse.click(tam[0] // 2, tam[1] // 2)
                st = await pg.evaluate(ESTADO)
                if menos:
                    checar(st['oculta'] and not st['canvas'] and not st['cubos'], f'{nome}: some sem os cubos')
                else:
                    checar(st['oculta'] and st['canvas'] == 2 and st['cubos'] and st['clique'] == 'none' and st['opac'] == '1',
                           f'{nome}: sumindo em cubos (já sem clique, ainda visível recortada): {st["oculta"]} {st["canvas"]} {st["clique"]} {st["opac"]}')
                await pg.wait_for_timeout(900)
                st = await pg.evaluate(ESTADO)
                checar(st['oculta'] and not st['canvas'] and not st['cubos'] and not st['recorte'] and st['opac'] == '0', f'{nome}: sumiu e limpou: {st}')
                await pg.mouse.click(tam[0] // 2, tam[1] // 2)
                st = await pg.evaluate(ESTADO)
                if not menos:
                    checar(not st['oculta'] and st['canvas'] == 2 and st['cubos'] and 'path(' in st['recorte'], f'{nome}: remontando em cubos: {st["oculta"]} {st["canvas"]}')
                await pg.wait_for_timeout(900)
                st = await pg.evaluate(ESTADO)
                checar(not st['oculta'] and not st['canvas'] and not st['cubos'] and not st['recorte'] and st['opac'] == '1', f'{nome}: voltou inteira: {st}')
                # painel de livros (botão no fim da barra): monta e desmonta em cubos
                GAV = """() => { const d = document.getElementById('lvdrawer'), cs = getComputedStyle(d);
                  return { aberta: d.classList.contains('aberta'), cubos: d.classList.contains('lvd-cubos'), canvas: document.querySelectorAll('.lv-cubos').length,
                           recorte: !!d.style.clipPath, mostra: cs.display, clique: cs.pointerEvents }; }"""
                await pg.click('#lvb-menu')
                g = await pg.evaluate(GAV)
                if menos:
                    checar(g['aberta'] and not g['canvas'] and not g['cubos'], f'{nome}: painel abre sem cubos')
                else:
                    checar(g['aberta'] and g['cubos'] and g['canvas'] == 1 and g['recorte'] and g['mostra'] == 'flex', f'{nome}: painel montando em cubos: {g}')
                await pg.wait_for_timeout(1000)
                g = await pg.evaluate(GAV)
                checar(g['aberta'] and not g['cubos'] and not g['canvas'] and not g['recorte'] and g['mostra'] == 'flex', f'{nome}: painel aberto e inteiro: {g}')
                await pg.click('#lvb-menu')
                g = await pg.evaluate(GAV)
                if not menos:
                    checar(not g['aberta'] and g['cubos'] and g['canvas'] == 1 and g['mostra'] == 'flex' and g['clique'] == 'none', f'{nome}: painel desmontando em cubos (sem clique): {g}')
                await pg.wait_for_timeout(1000)
                g = await pg.evaluate(GAV)
                checar(not g['aberta'] and not g['cubos'] and not g['canvas'] and not g['recorte'] and g['mostra'] == 'none', f'{nome}: painel fechado e limpo: {g}')
                await pg.click('#lvb-menu'); await pg.wait_for_timeout(1000)
                await pg.keyboard.press('Escape'); await pg.wait_for_timeout(1000)
                g = await pg.evaluate(GAV)
                checar(not g['aberta'] and not g['canvas'] and g['mostra'] == 'none', f'{nome}: Esc fecha o painel: {g}')
                if not menos:
                    # dois toques rápidos: termina visível e limpo
                    await pg.mouse.click(tam[0] // 2, tam[1] // 2); await pg.wait_for_timeout(120)
                    await pg.mouse.click(tam[0] // 2, tam[1] // 2); await pg.wait_for_timeout(900)
                    st = await pg.evaluate(ESTADO)
                    checar(not st['oculta'] and not st['canvas'] and not st['recorte'] and st['opac'] == '1', f'{nome}: dois toques rápidos: visível e limpa: {st}')
                    # sair da página no meio do efeito não deixa canvas
                    await pg.mouse.click(tam[0] // 2, tam[1] // 2); await pg.wait_for_timeout(80)
                    await pg.evaluate('showPage(0)'); await pg.wait_for_timeout(300)
                    st = await pg.evaluate(ESTADO)
                    checar(not st['canvas'] and not st['cubos'] and not st['recorte'], f'{nome}: trocar de página no meio limpa o efeito: {st}')
                    # sair com o painel aberto: fecha sem cubos por cima da ficha
                    await pg.evaluate('showPage(5)'); await pg.wait_for_timeout(800)
                    await pg.click('#lvb-menu'); await pg.wait_for_timeout(100)
                    await pg.evaluate('showPage(0)'); await pg.wait_for_timeout(200)
                    g = await pg.evaluate(GAV)
                    checar(not g['aberta'] and not g['cubos'] and not g['canvas'] and not g['recorte'], f'{nome}: sair da leitura com o painel abrindo limpa: {g}')
                await ctx.close()
        print('errors', errs)
        await b.close()

asyncio.run(main())
