"""Fichas e combate pelo servidor da sala (etapa 3 da migração): com salaUrl configurado, a cópia da ficha do player,
as fichas e o estado do mestre, alertas, ataques e o "ao vivo" (em qual ficha o mestre está, o campo do modo ajuda)
passam pelo servidor, com as mesmas regras de quem lê: o player não recebe a ficha de outro nem as do mestre.
Nada disso é gravado no Firestore."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
from sala_teste import Ponte, ligar_sala, site_antigo  # noqa: E402

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)


# o que foi gravado no Firestore falso nessas coleções (o documento da sessão é visto à parte)
FS = """(() => { const s = JSON.parse(localStorage.getItem('fakefs') || '{}');
  return Object.keys(s).filter(k => /\\/(fichas|alertas|ataques|fichasMestre|mestreEstado|vivo)\\//.test(k)).sort(); })()"""
SESS = """(() => { const s = JSON.parse(localStorage.getItem('fakefs') || '{}'), k = Object.keys(s).find(k => /^mestres\\/gm\\/sessoes\\/[^/]+$/.test(k));
  const d = s[k] || {}; return [d.vendo || null, d.ajuda || null]; })()"""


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

        gm = await nova('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa das fichas')
        await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.check('label:has-text("cidade de exemplo") input')
        await site_antigo(gm, True)  # uma mesa criada antes do servidor da sala: a cidade de exemplo fica no Firestore
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        await site_antigo(gm, False)
        code = await txt(gm, '.cm-codigo.grande span')
        fs0 = await gm.evaluate(FS)
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1500)
        sid = ponte.abertas[-1][2]
        n = await gm.evaluate("(__comuEstado.d.fichasM || []).filter(f => f.demo).length")
        checar(n == 9, f'as fichas de demonstração da cidade de exemplo vieram do Firestore pro servidor: {n}')

        # o player entra e escreve o nome na ficha: a cópia vai pro mestre pelo servidor
        p1 = await nova('p1')
        await p1.click('.sk-escolha.player')
        await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(600)
        await p1.fill('[data-f="NOME"]', 'Kira Navalha'); await p1.wait_for_timeout(2500)
        nome = await gm.evaluate("((__comuEstado.d.fichas || []).find(f => f.id === 'p1') || {dados:{}}).dados.NOME")
        checar(nome == 'Kira Navalha', f'a ficha do player chega no mestre: {nome}')

        # o mestre abre a ficha do player e muda um campo: chega no player, e o player vê o aviso "o mestre está na sua ficha"
        await gm.bring_to_front()
        await gm.evaluate("__comuEstado.ferrVer='fichas'; __comuAbrir('ferramentas')"); await gm.wait_for_timeout(800)
        await gm.locator('.cm-fb-player', has_text='Kira').first.dblclick(); await gm.wait_for_timeout(1500)
        await gm.fill('[data-f="NOME"]', 'Kira Navalha Jr.'); await gm.wait_for_timeout(1500)
        await p1.bring_to_front(); await p1.wait_for_timeout(800)
        v = await p1.evaluate("document.querySelector('[data-f=\"NOME\"]').value")
        checar(v == 'Kira Navalha Jr.', f'a mudança do mestre chega na ficha do player: {v}')
        marca = await p1.evaluate("(() => { const m = document.querySelector('.cm-marca'); return m && !m.hidden ? m.innerText.replace(/\\s+/g, ' ') : '' })()")
        checar('mestre está na sua ficha' in marca.lower(), f'o player vê que o mestre está na ficha dele: {marca!r}')

        # modo ajuda: o mestre aponta um campo e ele acende no player
        await gm.evaluate("([sid]) => __cmSala.col(sid, 'vivo').doc('sessao').set({ ajuda: { uid: 'p1', campo: 'NOME', rotulo: 'Nome', ts: Date.now() } }, { merge: true })", [sid])
        await p1.wait_for_timeout(1200)
        foco = await p1.evaluate("window.__cmAjuda ? __cmAjuda().foco : null")
        checar(foco == 'NOME', f'o campo que o mestre aponta acende no player: {foco}')

        # alerta e ataque do mestre
        await gm.evaluate("([sid]) => __cmSala.col(sid, 'alertas').add({ texto: 'Rolem iniciativa!', ts: Date.now(), autor: 'gm' })", [sid])
        await p1.wait_for_timeout(1000)
        alerta = await p1.evaluate("(() => { const e = document.querySelector('.cm-modal-alerta'); return e ? e.innerText : '' })()")
        checar('Rolem iniciativa' in alerta, f'o alerta do mestre aparece pro player: {alerta!r}')
        await p1.click('.cm-modal-alerta button:has-text("Ok")'); await p1.wait_for_timeout(300)
        await gm.evaluate("([sid]) => __cmSala.col(sid, 'ataques').add({ alvo: 'p1', de: 'Gangue do cais', deTipo: 'mestre', texto: 'Rajada', dano: 4, estado: 'pendente', ts: Date.now() })", [sid])
        await p1.wait_for_timeout(1000)
        checar(await p1.locator('.cm-modal-ataque').count() == 1, 'o ataque aparece pro player')
        await p1.click('.cm-modal-ataque button:has-text("Não aceitar")'); await p1.wait_for_timeout(800)
        est = await gm.evaluate("(__comuEstado.d.ataques || []).map(a => a.estado)")
        checar(est == ['contestado'], f'o mestre recebe a resposta do player: {est}')

        # o estado do mestre (ordem de combate) e as fichas de NPC não vão pro player; a ficha do player não vai pra outro
        await gm.evaluate("([sid]) => __cmSala.col(sid, 'mestreEstado').doc('ordem').set({ lista: ['player:p1'], vez: 0, rodada: 1, ts: Date.now() })", [sid])
        await gm.wait_for_timeout(500)
        checar(await gm.evaluate("!!(__comuEstado.d.ordem && __comuEstado.d.ordem.rodada === 1)"), 'a ordem de combate fica com o mestre')
        p2 = await nova('p2')
        await p2.click('.sk-escolha.player')
        await buscar(p2, code)
        await p2.click('#comu button:has-text("Confirmar entrada")'); await p2.wait_for_timeout(1500)
        r = await p2.evaluate("([sid]) => __cmSala.col(sid, 'fichas').doc('p1').set({ dados: { NOME: 'hackeada' }, por: 'p2' }).then(() => 'gravou', e => e.code)", [sid])
        checar(r == 'invalid_argument', f'o servidor recusa outro player mexendo na ficha do p1: {r}')
        r = await p2.evaluate("([sid]) => __cmSala.col(sid, 'alertas').add({ texto: 'falso', ts: Date.now() }).then(() => 'mandou', e => e.code)", [sid])
        checar(r == 'invalid_argument', f'o servidor recusa player mandando alerta: {r}')
        for quem in ('p1', 'p2'):
            vazou = [t for t in ponte.recebido_por(quem) if '"fichasMestre"' in t or '"mestreEstado"' in t
                     or (quem == 'p2' and '"c":"fichas","id":"p1"' in t)]
            checar(not vazou, f'{quem} não recebeu ficha de outro nem coisa só do mestre ({len(vazou)})')
        vazou = [t for t in ponte.recebido_por('p2') if '"ataques"' in t]
        checar(not vazou, 'o ataque do p1 não vai pro p2')

        novos = [k for k in await gm.evaluate(FS) if k not in fs0]  # (as cópias antigas o mestre apaga ao abrir a sala)
        checar(not novos, f'nada de fichas, alertas, ataques ou estado do mestre gravado no Firestore: {novos}')
        checar(await gm.evaluate(SESS) == [None, None], 'o documento da sessão no Firestore não foi tocado (vendo/ajuda)')

        # página Fichas: o player copia pra lista a ficha que tem na sessão (lida no servidor da sala)
        await p1.bring_to_front()
        await p1.evaluate("__comuLugar.ir('fichas')"); await p1.wait_for_timeout(1200)
        linha = p1.locator('#comu .cm-fx-origem', has_text='Mesa das fichas')
        checar(await linha.count() == 1, 'a sessão aparece em Trazer uma ficha')
        if await linha.count():
            await linha.click(); await p1.wait_for_timeout(2500)
        nomes = await p1.evaluate("(JSON.parse(localStorage.getItem('sk-fichas-guardadas-v1'))||[]).map(g=>g.dados.NOME)")
        checar(nomes.count('Kira Navalha Jr.') >= 2, f'a ficha da sessão entrou na lista: {nomes}')
        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    ponte.proc.stdin.close()
    await ponte.proc.wait()
    if falhas:
        print(f'\n{len(falhas)} falha(s)')
        sys.exit(1)
    print('\ntudo certo')


asyncio.run(main())
