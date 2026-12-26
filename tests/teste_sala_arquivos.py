"""Livros da mesa e imagens no servidor da sala (etapa 4 da migração): com salaUrl configurado, o PDF que o mestre
compartilha e as imagens vão pro servidor de arquivos (servidor/src/arquivos.js, aqui pela ponte), não pro
Firestore. O livro antigo (em pedaços no Firestore) o mestre leva pro servidor sozinho ao abrir a sala; a imagem
antiga o servidor traz do Firestore na primeira vez. Player não envia livro pra mesa."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
from sala_teste import Ponte, ligar_sala  # noqa: E402

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)


FS = """(() => { const s = JSON.parse(localStorage.getItem('fakefs') || '{}');
  return Object.keys(s).filter(k => /^assets\\/|\\/livrosPartes\\/|\\/livros\\//.test(k)).sort(); })()"""
# um "PDF" de 2,5 MB com bytes conhecidos (o servidor não abre o PDF; o leitor, sim, mas aqui só conferimos os bytes)
BYTES = "(n, s) => { const u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = (i * 7 + s) & 255; return u; }"
IGUAL = "(a, b) => { a = new Uint8Array(a); b = new Uint8Array(b); if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }"


async def main():
    ponte = Ponte()
    await ponte.iniciar()
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 860})
        await ctx.route('**/*', handler)
        await ligar_sala(ctx, None, ponte)
        erros = []

        async def nova(u):
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
            await pg.route_web_socket('wss://sala.test/**', ponte.rota(pg, u))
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
        # um livro da mesa do jeito antigo (pedaços no Firestore), antes do servidor
        await gm.evaluate("""async ([BYTES]) => { const mk = eval(BYTES), u = mk(1300000, 3), sid = __comuEstado.lob.minhas[0].id, db = { doc: (p) => ({ set: async (d) => { __FAKE.store[p] = d; __FAKE.save(); } }) };
          const b64 = (x) => { let t = ''; for (let i = 0; i < x.length; i += 0x8000) t += String.fromCharCode.apply(null, x.subarray(i, i + 0x8000)); return btoa(t); };
          const base = 'mestres/gm/sessoes/' + sid + '/';
          await db.doc(base + 'livrosPartes/velho~0').set({ livro: 'velho', i: 0, d: b64(u.subarray(0, 600000)) });
          await db.doc(base + 'livrosPartes/velho~1').set({ livro: 'velho', i: 1, d: b64(u.subarray(600000, 1200000)) });
          await db.doc(base + 'livrosPartes/velho~2').set({ livro: 'velho', i: 2, d: b64(u.subarray(1200000)) });
          await db.doc(base + 'livros/velho').set({ nome: 'Livro velho', paginas: 3, partes: 3, tamanho: u.length, autor: 'gm', ts: 1 }); }""", [BYTES])
        fs0 = await gm.evaluate(FS)
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(3000)
        l = await gm.evaluate("(__comuEstado.d.livrosMesa || []).map(l => [l.id, !!l.arquivo])")
        checar(l == [['velho', True]], f'o mestre levou o livro antigo pro servidor ao abrir a sala: {l}')
        checar(any('servidor novo' in t for t in await toasts(gm)), 'e avisou')

        # o player entra e baixa o livro antigo, agora do servidor
        p1 = await nova('p1')
        await p1.click('.sk-escolha.player')
        await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        ok = await p1.evaluate("""async ([BYTES, IGUAL]) => { const l = __cmLivrosLista.find(x => x.id === 'velho');
          const b = await __cmLivros.baixar(l); return eval(IGUAL)(b, eval(BYTES)(1300000, 3)); }""", [BYTES, IGUAL])
        checar(ok, 'o player baixa o livro antigo pelo servidor, com os mesmos bytes')

        # o mestre compartilha um livro novo (vai em pedaços pro servidor); o player baixa
        prog = await gm.evaluate("""async ([BYTES]) => { const ps = []; await __cmLivros.enviar({ id: 'novo', nome: 'Livro novo', paginas: 9, dim: [600, 800] }, eval(BYTES)(2600000, 9).buffer, (x) => ps.push(x)); return ps; }""", [BYTES])
        checar(len(prog) >= 3 and prog[-1] == 1, f'envio com progresso: {prog}')
        await p1.wait_for_timeout(600)
        ok = await p1.evaluate("""async ([BYTES, IGUAL]) => { const l = __cmLivrosLista.find(x => x.id === 'novo'); if (!l) return 'não chegou na lista';
          const ps = []; const b = await __cmLivros.baixar(l, (x) => ps.push(x)); return eval(IGUAL)(b, eval(BYTES)(2600000, 9)) && ps.at(-1) === 1; }""", [BYTES, IGUAL])
        checar(ok is True, f'o player vê o livro novo na lista e baixa: {ok}')
        # o mesmo livro de novo: nada sobe (já está guardado)
        n0 = len(ponte.enviadas)
        prog = await gm.evaluate("""async ([BYTES]) => { const ps = []; await __cmLivros.enviar({ id: 'copia', nome: 'Cópia', paginas: 9 }, eval(BYTES)(2600000, 9).buffer, (x) => ps.push(x)); return ps; }""", [BYTES])
        checar(prog == [1], f'o mesmo arquivo não sobe de novo: {prog}')
        # player não compartilha livro com a mesa
        r = await p1.evaluate("""async ([BYTES]) => __cmArquivos.enviar(eval(BYTES)(1000, 1).buffer, 'application/pdf', __comuEstado.sess.id).then(() => 'enviou', e => e.code)""", [BYTES])
        checar(r == 'invalid_argument', f'o servidor recusa player mandando livro pra mesa: {r}')
        # o mestre tira o livro novo (a cópia continua usando o mesmo arquivo); depois tira a cópia
        await gm.evaluate("__cmLivros.tirar('novo')"); await p1.wait_for_timeout(500)
        ok = await p1.evaluate("""async () => { const l = __cmLivrosLista.find(x => x.id === 'copia'); const b = await __cmLivros.baixar(l); return b.byteLength; }""")
        checar(ok == 2600000, f'tirar um livro não apaga o arquivo que outro ainda usa: {ok}')
        await gm.evaluate("__cmLivros.tirar('copia')"); await p1.wait_for_timeout(500)
        r = await p1.evaluate("""async (id) => __cmArquivos.baixar(id, __comuEstado.sess.id).then(() => 'baixou', e => e.code)""",
                              await gm.evaluate("(__comuEstado.d.livrosMesa.find(x => x.id === 'velho') || {}).arquivo"))
        checar(r == 'baixou', 'o livro velho continua')
        checar(await p1.evaluate("__cmLivrosLista.map(x => x.id).sort().join()") == 'velho', 'a lista do player ficou só com o velho')

        # o limite do mestre: 1 GB somando os livros (aqui, 1023 MB reservados só com os hashes)
        await gm.evaluate("""async () => { const hex = (b) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
          const sha = async (t) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
          for (const [n, mb] of [['a', 300], ['b', 300], ['c', 300], ['d', 121]]) {
            const hashes = await Promise.all(Array.from({ length: mb }, (_, i) => sha(n + i)));
            const r = await fetch(`https://sala.test/arquivo/${await sha(hashes.join(''))}/inicio?sala=${__comuEstado.sess.id}&livro=${n}`, { method: 'POST',
              headers: { Authorization: 'Bearer fake:gm', 'Content-Type': 'application/json' }, body: JSON.stringify({ hashes, tamanho: mb * 1048576, tipo: 'application/pdf' }) });
            if (!r.ok) throw new Error(n + ' ' + r.status); } }""")
        r = await gm.evaluate("""async ([BYTES]) => __cmLivros.enviar({ id: 'grande', nome: 'Grande', paginas: 9 }, eval(BYTES)(2600000, 4).buffer).then(() => 'enviou', e => [e.code, e.limite])""", [BYTES])
        checar(r == ['espaco_livros', 1073741824], f'o livro que passa de 1 GB é recusado: {r}')
        checar(await gm.evaluate("!__cmLivrosLista.some(x => x.id === 'grande')"), 'e não entra na lista da mesa')
        await gm.evaluate("__livroEstante(true)"); await gm.wait_for_timeout(700)
        t = await gm.evaluate("(document.querySelector('.lv-espaco.quase') || {}).textContent || ''")
        checar('de 1 GB' in t and 'acabou' in t, f'a Estante do mestre mostra o espaço: {t}')
        await p1.evaluate("__livroEstante(true)"); await p1.wait_for_timeout(500)
        checar(await p1.evaluate("!document.querySelector('.lv-espaco')"), 'o player não vê essa barra')

        # imagem no quadro: vai pro servidor (id i_<sha>) e aparece pro player
        await gm.bring_to_front()
        await gm.evaluate("__comuAbrir('historia')"); await gm.wait_for_timeout(500)
        await gm.set_input_files('.cm-qdoca input[type=file]', 'src/publico/exemplo/npc-exemplo.jpg'); await gm.wait_for_timeout(2500)
        img = await gm.evaluate("(__comuEstado.d.quadro.find(q => q.tipo === 'imagem') || {}).img || ''")
        checar(img.startswith('i_') and len(img) == 66, f'a imagem do quadro foi pro servidor: {img[:12]}…')
        await p1.bring_to_front(); await p1.evaluate("__comuAbrir('historia')"); await p1.wait_for_timeout(1500)
        src = await p1.evaluate("(document.querySelector('.cm-qtabua .cm-q-imagem img') || {}).src || ''")
        checar(src.startswith('blob:'), f'e aparece pro player: {src[:20]}')
        # imagem antiga (assets do Firestore): o servidor traz uma vez
        await p1.evaluate("""async () => { const db = { doc: (p) => ({ set: async (d) => { __FAKE.store[p] = d; __FAKE.save(); } }) }; await db.doc('assets/fotoVelha').set({ dono: 'p1', url: 'data:image/png;base64,iVBORw0KGgo=', ts: 1 }); }""")
        await gm.wait_for_timeout(500)  # o localStorage de uma aba demora um pouco pra aparecer na outra
        tam = await gm.evaluate("async () => (await (await fetch(await __cmArquivos.imagem('fotoVelha'))).arrayBuffer()).byteLength")
        checar(tam == 8, f'a imagem antiga vem pelo servidor: {tam} bytes')

        fs1 = await gm.evaluate(FS)
        novos = [k for k in fs1 if k not in fs0 and k != 'assets/fotoVelha']
        checar(not novos, f'nada de livro ou imagem novo no Firestore: {novos}')
        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    ponte.proc.stdin.close()
    await ponte.proc.wait()
    if falhas:
        print(f'\n{len(falhas)} falha(s)')
        sys.exit(1)
    print('\ntudo certo')


asyncio.run(main())
