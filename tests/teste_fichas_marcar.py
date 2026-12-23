"""Página Fichas (Comunidade): segurar uma ficha marca ela, que muda de cor, e a barra de ações vale pras marcadas.

- Segurar com o mouse e com o dedo marca (na capa e nas outras); um toque rápido sem nada marcado abre a ficha.
- Com alguma marcada, um toque marca ou desmarca; sem nenhuma, a barra some e o toque volta a abrir.
- Mexer o mouse, rolar com o dedo ou usar o botão direito não marca. Segurar o dedo não abre o menu do navegador, não
  seleciona texto, e a ficha não foge do dedo quando a barra entra.
- Pelo teclado: Marcar no menu ⋮, Enter marca as outras, Esc desmarca. O estado vai no aria-pressed e é falado.
- Apagar várias pergunta antes, com quantas e quais; Baixar várias baixa uma por uma, sem repetir nome.
- A cor da marcada muda com a cor do site, no claro e no escuro, com foto e sem, e a letra continua legível.
"""
import asyncio
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

FALHAS = []


def checar(ok, msg):
    print(('ok: ' if ok else 'FALHOU: ') + msg)
    if not ok:
        FALHAS.append(msg)


IMG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
NOMES = [('Capa', True), ('Yuii', True), ('Doc', False), ('Kira', False), ('Kira', True)] + [(f'Extra {i}', False) for i in range(12)]
GUARD = [{'id': f'g{i}', 'sistema': 'cpr', 'salvoEm': f'2026-12-{21 - i:02d}T12:00:00Z', 'dados': dict({'NOME': n, 'PAPEL': 'Solo', 'NIVEL': '4'}, **({'__img': IMG} if foto else {}))}
         for i, (n, foto) in enumerate(NOMES)]
UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
MARCADAS = "[...document.querySelectorAll('#comu .cm-fx-on')].map(e=>e.dataset.fx)"
ROLAGEM = "document.querySelector('#comu .cm-body').scrollTop"


async def abrir(b, tela, cel=False, escuro='1', cor='#593777', guard=GUARD):
    ctx = await b.new_context(viewport=tela, is_mobile=cel, has_touch=cel, user_agent=UA if cel else None, accept_downloads=True)
    await ctx.route('**/*', handler)
    await ctx.add_init_script("try{localStorage.setItem('cpr-escuro',%r);localStorage.setItem('cpr-tema-v2',%r);if(!localStorage.getItem('sk-fichas-guardadas-v1'))localStorage.setItem('sk-fichas-guardadas-v1',%r)}catch(e){}" % (escuro, cor, json.dumps(guard)))
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: checar(False, f'erro de página: {e}'))
    await pg.goto('https://ficha.test/index.html#u=p1&login=1'); await pg.wait_for_timeout(1500)
    await pg.click('#comu .cm-fichas-op'); await pg.wait_for_timeout(600)
    return ctx, pg


async def meio(pg, fx, foto=False):
    c = await pg.locator(f'#comu [data-fx="{fx}"]' + (' .cm-fx-abre' if fx != 'g0' else '')).bounding_box()
    return (c['x'] + c['width'] * (.8 if fx == 'g0' and c['width'] > 700 else .5), c['y'] + c['height'] * (.35 if fx == 'g0' else .5))


async def segurar_mouse(pg, fx, ms=650, mexe=0, botao='left'):
    x, y = await meio(pg, fx)
    await pg.mouse.move(x, y); await pg.mouse.down(button=botao); await pg.wait_for_timeout(120)
    if mexe:
        await pg.mouse.move(x + mexe, y, steps=4)
    await pg.wait_for_timeout(ms); await pg.mouse.up(button=botao); await pg.wait_for_timeout(200)


# dedo de verdade (o Chrome gera pointer, rolagem, toque longo e clique como no celular)
async def dedo(cdp, pg, x, y, ms, dy=0):
    ponto = lambda yy: [{'x': x, 'y': yy, 'id': 1}]  # noqa: E731
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': ponto(y)})
    for k in range(1, 9):
        if dy:
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': ponto(y + dy * k / 8)}); await pg.wait_for_timeout(16)
    await pg.wait_for_timeout(ms)
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); await pg.wait_for_timeout(350)


