"""Abrir e fechar as seções do menu ☰ (scripts/nucleo/dobra.js): o glitch roda só na troca (fecha depois da
animação, abre animando), os nomes embaralhados voltam exatamente ao texto, clicar de novo no meio não deixa
nada torto, o estado continua salvo e, pra quem pede menos movimento, troca na hora sem animação."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)


# clica no cabeçalho e lê o estado na mesma hora; e fica olhando (por 700 ms) se algum nome apareceu embaralhado
CLICAR = """(id) => new Promise((ok) => { const h = document.querySelector('[data-fold="' + id + '"]'), c = document.getElementById(id);
  const orig = [...c.querySelectorAll('.m-item')].map((i) => i.textContent); h.click(); const ja = (ESTADO_JS)(id); let mexeu = false;
  const t0 = performance.now(); const olha = () => { if ([...c.querySelectorAll('.m-item')].some((i, k) => i.textContent !== orig[k])) mexeu = true;
    if (performance.now() - t0 < 700) requestAnimationFrame(olha); else ok({ ...ja, mexeu }); }; requestAnimationFrame(olha); })"""
ESTADO = """(id) => { const c = document.getElementById(id), h = document.querySelector('[data-fold="' + id + '"]');
  return { classe: c.className.replace('fold-body', '').trim(), aria: h.getAttribute('aria-expanded'), fechadoCab: h.classList.contains('closed'),
           textos: [...c.querySelectorAll('.m-item')].map((i) => i.textContent), cab: h.textContent, alto: c.offsetHeight }; }"""
CLICAR = CLICAR.replace('ESTADO_JS', ESTADO)


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        errs = []
        for menos in (False, True):
            ctx = await b.new_context(viewport={'width': 1100, 'height': 800}, reduced_motion='reduce' if menos else 'no-preference')
            await ctx.route('**/*', handler)
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('https://ficha.test/index.html#u=p1&login=1&solo=1'); await pg.wait_for_timeout(1500)
            await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(600)
            await pg.evaluate('openMenu(true)'); await pg.wait_for_timeout(500)
            for sec in ('fold-paginas', 'fold-comu'):
                antes = await pg.evaluate(ESTADO, sec)
                meio = await pg.evaluate(CLICAR, sec)
                if menos:
                    checar(meio['classe'] == 'closed' and meio['aria'] == 'false', f'{sec} (menos movimento): fecha na hora, sem animação: {meio["classe"]}')
                else:
                    checar(meio['classe'] == 'fx-fecha' and meio['aria'] == 'false' and meio['fechadoCab'], f'{sec}: fechando com o glitch (cabeçalho já fechado): {meio["classe"]}')
                await pg.wait_for_timeout(300)
                fim = await pg.evaluate(ESTADO, sec)
                checar(fim['classe'] == 'closed' and fim['alto'] == 0, f'{sec}: fechada depois da animação: {fim["classe"]}')
                checar(fim['textos'] == antes['textos'] and fim['cab'] == antes['cab'], f'{sec}: nomes voltaram ao texto ao fechar')
                meio = await pg.evaluate(CLICAR, sec)
                checar(meio['classe'] == ('' if menos else 'fx-abre') and meio['aria'] == 'true', f'{sec}: abrindo{"" if menos else " com o glitch"}: {meio["classe"]!r}')
                checar(meio['mexeu'] != menos, f'{sec}: nomes {"parados" if menos else "embaralhados"} durante a abertura')
                await pg.wait_for_timeout(600)
                fim = await pg.evaluate(ESTADO, sec)
                checar(fim['classe'] == '' and fim['alto'] == antes['alto'], f'{sec}: aberta e do tamanho de antes: {fim["classe"]!r} {fim["alto"]}/{antes["alto"]}')
                checar(fim['textos'] == antes['textos'] and fim['cab'] == antes['cab'], f'{sec}: nomes certos depois de abrir: {fim["textos"][:2]}')
            if not menos:
                # clicar de novo no meio da animação: termina no estado do último clique, com os nomes certos
                antes = await pg.evaluate(ESTADO, 'fold-paginas')
                await pg.click('[data-fold="fold-paginas"]'); await pg.wait_for_timeout(120)
                await pg.click('[data-fold="fold-paginas"]'); await pg.wait_for_timeout(1000)
                fim = await pg.evaluate(ESTADO, 'fold-paginas')
                checar(fim['classe'] == '' and fim['aria'] == 'true' and fim['textos'] == antes['textos'] and fim['alto'] == antes['alto'], f'fecha e abre rápido: aberta e inteira: {fim["classe"]!r} {fim["alto"]}')
                # o estado fica salvo
                await pg.click('[data-fold="fold-paginas"]'); await pg.wait_for_timeout(500)
                await pg.reload(); await pg.wait_for_timeout(1500)
                st = await pg.evaluate(ESTADO, 'fold-paginas')
                checar(st['classe'] == 'closed' and st['aria'] == 'false', f'seção fechada continua fechada ao recarregar: {st["classe"]}')
                await pg.evaluate("localStorage.removeItem('cpr-menu-fold')")
            await ctx.close()
        print('errors', errs)
        await b.close()

asyncio.run(main())
