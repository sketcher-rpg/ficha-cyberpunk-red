"""A mesma ficha em duas abas do mesmo navegador (uma ficha só guardada, duas telas): o que se escreve numa aparece na
outra, nenhuma apaga o que a outra salvou, e a ficha que o mestre vê fica com as duas mudanças."""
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


CAMPO = "(k) => document.querySelector(`[data-f=\"${k}\"]`).value"
SALVO = "(k) => (JSON.parse(localStorage.getItem('cpr-ficha-v1')) || {})[k]"
NO_MESTRE = "(k) => (((__comuEstado.d.fichas || []).find(f => f.id === 'p1') || {}).dados || {})[k]"
# como quem digita, em qualquer página da ficha e sem trazer a aba pra frente
MUDA = """([k, v]) => { const e = document.querySelector(`[data-f="${k}"]`); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }"""


async def main():
    ponte = Ponte()
    await ponte.iniciar()
    async with async_playwright() as p:
        b = await lancar(p)
        erros, gravou = [], []
        mandar = ponte.mandar

        def mandar_contando(o):
            if o.get('op') == 'msg' and '"c":"fichas"' in o['dado']:
                gravou.append(o['dado'])
            mandar(o)
        ponte.mandar = mandar_contando

        async def contexto():
            ctx = await b.new_context(viewport={'width': 1300, 'height': 860})
            await ctx.route('**/*', handler)
            await ligar_sala(ctx)
            return ctx

        async def nova(ctx, u, fim='&login=1'):  # solo=1 nas abas do player: as duas leem a mesma chave, como no site
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
            await pg.route_web_socket('wss://sala.test/**', ponte.rota(pg, u))
            await pg.goto(f'https://ficha.test/index.html#u={u}{fim}')
            await pg.wait_for_timeout(1300)
            return pg

        async def escrever(pg, k, v):
            await pg.bring_to_front()
            await pg.evaluate(MUDA, [k, v])
            await pg.wait_for_timeout(700)

        async def as_duas(a, z, ks, certo, msg):
            for quem, pg, f in (('tela da 1ª aba', a, CAMPO), ('tela da 2ª aba', z, CAMPO), ('ficha salva', a, SALVO)):
                v = [await pg.evaluate(f, k) or '' for k in ks]
                checar(v == certo, f'{msg}, {quem}: {v}')

        # ----- sem conta: só o navegador -----
        ctx = await contexto()
        a, z = await nova(ctx, 'anon', '&solo=1'), await nova(ctx, 'anon', '&solo=1')
        await escrever(a, 'NOTAS 1', 'nota da 1ª aba')
        await escrever(z, 'VÍCIOS', 'vício da 2ª aba')
        await as_duas(a, z, ['NOTAS 1', 'VÍCIOS'], ['nota da 1ª aba', 'vício da 2ª aba'], 'uma aba de cada vez')

        await asyncio.gather(a.evaluate(MUDA, ['NOTAS 2', 'juntos 1']), z.evaluate(MUDA, ['NOTAS 3', 'juntos 2']))
        await a.wait_for_timeout(1000)
        await as_duas(a, z, ['NOTAS 2', 'NOTAS 3'], ['juntos 1', 'juntos 2'], 'as duas no mesmo instante')

        # um botão que muda a ficha e salva na hora, e a outra aba ainda com algo por salvar
        await z.evaluate(MUDA, ['NOTAS 4', 'por salvar'])
        await a.evaluate("([k, v]) => { document.querySelector(`[data-f=\"${k}\"]`).value = v; save(); }", ['NOTAS 5', 'do botão'])
        await a.wait_for_timeout(1000)
        await as_duas(a, z, ['NOTAS 4', 'NOTAS 5'], ['por salvar', 'do botão'], 'com uma mudança esperando pra salvar')

        await escrever(a, 'NOTAS 1', 'mudou na 1ª')
        await escrever(z, 'NOTAS 1', 'mudou na 2ª')
        await as_duas(a, z, ['NOTAS 1'], ['mudou na 2ª'], 'no mesmo campo vale a última')

        await escrever(a, 'NOTAS 2', '')
        await escrever(z, 'NOTAS 3', 'depois de apagar')
        await as_duas(a, z, ['NOTAS 2', 'NOTAS 3'], ['', 'depois de apagar'], 'o que uma apaga não volta pela outra')

        # uma aba apaga logo depois de a outra salvar: não vira pingue-pongue, e vale quem mexeu por último
        await a.evaluate("() => { window.__n = 0; const s = localStorage.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'cpr-ficha-v1') window.__n++; return s.call(this, k, v); }; }")
        await a.evaluate(MUDA, ['NOTAS 6', 'some já']); await a.wait_for_timeout(500)
        await z.evaluate("() => { document.querySelector('[data-f=\"NOTAS 6\"]').value = ''; save(); }"); await a.wait_for_timeout(1500)
        await as_duas(a, z, ['NOTAS 6'], [''], 'apagado logo em seguida')
        n = await a.evaluate('__n')
        checar(n <= 3, f'uma aba não fica respondendo a outra: {n} gravações')

        # a 2ª aba com outra ficha na tela (a do player, ou uma guardada): a dela não muda, e na volta vem a atual
        await z.evaluate("() => { window.__fichaRemota = { salvou: () => '' }; __fichaAplicar({ 'NOTAS 1': 'outra ficha' }); }")
        await escrever(a, 'NOTAS 1', 'com a outra aberta')
        v = await z.evaluate(CAMPO, 'NOTAS 1')
        checar(v == 'outra ficha', f'a outra ficha aberta na 2ª aba não muda: {v!r}')
        await z.evaluate("() => { window.__fichaRemota = null; __fichaVoltarLocal(); }")
        await escrever(z, 'NOTAS 4', 'voltou')
        await as_duas(a, z, ['NOTAS 1', 'NOTAS 4', 'NOTAS 5'], ['com a outra aberta', 'voltou', 'do botão'], 'depois de voltar pra ficha')

        # limpar a ficha numa aba limpa a outra, e a antiga não volta
        await a.evaluate("() => { localStorage.removeItem('cpr-ficha-v1'); }")
        await z.wait_for_timeout(500)
        v = [await z.evaluate(CAMPO, k) for k in ('NOTAS 1', 'VÍCIOS')]
        checar(v == ['', ''], f'ficha limpa numa aba some da outra: {v}')
        await escrever(z, 'NOTAS 5', 'ficha nova')
        v = [await z.evaluate(SALVO, k) or '' for k in ('NOTAS 1', 'VÍCIOS', 'NOTAS 5')]
        checar(v == ['', '', 'ficha nova'], f'a ficha antiga não volta: {v}')
        await ctx.close()

        # ----- numa sessão: a ficha que o mestre vê -----
        ctx = await contexto()
        gm = await nova(ctx, 'gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa das duas abas')
        await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2000)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1200)
        a = await nova(ctx, 'p1', '&login=1&solo=1')
        await a.click('.sk-escolha.player')
        await buscar(a, code)
        await a.click('#comu button:has-text("Confirmar entrada")'); await a.wait_for_timeout(1500)
        await a.evaluate(IR_FICHA); await a.wait_for_timeout(500)
        await escrever(a, 'NOME', 'Kira Navalha'); await a.wait_for_timeout(2000)
        z = await nova(ctx, 'p1', '&login=1&solo=1')
        if await z.locator('.sk-escolha.player').is_visible():
            await z.click('.sk-escolha.player')
        await z.wait_for_timeout(2000)
        checar(await z.evaluate("Object.keys(__cmFichasSync()).length") == 1, 'a 2ª aba também está ligada na sessão')
        await a.evaluate(MUDA, ['NOTAS 1', 'nota da 1ª aba']); await a.wait_for_timeout(2500)
        await z.evaluate(MUDA, ['VÍCIOS', 'vício da 2ª aba']); await a.wait_for_timeout(3000)
        ks, certo = ['NOME', 'NOTAS 1', 'VÍCIOS'], ['Kira Navalha', 'nota da 1ª aba', 'vício da 2ª aba']
        await as_duas(a, z, ks, certo, 'numa sessão')
        v = [await gm.evaluate(NO_MESTRE, k) for k in ks]
        checar(v == certo, f'o mestre vê as duas mudanças: {v}')

        await asyncio.gather(a.evaluate(MUDA, ['NOTAS 2', 'juntos 1']), z.evaluate(MUDA, ['NOTAS 3', 'juntos 2']))
        await a.wait_for_timeout(5000)
        await as_duas(a, z, ['NOTAS 2', 'NOTAS 3'], ['juntos 1', 'juntos 2'], 'numa sessão, no mesmo instante')
        v = [await gm.evaluate(NO_MESTRE, k) for k in ('NOTAS 2', 'NOTAS 3')]
        checar(v == ['juntos 1', 'juntos 2'], f'no mesmo instante, o mestre vê as duas: {v}')

        await gm.evaluate("""() => { const f = __comuEstado.d.fichas.find(f => f.id === 'p1'), sid = __comuEstado.sess.id;
          return __cmSala.col(sid, 'fichas').doc('p1').set({ dados: { ...f.dados, 'NOTAS 4': 'do mestre' }, ts: Date.now(), por: 'gm', nome: 'Kira Navalha' }); }""")
        await a.wait_for_timeout(2500)
        await as_duas(a, z, ['NOTAS 4'], ['do mestre'], 'a mudança do mestre')
        n = len(gravou)
        await a.wait_for_timeout(2500)
        checar(len(gravou) == n and n <= 12, f'as duas abas param de gravar: {n} e depois {len(gravou)}')

        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    ponte.proc.stdin.close()
    await ponte.proc.wait()
    if falhas:
        print(f'\n{len(falhas)} falha(s)')
        sys.exit(1)
    print('\ntudo certo')


asyncio.run(main())
