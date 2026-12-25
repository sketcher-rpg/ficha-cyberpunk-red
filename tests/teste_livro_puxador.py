"""Livro no celular: o puxador grande na borda direita (a "barra de descer página"). Arrastar desce e sobe o livro
com a página num balão; tocar no trilho pula pra lá. Só no celular; no computador fica a barra normal."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

falhas = []


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)
    if not cond:
        falhas.append(msg)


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


PAG = "+document.querySelector('#lvb-pg').value"
VISIVEL = "(()=>{const e=document.querySelector('.lv-puxa');return !!e&&e.getClientRects().length>0})()"
MAO = "(()=>{const r=document.querySelector('.lv-puxa-mao').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width,r.height,r.right]})()"


async def abrir(b, **kw):
    c = await b.new_context(**kw); await c.route('**/*', handler)
    pg = await c.new_page(); erros = []
    pg.on('pageerror', lambda e: erros.append(str(e)))
    await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
    await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
    await pg.evaluate("showPage(5)"); await pg.wait_for_timeout(600)
    await pg.set_input_files('input[type=file][accept*="pdf"]', ARQ); await pg.wait_for_timeout(2500)
    await pg.evaluate("window.__livroAbrir(Object.keys(LIVROS).find(id=>LIVROS[id].local), 30)"); await pg.wait_for_timeout(2500)
    return c, pg, erros


ARQ = os.path.join(SAIDA, 'Livro puxador.pdf')


async def main():
    open(ARQ, 'wb').write(pdf())
    async with async_playwright() as p:
        b = await lancar(p)
        c, pg, erros = await abrir(b, viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        checar(await pg.evaluate(PAG) == 30, 'abre na página 30')
        checar(await pg.evaluate(VISIVEL), 'celular: o puxador aparece na leitura')
        x, y, w, h, dir_ = await pg.evaluate(MAO)
        pw, ph = await pg.evaluate("(()=>{const r=document.querySelector('.lv-puxa-pega').getBoundingClientRect();return [r.width,r.height]})()")
        checar(w <= 18 and h <= 36 and pw >= 40 and ph >= 56 and dir_ >= 386, f'puxador discreto ({w:.0f}×{h:.0f}) com área de pegar maior ({pw:.0f}×{ph:.0f}), na borda direita')
        # arrasta até embaixo: fim do livro
        await pg.mouse.move(x, y); await pg.mouse.down()
        checar(await pg.evaluate("document.querySelector('.lv-puxa').classList.contains('arrastando')"), 'pegou o puxador')
        await pg.mouse.move(x, 900, steps=8); await pg.wait_for_timeout(300)
        bal = await txt(pg, '.lv-puxa-bal')
        checar(bal is not None and bal.endswith('/ 60') and await pg.locator('.lv-puxa-bal').is_visible(), f'balão com a página enquanto arrasta ({bal})')
        await pg.mouse.up(); await pg.wait_for_timeout(500)
        checar(await pg.evaluate(PAG) >= 59, f'arrastar até embaixo vai pro fim ({await pg.evaluate(PAG)})')
        checar(not await pg.locator('.lv-puxa-bal').is_visible(), 'soltou: o balão some')
        x, y, *_ = await pg.evaluate(MAO)
        await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x, 0, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(500)
        checar(await pg.evaluate(PAG) <= 2, f'arrastar até em cima volta pro começo ({await pg.evaluate(PAG)})')
        # tocar no meio do trilho pula pro meio
        r = await pg.evaluate("(()=>{const r=document.querySelector('.lv-puxa').getBoundingClientRect();return [r.x+4,r.y+r.height/2]})()")
        await pg.mouse.click(r[0], r[1]); await pg.wait_for_timeout(500)
        checar(25 <= await pg.evaluate(PAG) <= 36, f'tocar no meio do trilho vai pro meio ({await pg.evaluate(PAG)})')
        # rolar com o dedo leva o puxador junto
        await pg.evaluate("document.getElementById('lv-view').scrollTop = 0"); await pg.wait_for_timeout(400)
        y0 = (await pg.evaluate(MAO))[1]
        await pg.evaluate("(()=>{const v=document.getElementById('lv-view');v.scrollTop=v.scrollHeight})()"); await pg.wait_for_timeout(400)
        checar((await pg.evaluate(MAO))[1] > y0 + 500, 'rolar normal também move o puxador')
        await pg.screenshot(path=os.path.join(SAIDA, 'livro_puxador.png'))
        # gaveta aberta: some (ela fica na borda direita)
        await pg.click('#lvb-menu'); await pg.wait_for_timeout(600)
        checar(not await pg.evaluate(VISIVEL), 'com a gaveta aberta, o puxador some')
        larg = await pg.evaluate("document.getElementById('lvdrawer').getBoundingClientRect().width")
        checar(larg == 390, f'no celular o painel usa a tela inteira ({larg})')
        volta = await txt(pg, '#lvd-volta')
        checar('Voltar pra página' in (volta or ''), f'e tem o botão de voltar pra página: {volta}')
        await pg.click('#lvd-volta'); await pg.wait_for_timeout(600)
        await pg.evaluate("showPage(0)"); await pg.wait_for_timeout(500)
        checar(not await pg.evaluate(VISIVEL), 'fora da leitura, não aparece')
        print('errors', erros)
        await c.close()

        c, pg, erros = await abrir(b, viewport={'width': 1300, 'height': 850})
        checar(await pg.evaluate("document.body.classList.contains('reading')") and not await pg.evaluate(VISIVEL), 'computador: sem puxador (a barra normal serve)')
        print('errors', erros)
        await c.close()
        await b.close()
    if falhas:
        print('FALHOU:', len(falhas), 'checagens')

asyncio.run(main())
