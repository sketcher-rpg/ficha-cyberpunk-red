"""TEMPORÁRIO: prints em tela inteira das Anotações."""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa
DEST, FASE = sys.argv[1:3]
import apoio; apoio.CFG = 'ok'
os.makedirs(DEST, exist_ok=True)
C = lambda c, t: f'<span style="color: {c};">{t}</span>'
NOTA = ('<div><b>Sessão 4</b></div><div>A Kira achou quem vazou a rota do comboio.</div><div>' + (C('rgb(255, 210, 63)', 'Pagamento: 500 eb na entrega') if FASE == 'depois' else 'Pagamento: 500 eb na entrega') + '</div><div>'
        + (C('rgb(255, 122, 200)', 'Perigo: Maelstrom na doca 7') if FASE == 'depois' else 'Perigo: Maelstrom na doca 7') + '</div>')
async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        for tela, w, a in (('pc', 1400, 900), ('pc-grande', 1920, 1080), ('celular', 393, 852), ('deitado', 852, 393)):
            for tema in ('claro', 'escuro'):
                cel = not tela.startswith('pc')
                ctx = await b.new_context(viewport={'width': w, 'height': a}, screen={'width': w, 'height': a}, is_mobile=cel, has_touch=cel, device_scale_factor=2 if cel else 1, reduced_motion='reduce')
                await ctx.route('**/*', handler)
                await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%s')}catch(e){}" % ('1' if tema == 'escuro' else '0'))
                pg = await ctx.new_page(); pg.on('pageerror', lambda e: print('ERRO', e))
                await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
                await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(300)
                await pg.evaluate("(d)=>localStorage.setItem('cpr-notas-v2',JSON.stringify(d))", {'cur': 0, 'pages': [{'html': NOTA, 'imgs': [], 'title': 'Sessão 4'}]})
                await pg.reload(); await pg.wait_for_timeout(1200); await pg.evaluate("showPage(3)"); await pg.wait_for_timeout(900)
                async def foto(n):
                    await pg.wait_for_timeout(300); await pg.screenshot(path=os.path.join(DEST, f'{tela}-{tema}-{n}-{FASE}.png')); print(tela, tema, n)
                await foto('1-tela')
                if FASE == 'depois':
                    await pg.click('.tm-pc-roda'); await foto('2-circulo'); await pg.keyboard.press('Escape')
                    await pg.set_input_files('#notes-txt', [{'name': 'História da Kira.txt', 'mimeType': 'text/plain', 'buffer': 'Kira Volt nasceu no Combat Zone.\r\n\r\nAos 12 anos já invadia sistema de corporação.\r\nHoje trabalha sozinha, e só aceita trabalho de quem conhece.\r\n'.encode('cp1252')}])
                    await foto('3-txt-carregado')
                await ctx.close()
        await b.close()
asyncio.run(main())
