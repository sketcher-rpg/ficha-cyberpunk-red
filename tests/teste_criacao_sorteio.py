"""Criação rápida: o sorteio animado. O ícone de sorteio (Girar da roleta, Sortear da escolha e dos pontos, Sortear
tudo) abre a tela de pontos que vão se apagando até sobrar o do meio, que cresce e mostra o resultado em uns 10 s.
Segurar ESPAÇO (ou o dedo/mouse na tela) pula pro resultado; o ESPAÇO que ainda está apertado não fecha. O resultado
só vai pro guia depois de fechar. Pontos ao acaso respeitam o total, o mínimo, o máximo e o custo. Esc fecha só o
sorteio. Com "menos movimento", vai direto pro resultado."""
import asyncio
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

FALHAS = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA') + ' ' + msg)
    if not ok:
        FALHAS.append(msg)


ETAPAS = [{'id': 'e', 'nome': 'Sorte', 'blocos': [
    {'tipo': 'roleta', 'id': 'r', 'nome': 'Origem', 'dado': 4, 'campo': 'FLUXO DE VIDA', 'linhas': [
        {'de': 1, 'ate': 1, 'txt': 'Rua | NOTAS = Cresceu na rua'}, {'de': 2, 'ate': 2, 'txt': 'Corpo'},
        {'de': 3, 'ate': 3, 'txt': 'Nômade'}, {'de': 4, 'ate': 4, 'txt': 'Órbita'}]},
    {'tipo': 'escolha', 'id': 'p', 'nome': 'Papel', 'campo': 'PAPEL', 'opcoes': ['Solo | NIVEL = 4', 'Netrunner', 'Fixer']},
    {'tipo': 'pontos', 'id': 'a', 'nome': 'Atributos', 'total': 20, 'min': 2, 'max': 8, 'modo': 'definir', 'itens': [
        {'campo': 'INT'}, {'campo': 'REF'}, {'campo': 'DES', 'custo': 2}, {'campo': 'TEC', 'min': 3}]},
]}]
ABRIR = "(e)=>{__criacaoDados.trocar({v:2,etapas:e});__criacaoRapida.abrir()}"
FASE = "(()=>{const s=document.querySelector('.sk-sorte:not(.saindo)');return s?(s.classList.contains('fim')?'fim':s.classList.contains('revelou')?'revelou':'anim'):'fechado'})()"
# hora (no relógio da página) em que o sorteio abriu, revelou e terminou: não depende de o teste estar lento
MARCAS = """(()=>{window.__marcas={};new MutationObserver(()=>{const s=document.querySelector('.sk-sorte:not(.saindo)'),m=window.__marcas,t=performance.now();
  if(!s)return;if(!m.abriu)m.abriu=t;if(s.classList.contains('gl'))m.gl=1;if(s.querySelector('.sk-sorte-res.decod'))m.decod=1;if(s.classList.contains('revelou')&&!m.revelou)m.revelou=t;if(s.classList.contains('fim')&&!m.fim)m.fim=t})
  .observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']})})()"""
AGORA = "(()=>{const m=window.__marcas,s=document.querySelector('.sk-sorte:not(.saindo)');return [(performance.now()-m.abriu)/1000,s?(s.classList.contains('fim')?'fim':s.classList.contains('revelou')?'revelou':'anim'):'fechado']})()"


async def abrir(pg, sel):
    await pg.click(sel)
    await pg.wait_for_selector('.sk-sorte:not(.saindo)', timeout=5000)


async def pular(pg, segura=True):
    """segura ESPAÇO até pular pro resultado e solta"""
    await pg.keyboard.down('Space')
    await pg.wait_for_function("!!document.querySelector('.sk-sorte.fim')", timeout=6000)
    if segura:
        await pg.keyboard.up('Space'); await pg.wait_for_timeout(120)
    await assentou(pg)


async def assentou(pg):
    """espera o resultado terminar de decodificar"""
    await pg.wait_for_function("!document.querySelector('.sk-sorte-res.decod')", timeout=4000)


async def fechou(pg):
    await pg.wait_for_function("!document.querySelector('.sk-sorte:not(.saindo)')", timeout=4000)
    await pg.wait_for_timeout(250)


