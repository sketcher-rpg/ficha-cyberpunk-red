"""Memória do navegador cheia (nucleo/aviso-cheio.js): quando a ficha ou as anotações param de salvar, a faixa aparece embaixo
da barra (celular em pé, deitado e PC), sem sair da tela e com letra que dá pra ler no claro e no escuro; o botão baixa a cópia
com o que está na tela, mesmo o que não coube no navegador; quando volta a caber, tudo é gravado e a faixa some sozinha."""
import asyncio
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

falhas = []
ENCHER = "(()=>{let n=4e6;localStorage.setItem('lixo','');while(n>=1){try{localStorage.setItem('lixo',localStorage.getItem('lixo')+'x'.repeat(n))}catch(e){n=Math.floor(n/2)}}})()"
FAIXA = """(()=>{const f=document.querySelector('.av-cheio');if(!f||f.hidden)return null;
  const r=f.getBoundingClientRect(),b=f.querySelector('button'),q=b.getBoundingClientRect(),t=document.querySelector('.toolbar').getBoundingClientRect();
  const cor=(c)=>{const x=document.createElement('canvas').getContext('2d');x.fillStyle=c;x.fillRect(0,0,1,1);return [...x.getImageData(0,0,1,1).data].slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4})};
  const luz=(c)=>{const [a,d,e]=cor(c);return .2126*a+.7152*d+.0722*e},razao=(a,d)=>{const x=luz(a),y=luz(d);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
  const e=getComputedStyle(f),g=getComputedStyle(b),m=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);
  return {tit:f.querySelector('b').textContent,txt:f.querySelector('span').textContent,bt:b.textContent,
    dentro:r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&q.right<=innerWidth,encosta:Math.abs(r.top-t.bottom)<2,
    alt:Math.round(r.height),toca:m===b,dedo:q.height>=44,letra:+razao(e.color,e.backgroundColor).toFixed(1),botao:+razao(g.color,g.backgroundColor).toFixed(1)}})()"""
FICHA = "JSON.parse(localStorage.getItem('cpr-ficha-v1')||'{}').NOME"
NOTAS = "localStorage.getItem(Object.keys(localStorage).find(k=>/notas/.test(k))||'')||''"
CEL = dict(is_mobile=True, has_touch=True, device_scale_factor=2, user_agent='Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36')


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHOU ') + msg)
    if not ok:
        falhas.append(msg)


async def volta(b, nome, tam, escuro, cel):
    ctx = await b.new_context(viewport={'width': tam[0], 'height': tam[1]}, accept_downloads=True, **(CEL if cel else {}))
    await ctx.route('**/*', handler)
    await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%d')}catch(e){}" % escuro)
    pg = await ctx.new_page(); erros = []; pg.on('pageerror', lambda e: erros.append(str(e)))
    await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200); await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
    escrever = "(t)=>{const e=document.querySelector('[data-f=\"NOME\"]');e.value=t;e.dispatchEvent(new Event('input',{bubbles:true}))}"
    await pg.evaluate(escrever, 'Kira'); await pg.wait_for_timeout(700)
    checar(await pg.evaluate(FICHA) == 'Kira' and await pg.evaluate(FAIXA) is None, f'{nome}: com espaço, salva e não avisa')
    await pg.evaluate(ENCHER)
    longo = 'Kira Navalha ' + 'z' * 400
    await pg.evaluate(escrever, longo); await pg.wait_for_timeout(700)
    f = await pg.evaluate(FAIXA); print(nome, f)
    checar(await pg.evaluate(FICHA) == 'Kira', f'{nome}: a memória está mesmo cheia')
    checar(bool(f) and f['tit'] == 'A ficha não está salvando' and 'encheu' in f['txt'], f'{nome}: a faixa diz o que parou de salvar')
    if not f:
        await ctx.close(); return
    checar(f['dentro'] and f['toca'] and f['dedo'], f'{nome}: a faixa cabe na tela e o botão dá pra tocar')
    checar(nome == 'deitado' or f['encosta'], f'{nome}: fica encostada na barra')
    checar(f['letra'] >= 4.5 and f['botao'] >= 4.5, f'{nome}: dá pra ler a letra e o botão')
    await pg.screenshot(path=os.path.join(SAIDA, f'cheio_{nome}.png'))
    if nome != 'deitado':
        await pg.evaluate("scrollTo(0,500)"); await pg.wait_for_timeout(300)
        g = await pg.evaluate(FAIXA)
        checar(g['encosta'] and g['toca'], f'{nome}: rolando a página, continua embaixo da barra')
    # as anotações também
    await pg.evaluate("showPage(3)"); await pg.wait_for_timeout(900)
    await pg.evaluate("(t)=>{const e=document.querySelector('#npedit');e.innerHTML='<div>'+t+'</div>';e.dispatchEvent(new Event('input',{bubbles:true}))}", 'pista ' + 'w' * 4000)
    await pg.wait_for_timeout(1000)
    f = await pg.evaluate(FAIXA)
    checar(f['tit'] == 'A ficha e as anotações não estão salvando', f'{nome}: junta as anotações no mesmo aviso ({f["tit"]})')
    # a cópia tem o que não coube
    async with pg.expect_download() as d:
        await pg.click('.av-cheio button')
    arq = json.load(open(await (await d.value).path(), encoding='utf-8'))
    checar(arq['app'] == 'cpr-ficha' and arq['ficha']['NOME'] == longo and 'pista w' in json.dumps(arq['notas']), f'{nome}: a cópia baixada tem a ficha e as anotações da tela')
    f = await pg.evaluate(FAIXA)
    checar(f['txt'].startswith('Cópia baixada às') and f['bt'] == 'Baixar de novo', f'{nome}: diz que baixou e continua avisando')
    # abriu espaço: na próxima gravação da ficha, as anotações vão junto
    await pg.evaluate("localStorage.removeItem('lixo')")
    await pg.evaluate(escrever, longo + '!'); await pg.wait_for_timeout(1300)
    checar(await pg.evaluate(FICHA) == longo + '!' and 'pista w' in await pg.evaluate(NOTAS), f'{nome}: com espaço de novo, grava a ficha e as anotações')
    checar(await pg.evaluate(FAIXA) is None, f'{nome}: e a faixa some')
    print('errors', erros)
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        await volta(b, 'celular claro', (360, 740), 0, True)
        await volta(b, 'celular escuro', (393, 852), 1, True)
        await volta(b, 'deitado', (852, 393), 1, True)
        await volta(b, 'pc', (1400, 900), 0, False)
        await b.close()
    print('FALHOU: ' + '; '.join(falhas) if falhas else 'tudo certo')
    sys.exit(1 if falhas else 0)
asyncio.run(main())
