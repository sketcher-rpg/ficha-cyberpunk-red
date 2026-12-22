"""TEMPORÁRIO: antes e depois da página Fichas, com o site de verdade. SKETCHER_SITE=<pasta> python3 prints.py <saida> antes|depois"""
import asyncio, json, os, subprocess, sys
DEST, QUAL = os.path.abspath(sys.argv[1]), sys.argv[2]
sys.argv = ['x', 'ok']
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.environ['SKETCHER_SITE'], 'tests'))
from apoio import handler, lancar, async_playwright  # noqa: E402
FOTO = json.loads(subprocess.check_output(['node', os.path.join(AQUI, 'fotos.mjs')]))
os.makedirs(DEST, exist_ok=True)
UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
TEMAS = {'escuro': ('1', '#593777', '#8ea0fb'), 'claro': ('0', '#cf2b21', '#fcee0a'), 'amarelo': ('1', '#f2a900', '#00f0ff')}
F = [('RED', 'Netrunner', 4, '2026-12-22T01:11', 'a'), ('RED', 'Netrunner', 4, '2026-12-22T00:54', None), ('RED', 'Netrunner', 4, '2026-12-22T00:42', None), ('Yuii Tanaka', 'Solo', 4, '2026-12-21T22:30', 'b'),
     ('Doc Brasa', 'Medtech', 5, '2026-12-19T20:05', None), ('Kira Volt', 'Fixer', 3, '2026-12-14T23:48', 'c')]
M = [('Pixel', 'Netrunner'), ('Noa Reis', 'Rockerboy'), ('Sargento Okada', 'Lawman'), ('Tio Ferrugem', 'Tech'), ('Lince', 'Nomad'), ('Marta Aço', 'Exec'), ('Mina Sakura Albuquerque', 'Rockerboy'), ('Íris', 'Fixer'), ('Corvo', 'Solo'), ('Neve', 'Netrunner'), ('Tito', 'Media'), ('Carbono', 'Exec'), ('Dália', 'Media'), ('Gancho', 'Solo'), ('Sombra', 'Lawman'), ('', '')]
MUITAS = F + [(n, p, 4 if p else '', f'2026-12-{13 - i // 2:02d}T1{i % 10}:20', [None, 'b', None, 'c', None][i % 5]) for i, (n, p) in enumerate(M)]
LONGA = [('Mina Sakura Albuquerque', 'Rockerboy', 4, '2026-12-22T01:11', 'c')] + F[1:]
MEDIA = [('Doc Brasa', 'Medtech', 5, '2026-12-22T01:11', None)] + F[1:]


def guard(l):
    return [{'id': f'g{i}', 'sistema': 'cpr', 'salvoEm': d + ':00', 'dados': dict({'NOME': n, 'PAPEL': p, 'NIVEL': str(v)}, **({'__img': FOTO[f]} if f else {}))} for i, (n, p, v, d, f) in enumerate(l)]


ESTADOS = {'cheio': (F, [])}
XX = { 'uma-marcada': (F, [3]), 'tres-marcadas': (F, [0, 3, 1]), 'menu': (F, []), 'menu-capa': (F, []), 'vazia': ([], []), 'uma-ficha': (F[:1], []), 'muitas': (MUITAS, []), 'muitas-rolada': (MUITAS, [8, 9, 12]), 'nome-longo': (LONGA, []), 'nome-medio': (MEDIA, [])}
CONF = """() => { const W = innerWidth, r = [], q = (e) => `${e.tagName.toLowerCase()}.${String(e.className).replace(/ /g, '.')} "${(e.textContent || '').trim().slice(0, 24)}"`;
  const t = [...document.querySelectorAll('.cm-fx *')].filter((e) => e.getClientRects().length && !e.closest('.cm-fx-fala,.cm-fx-status'));
  for (const e of t) { const c = e.getBoundingClientRect(); if ((c.right > W + 1 || c.left < -1) && !e.closest('.cm-fx-foto')) r.push('fora ' + q(e));
    if (e.clientWidth && (e.scrollWidth > e.clientWidth + 1 || (e.scrollHeight > e.clientHeight + 6 && e.matches('b,h2'))) && /(hidden|clip)/.test(getComputedStyle(e).overflowX) && !e.matches('.cm-fx-foto,.cm-fx-capa')) r.push('cortado ' + q(e)); }
  const men = document.querySelector('.cm-fx-menu'), bs = t.filter((e) => e.matches('button') && !e.closest('.cm-fx-menu') && !e.closest('.cm-fx-barra'));
  if (!men) bs.forEach((x, i) => bs.slice(i + 1).forEach((y) => { const a = x.getBoundingClientRect(), z = y.getBoundingClientRect(); if (Math.min(a.right, z.right) - Math.max(a.left, z.left) > 1 && Math.min(a.bottom, z.bottom) - Math.max(a.top, z.top) > 1) r.push(`sobre ${q(x)} / ${q(y)}`); }));
  if (men) { const m = men.getBoundingClientRect(); if (m.left < 0 || m.right > W || m.top < 0 || m.bottom > innerHeight + 1) r.push('menu fora da tela'); }
  const cb = document.querySelector('#comu .cm-body'); if (cb.scrollWidth > cb.clientWidth + 1) r.push(`rola de lado ${cb.scrollWidth}>${cb.clientWidth}`);
  return { achados: [...new Set(r)], altura: innerHeight + cb.scrollHeight - cb.clientHeight }; }"""


