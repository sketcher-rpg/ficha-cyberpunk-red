"""Livros guardados no aparelho não somem da lista (publico/livros_local.js): o PDF que o mestre adicionou continua
aparecendo depois de recarregar o site (antes de escolher Mestre/Player de novo vale o papel da última vez), quando
ele entra como Player e quando volta a Mestre. Os livros conhecidos que faltam ("adicionar PDF") são só do mestre."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
from teste_livro_mesa import pdf_teste  # noqa: E402

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)


OPC = "[...document.querySelectorAll('#lv-book option')].map(o => o.textContent)"


async def main():
    arq = os.path.join(SAIDA, 'Livro A.pdf')
    with open(arq, 'wb') as f:
        f.write(pdf_teste(3, 1000))
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 800})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        erros = []
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#u=gm&login=1&solo=1'); await pg.wait_for_timeout(1500)
        await pg.click('.sk-escolha.mestre'); await pg.wait_for_timeout(500)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(500)
        await pg.set_input_files('input[type=file][accept*="pdf"]', arq); await pg.wait_for_timeout(1500)
        o = await pg.evaluate(OPC)
        checar('Livro A' in o and any('adicionar PDF' in x for x in o), f'mestre: o PDF novo e os conhecidos que faltam: {o}')

        await pg.reload(); await pg.wait_for_timeout(2000)
        o = await pg.evaluate(OPC)
        checar('Livro A' in o and any('adicionar PDF' in x for x in o), f'recarregou (ainda sem escolher): vale o mestre da última vez: {o}')

        await pg.evaluate("__comuAbrir()"); await pg.wait_for_timeout(400)
        await pg.click('#comu .cm-bar .cm-conta'); await pg.wait_for_timeout(500)
        await pg.click('#cm-conta-painel .cm-seg-b:has-text("Player")'); await pg.wait_for_timeout(800)
        o = await pg.evaluate(OPC)
        checar(o == ['Livro A'], f'como Player: o PDF do aparelho continua, sem os "adicionar PDF": {o}')

        await pg.click('#comu .cm-bar .cm-conta'); await pg.wait_for_timeout(500)
        await pg.click('#cm-conta-painel .cm-seg-b:has-text("Mestre")'); await pg.wait_for_timeout(800)
        o = await pg.evaluate(OPC)
        checar('Livro A' in o, f'de volta a Mestre: {o}')
        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

asyncio.run(main())
