"""A estante começa vazia e só tem o que a pessoa colocou (naEstante em scripts/livros/marcacoes.js, publico/livros_local.js). Os
livros que o sistema conhece (CEMK, Livro Básico) não aparecem sozinhos, mas a página salva deles continua na lista e abre o aviso
"Este livro não está neste aparelho"; o PDF adicionado por ele vira aquele livro mesmo se a edição tiver outro número de páginas, e
o leitor volta na página salva. O mesmo vale pra um PDF qualquer que a pessoa apagou. Pelo Adicionar PDF da Estante, um PDF
desconhecido entra com o nome do arquivo; e PDFs guardados num sistema que não existe mais (o Sistema livre) aparecem na estante
do Cyberpunk RED."""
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


ESTANTE = "[...document.querySelectorAll('#lv-estante .lv-livro-nome')].map(b => b.textContent)"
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
        checar(await pg.locator('#lv-falta > b').text_content() == 'Sua estante está vazia', 'sem PDF nenhum, o leitor do mestre diz que a estante está vazia')
        await pg.click('#lvb-menu'); await pg.wait_for_timeout(1000)  # a lista fica na gaveta da leitura
        await pg.click('#lv-tab-estante'); await pg.wait_for_timeout(300)
        checar(await pg.evaluate(ESTANTE) == [] and await pg.locator('#lv-estante .lv-livro-add').is_visible(), 'a Estante do mestre começa vazia, com o Adicionar PDF')
        checar(await pg.evaluate(OPC) == ['Nenhum livro ainda'], 'a lista de livros também')

        # quem já tinha página salva num livro conhecido, sem o PDF neste aparelho
        await pg.evaluate("""() => localStorage.setItem('cpr-livros-v1', JSON.stringify([
          { id: 'm1', book: 'jacket', page: 4, title: 'CEMK — The Jacket — pág. 4', note: '', link: null, linkLabel: null }]))""")
        await pg.reload(); await pg.wait_for_timeout(2000)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(500)
        await pg.evaluate('showPage(5)'); await pg.wait_for_timeout(800)
        await pg.click('#lvb-menu'); await pg.wait_for_timeout(1000)
        checar(await pg.locator('#lv-marks .bmark').count() == 1, 'a página salva continua na lista')
        await pg.click('#lv-marks .bm-linha'); await pg.wait_for_timeout(600)
        checar(await pg.locator('#lv-falta > b').text_content() == 'CEMK — The Jacket' and await pg.locator('#lv-falta .lv-addpdf').is_visible(), 'ela abre o aviso daquele livro, com o Adicionar PDF')
        async with pg.expect_file_chooser() as fc:
            await pg.click('#lv-falta .lv-addpdf')
        await (await fc.value).set_files(jacket); await pg.wait_for_timeout(1500)
        o = await pg.evaluate(OPC)
        checar(o == ['CEMK — The Jacket'], f'adicionado pelo aviso, vira The Jacket (edição com 5 páginas), e só ele: {o}')
        checar(any(x.startswith('jacket|CEMK — The Jacket') for x in await pg.evaluate(IDB)), 'guardado como o livro conhecido (jacket)')
        checar(await pg.evaluate("document.querySelector('#lvb-pg').value") == '4', 'e o leitor abre na página salva')

        if not await pg.evaluate("document.body.classList.contains('gaveta')"):
            await pg.click('#lvb-menu'); await pg.wait_for_timeout(800)
        await pg.click('#lv-tab-estante'); await pg.wait_for_timeout(400)
        async with pg.expect_file_chooser() as fc:
            await pg.click('#lv-estante .lv-livro-add')
        await (await fc.value).set_files(outro); await pg.wait_for_timeout(1500)
        o = await pg.evaluate(OPC)
        checar(sorted(o) == ['CEMK — The Jacket', 'Homebrew'], f'pelo Adicionar PDF da Estante, um PDF desconhecido entra com o nome do arquivo: {o}')

        # o PDF qualquer: com página salva e apagado do aparelho, sai da estante e a página salva abre o aviso dele, também depois de recarregar
        await pg.evaluate("document.querySelector('#lv-save').click(); document.querySelector('#bk-save').click()")
        await pg.evaluate("window.__livroRemover(window.__livroAtual())"); await pg.wait_for_timeout(500)
        checar(await pg.evaluate(OPC) == ['CEMK — The Jacket'], 'o PDF apagado sai da estante')
        await pg.reload(); await pg.wait_for_timeout(2000)
        await pg.evaluate("window.__livroAbrir(window.__livrosData().find((m) => m.book !== 'jacket').book, 1)"); await pg.wait_for_timeout(600)
        checar(await pg.locator('#lv-falta > b').text_content() == 'Homebrew', 'a página salva dele abre o aviso com o nome dele')

        await pg.evaluate(LIVRE, base64.b64encode(pdf_teste(6, 1000)).decode())
        await pg.reload(); await pg.wait_for_timeout(2000)
        o = await pg.evaluate(OPC)
        checar('Do Sistema livre' in o, f'PDF guardado no Sistema livre (que saiu) aparece no Cyberpunk RED: {o}')
        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

asyncio.run(main())
