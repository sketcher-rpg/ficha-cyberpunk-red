"""O que não pode vazar na sala, no site de verdade com o servidor da sala (tests/ponte_sala.mjs):
NPC oculto não chega nem escondido ao navegador do player; o mestre mostra e oculta na hora; renovar o código mantém
quem já entrou e o código velho não abre mais nada; e a edição do mestre de uma mesa avisa o player que a ficha dele
é a mesma nas outras."""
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


NPCS = "__comuEstado.d.npcs.map(n => n.nome).sort()"
NA_TELA = "[...document.querySelectorAll('#comu .cm-ficha-nome')].map(e => e.textContent).sort()"
PEDIR = """([sid, codigo]) => claude.use('db').then((db) => db.doc('mestres/gm/sessoes/' + sid + '/pedidos/' + __comuEstado.me)
  .set({ gm: 'gm', ...(codigo ? { codigo } : { codigoId: __FAKE.store['mestres/gm/sessoes/' + sid].codigoId }), nome: 'forjado', ts: 1 })).then(() => 'gravou', (e) => e.code)"""


async def main():
    ponte = Ponte()
    await ponte.iniciar()
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 860})
        await ctx.route('**/*', handler)
        await ligar_sala(ctx)
        erros = []

        async def nova(u):
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
            await pg.route_web_socket('wss://sala.test/**', ponte.rota(pg, u))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1')
            await pg.wait_for_timeout(1300)
            return pg

        async def criar(gm, nome):
            await gm.click('button:has-text("Nova sessão")')
            await gm.fill('label:has-text("Nome da campanha") input', nome)
            await gm.select_option('label:has-text("Entrada") select', 'automatica')
            await gm.check('label:has-text("cidade de exemplo") input')
            await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
            return await txt(gm, '.cm-codigo.grande span')

        gm = await nova('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        cod_b = await criar(gm, 'Mesa B')
        await gm.click('#comu button:has-text("Suas sessões")'); await gm.wait_for_timeout(400)
        cod_a = await criar(gm, 'Mesa A')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1500)
        sid_a = ponte.abertas[-1][2]

        # ---------- NPC oculto ----------
        await gm.evaluate("__comuAbrir('npcs')"); await gm.wait_for_timeout(400)
        await gm.click('#comu button:has-text("Novo NPC")'); await gm.wait_for_timeout(300)
        await gm.fill('.jn label:has-text("Nome") input', 'Traidor Zero')
        await gm.fill('.jn label:has-text("Biografia") textarea', 'SEGREDO-DO-MESTRE')
        await gm.check('.jn label:has-text("Ocultar dos jogadores") input')
        await gm.click('.jn button:has-text("Salvar")'); await gm.wait_for_timeout(600)
        checar('Traidor Zero' in await gm.evaluate(NPCS), 'o mestre vê o NPC oculto')

        p1 = await nova('p1')
        await p1.click('.sk-escolha.player')
        await buscar(p1, cod_a)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate("__comuAbrir('npcs')"); await p1.wait_for_timeout(500)
        vazou = [t for t in ponte.recebido_por('p1') if 'Traidor' in t or 'SEGREDO' in t]
        checar(not vazou, f'nada do NPC oculto chegou no navegador do player: {vazou}')
        checar(await p1.evaluate(NPCS) == ['Kira Volt'], f'o player só tem o NPC visível: {await p1.evaluate(NPCS)}')

        await gm.bring_to_front(); await gm.wait_for_timeout(300)
        await gm.locator('#comu .cm-ficha', has_text='Traidor Zero').click(); await gm.wait_for_timeout(300)
        await gm.click('#comu button:has-text("Mostrar aos jogadores")'); await gm.wait_for_timeout(600)
        await p1.bring_to_front(); await p1.wait_for_timeout(500)
        checar('Traidor Zero' in await p1.evaluate(NA_TELA), f'o mestre mostrou e o NPC aparece na hora: {await p1.evaluate(NA_TELA)}')
        await gm.bring_to_front(); await gm.wait_for_timeout(300)
        await gm.click('#comu button:has-text("Ocultar dos jogadores")'); await gm.wait_for_timeout(600)
        await p1.bring_to_front(); await p1.wait_for_timeout(500)
        checar(await p1.evaluate(NPCS) == ['Kira Volt'], f'o mestre ocultou e o NPC some do navegador do player: {await p1.evaluate(NPCS)}')

        # ---------- a mesma ficha em duas mesas ----------
        await p1.click('#comu .cm-bar .cm-conta')
        await p1.click('#cm-conta-painel button:has-text("Sair da sala")')
        await p1.wait_for_selector('.cm-in-codigo, .sk-escolha.player')  # máquina lenta: espera a tela de entrada aparecer
        if not await p1.locator('.cm-in-codigo').count():
            await p1.click('.sk-escolha.player'); await p1.wait_for_timeout(300)
        await buscar(p1, cod_b)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1800)
        await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(600)
        await p1.fill('[data-f="NOME"]', 'Kira Navalha'); await p1.wait_for_timeout(4000)
        await gm.evaluate("""([sid]) => { const f = __comuEstado.d.fichas.find((x) => x.id === 'p1');
          return __cmSala.col(sid, 'fichas').doc('p1').update({ dados: { ...f.dados, NOME: 'Kira da Mesa A' }, ts: Date.now() }); }""", [sid_a])
        await p1.wait_for_timeout(1200)
        t = [x for x in await toasts(p1) if 'O mestre' in x]
        checar(any('“Mesa A”' in x and 'vale também na outra' in x for x in t), f'o aviso diz qual mestre mudou e que vale na outra mesa: {t}')

        # ---------- código de convite ----------
        await gm.bring_to_front()
        await gm.click('#comu .cm-bar .cm-conta')
        await gm.click('#cm-conta-painel button:has-text("Sair da sala")'); await gm.wait_for_timeout(800)
        if not await gm.locator('#comu button').filter(has_text='Renovar código').count():
            await gm.locator('#comu .cm-sessao', has_text='Mesa A').locator('button:has-text("Gerenciar")').click(); await gm.wait_for_timeout(500)
        # a mesa volta pro formato antigo (código no documento da sessão): entrar continua funcionando até renovar
        await gm.evaluate("""([sid, codigo]) => { const s = __FAKE.store['mestres/gm/sessoes/' + sid]; delete s.codigoId; s.codigo = codigo; s.codigosAceitos = [codigo];
          __FAKE.store['convites/' + codigo] = { gm: 'gm', sid, ts: 1 }; delete __FAKE.store['data/users/gm/s-' + sid + '/convite/atual']; __FAKE.save(); }""", [sid_a, cod_a])
        await gm.wait_for_timeout(500)
        checar(await txt(gm, '.cm-codigo.grande span') == cod_a, 'mesa antiga: o mestre continua vendo o código')
        p2 = await nova('p2')
        await p2.click('.sk-escolha.player'); await p2.wait_for_timeout(300)
        await buscar(p2, cod_a)
        await p2.click('#comu button:has-text("Confirmar entrada")'); await p2.wait_for_timeout(1500)
        checar(await p2.evaluate("!!__comuEstado.sess"), 'mesa antiga: o player entra com o código')
        await gm.bring_to_front(); await gm.wait_for_timeout(500)
        await gm.click('#comu button:has-text("Renovar código")'); await gm.wait_for_timeout(300)
        await gm.click('.cfm .ok'); await gm.wait_for_timeout(1200)
        novo = await txt(gm, '.cm-codigo.grande span')
        s = await gm.evaluate("(sid) => __FAKE.store['mestres/gm/sessoes/' + sid]", sid_a)
        checar(novo != cod_a and len(novo) == 9 and s.get('codigoId') and not s.get('codigo') and not s.get('codigosAceitos'), f'código novo, só com o mestre: {s}')
        est = await gm.evaluate("(sid) => ['p1', 'p2'].map((u) => (__FAKE.store['mestres/gm/sessoes/' + sid + '/membros/' + u] || {}).estado)", sid_a)
        checar(est == ['aprovado', 'aprovado'], f'quem já tinha entrado continua na mesa: {est}')
        x = await nova('x')
        await x.click('.sk-escolha.player'); await x.wait_for_timeout(300)
        r = await x.evaluate(PEDIR, [sid_a, cod_a])
        checar(r != 'gravou', f'pedido forjado com o código velho é recusado: {r}')
        r = await x.evaluate(PEDIR, [sid_a, None])
        checar(r != 'gravou', f'pedido forjado sem o código é recusado: {r}')
        await buscar(x, cod_a)
        checar(not await x.locator('#comu button:has-text("Confirmar entrada")').count(), 'o código velho não acha mais a mesa')
        await buscar(x, novo)
        await x.click('#comu button:has-text("Confirmar entrada")'); await x.wait_for_timeout(1500)
        checar(await x.evaluate("!!__comuEstado.sess"), 'com o código novo entra')
        onde = await gm.evaluate("(c) => Object.entries(__FAKE.store).filter(([k, v]) => JSON.stringify(v).includes(c)).map(([k]) => k).sort()", novo)
        checar(onde == [f'data/users/gm/s-{sid_a}/convite/atual', 'pedidos/x'], f'o código só fica com o mestre e com quem digitou: {onde}')

        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    ponte.proc.stdin.close()
    await ponte.proc.wait()
    if falhas:
        print(f'\n{len(falhas)} falha(s)')
        sys.exit(1)
    print('\ntudo certo')


asyncio.run(main())
