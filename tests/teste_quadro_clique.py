"""O quadro da História só navega depois de um clique (qAcender, em scripts/comunidade/historia-ferramentas.js): apagado, a
rodinha e o dedo por cima dele rolam a página; o clique que liga não desenha, não marca e não pega nada; ligado, a rodinha e o
arrastar andam no quadro; ferramenta e zoom também ligam; clicar fora ou Esc apaga. Vale pro mestre e pro player.
Texto e nota abertos (qEditarTexto, em historia.js): clicar fora fecha e guarda, sem abrir outra nem usar a ferramenta; Enter
guarda, Ctrl+Enter e Shift+Enter descem uma linha; no celular o Enter desce a linha.
Passar o mouse nos botões da sala (nucleo/glitch.js) não tira nada do lugar."""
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


CAIXA = "(()=>{const t=document.querySelectorAll('.cm-qeditor');return t.length?[t.length,t[0].value]:null})()"
TEXTOS = "__comuEstado.d.quadro.filter(q=>q.tipo==='texto').map(q=>q.texto)"


async def notas(pg):
    """mestre no PC: clicar fora fecha, Enter guarda, Ctrl+Enter e Shift+Enter descem a linha"""
    await pg.bring_to_front(); await pg.keyboard.press('Escape'); await pg.evaluate(PAG0)
    await pg.evaluate("[1,2,3,4,5].forEach(()=>__comuEstado.qz>.45&&document.querySelector('.cm-qzb[aria-label=Afastar]').click())"); await pg.wait_for_timeout(400)  # cabem todas sem encostar
    x, y = await pg.evaluate(MEIO); x -= 420; y -= 40
    for i, f in enumerate(['texto', 'nota']):
        yy = y + i * 110
        await pg.click(f'.cm-qdb[data-f="{f}"]'); await pg.wait_for_timeout(200)
        await pg.mouse.click(x, yy); await pg.wait_for_timeout(300)
        checar(await pg.evaluate(CAIXA) == [1, ''], f'{f}: o clique abre a caixa')
        await pg.keyboard.type(f'fora {f}')
        await pg.mouse.click(x + 520, yy + 60); await pg.wait_for_timeout(600)
        t = await pg.evaluate(TEXTOS)
        checar(await pg.evaluate(CAIXA) is None and t.count(f'fora {f}') == 1, f'{f}: clicar fora fecha e guarda, sem abrir outra: {t}')
        checar((await pg.evaluate(ESTADO))['on'], f'{f}: o quadro continua ligado')
        n = (await pg.evaluate(ESTADO))['itens']
        await pg.mouse.click(x + 520, yy + 60); await pg.wait_for_timeout(300)
        checar(await pg.evaluate(CAIXA) == [1, ''], f'{f}: o clique seguinte abre outra')
        await pg.mouse.click(x + 300, yy + 60); await pg.wait_for_timeout(500)
        checar(await pg.evaluate(CAIXA) is None and (await pg.evaluate(ESTADO))['itens'] == n, f'{f}: vazia, só fecha')
        await pg.mouse.click(x + 520, yy + 60); await pg.wait_for_timeout(300)
        await pg.keyboard.type('um'); await pg.keyboard.press('Control+Enter'); await pg.keyboard.type('dois'); await pg.keyboard.press('Shift+Enter'); await pg.keyboard.type('três')
        checar(await pg.evaluate(CAIXA) == [1, 'um\ndois\ntrês'], f'{f}: Ctrl+Enter e Shift+Enter descem a linha')
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(600)
        t = await pg.evaluate(TEXTOS)
        checar(await pg.evaluate(CAIXA) is None and t.count('um\ndois\ntrês') == i + 1, f'{f}: Enter guarda e fecha: {t}')
    # trocar de ferramenta com a caixa aberta: o clique fora não desenha nem marca
    await pg.mouse.click(x + 260, y + 60); await pg.wait_for_timeout(300)
    await pg.evaluate("__comuEstado.qFerr='marca'"); n = (await pg.evaluate(ESTADO))['itens']
    await pg.mouse.click(x + 300, y + 200); await pg.wait_for_timeout(500)
    checar(await pg.evaluate(CAIXA) is None and (await pg.evaluate(ESTADO))['itens'] == n, 'o clique que fecha não usa a ferramenta')
    # clicar fora do quadro também fecha e guarda; Esc fecha
    await pg.click('.cm-qdb[data-f="nota"]'); await pg.mouse.click(x + 260, y + 60); await pg.wait_for_timeout(300)
    await pg.keyboard.type('fora do quadro'); await pg.click('.cm-h h2'); await pg.wait_for_timeout(600)
    checar(await pg.evaluate(CAIXA) is None and 'fora do quadro' in await pg.evaluate(TEXTOS), 'clicar fora do quadro fecha e guarda')
    await pg.click('.cm-qdb[data-f="nota"]'); await pg.mouse.click(x + 60, y + 235); await pg.wait_for_timeout(300)
    await pg.keyboard.type('some'); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(400)
    checar(await pg.evaluate(CAIXA) is None and 'some' not in await pg.evaluate(TEXTOS), 'Esc fecha sem guardar')
    await pg.click('.cm-qdb[data-f="mover"]')


