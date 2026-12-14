"""Livro no celular: virar de deitado pra em pé (e de volta) não perde a página. A altura das páginas muda e o
navegador às vezes zera a rolagem: o leitor volta pra página em que estava."""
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


def pdf(paginas=60):
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', None, b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    kids = []
    for i in range(1, paginas + 1):
        cs = f'BT /F1 40 Tf 200 400 Td (Pagina {i}) Tj ET'.encode()
        objs.append(b'<< /Length ' + str(len(cs)).encode() + b' >>\nstream\n' + cs + b'\nendstream')
        cid = len(objs)
        objs.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {cid} 0 R >>'.encode())
        kids.append(len(objs))
    objs[1] = b'<< /Type /Pages /Kids [' + b' '.join(f'{k} 0 R'.encode() for k in kids) + f'] /Count {paginas} >>'.encode()
    out = bytearray(b'%PDF-1.4\n')
    pos = []
    for i, o in enumerate(objs, 1):
        pos.append(len(out))
        out += f'{i} 0 obj\n'.encode() + o + b'\nendobj\n'
    xref = len(out)
    out += f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode()
    for p in pos:
        out += f'{p:010d} 00000 n \n'.encode()
    out += f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode()
    return bytes(out)


PAG = "[document.querySelector('#lvb-pg')?.value||'',document.querySelector('#lv-page').value]"


async def main():
    erros = []
    arq = os.path.join(SAIDA, 'Livro para girar.pdf')
    open(arq, 'wb').write(pdf())
    async with async_playwright() as p:
        b = await lancar(p)
        c = await b.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=2)
        await c.route('**/*', handler)
        pg = await c.new_page()
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
        await pg.evaluate("showPage(5)"); await pg.wait_for_timeout(600)
        await pg.set_input_files('input[type=file][accept*="pdf"]', arq); await pg.wait_for_timeout(2500)
        await pg.evaluate("window.__livroAbrir(Object.keys(LIVROS).find(id=>LIVROS[id].local), 30)"); await pg.wait_for_timeout(2500)
        checar(await pg.evaluate(PAG) == ['30', '30'], f'abre na página 30: {await pg.evaluate(PAG)}')

        # em pé, com o navegador zerando a rolagem no meio da virada
        await pg.set_viewport_size({'width': 390, 'height': 844})
        await pg.evaluate("document.querySelector('.lv-view, #lv-view').scrollTop=0")
        await pg.wait_for_timeout(1500)
        checar(await pg.evaluate(PAG) == ['30', '30'], f'em pé continua na página 30: {await pg.evaluate(PAG)}')
        await pg.set_viewport_size({'width': 844, 'height': 390}); await pg.wait_for_timeout(1500)
        checar(await pg.evaluate(PAG) == ['30', '30'], f'deitado de novo, página 30: {await pg.evaluate(PAG)}')
        # e rolar depois de virar continua trocando a página
        await pg.evaluate("(()=>{const v=document.querySelector('.lv-view, #lv-view');v.scrollTop+=v.querySelector('.lv-stack img[data-pg=\"31\"]').offsetTop-v.querySelector('.lv-stack img[data-pg=\"30\"]').offsetTop})()")
        await pg.wait_for_timeout(600)
        checar(await pg.evaluate(PAG) == ['31', '31'], f'rolar depois continua acompanhando: {await pg.evaluate(PAG)}')
        checar(not erros, f'sem erros na página: {erros[:3]}')
        await b.close()
    if FALHAS:
        print('FALHOU:', len(FALHAS)); sys.exit(1)
    print('TUDO OK')

asyncio.run(main())
