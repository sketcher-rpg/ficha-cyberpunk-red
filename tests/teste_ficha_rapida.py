"""Ficha rápida do mestre: 1 clique no card abre a janela curta, 2 cliques abrem a completa; vida muda e é gravada."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
TXT = "(s) => [...document.querySelectorAll(s)].map((e) => e.innerText.replace(/\\s+/g, ' ').trim())"
PV = "(n) => __comuEstado.d.fichasM.find((f) => f.nome === n).dados['PONTOS DE VIDA']"
ABERTA = "!!document.querySelector('.cm-fr')"
COMPLETA = "document.body.classList.contains('cm-remota')"


async def entrar(ctx, errs):
    await ctx.route('**/*', handler)
    gm = await ctx.new_page(); gm.on('pageerror', lambda e: errs.append(str(e)))
    await gm.goto('https://ficha.test/index.html#u=gm&login=1'); await gm.wait_for_timeout(1300)
    await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
    await gm.click('button:has-text("Nova sessão")'); await gm.fill('label:has-text("Nome da campanha") input', 'Rapida')
    await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
    await gm.locator('#comu button').filter(has_text='sala').first.click(); await gm.wait_for_timeout(1500)
    await gm.evaluate("__comuEstado.ferrVer='fichas'; __comuAbrir('ferramentas')"); await gm.wait_for_timeout(800)
    await gm.click('button:has-text("Criar fichas de demonstração")'); await gm.wait_for_timeout(1500)
    return gm


async def main():
    async with async_playwright() as p:
        b = await lancar(p); errs = []
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900})
        gm = await entrar(ctx, errs)
        okada = gm.locator('.cm-fb-npc:has-text("Okada")')

        await okada.click(); await gm.wait_for_timeout(700)
        assert await gm.evaluate(ABERTA) and not await gm.evaluate(COMPLETA), 'um clique abre só a rápida'
        at = await gm.evaluate(TXT, '.cm-fr-at')
        # Okada: REF 7 + armas curtas 6; REF 7 + fuzil 4; DES 6 (armas brancas 0)
        assert at == ['Pistola pesada +13 3d6', 'Escopeta +11 5d6', 'Cassetete +6 1d6'], at
        per = await gm.evaluate(TXT, '.cm-fr-per > div')
        assert len(per) == 8 and per[0].endswith('13'), per
        cx = await gm.evaluate(TXT, '.cm-fr-caixas > div')
        assert cx == ['12 PB cabeça', '12 PB corpo', '7 Resist. morte'], cx
        dentro = await gm.evaluate("(() => { const r = document.querySelector('.cm-fr').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })()")
        assert dentro, 'a janela cabe na tela'
        await gm.screenshot(path='tests/saida/rapida_pc.png')

        # vida: três toques viram uma gravação só, e o resto da ficha fica igual
        antes = await gm.evaluate(PV, 'Sargento Okada')
        for _ in range(3): await gm.click('[data-fr="menos"]')
        assert (await gm.evaluate(TXT, '.cm-fr-pv b'))[0].startswith(str(int(antes) - 3)), 'a tela mostra na hora'
        await gm.wait_for_timeout(1500)
        assert await gm.evaluate(PV, 'Sargento Okada') == str(int(antes) - 3)
        reg = await gm.evaluate("(({tipo, lado, demo, dados}) => ({tipo, lado, demo, arma: dados['ARMA 1']}))(__comuEstado.d.fichasM.find((f) => f.nome === 'Sargento Okada'))")
        assert reg == {'tipo': 'npc', 'lado': 'inimigo', 'demo': True, 'arma': 'Pistola pesada'}, reg
        # abaixo da metade: gravemente ferido; e fechar antes da hora também grava
        for _ in range(20): await gm.click('[data-fr="menos"]')
        assert await gm.inner_text('.cm-fr-estado') == 'Gravemente ferido'
        await gm.keyboard.press('Escape'); await gm.wait_for_timeout(900)
        assert not await gm.evaluate(ABERTA) and await gm.evaluate("!!document.querySelector('#comu .cm-fb')"), 'Esc fecha só a rápida'
        assert await gm.evaluate(PV, 'Sargento Okada') == str(int(antes) - 23)

        # fora da janela fecha; dois cliques e o botão abrem a completa
        await okada.click(); await gm.wait_for_timeout(700)
        await gm.mouse.click(1380, 880); await gm.wait_for_timeout(300)
        assert not await gm.evaluate(ABERTA), 'clicar fora fecha'
        await okada.dblclick(); await gm.wait_for_timeout(1200)
        assert await gm.evaluate(COMPLETA) and not await gm.evaluate(ABERTA), 'dois cliques abrem a completa'
        assert await gm.input_value('[data-f="NOME"]') == 'Sargento Okada'
        await gm.click('#cm-remota button:has-text("Fichas")'); await gm.wait_for_timeout(800)
        await gm.locator('.cm-fb-monstro:has-text("Navalha")').click(); await gm.wait_for_timeout(700)
        await gm.screenshot(path='tests/saida/rapida_monstro.png')
        await gm.click('[data-fr="completa"]'); await gm.wait_for_timeout(1000)
        assert await gm.input_value('[data-f="NOME"]') == 'Navalha', 'o botão abre a completa'

        # ficha em branco não quebra
        await gm.click('#cm-remota button:has-text("Fichas")'); await gm.wait_for_timeout(500)
        await gm.locator('.cm-fb-novo').first.click(); await gm.wait_for_timeout(1000)
        await gm.click('#cm-remota button:has-text("Fichas")'); await gm.wait_for_timeout(800)
        await gm.locator('.cm-fb-npc:has-text("sem nome")').click(); await gm.wait_for_timeout(600)
        assert await gm.inner_text('.cm-fr-estado') == 'Sem vida marcada' and await gm.is_disabled('[data-fr="menos"]')
        await gm.screenshot(path='tests/saida/rapida_vazia.png')
        await ctx.close()

        # celular: a janela cobre o card, e os dois toques ainda abrem a completa
        ctx = await b.new_context(viewport={'width': 393, 'height': 851}, is_mobile=True, has_touch=True, user_agent=UA)
        gm = await entrar(ctx, errs)
        c = gm.locator('.cm-fb-npc:has-text("Okada")'); await c.scroll_into_view_if_needed()
        await c.tap(); await gm.wait_for_timeout(700)
        assert await gm.evaluate(ABERTA)
        lados = await gm.evaluate("(() => { const d = document.querySelector('.cm-fr-dentro'), r = document.querySelector('.cm-fr').getBoundingClientRect(); return [d.scrollWidth <= d.clientWidth + 1, r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight]; })()")
        assert lados == [True, True], lados
        await gm.screenshot(path='tests/saida/rapida_cel.png')
        await gm.tap('[data-fr="x"]'); await gm.wait_for_timeout(300)
        bx = await c.bounding_box(); x, y = bx['x'] + 40, bx['y'] + 60
        await gm.touchscreen.tap(x, y); await gm.wait_for_timeout(120); await gm.touchscreen.tap(x, y); await gm.wait_for_timeout(1200)
        assert await gm.evaluate(COMPLETA) and not await gm.evaluate(ABERTA), 'dois toques abrem a completa'
        assert not errs, errs
        print('ok: ficha rápida')
        await b.close()

asyncio.run(main())
