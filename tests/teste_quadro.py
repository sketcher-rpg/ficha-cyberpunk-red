"""Quadro livre (página 5 da ficha): a mesa tática. Neon pinta o canvas (transparente), Nota/Ping entram como coisas,
Link liga duas coisas e acompanha quando elas andam, o Laço pega o desenho e as coisas de dentro e move tudo junto,
Desfazer/Refazer, fundo por página, páginas PG-01…, tela cheia (Esc sai), recarregar mantém tudo, quadro antigo em
JPEG sobre branco vira transparente com fundo branco, e no celular em pé a página não estoura pro lado."""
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
# ponto do quadro (coordenadas 1860×840) -> ponto da tela
PONTO = "([x,y])=>{const r=document.querySelector('#board-canvas').getBoundingClientRect();return [r.left+x*r.width/1860,r.top+y*r.height/840]}"
PIXEL = "([x,y])=>{const c=document.querySelector('#board-canvas').getContext('2d');return [...c.getImageData(x,y,1,1).data]}"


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

        ini = await pg.evaluate("""(()=>({fundo:document.querySelector('#board').dataset.fundo,chips:[...document.querySelectorAll('#bp-chips .qd-pg')].map(b=>b.textContent),
          hud:!!document.querySelector('#qd-tela > .sk-hud'),neon:document.querySelector('.qd-t.on').dataset.tool}))()""")
        checar(ini == {'fundo': 'grade', 'chips': ['PG-01'], 'hud': True, 'neon': 'neon'}, f'abre na grade tática, PG-01, com a moldura de HUD e o Neon: {ini}')

        # ---------- neon ----------
        await arrastar(pg, [(200, 200), (400, 200), (600, 260)])
        px = await pg.evaluate(PIXEL, (300, 200))
        checar(px[3] > 200 and min(px[:3]) > 200, f'o neon tem miolo branco: {px}')
        borda = await pg.evaluate(PIXEL, (300, 206))
        checar(borda[3] > 0, f'e brilho em volta: {borda}')
        vazio = await pg.evaluate(PIXEL, (300, 600))
        checar(vazio[3] == 0, 'o canvas é transparente fora do traço')
        checar(not await pg.evaluate("document.querySelector('#bt-undo').disabled"), 'dá pra desfazer')

        # ---------- nota, ping, link ----------
        await pg.click('#bt-nota'); await pg.wait_for_timeout(100)
        await pg.evaluate("document.activeElement.blur()")
        await pg.evaluate("(()=>{const n=document.querySelector('.btxt.nota');n.style.left='900px';n.style.top='120px'})()")
        await pg.click('#qd-dock [data-tool=ping]') if await pg.is_visible('#qd-dock [data-tool=ping]') else None
        await clicar(pg, (1400, 500))
        pings = await pg.evaluate("[...document.querySelectorAll('.bping')].map(p=>p.dataset.n)")
        checar(pings == ['01'], f'o ping entra numerado: {pings}')
        await pg.click('#qd-dock [data-tool=link]')
        await pg.click('.btxt.nota .bedit'); await pg.click('.bping'); await pg.wait_for_timeout(150)
        lk = await pg.evaluate("[document.querySelectorAll('#qd-links .qd-lk').length,document.querySelectorAll('#qd-links animateMotion').length]")
        checar(lk == [1, 1], f'o link liga a nota no ping, com a luz andando: {lk}')
        d0 = await pg.evaluate("document.querySelector('#qd-links .qd-lk').getAttribute('d')")

        # ---------- laço: pega o traço e a nota e move tudo ----------
        await pg.click('#qd-dock [data-tool=laco]')
        await arrastar(pg, [(150, 90), (1260, 90), (1260, 330), (150, 330), (150, 95)], 5)
        sel = await pg.evaluate("[!!document.querySelector('.qd-sel'),!!document.querySelector('.qd-sel-px'),document.querySelectorAll('.qd-marcado').length]")
        checar(sel == [True, True, 1], f'o laço pega o desenho e a nota: {sel}')
        checar((await pg.evaluate(PIXEL, (300, 200)))[3] == 0, 'o desenho sai do lugar (vira o pedaço solto)')
        a = await pg.evaluate("(()=>{const r=document.querySelector('.qd-sel').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
        k = await pg.evaluate("document.querySelector('#board').getBoundingClientRect().width/1860")
        await pg.mouse.move(*a); await pg.mouse.down(); await pg.mouse.move(a[0], a[1] + 200 * k, steps=6); await pg.mouse.up()
        await pg.wait_for_timeout(150)
        checar(await pg.evaluate("document.querySelector('#qd-links .qd-lk').getAttribute('d')") != d0, 'o link acompanha a nota')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(150)
        checar(not await pg.evaluate("!!document.querySelector('.qd-sel')"), 'Esc solta a seleção')
        checar((await pg.evaluate(PIXEL, (300, 400)))[3] > 200, 'o traço ficou 200 pontos mais embaixo')
        checar((await pg.evaluate(PIXEL, (300, 200)))[3] == 0, 'e não tem mais nada no lugar antigo')
        top = await pg.evaluate("parseFloat(document.querySelector('.btxt.nota').style.top)")
        checar(abs(top - 320) < 3, f'a nota foi junto: top={top}')

        # ---------- desfazer / refazer ----------
        await pg.click('#bt-undo'); await pg.wait_for_timeout(150)
        checar((await pg.evaluate(PIXEL, (300, 200)))[3] > 200, 'desfazer põe o traço de volta no lugar')
        await pg.click('#bt-redo'); await pg.wait_for_timeout(150)
        checar((await pg.evaluate(PIXEL, (300, 400)))[3] > 200 and (await pg.evaluate(PIXEL, (300, 200)))[3] == 0, 'refazer leva de novo')

        # ---------- atalhos ----------
        await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(150)
        checar((await pg.evaluate(PIXEL, (300, 200)))[3] > 200, 'Ctrl+Z desfaz')
        await pg.keyboard.press('Control+y'); await pg.wait_for_timeout(150)
        checar((await pg.evaluate(PIXEL, (300, 400)))[3] > 200 and (await pg.evaluate(PIXEL, (300, 200)))[3] == 0, 'Ctrl+Y refaz')

        # ---------- régua ----------
        await pg.click('#qd-dock [data-tool=regua]')
        await arrastar(pg, [(100, 700), (500, 700)])
        checar((await pg.evaluate(PIXEL, (300, 700)))[3] > 0, 'a régua desenha a linha')

        # ---------- fundo e páginas ----------
        await pg.select_option('#qd-fundo', 'hex')
        checar(await pg.evaluate("document.querySelector('#board').dataset.fundo") == 'hex', 'troca o fundo')
        await pg.click('#bp-add'); await pg.wait_for_timeout(200)
        await pg.keyboard.type('Esconderijo')
        pag = await pg.evaluate("""(()=>({chips:[...document.querySelectorAll('#bp-chips .qd-pg')].map(b=>b.textContent),on:document.querySelector('#bp-chips .on').textContent,
          fundo:document.querySelector('#board').dataset.fundo,coisas:document.querySelectorAll('#board .bimg').length}))()""")
        checar(pag == {'chips': ['PG-01', 'PG-02'], 'on': 'PG-02', 'fundo': 'grade', 'coisas': 0}, f'página nova, vazia, na grade: {pag}')
        await pg.click('#bp-chips .qd-pg >> nth=0'); await pg.wait_for_timeout(300)
        checar(await pg.evaluate("document.querySelector('#board').dataset.fundo") == 'hex', 'cada página guarda o fundo')

        # ---------- tela cheia ----------
        await pg.click('#qd-cheia'); await pg.wait_for_timeout(250)
        r = await pg.evaluate("(()=>{const r=document.querySelector('.p5.qd').getBoundingClientRect();return [document.body.classList.contains('qd-cheio'),Math.round(r.width),Math.round(r.height)]})()")
        checar(r == [True, 1400, 900], f'tela cheia ocupa a janela: {r}')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        checar(not await pg.evaluate("document.body.classList.contains('qd-cheio')"), 'Esc sai da tela cheia')
        await pg.screenshot(path=os.path.join(SAIDA, 'quadro-1.png'))

        # ---------- recarregar ----------
        dados = await pg.evaluate("__boardData()")
        p0 = dados['pages'][0]
        checar(p0['draw'].startswith('data:image/webp') or p0['draw'].startswith('data:image/png'), 'o desenho é salvo transparente')
        checar(len(p0['links']) == 1 and {i['t'] for i in p0['items']} == {'txt', 'ping'} and p0['fundo'] == 'hex', f"salva coisas, links e fundo: {[i['t'] for i in p0['items']]}")
        await pg.wait_for_timeout(800)
        await pg.reload(); await pg.wait_for_timeout(1200)
        await pg.evaluate(ABRIR); await pg.wait_for_timeout(700)
        rec = await pg.evaluate("""(()=>({fundo:document.querySelector('#board').dataset.fundo,links:document.querySelectorAll('#qd-links .qd-lk').length,
          nota:!!document.querySelector('.btxt.nota'),ping:!!document.querySelector('.bping'),chips:document.querySelectorAll('#bp-chips .qd-pg').length}))()""")
        checar(rec == {'fundo': 'hex', 'links': 1, 'nota': True, 'ping': True, 'chips': 2}, f'recarregar mantém tudo: {rec}')
        checar((await pg.evaluate(PIXEL, (300, 400)))[3] > 200, 'e o desenho')

        # ---------- quadro antigo: JPEG sobre branco ----------
        await pg.evaluate("""(()=>{const c=document.createElement('canvas');c.width=1860;c.height=840;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,1860,840);
          x.fillStyle='#111';x.fillRect(100,100,200,50);
          localStorage.setItem(Object.keys(localStorage).find(k=>/quadro/.test(k)&&!/v1$/.test(k)),JSON.stringify({cur:0,pages:[{draw:c.toDataURL('image/jpeg',.9),items:[{t:'txt',text:'antigo',x:50,y:50,w:300}],title:'Velho'}]}))})()""")
        await pg.reload(); await pg.wait_for_timeout(1200)
        await pg.evaluate(ABRIR); await pg.wait_for_timeout(800)
        ant = await pg.evaluate("[document.querySelector('#board').dataset.fundo,document.querySelector('.btxt .bedit').textContent]")
        checar(ant == ['branco', 'antigo'], f'página antiga fica no papel branco: {ant}')
        checar((await pg.evaluate(PIXEL, (600, 600)))[3] == 0 and (await pg.evaluate(PIXEL, (200, 120)))[3] > 200, 'o branco do JPEG vira transparente, o desenho fica')
        await pg.wait_for_timeout(900)
        checar(not json.dumps(await pg.evaluate("__boardData()"))[:200].count('image/jpeg'), 'e passa a ser salvo sem o branco')

        # ---------- celular em pé ----------
        cel = await b.new_context(viewport={'width': 390, 'height': 800}, is_mobile=True, has_touch=True, device_scale_factor=2)
        await cel.route('**/*', handler)
        m = await cel.new_page()
        m.on('pageerror', lambda e: erros.append(str(e)))
        await m.goto('https://ficha.test/index.html#solo=1'); await m.wait_for_timeout(1200)
        await m.evaluate(IR_FICHA); await m.wait_for_timeout(500)
        await m.evaluate(ABRIR); await m.wait_for_timeout(600)
        mob = await m.evaluate("""(()=>{const p=document.querySelector('#qd-palco');const v=[...document.querySelectorAll('.qd-ferr > .qd-bt')].filter(b=>b.offsetParent).map(b=>b.textContent.trim());
          return {larg:document.documentElement.scrollWidth,rola:p.scrollWidth>p.clientWidth,altura:Math.round(document.querySelector('#qd-area').offsetHeight)===Math.round(p.clientHeight)||Math.abs(document.querySelector('#qd-area').offsetHeight-p.clientHeight)<3,
          dock:v,extra:!!document.querySelector('.qd-extra [data-tool=caneta]').offsetParent,aviso:!!document.querySelector('.rotatehint')}})()""")
        checar(mob['larg'] <= 390, f'a página não estoura pro lado: {mob["larg"]}')
        checar(mob['rola'] and mob['altura'], f'o quadro enche a altura e rola pro lado: {mob}')
        checar(mob['dock'] == ['Neon', 'Laço', 'Link', 'Nota', 'Mais'] and not mob['extra'], f'embaixo: 5 ferramentas e Mais: {mob["dock"]}')
        checar(not mob['aviso'], 'sem o aviso de virar o celular')
        await m.click('#qd-maisbt'); await m.wait_for_timeout(150)
        checar(await m.evaluate("!!document.querySelector('.qd-extra [data-tool=caneta]').offsetParent"), 'Mais abre o resto')
        await m.screenshot(path=os.path.join(SAIDA, 'quadro-celular.png'))

        checar(not erros, f'sem erros na página: {erros[:3]}')
        await b.close()
    if FALHAS:
        print('FALHOU:', len(FALHAS)); sys.exit(1)
    print('TUDO OK')

asyncio.run(main())
