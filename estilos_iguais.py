"""Compara dois sites gerados (antes/depois) tela por tela: estilos calculados de cada elemento e prints da tela inteira.

    python3 estilos_iguais.py ANTES_DIR DEPOIS_DIR SAIDA_DIR
"""
import asyncio, json, mimetypes, os, re, sys
from playwright.async_api import async_playwright

ANTES, DEPOIS, SAIDA = sys.argv[1:4]
os.makedirs(SAIDA, exist_ok=True)
FAKE = open(os.path.join(DEPOIS, 'tests', 'fake_firebase.js'), encoding='utf-8').read()
TERMOS = re.search(r"TERMOS_VERSAO = '([^']+)'", open(os.path.join(DEPOIS, 'src/scripts/nucleo/termos.js'), encoding='utf-8').read()).group(1)
PC = {'width': 1875, 'height': 936}
EM_PE = {'width': 390, 'height': 844}
DEITADO = {'width': 844, 'height': 390}
UA_CEL = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
PROPS = ['display', 'position', 'top', 'right', 'bottom', 'left', 'z-index', 'width', 'height', 'min-width', 'max-width',
         'min-height', 'max-height', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'padding-top', 'padding-right',
         'padding-bottom', 'padding-left', 'transform', 'zoom', 'flex-wrap', 'flex-direction', 'flex-grow', 'flex-shrink',
         'flex-basis', 'row-gap', 'column-gap', 'grid-template-columns', 'grid-template-rows', 'grid-column-start',
         'grid-row-start', 'align-items', 'justify-content', 'color', 'background-color', 'background-image',
         'background-position', 'background-size', 'background-repeat', 'border-top-width', 'border-right-width',
         'border-bottom-width', 'border-left-width', 'border-top-color', 'border-right-color', 'border-bottom-color',
         'border-left-color', 'border-top-style', 'outline-color', 'outline-style', 'outline-width', 'font-size',
         'font-family', 'font-weight', 'line-height', 'visibility', 'opacity', 'animation-name', 'overflow-x', 'overflow-y',
         'clip-path', 'writing-mode', 'box-shadow', 'text-align', 'pointer-events', 'inset']

DUMP = """(props)=>{const out={};const path=(e)=>{const p=[];while(e&&e.nodeType===1){let i=0,s=e;while((s=s.previousElementSibling))if(s.tagName===e.tagName)i++;
p.unshift(e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+':'+i);e=e.parentElement}return p.join('/')};
for(const e of document.querySelectorAll('body *')){if(e.closest('svg')&&e.tagName.toLowerCase()!=='svg')continue;const cs=getComputedStyle(e);const r=e.getBoundingClientRect();
const v=props.map(p=>cs.getPropertyValue(p));v.push([Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)].join(','));
out[path(e)]=[(e.className&&e.className.baseVal===undefined?String(e.className):''),v]}return out}"""

PDF = None
def pdf(paginas=12):
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', None, b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    kids = []
    for i in range(1, paginas + 1):
        cs = f'BT /F1 40 Tf 200 400 Td (Pagina {i}) Tj ET'.encode()
        objs.append(b'<< /Length ' + str(len(cs)).encode() + b' >>\nstream\n' + cs + b'\nendstream')
        cid = len(objs)
        objs.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {cid} 0 R >>'.encode())
        kids.append(len(objs))
    objs[1] = b'<< /Type /Pages /Kids [' + b' '.join(f'{k} 0 R'.encode() for k in kids) + f'] /Count {paginas} >>'.encode()
    out = bytearray(b'%PDF-1.4\n'); pos = []
    for i, o in enumerate(objs, 1):
        pos.append(len(out)); out += f'{i} 0 obj\n'.encode() + o + b'\nendobj\n'
    xref = len(out)
    out += f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode()
    for p in pos: out += f'{p:010d} 00000 n \n'.encode()
    out += f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode()
    return bytes(out)

ARQ = os.path.join(SAIDA, 'Livro de teste.pdf'); open(ARQ, 'wb').write(pdf())
IR_FICHA = ("(()=>{const a=document.querySelector('#comu .cm-app');if(a)a.click();"
            "const t=document.querySelectorAll('#menu .tab');if(t[0])t[0].click()})()")
LIVRO = ['__UPLOAD__', "window.__livroAbrir(Object.keys(LIVROS).find(id=>LIVROS[id].local), 3)"]

