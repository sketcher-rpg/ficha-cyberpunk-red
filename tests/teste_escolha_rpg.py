"""Tela de escolha de RPG. É a primeira tela toda vez que o site abre, mesmo com um RPG só: depois dela vêm os Termos
(se faltar aceitar) e a entrada da Comunidade (sessões); só não pergunta no meio de um caminho (recarga pedida pelo
site, link de convite). Ela continua pelo "Trocar de RPG" (menu ☰, menu da conta e entrada) e o nome do
RPG aparece na tela."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

URL = 'https://ficha.test/index.html#solo=1'
falhas = []


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)
    if not cond:
        falhas.append(msg)


ABERTA = "(()=>{const t=document.getElementById('sk-rpg');return !!t&&!t.hidden})()"
NO_TOPO = "(()=>{const e=document.elementFromPoint(innerWidth/2,innerHeight/2);return !!e&&!!e.closest('#sk-rpg')})()"


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        errs = []

        async def abrir(ctx, endereco=URL):
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(endereco); await pg.wait_for_timeout(1500)
            return pg

        # 1) primeira visita: a primeira tela é a escolha do RPG (mesmo com um só); os Termos vêm depois
        ctx = await b.new_context(primeira_visita=True, termos=False, viewport={'width': 1280, 'height': 800}); await ctx.route('**/*', handler)
        pg = await abrir(ctx)
        checar(await pg.evaluate(ABERTA) and await pg.evaluate(NO_TOPO), 'primeira visita abre a escolha do RPG por cima de tudo')
        checar(await pg.evaluate("!document.getElementById('sk-termos')"), 'os Termos esperam a escolha do RPG')
        checar(await pg.locator('#sk-rpg .sk-rpg-x').count() == 0, 'na primeira visita não tem ✕')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        checar(await pg.evaluate(ABERTA), 'e o Esc não fecha')
        checar(await pg.locator('#sk-rpg .sk-rpg-cartao').count() == await pg.evaluate("Object.keys(SK.SISTEMAS).length") == 1, 'um cartão por sistema do registro (só o CPR)')
        await pg.screenshot(path=os.path.join(SAIDA, 'rpg_primeira.png'))
        await pg.evaluate("document.querySelector('#sk-rpg .sk-rpg-cartao:last-of-type').focus()")
        await pg.keyboard.press('Tab')
        checar(await pg.evaluate("!!document.activeElement.closest('#sk-rpg')"), 'Tab continua dentro da tela')
        # escolher o RPG aberto só fecha, sem recarregar; aí vêm os Termos e, aceitos, a entrada (Mestre / Player)
        await pg.evaluate("window.__semRecarga = 1")
        await pg.click('#sk-rpg .sk-rpg-cartao[data-rpg="cpr"]'); await pg.wait_for_timeout(400)
        checar(not await pg.evaluate(ABERTA), 'escolher o RPG fecha a tela')
        checar(await pg.evaluate("window.__semRecarga === 1"), 'e não recarrega a página')
        checar(await pg.evaluate("localStorage.getItem('sk-sistema')") == 'cpr', 'o Cyberpunk RED fica anotado')
        checar(await pg.locator('#sk-termos').is_visible(), 'depois do RPG vêm os Termos')
        await pg.check('#sk-termos-ok'); await pg.click('.sk-termos-ir'); await pg.wait_for_timeout(400)
        checar(await pg.locator('#comu .sk-escolha.mestre').is_visible(), 'e depois a entrada das sessões (Mestre / Player)')
        # abrindo de novo: a escolha do RPG vem primeiro de novo (os Termos já aceitos não voltam), depois as sessões
        await pg.reload(); await pg.wait_for_timeout(1500)
        checar(await pg.evaluate(ABERTA) and not await pg.evaluate("!!document.getElementById('sk-termos')"), 'abrindo de novo, a escolha do RPG vem primeiro (sem os Termos já aceitos)')
        await pg.click('#sk-rpg .sk-rpg-cartao[data-rpg="cpr"]'); await pg.wait_for_timeout(400)
        checar(not await pg.evaluate(ABERTA) and await pg.locator('#comu .sk-escolha.mestre').is_visible(), 'escolhendo, vai pra entrada das sessões')
        # no meio de um caminho não pergunta: recarga pedida pelo site (troca de RPG) e link de convite (#rpg=)
        await pg.evaluate("sessionStorage.setItem('sk-pular-rpg', '1')"); await pg.reload(); await pg.wait_for_timeout(1500)
        checar(not await pg.evaluate(ABERTA), 'recarga pedida pelo site (troca de RPG) não pergunta de novo')
        await pg.reload(); await pg.wait_for_timeout(1500)
        checar(await pg.evaluate(ABERTA), 'e vale uma vez só')
        await pg.goto('https://ficha.test/index.html#solo=1&rpg=cpr'); await pg.reload(); await pg.wait_for_timeout(1500)
        checar(not await pg.evaluate(ABERTA), 'link de convite (#rpg=) vai direto')
        await pg.goto(URL); await pg.reload(); await pg.wait_for_timeout(1500)
        await pg.click('#sk-rpg .sk-rpg-cartao[data-rpg="cpr"]'); await pg.wait_for_timeout(300)

        # 2) o RPG aberto na tela
        checar(await pg.evaluate("document.title") == 'Sketcher · Cyberpunk RED', 'título da aba com o RPG')
        checar(await txt(pg, '#comu .sk-esc-logo') == 'SketcherCyberpunk RED', 'entrada mostra Sketcher e o RPG')

        # 3) "Trocar de RPG" pelo menu ☰: o atual marcado, Esc fecha e devolve o foco
        await pg.evaluate("document.querySelector('#comu .sk-escolha.player').click()"); await pg.wait_for_timeout(500)
        await pg.evaluate("openMenu(true)"); await pg.wait_for_timeout(300)
        checar(await txt(pg, '#btn-rpg-nome') == 'Cyberpunk RED', 'menu ☰ mostra o RPG aberto')
        await pg.focus('#btn-rpg'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        checar(await pg.evaluate(ABERTA), 'menu ☰ → Trocar de RPG abre a escolha')
        checar(not await pg.evaluate("document.getElementById('menu').classList.contains('open')"), 'e fecha o menu ☰')
        checar(await pg.locator('#sk-rpg .sk-rpg-x').count() == 1, 'fora da primeira visita dá pra fechar')
        checar(await pg.evaluate("document.activeElement.matches('.sk-rpg-cartao.atual[data-rpg=cpr]')"), 'foco no RPG aberto')
        checar('Você está aqui' in (await txt(pg, '#sk-rpg .sk-rpg-cartao.atual') or ''), 'o atual diz "Você está aqui"')
        await pg.screenshot(path=os.path.join(SAIDA, 'rpg_trocar.png'))
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        checar(not await pg.evaluate(ABERTA), 'Esc fecha')

        # 4) pelo menu da conta
        await pg.evaluate("window.__comuAbrir && window.__comuAbrir()"); await pg.wait_for_timeout(400)
        await pg.click('#comu .cm-conta'); await pg.wait_for_timeout(300)
        await pg.click('.cm-conta-painel button:has-text("Trocar de RPG")'); await pg.wait_for_timeout(300)
        checar(await pg.evaluate(ABERTA), 'menu da conta → Trocar de RPG abre a escolha')
        checar(await pg.evaluate("document.querySelector('.cm-conta-painel').hidden"), 'e fecha o menu da conta')
        await pg.click('#sk-rpg .sk-rpg-x'); await pg.wait_for_timeout(200)
        checar(not await pg.evaluate(ABERTA), 'o ✕ fecha')

        # 5) pela entrada da Comunidade
        await pg.reload(); await pg.wait_for_timeout(1500)
        await pg.click('#sk-rpg .sk-rpg-cartao[data-rpg="cpr"]'); await pg.wait_for_timeout(300)
        await pg.click('#comu .cm-esc-topo button:has-text("Trocar de RPG")'); await pg.wait_for_timeout(300)
        checar(await pg.evaluate(ABERTA), 'entrada → Trocar de RPG abre a escolha')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        checar(await pg.evaluate("!!document.activeElement.closest('.cm-esc-topo')"), 'Esc fecha e o foco volta pra quem abriu')
        checar(await pg.evaluate("location.hash") == '#solo=1', 'o endereço continua o mesmo')
        await ctx.close()

        # 6) celular em pé: cartões um embaixo do outro, tudo dentro da largura
        ctx = await b.new_context(primeira_visita=True, viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        await ctx.route('**/*', handler)
        pg = await abrir(ctx)
        await pg.evaluate("abrirEscolhaRpg()"); await pg.wait_for_timeout(300)
        caixas = await pg.evaluate("[...document.querySelectorAll('#sk-rpg .sk-rpg-cartao')].map(c=>{const r=c.getBoundingClientRect();return [r.left,r.top,r.right]})")
        checar(len(caixas) == 1 and caixas[0][0] >= 0, 'celular: o cartão aparece')
        checar(all(c[2] <= 390 for c in caixas), 'celular: nada passa da largura da tela')
        await pg.screenshot(path=os.path.join(SAIDA, 'rpg_celular.png'), full_page=False)
        await ctx.close()

        print('errors', errs)
        if falhas:
            print('FALHOU:', len(falhas), 'checagens')
        await b.close()

asyncio.run(main())
