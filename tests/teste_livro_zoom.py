"""Livro: zoom com Ctrl + rodinha, com dois dedos e nos botões. O lugar embaixo do cursor (ou entre os dedos) não sai de lá, nem
durante nem depois; o resto do site não muda de tamanho; a barra não some com a pinça; e a página fica nítida de novo."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)

async def abrir(b, arq, erros, **op):
    ctx = await b.new_context(**op)
    await ctx.route('**/*', handler)
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: erros.append(str(e)))
    await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1300)
    await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
    await pg.evaluate('showPage(5)'); await pg.wait_for_timeout(600)
    await pg.set_input_files('input[type=file][accept*="pdf"]', arq); await pg.wait_for_timeout(3000)
    return pg


async def livro(b, nome):
    """um livro com texto justificado (cada palavra é um pedaço), 5 páginas; "fuzil" 3 vezes na 2, 1 na 4 e 2 na 5"""
    pg = await b.new_page()
    onde = {2: (5, 60, 120), 4: (60,), 5: (3, 110)}
    vocab = 'cidade noite rua chuva terras trilha planas colinas arma perícia corporação numa entre segundo'.split()
    corpo = ''
    for p in range(1, 6):
        pal = [vocab[(k * 7 + k * k * p) % len(vocab)] for k in range(130)]
        for k in onde.get(p, ()):
            pal[k] = 'Fuzil'
        if p == 3:  # a frase 10 vezes, duas quebrando de linha, com a faca e o "de" também soltos
            for k in range(0, 130, 13):
                pal[k:k + 3] = {26: ['faca<br>de', '', 'combate'], 78: ['faca de<br>', '', 'combate']}.get(k, ['faca', 'de', 'combate']); pal[k + 6] = 'de'; pal[k + 9] = 'faca'
        corpo += f'<p style="break-after:page;text-align:justify;font:17px/1.7 sans-serif">{" ".join(pal)}</p>'
    await pg.set_content(corpo)
    arq = os.path.join(SAIDA, nome)
    with open(arq, 'wb') as f:
        f.write(await pg.pdf(width='612px', height='792px', margin={k: '50px' for k in ('top', 'left', 'right', 'bottom')}))
    await pg.close()
    return arq


# o lugar do livro embaixo do ponto (x, y) da tela
PONTO = """([x, y]) => { for (const i of document.querySelectorAll('.lv-stack img')) { const r = i.getBoundingClientRect(); if (r.top <= y && r.bottom > y)
  return { p: +i.dataset.pg, x: (x - r.left) / r.width, y: (y - r.top) / r.height, w: r.width, h: r.height, nitida: i.naturalWidth, tela: visualViewport.scale, limpa: document.body.classList.contains('lv-limpa') }; } }"""


def mesmo(a, d, folga=3):
    return a['p'] == d['p'] and abs(a['x'] - d['x']) * d['w'] < folga and abs(a['y'] - d['y']) * d['h'] < folga


async def main():
    erros = []
    async with async_playwright() as p:
        b = await lancar(p)
        arq = await livro(b, 'Livro do zoom.pdf')
        pg = await abrir(b, arq, erros, viewport={'width': 1300, 'height': 800})
        await pg.evaluate("document.querySelector('#lv-view').scrollTop = 1700"); await pg.wait_for_timeout(1000)
        q = [760, 330]; a = await pg.evaluate(PONTO, q)
        await pg.mouse.move(*q); await pg.keyboard.down('Control')
        for _ in range(7):
            await pg.mouse.wheel(0, -100); await pg.wait_for_timeout(40)
        d = await pg.evaluate(PONTO, q)
        checar(d['w'] > a['w'] * 1.8 and mesmo(a, d), f'rodinha: durante o zoom, o lugar embaixo do cursor não sai de lá: {a} -> {d}')
        await pg.wait_for_timeout(2500); d = await pg.evaluate(PONTO, q)
        checar(mesmo(a, d), f'rodinha: parou, e continua no mesmo lugar: {d}')
        checar(d['nitida'] > 1900, f'a página é desenhada de novo, maior, pra ficar nítida: {d["nitida"]}')
        for _ in range(9):
            await pg.mouse.wheel(0, 100); await pg.wait_for_timeout(40)
        await pg.wait_for_timeout(1200); d = await pg.evaluate(PONTO, q)
        checar(abs(d['w'] - a['w']) < 1 and d['nitida'] == 1600, f'voltou ao tamanho normal: {d}')
        # fora do livro, Ctrl + rodinha é do navegador
        await pg.evaluate("addEventListener('wheel', (e) => { window.__seguro = e.defaultPrevented; })")
        await pg.mouse.wheel(0, -100); await pg.wait_for_timeout(500); em = await pg.evaluate('__seguro')
        await pg.mouse.move(600, 20); await pg.mouse.wheel(0, -100); await pg.wait_for_timeout(300)
        checar(em is True and await pg.evaluate('__seguro') is False, 'só em cima do livro o leitor cuida da rodinha')
        await pg.keyboard.up('Control')
        c = await pg.evaluate("(() => { const r = document.querySelector('#lv-view').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()")
        a = await pg.evaluate(PONTO, c)
        for bt in ('mais', 'mais', 'mais', 'menos'):
            await pg.click(f'#lvb-{bt}'); await pg.wait_for_timeout(400)
        d = await pg.evaluate(PONTO, c)
        checar(d['w'] > a['w'] and mesmo(a, d), f'botões: o meio da tela continua no meio: {a} -> {d}')
        await pg.context.close()

        pg = await abrir(b, arq, erros, viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
        await pg.evaluate("document.querySelector('#lv-view').scrollTop = 700"); await pg.wait_for_timeout(1000)
        cdp = await pg.context.new_cdp_session(pg)

        async def toque(tipo, *pts):
            await cdp.send('Input.dispatchTouchEvent', {'type': tipo, 'touchPoints': [{'x': x, 'y': y, 'id': k} for k, (x, y) in enumerate(pts)]})

        for de, ate, x, anda in ((80, 240, 200, 0), (240, 150, 170, 50)):
            a = await pg.evaluate(PONTO, [x, 400])
            await toque('touchStart', (x, 400 - de / 2)); await toque('touchStart', (x, 400 - de / 2), (x, 400 + de / 2))
            for k in range(1, 13):
                m, t = 400 + anda * k / 12, de + (ate - de) * k / 12
                await toque('touchMove', (x, m - t / 2), (x, m + t / 2)); await pg.wait_for_timeout(16)
            d = await pg.evaluate(PONTO, [x, 400 + anda])
            checar(abs(d['w'] / a['w'] - ate / de) < .05 and mesmo(a, d), f'dois dedos, de {de} pra {ate}: a página segue os dedos: {a} -> {d}')
            await toque('touchEnd'); await pg.wait_for_timeout(900); d = await pg.evaluate(PONTO, [x, 400 + anda])
            checar(mesmo(a, d) and d['tela'] == 1 and not d['limpa'], f'soltou: fica no lugar, sem zoom no site e sem esconder a barra: {d}')
        await pg.touchscreen.tap(200, 400); await pg.wait_for_timeout(700)
        checar((await pg.evaluate(PONTO, [200, 400]))['limpa'], 'um toque só continua escondendo a barra')
        checar(not erros, f'sem erro na página: {erros}')
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

asyncio.run(main())
