"""Menu da conta com cara de visor (estilos/comunidade/conta-visor.css + ligarVisor em novidades.js): abre com o
efeito (classe cv-abre só durante a abertura), os títulos embaralhados voltam ao texto certo, abrir/fechar rápido
não deixa nada torto, os botões continuam funcionando e, pra quem pede menos movimento, abre direto."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)


ABRIR = """() => { document.querySelector('#comu .cm-bar .cm-conta').click(); const p = document.getElementById('cm-conta-painel');
  return { aberto: !p.hidden, anim: p.classList.contains('cv-abre') }; }"""
ESTADO = """() => { const p = document.getElementById('cm-conta-painel');
  return { aberto: !p.hidden, anim: p.classList.contains('cv-abre'), rot: [...p.querySelectorAll('.cm-conta-rot')].map((e) => e.textContent),
           nome: (p.querySelector('.cm-conta-id b') || {}).textContent, recorte: getComputedStyle(p).clipPath.slice(0, 8),
           op: [...p.children].map((c) => getComputedStyle(c).opacity).join(',') }; }"""
TITULOS = ['Entrar como', 'Suas sessões', 'RPG', 'Suas fichas', 'Aparência']


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        errs = []
        for menos in (False, True):
            ctx = await b.new_context(viewport={'width': 1200, 'height': 860}, reduced_motion='reduce' if menos else 'no-preference')
            await ctx.route('**/*', handler)
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('https://ficha.test/index.html#u=gm&login=1'); await pg.wait_for_timeout(1500)
            await pg.click('.sk-escolha.mestre'); await pg.wait_for_timeout(600)
            nome = 'menos movimento' if menos else 'normal'
            a = await pg.evaluate(ABRIR)
            checar(a['aberto'] and a['anim'] != menos, f'{nome}: abre {"sem" if menos else "com"} o efeito de visor: {a}')
            await pg.wait_for_timeout(1300)
            e = await pg.evaluate(ESTADO)
            checar(e['aberto'] and not e['anim'], f'{nome}: terminou de abrir')
            checar(all(t in e['rot'] for t in TITULOS) and e['nome'] == 'Matheus Mestre', f'{nome}: títulos e nome certos depois do efeito: {e["rot"]} {e["nome"]}')
            checar(e['recorte'].startswith('polygon') and set(e['op'].split(',')) == {'1'}, f'{nome}: vidro com as pontas cortadas e tudo à mostra')
            if not menos:
                # fecha e reabre no meio do efeito: termina aberto e com os textos certos
                await pg.mouse.click(30, 820); await pg.wait_for_timeout(200)
                await pg.evaluate(ABRIR); await pg.wait_for_timeout(120)
                await pg.mouse.click(30, 820); await pg.wait_for_timeout(60)
                await pg.evaluate(ABRIR); await pg.wait_for_timeout(1300)
                e = await pg.evaluate(ESTADO)
                checar(e['aberto'] and not e['anim'] and all(t in e['rot'] for t in TITULOS), f'{nome}: abre e fecha rápido: aberto, limpo e com os títulos certos')
                # os botões funcionam logo depois de abrir (o Playwright espera eles aparecerem)
                await pg.mouse.click(30, 820); await pg.wait_for_timeout(200)
                await pg.evaluate(ABRIR)
                await pg.click('#cm-conta-painel .cm-seg-b:has-text("Player")')
                await pg.wait_for_timeout(800)
                papel = await pg.evaluate("__comuEstado.lob && __comuEstado.lob.papel")
                checar(papel == 'player', f'{nome}: clicar em Player logo ao abrir troca o papel: {papel}')
            await ctx.close()
        print('errors', errs)
        await b.close()

asyncio.run(main())
