"""TEMPORÁRIO: antes e depois do menu da conta ("Suas fichas"). SKETCHER_SITE=<pasta> python3 painel.py <saida> antes|depois"""
import asyncio, json, os, sys
DEST, QUAL = os.path.abspath(sys.argv[1]), sys.argv[2]
sys.argv = ['x', 'ok']
sys.path.insert(0, os.path.join(os.environ['SKETCHER_SITE'], 'tests'))
from apoio import handler, lancar, async_playwright, IR_FICHA  # noqa: E402
os.makedirs(DEST, exist_ok=True)
UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
TEMAS = {'escuro': ('1', '#593777', '#8ea0fb'), 'claro': ('0', '#cf2b21', '#fcee0a')}
F = ['RED', 'Yuii Tanaka', 'Doc Brasa', 'Kira Volt', 'Pixel', 'Noa Reis']
LISTAS = {'ficha': F, 'entrada': F, 'vazia': [], 'longa': ['Maximiliano Augusto Albuquerque de Night City Terceiro'] + F}
MEDE = """() => { const p = document.getElementById('cm-conta-painel'), r = p.getBoundingClientRect(), s = [...p.querySelectorAll('.cm-conta-rpg')];
  return { painel: [r.left, r.top, r.right, r.bottom].map(Math.round), rola: [p.scrollWidth, p.clientWidth, p.scrollHeight, p.clientHeight],
    blocos: s.map((x) => [...x.querySelectorAll('b,small,button')].map((e) => { const c = e.getBoundingClientRect(); return [e.textContent, Math.round(c.left), Math.round(c.top), Math.round(c.width), Math.round(c.height)]; })) }; }"""


async def main():
    rel = {}
    async with async_playwright() as p:
        b = await lancar(p)

        async def tela(ap, w, h, cel):
            for tema, (esc, cor, dest) in TEMAS.items():
                for st, nomes in LISTAS.items():
                    if (QUAL == 'antes' and st not in ('ficha', 'entrada')) or (ap in ('estreito', 'deitado') and tema == 'claro'):
                        continue
                    g = [{'id': f'g{i}', 'sistema': 'cpr', 'salvoEm': f'2026-12-{22 - i:02d}T01:11:00', 'dados': {'NOME': n, 'PAPEL': 'Netrunner', 'NIVEL': '4'}} for i, n in enumerate(nomes)]
                    ctx = await b.new_context(viewport={'width': w, 'height': h}, is_mobile=cel, has_touch=cel, user_agent=UA if cel else None, device_scale_factor=2 if ap == 'celular' else 1, timezone_id='America/Sao_Paulo')
                    await ctx.route('**/*', handler)
                    await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%s');localStorage.setItem('cpr-tema-v2','%s');localStorage.setItem('cpr-destaque','%s');localStorage.setItem('sk-fichas-guardadas-v1',%s)}catch(e){}" % (esc, cor, dest, json.dumps(json.dumps(g))))
                    pg = await ctx.new_page(); pg.on('pageerror', lambda e: print('ERRO', e))
                    await pg.goto('https://ficha.test/index.html#u=p1&login=1'); await pg.wait_for_timeout(1700)
                    if st == 'ficha':
                        await pg.click('.sk-escolha.player'); await pg.wait_for_timeout(500)
                        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(900)
                        await pg.fill('[data-f="NOME"]', 'RED')
                    for c in await pg.locator('.cm-conta').all():
                        if await c.is_visible():
                            await c.click(); break
                    await pg.wait_for_timeout(1500)
                    nome = f'painel-{QUAL}-{st}-{ap}-{tema}'
                    rel[nome] = await pg.evaluate(MEDE)
                    if cel:  # no celular o menu rola: mostra o RPG e o que vem embaixo dele
                        await pg.evaluate("() => { const p = document.getElementById('cm-conta-painel'), x = p.querySelector('.cm-conta-rpg'); p.scrollTop += x.getBoundingClientRect().top - p.getBoundingClientRect().top - p.clientHeight / 3; }")
                        await pg.wait_for_timeout(200)
                    await pg.mouse.move(w // 2, h - 4); await pg.wait_for_timeout(250)
                    await pg.screenshot(path=os.path.join(DEST, nome + '.png'))
                    await ctx.close()
        await asyncio.gather(*[tela(*t) for t in (('pc', 1600, 900, False), ('celular', 390, 844, True), ('estreito', 320, 640, True), ('deitado', 844, 390, True))])
        await b.close()
    json.dump(rel, open(os.path.join(DEST, f'painel-{QUAL}.json'), 'w'), ensure_ascii=False, indent=1)

asyncio.run(main())
# Tue Dec 22 05:33:04 UTC 2026
