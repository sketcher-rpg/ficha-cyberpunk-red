"""TEMPORÁRIO (sai antes de juntar na main): prints de tela inteira da página Fichas e da ficha guardada aberta fora da sessão.

    SKETCHER_SITE=<pasta do site> python3 tests/prints_fichas.py <pasta de saída>
"""
import asyncio
import json
import os
import sys

DEST = sys.argv[1]
sys.argv = ['x', 'ok']  # apoio.py lê o 1º argumento como a config do Firebase
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import handler, lancar, async_playwright, ROOT  # noqa: E402
import re  # noqa: E402
# o "antes" é a main, que pode ter outra versão dos Termos: aceita a do site que está sendo fotografado
VERSAO = re.search(r"TERMOS_VERSAO = '([^']+)'", open(os.path.join(ROOT, 'src', 'scripts', 'nucleo', 'termos.js'), encoding='utf-8').read()).group(1)

os.makedirs(DEST, exist_ok=True)
UA_CEL = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
TELAS = [('pc', {'width': 1400, 'height': 900}, False), ('celular', {'width': 393, 'height': 852}, True)]
FICHA = {'NOME': 'Yuii Tanaka', 'PAPEL': 'Solo', 'NIVEL': '4'}


async def rodada(b, nome, tela, cel, escuro):
    suf = nome + ('-escuro' if escuro else '')
    ctx = await b.new_context(viewport=tela, is_mobile=cel, has_touch=cel, user_agent=UA_CEL if cel else None, device_scale_factor=2 if cel else 1)
    await ctx.route('**/*', handler)
    await ctx.add_init_script("try{localStorage.setItem('sk-termos',JSON.stringify({v:%r,ts:1}))}catch(e){}" % VERSAO)
    await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%s');if(!localStorage.getItem('cpr-ficha-v1'))localStorage.setItem('cpr-ficha-v1',%r)}catch(e){}" % ('1' if escuro else '0', json.dumps(FICHA)))
    erros = []
    pg = await ctx.new_page(); pg.on('pageerror', lambda e: erros.append(str(e)))

    async def foto(n):
        await pg.wait_for_timeout(1200)
        await pg.screenshot(path=os.path.join(DEST, f'{n}-{suf}.png'))
        print(suf, n, 'ok')

    async def passo(n, fn):
        try:
            await fn(); await foto(n)
        except Exception as e:  # noqa: BLE001
            print(suf, n, 'não deu:', str(e).splitlines()[0])

    await pg.goto('https://ficha.test/index.html#u=p1'); await pg.wait_for_timeout(1500)
    await passo('1-entrada', lambda: pg.wait_for_timeout(10))

    async def fichas():
        await pg.click('#comu .cm-fichas-op', timeout=3000); await pg.wait_for_timeout(500)
    await passo('2-pagina-fichas', fichas)

    async def abrir():
        await pg.click('#comu .cm-fx-ficha .cm-pri', timeout=3000); await pg.wait_for_timeout(800)
    await passo('3-ficha-aberta', abrir)

    async def menu_guardada():
        await pg.evaluate("openMenu(true)"); await pg.wait_for_timeout(900)
    await passo('3a-menu-com-ficha-guardada', menu_guardada)

    async def usar():
        await pg.evaluate("openMenu(false)"); await pg.wait_for_timeout(500)
        await pg.click('.cm-fx-marca', timeout=3000); await pg.wait_for_timeout(700)
        await pg.click('#comu .cm-fx-ficha button:has-text("Usar nas sessões")', timeout=3000); await pg.wait_for_timeout(500)
    await passo('3b-usar-nas-sessoes', usar)

    # mestre com a sessão aberta: vai em Fichas e abre a ficha
    gm = pg = await ctx.new_page(); gm.on('pageerror', lambda e: erros.append(str(e)))
    await gm.goto('https://ficha.test/index.html#u=gm&login=1'); await gm.wait_for_timeout(1500)

    async def sessao():
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(500)
        await gm.click('button:has-text("Nova sessão")'); await gm.fill('label:has-text("Nome da campanha") input', 'Ciclone')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        await gm.locator('#comu button').filter(has_text='sala').first.click(); await gm.wait_for_timeout(1500)
        await gm.evaluate("__comuLugar.ir('fichas')"); await gm.wait_for_timeout(700)
    await passo('4-mestre-na-sessao-fichas', sessao)

    async def abrir_gm():
        await gm.click('#comu .cm-fx-ficha .cm-pri', timeout=3000); await gm.wait_for_timeout(900)
    await passo('5-mestre-abre-a-ficha', abrir_gm)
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
        await b.close()

asyncio.run(main())
