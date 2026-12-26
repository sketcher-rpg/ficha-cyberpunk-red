"""Livros conhecidos (CEMK — Livro de Regras, The Jacket, Livro Básico; publico/livros_local.js): o PDF adicionado pelo
aviso "Este livro não está neste aparelho" vira aquele livro mesmo se a edição tiver outro número de páginas; pelo
"+ PDF" de cima, um PDF desconhecido entra com o nome do arquivo; e PDFs guardados num sistema que não existe mais
(o Sistema livre) aparecem na estante do Cyberpunk RED."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
from teste_livro_mesa import pdf_teste  # noqa: E402

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)


OPC = "[...document.querySelectorAll('#lv-book option')].map(o => o.textContent)"
IDB = """() => new Promise((res) => { const r = indexedDB.open('cpr-livros', 1);
  r.onsuccess = () => { const q = r.result.transaction('meta').objectStore('meta').getAll(); q.onsuccess = () => res(q.result.map((m) => m.id + '|' + m.nome + '|' + (m.sistema || ''))); }; })"""
LIVRE = """(b64) => new Promise((res) => { const t = atob(b64), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i);
  const r = indexedDB.open('cpr-livros', 1);
  r.onsuccess = () => { const tx = r.result.transaction(['pdfs', 'meta'], 'readwrite');
    tx.objectStore('pdfs').put({ id: 'pdf-livre-6-abc', bytes: u.buffer });
    tx.objectStore('meta').put({ id: 'pdf-livre-6-abc', nome: 'Do Sistema livre', paginas: 6, dim: [612, 792], sistema: 'livre' });
    tx.oncomplete = () => res(true); }; })"""


async def main():
    import base64
    pasta = SAIDA
    jacket = os.path.join(pasta, 'Minha edição do Jacket.pdf')
    outro = os.path.join(pasta, 'Homebrew.pdf')
    with open(jacket, 'wb') as f:
        f.write(pdf_teste(5, 1000))
    with open(outro, 'wb') as f:
        f.write(pdf_teste(7, 1000))
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 800})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        erros = []
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#u=gm&login=1&solo=1'); await pg.wait_for_timeout(1500)
        await pg.click('.sk-escolha.mestre'); await pg.wait_for_timeout(500)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(500)
        await pg.evaluate('showPage(5)'); await pg.wait_for_timeout(800)
        await pg.click('#lvb-menu'); await pg.wait_for_timeout(1000)  # a lista fica na gaveta da leitura
        await pg.click('#lv-tab-estante'); await pg.wait_for_timeout(300)
        nomes = await pg.evaluate("[...document.querySelectorAll('#lv-estante .lv-livro-nome')].map(b => b.textContent)")
        checar('CEMK — The Jacket' in nomes and 'CEMK — Livro de Regras' in nomes, f'a estante do mestre mostra os livros conhecidos: {nomes}')
        await pg.click('#lv-estante .lv-livro-nome:has-text("The Jacket")'); await pg.wait_for_timeout(600)
        checar(await pg.locator('#lv-falta .lv-addpdf').is_visible(), 'The Jacket sem PDF: o aviso oferece Adicionar PDF')
        async with pg.expect_file_chooser() as fc:
            await pg.click('#lv-falta .lv-addpdf')
        await (await fc.value).set_files(jacket); await pg.wait_for_timeout(1500)
        o = await pg.evaluate(OPC)
        checar('CEMK — The Jacket' in o and 'CEMK — The Jacket (adicionar PDF)' not in o, f'adicionado pelo aviso, vira The Jacket (edição com 5 páginas): {o}')
        checar(any(x.startswith('jacket|CEMK — The Jacket') for x in await pg.evaluate(IDB)), 'guardado como o livro conhecido (jacket)')

        if not await pg.evaluate("document.body.classList.contains('gaveta')"):
            await pg.click('#lvb-menu'); await pg.wait_for_timeout(800)
        await pg.click('#lv-tab-estante'); await pg.wait_for_timeout(400)
        async with pg.expect_file_chooser() as fc:
            await pg.click('#lv-estante .lv-livro-add')
        await (await fc.value).set_files(outro); await pg.wait_for_timeout(1500)
        o = await pg.evaluate(OPC)
        checar('Homebrew' in o and 'CEMK — Livro de Regras (adicionar PDF)' in o, f'pelo Adicionar PDF da Estante, um PDF desconhecido entra com o nome do arquivo: {o}')

        await pg.evaluate(LIVRE, base64.b64encode(pdf_teste(6, 1000)).decode())
        await pg.reload(); await pg.wait_for_timeout(2000)
        o = await pg.evaluate(OPC)
        checar('Do Sistema livre' in o, f'PDF guardado no Sistema livre (que saiu) aparece no Cyberpunk RED: {o}')
        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

asyncio.run(main())
