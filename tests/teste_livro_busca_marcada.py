"""Busca no livro: as palavras pesquisadas ficam marcadas na página, na cor secundária (livros/marcacoes.js, marcarBusca). Acha com ou sem
acento, como a busca; a marca fica em cima da palavra em qualquer zoom e depois de girar; some ao limpar a busca.
O lugar é o de cada letra no PDF: texto justificado, fonte embutida, negrito, itálico, hífen, letra espaçada e tabela."""
import asyncio
import base64
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)


def pdf(paginas=6, conteudo=None):
    """cada página: "Munição de fuzil N" numa linha e "Fuzil e munição de reserva" na outra (ou o conteudo pedido)"""
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', None, b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>']
    kids = []
    for i in range(1, paginas + 1):
        cs = f'BT /F1 30 Tf 80 600 Td (Munição de fuzil {i}) Tj 0 -300 Td (Fuzil e munição de reserva) Tj ET'.encode('cp1252')
        cs = conteudo or cs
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


# as marcas da página 1, em fração da página (não pode mudar com o zoom): [x, y, largura]
MARCAS = """() => { const im = document.querySelector('.lv-stack img[data-pg="1"]'), f = im.getBoundingClientRect(), t = im._txt && im._txt._marcas;
  return [...(t ? t.children : [])].map((i) => { const q = i.getBoundingClientRect(); return [(q.x - f.x) / f.width, (q.y - f.y) / f.height, q.width / f.width]; }); }"""
TOTAL = "document.querySelectorAll('.lv-marcas i').length"


def perto(a, b, folga=1):
    """folga em pontos do PDF (a página tem 612 de largura)"""
    return len(a) == len(b) and all(abs(p - q) * 612 <= folga for x, y in zip(a, b) for p, q in zip((x[0], x[-1]), (y[0], y[-1])))


async def pdf_justificado(b):
    """um PDF de texto justificado com as fontes do site embutidas, e onde o navegador pôs cada "ilha" dele: [x, largura]"""
    fonte = lambda n: 'url(data:font/woff2;base64,' + base64.b64encode(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'fontes', n), 'rb').read()).decode() + ')'  # noqa: E731
    pg = await b.new_page(viewport={'width': 612, 'height': 792}); await pg.emulate_media(media='print')
    await pg.set_content(f"""<style>@page{{size:612px 792px;margin:0}}@font-face{{font-family:A;src:{fonte('ficha-sans.woff')};font-weight:200 900}}
      @font-face{{font-family:B;src:{fonte('oxanium.woff2')};font-weight:200 800}}body{{margin:0;width:612px;font:15px/1.6 A}}p{{margin:20px 60px;text-align:justify}}table{{margin:0 60px;width:492px;border-collapse:collapse}}td{{border:1px solid;padding:3px 8px}}td+td{{text-align:right}}.e td{{letter-spacing:.09em;word-spacing:.5em}}h2{{font:700 26px B;margin:30px 60px}}</style>
      <h2>A trilha da ilha</h2><p>No segundo, vire à esquerda numa trilha. Os acampados ali brilham, nas terras planas entre as colinas, e a <b>maravilha</b> da ilha
      fica pra trás dos estilhaços que ninguém ju&shy;ntou. Conte os moinhos de vento velhos à esquerda, a trilha <b>trilhada</b> e a trilha <i>brilhante</i>.</p>
      <p style="font-family:B">Um bando de nômades escolta comboios costa acima, costa abaixo. Apontei o acampamento deles, na trilha que brilha, e a família saiu da
      ilha com a mobília inteira.</p><table><tr><td>Faca da ilha</td><td>10</td><td>ilha</td><td>50</td></tr><tr><td>Fuzil da trilha</td><td>500</td><td>ilha</td><td>50</td></tr>
      <tr class="e"><td>Pilha e mobília</td><td>10</td><td>da ilha</td><td>500</td></tr><tr class="e"><td><b>Trilha</b></td><td>1</td><td>ilha</td><td>ilha</td></tr></table>""")
    await pg.wait_for_timeout(300)
    certo = await pg.evaluate("""() => { const o = [], w = document.createTreeWalker(document.body, 4);
      while (w.nextNode()) { const n = w.currentNode, t = n.data.toLowerCase();
        for (let k = t.indexOf('ilha'); k >= 0; k = t.indexOf('ilha', k + 4)) { const r = document.createRange(); r.setStart(n, k); r.setEnd(n, k + 4); const q = r.getBoundingClientRect(); o.push([q.x / 612, (q.width - (parseFloat(getComputedStyle(n.parentElement).letterSpacing) || 0)) / 612]); } }
      return o; }""")
    dados = await pg.pdf(width='612px', height='792px', print_background=True)
    await pg.close()
    return dados, certo


