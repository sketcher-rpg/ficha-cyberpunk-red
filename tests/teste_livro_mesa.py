"""Livro da mesa (scripts/comunidade/livros-mesa.js + publico/livros_local.js): o mestre manda um PDF pra
sessão (cortado em pedaços no banco), o player que está na sessão abre Livros e o livro baixa sozinho, fica
guardado no aparelho igual ao original e abre; quem não está na sessão não consegue baixar os pedaços."""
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


def pdf_teste(paginas=2, enchimento=1_300_000):
    """PDF pequeno e válido, com um objeto de enchimento pra passar de 2 pedaços de 600 KB."""
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>',
            b'<< /Type /Pages /Kids [' + b' '.join(f'{3 + i} 0 R'.encode() for i in range(paginas)) + f'] /Count {paginas} >>'.encode()]
    for _ in range(paginas):
        objs.append(b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>')
    dados = bytes((i * 7 + 3) % 251 for i in range(enchimento))
    objs.append(b'<< /Length ' + str(len(dados)).encode() + b' >>\nstream\n' + dados + b'\nendstream')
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


async def main():
    pdf = pdf_teste()
    b64 = base64.b64encode(pdf).decode()
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 860})
        await ctx.route('**/*', handler)
        erros = []

        async def nova(u):
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
            pg.on('console', lambda m: erros.append(u + ' console: ' + m.text) if m.type == 'error' else None)
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1')
            await pg.wait_for_timeout(1300)
            return pg

        gm = await nova('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa dos livros')
        await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1500)
        sid = await gm.evaluate("__comuEstado.sess.id")
        await gm.evaluate("""async (b64) => { const t = atob(b64), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i);
            await window.__cmLivros.enviar({ id: 'teste-mesa', nome: 'Livro de teste', paginas: 2, dim: [612, 792] }, u.buffer); }""", b64)
        st = await gm.evaluate("JSON.parse(localStorage.getItem('fakefs'))")
        partes = [k for k in st if f'/sessoes/{sid}/livrosPartes/teste-mesa~' in k]
        checar(len(partes) == 3, f'mestre mandou o livro em pedaços: {len(partes)}')

        # quem não está na sessão não lê os pedaços
        x = await nova('x')
        neg = await x.evaluate("""async (sid) => { try { await __comuEstado.db.doc('mestres/gm/sessoes/' + sid + '/livrosPartes/teste-mesa~0').get(); return 'leu'; }
            catch (e) { return 'recusado'; } }""", sid)
        checar(neg == 'recusado', f'fora da sessão não baixa: {neg}')

        # player entra e abre Livros: baixa sozinho, guarda e abre
        p1 = await nova('p1')
        await p1.click('.sk-escolha.player')
        await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(500)
        await p1.evaluate('showPage(5)')
        guardado = None
        for _ in range(40):
            await p1.wait_for_timeout(250)
            guardado = await p1.evaluate("""() => new Promise((res) => { const r = indexedDB.open('cpr-livros', 1);
                r.onsuccess = () => { const q = r.result.transaction('pdfs').objectStore('pdfs').get('teste-mesa');
                  q.onsuccess = () => res(q.result ? q.result.bytes.byteLength : null); q.onerror = () => res(null); }; r.onerror = () => res(null); })""")
            if guardado:
                break
        checar(guardado == len(pdf), f'livro baixado e guardado no aparelho do player: {guardado} de {len(pdf)} bytes')
        await p1.wait_for_timeout(800)
        sel = await p1.evaluate("[...document.querySelectorAll('#lv-book option')].map(o => o.textContent)")
        checar(sel == ['Livro de teste'], f'na lista do player, pronto pra ler: {sel}')
        msg = await p1.evaluate("(document.getElementById('lv-msg') || {}).textContent || ''")
        checar('pronto pra ler' in msg, f'aviso de pronto: {msg!r}')
        falta = await p1.evaluate("(() => { const c = document.getElementById('lv-falta'); return !!c && !c.hidden; })()")
        checar(not falta, 'o aviso de "baixar da mesa" some depois de baixar')

        # o player adiciona PDF só no aparelho: mandar pra mesa é só do mestre (o botão não aparece e o banco recusa)
        checar(await p1.evaluate("document.getElementById('lv-mesa').hidden"), 'o player não tem "Enviar pra mesa"')
        r = await p1.evaluate("""async (sid) => { const out = {};
            try { await window.__cmLivros.enviar({ id: 'do-player', nome: 'x', paginas: 1, dim: [1, 1] }, new Uint8Array(10).buffer); out.enviar = 'gravou'; } catch (e) { out.enviar = 'recusado'; }
            try { await __comuEstado.db.doc('mestres/gm/sessoes/' + sid + '/livros/do-player').set({ nome: 'x' }); out.direto = 'gravou'; } catch (e) { out.direto = 'recusado'; }
            try { await __comuEstado.db.doc('mestres/gm/sessoes/' + sid + '/livrosPartes/teste-mesa~0').delete(); out.apagar = 'apagou'; } catch (e) { out.apagar = 'recusado'; }
            return out; }""", sid)
        checar(r == {'enviar': 'recusado', 'direto': 'recusado', 'apagar': 'recusado'}, f'player não sobe nem apaga livro da mesa no banco: {r}')

        erros = [e for e in erros if 'favicon' not in e]
        print('erros', erros)
        checar(not [e for e in erros if 'baix' in e.lower() or 'deB64' in e or 'is not defined' in e], 'sem erro ao baixar')
        await b.close()
    print('FALHAS:', len(falhas))
    sys.exit(1 if falhas else 0)

if __name__ == "__main__":
    asyncio.run(main())
