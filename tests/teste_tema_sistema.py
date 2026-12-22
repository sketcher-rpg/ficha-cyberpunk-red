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
        # os três tons do escuro, no menu da conta: Grafite é o principal; a escolha aparece só no escuro e fica salva
        ctx = await b.new_context(viewport={'width': 1300, 'height': 850}, color_scheme='dark')
        await ctx.route('**/*', handler)
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        TOM = "document.documentElement.dataset.escuro || 'grafite'"
        LIGADO = "(document.querySelector('.cm-tons .cm-seg-b.on') || {}).textContent || null"

        async def abrir_conta():
            await pg.goto('https://ficha.test/index.html#u=p1&login=1'); await pg.reload(); await pg.wait_for_timeout(1500)
            await pg.locator('#comu .cm-conta:visible').first.click(); await pg.wait_for_timeout(700)

        await abrir_conta()
        checar(await pg.evaluate(TOM) == 'grafite' and await pg.evaluate(LIGADO) == 'Grafite', 'sem escolha, o tom é o Grafite')
        papel = {'grafite': await pg.evaluate(COR, '--paper')}
        for tom, nome in (('preto', 'Preto'), ('vinho', 'Vinho')):
            await pg.click(f'.cm-tons [data-tom="{tom}"]'); await pg.wait_for_timeout(200)
            papel[tom] = await pg.evaluate(COR, '--paper')
            await abrir_conta()
            checar(await pg.evaluate(TOM) == tom and await pg.evaluate(LIGADO) == nome and await pg.evaluate(COR, '--paper') == papel[tom], f'{nome}: continua depois de recarregar')
        checar(len(set(papel.values())) == 3, f'os três tons são diferentes: {papel}')
        await pg.click('.cm-conta-painel .cm-switch'); await pg.wait_for_timeout(300)
        checar(await pg.locator('.cm-tons').count() == 0 and await pg.evaluate(COR, '--paper') == 'rgb(255, 255, 255)', 'no claro a escolha some e o tom não vale')
        await pg.click('.cm-conta-painel .cm-switch'); await pg.wait_for_timeout(300)
        checar(await pg.evaluate(LIGADO) == 'Vinho', 'ligou o escuro de novo: volta no tom que estava')
        await pg.click('.cm-tons [data-tom="grafite"]'); await pg.wait_for_timeout(200)
        checar(await pg.evaluate(TOM) == 'grafite' and await pg.evaluate("localStorage.getItem('sk-escuro-tom')") is None, 'dá pra voltar pro Grafite')
        await ctx.close()
        print('erros:', errs)
        await b.close()

asyncio.run(main())
