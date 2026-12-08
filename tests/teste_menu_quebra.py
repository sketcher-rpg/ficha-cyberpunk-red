"""Menu ☰ com o caco do canto quebrado (scripts/nucleo/menu-quebra.js): abrindo, o menu desliza como sempre (sem
triângulos) e o caco do canto aparece num canvas por cima, fica preto e cai; no fim não sobra canvas e o canto fica
cortado. Fechando, só desliza (sem caco). Toques rápidos terminam no estado certo; menos movimento e celular
deitado abrem sem o caco."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)


# muda o estado e lê na mesma hora (sem depender do tempo da máquina)
TROCA = """(o) => { openMenu(o); const m = document.getElementById('menu'), cs = getComputedStyle(m);
  return { aberto: m.classList.contains('open'), caco: document.querySelectorAll('.mq-caco').length, recorte: m.style.clipPath,
           transicao: cs.transitionDuration, clique: cs.pointerEvents }; }"""
FIM = """() => { const m = document.getElementById('menu');
  return { aberto: m.classList.contains('open'), classes: m.className, recorte: m.style.clipPath, caco: document.querySelectorAll('.mq-caco').length,
           x: new DOMMatrix(getComputedStyle(m).transform).m41, corte: getComputedStyle(m).clipPath.slice(0, 12) }; }"""


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        errs = []
        for nome, vp, menos in (('PC', {'width': 1200, 'height': 860}, False), ('celular', {'width': 390, 'height': 800}, False),
                                ('menos movimento', {'width': 1200, 'height': 860}, True), ('deitado', {'width': 844, 'height': 390}, False)):
            cel = nome in ('celular', 'deitado')
            extra = {'user_agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36', 'is_mobile': True, 'has_touch': True} if cel else {}
            ctx = await b.new_context(viewport=vp, reduced_motion='reduce' if menos else 'no-preference', **extra)
            await ctx.route('**/*', handler)
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('https://ficha.test/index.html#u=p1&login=1&solo=1'); await pg.wait_for_timeout(1500)
            await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(600)
            sem = menos or nome == 'deitado'
            a = await pg.evaluate(TROCA, True)
            if sem:
                checar(a['aberto'] and not a['caco'], f'{nome}: abre sem o caco')
            else:
                checar(a['aberto'] and a['caco'] == 1 and not a['recorte'] and a['transicao'] != '0s' and a['clique'] != 'none',
                       f'{nome}: abre deslizando (sem triângulos), com o caco por cima e clicável: {a}')
            await pg.wait_for_timeout(1700)
            f = await pg.evaluate(FIM)
            checar(f['aberto'] and not f['caco'] and not f['recorte'] and abs(f['x']) < 1 and 'mt-' not in f['classes'], f'{nome}: aberto, no lugar e limpo: {f}')
            if not sem:
                checar(f['corte'].startswith('polygon'), f'{nome}: ficou com o canto cortado: {f["corte"]}')
            a = await pg.evaluate(TROCA, False)
            checar(not a['aberto'] and not a['caco'], f'{nome}: fechando só desliza, sem caco')
            for _ in range(20):  # o deslizar leva .22s; com a máquina ocupada, espera mais um pouco
                await pg.wait_for_timeout(150)
                f = await pg.evaluate(FIM)
                if f['x'] < -100:
                    break
            checar(not f['aberto'] and not f['caco'] and f['x'] < -100, f'{nome}: fechado e limpo: {f}')
            if not sem:
                # abre e fecha rápido: o caco some junto
                await pg.evaluate(TROCA, True); await pg.wait_for_timeout(150); await pg.evaluate(TROCA, False)
                f = await pg.evaluate(FIM)
                checar(not f['aberto'] and not f['caco'], f'{nome}: fechou no meio: o caco sai junto')
                await pg.wait_for_timeout(600)
                # clicar num item logo que abre: o clique chega
                await pg.evaluate(TROCA, True)
                await (pg.tap if cel else pg.click)('#menu .tab[data-page="1"]')
                await pg.wait_for_timeout(1200)
                st = await pg.evaluate("[document.querySelectorAll('.sheet')[1].classList.contains('active'), document.getElementById('menu').classList.contains('open'), document.querySelectorAll('.mq-caco').length]")
                checar(st[0] and not st[1] and not st[2], f'{nome}: clicar numa página logo ao abrir troca de página e fecha o menu: {st}')
            await ctx.close()
        print('errors', errs)
        await b.close()

asyncio.run(main())
