"""Menu ☰ que se monta em triângulos (scripts/nucleo/menu-triangulos.js): abrindo, o painel aparece recortado em
triângulos (sem deslizar) e no fim fica com o corte do canto, sem canvas nem recorte sobrando; fechando, fica
parado e sem clique até os cacos saírem e só então some. Toques rápidos terminam no estado certo; menos
movimento e celular deitado abrem e fecham como antes."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)


# muda o estado e lê na mesma hora (sem depender do tempo da máquina)
TROCA = """(o) => { openMenu(o); const m = document.getElementById('menu'), cs = getComputedStyle(m);
  return { aberto: m.classList.contains('open'), anim: m.classList.contains('mt-anim'), segura: m.classList.contains('mt-segura'),
           recorte: m.style.clipPath, cacos: document.querySelectorAll('.mt-cacos').length, clique: cs.pointerEvents }; }"""
FIM = """() => { const m = document.getElementById('menu');
  return { aberto: m.classList.contains('open'), classes: m.className, recorte: m.style.clipPath, cacos: document.querySelectorAll('.mt-cacos').length,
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
                checar(a['aberto'] and not a['anim'] and not a['cacos'] and not a['recorte'], f'{nome}: abre como antes, sem triângulos')
            else:
                checar(a['aberto'] and a['anim'] and a['cacos'] == 1 and 'path(' in a['recorte'], f'{nome}: abrindo em triângulos: {a["anim"]} {a["cacos"]}')
            await pg.wait_for_timeout(1800)
            f = await pg.evaluate(FIM)
            checar(f['aberto'] and not f['cacos'] and not f['recorte'] and abs(f['x']) < 1 and 'mt-' not in f['classes'], f'{nome}: aberto, inteiro e limpo: {f}')
            if not sem:
                checar(f['corte'].startswith('polygon'), f'{nome}: ficou com o canto cortado: {f["corte"]}')
                # dá pra clicar num item logo que ele aparece (o recorte vale pro clique também)
            a = await pg.evaluate(TROCA, False)
            if not sem:
                checar(not a['aberto'] and a['segura'] and a['cacos'] == 1 and a['clique'] == 'none', f'{nome}: fechando em triângulos, parado e sem clique')
                x = await pg.evaluate("new DOMMatrix(getComputedStyle(document.getElementById('menu')).transform).m41")
                checar(abs(x) < 1, f'{nome}: o painel não desliza enquanto os cacos saem: {x}')
            await pg.wait_for_timeout(1000)
            f = await pg.evaluate(FIM)
            checar(not f['aberto'] and not f['cacos'] and not f['recorte'] and f['x'] < -100 and 'mt-' not in f['classes'], f'{nome}: fechado e limpo: {f}')
            if not sem:
                # abre e fecha rápido: termina fechado e limpo; abre de novo no meio do fechar: termina aberto
                await pg.evaluate(TROCA, True); await pg.wait_for_timeout(150); await pg.evaluate(TROCA, False)
                await pg.wait_for_timeout(1000)
                f = await pg.evaluate(FIM)
                checar(not f['aberto'] and not f['cacos'] and f['x'] < -100 and 'mt-' not in f['classes'], f'{nome}: abre e fecha rápido: fechado e limpo')
                await pg.evaluate(TROCA, True); await pg.wait_for_timeout(1800); await pg.evaluate(TROCA, False); await pg.wait_for_timeout(100)
                await pg.evaluate(TROCA, True); await pg.wait_for_timeout(1800)
                f = await pg.evaluate(FIM)
                checar(f['aberto'] and not f['cacos'] and not f['recorte'] and abs(f['x']) < 1 and 'mt-' not in f['classes'], f'{nome}: fecha e reabre: aberto e limpo')
                # clicar num item com o menu montando: o clique chega (o Playwright espera o item aparecer)
                await pg.evaluate(TROCA, False); await pg.wait_for_timeout(1000)
                await pg.evaluate(TROCA, True)
                await (pg.tap if cel else pg.click)('#menu .tab[data-page="1"]')
                await pg.wait_for_timeout(1200)
                st = await pg.evaluate("[document.querySelectorAll('.sheet')[1].classList.contains('active'), document.getElementById('menu').classList.contains('open'), document.querySelectorAll('.mt-cacos').length]")
                checar(st[0] and not st[1] and not st[2], f'{nome}: clicar numa página durante a montagem troca de página e fecha o menu: {st}')
            await ctx.close()
        print('errors', errs)
        await b.close()

asyncio.run(main())
