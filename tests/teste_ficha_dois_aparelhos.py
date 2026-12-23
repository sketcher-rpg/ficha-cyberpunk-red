"""A mesma conta de player em dois aparelhos (cada um com o navegador dele): o segundo, com a ficha vazia, recebe a da
sessão em vez de apagar a que o mestre vê; o que muda num chega no outro; os dois param de gravar; e, quando as duas
fichas estão preenchidas e são diferentes, vale a que o mestre vê e a outra vai pra lista da página Fichas."""
import asyncio
import json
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


CAMPO = "(k) => document.querySelector(`[data-f=\"${k}\"]`).value"
NO_MESTRE = "(k) => (((__comuEstado.d.fichas || []).find(f => f.id === 'p1') || {}).dados || {})[k]"
GUARDADAS = "(JSON.parse(localStorage.getItem('sk-fichas-guardadas-v1')) || []).map(g => g.dados.NOME)"


async def main():
    ponte = Ponte()
    await ponte.iniciar()
    async with async_playwright() as p:
        b = await lancar(p)
        erros, gravou = [], []

        async def aparelho(banco=None, ficha=None):
            ctx = await b.new_context(viewport={'width': 1300, 'height': 860})
            await ctx.route('**/*', handler)
            await ligar_sala(ctx)
            for k, v in (('fakefs', banco), ('cpr-ficha-v1', ficha), ('p1:cpr-ficha-v1', ficha)):
                if v:
                    await ctx.add_init_script(f"if (localStorage.getItem({json.dumps(k)}) === null) localStorage.setItem({json.dumps(k)}, {json.dumps(v)})")
            return ctx

        async def nova(ctx, u):
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
            await pg.route_web_socket('wss://sala.test/**', ponte.rota(pg, u))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1')
            await pg.wait_for_timeout(1300)
            return pg

        mandar = ponte.mandar

        def mandar_contando(o):
            if o.get('op') == 'msg' and '"c":"fichas"' in o['dado']:
                gravou.append(o['dado'])
            mandar(o)
        ponte.mandar = mandar_contando

        async def escrever(pg, k, v):
            await pg.bring_to_front()
            await pg.fill(f'[data-f="{k}"]', v)

        # o mestre cria a sessão e o player entra pelo PC, com a ficha preenchida
        pc = await aparelho()
        gm = await nova(pc, 'gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa dos dois aparelhos')
        await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2000)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1200)
        p1 = await nova(pc, 'p1')
        await p1.click('.sk-escolha.player')
        await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(500)
        await escrever(p1, 'NOME', 'Kira Navalha')
        await escrever(p1, 'NOTAS 1', 'pistola do PC'); await p1.wait_for_timeout(2500)
        checar(await gm.evaluate(NO_MESTRE, 'NOME') == 'Kira Navalha', 'a ficha do PC chega no mestre')
        banco = json.loads(await p1.evaluate("localStorage.getItem('fakefs')"))
        # o banco falso é um texto só pra todas as abas: a do mestre, gravando junto, pode apagar o pedido do player que
        # acabou de entrar (no Firestore isso não acontece). A cópia dele dentro da sessão tem o mesmo conteúdo
        espelho = next(k for k in banco if k.startswith('mestres/gm/sessoes/') and k.endswith('/pedidos/p1'))
        banco['pedidos/p1'] = {'itens': {espelho.split('/')[3]: banco[espelho]}, 'ts': 1}
        banco = json.dumps(banco)

        # o mesmo player abre a conta no celular, com a ficha vazia: era aqui que a do mestre sumia
        gravou.clear()
        celular = await aparelho(banco)
        c1 = await nova(celular, 'p1')
        await c1.click('.sk-escolha.player'); await c1.wait_for_timeout(3500)
        v = await gm.evaluate(NO_MESTRE, 'NOME')
        checar(v == 'Kira Navalha', f'o celular vazio não apaga a ficha que o mestre vê: {v!r}')
        v = await c1.evaluate(CAMPO, 'NOME')
        checar(v == 'Kira Navalha', f'o celular vazio recebe a ficha: {v!r}')
        checar(await p1.evaluate(CAMPO, 'NOME') == 'Kira Navalha', 'a ficha do PC continua inteira')
        checar(len(gravou) == 0, f'abrir o celular não grava nada no servidor: {len(gravou)}')

        # cada um mexe num campo ao mesmo tempo: os dois ficam com as duas mudanças, e as gravações param
        muda = """([k, v]) => { const e = document.querySelector(`[data-f="${k}"]`); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }"""
        await asyncio.gather(p1.evaluate(muda, ['NOTAS 2', 'do PC']), c1.evaluate(muda, ['NOTAS 3', 'do celular']))
        await p1.wait_for_timeout(5000)
        for quem, pg, f in (('PC', p1, CAMPO), ('celular', c1, CAMPO), ('mestre', gm, NO_MESTRE)):
            v = [await pg.evaluate(f, k) for k in ('NOME', 'NOTAS 1', 'NOTAS 2', 'NOTAS 3')]
            checar(v == ['Kira Navalha', 'pistola do PC', 'do PC', 'do celular'], f'{quem} tem as mudanças dos dois: {v}')
        n = len(gravou)
        await p1.wait_for_timeout(2500)
        checar(len(gravou) == n and n <= 6, f'os dois aparelhos param de gravar: {n} e depois {len(gravou)}')

        # os dois gravam no mesmo milésimo (o relógio das páginas anda de 3 em 3 segundos) e as duas
        # mudanças ficam. São como as de um botão (dado, dano): ninguém digitou no campo
        for pg in (p1, c1):
            await pg.evaluate("() => { const hora = window.__hora = Date.now.bind(Date); Date.now = () => Math.floor(hora() / 3000) * 3000; }")
        botao = "([k, v]) => { document.querySelector(`[data-f=\"${k}\"]`).value = v; save(); }"
        await p1.evaluate("() => new Promise((ok) => setTimeout(ok, 3050 - __hora() % 3000))")  # começo de um passo do relógio
        await asyncio.gather(p1.evaluate(botao, ['ARMA 3', 'botão do PC']), c1.evaluate(botao, ['ARMA 4', 'botão do celular']))
        await p1.wait_for_timeout(6000)
        for quem, pg, f in (('PC', p1, CAMPO), ('celular', c1, CAMPO), ('mestre', gm, NO_MESTRE)):
            v = [await pg.evaluate(f, k) for k in ('ARMA 3', 'ARMA 4')]
            checar(v == ['botão do PC', 'botão do celular'], f'no mesmo milésimo, {quem} fica com as duas mudanças: {v}')
        for pg in (p1, c1):
            await pg.evaluate("() => { Date.now = window.__hora; }")

        # o que o mestre muda continua chegando nos dois
        await gm.evaluate("""() => { const f = __comuEstado.d.fichas.find(f => f.id === 'p1'), sid = __comuEstado.sess.id;
          return __cmSala.col(sid, 'fichas').doc('p1').set({ dados: { ...f.dados, 'NOTAS 4': 'do mestre' }, ts: Date.now(), por: 'gm', nome: 'Kira Navalha' }); }""")
        await p1.wait_for_timeout(1200)
        v = [await pg.evaluate(CAMPO, 'NOTAS 4') for pg in (p1, c1)]
        checar(v == ['do mestre', 'do mestre'], f'a mudança do mestre chega nos dois: {v}')

        # um terceiro aparelho com outra ficha, velha: vale a que o mestre vê, e a velha fica guardada
        outro = await aparelho(banco, json.dumps({'NOME': 'Ficha velha', 'NOTAS 1': 'faca'}))
        o1 = await nova(outro, 'p1')
        await o1.click('.sk-escolha.player'); await o1.wait_for_timeout(3500)
        v = [await gm.evaluate(NO_MESTRE, 'NOME'), await o1.evaluate(CAMPO, 'NOME'), await p1.evaluate(CAMPO, 'NOME')]
        checar(v == ['Kira Navalha'] * 3, f'a ficha velha não vai por cima da que o mestre vê: {v}')
        v = await o1.evaluate(GUARDADAS)
        checar('Ficha velha' in v, f'a ficha velha ficou guardada na página Fichas: {v}')

        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    ponte.proc.stdin.close()
    await ponte.proc.wait()
    if falhas:
        print(f'\n{len(falhas)} falha(s)')
        sys.exit(1)
    print('\ntudo certo')


asyncio.run(main())