async def no_pc(b):
    ctx, pg = await abrir(b, {'width': 1600, 'height': 900})
    checar(await pg.locator('#comu .cm-fx-ficha').count() == len(GUARD), 'todas as fichas na página')
    checar(await pg.locator('#comu input[type=checkbox], #comu [role=checkbox]').count() == 0, 'nenhuma caixinha de marcar')
    checar('Segure pra marcar' in (await txt(pg, '#comu .cm-fx-vaga') or ''), 'a dica de segurar aparece')

    # o que não é segurar
    await segurar_mouse(pg, 'g1', mexe=330)
    checar(await pg.evaluate(MARCADAS) == [] and await pg.evaluate('__voltar.lugar()') == 'fichas', 'arrastar o mouse não marca')
    await segurar_mouse(pg, 'g1', botao='right')
    checar(await pg.evaluate(MARCADAS) == [], 'botão direito não marca')

    # segurar com o mouse: muda de cor e não abre a ficha ao soltar
    antes = await pg.evaluate("getComputedStyle(document.querySelector('[data-fx=g1]')).backgroundColor")
    await segurar_mouse(pg, 'g1')
    checar(await pg.evaluate(MARCADAS) == ['g1'] and await pg.evaluate('__voltar.lugar()') == 'fichas', 'segurar com o mouse marca e não abre')
    await pg.mouse.move(5, 5)
    depois = await pg.evaluate("getComputedStyle(document.querySelector('[data-fx=g1]')).backgroundColor")
    checar(antes != depois, f'a ficha marcada muda de cor: {antes} -> {depois}')
    barra = await txt(pg, '#comu .cm-fx-barra')
    checar(barra and 'Yuii' in barra and 'Abrir' in barra and 'Usar nas sessões' in barra, f'uma marcada: a barra tem o nome e as ações dela: {barra}')
    checar(await pg.locator('[data-fx=g1] .cm-fx-abre').get_attribute('aria-pressed') == 'true' and await pg.locator('[data-fx=g2] .cm-fx-abre').get_attribute('aria-pressed') == 'false', 'aria-pressed diz qual está marcada')

    # com uma marcada, um clique marca e desmarca as outras, a capa também
    for fx in ('g2', 'g0'):
        await pg.mouse.click(*await meio(pg, fx)); await pg.wait_for_timeout(150)
    checar(sorted(await pg.evaluate(MARCADAS)) == ['g0', 'g1', 'g2'], 'clique marca as outras, e a capa')
    checar('3 fichas marcadas' in (await txt(pg, '#comu .cm-fx-barra') or '') and '3 fichas marcadas' == await txt(pg, '#comu .cm-fx-fala'), 'a barra e o leitor de tela contam 3')
    checar(await pg.locator('#comu .cm-fx-barra button:has-text("Usar nas sessões")').count() == 0, 'com várias, nada de Usar nas sessões')
    await pg.screenshot(path=os.path.join(SAIDA, 'fichas_marcadas_pc.png'))
    await pg.mouse.click(*await meio(pg, 'g2')); await pg.wait_for_timeout(150)
    checar(sorted(await pg.evaluate(MARCADAS)) == ['g0', 'g1'], 'outro clique desmarca')
    await pg.click('#comu .cm-fx-desmarcar'); await pg.wait_for_timeout(150)
    checar(await pg.evaluate(MARCADAS) == [] and await pg.locator('#comu .cm-fx-barra').count() == 0, 'Desmarcar limpa tudo e a barra sai')

    # Marcar todas: do título e da barra, com a da capa junto
    await pg.click('#comu .cm-fx-faixa .cm-fx-todas'); await pg.wait_for_timeout(200)
    checar(len(await pg.evaluate(MARCADAS)) == len(GUARD) and f'{len(GUARD)} fichas marcadas' == await txt(pg, '#comu .cm-fx-fala'), 'Marcar todas pega todas, com a da capa')
    checar(await pg.locator('#comu .cm-fx-todas').count() == 0 and await pg.locator('#comu .cm-fx-desmarcar').count() == 1, 'com todas marcadas só fica Desmarcar')
    checar(await pg.evaluate("document.activeElement.className") == 'cm-fx-desmarcar', 'o foco vai pro Desmarcar')
    await pg.mouse.click(*await meio(pg, 'g2')); await pg.wait_for_timeout(150)
    checar(len(await pg.evaluate(MARCADAS)) == len(GUARD) - 1 and await pg.locator('#comu .cm-fx-barra .cm-fx-todas').count() == 1, 'desmarcou uma: Marcar todas volta, na barra')
    await pg.click('#comu .cm-fx-barra .cm-fx-todas'); await pg.wait_for_timeout(150)
    checar(len(await pg.evaluate(MARCADAS)) == len(GUARD), 'Marcar todas da barra completa a marcação')
    await pg.click('#comu .cm-fx-desmarcar'); await pg.wait_for_timeout(150)
    checar(await pg.evaluate(MARCADAS) == [] and await pg.evaluate("document.activeElement.className") == 'cm-fx-todas', 'Desmarcar tira todas e o foco volta pro Marcar todas')

    # segurar a capa
    await segurar_mouse(pg, 'g0')
    checar(await pg.evaluate(MARCADAS) == ['g0'], 'segurar a capa marca ela')
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
    checar(await pg.evaluate(MARCADAS) == [] and await pg.evaluate('__voltar.lugar()') == 'fichas', 'Esc desmarca sem sair da página')

    # teclado: Marcar no ⋮, Enter nas outras, e as ações do menu
    await pg.focus('[data-fx=g3] .cm-fx-pts'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(150)
    itens = await pg.evaluate("[...document.querySelectorAll('.cm-fx-menu button')].map(b=>b.textContent)")
    checar(itens == ['Abrir', 'Usar nas sessões', 'Tornar padrãoAbre quando você é mestre', 'Baixar', 'Salvar no Drive', 'Marcar', 'Apagar'], f'menu da ficha: {itens}')
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(150)
    checar(await pg.locator('.cm-fx-menu').count() == 0 and await pg.evaluate("document.activeElement.className") == 'cm-fx-pts', 'Esc fecha o menu e o foco volta pro ⋮')
    await pg.keyboard.press('Enter'); await pg.focus('.cm-fx-menu button:text-is("Marcar")'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(200)
    await pg.focus('[data-fx=g4] .cm-fx-abre'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(200)
    checar(sorted(await pg.evaluate(MARCADAS)) == ['g3', 'g4'], 'dá pra marcar só com o teclado')

    # baixar as duas (as duas se chamam Kira): dois arquivos com nomes diferentes
    nomes = []
    pg.on('download', lambda d: nomes.append(d.suggested_filename))
    await pg.click('#comu .cm-fx-barra button:has-text("Baixar")'); await pg.wait_for_timeout(1500)
    checar(sorted(nomes) == ['ficha-Kira-ficha-2.json', 'ficha-Kira-ficha.json'], f'baixa as duas, sem repetir nome: {nomes}')

    # apagar várias pergunta, com quantas e quais; Cancelar não apaga
    for resposta, sobram in (('.cfm .no', len(GUARD)), ('.cfm .ok', len(GUARD) - 2)):
        await pg.click('#comu .cm-fx-barra button:has-text("Apagar")'); await pg.wait_for_timeout(250)
        p = await txt(pg, '.cfm p')
        checar(p and 'Apagar 2 fichas' in p and p.count('Kira') == 2 and '18/12' in p and '17/12' in p, f'a pergunta diz quantas e quais: {p}')
        await pg.click(resposta); await pg.wait_for_timeout(400)
        n = await pg.evaluate("JSON.parse(localStorage.getItem('sk-fichas-guardadas-v1')).length")
        checar(n == sobram, f'{resposta}: ficaram {n} fichas')
    checar(await pg.locator('#comu .cm-fx-barra').count() == 0, 'depois de apagar, nada marcado')

    # sem nada marcado, o clique volta a abrir
    await pg.mouse.click(*await meio(pg, 'g1')); await pg.wait_for_timeout(800)
    checar(await pg.evaluate("document.body.classList.contains('cm-guardada') && document.querySelector('[data-f=\"NOME\"]').value") == 'Yuii', 'sem nada marcado, clicar abre a ficha')
    await ctx.close()


async def no_celular(b):
    ctx, pg = await abrir(b, {'width': 390, 'height': 844}, cel=True)
    cdp = await ctx.new_cdp_session(pg)
    await pg.evaluate("window.__menu=[];addEventListener('contextmenu',(e)=>__menu.push(e.defaultPrevented))")
    linha = await pg.evaluate("(()=>{const r=(s)=>document.querySelector('#comu .cm-fx-faixa '+s).getBoundingClientRect(),t=r('h3'),b=r('.cm-fx-todas');return [Math.round(t.height),b.left>t.right,b.right<=innerWidth,Math.abs(b.top+b.bottom-t.top-t.bottom)<=6]})()")
    checar(linha[0] < 40 and all(linha[1:]), f'Marcar todas cabe na linha do título no celular: {linha}')
    await pg.evaluate("document.querySelector('[data-fx=g3]').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(300)

    # rolar em cima das fichas não marca nem abre
    r0 = await pg.evaluate(ROLAGEM)
    x, y = await meio(pg, 'g3')
    await dedo(cdp, pg, x, y, 700, dy=-160); await pg.wait_for_timeout(500)
    checar(await pg.evaluate(ROLAGEM) > r0 + 60, 'o dedo rola a página em cima das fichas')
    checar(await pg.evaluate(MARCADAS) == [] and await pg.evaluate('__voltar.lugar()') == 'fichas', 'rolar não marca nem abre')

    # segurar com o dedo: marca, não seleciona texto, não abre menu, a ficha fica debaixo do dedo
    x, y = await meio(pg, 'g5')
    await dedo(cdp, pg, x, y, 900)
    checar(await pg.evaluate(MARCADAS) == ['g5'] and await pg.evaluate('__voltar.lugar()') == 'fichas', f'segurar com o dedo marca e não abre: {await pg.evaluate(MARCADAS)}')
    checar(await pg.evaluate("String(getSelection())") == '', 'nenhum texto selecionado')
    checar(all(await pg.evaluate('__menu')), f"o menu do navegador não abre: {await pg.evaluate('__menu')}")
    _, y2 = await meio(pg, 'g5')
    checar(abs(y2 - y) < 3, f'a ficha não foge do dedo quando a barra entra: {y} -> {y2}')

    # toque marca as outras; a barra fica presa em cima
    x, y = await meio(pg, 'g6'); await pg.touchscreen.tap(x, y); await pg.wait_for_timeout(300)
    checar(sorted(await pg.evaluate(MARCADAS)) == ['g5', 'g6'], 'toque marca outra')
    await pg.evaluate("document.querySelector('[data-fx=g12]').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(300)
    topo = await pg.evaluate("Math.round(document.querySelector('.cm-fx-vaga').getBoundingClientRect().top-document.querySelector('#comu .cm-body').getBoundingClientRect().top)")
    checar(abs(topo) <= 1, f'a barra fica presa em cima na rolagem: {topo}')
    await pg.screenshot(path=os.path.join(SAIDA, 'fichas_marcadas_cel.png'))

    # o voltar do celular desmarca antes de sair da página
    await pg.evaluate('history.back()'); await pg.wait_for_timeout(500)
    checar(await pg.evaluate(MARCADAS) == [] and await pg.evaluate('__voltar.lugar()') == 'fichas', 'o voltar do aparelho desmarca e continua na página')
    lado = await pg.evaluate("(()=>{const c=document.querySelector('#comu .cm-body');return c.scrollWidth-c.clientWidth})()")
    checar(lado <= 0, f'nada rola de lado: {lado}')
    x, y = await meio(pg, 'g12'); await pg.touchscreen.tap(x, y); await pg.wait_for_timeout(800)
    checar(await pg.evaluate("document.body.classList.contains('cm-guardada') && document.querySelector('[data-f=\"NOME\"]').value") == 'Extra 7', 'sem nada marcado, tocar abre a ficha')
    await ctx.close()


# contraste entre duas cores (WCAG), pintando num canvas pra ler o que o navegador mostra
COR = """([cor]) => { const rgb = (c) => { const k = document.createElement('canvas'); k.width = k.height = 1; const x = k.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return +((x + .05) / (y + .05)).toFixed(2); };
  document.documentElement.style.setProperty('--red', cor);
  const on = getComputedStyle(document.querySelector('[data-fx=g1]')), off = getComputedStyle(document.querySelector('[data-fx=g2]')), capa = getComputedStyle(document.querySelector('[data-fx=g0]'));
  const foto = getComputedStyle(document.querySelector('[data-fx=g1] .cm-fx-foto'), '::after').opacity;
  return { letra: con(on.color, on.backgroundColor), capa: con(capa.color, capa.backgroundColor), dif: rgb(on.backgroundColor).reduce((s, v, i) => s + Math.abs(v - rgb(off.backgroundColor)[i]), 0), foto: +foto }; }"""


async def cores(b):
    for escuro in ('1', '0'):
        ctx, pg = await abrir(b, {'width': 1400, 'height': 900}, escuro=escuro)
        await segurar_mouse(pg, 'g1'); await pg.mouse.click(*await meio(pg, 'g0')); await pg.mouse.move(5, 5); await pg.wait_for_timeout(200)
        for cor in ('#593777', '#cf2b21', '#f2a900', '#e06c1f', '#21a0cf', '#1fb8a6', '#3fae5a', '#9b59cf', '#e0457a'):
            m = await pg.evaluate(COR, [cor])
            checar(m['letra'] >= 3.7 and m['capa'] >= 3.7 and m['dif'] >= 100 and m['foto'] > .3, f"marcada em {cor}, {'escuro' if escuro == '1' else 'claro'}: {m}")
        await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        await no_pc(b)
        await no_celular(b)
        await cores(b)
        # uma ficha só: sem "Outras fichas", e dá pra marcar a capa
        ctx, pg = await abrir(b, {'width': 1400, 'height': 900}, guard=GUARD[:1])
        checar('Outras fichas' not in (await txt(pg, '#comu .cm-fx') or '') and await pg.locator('#comu .cm-fx-todas').count() == 0, 'com uma ficha só não aparece Outras fichas nem Marcar todas')
        await segurar_mouse(pg, 'g0')
        checar('Capa' in (await txt(pg, '#comu .cm-fx-barra') or ''), 'a única ficha também marca')
        await ctx.close()
        await b.close()
    if FALHAS:
        sys.exit(1)

asyncio.run(main())
