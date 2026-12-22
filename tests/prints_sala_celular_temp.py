"""TEMPORÁRIO: prints em tela inteira da sala no celular."""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa
from sala_teste import Ponte, ligar_sala
DEST, FASE, SO = sys.argv[1:4]
import apoio; apoio.CFG = 'ok'
os.makedirs(DEST, exist_ok=True)
TELAS = {'empe': (393, 852), 'estreito': (360, 740), 'deitado': (852, 393), 'pc': (1400, 900)}


async def main():
    nome, tema = SO.split('-'); w, a = TELAS[nome]; cel = nome != 'pc'
    ponte = Ponte(); await ponte.iniciar()
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': w, 'height': a}, screen={'width': w, 'height': a}, is_mobile=cel, has_touch=cel, device_scale_factor=2 if cel else 1)
        await ctx.route('**/*', handler); await ligar_sala(ctx, None, ponte)
        await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%s')}catch(e){}" % ('1' if tema == 'escuro' else '0'))

        async def nova(u):
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: print('ERRO', u, e))
            await pg.route_web_socket('wss://sala.test/**', ponte.rota(pg, u))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_timeout(1500); return pg

        async def foto(pg, n, espera=700):
            await pg.bring_to_front(); await pg.wait_for_timeout(espera)
            await pg.screenshot(path=os.path.join(DEST, f'{SO}-{n}-{FASE}.png')); print('foto', n)

        async def sem_aviso(pg): await pg.evaluate("document.querySelectorAll('.cm-toast').forEach(t=>t.remove())")
        gm = await nova('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Noites de Cromo'); await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1200)
        p1 = await nova('p1'); await p1.click('.sk-escolha.player'); await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(900)
        await p1.evaluate("(d)=>{window.__fichaAplicar({...window.__fichaLocal(),...d},Object.keys(d)); if(typeof save==='function')save()}", {'NOME': 'Kira Volt', 'PAPEL': 'Netrunner'})
        for _ in range(30):
            if await p1.evaluate("!!document.querySelector('.cm-toast')"): break
            await p1.wait_for_timeout(200)
        await foto(p1, '1-aviso-na-ficha', 400)
        for pg, ts in ((gm, ['Bem-vindos a Night City.', 'Vocês acordam num beco em Watson, com a chuva caindo.']), (p1, ['Kira olha em volta e puxa a pistola.', 'Tem alguém na esquina?'])):
            await pg.bring_to_front(); await pg.evaluate("__comuAbrir('chat')"); await pg.wait_for_timeout(500)
            for t in ts:
                await pg.fill('.cm-chat-in', t); await pg.evaluate("[...document.querySelectorAll('.cm-chat-envio button')].pop().click()"); await pg.wait_for_timeout(500)
        await p1.evaluate("__comuAbrir('perfil')"); await p1.wait_for_timeout(500); await sem_aviso(p1)
        await p1.evaluate("[...document.querySelectorAll('#comu button')].find(b=>/Salvar perfil/.test(b.textContent)).click()"); await p1.wait_for_timeout(400)
        await p1.evaluate("__comuAbrir('chat')"); await foto(p1, '2-aviso-no-chat', 500)
        await gm.bring_to_front(); await sem_aviso(gm); await foto(gm, '3-abas-mestre-chat')
        await gm.evaluate("__comuAbrir('perfil')"); await foto(gm, '4-abas-mestre-perfis')
        await gm.evaluate("__comuEstado.ferrVer='combate';__comuAbrir('ferramentas')"); await foto(gm, '5-abas-ferramentas')
        await gm.evaluate("__comuAbrir('historia')"); await foto(gm, '6-quadro-vazio-mestre')
        await gm.evaluate("document.querySelector('.cm-qdb[data-f=lapis]').click()"); await foto(gm, '7-quadro-cores')
        await gm.evaluate("document.querySelector('.cm-qdb[data-f=mover]').click();document.querySelector('.cm-qmaisb').click()"); await foto(gm, '8-quadro-mais')
        await gm.evaluate("document.querySelector('.cm-qmaisb').click()")
        await p1.evaluate("__comuAbrir('historia')"); await p1.bring_to_front(); await p1.wait_for_timeout(300); await sem_aviso(p1); await foto(p1, '9-quadro-vazio-player')
        await gm.bring_to_front(); await gm.set_input_files('.cm-qdoca input[type=file]', 'src/publico/exemplo/mapa-exemplo.jpg'); await gm.wait_for_timeout(2500); await sem_aviso(gm)
        await foto(gm, '10-quadro-com-mapa')
        await p1.bring_to_front(); await p1.wait_for_timeout(800); await sem_aviso(p1); await foto(p1, '11-quadro-com-mapa-player')
        await b.close()
    ponte.proc.stdin.close(); await ponte.proc.wait()
asyncio.run(main())