async def main():
    rel = {}
    async with async_playwright() as p:
        b = await lancar(p)
        async def tela(ap, w, h, cel):
            for tema, (esc, cor, dest) in TEMAS.items():
                if ap in ('pequeno', 'estreito', 'deitado') and tema != 'escuro':
                    continue
                for st, (l, marc) in ESTADOS.items():
                    if QUAL == 'antes' and st not in ('cheio', 'vazia', 'muitas'):
                        continue
                    if tema != 'escuro' and st not in ('cheio', 'uma-marcada', 'tres-marcadas'):
                        continue
                    ctx = await b.new_context(viewport={'width': w, 'height': h}, is_mobile=cel, has_touch=cel, user_agent=UA if cel else None, device_scale_factor=2 if ap == 'celular' else 1, timezone_id='America/Sao_Paulo')
                    await ctx.route('**/*', handler)
                    fj = json.dumps({} if st == 'vazia' else {'NOME': 'red'})
                    await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%s');localStorage.setItem('cpr-tema-v2','%s');localStorage.setItem('cpr-destaque','%s');localStorage.setItem('cpr-ficha-v1',%s);localStorage.setItem('sk-fichas-guardadas-v1',%s)}catch(e){}" % (esc, cor, dest, json.dumps(fj), json.dumps(json.dumps(guard(l)))))
                    await ctx.add_init_script("(()=>{const o=Storage.prototype.setItem;window.__log=['ini '+(localStorage.getItem('cpr-ficha-v1')||'').slice(0,40)];Storage.prototype.setItem=function(k,v){if(k==='cpr-ficha-v1')__log.push(performance.now()+' '+String(v).slice(0,40)+' '+new Error().stack.split('\\n').slice(1,7).join(' | '));return o.call(this,k,v)}})()")
                    pg = await ctx.new_page(); pg.on('pageerror', lambda e: print('ERRO', e))
                    await pg.goto('https://ficha.test/index.html#u=p1&login=1'); await pg.wait_for_timeout(1700)
                    await pg.click('#comu .cm-fichas-op'); await pg.wait_for_timeout(500)
                    for i in marc:
                        await pg.evaluate("""(i)=>{const f=document.querySelector(`[data-fx=g${i}]`);const on=document.querySelector('.cm-fx-barra');if(!on){f.querySelector('.cm-fx-pts').click();[...f.querySelectorAll('.cm-fx-menu button')].find(b=>b.textContent==='Marcar').click()}else (f.querySelector('.cm-fx-abre')||f).click()}""", i)
                    if st == 'menu':
                        await pg.click('[data-fx=g2] .cm-fx-pts')
                    if st == 'menu-capa':
                        await pg.click('[data-fx=g0] .cm-fx-pts')
                    if st == 'muitas-rolada':
                        await pg.evaluate("document.querySelector('#comu .cm-body').scrollTop=640")
                    await pg.evaluate("document.activeElement&&document.activeElement.blur()")
                    if not cel:
                        await pg.mouse.move(700, 30)
                    await pg.wait_for_timeout(300)
                    nome = f'{QUAL}-{st}-{ap}-{tema}'
                    r = await pg.evaluate(CONF); rel[nome] = r
                    if st == 'cheio' and tema == 'escuro':
                        r['ficha'] = await pg.evaluate("({log:window.__log,ls:(localStorage.getItem('cpr-ficha-v1')||'').slice(0,80),b:__backup.montarBackup('cpr').ficha.NOME,campo:(document.querySelector('[data-f=NOME]')||{}).value,remota:!!window.__fichaRemota})")
                    if st != 'muitas-rolada' and ap != 'deitado' and r['altura'] > h + 1:
                        await pg.set_viewport_size({'width': w, 'height': r['altura']}); await pg.wait_for_timeout(200)
                    await pg.screenshot(path=os.path.join(DEST, nome + '.png'))
                    await ctx.close()
        await asyncio.gather(*[tela(*t) for t in (('pc', 1600, 900, False), ('celular', 390, 844, True), ('pequeno', 1100, 700, False), ('estreito', 340, 700, True), ('deitado', 844, 390, True))])
        await b.close()
    json.dump(rel, open(os.path.join(DEST, f'conferencia-{QUAL}.json'), 'w'), ensure_ascii=False, indent=1)

asyncio.run(main())
