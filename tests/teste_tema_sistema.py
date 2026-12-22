"""Tema na abertura: quem nunca escolheu segue o claro/escuro do aparelho (e acompanha se ele mudar com o site aberto);
quem escolheu no menu da conta fica com a escolha, qualquer que seja o aparelho. No escuro, a impressão sai clara.
"""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)


ESCURO = "document.documentElement.classList.contains('cpr-escuro')"
SALVO = "localStorage.getItem('cpr-escuro')"
COR = "(v) => { const e = document.createElement('i'); e.style.color = `var(${v})`; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; }"


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        errs = []
        for aparelho in ('light', 'dark'):
            ctx = await b.new_context(viewport={'width': 1300, 'height': 850}, color_scheme=aparelho)
            await ctx.route('**/*', handler)
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('https://ficha.test/index.html'); await pg.wait_for_timeout(1200)
            checar(await pg.evaluate(ESCURO) == (aparelho == 'dark'), f'primeira visita com o aparelho {aparelho}: abre no mesmo tema')
            checar(await pg.evaluate(SALVO) is None, 'abrir não grava escolha nenhuma')
            outro = 'light' if aparelho == 'dark' else 'dark'
            await pg.emulate_media(color_scheme=outro); await pg.wait_for_timeout(200)
            checar(await pg.evaluate(ESCURO) == (outro == 'dark'), f'aparelho mudou pra {outro} com o site aberto: acompanha')
            # a pessoa escolhe o contrário do aparelho: vale a escolha, mesmo recarregando ou mudando o aparelho
            await pg.evaluate(f"__cprEscuro({'false' if outro == 'dark' else 'true'})"); await pg.wait_for_timeout(100)
            escolha = outro != 'dark'
            await pg.reload(); await pg.wait_for_timeout(1000)
            checar(await pg.evaluate(ESCURO) == escolha, 'recarregou: continua na escolha da pessoa')
            await pg.emulate_media(color_scheme=aparelho); await pg.wait_for_timeout(200)
            await pg.emulate_media(color_scheme=outro); await pg.wait_for_timeout(200)
            checar(await pg.evaluate(ESCURO) == escolha, 'o aparelho mudou de novo: a escolha não muda')
            await pg.evaluate('__cprEscuro(true)')
            checar(await pg.evaluate(COR, '--cartao') != 'rgb(255, 255, 255)', 'no escuro o cartão não é branco')
            await pg.emulate_media(media='print')
            checar(await pg.evaluate(COR, '--cartao') == 'rgb(255, 255, 255)', 'na impressão as cores são as do claro')
            await ctx.close()
        print('erros:', errs)
        await b.close()

asyncio.run(main())
