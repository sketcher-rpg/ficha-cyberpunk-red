"""TEMPORÁRIO (sai antes de juntar na main): prints de tela inteira da aba Fichas do mestre e do que abre com 1 clique.

    SKETCHER_SITE=<pasta do site> python3 tests/prints_ficha_rapida.py <pasta de saída>
"""
import asyncio
import os
import sys

DEST = sys.argv[1]
sys.argv = ['x', 'ok']  # apoio.py lê o 1º argumento como a config do Firebase
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import handler, lancar, async_playwright  # noqa: E402

os.makedirs(DEST, exist_ok=True)
UA_CEL = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
TELAS = [('pc', {'width': 1400, 'height': 900}, False), ('celular', {'width': 393, 'height': 852}, True)]


async def rodada(b, nome, tela, cel, escuro):
    suf = nome + ('-escuro' if escuro else '')
    ctx = await b.new_context(viewport=tela, is_mobile=cel, has_touch=cel, user_agent=UA_CEL if cel else None, device_scale_factor=2 if cel else 1)
    await ctx.route('**/*', handler)
    await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%s')}catch(e){}" % ('1' if escuro else '0'))
    erros = []
    gm = await ctx.new_page(); gm.on('pageerror', lambda e: erros.append(str(e)))
    await gm.goto('https://ficha.test/index.html#u=gm&login=1'); await gm.wait_for_timeout(1500)
    await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(500)
    await gm.click('button:has-text("Nova sessão")'); await gm.fill('label:has-text("Nome da campanha") input', 'Noites de Cromo')
    await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
    await gm.locator('#comu button').filter(has_text='sala').first.click(); await gm.wait_for_timeout(1500)
    await gm.evaluate("__comuEstado.ferrVer='fichas'; __comuAbrir('ferramentas')"); await gm.wait_for_timeout(800)
    await gm.click('button:has-text("Criar fichas de demonstração")'); await gm.wait_for_timeout(1800)

    async def foto(n):
        await gm.wait_for_timeout(1200)
        await gm.screenshot(path=os.path.join(DEST, f'{n}-{suf}.png'))

    await foto('1-aba-fichas')
    for i, quem in enumerate(['cm-fb-npc:has-text("Okada")', 'cm-fb-monstro:has-text("Navalha")']):
        c = gm.locator('.' + quem).first
        await c.scroll_into_view_if_needed(timeout=8000); await gm.wait_for_timeout(300)
        if cel: await c.tap()
        else: await c.click()
        await foto(f'{i + 2}-um-clique-' + ('npc' if i == 0 else 'monstro'))
        print(suf, 'foto', i + 2, 'ok')
        # volta pra aba Fichas: fecha a rápida (depois) ou sai da completa (antes)
        if await gm.evaluate("!!document.querySelector('.cm-fr')"):
            await gm.keyboard.press('Escape'); await gm.wait_for_timeout(500)
        if await gm.evaluate("document.body.classList.contains('cm-remota')"):
            await gm.click('#cm-remota button:has-text("Fichas")'); await gm.wait_for_timeout(1000)
    print(suf, 'erros:', erros)
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        for nome, tela, cel in TELAS:
            for escuro in (False, True):
                try:
                    await rodada(b, nome, tela, cel, escuro)
                except Exception as e:  # noqa: BLE001
                    print('falhou', nome, escuro, e)
                    import traceback; traceback.print_exc()
        await b.close()

asyncio.run(main())
