"""Entrar num RPG (Começar, na tela inicial) cai sempre na entrada das sessões (Entrar como, Fichas, Continuar e Suas
sessões), de onde quer que a pessoa tenha aberto a tela: perfil Player ou Mestre, ficha, Anotações, sala, ficha aberta pelo
mestre. Nada se perde: a sessão e a ficha do player continuam ligadas por baixo, e "Voltar pra sala" volta. Esc e o voltar,
sem escolher, continuam onde a pessoa estava. Depois do login também é a entrada, não direto em Player ou Mestre."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

falhas = []


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)
    if not cond:
        falhas.append(msg)


LUGAR = "__voltar.lugar()"
ENTRADA = ("(()=>{const v=(s)=>[...document.querySelectorAll('#comu '+s)].some(e=>e.getClientRects().length);"
           "return __voltar.lugar()==='entrada'&&v('.sk-escolha.mestre')&&v('.sk-escolha.player')&&v('.cm-fichas-op')&&!v('.cm-in-codigo')&&!v('.cm-tabs')})()")
ULTIMA = "(document.querySelector('#comu .sk-escolha em')||{closest:()=>null}).closest('.sk-escolha')?.classList.contains('%s')"


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        errs = []
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}); await ctx.route('**/*', handler)

        async def nova(u, c=ctx, extra='&login=1'):
            pg = await c.new_page()
            pg.on('pageerror', lambda e: errs.append(u + ' ' + str(e)))
            await pg.goto(f'https://ficha.test/index.html#u={u}{extra}'); await pg.wait_for_timeout(1500)
            return pg

        async def entrar_no_rpg(pg):
            await pg.evaluate("abrirEscolhaRpg()"); await pg.wait_for_timeout(300)
            await pg.click('#sk-rpg .ini-comecar'); await pg.wait_for_timeout(500)

        # 1) o mestre: do perfil Mestre, da sala, de uma ficha aberta e das Anotações
        gm = await nova('gm')
        checar(await gm.evaluate(ENTRADA), 'abrindo, a entrada das sessões')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await entrar_no_rpg(gm)
        checar(await gm.evaluate(ENTRADA), f'do perfil Mestre, Começar cai na entrada ({await gm.evaluate(LUGAR)})')
        checar(await gm.evaluate(ULTIMA % 'mestre'), 'e o Mestre aparece como "última vez"')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        checar(await gm.evaluate(LUGAR) == 'lobby:mestre', 'tocar em Mestre abre o Mestre')
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa da entrada')
        await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1200)
        sid = await gm.evaluate("__comuEstado.sess.id")
        await entrar_no_rpg(gm)
        checar(await gm.evaluate(ENTRADA), f'da sala, Começar cai na entrada ({await gm.evaluate(LUGAR)})')
        lado = await txt(gm, '#comu .cm-lado-sessoes') or ''
        checar('Mesa da entrada' in lado, f'com a sessão em Suas sessões: {lado}')
        checar(await gm.evaluate("(__comuEstado.sess||{}).id") == sid and await gm.locator('#comu .cm-volta').is_visible(), 'a sessão continua ligada, com o Voltar pra sala')
        await gm.click('#comu .cm-volta button:has-text("Voltar pra sala")'); await gm.wait_for_timeout(500)
        checar((await gm.evaluate(LUGAR)).startswith('sala:'), 'Voltar pra sala volta')

        # 2) o player: do perfil Player e da ficha, no meio da sessão
        p1 = await nova('p1')
        await p1.click('.sk-escolha.player'); await p1.wait_for_timeout(400)
        await p1.evaluate("abrirEscolhaRpg()"); await p1.wait_for_timeout(300)
        await p1.keyboard.press('Escape'); await p1.wait_for_timeout(300)
        checar(await p1.evaluate(LUGAR) == 'lobby:player', 'Esc na tela inicial, sem escolher, continua no Player')
        await entrar_no_rpg(p1)
        checar(await p1.evaluate(ENTRADA), f'do perfil Player, Começar cai na entrada ({await p1.evaluate(LUGAR)})')
        await p1.click('.sk-escolha.player'); await p1.wait_for_timeout(300)
        await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        checar(await p1.evaluate(LUGAR) == 'pag:0', 'entrar numa sessão continua levando o player pra ficha')
        await p1.fill('[data-f="NOME"]', 'Kira Volt')
        await entrar_no_rpg(p1)  # logo depois de digitar: o que faltava salvar não se perde
        checar(await p1.evaluate(ENTRADA), f'da ficha, Começar cai na entrada ({await p1.evaluate(LUGAR)})')
        await p1.wait_for_timeout(2500)
        nome = f"((__FAKE.store['sessoes/{sid}/fichas/p1']||{{}}).dados||{{}}).NOME"
        checar(await gm.evaluate(nome) == 'Kira Volt', f'e a ficha chega no mestre: {await gm.evaluate(nome)}')
        # o mestre muda a ficha com o player na entrada: a mudança chega (o papel de player continua por baixo)
        await gm.bring_to_front()
        await gm.evaluate(f"""(async()=>{{const db=await claude.use('db'),r=db.doc('sessoes/{sid}/fichas/p1'),d=(await r.get()).data();
            await r.set({{...d,dados:{{...d.dados,NOME:'Kira do Mestre'}},por:'gm',ts:Date.now()}})}})()"""); await gm.wait_for_timeout(500)
        await p1.bring_to_front(); await p1.wait_for_timeout(1500)
        checar(await p1.evaluate("document.querySelector('[data-f=\"NOME\"]').value") == 'Kira do Mestre', 'na entrada, a ficha do player continua recebendo o que o mestre muda')
        await p1.go_back(); await p1.wait_for_timeout(500)
        checar(await p1.evaluate(LUGAR) == 'inicio', f'o voltar desfaz: tela inicial ({await p1.evaluate(LUGAR)})')
        await p1.go_back(); await p1.wait_for_timeout(500)
        checar(await p1.evaluate(LUGAR) == 'pag:0', f'e depois a ficha de onde saiu ({await p1.evaluate(LUGAR)})')
        await p1.evaluate("showPage(3)"); await p1.wait_for_timeout(300)
        await entrar_no_rpg(p1)
        checar(await p1.evaluate(ENTRADA), 'das Anotações, também')
        await p1.click('#comu .cm-continuar'); await p1.wait_for_timeout(600)
        checar((await p1.evaluate(LUGAR)).startswith('sala:'), 'Continuar volta pra sessão')

        # 3) o mestre com a ficha do player aberta: ela fecha e a dele não se mistura
        await gm.bring_to_front(); await gm.evaluate("__comuEstado.ferrVer='fichas';__comuAbrir('ferramentas')"); await gm.wait_for_timeout(700)
        await gm.dblclick('[data-ficha="player:p1"] .cm-fb-corpo'); await gm.wait_for_timeout(1200)
        checar(await gm.evaluate("!!window.__fichaRemota"), 'mestre com a ficha do player aberta')
        await entrar_no_rpg(gm)
        checar(await gm.evaluate(ENTRADA) and not await gm.evaluate("!!window.__fichaRemota"), 'Começar cai na entrada e fecha a ficha do player')
        # escolher o outro papel com a sala aberta: sai dela, como no menu da conta
        await gm.click('.sk-escolha.player'); await gm.wait_for_timeout(600)
        checar(await gm.evaluate(LUGAR) == 'lobby:player' and await gm.evaluate("!__comuEstado.sess"), 'Player com a sala de mestre aberta: sai da sala e abre o Player')

        # 4) recarregar no meio da sessão: a entrada, com o Continuar
        await p1.bring_to_front(); await p1.reload(); await p1.wait_for_timeout(2000)
        checar(await p1.evaluate(ENTRADA) and await p1.locator('#comu .cm-continuar').is_visible(), 'recarregando no meio da sessão: a entrada com o Continuar')
        await p1.click('#comu .cm-continuar'); await p1.wait_for_timeout(1500)
        checar(await p1.evaluate("(__comuEstado.sess||{}).id") == sid, 'e o Continuar entra na sessão')
        await ctx.close()

        # 5) depois do login, a entrada (e não direto no perfil de antes)
        for papel in ('player', 'mestre'):
            ctx = await b.new_context(viewport={'width': 1400, 'height': 900}); await ctx.route('**/*', handler)
            pg = await nova('gm' if papel == 'mestre' else 'p1', ctx, '&solo=1')  # solo: o Firebase falso só chega no login e trocaria o nome das chaves no meio
            await pg.click(f'.sk-escolha.{papel}'); await pg.wait_for_timeout(400)
            await pg.click('#comu button:has-text("Entrar com Google")'); await pg.wait_for_timeout(2500)
            checar(await pg.evaluate("!!__comuEstado.me") and await pg.evaluate(ENTRADA), f'login pelo {papel}: volta na entrada ({await pg.evaluate(LUGAR)})')
            checar(await pg.evaluate(ULTIMA % papel), f'com o {papel} como "última vez"')
            await ctx.close()

        # 6) no celular
        ctx = await b.new_context(viewport={'width': 393, 'height': 852}, is_mobile=True, has_touch=True); await ctx.route('**/*', handler)
        m = await nova('p1', ctx)
        await m.tap('.sk-escolha.player'); await m.wait_for_timeout(400)
        await entrar_no_rpg(m)
        checar(await m.evaluate(ENTRADA), f'no celular, Começar também cai na entrada ({await m.evaluate(LUGAR)})')
        await ctx.close()

        print('errors', errs)
        if falhas:
            print('FALHOU:', len(falhas), 'checagens')
        await b.close()

asyncio.run(main())
