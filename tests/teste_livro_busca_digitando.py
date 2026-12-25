"""Livro: a busca procura enquanto a pessoa digita, sem Enter. A página do livro não sai do lugar, um resultado atrasado não
entra por cima do novo, e limpar o campo tira a lista e as marcas (mesmo com uma busca no meio)."""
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


PALAVRAS = ['grana', 'granada', 'fuzil', 'granada e fuzil', 'nada', 'grama']


def pdf(paginas=len(PALAVRAS)):
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', None, b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    kids = []
    for i in range(1, paginas + 1):
        cs = f'BT /F1 24 Tf 80 600 Td (Pagina {i} {PALAVRAS[i - 1]}) Tj ET'.encode()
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


# o que a busca mostra: as páginas da lista, o aviso, as marcas e onde o livro está
TELA = """() => ({ pgs: [...document.querySelectorAll('#lv-results .bres .bp')].map((x) => +x.textContent), aviso: document.querySelector('#lv-results .lv-empty')?.textContent || '',
  marcas: document.querySelectorAll('.lv-marcas i').length, topo: Math.round(document.querySelector('#lv-view').scrollTop), foco: document.activeElement.id })"""


async def main():
    arq = os.path.join(SAIDA, 'Livro digitando.pdf')
    with open(arq, 'wb') as f:
        f.write(pdf())
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 800})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page(); erros = []
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1300)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
        await pg.evaluate('showPage(5)'); await pg.wait_for_timeout(600)
        await pg.set_input_files('input[type=file][accept*="pdf"]', arq); await pg.wait_for_timeout(3000)
        await pg.click('#lvb-busca'); await pg.wait_for_timeout(700)
        topo = (await pg.evaluate(TELA))['topo']

        # a primeira busca lê o livro inteiro e demora: aqui, 1,5 s
        await pg.evaluate("(() => { const f = window.__livroIdxLoad; window.__livroIdxLoad = async (b) => { const r = await f(b); await new Promise((ok) => setTimeout(ok, 1500)); return r; }; })()")
        await pg.type('#lv-q', 'grana', delay=40); await pg.wait_for_timeout(700)
        t = await pg.evaluate(TELA)
        checar(t['aviso'] == 'Buscando…' and not t['pgs'], f'sem Enter, a busca já começou: {t}')
        await pg.type('#lv-q', 'da', delay=40); await pg.wait_for_timeout(2500)
        t = await pg.evaluate(TELA)
        checar(t['pgs'] == [2, 4], f'continuou digitando: só vale a última busca ("granada"): {t}')
        checar(t['marcas'] > 0 and t['topo'] == topo and t['foco'] == 'lv-q', f'a palavra fica marcada, o livro não pula e o cursor segue no campo: {t}')

        # guarda toda lista que aparece enquanto digita: nenhuma pode ser de um texto que já não está no campo
        await pg.evaluate("""() => { window.__erradas = []; new MutationObserver(() => { const c = document.querySelector('#lv-results .lv-conta span'); const q = document.querySelector('#lv-q').value.trim();
          if (c && window.__mudou && !c.textContent.endsWith(`“${q}”`) && performance.now() - window.__mudou > 0) window.__erradas.push([c.textContent, q]); }).observe(document.querySelector('#lv-results'), { childList: true });
          document.querySelector('#lv-q').addEventListener('input', () => { window.__mudou = performance.now(); }); }""")
        await pg.fill('#lv-q', ''); await pg.type('#lv-q', 'fuzil', delay=90); await pg.wait_for_timeout(600)
        t = await pg.evaluate(TELA)
        checar(t['pgs'] == [3, 4] and t['topo'] == topo, f'trocou a palavra: a lista acompanha: {t}')
        checar(await pg.evaluate('window.__erradas') == [], 'nenhuma lista de um texto antigo apareceu')
        for _ in range(4):
            await pg.press('#lv-q', 'Backspace')
        await pg.wait_for_timeout(500); t = await pg.evaluate(TELA)
        checar(not t['pgs'] and not t['marcas'], f'uma letra só não busca sozinha: {t}')
        await pg.press('#lv-q', 'Enter'); await pg.wait_for_timeout(500)
        checar((await pg.evaluate(TELA))['pgs'] == [3, 4], 'com Enter, uma letra vale')

        # limpar o campo com uma busca esperando
        await pg.fill('#lv-q', 'granada'); await pg.wait_for_timeout(100); await pg.fill('#lv-q', ''); await pg.wait_for_timeout(700)
        t = await pg.evaluate(TELA)
        checar(not t['pgs'] and not t['marcas'] and not t['aviso'], f'campo limpo: nem lista nem marca: {t}')
        checar(not erros, f'sem erro na página: {erros}')
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

asyncio.run(main())
