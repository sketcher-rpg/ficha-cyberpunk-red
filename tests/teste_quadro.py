"""Quadro livre (página 5 da ficha): a mesa tática, um quadro só que cresce em pedaços (como os chunks do Minecraft).
Sem Neon e sem Régua; Texto ao lado da Nota e Caneta ao lado do Laser. A Caneta pinta os pedaços (transparentes),
Nota/Ping entram como coisas, Link liga duas coisas e acompanha quando elas andam, o Laço pega o desenho (mesmo
passando de um pedaço pro outro) e as coisas de dentro e move tudo junto, Desfazer/Refazer, andar com a Mão pra
esquerda gera pedaços daquele lado, tela cheia (Esc sai), recarregar mantém tudo, as páginas de antes viram áreas
lado a lado (com o título em cima e o branco do JPEG transparente), e no celular em pé a página não estoura pro lado."""
import asyncio
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

FALHAS = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA') + ' ' + msg)
    if not ok:
        FALHAS.append(msg)


ABRIR = "(()=>{showPage(4)})()"
# ponto do mundo -> ponto da tela; cor de um ponto do mundo
PONTO = "([x,y])=>__quadroTeste.naTela(x,y)"
PIXEL = "([x,y])=>__quadroTeste.pixel(x,y)"
OLHAR = "([x,y])=>__quadroTeste.olhar(x,y)"


async def arrastar(pg, pts, pausa=15):
    a = await pg.evaluate(PONTO, pts[0])
    await pg.mouse.move(*a); await pg.mouse.down()
    for p in pts[1:]:
        q = await pg.evaluate(PONTO, p)
        await pg.mouse.move(*q, steps=4); await pg.wait_for_timeout(pausa)
    await pg.mouse.up(); await pg.wait_for_timeout(80)


async def clicar(pg, p):
    q = await pg.evaluate(PONTO, p)
    await pg.mouse.click(*q); await pg.wait_for_timeout(80)


async def alfa(pg, p):
    return (await pg.evaluate(PIXEL, p))[3]