# (nome, tela, escuro, passos, impressão)
CENAS = []
for tela_n, tela in (('pc', PC), ('em-pe', EM_PE), ('deitado', DEITADO)):
    for esc in (False, True):
        s = '-escuro' if esc else ''
        CENAS += [
            (f'{tela_n}-ficha-1{s}', tela, esc, ['showPage(0)'], False),
            (f'{tela_n}-anotacoes{s}', tela, esc, ['showPage(3)'], False),
            (f'{tela_n}-historia{s}', tela, esc, ['showPage(4)'], False),
            (f'{tela_n}-livros{s}', tela, esc, ['showPage(5)'], False),
            (f'{tela_n}-leitor{s}', tela, esc, ['showPage(5)'] + LIVRO, False),
            (f'{tela_n}-menu{s}', tela, esc, ['showPage(0)', 'openMenu(true)'], False),
        ]
    CENAS += [
        (f'{tela_n}-imprimir-ficha', tela, False, ['showPage(0)'], True),
        (f'{tela_n}-imprimir-anotacoes', tela, False, ['showPage(3)'], True),
        (f'{tela_n}-imprimir-leitor', tela, False, ['showPage(5)'] + LIVRO, True),
    ]
CENAS += [('deitado-menu-fechado', DEITADO, False, ['showPage(0)', "document.querySelectorAll('#menu .fold-body').forEach(f=>f.classList.add('closed'))", 'openMenu(true)'], False),
          ('em-pe-menu-fechado', EM_PE, False, ['showPage(0)', "document.querySelectorAll('#menu .fold-body').forEach(f=>f.classList.add('closed'))", 'openMenu(true)'], False),
          ('pc-menu-fechado', PC, False, ['showPage(0)', "document.querySelectorAll('#menu .fold-body').forEach(f=>f.classList.add('closed'))", 'openMenu(true)'], False)]
CRIAR = ['showPage(0)', 'openMenu(true)', "document.getElementById('btn-criar').click()"]
for tela_n, tela in (('pc', PC), ('em-pe', EM_PE), ('deitado', DEITADO)):
    for esc in (False, True):
        s = '-escuro' if esc else ''
        CENAS += [
            (f'{tela_n}-ficha-2{s}', tela, esc, ['showPage(1)'], False),
            (f'{tela_n}-ficha-3{s}', tela, esc, ['showPage(2)'], False),
            (f'{tela_n}-criacao{s}', tela, esc, CRIAR, False),
            (f'{tela_n}-trocar-rpg{s}', tela, esc, ['abrirEscolhaRpg()'], False),
            (f'{tela_n}-inicial{s}', tela, esc, ['__INICIAL__'], False),
            (f'{tela_n}-termos{s}', tela, esc, ['__TERMOS__'], False),
        ]
    CENAS += [(f'{tela_n}-imprimir-ficha-escuro', tela, True, ['showPage(0)'], True),
              (f'{tela_n}-imprimir-historia', tela, False, ['showPage(4)'], True)]
SEM_SCOPE = os.environ.get('SEM_SCOPE') == '1'
SO = os.environ.get('CENAS')
if SO: CENAS = [c for c in CENAS if re.search(SO, c[0])]


def handler_para(root):
    async def handler(route):
        url = route.request.url
        if 'gstatic.com/firebasejs' in url:
            return await route.fulfill(body=FAKE, content_type='text/javascript', headers={'access-control-allow-origin': '*'})
        if not url.startswith('https://ficha.test/'):
            return await route.abort()
        path = url.split('https://ficha.test/', 1)[1].split('?')[0].split('#')[0] or 'index.html'
        if path == 'firebase-config.js':
            return await route.fulfill(body='window.FIREBASE_CONFIG={apiKey:"teste",projectId:"x"};', content_type='text/javascript')
        fp = os.path.join(root, path)
        if os.path.isfile(fp):
            ct = 'text/javascript' if fp.endswith('.js') else (mimetypes.guess_type(fp)[0] or 'application/octet-stream')
            await route.fulfill(path=fp, content_type=ct)
        else:
            await route.fulfill(status=404, body='nf')
    return handler


