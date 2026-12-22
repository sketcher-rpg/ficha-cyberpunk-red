"""Ficha no PC: segurar o botão direito e arrastar move a ficha (como num leitor de PDF).

Confere: com zoom a ficha anda junto com o mouse e aparece a mão fechada; ao soltar a mão some;
com a ficha inteira na tela o botão direito fica como sempre; em cima de um campo o menu do navegador
(copiar/colar) continua; o botão esquerdo não arrasta. Prints em tests/saida/arrasto_*.png."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

POS = "[document.querySelector('.stage').scrollLeft, Math.round(scrollY), zoomMode]"
CAMPO = "(()=>{const r=document.querySelector('input[data-pdf=\"NVL 60\"]').getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]})()"
# guarda se o menu do navegador foi barrado (ouvinte da janela na volta do evento, depois do da ficha)
# um ponto da ficha fora de campos (no Linux o menu do navegador abre ao apertar, e em cima de campo ele fica)
FUNDO = ("(()=>{for(let y=600;y>150;y-=25)for(let x=800;x>300;x-=25){const e=document.elementFromPoint(x,y);"
         "if(e&&e.closest('.sheet.active')&&!e.closest('input,textarea,select,[contenteditable],button,label'))return [x,y]}return null})()")
MENU = "window.__menu=[];addEventListener('contextmenu',(e)=>__menu.push(e.defaultPrevented))"


def conferir(ok, msg):
    print(('ok ' if ok else 'FALHOU ') + msg)


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1600, 'height': 900}); await ctx.route('**/*', handler)
        m = await ctx.new_page(); errs = []; m.on('pageerror', lambda e: errs.append(str(e)))
        await m.goto('https://ficha.test/index.html#u=p1&login=1'); await m.wait_for_timeout(1500)
        await m.click('.sk-escolha.player'); await m.wait_for_timeout(300)
        await m.evaluate(IR_FICHA); await m.wait_for_timeout(3000)
        await m.evaluate(MENU)
        os.makedirs('tests/saida', exist_ok=True)

        # ficha inteira na tela: nada muda
        await m.mouse.move(800, 500)
        await m.mouse.down(button='right'); await m.mouse.move(600, 400, steps=5); await m.mouse.up(button='right')
        await m.wait_for_timeout(100)
        conferir(await m.evaluate(POS) == [0, 0, 'fit'], f"ficha inteira: não rola {await m.evaluate(POS)}")
        conferir(await m.evaluate("__menu") == [False], f"ficha inteira: menu do navegador normal {await m.evaluate('__menu')}")

        # zoom com Ctrl + rodinha no campo NVL 60
        x, y = await m.evaluate(CAMPO)
        await m.mouse.move(x, y); await m.keyboard.down('Control')
        for _ in range(6): await m.mouse.wheel(0, -100); await m.wait_for_timeout(120)
        await m.keyboard.up('Control'); await m.wait_for_timeout(300)
        antes = await m.evaluate(POS); print('com zoom', antes)
        await m.screenshot(path='tests/saida/arrasto_antes.png')

        # arrastar com o botão direito pra cima e pra direita: a ficha vai junto (mostra o que estava à esquerda e embaixo)
        await m.evaluate("__menu.length=0")
        fx, fy = await m.evaluate(FUNDO); print('ponto do fundo', fx, fy)
        await m.mouse.move(fx, fy)
        await m.mouse.down(button='right')
        await m.mouse.move(fx + 100, fy - 50, steps=4)
        mao = await m.evaluate("(()=>{const c=document.querySelector('.zm-mao');return c?getComputedStyle(c).cursor:null})()")
        conferir(mao == 'grabbing', f'mão fechada enquanto arrasta ({mao})')
        await m.mouse.move(fx + 300, fy - 150, steps=6)
        await m.mouse.up(button='right'); await m.wait_for_timeout(150)
        depois = await m.evaluate(POS); print('depois de arrastar', depois)
        conferir(antes[0] - depois[0] == 300, f'andou 300 px pro lado ({antes[0] - depois[0]})')
        conferir(depois[1] - antes[1] == 150, f'andou 150 px pra baixo ({depois[1] - antes[1]})')
        conferir(depois[2] == 'manual', 'zoom continua')
        conferir(await m.evaluate("!document.querySelector('.zm-mao')"), 'mão some ao soltar')
        conferir(all(await m.evaluate("__menu")), f"sem menu do navegador depois do arrasto {await m.evaluate('__menu')}")
        await m.screenshot(path='tests/saida/arrasto_depois.png')

        # arrastar de volta pra baixo e pra direita
        await m.mouse.move(fx + 300, fy - 150); await m.mouse.down(button='right')
        await m.mouse.move(fx, fy, steps=8); await m.mouse.up(button='right'); await m.wait_for_timeout(150)
        volta = await m.evaluate(POS)
        conferir(volta[:2] == antes[:2], f'volta pro lugar arrastando ao contrário {volta} {antes}')

        # em cima de um campo: o menu do navegador (copiar/colar) continua
        await m.wait_for_timeout(500)  # logo depois de um arrasto o site barra o menu por 400 ms (nitidez.js)
        await m.evaluate("__menu.length=0")
        x, y = await m.evaluate(CAMPO)
        await m.mouse.click(x, y, button='right'); await m.wait_for_timeout(100)
        conferir(await m.evaluate("__menu") == [False], f"menu no campo continua {await m.evaluate('__menu')}")

        # botão esquerdo não arrasta a ficha
        p0 = await m.evaluate(POS)
        await m.mouse.move(900, 300); await m.mouse.down(); await m.mouse.move(700, 200, steps=5); await m.mouse.up()
        conferir((await m.evaluate(POS))[:2] == p0[:2], 'botão esquerdo não arrasta')

        print('erros:', errs)
        await b.close()

asyncio.run(main())
