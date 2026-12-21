"""Dump das regras que casam em cada elemento, cena por cena (mesmas cenas do estilos_iguais + extras)."""
import asyncio, mimetypes, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dump_comum import dump
from playwright.async_api import async_playwright
SITE = os.environ['SKETCHER_SITE']
FAKE = open(os.path.join(SITE, 'tests', 'fake_firebase.js'), encoding='utf-8').read()
TERMOS = re.search(r"TERMOS_VERSAO = '([^']+)'", open(os.path.join(SITE, 'src/scripts/nucleo/termos.js'), encoding='utf-8').read()).group(1)
PC = {'width': 1875, 'height': 936}; EM_PE = {'width': 390, 'height': 844}; DEITADO = {'width': 844, 'height': 390}
UA_CEL = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
ARQ = os.path.join(os.environ['SAIDA_DUMP'], 'Livro de teste.pdf')
def pdf(paginas=12):
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', None, b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']; kids = []
    for i in range(1, paginas + 1):
        cs = f'BT /F1 40 Tf 200 400 Td (Pagina {i}) Tj ET'.encode()
        objs.append(b'<< /Length ' + str(len(cs)).encode() + b' >>\nstream\n' + cs + b'\nendstream'); cid = len(objs)
        objs.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {cid} 0 R >>'.encode()); kids.append(len(objs))
    objs[1] = b'<< /Type /Pages /Kids [' + b' '.join(f'{k} 0 R'.encode() for k in kids) + f'] /Count {paginas} >>'.encode()
    out = bytearray(b'%PDF-1.4\n'); pos = []
    for i, o in enumerate(objs, 1): pos.append(len(out)); out += f'{i} 0 obj\n'.encode() + o + b'\nendobj\n'
    xref = len(out); out += f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode()
    for p in pos: out += f'{p:010d} 00000 n \n'.encode()
    out += f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode(); return bytes(out)
open(ARQ, 'wb').write(pdf())
IR_FICHA = ("(()=>{const a=document.querySelector('#comu .cm-app');if(a)a.click();const t=document.querySelectorAll('#menu .tab');if(t[0])t[0].click()})()")
LIVRO = ['__UPLOAD__', "window.__livroAbrir(Object.keys(LIVROS).find(id=>LIVROS[id].local), 3)"]
CRIAR = ['showPage(0)', 'openMenu(true)', "document.getElementById('btn-criar').click()"]
# (nome, tela, escuro, passos, impressão, modo) modo: normal | inicial | termos
CENAS = []
for tn, tela in (('pc', PC), ('em-pe', EM_PE), ('deitado', DEITADO)):
    for esc in (False, True):
        s = '-escuro' if esc else ''
        for n, ps in (('ficha-1', ['showPage(0)']), ('ficha-2', ['showPage(1)']), ('ficha-3', ['showPage(2)']), ('anotacoes', ['showPage(3)']),
                      ('historia', ['showPage(4)']), ('livros', ['showPage(5)']), ('leitor', ['showPage(5)'] + LIVRO), ('menu', ['showPage(0)', 'openMenu(true)']),
                      ('criacao', CRIAR), ('rpg-trocar', ['abrirEscolhaRpg()'])):
            CENAS.append((f'{tn}-{n}{s}', tela, esc, ps, False, 'normal'))
        CENAS.append((f'{tn}-inicial{s}', tela, esc, [], False, 'inicial'))
        CENAS.append((f'{tn}-termos{s}', tela, esc, [], False, 'termos'))
    for n, ps in (('ficha', ['showPage(0)']), ('ficha-2', ['showPage(1)']), ('anotacoes', ['showPage(3)']), ('historia', ['showPage(4)']), ('leitor', ['showPage(5)'] + LIVRO)):
        CENAS.append((f'{tn}-imprimir-{n}', tela, False, ps, True, 'normal'))
    CENAS.append((f'{tn}-menu-fechado', tela, False, ['showPage(0)', "document.querySelectorAll('#menu .fold-body').forEach(f=>f.classList.add('closed'))", 'openMenu(true)'], False, 'normal'))
SO = os.environ.get('CENAS')
if SO: CENAS = [c for c in CENAS if re.search(SO, c[0])]

async def handler(route):
    url = route.request.url
    if 'gstatic.com/firebasejs' in url:
        return await route.fulfill(body=FAKE, content_type='text/javascript', headers={'access-control-allow-origin': '*'})
    if not url.startswith('https://ficha.test/'): return await route.abort()
    path = url.split('https://ficha.test/', 1)[1].split('?')[0].split('#')[0] or 'index.html'
    if path == 'firebase-config.js':
        return await route.fulfill(body='window.FIREBASE_CONFIG={apiKey:"teste",projectId:"x"};', content_type='text/javascript')
    fp = os.path.join(SITE, path)
    if os.path.isfile(fp):
        ct = 'text/javascript' if fp.endswith('.js') else (mimetypes.guess_type(fp)[0] or 'application/octet-stream')
        await route.fulfill(path=fp, content_type=ct)
    else: await route.fulfill(status=404, body='nf')

async def carregar(b, cena):
    nome, tela, escuro, passos, imprimir, modo = cena
    cel = tela is not PC
    ctx = await b.new_context(viewport=tela, is_mobile=cel, has_touch=cel, user_agent=UA_CEL if cel else None, service_workers='block')
    ini = "try{localStorage.setItem('cpr-escuro','%s');" % ('1' if escuro else '0')
    if modo != 'termos': ini += "localStorage.setItem('sk-termos',JSON.stringify({v:%r,ts:1}));" % TERMOS
    if modo != 'inicial': ini += "localStorage.setItem('sk-sistema','cpr');sessionStorage.setItem('sk-pular-rpg','1');"
    await ctx.add_init_script(ini + "}catch(e){}")
    await ctx.route('**/*', handler)
    pg = await ctx.new_page()
    await pg.goto('https://ficha.test/index.html' + ('#u=p1&login=1' if modo == 'termos' else '#solo=1'))
    await pg.wait_for_timeout(1500)
    if modo == 'normal':
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
    for passo in passos:
        if passo == '__UPLOAD__':
            await pg.set_input_files('input[type=file][accept*="pdf"]', ARQ); await pg.wait_for_timeout(2500); continue
        try: await pg.evaluate(passo)
        except Exception as e: print('passo', nome, passo, e)
        await pg.wait_for_timeout(700)
    await pg.wait_for_timeout(2500)
    if imprimir:
        await pg.evaluate("dispatchEvent(new Event('beforeprint'))"); await pg.emulate_media(media='print'); await pg.wait_for_timeout(800)
    await dump(pg, nome)
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for c in CENAS:
            try: await carregar(b, c)
            except Exception as e: print('FALHOU', c[0], e, flush=True)
        await b.close()
asyncio.run(main())
