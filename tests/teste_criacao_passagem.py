"""Criação rápida: a passagem de passo (o túnel). Trocar de passo atravessa os anéis por cima da tela, com números,
queda de energia e a infraestrutura avariada; o passo novo já está na tela na hora (só aparece no meio do túnel), o
título chega corrompido e se conserta, e a moldura ganha cicatriz a cada passo (pixels mortos, depois a rachadura).
Tocar de novo pula. Voltar atravessa ao contrário. Com "menos movimento", sem animação."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

FALHAS = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA') + ' ' + msg)
    if not ok:
        FALHAS.append(msg)


ETAPAS = [{'id': 'a', 'nome': 'Papel', 'texto': 'Escolha.', 'blocos': [{'tipo': 'escolha', 'id': 'p', 'nome': 'Papel', 'campo': 'PAPEL', 'opcoes': ['Solo', 'Tech']}]},
          {'id': 'b', 'nome': 'Lifepath', 'blocos': [{'tipo': 'livre', 'id': 'l', 'nome': 'Origem', 'campo': 'NOTAS'}]},
          {'id': 'c', 'nome': 'Atributos', 'blocos': [{'tipo': 'valor', 'id': 'v', 'campo': 'DINHEIRO', 'valor': '10'}]}]
ABRIR = "(e)=>{__criacaoDados.trocar({v:2,etapas:e});__criacaoRapida.abrir()}"
# o que apareceu durante a passagem (no relógio da página)
# (olha também o valor de antes: num aparelho lento a classe pode entrar e sair no mesmo quadro)
OLHAR = """(()=>{const v=window.__visto={titulos:new Set(),apagou:0,religou:0,quebra:0};const ob=new MutationObserver((ms)=>{const h=document.querySelector('.sk-cria-corpo h3');
  if(h)v.titulos.add(h.textContent);const cl=ms.filter(m=>m.type==='attributes').map(m=>(m.oldValue||'')+' '+m.target.getAttribute('class')).join(' ');
  if(/\\bapagada\\b/.test(cl))v.apagou=1;if(/\\breliga\\b/.test(cl))v.religou=1;if(/\\bqueda\\b/.test(cl))v.quebra=1});
  ob.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true,attributeFilter:['class']})})()"""


async def main():
    erros = []
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1200, 'height': 860})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(500)
        await pg.evaluate(ABRIR, ETAPAS); await pg.wait_for_timeout(400)
        checar(await pg.evaluate("document.querySelectorAll('.sk-hud .hd-morto').length") == 0, 'a moldura começa inteira')

        # ---------- Próximo: o túnel ----------
        await pg.evaluate(OLHAR)
        await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(120)
        agora = await pg.evaluate("""(()=>({tunel:!!document.querySelector('.sk-cria-tunel'),fantasma:document.querySelector('.sk-cria-fantasma')?.textContent.includes('Escolha.'),
          passo:__criacaoRapida.estado().passo,chegando:document.querySelector('.sk-cria-corpo').classList.contains('chegando'),
          real:document.querySelector('.sk-cria-corpo [aria-label="Origem"]')!=null}))()""")
        checar(agora['tunel'] and agora['fantasma'], f'abre o túnel por cima e o passo de antes vai embora: {agora}')
        checar(agora['passo'] == 1 and agora['chegando'] and agora['real'], 'o passo novo já está na tela (aparece no meio do túnel)')
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=os.path.join(SAIDA, 'passagem-1-tunel.png'))
        await pg.wait_for_function("!document.querySelector('.sk-cria-tunel')", timeout=5000)
        await pg.wait_for_timeout(200)
        v = await pg.evaluate("(()=>({t:[...__visto.titulos],a:__visto.apagou,r:__visto.religou,q:__visto.quebra}))()")
        corrompido = [t for t in v['t'] if t not in ('Lifepath', 'Papel')]
        checar(bool(corrompido), f'o título chega corrompido: {corrompido[:3]}')
        checar(await txt(pg, '.sk-cria-corpo h3') == 'Lifepath', 'e termina certo')
        checar(v['a'] == 1 and v['r'] == 1 and v['q'] == 1, f'a energia cai, a rachadura acende e a moldura religa: {v}')
        fim = await pg.evaluate("""(()=>({fantasma:!!document.querySelector('.sk-cria-fantasma'),chegando:document.querySelector('.sk-cria-corpo').classList.contains('chegando'),
          apagada:!!document.querySelector('.sk-cria.apagada'),mortos:document.querySelectorAll('.sk-hud .hd-morto').length,trinca:document.querySelectorAll('.sk-hud .hd-trinca').length,
          desgaste:__criacaoRapida.estado().desgaste}))()""")
        checar(not fim['fantasma'] and not fim['chegando'] and not fim['apagada'], f'no fim limpa tudo: {fim}')
        checar(fim['desgaste'] == 1 and fim['mortos'] == 3 and fim['trinca'] == 0, f'a moldura ganha os primeiros pixels mortos: {fim}')

        # ---------- tocar de novo pula ----------
        await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(150)
        await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(100)
        pulo = await pg.evaluate("(()=>({tunel:!!document.querySelector('.sk-cria-tunel'),passo:__criacaoRapida.estado().passo,h:document.querySelector('.sk-cria-corpo h3').textContent}))()")
        checar(not pulo['tunel'] and pulo['passo'] == 3 and pulo['h'] == 'Pronto', f'tocar de novo durante a passagem pula direto: {pulo}')
        cic = await pg.evaluate("[document.querySelectorAll('.sk-hud .hd-morto').length,document.querySelectorAll('.sk-hud .hd-trinca').length,__criacaoRapida.estado().desgaste]")
        checar(cic == [6, 1, 2], f'o desgaste piora: mais pixels mortos e a rachadura: {cic}')

        # ---------- Voltar: ao contrário ----------
        await pg.click('.sk-cria-rodape button:not(.pri)'); await pg.wait_for_timeout(100)
        volta = await pg.evaluate("(()=>({v:document.querySelector('.sk-cria-corpo').classList.contains('volta'),f:document.querySelector('.sk-cria-fantasma.volta')!=null,d:__criacaoRapida.estado().desgaste}))()")
        checar(volta['v'] and volta['f'] and volta['d'] == 2, f'voltar atravessa ao contrário (e não piora o desgaste): {volta}')
        await pg.wait_for_function("!document.querySelector('.sk-cria-tunel')", timeout=5000)
        await pg.screenshot(path=os.path.join(SAIDA, 'passagem-2-cicatriz.png'))

        # ---------- celular ----------
        await pg.set_viewport_size({'width': 390, 'height': 844}); await pg.wait_for_timeout(300)
        await pg.click('.sk-cria-passos li:first-child button'); await pg.wait_for_timeout(500)
        await pg.screenshot(path=os.path.join(SAIDA, 'passagem-3-celular.png'))
        await pg.wait_for_function("!document.querySelector('.sk-cria-tunel')", timeout=5000)
        larg = await pg.evaluate("[document.documentElement.scrollWidth,innerWidth]")
        checar(larg[0] <= larg[1], f'celular: nada passa da largura {larg}')

        # ---------- menos movimento: sem animação ----------
        ctx2 = await b.new_context(viewport={'width': 1000, 'height': 760}, reduced_motion='reduce')
        await ctx2.route('**/*', handler)
        pg2 = await ctx2.new_page()
        pg2.on('pageerror', lambda e: erros.append(str(e)))
        await pg2.goto('https://ficha.test/index.html#solo=1'); await pg2.wait_for_timeout(1200)
        await pg2.evaluate(IR_FICHA); await pg2.wait_for_timeout(500)
        await pg2.evaluate(ABRIR, ETAPAS); await pg2.wait_for_timeout(300)
        await pg2.click('.sk-cria-rodape .pri'); await pg2.wait_for_timeout(60)
        sem = await pg2.evaluate("(()=>({t:!!document.querySelector('.sk-cria-tunel'),c:document.querySelector('.sk-cria-corpo').classList.contains('chegando'),h:document.querySelector('.sk-cria-corpo h3').textContent}))()")
        checar(not sem['t'] and not sem['c'] and sem['h'] == 'Lifepath', f'com menos movimento, troca direto: {sem}')

        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    print('\ntudo certo' if not FALHAS else f'\n{len(FALHAS)} falha(s)')
    sys.exit(1 if FALHAS else 0)

asyncio.run(main())
