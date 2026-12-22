"""Navegador que bloqueia o reCAPTCHA (scripts/comunidade/bloqueio.js): sem o sinal do App Check o banco recusa tudo.
Em vez de lista vazia e "sem acesso de mestre", aparece o aviso com Tentar de novo; liberou, a Comunidade volta."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

falhas = []
CFG_SINAL = 'window.FIREBASE_CONFIG={apiKey:"teste",projectId:"x",appCheckSiteKey:"chave"};'
RECAPTCHA = 'window.grecaptcha={enterprise:{ready:(f)=>f()}};'
COMU = "document.querySelector('#comu').innerText.toLowerCase()"
AVISO = "!!document.querySelector('#comu .cm-bloqueio')"


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        erros = []

        async def contexto(recaptcha, inicio):
            """recaptcha['passa']: o script do reCAPTCHA carrega ou é barrado; inicio: o que o banco falso recusa"""
            ctx = await b.new_context(viewport={'width': 1300, 'height': 860})

            async def rota(route):
                url = route.request.url
                if 'google.com/recaptcha' in url and recaptcha['passa']:
                    return await route.fulfill(body=RECAPTCHA, content_type='text/javascript')
                if url.split('?')[0].endswith('/firebase-config.js'):
                    return await route.fulfill(body=CFG_SINAL, content_type='text/javascript')
                return await handler(route)
            await ctx.route('**/*', rota)
            await ctx.add_init_script(inicio)
            return ctx

        async def nova(ctx, u):
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1')
            await pg.wait_for_timeout(1500)
            return pg

        # 1) reCAPTCHA barrado e banco recusando tudo
        rec = {'passa': False}
        ctx = await contexto(rec, "if(!localStorage.getItem('teste-livre'))window.__recusar='.'")
        p1 = await nova(ctx, 'p1')
        t = await p1.evaluate(COMU)
        checar('não carregou' in t and 'nenhuma sessão ainda' not in t, 'a entrada explica no lugar da lista vazia')
        await p1.click('.sk-escolha.player'); await p1.wait_for_timeout(500)
        t = await p1.evaluate(COMU)
        checar(await p1.evaluate(AVISO) and 'recaptcha' in t, 'player vê o aviso')
        checar('código do mestre' not in t, 'player não vê o campo do código, que não ia funcionar')
        gm = await nova(ctx, 'gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(500)
        t = await gm.evaluate(COMU)
        checar(await gm.evaluate(AVISO) and 'ainda não tem acesso' not in t, 'mestre vê o aviso, não "sem acesso"')
        await gm.click('#comu button:has-text("Trocar perfil")'); await gm.wait_for_timeout(400)
        await gm.click('.cm-fichas-op'); await gm.wait_for_timeout(500)
        checar(not await gm.evaluate(AVISO), 'as Fichas abrem normalmente')

        # ainda bloqueado: tentar de novo volta pro mesmo aviso; liberado: volta pra tela do player
        async def tentar():
            await p1.click('#comu .cm-bloqueio button:has-text("Tentar de novo")'); await p1.wait_for_timeout(2500)
        await tentar()
        checar(await p1.evaluate(AVISO), 'tentar de novo ainda bloqueado mostra o aviso outra vez')
        rec['passa'] = True
        await p1.evaluate("localStorage.setItem('teste-livre','1')")
        await tentar()
        t = await p1.evaluate(COMU)
        checar(not await p1.evaluate(AVISO) and 'código do mestre' in t, 'liberado, tentar de novo abre a tela do player')
        await ctx.close()

        # 2) sem o sinal, mas com o banco atendendo: nada de aviso
        ctx = await contexto({'passa': False}, '')
        p2 = await nova(ctx, 'p2')
        await p2.click('.sk-escolha.player'); await p2.wait_for_timeout(500)
        checar(not await p2.evaluate(AVISO), 'se o banco atende, não tem aviso')
        await ctx.close()

        # 3) o script carrega, mas a conferência é barrada e o sinal nunca vem
        ctx = await contexto({'passa': True}, 'window.__sinalTrava=true')
        p3 = await nova(ctx, 'p1')
        await p3.click('.sk-escolha.player'); await p3.wait_for_timeout(500)
        checar(not await p3.evaluate(AVISO), 'esperando o sinal, ainda sem aviso')
        await p3.wait_for_timeout(12500)
        checar(await p3.evaluate(AVISO), 'sinal travado: o aviso aparece depois da espera')
        await ctx.close()

        # 4) só a conferência do acesso de mestre falhou (com o sinal em dia): não diz que a conta não tem acesso
        ctx = await contexto({'passa': True}, "window.__recusar='^chaves/'")
        g4 = await nova(ctx, 'm2')
        await g4.click('.sk-escolha.mestre'); await g4.wait_for_timeout(500)
        t = await g4.evaluate(COMU)
        checar('não deu pra conferir' in t and 'ainda não tem acesso' not in t, 'falha ao conferir o mestre não vira "sem acesso"')
        await ctx.close()

        print('erros', erros)
        checar(not erros, 'sem erro de página')
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

asyncio.run(main())