def pdf_espacado():
    """uma linha de tabela inteira num pedaço só, e letra e palavra espaçadas, 80% da largura (Tc, Tw, Tz) e um acerto no meio da palavra (TJ); as larguras são as da Helvetica"""
    larg = dict(n=556, u=556, m=833, a=556, t=278, r=333, i=222, l=222, h=556, **{' ': 278})
    frase, x, xs = 'numa trilha illi ilha', 60, []
    for c in frase:
        xs.append(x); x += (larg[c] * .012 + 1 + (20 if c == ' ' else 0)) * .8
    k1, k2 = frase.index('ilha'), frase.rindex('ilha')
    empurra = 40 * .012 * .8  # o -40 antes do último "ha"
    certo = [[xs[k1] / 612, (xs[k1 + 3] + larg['a'] * .0096 - xs[k1]) / 612], [xs[k2] / 612, (xs[k2 + 3] + empurra + larg['a'] * .0096 - xs[k2]) / 612]]
    # a linha de tabela: [(célula) -vão (célula)] TJ, sem espaço nenhum no texto do PDF
    larg.update(T=611, d=556, e=556, f=278, z=500, **{'1': 556, '0': 556})
    tabela, x = [('Trilha', 700), ('ilha de fuzil', 900), ('10', 1500), ('ilha', 0)], 60
    for cel, vao in tabela:
        for i, c in enumerate(cel):
            if cel[i:i + 4] == 'ilha':
                certo.append([x / 612, sum(larg[q] for q in 'ilha') * .012 / 612])
            x += larg[c] * .012
        x += vao * .012
    linha = b' '.join(f'({cel}) {-vao}'.encode() for cel, vao in tabela)
    return pdf(1, b'BT /F1 12 Tf 20 Tw 1 Tc 80 Tz 1 0 0 1 60 700 Tm [(numa trilha illi il) -40 (ha)] TJ ET BT 0 Tw 0 Tc 100 Tz 1 0 0 1 60 500 Tm [' + linha + b'] TJ ET'), certo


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
        justo, certo_justo = await pdf_justificado(b)
        espacado, certo_espacado = pdf_espacado()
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
            checar(len(m) == 2, f'{nome}: "MUNICAO" marca as duas da página, com acento: {m}')
            checar(m and perto(m[:1], [[80 / 612, 113.4 / 612]]) and abs(m[0][1] - .21) < .01, f'{nome}: a marca está em cima da palavra: {m[:1]}')
            cor = "getComputedStyle(document.documentElement).getPropertyValue('--lv-marca') && (() => { const d = document.createElement('i'); d.style.color = 'var(--lv-marca)'; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; })()"
            antes = await pg.evaluate(cor)
            await pg.evaluate("__cprDestaque('#00f0ff')")
            depois = await pg.evaluate(cor)
            checar(antes != depois and '0.5' in depois, f'{nome}: trocou a cor secundária, a marca troca junto: {antes} -> {depois}')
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
            n = await pg.evaluate("document.querySelector('.lv-stack img[data-pg=\"6\"]')._txt._marcas.children.length")
            checar(n == 2, f'{nome}: rolando, as páginas que chegam também vêm marcadas: {n}')

            await buscar_no_livro(pg, 'de fuzil')
            await pg.click('#lv-results .bres >> nth=0'); await pg.wait_for_timeout(1500)
            n = len(await pg.evaluate(MARCAS))
            checar(n == 1, f'{nome}: uma frase, marca só onde ela aparece inteira: {n}')
            await buscar_no_livro(pg, 'reserva de fuzil')
            n = len(await pg.evaluate(MARCAS)); t = await pg.text_content('#lv-results .lv-conta')
            checar(n == 3 and 'todas as palavras' in t, f'{nome}: a frase não existe: marca as palavras soltas, sem os "de": {n}, {t}')
            await buscar_no_livro(pg, 'de fuzil')
            await pg.click('.lv-limpar'); await pg.wait_for_timeout(200)
            checar(await pg.evaluate(TOTAL) == 0 and not await pg.locator('#lv-results .bres').count(), f'{nome}: Limpar tira a marca e os resultados')
            await buscar_no_livro(pg, 'fuzil')
            checar(await pg.evaluate(TOTAL) > 0, f'{nome}: buscou de novo, marcou de novo')
            await pg.fill('#lv-q', ''); await pg.wait_for_timeout(200)
            checar(await pg.evaluate(TOTAL) == 0, f'{nome}: apagar o texto da busca também tira a marca')

            for titulo, dados, certo in (('justificado', justo, certo_justo), ('espaçado', espacado, certo_espacado)):
                arq2 = os.path.join(SAIDA, f'Livro {titulo}.pdf')
                with open(arq2, 'wb') as f:
                    f.write(dados)
                await pg.set_input_files('input[type=file][accept*="pdf"]', arq2); await pg.wait_for_timeout(2000)
                await buscar_no_livro(pg, 'ilha')
                await pg.click('#lv-results .bres >> nth=0'); await pg.wait_for_timeout(1500)
                m = await pg.evaluate(MARCAS)
                checar(perto(m, certo), f'{nome}, texto {titulo}: a marca bate com as letras do PDF: {[(round((x[0] - y[0]) * 612, 1), round((x[2] - y[1]) * 612, 1)) for x, y in zip(m, certo)]} de {len(certo)}')
                await pg.click('#lvb-mais'); await pg.wait_for_timeout(1000)
                checar(perto(await pg.evaluate(MARCAS), certo), f'{nome}, texto {titulo}: com zoom também')
                await pg.click('#lvb-menos'); await pg.wait_for_timeout(500)
                if nome == 'PC':  # tela larga: com o zoom do navegador e o painel, a página só anda pro lado, sem mudar de tamanho
                    for w, h, q in ((1879, 800, 'tela larga'), (1503, 640, 'zoom do navegador em 125%'), (1253, 533, 'em 150%'), (1879, 800, 'de volta')):
                        await pg.set_viewport_size({'width': w, 'height': h}); await pg.wait_for_timeout(500)
                        m = await pg.evaluate(MARCAS)
                        checar(perto(m, certo), f'{nome}, texto {titulo}, {q}: a marca anda junto com a página')
                    for q in ('fechou', 'abriu'):
                        if await pg.evaluate("document.body.classList.contains('gaveta')") == (q == 'fechou'):
                            await pg.click('#lvb-menu'); await pg.wait_for_timeout(1000)
                        checar(perto(await pg.evaluate(MARCAS), certo), f'{nome}, texto {titulo}: {q} o painel e a marca continua na palavra')
                    await pg.set_viewport_size({'width': 1300, 'height': 800}); await pg.wait_for_timeout(500)
            checar(not erros, f'{nome}: sem erro de página: {erros}')
            await ctx.close()
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

asyncio.run(main())
