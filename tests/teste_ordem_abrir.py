"""Ordem ao abrir: escolher o RPG → sessões → ficha, sem pular pros Livros no meio. Quando a lista de livros muda
sozinha (o papel da última vez, livros da mesa chegando), o leitor troca o livro sem levar a pessoa pra página dos
Livros (marcacoes.js openBook(…, mostrar=false); livros_local.js manda o change com detail.semPagina)."""
import asyncio
import base64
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


EST = """() => ({ rpg: !!document.querySelector('#sk-rpg:not([hidden])'), comu: __comuEstado.aberto,
  pagina: [...document.querySelectorAll('.sheet')].findIndex((s) => s.classList.contains('active')),
  lendo: document.body.classList.contains('reading') })"""


async def main():
    arq = os.path.join(SAIDA, 'Livro A.pdf')
    with open(arq, 'wb') as f:
        f.write(pdf_teste(3, 1000))
    async with async_playwright() as p:
        b = await lancar(p)
        erros = []
        # 1) quem tem PDF no aparelho e entrou como Player da última vez: abre no RPG, depois nas sessões
        ctx = await b.new_context(viewport={'width': 1300, 'height': 800}, primeira_visita=True)
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#u=gm&login=1&solo=1'); await pg.wait_for_timeout(1500)
        await pg.click('#sk-rpg .sk-rpg-cartao'); await pg.wait_for_timeout(300)
        await pg.click('.sk-escolha.mestre'); await pg.wait_for_timeout(500)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(500)
        await pg.set_input_files('input[type=file][accept*="pdf"]', arq); await pg.wait_for_timeout(1500)
        await pg.evaluate("__comuAbrir()"); await pg.wait_for_timeout(300)
        await pg.click('#comu .cm-bar .cm-conta'); await pg.wait_for_timeout(500)
        await pg.click('#cm-conta-painel .cm-seg-b:has-text("Player")'); await pg.wait_for_timeout(600)
        for vez in (1, 2):
            await pg.reload(); await pg.wait_for_timeout(2000)
            e = await pg.evaluate(EST)
            checar(e['rpg'] and e['comu'] and e['pagina'] != 5 and not e['lendo'], f'abrindo ({vez}ª vez): o RPG primeiro, com as sessões por baixo e sem os Livros: {e}')
            await pg.click('#sk-rpg .sk-rpg-cartao'); await pg.wait_for_timeout(1200)
            e = await pg.evaluate(EST)
            checar(not e['rpg'] and e['comu'] and e['pagina'] != 5 and not e['lendo'], f'depois do RPG ({vez}ª vez): as sessões, não os Livros: {e}')
        await ctx.close()

        # 2) entrar numa sessão que tem livro na mesa: cai na ficha e fica nela quando o livro da mesa chega
        ctx = await b.new_context(viewport={'width': 1300, 'height': 800})
        await ctx.route('**/*', handler)
        gm = await ctx.new_page()
        gm.on('pageerror', lambda e: erros.append('gm ' + str(e)))
        await gm.goto('https://ficha.test/index.html#u=gm&login=1'); await gm.wait_for_timeout(1500)
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa da ordem')
        await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1500)
        b64 = base64.b64encode(pdf_teste(2, 1000)).decode()
        await gm.evaluate("""async (b64) => { const t = atob(b64), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i);
            await window.__cmLivros.enviar({ id: 'teste-ordem', nome: 'Livro da mesa', paginas: 2, dim: [612, 792] }, u.buffer); }""", b64)
        p1 = await ctx.new_page()
        p1.on('pageerror', lambda e: erros.append('p1 ' + str(e)))
        await p1.goto('https://ficha.test/index.html#u=p1&login=1'); await p1.wait_for_timeout(1500)
        await p1.click('.sk-escolha.player')
        await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(2500)
        e = await p1.evaluate(EST)
        checar(not e['comu'] and e['pagina'] == 0 and not e['lendo'], f'player entrou na sessão com livro na mesa: fica na ficha: {e}')
        lista = await p1.evaluate("[...document.querySelectorAll('#lv-book option')].map(o => o.textContent).join('|')")
        checar('Livro da mesa' in lista, f'e o livro da mesa já aparece na lista dos Livros: {lista}')
        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

asyncio.run(main())
