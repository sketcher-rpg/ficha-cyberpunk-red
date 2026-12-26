"""Livro: as setas pulam de palavra em palavra achada na busca (e não só de página), no PC e no celular, também com zoom. No
celular a lupa fica na barra de cima, sem encavalar os botões."""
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


ESTADO = """() => { const v = document.querySelector('#lv-view').getBoundingClientRect(), m = document.querySelectorAll('.lv-marcas .atual'), r = m[0] && m[0].getBoundingClientRect();
  return { txt: document.querySelector('#lva-n').textContent, pg: +document.querySelector('#lvb-pg').value, n: m.length,
    vista: !!r && r.top > v.top && r.bottom < v.bottom && r.left >= v.left && r.right <= v.right, barra: document.querySelector('#lvachados').offsetWidth > 0 }; }"""
BARRA = """() => { const q = [...document.querySelectorAll('#lvbar > *')].filter((e) => e.offsetWidth).map((e) => [e.id || e.className, e.getBoundingClientRect()]);
  return { ids: q.map((x) => x[0]), certo: q.every(([, r], i) => r.left >= 0 && r.right <= innerWidth + 1 && (!i || r.left >= q[i - 1][1].right - 1)), nome: q[1][1].width }; }"""


async def main():
    erros = []
    async with async_playwright() as p:
        b = await lancar(p)
        arq = await livro(b, 'Livro dos achados.pdf')
        for nome, op in (('PC', dict(viewport={'width': 1300, 'height': 800})), ('celular', dict(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2))):
            pg = await abrir(b, arq, erros, **op)
            q = await pg.evaluate(BARRA)
            checar('lvb-busca' in q['ids'] and q['certo'] and q['nome'] > 90, f'{nome}: a lupa está na barra e nada encavala: {q}')
            checar(not (await pg.evaluate(ESTADO))['barra'], f'{nome}: sem busca, sem setas')
            await pg.click('#lvb-busca'); await pg.wait_for_timeout(900)
            await pg.type('#lv-q', 'fuzil', delay=30); await pg.wait_for_timeout(1500)
            g = await pg.evaluate("[...document.querySelectorAll('#lv-results .bs b')].map((x) => x.textContent)")
            checar(g == ['Fuzil'] * 3, f'{nome}: a lista grifa a palavra certa, com maiúscula ou não: {g}')
            if nome == 'celular':
                await pg.click('#lvd-volta'); await pg.wait_for_timeout(900)
            s = await pg.evaluate(ESTADO)
            checar(s['barra'] and s['txt'] == '6 achadas', f'{nome}: com o painel fechado, a barrinha conta quantas são: {s}')
            for zoom in (False, True):
                if zoom:
                    for _ in range(5):
                        await pg.click('#lvb-mais')
                    await pg.wait_for_timeout(600)
                for k, pag in ((1, 2), (2, 2), (3, 2), (4, 4), (5, 5), (6, 5)):
                    await pg.click('#lva-prox'); await pg.wait_for_timeout(1100)
                    s = await pg.evaluate(ESTADO)
                    checar(s['txt'] == f'{k} de 6' and s['pg'] == pag and s['n'] and s['vista'], f"{nome}{', com zoom' if zoom else ''}: próxima: {k} de 6, na página {pag}, com a palavra na tela: {s}")
            await pg.click('#lva-prox'); await pg.wait_for_timeout(1100)
            checar((await pg.evaluate(ESTADO))['txt'] == '1 de 6', f'{nome}: depois da última, volta pra primeira')
            await pg.click('#lva-ant'); await pg.wait_for_timeout(1100)
            checar((await pg.evaluate(ESTADO))['txt'] == '6 de 6', f'{nome}: anterior da primeira é a última')
            # a pessoa rolou até a página 3: a próxima é a da 4
            await pg.evaluate("(() => { const v = document.querySelector('#lv-view'), i = v.querySelector('.lv-stack img[data-pg=\"3\"]'); v.scrollTop = i.offsetTop + i.offsetHeight / 2 - v.clientHeight / 2; })()"); await pg.wait_for_timeout(1000)
            await pg.click('#lva-prox'); await pg.wait_for_timeout(1100)
            checar((await pg.evaluate(ESTADO))['txt'] == '4 de 6', f'{nome}: rolou pra outro lugar: a seta parte da página da tela')
            # a camada do texto é invisível: com ela e sem ela, a tela é a mesma
            clip = await pg.evaluate("(() => { const r = document.querySelector('#lv-view').getBoundingClientRect(); return { x: r.left, y: r.top + 70, width: r.width - 40, height: r.height - 80 }; })()")
            a = await pg.screenshot(clip=clip)
            await pg.add_style_tag(content='.textLayer{visibility:hidden!important}'); await pg.wait_for_timeout(400)
            checar(a == await pg.screenshot(clip=clip), f'{nome}: nada estranho desenhado em cima do texto')
            await pg.click('#lva-x'); await pg.wait_for_timeout(300)
            checar(not (await pg.evaluate(ESTADO))['barra'] and await pg.evaluate("document.querySelectorAll('.lv-marcas i').length") == 0, f'{nome}: o X limpa a busca')
            # frase: só onde ela aparece inteira, com a última palavra ainda pela metade
            await pg.click('#lvb-busca'); await pg.wait_for_timeout(900)
            await pg.type('#lv-q', 'faca de com', delay=30); await pg.wait_for_timeout(900)
            pags = await pg.evaluate("[...document.querySelectorAll('#lv-results .bp')].map((x) => +x.textContent)")
            if nome == 'celular':
                await pg.click('#lvd-volta'); await pg.wait_for_timeout(900)
            quebrou = 0
            for k in range(1, 11):
                await pg.click('#lva-prox'); await pg.wait_for_timeout(500)
                s = await pg.evaluate(ESTADO)
                q = await pg.evaluate("[...document.querySelectorAll('.lv-marcas .atual')].map((m) => Math.round(m.getBoundingClientRect().top / 8))")
                quebrou += max(q) - min(q) > 1 if q else 0
                checar(s['txt'] == f'{k} de 10' and s['n'] and s['vista'], f'{nome}: frase: {k} de 10, marcada e na tela: {s}')
            checar(pags == [3] and quebrou >= 2, f'{nome}: a lista só tem a página da frase, e ela é achada mesmo quebrando de linha: {pags}, {quebrou} quebradas')
            await pg.context.close()
        checar(not erros, f'sem erro na página: {erros}')
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

asyncio.run(main())
