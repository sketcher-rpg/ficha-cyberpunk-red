"""Anotações (página 4 da ficha): o terminal. Abas ARQ-01…, cada linha vira parágrafo numerado (inclusive o texto
solto das anotações antigas e a primeira linha digitada numa página vazia, sem tirar o cursor do lugar), a letra
digitada acende, "salvo hh:mm" na barra, a formatação aparece sobre o texto selecionado, Ctrl+F abre a busca e a
página achada ganha a mira, trocar de aba decifra o texto por cima (sem mexer no texto de verdade), apagar faz as
letras caírem, recarregar mantém tudo, o texto preto antigo aparece claro, "menos movimento" não anima e no
celular nada estoura pro lado."""
import asyncio
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

FALHAS = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA') + ' ' + msg)
    if not ok:
        FALHAS.append(msg)


ANTIGO = ('<div><b>DIÁRIO</b></div>Kira sabe quem vazou a rota.<br>texto solto'
          '<div><span style="color: rgb(17, 17, 17);">preto antigo</span></div>')
GRAVAR = """(d)=>{const k=Object.keys(localStorage).find(k=>/notas/.test(k))||'cpr-notas-v2';localStorage.setItem(k,JSON.stringify(d))}"""


async def abrir(pg):
    await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
    await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)


async def main():
    erros = []
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await abrir(pg)
        await pg.evaluate(GRAVAR, {'cur': 0, 'pages': [{'html': ANTIGO, 'imgs': [], 'title': 'Sessão 4'}, {'html': '<div>Netrunner de Watson</div>', 'imgs': [], 'title': 'Kira'}]})
        await pg.reload(); await pg.wait_for_timeout(1200)
        await pg.evaluate("showPage(3)"); await pg.wait_for_timeout(1300)

        ini = await pg.evaluate("""(()=>({abas:[...document.querySelectorAll('#np-abas .tm-aba')].map(a=>a.textContent),
          on:document.querySelector('#np-abas .on b').textContent,filhos:[...document.querySelector('#npedit').childNodes].map(n=>n.nodeName),
          preto:getComputedStyle(document.querySelector('#npedit span[style]')).color,st:document.querySelector('#tm-st-arq').textContent,
          pal:document.querySelector('#tm-st-pal').textContent,fantasma:!!document.querySelector('.tm-fantasma')}))()""")
        checar(ini['abas'] == ['ARQ-01Sessão 4', 'ARQ-02Kira'] and ini['on'] == 'ARQ-01', f'abas ARQ-01 e ARQ-02 com os títulos: {ini["abas"]}')
        checar(ini['filhos'] == ['DIV'] * 4, f'o texto solto vira parágrafos (numerados): {ini["filhos"]}')
        checar(ini['preto'] != 'rgb(17, 17, 17)', f'o texto preto das anotações antigas aparece claro: {ini["preto"]}')
        checar(ini['st'] == 'ARQ-01' and ini['pal'] == '11 palavras', f'barra de baixo: {ini["st"]} · {ini["pal"]}')
        checar(not ini['fantasma'], 'a animação de ligar terminou e não deixou cópia por cima')

        # ---------- trocar de aba: glitch e o texto se decifrando por cima ----------
        await pg.click('#np-abas .tm-aba >> nth=1'); await pg.wait_for_timeout(260)
        meio = await pg.evaluate("""(()=>{const f=document.querySelector('.tm-fantasma');return {f:!!f,ftxt:f?f.textContent:'',real:document.querySelector('#npedit').textContent,
          gl:document.querySelector('#tm-tela').classList.contains('tm-gl')}})()""")
        checar(meio['f'] and meio['real'] == 'Netrunner de Watson', f'no meio da troca, a cópia se decifra por cima e o texto de verdade já é o novo: {meio}')
        await pg.wait_for_timeout(700)
        fim = await pg.evaluate("[!!document.querySelector('.tm-fantasma'),document.querySelector('#np-title').value,document.querySelector('#np-abas .on b').textContent]")
        checar(fim == [False, 'Kira', 'ARQ-02'], f'termina limpo, na página nova: {fim}')

        # ---------- página nova vazia: a primeira linha vira parágrafo e o cursor fica no lugar ----------
        await pg.click('#np-add'); await pg.wait_for_timeout(300)
        await pg.click('.jn-op >> nth=0'); await pg.wait_for_timeout(900)
        await pg.click('#npedit'); await pg.keyboard.type('abc'); await pg.wait_for_timeout(60)
        faisca = await pg.evaluate("document.querySelectorAll('.tm-faisca').length")
        await pg.keyboard.type('d'); await pg.keyboard.press('Enter'); await pg.keyboard.type('linha 2')
        nova = await pg.evaluate("[...document.querySelector('#npedit').childNodes].map(n=>n.nodeName+':'+n.textContent)")
        checar(nova == ['DIV:abcd', 'DIV:linha 2'], f'a primeira linha digitada vira parágrafo e o cursor continua no lugar: {nova}')
        checar(faisca >= 1, f'a letra digitada acende ({faisca})')
        await pg.wait_for_timeout(900)
        checar(re.fullmatch(r'salvo \d\d:\d\d', await txt(pg, '#tm-st-salvo') or '') is not None, f'"salvo hh:mm" na barra de baixo: {await txt(pg, "#tm-st-salvo")}')
        checar(await pg.evaluate("document.querySelectorAll('.tm-faisca').length") == 0, 'as letras acesas somem sozinhas')

        # ---------- formatação flutuante ----------
        checar(await pg.evaluate("document.querySelector('#tm-fmt').hidden"), 'sem seleção, a barra de formatação fica escondida')
        await pg.evaluate("(()=>{const d=document.querySelector('#npedit > div');const r=document.createRange();r.selectNodeContents(d);getSelection().removeAllRanges();getSelection().addRange(r)})()")
        await pg.wait_for_timeout(150)
        pos = await pg.evaluate("""(()=>{const b=document.querySelector('#tm-fmt').getBoundingClientRect(),d=document.querySelector('#npedit > div').getBoundingClientRect();
          return {vis:!document.querySelector('#tm-fmt').hidden,acima:b.bottom<=d.top+2||b.top>=d.bottom-2,perto:Math.abs(b.top-d.top)<140}})()""")
        checar(pos['vis'] and pos['acima'] and pos['perto'], f'selecionar mostra a formatação logo acima do texto: {pos}')
        await pg.click('#tm-fmt [data-cmd=bold]'); await pg.wait_for_timeout(100)
        negrito = await pg.evaluate("(()=>{const d=document.querySelector('#npedit > div');return !!d.querySelector('b,strong,[style*=bold]')||/bold|700/.test(getComputedStyle(d.firstElementChild||d).fontWeight)})()")
        checar(negrito, 'o B da barra deixa em negrito')
        await pg.evaluate("getSelection().removeAllRanges()"); await pg.wait_for_timeout(100)
        checar(await pg.evaluate("document.querySelector('#tm-fmt').hidden"), 'tirar a seleção esconde a barra')

        # ---------- Ctrl+F e a mira ----------
        await pg.click('#np-title'); await pg.keyboard.press('Control+f'); await pg.wait_for_timeout(300)
        checar(await pg.evaluate("!!document.querySelector('.jn-bg')"), 'Ctrl+F abre a busca')
        await pg.keyboard.type('kira'); await pg.wait_for_timeout(200)
        await pg.click('.jn-res >> nth=0'); await pg.wait_for_timeout(1100)
        mira = await pg.evaluate("[document.querySelector('#np-abas .on b').textContent,document.querySelectorAll('.tm-mira').length]")
        checar(mira[0] == 'ARQ-01' and mira[1] >= 1, f'escolher o resultado vai pra página e marca a palavra: {mira}')
        await pg.wait_for_timeout(3200)
        checar(await pg.evaluate("document.querySelectorAll('.tm-mira').length") == 0, 'a mira some sozinha')

        # ---------- apagar: as letras caem ----------
        antes = await pg.evaluate("document.querySelectorAll('#np-abas .tm-aba').length")
        await pg.click('#np-del'); await pg.wait_for_timeout(300)
        await pg.click('.cfm-bg .ok'); await pg.wait_for_timeout(250)
        caindo = await pg.evaluate("document.querySelectorAll('.tm-fantasma .tm-cai').length")
        checar(caindo > 10, f'apagar faz as letras caírem ({caindo})')
        await pg.wait_for_timeout(2300)
        depois = await pg.evaluate("[document.querySelectorAll('#np-abas .tm-aba').length,!!document.querySelector('.tm-fantasma'),document.querySelector('#npedit').textContent]")
        checar(depois[0] == antes - 1 and not depois[1] and 'Netrunner' in depois[2], f'a página some e a de antes liga: {depois}')

        # ---------- recarregar ----------
        await pg.wait_for_timeout(800)
        await pg.reload(); await pg.wait_for_timeout(1200)
        await pg.evaluate("showPage(3)"); await pg.wait_for_timeout(1200)
        rec = await pg.evaluate("[...document.querySelectorAll('#np-abas .tm-aba b')].map(b=>b.textContent)")
        checar(rec == ['ARQ-01', 'ARQ-02'], f'recarregar mantém as páginas: {rec}')
        await pg.screenshot(path=os.path.join(SAIDA, 'anotacoes-terminal.png'))

        # ---------- menos movimento ----------
        calmo = await b.new_context(viewport={'width': 1200, 'height': 800}, reduced_motion='reduce')
        await calmo.route('**/*', handler)
        c = await calmo.new_page()
        c.on('pageerror', lambda e: erros.append(str(e)))
        await abrir(c)
        await c.evaluate(GRAVAR, {'cur': 0, 'pages': [{'html': '<div>um</div>', 'imgs': []}, {'html': '<div>dois</div>', 'imgs': []}]})
        await c.reload(); await c.wait_for_timeout(1200)
        await c.evaluate("showPage(3)"); await c.wait_for_timeout(300)
        await c.click('#np-abas .tm-aba >> nth=1'); await c.wait_for_timeout(50)
        r = await c.evaluate("[document.querySelector('#npedit').textContent,!!document.querySelector('.tm-fantasma'),document.querySelector('#tm-tela').classList.contains('tm-gl')]")
        checar(r == ['dois', False, False], f'com "menos movimento", troca na hora sem animação: {r}')

        # ---------- celular ----------
        cel = await b.new_context(viewport={'width': 390, 'height': 800}, is_mobile=True, has_touch=True, device_scale_factor=2)
        await cel.route('**/*', handler)
        m = await cel.new_page()
        m.on('pageerror', lambda e: erros.append(str(e)))
        await abrir(m)
        await m.evaluate(GRAVAR, {'cur': 0, 'pages': [{'html': ANTIGO, 'imgs': [], 'title': 'Sessão 4 — as docas de Watson'}, {'html': '<div>x</div>', 'imgs': [], 'title': 'Kira'}, {'html': '', 'imgs': [], 'title': 'Arasaka'}]})
        await m.reload(); await m.wait_for_timeout(1200)
        await m.evaluate("showPage(3)"); await m.wait_for_timeout(1200)
        await m.evaluate("(()=>{const d=document.querySelector('#npedit > div');const r=document.createRange();r.selectNodeContents(d);getSelection().removeAllRanges();getSelection().addRange(r)})()")
        await m.wait_for_timeout(150)
        mob = await m.evaluate("""(()=>{const t=document.querySelector('#tm-tela').getBoundingClientRect(),f=document.querySelector('#tm-fmt').getBoundingClientRect(),
          s=document.querySelector('.p4.tm').getBoundingClientRect();
          return {larg:document.documentElement.scrollWidth,fmt:!document.querySelector('#tm-fmt').hidden&&f.left>=t.left&&f.right<=t.right+1&&f.bottom<=t.bottom,
          abaAlta:Math.round(document.querySelector('.tm-aba').getBoundingClientRect().height),cabe:s.bottom<=innerHeight+1}})()""")
        checar(mob['larg'] <= 390, f'no celular nada estoura pro lado: {mob["larg"]}')
        checar(mob['fmt'], 'no celular a formatação fica presa embaixo, dentro da tela')
        checar(mob['abaAlta'] <= 50, f'as abas ficam numa linha só: {mob["abaAlta"]}px')
        checar(mob['cabe'], 'a página cabe na altura da tela')
        await m.screenshot(path=os.path.join(SAIDA, 'anotacoes-terminal-celular.png'))

        checar(not erros, f'sem erros na página: {erros[:3]}')
        await b.close()
    if FALHAS:
        print('FALHOU:', len(FALHAS)); sys.exit(1)
    print('TUDO OK')

asyncio.run(main())
