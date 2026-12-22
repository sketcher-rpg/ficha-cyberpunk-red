import asyncio, os, sys
SAI = os.path.abspath(sys.argv.pop(1)); os.makedirs(SAI, exist_ok=True)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *
from sala_teste import Ponte, ligar_sala
async def main():
    ponte = Ponte(); await ponte.iniciar()
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1875, 'height': 936})
        await ctx.route('**/*', handler); await ligar_sala(ctx)
        async def nova(u):
            pg = await ctx.new_page()
            await pg.route_web_socket('wss://sala.test/**', ponte.rota(pg, u))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_timeout(1300)
            return pg
        async def criar(gm, nome):
            await gm.click('button:has-text("Nova sessão")')
            await gm.fill('label:has-text("Nome da campanha") input', nome)
            await gm.select_option('label:has-text("Entrada") select', 'automatica')
            await gm.check('label:has-text("cidade de exemplo") input')
            await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
            return await txt(gm, '.cm-codigo.grande span')
        gm = await nova('gm'); await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        cb = await criar(gm, 'Mesa B'); await gm.click('#comu button:has-text("Suas sessões")'); await gm.wait_for_timeout(400)
        ca = await criar(gm, 'Mesa A')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1500)
        sid = ponte.abertas[-1][2]
        await gm.evaluate("__comuAbrir('npcs')"); await gm.wait_for_timeout(400)
        await gm.click('#comu button:has-text("Novo NPC")'); await gm.wait_for_timeout(500)
        await gm.screenshot(path=SAI + '/1-novo-npc-pc.png')
        await gm.set_viewport_size({'width': 390, 'height': 844}); await gm.wait_for_timeout(500); await gm.screenshot(path=SAI + '/1-novo-npc-celular.png')
        await gm.set_viewport_size({'width': 1875, 'height': 936}); await gm.keyboard.press('Escape'); await gm.wait_for_timeout(300)
        p1 = await nova('p1'); await p1.click('.sk-escolha.player')
        await buscar(p1, ca); await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate("__comuAbrir('historia')"); await p1.wait_for_timeout(500); await p1.click('#comu .cm-bar .cm-conta'); await p1.click('#cm-conta-painel button:has-text("Sair da sala")'); await p1.wait_for_timeout(800)
        if not await p1.locator('.cm-in-codigo').count(): await p1.click('.sk-escolha.player'); await p1.wait_for_timeout(300)
        await buscar(p1, cb); await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1800)
        await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(600)
        await p1.fill('[data-f="NOME"]', 'Kira Navalha'); await p1.wait_for_timeout(9000)
        async def muda(n):
            await gm.evaluate("""([sid, n]) => { const f = __comuEstado.d.fichas.find((x) => x.id === 'p1'); return __cmSala.col(sid, 'fichas').doc('p1').update({ dados: { ...f.dados, NOME: n }, ts: Date.now() }); }""", [sid, n])
            await p1.wait_for_timeout(1500)
        await muda('Kira A'); await p1.screenshot(path=SAI + '/2-aviso-player-pc.png'); await p1.wait_for_timeout(8000)
        await p1.set_viewport_size({'width': 390, 'height': 844}); await p1.wait_for_timeout(500)
        await muda('Kira B'); await p1.screenshot(path=SAI + '/2-aviso-player-celular.png')
        await gm.bring_to_front(); await gm.evaluate("document.querySelectorAll('.jn').forEach(e=>e.remove())")
        await gm.evaluate("__comuEstado.ferrVer='fichas'; __comuAbrir('ferramentas')"); await gm.wait_for_timeout(800)
        await gm.locator('.cm-fb-player', has_text='Kira').first.dblclick(); await gm.wait_for_timeout(1800)
        await gm.screenshot(path=SAI + '/3-ficha-do-player-mestre-pc.png')
        await b.close()
    ponte.proc.stdin.close(); await ponte.proc.wait()
asyncio.run(main())