async def main():
    erros = []
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(500)
        await pg.evaluate(ABRIR); await pg.wait_for_timeout(500)

        ini = await pg.evaluate("""(()=>({fundo:document.querySelector('#board').dataset.fundo,
          hud:!!document.querySelector('#qd-tela > .sk-hud'),on:document.querySelector('.qd-t.on').dataset.tool,
          sem:!document.querySelector('[data-tool=neon],[data-tool=regua],#bp-chips,#bp-add,#board-canvas')}))()""")
        checar(ini == {'fundo': 'grade', 'hud': True, 'on': 'caneta', 'sem': True}, f'abre na grade tática, com a moldura de HUD, na Caneta, sem Neon, Régua nem páginas: {ini}')
        ordem = await pg.evaluate("""(()=>[...document.querySelectorAll('.qd-ferr .qd-bt')].filter(b=>b.offsetParent)
          .map(b=>[b.getBoundingClientRect(),b.textContent.trim()]).sort((a,c)=>Math.round(a[0].top/20)-Math.round(c[0].top/20)||a[0].left-c[0].left).map(x=>x[1]).slice(0,6))()""")
        checar(ordem == ['Laço', 'Link', 'Nota', 'Texto', 'Caneta', 'Laser'], f'Texto ao lado da Nota, Caneta ao lado do Laser: {ordem}')

        # ---------- caneta, passando de um pedaço pro outro ----------
        await arrastar(pg, [(200, 200), (700, 200), (1300, 200)])
        checar(await alfa(pg, (300, 200)) > 200 and await alfa(pg, (1250, 200)) > 200, 'a caneta pinta nos dois pedaços')
        checar(await alfa(pg, (300, 600)) == 0, 'o pedaço é transparente fora do traço')
        checar(not await pg.evaluate("document.querySelector('#bt-undo').disabled"), 'dá pra desfazer')

        # ---------- nota, ping, link ----------
        await pg.click('#bt-nota'); await pg.wait_for_timeout(100)
        await pg.evaluate("document.activeElement.blur()")
        await pg.evaluate("(()=>{const n=document.querySelector('.btxt.nota');n.style.left='900px';n.style.top='120px'})()")
        await pg.click('#qd-dock [data-tool=ping]')
        await clicar(pg, (1400, 500))
        pings = await pg.evaluate("[...document.querySelectorAll('.bping')].map(p=>p.dataset.n)")
        checar(pings == ['01'], f'o ping entra numerado: {pings}')
        await pg.click('#qd-dock [data-tool=link]')
        await pg.click('.btxt.nota .bedit'); await pg.click('.bping'); await pg.wait_for_timeout(150)
        lk = await pg.evaluate("[document.querySelectorAll('#qd-links .qd-lk').length,document.querySelectorAll('#qd-links animateMotion').length]")
        checar(lk == [1, 1], f'o link liga a nota no ping, com a luz andando: {lk}')
        d0 = await pg.evaluate("document.querySelector('#qd-links .qd-lk').getAttribute('d')")

        # ---------- laço: pega o traço (dos dois pedaços) e a nota e move tudo ----------
        await pg.click('#qd-dock [data-tool=laco]')
        await arrastar(pg, [(150, 90), (1360, 90), (1360, 330), (150, 330), (150, 95)], 5)
        sel = await pg.evaluate("[!!document.querySelector('.qd-sel'),!!document.querySelector('.qd-sel-px'),document.querySelectorAll('.qd-marcado').length]")
        checar(sel == [True, True, 1], f'o laço pega o desenho e a nota: {sel}')
        checar(await alfa(pg, (300, 200)) == 0 and await alfa(pg, (1250, 200)) == 0, 'o desenho sai do lugar (vira o pedaço solto)')
        a = await pg.evaluate("(()=>{const r=document.querySelector('.qd-sel').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
        k = await pg.evaluate("__quadroTeste.escala()")  # pontos da tela por ponto do quadro
        await pg.mouse.move(*a); await pg.mouse.down(); await pg.mouse.move(a[0], a[1] + 200 * k, steps=6); await pg.mouse.up()
        await pg.wait_for_timeout(150)
        checar(await pg.evaluate("document.querySelector('#qd-links .qd-lk').getAttribute('d')") != d0, 'o link acompanha a nota')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(150)
        checar(not await pg.evaluate("!!document.querySelector('.qd-sel')"), 'Esc solta a seleção')
        checar(await alfa(pg, (300, 400)) > 200 and await alfa(pg, (1250, 400)) > 200, 'o traço ficou 200 pontos mais embaixo, nos dois pedaços')
        checar(await alfa(pg, (300, 200)) == 0, 'e não tem mais nada no lugar antigo')
        top = await pg.evaluate("parseFloat(document.querySelector('.btxt.nota').style.top)")
        checar(abs(top - 320) < 3, f'a nota foi junto: top={top}')

        # ---------- desfazer / refazer ----------
        await pg.click('#bt-undo'); await pg.wait_for_timeout(150)
        checar(await alfa(pg, (300, 200)) > 200 and await alfa(pg, (1250, 200)) > 200, 'desfazer põe o traço de volta no lugar')
        await pg.click('#bt-redo'); await pg.wait_for_timeout(150)
        checar(await alfa(pg, (300, 400)) > 200 and await alfa(pg, (300, 200)) == 0, 'refazer leva de novo')
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(150)
        checar(await alfa(pg, (300, 200)) > 200, 'Ctrl+Z desfaz')
        await pg.keyboard.press('Control+y'); await pg.wait_for_timeout(150)
        checar(await alfa(pg, (300, 400)) > 200 and await alfa(pg, (300, 200)) == 0, 'Ctrl+Y refaz')

        # ---------- o quadro cresce: andar com a Mão pra esquerda gera pedaços daquele lado ----------
        lim0 = await pg.evaluate("__quadroTeste.lim()")
        await pg.click('#qd-dock [data-tool=mao]')
        c = await pg.evaluate("(()=>{const r=document.querySelector('#qd-palco').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
        for _ in range(6):
            await pg.mouse.move(*c); await pg.mouse.down(); await pg.mouse.move(c[0] + 500, c[1], steps=5); await pg.mouse.up()
            await pg.wait_for_timeout(60)
        lim1 = await pg.evaluate("__quadroTeste.lim()")
        checar(lim1['x0'] < lim0['x0'], f'andar pra esquerda gera pedaços: {lim0} -> {lim1}')
        await pg.evaluate(OLHAR, (-300, 300)); await pg.wait_for_timeout(100)
        await pg.click('#qd-dock [data-tool=caneta]')
        await arrastar(pg, [(-500, 300), (-200, 300)])
        checar(await alfa(pg, (-300, 300)) > 200 and '-1,0' in await pg.evaluate("__quadroTeste.pedacos()"), 'e dá pra desenhar lá (x negativo)')
        checar(await alfa(pg, (300, 400)) > 200, 'o desenho de antes continua no lugar')

        # ---------- fundo e tela cheia ----------
        await pg.select_option('#qd-fundo', 'hex')
        checar(await pg.evaluate("document.querySelector('#board').dataset.fundo") == 'hex', 'troca o fundo')
        await pg.click('#qd-encaixar'); await pg.wait_for_timeout(150)
        await pg.click('#qd-cheia'); await pg.wait_for_timeout(250)
        r = await pg.evaluate("(()=>{const r=document.querySelector('.p5.qd').getBoundingClientRect();return [document.body.classList.contains('qd-cheio'),Math.round(r.width),Math.round(r.height)]})()")
        checar(r == [True, 1400, 900], f'tela cheia ocupa a janela: {r}')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        checar(not await pg.evaluate("document.body.classList.contains('qd-cheio')"), 'Esc sai da tela cheia')
        await pg.screenshot(path=os.path.join(SAIDA, 'quadro-1.png'))

        # ---------- recarregar ----------
        dados = await pg.evaluate("__boardData()")
        chaves = set(dados.get('tiles', {}))
        checar(dados.get('v') == 2 and {'0,0', '1,0', '-1,0'} <= chaves, f'salva os pedaços desenhados: {sorted(chaves)}')
        checar(all(v.startswith('data:image/webp') or v.startswith('data:image/png') for v in dados['tiles'].values()), 'transparentes')
        checar(len(dados['links']) == 1 and {i['t'] for i in dados['items']} == {'txt', 'ping'} and dados['fundo'] == 'hex', f"salva coisas, links e fundo: {[i['t'] for i in dados['items']]}")
        await pg.wait_for_timeout(800)
        await pg.reload(); await pg.wait_for_timeout(1200)
        await pg.evaluate(ABRIR); await pg.wait_for_timeout(700)
        rec = await pg.evaluate("""(()=>({fundo:document.querySelector('#board').dataset.fundo,links:document.querySelectorAll('#qd-links .qd-lk').length,
          nota:!!document.querySelector('.btxt.nota'),ping:!!document.querySelector('.bping'),x0:__quadroTeste.lim().x0<=-1}))()""")
        checar(rec == {'fundo': 'hex', 'links': 1, 'nota': True, 'ping': True, 'x0': True}, f'recarregar mantém tudo: {rec}')
        checar(await alfa(pg, (300, 400)) > 200 and await alfa(pg, (-300, 300)) > 200, 'e o desenho')

        # ---------- as páginas de antes viram áreas lado a lado ----------
        await pg.evaluate("""(()=>{const c=document.createElement('canvas');c.width=1860;c.height=840;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,1860,840);
          x.fillStyle='#111';x.fillRect(100,100,200,50);
          localStorage.setItem(Object.keys(localStorage).find(k=>/quadro/.test(k)&&!/v1$/.test(k)),JSON.stringify({cur:0,pages:[
            {draw:c.toDataURL('image/jpeg',.9),items:[{t:'txt',text:'antigo',x:50,y:50,w:300}],title:'Velho'},
            {items:[{t:'ping',n:'01',x:400,y:300,w:40}],title:'Segundo',fundo:'hex'}]}))})()""")
        await pg.reload(); await pg.wait_for_timeout(1200)
        await pg.evaluate(ABRIR); await pg.wait_for_timeout(900)
        ant = await pg.evaluate("""(()=>({fundo:document.querySelector('#board').dataset.fundo,textos:[...document.querySelectorAll('.btxt .bedit')].map(e=>e.textContent).sort(),
          ping:parseFloat(document.querySelector('.bping').style.left)}))()""")
        checar(ant == {'fundo': 'branco', 'textos': ['Segundo', 'Velho', 'antigo'], 'ping': 2448}, f'cada página vira uma área (a segunda começa em x=2048), com o título em cima: {ant}')
        checar(await alfa(pg, (600, 600)) == 0 and await alfa(pg, (200, 120)) > 200, 'o branco do JPEG vira transparente, o desenho fica')
        await pg.wait_for_timeout(900)
        dd = await pg.evaluate("__boardData()")
        checar(dd.get('v') == 2 and 'pages' not in dd and not json.dumps(dd).count('image/jpeg'), 'e passa a ser salvo no formato novo, sem o branco')

        # ---------- celular em pé ----------
        cel = await b.new_context(viewport={'width': 390, 'height': 800}, is_mobile=True, has_touch=True, device_scale_factor=2)
        await cel.route('**/*', handler)
        m = await cel.new_page()
        m.on('pageerror', lambda e: erros.append(str(e)))
        await m.goto('https://ficha.test/index.html#solo=1'); await m.wait_for_timeout(1200)
        await m.evaluate(IR_FICHA); await m.wait_for_timeout(500)
        await m.evaluate(ABRIR); await m.wait_for_timeout(600)
        mob = await m.evaluate("""(()=>{const p=document.querySelector('#qd-palco');const v=[...document.querySelectorAll('.qd-ferr > .qd-bt')].filter(b=>b.offsetParent).map(b=>b.textContent.trim());
          return {larg:document.documentElement.scrollWidth,rola:p.scrollWidth>p.clientWidth,altura:Math.abs(__quadroTeste.k()*1024-p.clientHeight)<3,
          dock:v,extra:!!document.querySelector('.qd-extra [data-tool=laser]').offsetParent,aviso:!!document.querySelector('.rotatehint')}})()""")
        checar(mob['larg'] <= 390, f'a página não estoura pro lado: {mob["larg"]}')
        checar(mob['rola'] and mob['altura'], f'a área do começo enche a altura e rola pro lado: {mob}')
        checar(mob['dock'] == ['Caneta', 'Laço', 'Link', 'Nota', 'Mais'] and not mob['extra'], f'embaixo: 5 ferramentas e Mais: {mob["dock"]}')
        checar(not mob['aviso'], 'sem o aviso de virar o celular')
        await m.click('#qd-maisbt'); await m.wait_for_timeout(150)
        ext = await m.evaluate("[...document.querySelectorAll('.qd-extra .qd-bt')].filter(b=>b.offsetParent).map(b=>b.textContent.trim()).slice(0,2)")
        checar(ext == ['Texto', 'Laser'], f'Mais abre o resto, começando por Texto e Laser: {ext}')
        await m.screenshot(path=os.path.join(SAIDA, 'quadro-celular.png'))

        checar(not erros, f'sem erros na página: {erros[:3]}')
        await b.close()
    if FALHAS:
        print('FALHOU:', len(FALHAS)); sys.exit(1)
    print('TUDO OK')

asyncio.run(main())
