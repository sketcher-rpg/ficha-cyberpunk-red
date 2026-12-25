"""Ficha no celular: em pé abre no tamanho de leitura, para no começo das colunas e guarda a escolha de página inteira."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
sys.argv = ['x', 'ok']

falhas = []
ESTADO = "[zoomMode, +(document.querySelector('.sheet.active').getBoundingClientRect().width/1920).toFixed(2), Math.round(document.querySelector('.stage').scrollLeft), document.body.classList.contains('zm-colunas')]"
# quanto do campo aparece na tela, de lado (1 = inteiro)
A_VISTA = "(k)=>{const r=document.querySelector(`[data-f=\"${k}\"]`).getBoundingClientRect();return +((Math.min(r.right,innerWidth)-Math.max(r.left,0))/r.width).toFixed(2)}"


def checar(ok, nome):
    print(('ok  ' if ok else 'FALHOU  ') + nome)
    if not ok:
        falhas.append(nome)


async def abrir(b, larg, alt, erros):
    ctx = await b.new_context(viewport={'width': larg, 'height': alt}, device_scale_factor=2.625, is_mobile=True, has_touch=True, user_agent='Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'); await ctx.route('**/*', handler)
    m = await ctx.new_page(); m.on('pageerror', lambda e: erros.append(str(e)))
    await m.goto('https://ficha.test/index.html#u=p1&login=1'); await m.wait_for_timeout(1500)
    await m.tap('.sk-escolha.player'); await m.wait_for_timeout(300)
    await m.evaluate(IR_FICHA); await m.wait_for_timeout(1500)
    return ctx, m


async def em_pe(b, larg, alt, erros):
    ctx, m = await abrir(b, larg, alt, erros)
    escala = round((larg - 8) / 550, 2)
    botao = lambda t: m.click(f'.zmc button:has-text("{t}")')
    e = await m.evaluate(ESTADO)
    checar(e == ['manual', escala, 0, True], f'{larg}: abre no tamanho de leitura ({e}, esperado {escala})')
    v = [await m.evaluate(A_VISTA, k) for k in ('NOME', 'NOTAS', 'HUMANIDADE TOTAL')]
    checar(v == [1, 1, 1], f'{larg}: a primeira coluna aparece inteira ({v})')

    # escreve sem precisar ampliar antes
    nm = m.locator('[data-f="NOME"]')
    await nm.tap(); await m.keyboard.type('Kira Navalha'); await m.wait_for_timeout(300)
    checar(await nm.input_value() == 'Kira Navalha' and await m.evaluate('zoomMode') == 'manual', f'{larg}: um toque já escreve no campo')
    await m.evaluate('document.activeElement.blur()')

    # o fim da página passa por cima dos botões
    await m.evaluate('scrollTo(0, 99999)'); await m.wait_for_timeout(300)
    folga = await m.evaluate("document.querySelector('.zmc').getBoundingClientRect().top-document.querySelector('.sheet.active').getBoundingClientRect().bottom")
    checar(folga >= 0, f'{larg}: os botões não cobrem o fim da ficha (folga {folga:.0f})')
    await m.evaluate('scrollTo(0, 0)')

    # rolar de lado com o dedo para no começo de uma coluna
    cdp = await ctx.new_cdp_session(m)
    dx = int(530 * escala) + 10
    for k in range(25):
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove' if k else 'touchStart', 'touchPoints': [{'x': larg - 8 - min(dx, larg - 16) * k / 24, 'y': 330}]})
        await m.wait_for_timeout(16)
    await m.wait_for_timeout(150)
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    await m.wait_for_timeout(900)
    x = await m.evaluate("document.querySelector('.stage').scrollLeft / zoomVal")
    checar(abs(x - 530) < 4, f'{larg}: de lado, para no começo da coluna das perícias ({x:.0f}, esperado 530)')

    # página inteira, e o toque amplia a coluna tocada
    await botao('Página inteira'); await m.wait_for_timeout(400)
    checar(await m.evaluate("[zoomMode, document.body.classList.contains('zm-toca')]") == ['fit', True], f'{larg}: Página inteira')
    r = await m.evaluate("(()=>{const r=document.querySelector('.sheet.active').getBoundingClientRect();return [r.left+r.width*.6,r.top+r.height*.3]})()")
    await m.touchscreen.tap(*r); await m.wait_for_timeout(500)
    e = await m.evaluate(ESTADO)
    checar(e[:2] == ['manual', escala] and abs(e[2] / escala - 992) < 8, f'{larg}: tocar numa coluna amplia ela ({e})')

    # página nova do menu abre no começo dela
    await m.evaluate('showPage(1)'); await m.wait_for_timeout(400)
    checar(await m.evaluate(ESTADO) == ['manual', escala, 0, True], f'{larg}: a página 2 abre no começo ({await m.evaluate(ESTADO)})')
    await m.evaluate('showPage(0)'); await m.wait_for_timeout(300)

    # − e + passam pelo tamanho de leitura
    await botao('+'); await m.wait_for_timeout(300); mais = await m.evaluate('zoomVal')
    await botao('−'); await m.wait_for_timeout(300); volta = await m.evaluate('zoomVal')
    checar(mais > escala + 0.05 and abs(volta - escala) < 0.01, f'{larg}: + e − voltam pro tamanho de leitura ({mais}, {volta})')

    # girar: deitado a página inteira; em pé de novo, leitura; e quem escolheu página inteira continua nela
    async def girar(w, h):
        await m.set_viewport_size({'width': w, 'height': h}); await m.wait_for_timeout(900)
        return await m.evaluate('zoomMode')
    checar(await girar(alt, larg) == 'fit', f'{larg}: deitou, página inteira')
    await girar(larg, alt); e = await m.evaluate(ESTADO)
    checar(e[:2] == ['manual', escala], f'{larg}: em pé de novo, tamanho de leitura ({e})')
    await botao('Página inteira'); await girar(alt, larg)
    checar(await girar(larg, alt) == 'fit', f'{larg}: escolheu página inteira, girar não desfaz')
    await ctx.close()


async def deitado(b, erros):
    ctx, m = await abrir(b, 915, 412, erros)
    checar(await m.evaluate('zoomMode') == 'fit', 'deitado: abre na página inteira, como antes')
    await m.click('.zmc-pri'); await m.wait_for_timeout(500)
    checar(await m.evaluate(ESTADO + '.slice(0,2)') == ['manual', 0.45], 'deitado: Ampliar como antes')
    await ctx.close()


async def main():
    erros = []
    async with async_playwright() as p:
        b = await lancar(p)
        for larg, alt in [(412, 915), (360, 740)]:
            await em_pe(b, larg, alt, erros)
        await deitado(b, erros)
        await b.close()
    checar(not erros, f'sem erros na página ({erros})')
    print('RESULTADO:', 'ok' if not falhas else f'FALHOU ({len(falhas)})')
    sys.exit(1 if falhas else 0)

asyncio.run(main())
