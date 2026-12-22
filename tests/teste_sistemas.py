"""Sistemas de RPG (com #solo=1: o Firebase falso não mexe nas chaves do navegador). Hoje só tem o Cyberpunk RED
(o Sistema livre saiu): a primeira visita vai direto nele, o CPR mantém as chaves de sempre, quem estava no Sistema
livre volta pro CPR (as fichas livres continuam guardadas no navegador) e o backup entra no CPR."""
import asyncio
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        errs = []

        async def abrir(ctx, endereco='https://ficha.test/index.html#solo=1'):
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(endereco); await pg.wait_for_timeout(1500)
            return pg

        # 1) primeira visita: a escolha de RPG é a primeira tela (mesmo com um só); por baixo carrega o CPR
        ctx = await b.new_context(primeira_visita=True); await ctx.route('**/*', handler)
        pg = await abrir(ctx)
        checar(await pg.evaluate("document.documentElement.classList.contains('sk-escolher')"), 'primeira visita pede a escolha do RPG')
        checar(await pg.evaluate("SK.SISTEMA.id") == 'cpr' and await pg.evaluate("localStorage.getItem('sk-sistema')") is None, 'carrega o CPR por baixo, ainda sem anotar')
        await comecar(pg); await pg.wait_for_timeout(300)
        checar(await pg.evaluate("localStorage.getItem('sk-sistema')") == 'cpr', 'escolhendo, anota o Cyberpunk RED')
        checar(await pg.evaluate("Object.keys(SK.SISTEMAS)") == ['cpr'], 'o Sistema livre saiu do registro')
        await ctx.close()

        # 2) quem já tinha ficha do CPR continua nele, com a mesma chave de antes
        ctx = await b.new_context(primeira_visita=True); await ctx.route('**/*', handler)
        await ctx.add_init_script("if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', 1); localStorage.setItem('cpr-ficha-v1', JSON.stringify({ NOME: 'Kira' })); }")
        pg = await abrir(ctx)
        checar(await pg.evaluate("SK.SISTEMA.id") == 'cpr' and await pg.evaluate("localStorage.getItem('sk-sistema')") == 'cpr', 'quem já usava o CPR continua nele (a escolha abre por cima, como sempre ao abrir)')
        checar(await pg.evaluate("SK.chaveLocal('ficha')") == 'cpr-ficha-v1', 'o CPR usa a mesma chave de antes')

        # 3) quem estava no Sistema livre (ou abre um #rpg=livre antigo) cai no CPR; a ficha livre fica guardada
        await pg.evaluate("localStorage.setItem('sk-sistema', 'livre'); localStorage.setItem('sk-livre-ficha', JSON.stringify({ __layout: 'x' }))")
        await pg.goto('https://ficha.test/index.html#rpg=livre&solo=1'); await pg.reload(); await pg.wait_for_timeout(1500)
        checar(await pg.evaluate("SK.SISTEMA.id") == 'cpr', '#rpg=livre (e sk-sistema=livre) abre o Cyberpunk RED')
        checar(json.loads(await pg.evaluate("localStorage.getItem('cpr-ficha-v1')"))['NOME'] == 'Kira', 'a ficha do CPR continua lá')
        checar(await pg.evaluate("localStorage.getItem('sk-livre-ficha')") is not None, 'a ficha livre antiga não é apagada')

        # 4) backup (antigo, sem sistema; ou de um sistema que saiu) entra no CPR
        for sis in (None, 'livre'):
            bk = {'app': 'cpr-ficha', 'versao': 1, 'ficha': {'NOME': f'Do backup {sis}'}, 'notas': None, 'quadro': None, 'livros': None}
            if sis:
                bk['sistema'] = sis
            arq = os.path.join(tempfile.mkdtemp(), 'backup.json'); open(arq, 'w').write(json.dumps(bk))
            await pg.set_input_files('#backup-file', arq); await pg.wait_for_timeout(600)
            # já tem ficha no aparelho: o site pergunta antes de trocar
            checar(await pg.locator('.cfm .ok').count() == 1, f'backup ({sis or "sem sistema"}) pergunta antes de trocar')
            await pg.click('.cfm .ok'); await pg.wait_for_timeout(2500)
            checar(await pg.evaluate("SK.SISTEMA.id") == 'cpr' and json.loads(await pg.evaluate("localStorage.getItem('cpr-ficha-v1')"))['NOME'] == f'Do backup {sis}',
                   f'backup ({sis or "sem sistema"}) entra no Cyberpunk RED')
        print('errors', errs)
        await b.close()

asyncio.run(main())
