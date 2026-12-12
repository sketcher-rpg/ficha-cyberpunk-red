"""Criação rápida na mesa: a conta do responsável pelo site, mestre numa sessão sem criação, manda sozinha a criação
do Cyberpunk pra mesa; o player dessa sessão recebe e não vê o Configurar. Mestre com outra conta não manda nada."""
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


DONO = "window.__cmConta={nome:'Matheus',email:'matheus95533@gmail.com'}"
CRIACAO = "Object.entries(JSON.parse(localStorage.getItem('fakefs'))).filter(([k])=>k.endsWith('/conteudo/criacao')).map(([k,v])=>[k,(v.dados||'').length,(v.dados||'').includes('Jeito de criar')])"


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

        async def sessao(pg, nome):
            await pg.click('.sk-escolha.mestre'); await pg.wait_for_timeout(400)
            await pg.click('button:has-text("Nova sessão")')
            await pg.fill('label:has-text("Nome da campanha") input', nome)
            await pg.select_option('label:has-text("Entrada") select', 'automatica')
            await pg.click('#comu button:has-text("Criar sessão")'); await pg.wait_for_timeout(2500)
            code = await txt(pg, '.cm-codigo.grande span')
            await pg.locator('#comu button').filter(has_text='Abrir sala').first.click(); await pg.wait_for_timeout(1500)
            return code

        # mestre com outra conta: a sessão continua sem criação
        gm = await nova('gm')
        code = await sessao(gm, 'Mesa do dono')
        await gm.evaluate("window.__cmConta={nome:'Gm',email:'gm@x'}")
        await gm.evaluate("window.dispatchEvent(new Event('sk-criacao-mesa'))"); await gm.wait_for_timeout(600)
        checar(await gm.evaluate(CRIACAO) == [], 'mestre com outra conta não manda criação pra mesa')

        # o responsável pelo site: a criação do Cyberpunk vai sozinha pra mesa dele
        await gm.evaluate(DONO)
        await gm.evaluate("window.dispatchEvent(new Event('sk-criacao-mesa'))"); await gm.wait_for_timeout(1200)
        mesa = await gm.evaluate(CRIACAO)
        checar(len(mesa) == 1 and mesa[0][2], f'a criação do Cyberpunk vai pra mesa do dono: {mesa}')
        await gm.evaluate("window.dispatchEvent(new Event('sk-criacao-mesa'))"); await gm.wait_for_timeout(600)
        checar(len(await gm.evaluate(CRIACAO)) == 1, 'manda uma vez só')

        # o player da sessão recebe a criação da mesa
        p1 = await nova('p1')
        await p1.click('.sk-escolha.player')
        await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(500)
        await p1.click('#btn-menu'); await p1.wait_for_timeout(250)
        await p1.click('#btn-criar'); await p1.wait_for_timeout(300)
        nav = await p1.evaluate("[...document.querySelectorAll('.sk-cria-passos span')].map(s=>s.textContent)")
        conf = await p1.evaluate("document.querySelector('.sk-cria-topo-bts .sk-cria-tabs').hidden")
        checar(nav == ['Papel', 'Lifepath', 'Pronto'] and conf, f'o player da sessão usa a criação da mesa e não vê o Configurar: {nav} {conf}')
        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    print('\ntudo certo' if not falhas else f'\n{len(falhas)} falha(s)')
    sys.exit(1 if falhas else 0)


asyncio.run(main())
