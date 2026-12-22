"""Ignorar metade da armadura (livro: arma branca e artes marciais; metade do PB arredondada pra cima) e o dano final
no aviso do player. Corpo e cabeça, PB ímpar, aceitar e contestar, e os ataques sem o campo novo."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
sys.argv = ['x', 'ok']

V = lambda k: f"(document.querySelector('[data-f=\"{k}\"]')||{{}}).value"
FICHA = {'NOME': 'Kira', 'PONTOS DE VIDA': '40', 'ARMADURA 1': 'Jaqueta blindada', 'PB 1': '11', 'ARMADURA 2': 'Capacete', 'PB 2': '7'}
CONTA = "document.querySelector('.cm-modal .cm-dn').getAttribute('aria-label')"
MARCADA = "[...document.querySelectorAll('.cm-dano-ign button')].filter(e=>e.getAttribute('aria-pressed')==='true').map(e=>e.textContent)"
AVISO = ("(()=>{const m=document.querySelector('.cm-modal-ataque');if(!m)return null;const b=[...m.querySelectorAll('.cm-at-dano b')].map(e=>e.textContent);"
         "return {rolado:b[0],final:b[1],conta:m.querySelector('.cm-dn').getAttribute('aria-label')}})()")
ULTIMO = "(()=>{const l=Object.keys(__FAKE.store).filter(k=>/\\/ataques\\//.test(k)).map(k=>__FAKE.store[k]).sort((a,b)=>b.ts-a.ts);return l[0]})()"


def confere(nome, veio, esperado):
    print(('ok  ' if veio == esperado else 'FALHOU: ') + nome, veio if veio == esperado else f'veio {veio!r}, esperava {esperado!r}')


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}); await ctx.route('**/*', handler)
        errs = []

        async def nova(u):
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(u + str(e)))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_timeout(1300); return pg
        gm = await nova('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Meia armadura'); await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2000)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator('#comu button').filter(has_text='sala').first.click(); await gm.wait_for_timeout(1200)
        p1 = await nova('p1'); await p1.click('.sk-escolha.player'); await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate('showPage(0)'); await p1.wait_for_timeout(300)
        for k, v in FICHA.items(): await p1.fill(f'[data-f="{k}"]', v)
        await p1.wait_for_timeout(2500)
        await gm.evaluate("__comuEstado.ferrVer='combate'; __comuAbrir('ferramentas')"); await gm.wait_for_timeout(800)

        async def ficha(): return [await p1.evaluate(V(k)) for k in ('PONTOS DE VIDA', 'PB 1', 'PB 2')]

        async def abrir(dano, cabeca=False):
            await gm.click('.cm-cb-acoes button:has-text("Atacar")'); await gm.wait_for_timeout(400)
            await gm.locator('.cm-mira-alvo').first.click(); await gm.wait_for_timeout(400)
            await gm.fill('.cm-modal .cm-dano-in', str(dano))
            if cabeca: await gm.click('.cm-seg-b:has-text("Cabeça")')
            await gm.wait_for_timeout(150)

        async def atacar():
            await gm.click('.cm-modal button:has-text("Atacar")'); await gm.wait_for_timeout(1500)
        metade = '.cm-dano-ign button:has-text("Ignorar metade")'
        toda = '.cm-dano-ign button:has-text("Ignorar toda")'

        # 1) corpo, PB 11 (ímpar): a metade é 6; uma opção por vez; o player aceita
        await abrir(13)
        confere('sem marcar nada', await gm.evaluate(CONTA), 'Kira: 13 − PB 11 (Jaqueta blindada) = 2 → −2 PV (40 → 38) · PB 11 → 10')
        await gm.click(toda); await gm.click(metade); await gm.wait_for_timeout(150)
        confere('só a metade marcada', await gm.evaluate(MARCADA), ['Ignorar metade'])
        confere('a armadura volta pra escolha', await gm.locator('.cm-dano-arms select').count(), 1)
        conta = '13 − 6 (metade do PB 11, Jaqueta blindada) = 7 → −7 PV (40 → 33) · PB 11 → 10'
        confere('conta do mestre', await gm.evaluate(CONTA), 'Kira: ' + conta)
        await gm.click(toda); await gm.wait_for_timeout(150)
        confere('só a toda marcada', await gm.evaluate(MARCADA), ['Ignorar toda'])
        confere('ignorar toda', await gm.evaluate(CONTA), 'Kira: 13 de dano → −13 PV (40 → 27)')
        await gm.click(metade); await gm.wait_for_timeout(150)
        await gm.screenshot(path='tests/saida/meia_mestre.png')
        await atacar()
        confere('vai no ataque', await gm.evaluate(f'(({ULTIMO})||{{}}).meia'), True)
        confere('aviso do player', await p1.evaluate(AVISO), {'rolado': '13', 'final': '7', 'conta': conta})
        await p1.screenshot(path='tests/saida/meia_player.png')
        await p1.click('.cm-modal-ataque button.cm-pri:has-text("Aceitar")'); await p1.wait_for_timeout(2500)
        confere('aceitou: PV e PB', await ficha(), ['33', '10', '7'])

        # 2) cabeça, PB 7 (ímpar): a metade é 4 e o que passa dobra; o player contesta e não consegue
        await abrir(10, cabeca=True); await gm.click(metade); await atacar()
        conta = '10 − 4 (metade do PB 7, Capacete) = 6 · ×2 na cabeça → −12 PV (33 → 21) · PB 7 → 6'
        confere('cabeça: aviso do player', await p1.evaluate(AVISO), {'rolado': '10', 'final': '12', 'conta': conta})
        await p1.click('.cm-modal-ataque button:has-text("Não aceitar")'); await p1.wait_for_timeout(1500)
        confere('contestado: conta do mestre', await gm.evaluate("document.querySelector('.cm-modal-fixo .cm-formula').innerText"), conta)
        await gm.click('.cm-modal-fixo button:has-text("Não conseguiu")'); await gm.wait_for_timeout(2500)
        confere('não conseguiu: PV e PB', await ficha(), ['21', '10', '6'])

        # 3) o dano igual à metade não passa e não gasta a armadura
        await abrir(5); await gm.click(metade); await atacar()
        confere('não passou: aviso', (await p1.evaluate(AVISO) or {}).get('final'), '0')
        await p1.click('.cm-modal-ataque button.cm-pri:has-text("Aceitar")'); await p1.wait_for_timeout(2000)
        confere('não passou: PV e PB', await ficha(), ['21', '10', '6'])

        # 4) contestou e conseguiu: nada muda
        await abrir(20); await gm.click(metade); await atacar()
        await p1.click('.cm-modal-ataque button:has-text("Não aceitar")'); await p1.wait_for_timeout(1500)
        await gm.click('.cm-modal-fixo button:has-text("Conseguiu")'); await gm.wait_for_timeout(2000)
        confere('conseguiu: PV e PB', await ficha(), ['21', '10', '6'])

        # 5) sem marcar a metade, o ataque sai como antes, sem o campo novo, e vale a armadura inteira
        await abrir(13); await atacar()
        confere('sem o campo', await gm.evaluate(f"'meia' in ({ULTIMO})"), False)
        confere('armadura inteira: aviso', await p1.evaluate(AVISO), {'rolado': '13', 'final': '3', 'conta': '13 − PB 10 (Jaqueta blindada) = 3 → −3 PV (21 → 18) · PB 10 → 9'})
        await p1.click('.cm-modal-ataque button.cm-pri:has-text("Aceitar")'); await p1.wait_for_timeout(2000)
        confere('armadura inteira: PV e PB', await ficha(), ['18', '9', '6'])

        print('neg', await neg(gm), await neg(p1))
        print('errors', errs)
        await b.close()
asyncio.run(main())