# onde está o botão e cada coisa dentro dele (textos, ícones), sem o desenho do efeito
LUGARES = """(b)=>{const o=[],r=(k,q)=>{if(q.width)o.push([k,Math.round(q.x*2)/2,Math.round(q.y*2)/2,Math.round(q.width*2)/2])};
  r('botao',b.getBoundingClientRect());b.querySelectorAll('svg,img,.ic').forEach(i=>{if(!i.closest('.gl-fx'))r('icone',i.getBoundingClientRect())});
  const w=document.createTreeWalker(b,NodeFilter.SHOW_TEXT);while(w.nextNode()){const n=w.currentNode;if(!n.textContent.trim()||n.parentElement.closest('.gl-fx'))continue;const g=document.createRange();g.selectNodeContents(n);r(n.textContent.trim(),g.getBoundingClientRect())}
  return JSON.stringify(o)}"""


async def parados(pg, sec):
    """nenhum botão da tela muda de lugar por dentro quando o mouse passa"""
    await pg.bring_to_front(); await pg.evaluate(f"__comuAbrir('{sec}')"); await pg.wait_for_timeout(900)
    vistos = 0
    for b in await pg.query_selector_all('#comu :is(.cm-app,.cm-tab,.cm-btn,.cm-seg-b,.cm-qdb,.cm-qzb,.cm-qsb,.cm-fb-x,.cm-ml-recolher)'):
        c = await b.evaluate("b=>{const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,t=document.elementFromPoint(x,y);return !b.disabled&&r.width&&t&&b.contains(t)?[x,y]:null}")
        if not c: continue
        await pg.mouse.move(2, 2); await pg.wait_for_timeout(60)
        a = await b.evaluate(LUGARES)
        await pg.mouse.move(*c); await pg.wait_for_timeout(260)
        d = await b.evaluate(LUGARES); vistos += 1
        if a != d: checar(False, f'{sec}: o botão mexe com o mouse em cima: {a} -> {d}')
    await pg.mouse.move(2, 2)
    checar(vistos > 5, f'{sec}: {vistos} botões, parados com o mouse em cima')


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
        await notas(gm)
        for sec in ['historia', 'combate', 'npcs', 'chat', 'missoes', 'perfis']: await parados(gm, sec)
        await gm.evaluate("__comuAbrir('historia')"); await gm.wait_for_timeout(700)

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
        # nota no toque: Enter desce a linha, tocar fora fecha e guarda
        await g2.evaluate("document.querySelector('.cm-qdb[data-f=nota]').click()"); await g2.wait_for_timeout(300)
        x, y = await g2.evaluate(MEIO)
        await g2.touchscreen.tap(x - 150, y - 60); await g2.wait_for_timeout(400)
        await g2.keyboard.type('toque'); await g2.keyboard.press('Enter'); await g2.keyboard.type('linha')
        checar(await g2.evaluate(CAIXA) == [1, 'toque\nlinha'], f'celular: Enter desce a linha: {await g2.evaluate(CAIXA)}')
        r = await g2.evaluate("(()=>{const v=document.querySelector('.cm-qvista').getBoundingClientRect(),t=document.querySelector('.cm-qeditor').getBoundingClientRect();return [v.x+v.width-30,Math.min(v.bottom-30,t.bottom+40)]})()")
        await g2.touchscreen.tap(*r); await g2.wait_for_timeout(700)
        checar(await g2.evaluate(CAIXA) is None and 'toque\nlinha' in await g2.evaluate(TEXTOS), 'celular: tocar fora fecha e guarda, sem abrir outra')
        checar(not erros, f'sem erros na página: {erros}')
        await b.close()
    ponte.proc.stdin.close()
    await ponte.proc.wait()
    print('TUDO CERTO' if not falhas else f'{len(falhas)} FALHAS')
    sys.exit(1 if falhas else 0)

asyncio.run(main())
