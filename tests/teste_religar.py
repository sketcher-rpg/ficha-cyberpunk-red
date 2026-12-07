"""Ouvinte recusado volta sozinho (sub() em scripts/comunidade/assinaturas.js): quando o servidor recusa uma
coleção (ex.: regras antigas publicadas, que ainda não conhecem o chat), o Firebase encerra o ouvinte; o site
liga de novo depois de um tempo e as mensagens aparecem sem recarregar. Saindo da sala, para de tentar."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)


CHAT = "[...document.querySelectorAll('#comu .cm-chat-mesa .cm-cmsg')].map(m=>m.innerText.replace(/\\s+/g,' ').trim())"
NEG_CHAT = "__FAKE.negados.filter(x => x.includes('/chat/')).length"


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 860})
        await ctx.route('**/*', handler)
        erros = []

        async def nova(u):
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1')
            await pg.wait_for_timeout(1300)
            return pg

        gm = await nova('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa religar')
        await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.check('label:has-text("cidade de exemplo") input')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1500)

        # o player entra com o chat recusado pelo servidor
        p1 = await nova('p1')
        await p1.evaluate("__FAKE.bloquear = ['chat']")
        await p1.click('.sk-escolha.player')
        await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate("__comuAbrir('chat')"); await p1.wait_for_timeout(600)
        checar(await p1.evaluate(CHAT) == [] and await p1.evaluate(NEG_CHAT) >= 1, 'com o chat recusado, nada aparece')

        # as regras certas entram no ar: sem recarregar, o chat volta sozinho
        await p1.evaluate("__FAKE.bloquear = []")
        await p1.wait_for_timeout(6500)
        m = await p1.evaluate(CHAT)
        checar(len(m) == 1 and 'Porto Sombrio' in m[0], f'o chat volta sozinho e mostra a mensagem do mestre: {m}')
        await gm.evaluate("__comuAbrir('chat')"); await gm.wait_for_timeout(300)
        await gm.fill('#comu .cm-chat-in', 'Chegou?')
        await gm.click('#comu .cm-chat-envio button'); await gm.wait_for_timeout(900)
        m = await p1.evaluate(CHAT)
        checar(any('Chegou?' in x for x in m), f'mensagem nova chega no player depois de religar: {m}')

        # recusado de novo e a pessoa sai da sala: não fica tentando religar
        n0 = await p1.evaluate(NEG_CHAT)
        await p1.evaluate("__FAKE.bloquear = ['chat']")
        await gm.fill('#comu .cm-chat-in', 'Tchau')
        await gm.click('#comu .cm-chat-envio button'); await gm.wait_for_timeout(600)
        antes = await p1.evaluate(NEG_CHAT)
        checar(antes > n0, 'o chat foi recusado de novo')
        await p1.click('#comu .cm-bar .cm-conta')
        await p1.click('#cm-conta-painel button:has-text("Sair da sala")'); await p1.wait_for_timeout(300)
        checar(not await p1.evaluate("!!__comuEstado.sess"), 'saiu da sala')
        await p1.wait_for_timeout(7000)
        depois = await p1.evaluate(NEG_CHAT)
        checar(depois == antes, f'fora da sala não tenta religar o chat ({antes} → {depois} recusas)')

        print('erros', erros)
        checar(not erros, 'sem erro de página')
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

asyncio.run(main())
