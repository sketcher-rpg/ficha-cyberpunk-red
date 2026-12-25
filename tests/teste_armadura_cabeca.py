"""A marca de armadura de cabeça (o ícone ao lado do PB): vem com o palpite do nome, um toque corrige, a marca vale sobre
o palpite no Dano, na ficha rápida e no Combate, fica guardada, e ficha sem marca continua como antes."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
sys.argv = ['x', 'ok']

# a 1ª é "de corpo" pelo nome, mas a pessoa usa na cabeça; a 2ª é o contrário
FICHA = {'NOME': 'Kira', 'PONTOS DE VIDA': '40', 'ARMADURA 1': 'Kevlar', 'PB 1': '7', 'ARMADURA 2': 'Traje com capacete', 'PB 2': '11'}
ICONES = "[...document.querySelectorAll('.arm-cab')].map(b=>b.hidden?null:b.getAttribute('aria-pressed')==='true')"
GUARDADO = "(()=>{const d=lerSalvo()||{};return [1,2,3,4].map(n=>d['LOCAL ARMADURA '+n]||'')})()"
NA_SESSAO = "(()=>{const d=__comuEstado.d.fichas.find(f=>f.id==='p1').dados;return [1,2].map(n=>d['LOCAL ARMADURA '+n]||'')})()"
RAPIDA = "(()=>{const r=SISTEMAS.cpr.fichaRapida.resumo(__comuEstado.d.fichas.find(f=>f.id==='p1').dados).caixas;return [r[0][1]??null,r[1][1]??null]})()"
ESCOLHA = "[...document.querySelectorAll('.cm-dano-arms select')].map(s=>s.selectedOptions[0].textContent)"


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
        await gm.fill('label:has-text("Nome da campanha") input', 'Cabeça'); await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2000)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator('#comu button').filter(has_text='sala').first.click(); await gm.wait_for_timeout(1200)
        p1 = await nova('p1'); await p1.click('.sk-escolha.player'); await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate('showPage(0)'); await p1.wait_for_timeout(300)
        confere('linha vazia não tem ícone', await p1.evaluate(ICONES), [None] * 4)
        for k, v in FICHA.items(): await p1.fill(f'[data-f="{k}"]', v)
        await p1.wait_for_timeout(2500)
        await gm.evaluate("__comuEstado.ferrVer='combate'; __comuAbrir('ferramentas')"); await gm.wait_for_timeout(800)

        async def escolhas():
            """a armadura que a janela Dano propõe, no corpo e na cabeça"""
            await gm.click('.cm-cb-acoes button:has-text("Atacar")'); await gm.wait_for_timeout(400)
            await gm.locator('.cm-mira-alvo').first.click(); await gm.wait_for_timeout(400)
            corpo = await gm.evaluate(ESCOLHA)
            await gm.click('.cm-seg-b:has-text("Cabeça")'); await gm.wait_for_timeout(200)
            cab = await gm.evaluate(ESCOLHA)
            await gm.fill('.cm-modal .cm-dano-in', '10'); await gm.wait_for_timeout(150)
            conta = await gm.evaluate("document.querySelector('.cm-modal .cm-dn').getAttribute('aria-label')")
            await gm.click('.cm-modal button:has-text("Cancelar")'); await gm.wait_for_timeout(300)
            return corpo + cab, conta
        icone = lambda n: p1.locator('.arm-cab').nth(n - 1)

        # 1) sem marca, como antes: o palpite do nome
        confere('palpite', await p1.evaluate(ICONES), [False, True, None, None])
        confere('sem marca, nada guardado', await p1.evaluate(GUARDADO), ['', '', '', ''])
        confere('palpite no Dano', (await escolhas())[0], ['Kevlar (PB 7)', 'Traje com capacete (PB 11)'])
        confere('palpite na ficha rápida', await gm.evaluate(RAPIDA), [11, 7])

        # 2) um toque em cada: a marca vale sobre o nome, e chega no mestre
        await icone(1).click(); await icone(2).click(); await p1.wait_for_timeout(2500)
        confere('marcas', await p1.evaluate(ICONES), [True, False, None, None])
        confere('guardadas na ficha', await p1.evaluate(GUARDADO), ['cabeca', 'corpo', '', ''])
        confere('chegaram na sessão', await gm.evaluate(NA_SESSAO), ['cabeca', 'corpo'])
        opcoes, conta = await escolhas()
        confere('marca no Dano', opcoes, ['Traje com capacete (PB 11)', 'Kevlar (PB 7)'])
        confere('marca na conta', conta, 'Kira: 10 − PB 7 (Kevlar) = 3 · ×2 na cabeça → −6 PV (40 → 34) · PB 7 → 6')
        confere('marca na ficha rápida', await gm.evaluate(RAPIDA), [7, 11])
        await gm.evaluate("__comuEstado.ferrVer='fichas'; __comuAbrir('ferramentas')"); await gm.wait_for_timeout(800)
        confere('PB do card da ficha é o de corpo', await gm.evaluate("[...document.querySelectorAll('.cm-fb-player')].map(e=>/PB\\s*11/.test(e.innerText))"), [True])
        await gm.evaluate("__comuEstado.ferrVer='combate'; __comuAbrir('ferramentas')"); await gm.wait_for_timeout(800)

        # 3) o arquivo baixado leva a marca
        confere('no arquivo da ficha', await p1.evaluate("(()=>{const f=__backup.lerBackup(JSON.stringify(__backup.backupSoFicha(collect()))).ficha;return [f['LOCAL ARMADURA 1'],f['LOCAL ARMADURA 2']]})()"), ['cabeca', 'corpo'])

        # 4) as duas de corpo: o golpe na cabeça pega sem armadura
        await icone(1).click(); await p1.wait_for_timeout(2500)
        opcoes, conta = await escolhas()
        confere('nenhuma de cabeça', opcoes, ['Kevlar (PB 7)', 'Sem armadura na cabeça'])
        confere('conta sem armadura', conta, 'Kira: 10 de dano · ×2 na cabeça → −20 PV (40 → 20)')

        # 5) apagar o nome tira a marca; a Criação rápida com outra armadura também
        await p1.fill('[data-f="ARMADURA 2"]', ''); await p1.fill('[data-f="ARMADURA 2"]', 'Capacete'); await p1.wait_for_timeout(700)
        confere('outra armadura começa do palpite', await p1.evaluate(ICONES), [False, True, None, None])
        confere('Criação rápida', await p1.evaluate("(()=>{const o={'ARMADURA 1':'Capacete','ARMADURA 2':'Colete'};SISTEMA.criacao.depois(o,new Set(Object.keys(o)),()=>({'ARMADURA 1':'Kevlar','LOCAL ARMADURA 1':'corpo','ARMADURA 2':'Colete','LOCAL ARMADURA 2':'cabeca'}));return [o['LOCAL ARMADURA 1'],o['LOCAL ARMADURA 2']??null]})()"), ['', None])

        # 6) pelo teclado; recarregar a página guarda a marca, e limpar a ficha tira
        await icone(2).focus(); await p1.keyboard.press('Space'); await p1.wait_for_timeout(700)
        confere('pelo teclado', await p1.evaluate(ICONES), [False, False, None, None])
        await p1.reload(); await p1.wait_for_timeout(2500)
        confere('depois de recarregar', await p1.evaluate(ICONES), [False, False, None, None])
        await p1.evaluate("__fichaAplicar({}); save()")
        confere('ficha limpa', [await p1.evaluate(ICONES), await p1.evaluate(GUARDADO)], [[None] * 4, ['', '', '', '']])

        print('errors', errs)
        await b.close()
asyncio.run(main())
