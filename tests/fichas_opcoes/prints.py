"""TEMPORÁRIO: prints dos desenhos da página Fichas, em cima do site de verdade. python3 prints.py <saida>"""
import asyncio, json, os, sys
DEST = os.path.abspath(sys.argv[1]); SO = os.environ.get('SO', '')
sys.argv = ['x', 'ok']
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(AQUI))
from apoio import handler, lancar, async_playwright  # noqa: E402
JS = open(os.path.join(AQUI, 'opcoes.js'), encoding='utf-8').read()
CSS = open(os.path.join(AQUI, 'opcoes.css'), encoding='utf-8').read()
os.makedirs(DEST, exist_ok=True)
OPS = [int(x) for x in SO.split(',')] if SO else [10]
UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
TEMAS = {'escuro': ('1', '#593777', '#8ea0fb'), 'claro': ('0', '#cf2b21', '#fcee0a')}


async def main():
    rel = {}
    async with async_playwright() as p:
        b = await lancar(p)
        for ap, w, h, cel in (('pc', 1600, 900, False), ('celular', 390, 844, True)):
            for tema, (esc, cor, dest) in TEMAS.items():
                ctx = await b.new_context(viewport={'width': w, 'height': h}, is_mobile=cel, has_touch=cel, user_agent=UA if cel else None, device_scale_factor=2 if cel else 1)
                await ctx.route('**/*', handler)
                await ctx.add_init_script(f"try{{localStorage.setItem('cpr-escuro','{esc}');localStorage.setItem('cpr-tema-v2','{cor}');localStorage.setItem('cpr-destaque','{dest}')}}catch(e){{}}")
                pg = await ctx.new_page(); pg.on('pageerror', lambda e: print('ERRO', e))
                await pg.goto('https://ficha.test/index.html#u=p1&login=1'); await pg.wait_for_timeout(2500)
                await pg.click('#comu .cm-fichas-op'); await pg.wait_for_timeout(700)
                await pg.add_style_tag(content=CSS); await pg.add_script_tag(content=JS)
                for op in OPS:
                    for st in (('cheio', 'acao', 'vazia', 'uma', 'muitas') + (('trazer',) if op in (2, 4, 6) else ()) if tema == 'escuro' else ('cheio',)) if op < 9 else ('cheio', 'marcadas', 'umamarc', 'muitas') if op == 10 else ('cheio', 'acao', 'marcadas', 'trazer', 'vazia', 'uma', 'muitas', 'rolou') + (('menu',) if cel else ()):
                        await pg.set_viewport_size({'width': w, 'height': h})
                        await pg.evaluate('([o,s,c])=>__fo(o,s,c)', [op, st, cel]); await pg.wait_for_timeout(150)
                        alt = await pg.evaluate("(()=>{const b=document.querySelector('#comu .cm-body');return b.scrollHeight-b.clientHeight})()")
                        if alt > 1 and st not in ('muitas', 'rolou'):
                            await pg.set_viewport_size({'width': w, 'height': h + alt}); await pg.wait_for_timeout(150)
                        nome = f'{op}-{st}-{ap}-{tema}'
                        r = await pg.evaluate('__foConferir()')
                        rel[nome] = {'altura': h + max(0, alt), 'achados': r}
                        await pg.screenshot(path=os.path.join(DEST, nome + '.png'))
                await ctx.close()
        await b.close()
    json.dump(rel, open(os.path.join(DEST, 'conferencia.json'), 'w'), ensure_ascii=False, indent=1)

asyncio.run(main())
