"""Nenhuma tela da Comunidade fora da sala rola de lado: entrada, Fichas, Mestre, gerenciar sessão, perfil e Player
(com e sem sessão na lista), no PC e no celular. Quando rola, mostra a largura do que passou."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

# tudo que rola de lado agora, menos a ficha que fica por baixo
MEDIR = """() => [document.documentElement, ...document.querySelectorAll('#comu, #comu *')].filter((e) => {
  const c = getComputedStyle(e);
  return e.getClientRects().length && e.scrollWidth > e.clientWidth + 1 && (e === document.documentElement ? !/hidden|clip/.test(getComputedStyle(document.body).overflowX) : /auto|scroll/.test(c.overflowX));
}).map((e) => (e.className || e.tagName) + ': ' + e.scrollWidth + ' em ' + e.clientWidth)"""


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        for tela, cel in (((1864, 995), False), ((1100, 800), False), ((393, 852), True)):
            ctx = await b.new_context(viewport={'width': tela[0], 'height': tela[1]}, is_mobile=cel, has_touch=cel)
            await ctx.route('**/*', handler)
            erros = []

            async def nova(u):
                pg = await ctx.new_page(); pg.on('pageerror', lambda e: erros.append(str(e)))
                await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_selector('.sk-escolha.mestre')
                await pg.wait_for_timeout(1000)
                return pg

            async def conferir(pg, nome):
                await pg.wait_for_timeout(500)
                m = await pg.evaluate(MEDIR)
                print(f"{'FALHOU' if m else 'ok'}: {tela[0]} {nome} {'rola de lado: ' + '; '.join(m) if m else 'cabe na tela'}")

            gm = await nova('gm'); await conferir(gm, 'entrada')
            await gm.click('#comu .cm-fichas-op'); await conferir(gm, 'Fichas')
            await gm.evaluate("__comuLugar.ir('entrada')"); await gm.click('.sk-escolha.mestre'); await conferir(gm, 'Mestre')
            await gm.click('button:has-text("Nova sessão")'); await conferir(gm, 'nova sessão')
            await gm.fill('label:has-text("Nome da campanha") input', 'Largura')
            await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_selector('.cm-codigo.grande span')
            await conferir(gm, 'gerenciar sessão')
            code = await txt(gm, '.cm-codigo.grande span')
            await gm.evaluate("__comuLugar.ir('perfil:mestre')"); await conferir(gm, 'perfil')

            p1 = await nova('p1'); await p1.click('.sk-escolha.player'); await conferir(p1, 'Player sem sessão')
            await buscar(p1, code); await conferir(p1, 'Player, sessão encontrada')
            await p1.click('#comu button:has-text("Solicitar entrada")')
            await p1.wait_for_selector('#comu .cm-faixa:has-text("Minhas sessões")'); await conferir(p1, 'Player com sessão na lista')
            # o risco continua lá: do lado da faixa, até perto da borda direita
            fio = await p1.evaluate("getComputedStyle([...document.querySelectorAll('#comu .cm-faixa')].find((e) => e.textContent === 'Minhas sessões'), '::after').borderImageOutset")
            print(f"{'ok' if '2400px' in fio else 'FALHOU'}: risco da faixa desenhado ({fio})")
            print('erros:', erros)
            await ctx.close()
        await b.close()

asyncio.run(main())
