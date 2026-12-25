"""Busca no livro: as palavras pesquisadas ficam marcadas na página, na cor secundária (livros/marcacoes.js, marcarBusca). Acha com ou sem
acento, como a busca; a marca fica em cima da palavra em qualquer zoom e depois de girar; some ao limpar a busca."""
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


def pdf(paginas=6):
    """cada página: "Munição de fuzil N" numa linha e "Fuzil e munição de reserva" na outra"""
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', None, b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>']
    kids = []
    for i in range(1, paginas + 1):
        cs = f'BT /F1 30 Tf 80 600 Td (Munição de fuzil {i}) Tj 0 -300 Td (Fuzil e munição de reserva) Tj ET'.encode('cp1252')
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


# as marcas da página 1: a palavra e onde ela está, em fração da página (não pode mudar com o zoom)
MARCAS = """() => { const im = document.querySelector('.lv-stack img[data-pg="1"]'), f = im.getBoundingClientRect();
  return [...CSS.highlights.get('lv-busca')].filter((s) => im._txt && im._txt.contains(s.startContainer)).map((s) => {
    const r = document.createRange(); r.setStart(s.startContainer, s.startOffset); r.setEnd(s.endContainer, s.endOffset); const q = r.getBoundingClientRect();
    return [r.toString(), +((q.x - f.x) / f.width).toFixed(2), +((q.y - f.y) / f.height).toFixed(2), +(q.width / f.width).toFixed(2)]; }); }"""
TOTAL = "CSS.highlights.get('lv-busca').size"


def perto(a, b):
    return len(a) == len(b) and all(x[0] == y[0] and all(abs(p - q) <= .02 for p, q in zip(x[1:], y[1:])) for x, y in zip(a, b))


async def buscar_no_livro(pg, texto):
    if not await pg.evaluate("document.body.classList.contains('gaveta')"):
        await pg.click('#lvb-menu'); await pg.wait_for_timeout(800)
    await pg.click('#lv-tab-search')
    await pg.fill('#lv-q', texto); await pg.click('#lv-qgo'); await pg.wait_for_timeout(1000)


async def main():
    arq = os.path.join(SAIDA, 'Livro da busca.pdf')
    with open(arq, 'wb') as f:
        f.write(pdf())
    async with async_playwright() as p:
        b = await lancar(p)
        for nome, op in (('PC', {'viewport': {'width': 1300, 'height': 800}}), ('celular', {'viewport': {'width': 390, 'height': 844}, 'is_mobile': True, 'has_touch': True})):
            ctx = await b.new_context(**op)
            await ctx.route('**/*', handler)
            pg = await ctx.new_page(); erros = []
            pg.on('pageerror', lambda e: erros.append(str(e)))
            await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1300)
            await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
            await pg.evaluate('showPage(5)'); await pg.wait_for_timeout(600)
            await pg.set_input_files('input[type=file][accept*="pdf"]', arq); await pg.wait_for_timeout(2500)
            checar(await pg.evaluate(TOTAL) == 0, f'{nome}: sem busca, nada marcado')

            await buscar_no_livro(pg, 'MUNICAO')
            await pg.click('#lv-results .bres >> nth=0'); await pg.wait_for_timeout(1500)
            m = await pg.evaluate(MARCAS)
            checar([x[0] for x in m] == ['Munição', 'munição'], f'{nome}: "MUNICAO" marca as duas da página, com acento: {m}')
            checar(m and abs(m[0][1] - 80 / 612) < .02 and .19 < m[0][2] < .26 and .1 < m[0][3] < .25, f'{nome}: a marca está em cima da palavra: {m[:1]}')
            cor = "getComputedStyle(document.documentElement).getPropertyValue('--lv-marca') && (() => { const d = document.createElement('i'); d.style.color = 'var(--lv-marca)'; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; })()"
            antes = await pg.evaluate(cor)
            await pg.evaluate("__cprDestaque('#00f0ff')")
            depois = await pg.evaluate(cor)
            checar(antes != depois and '0.4' in depois, f'{nome}: trocou a cor secundária, a marca troca junto: {antes} -> {depois}')
            await pg.evaluate("__cprDestaque('')")
            await pg.click('#lvb-mais'); await pg.click('#lvb-mais'); await pg.wait_for_timeout(1200)
            z = await pg.evaluate(MARCAS)
            checar(perto(m, z), f'{nome}: com zoom continua em cima da palavra: {z}')
            await pg.click('#lvb-menos'); await pg.click('#lvb-menos'); await pg.wait_for_timeout(800)
            if nome == 'celular':
                await pg.set_viewport_size({'width': 844, 'height': 390}); await pg.wait_for_timeout(1500)
                g = await pg.evaluate(MARCAS)
                checar(perto(m, g), f'{nome}: girou e continua em cima da palavra: {g}')
                await pg.set_viewport_size({'width': 390, 'height': 844}); await pg.wait_for_timeout(1500)
            await pg.evaluate("document.getElementById('lv-view').scrollTop = 1e6"); await pg.wait_for_timeout(1500)
            n = await pg.evaluate("[...CSS.highlights.get('lv-busca')].filter((s) => s.startContainer.isConnected && s.startContainer.parentElement.closest('.textLayer').previousElementSibling.dataset.pg === '6').length")
            checar(n == 2, f'{nome}: rolando, as páginas que chegam também vêm marcadas: {n}')

            await buscar_no_livro(pg, 'de fuzil')
            pal = await pg.evaluate("[...new Set([...CSS.highlights.get('lv-busca')].map((s) => s.startContainer.data.slice(s.startOffset, s.endOffset)))].sort()")
            checar(pal == ['Fuzil', 'de', 'fuzil'], f'{nome}: duas palavras, marca cada uma: {pal}')
            await pg.click('.lv-limpar'); await pg.wait_for_timeout(200)
            checar(await pg.evaluate(TOTAL) == 0 and not await pg.locator('#lv-results .bres').count(), f'{nome}: Limpar tira a marca e os resultados')
            await buscar_no_livro(pg, 'fuzil')
            checar(await pg.evaluate(TOTAL) > 0, f'{nome}: buscou de novo, marcou de novo')
            await pg.fill('#lv-q', ''); await pg.wait_for_timeout(200)
            checar(await pg.evaluate(TOTAL) == 0, f'{nome}: apagar o texto da busca também tira a marca')
            checar(not erros, f'{nome}: sem erro de página: {erros}')
            await ctx.close()
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

asyncio.run(main())
