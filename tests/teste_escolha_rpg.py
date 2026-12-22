"""Tela inicial (o portal do Sketcher). É a primeira tela toda vez que o site abre, mesmo com um RPG só: tocar num card
marca o sistema e "Começar" (ou "Bora jogar?") entra; os Termos (se faltar aceitar) vêm antes de tudo, e depois do RPG vem a entrada da Comunidade.
Só não pergunta no meio de um caminho (recarga pedida pelo site, link de convite). Continua pelo "Trocar de RPG" (menu ☰,
menu da conta e entrada). D&D e Ordem Paranormal aparecem como no desenho e avisam que ainda não chegaram. A composição
troca entre computador, tablet e celular e aumenta ou diminui pra caber; a engrenagem abre as configurações."""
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
DICA = "document.querySelector('#sk-rpg .ini-dica-txt').textContent"
MARCADO = "(document.querySelector('#sk-rpg .ini-card.on')||{dataset:{}}).dataset.rpg||null"


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        errs = []

        async def abrir(ctx, endereco=URL):
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(endereco); await pg.wait_for_timeout(1500)
            return pg

        # 1) primeira visita: os Termos vêm primeiro, por cima da tela inicial; aceitos, fica a tela inicial
        ctx = await b.new_context(primeira_visita=True, termos=False, viewport={'width': 1280, 'height': 800}); await ctx.route('**/*', handler)
        pg = await abrir(ctx)
        checar(await pg.evaluate(ABERTA) and await pg.evaluate(NO_TOPO), 'primeira visita abre a tela inicial por cima de tudo')
        checar(await pg.locator('#sk-termos').is_visible(), 'os Termos são a primeira coisa, por cima da tela inicial')
        await pg.check('#sk-termos-ok'); await pg.click('.sk-termos-ir'); await pg.wait_for_timeout(400)
        checar(await pg.evaluate("!document.getElementById('sk-termos')") and await pg.evaluate(ABERTA), 'aceitos, fica a tela inicial')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        checar(await pg.evaluate(ABERTA), 'e o Esc não fecha')
        cards = await pg.evaluate("[...document.querySelectorAll('#sk-rpg .ini-card')].map(c=>(c.dataset.rpg||'breve')+':'+c.querySelector('.ini-card-nome').textContent)")
        checar(cards == ['cpr:Cyberpunk RED', 'dnd:Dungeons & Dragons', 'op:Ordem Paranormal', 'breve:Em breve'], f'os quatro cards do desenho: {cards}')
        checar(await pg.evaluate("[...document.querySelectorAll('#sk-rpg button.ini-card')].every(c=>c.querySelector('.ini-card-ic svg path'))"), 'os ícones dos sistemas são vetor (SVG)')
        checar(await pg.evaluate(MARCADO) is None and 'Escolha um sistema' in await pg.evaluate(DICA), 'primeira vez de todas: nada marcado, a dica pede pra escolher')
        checar(await pg.evaluate("document.querySelector('#sk-rpg .ini-comecar').getAttribute('aria-disabled')") == 'true', 'Começar fica apagado sem sistema')
        await pg.click('#sk-rpg .ini-comecar', force=True); await pg.wait_for_timeout(300)
        checar(await pg.evaluate(ABERTA) and await pg.evaluate("document.querySelector('#sk-rpg .ini-dica').classList.contains('pisca')"), 'Começar sem sistema não sai da tela e chama atenção pra dica')
        await pg.click('#sk-rpg .ini-card[data-rpg=dnd]'); await pg.wait_for_timeout(200)
        checar(await pg.evaluate(MARCADO) == 'dnd' and 'em breve' in await pg.evaluate(DICA), 'D&D marca e avisa que está chegando')
        checar(await pg.evaluate("document.querySelector('#sk-rpg .ini-comecar').getAttribute('aria-disabled')") == 'true', 'e o Começar continua apagado')
        await pg.click('#sk-rpg .ini-comecar', force=True); await pg.wait_for_timeout(300)
        checar(await pg.evaluate(ABERTA), 'Começar com D&D não entra')
        await pg.click('#sk-rpg .ini-card[data-rpg=cpr]'); await pg.wait_for_timeout(200)
        checar(await pg.evaluate("document.querySelector('#sk-rpg .ini-card[data-rpg=cpr]').getAttribute('aria-pressed')") == 'true'
               and await pg.evaluate("document.querySelector('#sk-rpg .ini-card[data-rpg=dnd]').getAttribute('aria-pressed')") == 'false', 'só um card marcado por vez')
        checar(await pg.evaluate("!document.querySelector('#sk-rpg .ini-comecar').hasAttribute('aria-disabled')"), 'com o Cyberpunk RED, Começar acende')
        await pg.screenshot(path=os.path.join(SAIDA, 'rpg_primeira.png'))
        await pg.evaluate("document.querySelector('#sk-rpg .ini-bora').focus()")
        await pg.keyboard.press('Tab'); await pg.keyboard.press('Tab')
        checar(await pg.evaluate("!!document.activeElement.closest('#sk-rpg')"), 'Tab continua dentro da tela')
        # entrar no RPG aberto só fecha, sem recarregar; aí vem a entrada (Mestre / Player)
        await pg.evaluate("window.__semRecarga = 1")
        await pg.click('#sk-rpg .ini-comecar'); await pg.wait_for_timeout(400)
        checar(not await pg.evaluate(ABERTA), 'Começar fecha a tela')
        checar(await pg.evaluate("window.__semRecarga === 1"), 'e não recarrega a página')
        checar(await pg.evaluate("localStorage.getItem('sk-sistema')") == 'cpr', 'o Cyberpunk RED fica anotado')
        checar(not await pg.evaluate("!!document.getElementById('sk-termos')"), 'os Termos já aceitos não voltam')
        checar(await pg.locator('#comu .sk-escolha.mestre').is_visible(), 'e depois a entrada das sessões (Mestre / Player)')
        # abrindo de novo: a tela inicial vem primeiro, já com o RPG de antes marcado (é só tocar em Começar)
        await pg.reload(); await pg.wait_for_timeout(1500)
        checar(await pg.evaluate(ABERTA) and not await pg.evaluate("!!document.getElementById('sk-termos')"), 'abrindo de novo, a tela inicial vem primeiro (sem os Termos já aceitos)')
        checar(await pg.evaluate(MARCADO) == 'cpr', 'com o Cyberpunk RED já marcado')
        checar(await pg.evaluate("document.activeElement.matches('#sk-rpg .ini-comecar')"), 'e o foco no Começar (Enter entra)')
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(400)
        checar(not await pg.evaluate(ABERTA) and await pg.locator('#comu .sk-escolha.mestre').is_visible(), 'Enter entra e vai pra entrada das sessões')
        await pg.reload(); await pg.wait_for_timeout(1500)
        await pg.click('#sk-rpg .ini-bora'); await pg.wait_for_timeout(400)
        checar(not await pg.evaluate(ABERTA), '"Bora jogar?" também entra')
        # no meio de um caminho não pergunta: recarga pedida pelo site (troca de RPG) e link de convite (#rpg=)
        await pg.evaluate("sessionStorage.setItem('sk-pular-rpg', '1')"); await pg.reload(); await pg.wait_for_timeout(1500)
        checar(not await pg.evaluate(ABERTA), 'recarga pedida pelo site (troca de RPG) não pergunta de novo')
        await pg.reload(); await pg.wait_for_timeout(1500)
        checar(await pg.evaluate(ABERTA), 'e vale uma vez só')
        await pg.goto('https://ficha.test/index.html#solo=1&rpg=cpr'); await pg.reload(); await pg.wait_for_timeout(1500)
        checar(not await pg.evaluate(ABERTA), 'link de convite (#rpg=) vai direto')
        await pg.goto(URL); await pg.reload(); await pg.wait_for_timeout(1500)
        await comecar(pg); await pg.wait_for_timeout(300)

        # 2) o RPG aberto na tela
        checar(await pg.evaluate("document.title") == 'Sketcher · Cyberpunk RED', 'título da aba com o RPG')
        checar(await txt(pg, '#comu .sk-esc-logo') == 'SketcherCyberpunk RED', 'entrada mostra Sketcher e o RPG')

        # 3) "Trocar de RPG" pelo menu ☰: o atual marcado, Esc fecha e devolve o foco
        await pg.evaluate("document.querySelector('#comu .sk-escolha.player').click()"); await pg.wait_for_timeout(500)
        await pg.evaluate("openMenu(true)"); await pg.wait_for_timeout(300)
        checar(await txt(pg, '#btn-rpg-nome') == 'Cyberpunk RED', 'menu ☰ mostra o RPG aberto')
        await pg.focus('#btn-rpg'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        checar(await pg.evaluate(ABERTA), 'menu ☰ → Trocar de RPG abre a tela inicial')
        checar(not await pg.evaluate("document.getElementById('menu').classList.contains('open')"), 'e fecha o menu ☰')
        checar(await pg.evaluate(MARCADO) == 'cpr' and 'já está no Cyberpunk RED' in await pg.evaluate(DICA), 'o RPG aberto vem marcado ("Você já está no…")')
        await pg.screenshot(path=os.path.join(SAIDA, 'rpg_trocar.png'))
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        checar(not await pg.evaluate(ABERTA), 'Esc fecha')

        # 4) pelo menu da conta
        await pg.evaluate("window.__comuAbrir && window.__comuAbrir()"); await pg.wait_for_timeout(400)
        await pg.click('#comu .cm-conta'); await pg.wait_for_timeout(300)
        await pg.click('.cm-conta-painel button:has-text("Trocar de RPG")'); await pg.wait_for_timeout(300)
        checar(await pg.evaluate(ABERTA), 'menu da conta → Trocar de RPG abre a tela inicial')
        checar(await pg.evaluate("document.querySelector('.cm-conta-painel').hidden"), 'e fecha o menu da conta')
        await pg.click('#sk-rpg .ini-comecar'); await pg.wait_for_timeout(300)
        checar(not await pg.evaluate(ABERTA), 'Começar no RPG aberto só fecha')

        # 5) pela entrada da Comunidade
        await pg.reload(); await pg.wait_for_timeout(1500)
        await comecar(pg); await pg.wait_for_timeout(300)
        await pg.click('#comu .cm-esc-topo button:has-text("Trocar de RPG")'); await pg.wait_for_timeout(300)
        checar(await pg.evaluate(ABERTA), 'entrada → Trocar de RPG abre a tela inicial')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        checar(await pg.evaluate("!!document.activeElement.closest('.cm-esc-topo')"), 'Esc fecha e o foco volta pra quem abriu')
        checar(await pg.evaluate("location.hash") == '#solo=1', 'o endereço continua o mesmo')

        # 6) engrenagem: configurações com os efeitos e a conta; Esc fecha só ela
        await pg.evaluate("abrirEscolhaRpg()"); await pg.wait_for_timeout(300)
        await pg.click('#sk-rpg .ini-engrenagem'); await pg.wait_for_timeout(200)
        checar(await pg.locator('#ini-config').is_visible() and await pg.evaluate("document.querySelector('#sk-rpg .ini-engrenagem').getAttribute('aria-expanded')") == 'true', 'engrenagem abre as configurações')
        checar('visitante' in (await txt(pg, '#ini-config') or ''), 'sem conta: "navegando como visitante"')
        liga = await pg.evaluate("document.getElementById('sk-rpg').classList.contains('efeitos')")
        await pg.click('#ini-config .ini-efeitos'); await pg.wait_for_timeout(150)
        checar(await pg.evaluate("document.getElementById('sk-rpg').classList.contains('efeitos')") != liga
               and await pg.evaluate("localStorage.getItem('sk-inicio-efeitos')") == ('0' if liga else '1'), 'efeitos arcanos liga e desliga e fica guardado')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        checar(not await pg.locator('#ini-config').is_visible() and await pg.evaluate(ABERTA), 'Esc fecha as configurações e a tela continua')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        await ctx.close()

        # 7) composição: computador, tablet e celular (cada um no tamanho do desenho), e o zoom pra caber
        for nome, vp, modo, z in [('pc', {'width': 1440, 'height': 924}, 'pc', 1), ('grande', {'width': 1920, 'height': 1080}, 'pc', 1080 / 924),
                                  ('tablet', {'width': 820, 'height': 1180}, 'tab', 1), ('celular', {'width': 390, 'height': 844}, 'cel', 1),
                                  ('celular pequeno', {'width': 360, 'height': 740}, 'cel', 360 / 390)]:
            ctx = await b.new_context(primeira_visita=True, viewport=vp); await ctx.route('**/*', handler)
            pg = await abrir(ctx)
            m = await pg.evaluate("document.getElementById('sk-rpg').dataset.modo")
            zz = float(await pg.evaluate("getComputedStyle(document.getElementById('sk-rpg')).getPropertyValue('--ini-z')"))
            fora = await pg.evaluate("[...document.querySelectorAll('#sk-rpg .ini-card,#sk-rpg .ini-conta,#sk-rpg .ini-comecar')].filter(e=>{const r=e.getBoundingClientRect();return r.left<0||r.right>innerWidth+0.5}).length")
            checar(m == modo and abs(zz - z) < 0.002 and fora == 0, f'{nome}: modo {m}, zoom {zz:.3f}, nada pra fora da tela')
            if nome == 'celular':
                await pg.screenshot(path=os.path.join(SAIDA, 'rpg_celular.png'))
                checar(await pg.evaluate("document.getElementById('sk-rpg').scrollHeight > innerHeight"), 'celular: a tela rola até o fim do desenho')
            await ctx.close()

        print('errors', errs)
        checar(not errs, 'sem erro de JavaScript')
        if falhas:
            print('FALHOU:', len(falhas), 'checagens')
        await b.close()

asyncio.run(main())
