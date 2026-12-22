"""TEMPORÁRIO: prints em tela inteira das janelas Dano e do aviso."""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa
DEST, FASE, SO, COR = sys.argv[1:5]
import apoio; apoio.CFG = 'ok'
os.makedirs(DEST, exist_ok=True)
FICHA = {'NOME': 'Nitriz M', 'PONTOS DE VIDA': '34', 'PONTOS DE VIDA 1': '40', 'ARMADURA 1': 'Armadura Corporal Blindagem Leve', 'PB 1': '11', 'ARMADURA 2': 'Capacete', 'PB 2': '7'}


async def rodada(b, nome, tela, cel, escuro):
    ctx = await b.new_context(viewport=tela, is_mobile=cel, has_touch=cel, device_scale_factor=2 if cel else 1)
    await ctx.route('**/*', handler)
    await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%s');localStorage.setItem('cpr-tema-v2','%s')}catch(e){}" % ('1' if escuro else '0', COR))
    s = nome + ('-escuro' if escuro else '-claro')

    async def nova(u):
        pg = await ctx.new_page(); await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_timeout(1500); return pg

    async def foto(pg, n):
        await pg.bring_to_front(); await pg.wait_for_timeout(900)
        await pg.screenshot(path=os.path.join(DEST, f'{s}-{n}-{FASE}.png'))
    gm = await nova('gm')
    await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
    await gm.click('button:has-text("Nova sessão")')
    await gm.fill('label:has-text("Nome da campanha") input', 'Noites'); await gm.select_option('label:has-text("Entrada") select', 'automatica')
    await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2000)
    code = await txt(gm, '.cm-codigo.grande span')
    await gm.locator('#comu button').filter(has_text='sala').first.click(); await gm.wait_for_timeout(1200)
    p1 = await nova('p1'); await p1.click('.sk-escolha.player'); await buscar(p1, code)
    await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
    await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(800)
    await p1.evaluate("(d)=>{window.__fichaAplicar({...window.__fichaLocal(),...d},Object.keys(d)); if(typeof save==='function')save()}", FICHA)
    await p1.wait_for_timeout(3000)
    await gm.bring_to_front()
    await gm.evaluate("__comuEstado.ferrVer='combate'; __comuAbrir('ferramentas')"); await gm.wait_for_timeout(900)
    for modo in ('inteira', 'metade', 'cabeca'):
        await gm.bring_to_front()
        await gm.click('.cm-cb-acoes button:has-text("Atacar")'); await gm.wait_for_timeout(400)
        await gm.locator('.cm-mira-alvo').first.click(); await gm.wait_for_timeout(400)
        await gm.fill('.cm-modal .cm-dano-in', '13')
        if modo == 'cabeca': await gm.click('.cm-seg-b:has-text("Cabeça")')
        if modo != 'inteira':
            await gm.select_option('.cm-dano-lesao select', '+'); await gm.fill('.cm-modal input[aria-label="Outra lesão"]', 'Costelas Quebradas')
        if modo == 'metade':
            if FASE == 'antes': await gm.click('.cm-dano-ign:has-text("metade") input')
            else: await gm.click('.cm-dano-ign button:has-text("Ignorar metade")')
        if modo != 'inteira': await gm.evaluate("document.querySelector('.cm-modal-corpo').scrollTop=0; document.activeElement.blur()")
        await gm.mouse.move(2, 2); await foto(gm, f'mestre-{modo}')
        await gm.click('.cm-modal button:has-text("Atacar")'); await gm.wait_for_timeout(1200)
        await p1.mouse.move(2, 2); await foto(p1, f'player-{modo}')
        await p1.click('.cm-modal-ataque button:has-text("Contestar")'); await p1.wait_for_timeout(1000)
        await gm.bring_to_front(); await gm.wait_for_timeout(500)
        await gm.click('.cm-modal-fixo button:has-text("Conseguiu")'); await gm.wait_for_timeout(1500)
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        nome, esc = SO.split('-')
        cel = nome == 'celular'
        await rodada(b, nome, {'width': 393, 'height': 852} if cel else {'width': 1400, 'height': 900}, cel, esc == 'escuro')
        await b.close()
asyncio.run(main())
