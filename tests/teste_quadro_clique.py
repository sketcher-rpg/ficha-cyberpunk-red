"""O quadro da História só navega depois de um clique (qAcender, em scripts/comunidade/historia-ferramentas.js): apagado, a
rodinha e o dedo por cima dele rolam a página; o clique que liga não desenha, não marca e não pega nada; ligado, a rodinha e o
arrastar andam no quadro; ferramenta e zoom também ligam; clicar fora ou Esc apaga. Vale pro mestre e pro player."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
from sala_teste import Ponte, ligar_sala  # noqa: E402

falhas = []
ESTADO = "(()=>{const v=document.querySelector('.cm-qvista'),b=document.querySelector('.cm-body');return {on:document.querySelector('.cm-qcena').classList.contains('cm-qaceso'),x:Math.round(v.scrollLeft),y:Math.round(v.scrollTop),pag:Math.round(b.scrollTop),itens:__comuEstado.d.quadro.length}})()"
MEIO = "(()=>{const r=document.querySelector('.cm-qvista').getBoundingClientRect();return [r.x+r.width*.62,Math.min(r.y+r.height*.4,innerHeight-90)]})()"
ALTA = "(()=>{const d=document.createElement('div');d.style.height='900px';document.querySelector('.cm-qcena').parentElement.append(d)})()"  # página com o que rolar
PAG0 = "document.querySelector('.cm-body').scrollTop=0"


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHOU ') + msg)
    if not ok:
        falhas.append(msg)


async def rodinha(pg, dy):
    await pg.mouse.move(*await pg.evaluate(MEIO)); await pg.mouse.wheel(0, dy); await pg.wait_for_timeout(500)


async def arrastar(pg, dx, dy):
    x, y = await pg.evaluate(MEIO)
    await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x + dx, y + dy, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(400)


async def mouse(pg, quem):
    """a mesma volta pro mestre e pro player"""
    await pg.bring_to_front(); await pg.evaluate("__comuAbrir('historia')"); await pg.wait_for_timeout(900); await pg.evaluate(ALTA)
    await pg.evaluate("__comuEstado.qz<.6&&[1,2,3].forEach(()=>document.querySelector('.cm-qzb[aria-label=Aproximar]').click())")
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
    await pg.evaluate(PAG0 + ";(()=>{const v=document.querySelector('.cm-qvista');v.scrollLeft=v.scrollWidth/3;v.scrollTop=v.scrollHeight/3})()"); await pg.wait_for_timeout(200)
    a = await pg.evaluate(ESTADO)
    checar(not a['on'] and await pg.is_visible('.cm-qdica'), f'{quem}: apagado, com o recado de clicar: {a}')
    await rodinha(pg, 60)
    b = await pg.evaluate(ESTADO)
    checar(b['pag'] > a['pag'] and (b['x'], b['y']) == (a['x'], a['y']) and not b['on'], f'{quem}: sem clicar, a rodinha rola a página e o quadro fica parado: {b}')
    await pg.evaluate(PAG0)
    x, y = await pg.evaluate(MEIO)
    await pg.mouse.click(x, y); await pg.wait_for_timeout(300)
    c = await pg.evaluate(ESTADO)
    checar(c['on'] and c['itens'] == a['itens'] and not await pg.is_visible('.cm-qdica'), f'{quem}: o clique liga e não põe nada: {c}')
    await rodinha(pg, 120)
    d = await pg.evaluate(ESTADO)
    checar(d['y'] > c['y'] and d['pag'] == 0, f'{quem}: ligado, a rodinha anda no quadro: {d}')
    await arrastar(pg, 90, 70)
    e = await pg.evaluate(ESTADO)
    checar(e['x'] < d['x'] - 60 and e['y'] < d['y'] - 40, f'{quem}: ligado, arrastar anda no quadro: {e}')
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
    checar(not (await pg.evaluate(ESTADO))['on'] and await pg.evaluate("__comuEstado.sec") == 'historia', f'{quem}: Esc apaga e continua na História')
    await pg.click('.cm-qzb[aria-label="Aproximar"]'); await pg.wait_for_timeout(300)
    checar((await pg.evaluate(ESTADO))['on'], f'{quem}: usar o zoom liga')
    await pg.click('.cm-h h2'); await pg.wait_for_timeout(200)
    checar(not (await pg.evaluate(ESTADO))['on'], f'{quem}: clicar fora apaga')
    # Marcar escolhida, mas apagado: o clique que liga não marca; o seguinte marca
    await pg.click('.cm-qdb[data-f="marca"]'); await pg.wait_for_timeout(200)
    checar((await pg.evaluate(ESTADO))['on'], f'{quem}: escolher ferramenta liga')
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
    n = (await pg.evaluate(ESTADO))['itens']
    x, y = await pg.evaluate(MEIO)
    if quem == 'player': x -= 260  # longe da marca que o mestre pôs
    await pg.mouse.click(x, y); await pg.wait_for_timeout(500)
    f = await pg.evaluate(ESTADO)
    checar(f['on'] and f['itens'] == n, f'{quem}: com Marcar na mão, o clique que liga não marca: {f}')
    await pg.mouse.click(x, y); await pg.wait_for_timeout(600)
    checar((await pg.evaluate(ESTADO))['itens'] == n + 1, f'{quem}: o seguinte marca')
    # a própria marca não anda no clique que liga
    await pg.click('.cm-qdb[data-f="mover"]'); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
    pos = "(()=>{const m=__comuEstado.d.quadro.filter(q=>q.tipo==='marca').pop();return [m.x,m.y]})()"
    p0 = await pg.evaluate(pos)
    await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x + 60, y + 40, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(500)
    checar(await pg.evaluate(pos) == p0 and await pg.evaluate("!__comuEstado.qSel"), f'{quem}: segurar em cima de uma marca, apagado, não pega a marca')


async def main():
    ponte = Ponte()
    await ponte.iniciar()
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.route('**/*', handler); await ligar_sala(ctx, None, ponte)
        erros = []

        async def nova(u, c=ctx):
            pg = await c.new_page()
            pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
            await pg.route_web_socket('wss://sala.test/**', ponte.rota(pg, u))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_timeout(1300)
            return pg

        gm = await nova('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa do clique')
        await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1500)
        p1 = await nova('p1')
        await p1.click('.sk-escolha.player'); await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await mouse(gm, 'mestre')
        await mouse(p1, 'player')

        # tela cheia: sempre ligado
        await gm.bring_to_front(); await gm.evaluate(PAG0); await gm.click('.cm-qzcheia'); await gm.wait_for_timeout(500)
        await gm.keyboard.press('Escape'); await gm.wait_for_timeout(300)
        checar(await gm.evaluate("!document.querySelector('.cm-qcena').classList.contains('cm-qcheia')"), 'o primeiro Esc sai da tela cheia')

        # ---------- celular: o dedo rola a página, um toque liga ----------
        est = await ctx.storage_state()
        cel = await b.new_context(viewport={'width': 393, 'height': 852}, is_mobile=True, has_touch=True, storage_state=est)
        await cel.route('**/*', handler); await ligar_sala(cel, None, ponte)
        g2 = await nova('gm', cel)
        await g2.evaluate("(document.querySelector('.sk-escolha.mestre')||{click(){}}).click()"); await g2.wait_for_timeout(700)
        await g2.evaluate("(()=>{const b=[...document.querySelectorAll('#comu button')].find(b=>/Abrir sala|Entrar na sala|Mesa do clique/.test(b.textContent));if(b)b.click()})()"); await g2.wait_for_timeout(1500)
        await g2.evaluate("__comuAbrir('historia')"); await g2.wait_for_timeout(900); await g2.evaluate(ALTA)
        cdp = await cel.new_cdp_session(g2)

        async def dedo(dy):
            x, y = await g2.evaluate(MEIO)
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
            for i in range(1, 9):
                await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y + dy * i / 8}]}); await g2.wait_for_timeout(20)
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); await g2.wait_for_timeout(700)

        a = await g2.evaluate(ESTADO)
        await dedo(-140)
        c = await g2.evaluate(ESTADO)
        checar(c['pag'] > a['pag'] + 40 and c['y'] == a['y'] and not c['on'], f'celular: antes do toque, o dedo rola a página: {a} {c}')
        await g2.evaluate(PAG0)
        await g2.touchscreen.tap(*await g2.evaluate(MEIO)); await g2.wait_for_timeout(400)
        d = await g2.evaluate(ESTADO)
        checar(d['on'] and d['itens'] == a['itens'], f'celular: um toque liga e não põe nada: {d}')
        await dedo(-140)
        f = await g2.evaluate(ESTADO)
        checar(f['y'] > d['y'] + 40 and f['pag'] == d['pag'], f'celular: ligado, o dedo anda no quadro: {f}')
        checar(not erros, f'sem erros na página: {erros}')
        await b.close()
    ponte.proc.stdin.close()
    await ponte.proc.wait()
    print('TUDO CERTO' if not falhas else f'{len(falhas)} FALHAS')
    sys.exit(1 if falhas else 0)

asyncio.run(main())
