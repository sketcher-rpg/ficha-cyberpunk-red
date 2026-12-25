"""Livros: as páginas são desenhadas em segundo plano (publico/livros_fundo.js), pra rolagem não engasgar. Sem worker (navegador
que não deixa, ou worker que não abre), a página sai na própria tela. Dos dois jeitos: imagem, texto selecionável e busca marcada."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)


def pdf(paginas=4):
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', None, b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    kids = []
    for i in range(1, paginas + 1):
        cs = f'BT /F1 24 Tf 80 600 Td (Pagina {i} com fuzil) Tj ET 1 0 0 rg 80 200 200 200 re f'.encode()
        objs.append(b'<< /Length ' + str(len(cs)).encode() + b' >>\nstream\n' + cs + b'\nendstream')
        cid = len(objs)
        objs.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {cid} 0 R >>'.encode())
        kids.append(len(objs))
    objs[1] = b'<< /Type /Pages /Kids [' + b' '.join(f'{k} 0 R'.encode() for k in kids) + f'] /Count {paginas} >>'.encode()
    out, pos = bytearray(b'%PDF-1.4\n'), []
    for i, o in enumerate(objs, 1):
        pos.append(len(out)); out += f'{i} 0 obj\n'.encode() + o + b'\nendobj\n'
    xref = len(out)
    out += f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode() + b''.join(f'{p:010d} 00000 n \n'.encode() for p in pos)
    return bytes(out + f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode())


# a página 1 como ficou: tamanho da imagem, a cor no meio do quadrado vermelho e o texto da camada
PAGINA = """async () => { const im = document.querySelector('.lv-stack img[data-pg="1"]'); await im.decode();
  const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const d = x.getImageData(Math.round(180 / 612 * c.width), Math.round(492 / 792 * c.height), 1, 1).data;
  return { w: c.width, vermelho: d[0] > 230 && d[1] < 30 && d[2] < 30, texto: im._txt ? im._txt.textContent : '' }; }"""


async def main():
    arq = os.path.join(SAIDA, 'Livro do fundo.pdf')
    with open(arq, 'wb') as f:
        f.write(pdf())
    async with async_playwright() as p:
        b = await lancar(p)
        for nome, tira in (('em segundo plano', ''), ('navegador sem OffscreenCanvas', 'delete window.OffscreenCanvas;'), ('worker que não abre', "const W = Worker; window.Worker = class extends W { constructor(u, o) { super(/fundo/.test(u) ? 'nao-existe.js' : u, o); } };")):
            ctx = await b.new_context(viewport={'width': 1300, 'height': 800})
            await ctx.route('**/*', handler)
            # conta quantas vezes a tela pede o desenho na própria linha (canvas da página, com 1600 de largura)
            await ctx.add_init_script(tira + "window.__naTela = 0; const tb = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (...a) { if (this.width === 1600) window.__naTela++; return tb.apply(this, a); };")
            pg = await ctx.new_page(); erros = []
            pg.on('pageerror', lambda e: erros.append(str(e)))
            await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1300)
            await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
            await pg.evaluate('showPage(5)'); await pg.wait_for_timeout(600)
            await pg.set_input_files('input[type=file][accept*="pdf"]', arq); await pg.wait_for_timeout(3500)
            r = await pg.evaluate(PAGINA)
            checar(r['w'] == 1600 and r['vermelho'], f'{nome}: a página saiu desenhada, na mesma nitidez: {r}')
            checar(r['texto'] == 'Pagina 1 com fuzil', f'{nome}: o texto selecionável está lá')
            n = await pg.evaluate('window.__naTela')
            checar((n == 0) == (not tira), f'{nome}: páginas desenhadas na linha da tela: {n}')
            await pg.click('#lvb-busca'); await pg.wait_for_timeout(700)
            await pg.fill('#lv-q', 'fuzil'); await pg.click('#lv-qgo'); await pg.wait_for_timeout(1500)
            checar(await pg.locator('#lv-results .bres').count() == 4 and await pg.evaluate("document.querySelectorAll('.lv-marcas i').length") > 0, f'{nome}: a busca acha e marca')
            checar(not erros, f'{nome}: sem erro de página: {erros}')
            await ctx.close()
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

asyncio.run(main())