async def carregar(b, root, cena, foto):
    nome, tela, escuro, passos, imprimir = cena
    modo = 'inicial' if '__INICIAL__' in passos else 'termos' if '__TERMOS__' in passos else 'normal'
    passos = [p for p in passos if not p.startswith('__INICIAL') and not p.startswith('__TERMOS')]
    cel = tela is not PC
    ctx = await b.new_context(viewport=tela, is_mobile=cel, has_touch=cel, user_agent=UA_CEL if cel else None, service_workers='block')
    ini = "try{localStorage.setItem('cpr-escuro','%s');" % ('1' if escuro else '0')
    if modo != 'termos': ini += "localStorage.setItem('sk-termos',JSON.stringify({v:%r,ts:1}));" % TERMOS
    if modo != 'inicial': ini += "localStorage.setItem('sk-sistema','cpr');sessionStorage.setItem('sk-pular-rpg','1');"
    if SEM_SCOPE and root == DEPOIS: ini += "localStorage.setItem('sk-sem-scope','1');"
    await ctx.add_init_script(ini + "}catch(e){}")
    await ctx.route('**/*', handler_para(root))
    pg = await ctx.new_page()
    erros = []
    pg.on('pageerror', lambda e: erros.append(str(e)))
    await pg.goto('https://ficha.test/index.html' + ('#u=p1&login=1' if modo == 'termos' else '#solo=1'))
    await pg.wait_for_timeout(1500)
    if modo == 'normal':
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
    if SEM_SCOPE and root == DEPOIS:
        usa = await pg.evaluate("[...document.querySelectorAll('link[rel=stylesheet]')].map(l=>l.getAttribute('href')).join(' ')")
        if 'sem-scope' not in usa: erros.append('não carregou a versão sem @scope: ' + usa)
    for passo in passos:
        if passo == '__UPLOAD__':
            await pg.set_input_files('input[type=file][accept*="pdf"]', ARQ); await pg.wait_for_timeout(2500)
            continue
        try:
            await pg.evaluate(passo)
        except Exception as e:
            erros.append(f'{passo}: {e}')
        await pg.wait_for_timeout(700)
    await pg.wait_for_timeout(3500)
    await pg.evaluate("(()=>{const s=document.getElementById('savestatus');if(s&&/\\d\\d:\\d\\d/.test(s.textContent))s.textContent=s.textContent.replace(/\\d\\d:\\d\\d/,'12:00')})()")
    if imprimir:
        await pg.evaluate("dispatchEvent(new Event('beforeprint'))")
        await pg.emulate_media(media='print')
        await pg.wait_for_timeout(800)
    dados = await pg.evaluate(DUMP, PROPS)
    if foto:
        await pg.screenshot(path=foto, full_page=imprimir)
    await ctx.close()
    return dados, erros


def diferencas(a, b):
    out = []
    for k in sorted(set(a) | set(b)):
        if k not in a or k not in b:
            out.append((k, '(elemento só em um lado)', '', '')); continue
        (ca, va), (cb, vb) = a[k], b[k]
        for i, (x, y) in enumerate(zip(va, vb)):
            if x != y:
                out.append((k, ca, (PROPS + ['caixa'])[i], f'{x} -> {y}'))
    return out


async def main():
    rel = {}
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for cena in CENAS:
            nome = cena[0]
            FOTOS = os.environ.get('SEM_FOTOS') != '1'
            a1, e1 = await carregar(b, ANTES, cena, os.path.join(SAIDA, f'{nome}-antes.png') if FOTOS else None)
            a2, _ = await carregar(b, ANTES, cena, None)
            d, e2 = await carregar(b, DEPOIS, cena, os.path.join(SAIDA, f'{nome}-depois.png') if FOTOS else None)
            ruido = {(k, pr) for k, _, pr, _ in diferencas(a1, a2)}
            dif = [x for x in diferencas(a1, d) if (x[0], x[2]) not in ruido]
            rel[nome] = {'elementos': len(a1), 'ruido': len(ruido), 'diferencas': dif, 'erros_antes': e1, 'erros_depois': e2}
            print(f'{nome}: {len(a1)} elementos, {len(dif)} diferenças, ruído {len(ruido)}', flush=True)
        await b.close()
    json.dump(rel, open(os.path.join(SAIDA, 'relatorio.json'), 'w'), ensure_ascii=False, indent=1)
    with open(os.path.join(SAIDA, 'relatorio.txt'), 'w') as f:
        tot = 0
        for nome, r in rel.items():
            tot += len(r['diferencas'])
            f.write(f"## {nome}: {r['elementos']} elementos, {len(r['diferencas'])} diferenças (ruído ignorado: {r['ruido']})\n")
            for e in r['erros_antes'] + r['erros_depois']:
                f.write(f'  ERRO {e}\n')
            for k, c, pr, v in r['diferencas'][:200]:
                f.write(f'  {k}  .{c}  {pr}: {v}\n')
        f.write(f'\nTOTAL {tot} diferenças em {len(rel)} telas\n')
    print('pronto')

if __name__ == '__main__':
    asyncio.run(main())
