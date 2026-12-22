"""TEMPORÁRIO (sai antes de juntar): página Fichas na tela inteira, parada e rolada até o fim pra direita."""
import asyncio, json, os, re, sys
DEST = sys.argv[1]
sys.argv = ['x', 'ok']
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import handler, lancar, async_playwright, ROOT  # noqa: E402
VERSAO = re.search(r"TERMOS_VERSAO = '([^']+)'", open(os.path.join(ROOT, 'src', 'scripts', 'nucleo', 'termos.js'), encoding='utf-8').read()).group(1)
os.makedirs(DEST, exist_ok=True)
UA_CEL = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
FICHA = {'NOME': 'Red', 'PAPEL': 'Netrunner', 'NIVEL': '4'}
G = [{'id': f'g{i}', 'sistema': 'cpr', 'salvoEm': '2026-12-22T0%d:00:00Z' % i, 'dados': FICHA} for i in range(3)]
TELAS = [('pc', {'width': 1864, 'height': 995}, False), ('celular', {'width': 393, 'height': 852}, True)]
async def rodada(b, nome, tela, cel, escuro):
    suf = nome + ('-escuro' if escuro else '')
    ctx = await b.new_context(viewport=tela, is_mobile=cel, has_touch=cel, user_agent=UA_CEL if cel else None, device_scale_factor=2 if cel else 1)
    await ctx.route('**/*', handler)
    await ctx.add_init_script("try{localStorage.setItem('sk-termos',JSON.stringify({v:%r,ts:1}))}catch(e){}" % VERSAO)
    await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%s');localStorage.setItem('cpr-ficha-v1',%r);if(!localStorage.getItem('sk-fichas-guardadas-v1'))localStorage.setItem('sk-fichas-guardadas-v1',%r)}catch(e){}" % ('1' if escuro else '0', json.dumps(FICHA), json.dumps(G)))
    pg = await ctx.new_page()
    await pg.goto('https://ficha.test/index.html#u=gm&login=1'); await pg.wait_for_timeout(1500)
    try:
        await pg.click('#comu .cm-fichas-op', timeout=3000); await pg.wait_for_timeout(900)
        await pg.screenshot(path=os.path.join(DEST, f'1-pagina-fichas-{suf}.png'))
        await pg.evaluate("(()=>{const c=document.querySelector('#comu .cm-body'); if(c) c.scrollLeft=99999})()"); await pg.wait_for_timeout(500)
        await pg.screenshot(path=os.path.join(DEST, f'2-rolada-pra-direita-{suf}.png'))
        print(suf, 'ok')
    except Exception as e:  # noqa: BLE001
        print(suf, 'não deu:', str(e).splitlines()[0])
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        for nome, tela, cel in TELAS:
            for escuro in (False, True):
                await rodada(b, nome, tela, cel, escuro)
        await b.close()
asyncio.run(main())
