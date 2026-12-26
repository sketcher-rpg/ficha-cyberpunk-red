"""Livros guardados no aparelho não somem da lista (publico/livros_local.js): o PDF que o mestre adicionou continua
aparecendo depois de recarregar o site (antes de escolher Mestre/Player de novo vale o papel da última vez), quando
ele entra como Player e quando volta a Mestre. Os livros conhecidos que faltam ("adicionar PDF") são só do mestre.
Na leitura, todo mundo tem "+ PDF" e a conta (perfil) na barra de cima."""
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


# a conta da Comunidade que está na tela: no PC a entrada não tem a barra de cima e a conta fica no alto da direita
CONTA = '#comu .cm-conta:visible'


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
        await pg.click(CONTA); await pg.wait_for_timeout(500)
        await pg.click('#cm-conta-painel .cm-seg-b:has-text("Player")'); await pg.wait_for_timeout(800)
        o = await pg.evaluate(OPC)
        checar(o == ['Livro A'], f'como Player: o PDF do aparelho continua, sem os "adicionar PDF": {o}')
        # na leitura, o Player também tem a busca e a conta (perfil) na barra de cima, e o Adicionar PDF na Estante
        await pg.evaluate("showPage(5)"); await pg.wait_for_timeout(800)
        barra = await pg.evaluate("""() => { const v = (e) => !!e && e.getClientRects().length > 0;
          return { busca: v(document.getElementById('lvb-busca')), conta: v(document.querySelector('#lvbar .cm-conta')) }; }""")
        checar(barra['busca'] and barra['conta'], f'leitura como Player: a busca e a conta na barra de cima: {barra}')
        await pg.click('#lvb-busca'); await pg.wait_for_timeout(800)
        checar(await pg.evaluate("document.body.classList.contains('gaveta') && document.activeElement.id === 'lv-q'"), 'a lupa abre o painel na busca, com o cursor no campo')
        await pg.click('#lv-tab-estante'); await pg.wait_for_timeout(400)
        checar(await pg.locator('#lv-estante .lv-livro-add').is_visible(), 'como Player, a Estante tem o Adicionar PDF')
        await pg.click('#lvb-busca'); await pg.wait_for_timeout(300); await pg.click('#lvb-busca'); await pg.wait_for_timeout(800)
        checar(not await pg.evaluate("document.body.classList.contains('gaveta')"), 'a lupa de novo fecha o painel')
        arq2 = os.path.join(SAIDA, 'Livro B.pdf')
        with open(arq2, 'wb') as f:
            f.write(pdf_teste(4, 1000))
        await pg.set_input_files('input[type=file][accept*="pdf"]', arq2); await pg.wait_for_timeout(1500)
        o = await pg.evaluate(OPC)
        checar('Livro B' in o, f'o Player adiciona um PDF dele: {o}')
        await pg.click('#lvbar .cm-conta'); await pg.wait_for_timeout(1300)
        checar(await pg.evaluate("!document.getElementById('cm-conta-painel').hidden"), 'a conta abre pela barra da leitura')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        await pg.evaluate("showPage(0)"); await pg.evaluate("__comuAbrir()"); await pg.wait_for_timeout(400)

        await pg.click(CONTA); await pg.wait_for_timeout(500)
        await pg.click('#cm-conta-painel .cm-seg-b:has-text("Mestre")'); await pg.wait_for_timeout(800)
        o = await pg.evaluate(OPC)
        checar('Livro A' in o, f'de volta a Mestre: {o}')
        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

asyncio.run(main())
