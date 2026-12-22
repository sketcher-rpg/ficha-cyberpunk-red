"""TEMPORÁRIO: prints de tela inteira da História (mestre e player) e do Quadro da ficha. python3 tests/prints_historia.py <pasta>"""
import asyncio, os, sys
DEST = os.path.abspath(sys.argv[1]); sys.argv = ['x', 'ok']
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import handler, lancar, async_playwright, txt, buscar, IR_FICHA  # noqa: E402
from sala_teste import Ponte, ligar_sala  # noqa: E402
os.makedirs(DEST, exist_ok=True)
IMG = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src/publico/exemplo/mapa-exemplo.jpg')
NPC = os.path.join(os.path.dirname(IMG), 'npc-exemplo.jpg')
ITENS = """[
 {id:'texto001',tipo:'texto',texto:'Noite 1: o grupo chegou em Watson.',x:1500,y:180,w:700,cor:'auto',tam:42},
 {id:'traco001',tipo:'traco',pts:Array.from({length:120},(_,i)=>i%2?Math.round(1500+Math.sin(i/9)*70):1500+i*9),cor:'#f2a900',esp:9},
 {id:'traco002',tipo:'traco',pts:[1500,620,1700,560,1900,640,2100,580,2300,650,2500,600],cortes:[6],cor:'#cf2b21',esp:32},
 {id:'nota0001',tipo:'texto',texto:'PISTA\\nO caminhão da Arasaka para no cais 7 às 22h.',x:1500,y:800,w:620,tam:42,nota:true,liga:['marca001']},
 {id:'marca001',tipo:'marca',x:2550,y:1150,cor:'#05d9e8',n:1},{id:'marca002',tipo:'marca',x:2850,y:500,cor:'auto',n:2}]"""

async def rodada(b, nome, tela, cel, escuro):
    suf = nome + ('-escuro' if escuro else '')
    ponte = Ponte(); await ponte.iniciar()
    ctx = await b.new_context(viewport=tela, is_mobile=cel, has_touch=cel, device_scale_factor=2 if cel else 1)
    await ctx.route('**/*', handler); await ligar_sala(ctx, None, ponte)
    await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%s')}catch(e){}" % ('1' if escuro else '0'))
    erros = []
    async def nova(u):
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
        await pg.route_web_socket('wss://sala.test/**', ponte.rota(pg, u))
        await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_timeout(1500); return pg
    async def passo(pg, n, fn=None):
        try:
            if fn: await fn()
        except Exception as e: print(suf, n, 'não deu:', str(e).splitlines()[0]); return
        await pg.wait_for_timeout(5500 if n.startswith('1') else 1000)
        await pg.screenshot(path=os.path.join(DEST, f'{n}-{suf}.png')); print(suf, n, 'ok')
    gm = await nova('gm')
    await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(500)
    await gm.click('button:has-text("Nova sessão")'); await gm.fill('label:has-text("Nome da campanha") input', 'Noites de Cromo')
    await gm.select_option('label:has-text("Entrada") select', 'automatica')
    await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
    code = await txt(gm, '.cm-codigo.grande span')
    await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1500)
    await gm.evaluate("__comuAbrir('historia')"); await gm.wait_for_timeout(800)
    await passo(gm, '1-historia-vazia')
    try:
        await gm.set_input_files('.cm-qdoca input[type=file]', IMG); await gm.wait_for_timeout(2500)
        await gm.evaluate("__cmSala.enviar({t:'quadro~',id:__comuEstado.d.quadro[0].id,campos:{x:330,y:260,w:1000,h:Math.round(1000*__comuEstado.d.quadro[0].h/__comuEstado.d.quadro[0].w)}})")
        await gm.evaluate("__cmSala.enviar({t:'quadro+',itens:%s})" % ITENS); await gm.wait_for_timeout(800)
    except Exception as e: print('itens', e)
    await passo(gm, '2-historia-com-coisas')
    async def f(sel):
        await gm.click(sel); await gm.wait_for_timeout(300)
    if cel: await passo(gm, '3-mais-aberto', lambda: f('.cm-qmaisb'))
    await passo(gm, '4-desenhar', lambda: f('.cm-qdb[data-f="lapis"]'))
    async def laco():
        await f('.cm-qdb[data-f="laco"]')
        await gm.evaluate("(()=>{__comuEstado.qLaco=['traco001','traco002','nota0001'].filter(i=>__comuEstado.d.quadro.some(q=>q.id===i));__comuEstado.ui.qPintarBarra()})()")
        await gm.evaluate("window.dispatchEvent(new Event('x'));__cmSala.enviar({t:'quadro~',id:'marca002',campos:{x:2851}})")
    await passo(gm, '5-laco', laco)
    async def fundo():
        await f('.cm-qzfundo')
        if await gm.locator('.jn .cm-qdes').count(): await gm.click('.jn .cm-qdes:has-text("Circuito")')
    await passo(gm, '6-fundo', fundo)
    async def fecha(): await gm.click('.jn button:has-text("Salvar")')
    await passo(gm, '7-fundo-escolhido', fecha)
    async def cheia():
        await f('.cm-qzcheia')
        if await gm.locator('.cm-qzpct').count(): await gm.click('.cm-qzpct')
    await passo(gm, '8-tela-cheia', cheia)
    try: await gm.keyboard.press('Escape')
    except Exception: pass
    p1 = await nova('p1')
    await p1.click('.sk-escolha.player'); await buscar(p1, code)
    await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
    await p1.evaluate("__comuAbrir('historia')")
    await passo(p1, '9-historia-player')
    async def quadro():
        await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(600)
        await p1.evaluate("showPage(4)"); await p1.wait_for_timeout(900)
        await p1.set_input_files('#board-file', NPC); await p1.wait_for_timeout(1200)
    await passo(p1, '10-quadro-da-ficha', quadro)
    print(suf, 'erros:', erros)
    await ctx.close(); ponte.proc.stdin.close(); await ponte.proc.wait()

async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        for nome, tela, cel in [('pc', {'width': 1400, 'height': 900}, False), ('celular', {'width': 393, 'height': 852}, True)]:
            for escuro in (False, True):
                try: await rodada(b, nome, tela, cel, escuro)
                except Exception as e: print('falhou', nome, escuro, e)
        await b.close()
asyncio.run(main())