def confere_pontos(v):
    """total 20, min 2 (TEC 3), max 8, DES custa 2"""
    if v is None:
        return 'sem valores'
    gasto = v['INT'] + v['REF'] + 2 * v['DES'] + v['TEC']
    if gasto > 20:
        return f'passou do total {gasto}'
    if any(not 2 <= v[k] <= 8 for k in v) or v['TEC'] < 3:
        return f'fora do mínimo/máximo {v}'
    sobra = 20 - gasto
    pode = [k for k in v if v[k] < 8 and (2 if k == 'DES' else 1) <= sobra]
    if pode:
        return f'sobrou ponto que dava pra gastar {v} sobra {sobra}'
    return ''


async def main():
    erros = []
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1280, 'height': 800})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(500)
        await pg.evaluate(ABRIR, ETAPAS); await pg.wait_for_timeout(300)

        # ---------- os botões com o ícone ----------
        bts = await pg.evaluate("[...document.querySelectorAll('.sk-sorte-bt')].map(b=>[b.getAttribute('aria-label'),b.textContent])")
        nomes = [a for a, _ in bts]
        checar(nomes == ['Sortear tudo', 'Girar: Origem', 'Sortear: Papel', 'Sortear: Atributos'], f'Sortear tudo, Girar da roleta, Sortear da escolha e dos pontos: {nomes}')
        checar(all(t.startswith('🎲') for _, t in bts), f'todos com o ícone (🎲 até o artista mandar o desenho): {bts}')

        # ---------- a animação inteira (~10 s), sem pular ----------
        await pg.evaluate(MARCAS)
        await abrir(pg, '[aria-label="Girar: Origem"]')
        vis = await pg.evaluate("(()=>{const s=document.querySelector('.sk-sorte'),c=s&&s.querySelector('canvas');return !!s&&!!c&&c.width>0&&getComputedStyle(s).position==='fixed'})()")
        checar(vis, 'abre a tela do sorteio por cima de tudo, com o canvas dos pontos')
        topo = await txt(pg, '.sk-sorte-topo')
        dica = await txt(pg, '.sk-sorte-pular')
        checar('Sorteando' in topo and 'Origem' in topo and 'Segure ESPAÇO pra pular' in dica, f'faixa de cima e a dica embaixo: {topo} / {dica}')
        antes = []
        for espera, foto in ((1300, 'sorteio-1-roleta'), (3000, 'sorteio-2-apagando'), (2700, 'sorteio-3-so-o-meio'), (1300, 'sorteio-4-crescendo')):
            await pg.wait_for_timeout(espera)
            t, f = await pg.evaluate(AGORA)
            if t < 8.9:
                antes.append((round(t, 1), f))
            await pg.screenshot(path=os.path.join(SAIDA, foto + '.png'))
        checar(antes and all(f == 'anim' for _, f in antes), f'antes de uns 9 s ainda está sorteando: {antes}')
        checar(await pg.evaluate("__criacaoRapida.estado().lp['e:r']") in (None, ''), 'o resultado ainda não foi pro guia')
        await pg.wait_for_function("!!document.querySelector('.sk-sorte.fim')", timeout=20000)
        m = await pg.evaluate("window.__marcas")
        dur, rev = (m['fim'] - m['abriu']) / 1000, (m['revelou'] - m['abriu']) / 1000
        checar(9.5 <= dur <= 11.0 and 8.8 <= rev <= dur, f'leva uns 10 segundos: revela em {rev:.1f} s, pronto em {dur:.1f} s')
        await assentou(pg); await pg.wait_for_timeout(200)
        checar(m.get('gl') == 1 and m.get('decod') == 1, f'teve glitch e o resultado chegou decodificando: {m}')
        await pg.screenshot(path=os.path.join(SAIDA, 'sorteio-5-resultado.png'))
        num = await txt(pg, '.sk-sorte-num b')
        texto = await txt(pg, '.sk-sorte-txt')
        checar(num in ('1', '2', '3', '4') and texto in ('Rua', 'Corpo', 'Nômade', 'Órbita'), f'mostra o número do dado e a linha: {num} {texto}')
        if texto == 'Rua':
            checar('Cresceu na rua' in (await txt(pg, '.sk-sorte-itens') or ''), 'a linha que preenche outro campo mostra o extra')
        foco = await pg.evaluate("document.activeElement && document.activeElement.textContent")
        checar(foco == 'Continuar', f'o foco vai pro Continuar: {foco}')
        await pg.keyboard.press('Enter'); await fechou(pg)
        checar(await pg.evaluate(FASE) == 'fechado', 'Enter fecha')
        lp = await pg.evaluate("[__criacaoRapida.estado().lp['e:r'],document.querySelector('.sk-cria-res').value,document.querySelector('.sk-cria-rcard .sk-cria-sr').textContent]")
        checar(lp[0] == texto and lp[1] == texto and lp[2] == f'Saiu {num} no 1d4', f'depois de fechar, o resultado vai pro guia: {lp}')
        foco = await pg.evaluate("document.activeElement && document.activeElement.getAttribute('aria-label')")
        checar(foco == 'Girar: Origem', f'o foco volta pro botão: {foco}')

        # ---------- segurar ESPAÇO pula ----------
        await abrir(pg, '[aria-label="Sortear: Papel"]')
        await pg.keyboard.press('Space'); await pg.wait_for_timeout(700)
        checar(await pg.evaluate(FASE) == 'anim', 'só apertar não pula (tem que segurar)')
        await pg.keyboard.down('Space'); t0 = time.time()
        await pg.wait_for_function("!!document.querySelector('.sk-sorte.fim')", timeout=6000)
        checar(time.time() - t0 >= 0.45, f'segurou meio segundo: pula pro resultado ({time.time() - t0:.2f} s)')
        await pg.keyboard.up('Space'); await pg.wait_for_timeout(200); await assentou(pg)
        checar(await pg.evaluate(FASE) == 'fim', 'soltar o ESPAÇO que pulou não fecha')
        papel = await txt(pg, '.sk-sorte-txt')
        await pg.screenshot(path=os.path.join(SAIDA, 'sorteio-6-escolha.png'))
        await pg.keyboard.press('Space'); await fechou(pg)
        checar(await pg.evaluate(FASE) == 'fechado', 'apertar ESPAÇO de novo fecha')
        on = await txt(pg, '.sk-cria-opc.on')
        checar(papel in ('Solo', 'Netrunner', 'Fixer') and on == papel, f'a escolha sorteada fica marcada: {papel} / {on}')

        # ---------- pontos: respeita total, mínimo, máximo e custo ----------
        for i in range(3):
            await abrir(pg, '[aria-label="Sortear: Atributos"]')
            await pular(pg)
            if i == 0:
                itens = await pg.evaluate("[...document.querySelectorAll('.sk-sorte-itens dt')].map(d=>d.textContent)")
                checar(itens == ['INT', 'REF', 'DES', 'TEC'], f'mostra cada atributo com o valor: {itens}')
                await pg.screenshot(path=os.path.join(SAIDA, 'sorteio-7-pontos.png'))
            await pg.keyboard.press('Enter'); await fechou(pg)
            v = await pg.evaluate("__criacaoRapida.estado().ex['e:a']")
            prob = confere_pontos(v)
            checar(not prob, f'pontos ao acaso {i + 1}: {prob or v}')
        cont = await txt(pg, '.sk-cria-cont')
        checar(cont.startswith('20 de 20') or cont.startswith('19 de 20'), f'o contador mostra os pontos gastos: {cont}')

        # ---------- Esc fecha só o sorteio ----------
        await abrir(pg, '[aria-label="Girar: Origem"]')
        await pg.keyboard.press('Escape'); await fechou(pg)
        checar(await pg.evaluate(FASE) == 'fechado' and await pg.evaluate("!document.getElementById('sk-cria').hidden"), 'Esc fecha o sorteio e o guia continua aberto')

        # ---------- Sortear tudo: uma animação só, com tudo ----------
        await pg.evaluate("(()=>{const e=__criacaoRapida.estado();e.lp={};e.lpN={};e.lpR={};e.ex={};__criacaoRapida.pintar()})()"); await pg.wait_for_timeout(150)
        await abrir(pg, '[aria-label="Sortear tudo"]')
        await pular(pg)
        linhas = await pg.evaluate("[...document.querySelectorAll('.sk-sorte-itens.linhas dt')].map(d=>d.textContent)")
        checar(linhas == ['Origem', 'Papel', 'Atributos'], f'Sortear tudo mostra as três coisas: {linhas}')
        await pg.screenshot(path=os.path.join(SAIDA, 'sorteio-8-tudo.png'))
        await pg.click('.sk-sorte-ok'); await fechou(pg)
        est = await pg.evaluate("(()=>{const e=__criacaoRapida.estado();return [e.lp['e:r'],e.ex['e:p'],e.ex['e:a']]})()")
        checar(bool(est[0]) and bool(est[1]) and not confere_pontos(est[2]), f'e tudo vai pro guia: {est}')

        # ---------- mouse/dedo segurando na tela também pula; o soltar não fecha ----------
        await abrir(pg, '[aria-label="Girar: Origem"]')
        await pg.mouse.move(200, 400); await pg.mouse.down()
        await pg.wait_for_function("!!document.querySelector('.sk-sorte.fim')", timeout=6000)
        checar(await pg.evaluate(FASE) == 'fim', 'segurar o mouse/dedo na tela pula')
        await pg.mouse.up(); await pg.wait_for_timeout(200)
        checar(await pg.evaluate(FASE) == 'fim', 'soltar não fecha')
        await pg.mouse.click(200, 400); await fechou(pg)
        checar(await pg.evaluate(FASE) == 'fechado', 'tocar fora do resultado fecha')

        # ---------- celular ----------
        await pg.set_viewport_size({'width': 390, 'height': 844}); await pg.wait_for_timeout(300)
        larg = await pg.evaluate("(()=>{const c=document.querySelector('.sk-cria-corpo');return [c.scrollWidth,c.clientWidth]})()")
        checar(larg[0] <= larg[1] + 1, f'celular: os botões de sortear não passam da largura {larg}')
        await abrir(pg, '[aria-label="Sortear: Atributos"]'); await pg.wait_for_timeout(2500)
        await pg.screenshot(path=os.path.join(SAIDA, 'sorteio-9-celular.png'))
        await pular(pg); await pg.wait_for_timeout(500)
        caixa = await pg.evaluate("(()=>{const r=document.querySelector('.sk-sorte-res').getBoundingClientRect();return [r.left,r.right,innerWidth]})()")
        checar(caixa[0] >= 0 and caixa[1] <= caixa[2], f'celular: o resultado cabe na tela {caixa}')
        await pg.screenshot(path=os.path.join(SAIDA, 'sorteio-10-celular-resultado.png'))
        await pg.keyboard.press('Enter'); await fechou(pg)

        # ---------- "menos movimento": direto pro resultado ----------
        ctx2 = await b.new_context(viewport={'width': 1000, 'height': 760}, reduced_motion='reduce')
        await ctx2.route('**/*', handler)
        pg2 = await ctx2.new_page()
        pg2.on('pageerror', lambda e: erros.append(str(e)))
        await pg2.goto('https://ficha.test/index.html#solo=1'); await pg2.wait_for_timeout(1200)
        await pg2.evaluate(IR_FICHA); await pg2.wait_for_timeout(500)
        await pg2.evaluate(ABRIR, ETAPAS); await pg2.wait_for_timeout(300)
        ruins = []
        for i in range(12):
            await abrir(pg2, '[aria-label="Sortear: Atributos"]')
            await pg2.wait_for_function("!!document.querySelector('.sk-sorte.fim')", timeout=3000)
            await pg2.keyboard.press('Enter'); await fechou(pg2)
            prob = confere_pontos(await pg2.evaluate("__criacaoRapida.estado().ex['e:a']"))
            if prob:
                ruins.append(prob)
        checar(True, 'com menos movimento, o resultado aparece na hora')
        checar(not ruins, f'12 sorteios de pontos, todos dentro das regras: {ruins or "ok"}')

        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    print('\ntudo certo' if not FALHAS else f'\n{len(FALHAS)} falha(s)')
    sys.exit(1 if FALHAS else 0)

asyncio.run(main())
