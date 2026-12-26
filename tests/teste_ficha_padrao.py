"""Livros no menu da ficha guardada e na página Fichas, e a ficha padrão do mestre.

- Livros: o botão da página Fichas abre o leitor e o voltar traz de volta; com uma ficha guardada aberta o menu ☰ tem
  "4 · Livros", e a ficha continua aberta depois de ler (nas páginas separadas e rolando como PDF).
- Tornar padrão (menu ⋮): a pessoa escolhe uma ou mais sessões em que é mestre; cada sessão tem uma ficha só, e a marca na
  lista diz onde. Não muda a ordem nem a ficha das sessões.
- Mestre com padrão: cai nela nas sessões escolhidas, e na sala nas outras; o que muda vai pra cópia e não vai pro servidor; a marca leva pra
  sala; a ficha de NPC passa na frente e a padrão volta depois; backup do menu é o dela.
- Trocar, tirar e apagar: vale na próxima entrada; sem padrão o mestre cai na sala, como antes.
- Quem marcou na primeira versão (padrao: true, valia em todas) continua com ela em todas até escolher as sessões.
- Player: a ficha padrão não entra na sessão em que a pessoa joga como player.
"""
import asyncio
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

FALHAS = []


def checar(ok, msg):
    print(('ok: ' if ok else 'FALHOU: ') + msg)
    if not ok:
        FALHAS.append(msg)


CHAVE = 'sk-fichas-guardadas-v1'
GUARD = [{'id': i, 'sistema': 'cpr', 'salvoEm': f'2026-12-{d}T12:00:00Z', 'dados': {'NOME': n, 'PAPEL': 'Solo'}}
         for i, d, n in (('a', 21, 'Yuii'), ('b', 15, 'Kira'), ('c', 10, 'Doc'))]
LISTA = f"JSON.parse(localStorage.getItem('{CHAVE}'))"
# id da ficha -> nomes das sessões em que ela é a padrão
PADRAO = f"Object.fromEntries({LISTA}.filter((x) => x.padraoEm).map((x) => [x.id, x.padraoEm.map((i) => (__comuEstado.lob.minhas.find((s) => s.id === i) || {{}}).nome).sort()]))"
SELOS = "Object.fromEntries([...document.querySelectorAll('#comu .cm-fx-padrao')].map((e) => [e.closest('[data-fx]').dataset.fx, e.textContent]))"
NOME = "document.querySelector('[data-f=\"NOME\"]').value"
LUGAR = "__voltar.lugar()"
CLASSES = "['cm-padrao', 'cm-guardada', 'cm-semficha', 'comu-on'].filter((c) => document.body.classList.contains(c))"
NO_SERVIDOR = "(t) => Object.entries(__FAKE.store).filter(([, v]) => JSON.stringify(v).includes(t)).map(([k]) => k)"
VISTA = "(s) => { const e = document.querySelector(s); return !!(e && e.getClientRects().length); }"


async def abrir(b, erros, quem, tela=(1400, 900), cel=False, rolar=False):
    ctx = await b.new_context(viewport={'width': tela[0], 'height': tela[1]}, is_mobile=cel, has_touch=cel, accept_downloads=True)
    await ctx.route('**/*', handler)
    # o Firebase falso separa a ficha por pessoa (gm:, p1:) depois que carrega
    await ctx.add_init_script("try{if(!localStorage.getItem(%r)){localStorage.setItem(%r,%r);for(const u of ['','gm:','p1:'])localStorage.setItem(u+'cpr-ficha-v1',%r)}%s}catch(e){}" % (
        CHAVE, CHAVE, json.dumps(GUARD), json.dumps({'NOME': 'Do Player'}), "localStorage.setItem('sk-paginas','rolar')" if rolar else ''))
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: erros.append(str(e)))
    await pg.goto(f'https://ficha.test/index.html#u={quem}&login=1'); await pg.wait_for_timeout(1500)
    return ctx, pg


async def menu_da(pg, fx, acao):
    await pg.locator(f'#comu [data-fx="{fx}"] .cm-fx-pts').click()
    await pg.locator('#comu .cm-fx-menu button').filter(has_text=acao).click(); await pg.wait_for_timeout(400)


async def padrao_da(pg, fx, sessoes, acao='Tornar padrão'):
    """pelo menu ⋮: deixa marcadas só essas sessões e salva"""
    await menu_da(pg, fx, acao)
    for op in await pg.locator('.cm-fxp-op').all():
        if (await op.get_attribute('aria-pressed') == 'true') != (await op.locator('b').inner_text() in sessoes):
            await op.click()
    await pg.click('.cm-modal-padrao button:has-text("Salvar")'); await pg.wait_for_timeout(500)


async def livros(b, erros, tela, cel, rolar):
    como = f'{"celular" if cel else "PC"}, {"rolando" if rolar else "separadas"}'
    ctx, pg = await abrir(b, erros, 'p1', tela, cel, rolar)
    await pg.click('#comu .cm-fichas-op'); await pg.wait_for_timeout(500)
    await pg.click('#comu .cm-fx-livros'); await pg.wait_for_timeout(900)
    checar(await pg.evaluate(LUGAR) == 'pag:5' and await pg.evaluate("document.body.classList.contains('reading')"), f'{como}: Livros da página Fichas abre o leitor')
    await pg.go_back(); await pg.wait_for_timeout(700)
    checar(await pg.evaluate(LUGAR) == 'fichas', f'{como}: o voltar traz pra página Fichas: {await pg.evaluate(LUGAR)}')

    await pg.click('#comu [data-fx="b"] .cm-fx-abre'); await pg.wait_for_timeout(900)
    await pg.click('#btn-menu'); await pg.wait_for_timeout(900)
    abas = await pg.evaluate("[...document.querySelectorAll('#fold-paginas .tab')].filter((t) => t.getClientRects().length).map((t) => t.textContent)")
    checar([a.split(' · ')[0] for a in abas] == ['1', '2', '3', '4'] and abas[-1] == '4 · Livros', f'{como}: menu da ficha guardada com Livros: {abas}')
    await pg.click('#fold-paginas .tab[data-page="5"]'); await pg.wait_for_timeout(900)
    checar(await pg.evaluate("document.body.classList.contains('reading')") and not await pg.evaluate(VISTA, '.cm-fx-marca'), f'{como}: abre o leitor, sem a marca por cima')
    await pg.click('#lvb-app'); await pg.wait_for_timeout(900)
    await pg.click('#fold-paginas .tab[data-page="0"]'); await pg.wait_for_timeout(600)
    checar(await pg.evaluate(NOME) == 'Kira' and await pg.evaluate(CLASSES) == ['cm-guardada'] and await pg.evaluate(VISTA, '.cm-fx-marca'), f'{como}: pelo ☰ do leitor volta pra ficha guardada, que continua aberta')
    await pg.click('.cm-fx-marca'); await pg.wait_for_timeout(600)
    abas = await pg.evaluate("[...document.querySelectorAll('#fold-paginas .tab')].map((t) => t.textContent)")
    checar(abas[3].startswith('4 · ') and abas[5] == '6 · Livros', f'{como}: fora dela, os números voltam: {abas}')
    await ctx.close()


async def criar(gm, nome):
    await gm.click('button:has-text("Nova sessão")')
    await gm.fill('label:has-text("Nome da campanha") input', nome)
    await gm.select_option('label:has-text("Entrada") select', 'automatica')
    await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
    codigo = await txt(gm, '.cm-codigo.grande span')
    await gm.locator('#comu button').filter(has_text='Suas sessões').first.click(); await gm.wait_for_timeout(400)
    return codigo


async def entrar(gm, nome):
    """da sala ou da ficha: sai da sessão e abre a sala da outra, pela lista do mestre"""
    if await gm.evaluate("!!__comuEstado.sess"):
        await gm.locator('#comu .cm-conta:visible').first.click(); await gm.wait_for_timeout(1300)
        await gm.click('#cm-conta-painel button:has-text("Sair da sala")'); await gm.wait_for_timeout(700)
    await gm.locator('#comu .cm-sessao', has_text=nome).locator('button:has-text("Abrir sala")').click(); await gm.wait_for_timeout(1500)


async def fichas(pg):
    await pg.evaluate("__comuLugar.ir('fichas')"); await pg.wait_for_timeout(600)


async def mestre(b, erros):
    ctx, gm = await abrir(b, erros, 'gm')
    await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
    codigo = await criar(gm, 'Mesa Um')
    await criar(gm, 'Mesa Dois')
    await criar(gm, 'Mesa Três')

    # sem padrão: cai na sala, como sempre
    await entrar(gm, 'Mesa Um')
    checar((await gm.evaluate(LUGAR)).startswith('sala:'), f'sem padrão, o mestre cai na sala: {await gm.evaluate(LUGAR)}')

    # tornar padrão: escolhe as sessões, com a marca, sem mexer na ordem nem na ficha das sessões
    await fichas(gm)
    ordem = await gm.evaluate("[...document.querySelectorAll('#comu [data-fx]')].map((e) => e.dataset.fx)")
    await menu_da(gm, 'b', 'Tornar padrão')
    ops = await gm.evaluate("[...document.querySelectorAll('.cm-fxp-op')].map((e) => [e.querySelector('b').textContent, e.querySelector('small').textContent, e.getAttribute('aria-pressed')])")
    checar(sorted(ops) == [[m, 'Hoje abre na sala', 'false'] for m in ('Mesa Dois', 'Mesa Três', 'Mesa Um')], f'a janela mostra as sessões em que é mestre: {ops}')
    checar(await gm.locator('.cm-modal-padrao button:has-text("Salvar")').is_disabled(), 'sem escolher nada, não tem o que salvar')
    await gm.keyboard.press('Escape'); await gm.wait_for_timeout(300)
    checar(await gm.locator('.cm-modal-padrao').count() == 0 and await gm.evaluate(PADRAO) == {}, 'Esc fecha sem mudar nada')
    await padrao_da(gm, 'b', ['Mesa Um', 'Mesa Dois'])
    checar(await gm.evaluate(PADRAO) == {'b': ['Mesa Dois', 'Mesa Um']} and await gm.evaluate(SELOS) == {'b': 'Padrão em 2 sessões'}, f'uma ficha em duas sessões: {await gm.evaluate(SELOS)}')
    recado = await txt(gm, '#comu .cm-fx-status') or ''
    checar('Mesa Um' in recado and 'Mesa Dois' in recado, f'o recado diz onde: {recado}')
    await padrao_da(gm, 'a', ['Mesa Dois'])
    checar(await gm.evaluate(PADRAO) == {'a': ['Mesa Dois'], 'b': ['Mesa Um']} and await gm.evaluate(SELOS) == {'a': 'Padrão em Mesa Dois', 'b': 'Padrão em Mesa Um'}, f'cada sessão tem uma só: {await gm.evaluate(SELOS)}')
    checar(await gm.evaluate("[...document.querySelectorAll('#comu [data-fx]')].map((e) => e.dataset.fx)") == ordem, 'a ordem da lista não muda')
    await gm.screenshot(path=os.path.join(SAIDA, 'ficha_padrao_lista.png'))

    # cada sessão abre com a dela; a que não foi escolhida, na sala
    await padrao_da(gm, 'c', ['Mesa Três'])
    for mesa, nome in (('Mesa Dois', 'Yuii'), ('Mesa Três', 'Doc'), ('Mesa Um', 'Kira')):
        await gm.evaluate("__comuLugar.ir('lobby:mestre')"); await gm.wait_for_timeout(400)
        await entrar(gm, mesa)
        checar(await gm.evaluate(NOME) == nome and await gm.evaluate(CLASSES) == ['cm-padrao'], f'{mesa}: abre {nome}: {await gm.evaluate(NOME)} {await gm.evaluate(CLASSES)}')
        checar(await gm.evaluate("[__comuEstado.sess.nome, __comuEstado.mestre, __comuEstado.lob.papel]") == [mesa, True, 'mestre'], f'{mesa}: continua mestre, dentro da sessão')
    checar(not await gm.evaluate("document.querySelector('.sheet.sk-ficha [data-f=\"NOME\"]').closest('[inert]')"), 'os campos dela funcionam')
    await gm.screenshot(path=os.path.join(SAIDA, 'ficha_padrao_sessao.png'))

    # o que muda vai pra cópia, não pra ficha de player nem pro servidor
    await gm.fill('[data-f="NOME"]', 'Kira Mudada'); await gm.wait_for_timeout(1500)
    checar(await gm.evaluate(f"{LISTA}.find((x) => x.id === 'b').dados.NOME") == 'Kira Mudada' and (await gm.evaluate(PADRAO))['b'] == ['Mesa Um'], 'a mudança vai pra cópia, que continua a padrão')
    checar(await gm.evaluate("JSON.parse(localStorage.getItem('cpr-ficha-v1')).NOME") == 'Do Player', 'a ficha de player não muda')
    checar(await gm.evaluate(NO_SERVIDOR, 'Kira Mudada') == [], 'e nada dela vai pro servidor')
    async with gm.expect_download() as d:
        await gm.evaluate("salvarBackup()")
    checar(json.load(open(await (await d.value).path(), encoding='utf-8'))['ficha'].get('NOME') == 'Kira Mudada', 'o backup do menu é o da ficha que está na tela')

    # as outras páginas do mestre continuam no menu
    await gm.evaluate("showPage(3)"); await gm.wait_for_timeout(400)
    checar(await gm.evaluate(LUGAR) == 'pag:3', 'Anotações continua abrindo na sessão')
    await gm.evaluate("showPage(0)"); await gm.wait_for_timeout(300)

    # a marca leva pra sala, e a conta leva de volta pra ficha
    await gm.click('.cm-fx-marca'); await gm.wait_for_timeout(700)
    checar((await gm.evaluate(LUGAR)).startswith('sala:'), 'a marca do canto leva pra sala')
    await gm.locator('#comu .cm-conta:visible').first.click(); await gm.wait_for_timeout(1300)
    await gm.click('#cm-conta-painel button:has-text("Ir pra ficha")'); await gm.wait_for_timeout(700)
    checar(await gm.evaluate(NOME) == 'Kira Mudada', 'Ir pra ficha, na conta, volta pra ela')

    # a ficha de um NPC passa na frente; fechou, a padrão volta
    await gm.evaluate("__comuEstado.ferrVer='fichas'; __comuAbrir('ferramentas')"); await gm.wait_for_timeout(800)
    await gm.click('button:has-text("Criar fichas de demonstração")'); await gm.wait_for_timeout(1500)
    await gm.locator('.cm-fb-npc:has-text("Okada")').dblclick(); await gm.wait_for_timeout(1500)
    checar(await gm.evaluate(NOME) == 'Sargento Okada' and 'cm-padrao' not in await gm.evaluate(CLASSES), f'a ficha do NPC abre no lugar: {await gm.evaluate(NOME)} {await gm.evaluate(CLASSES)}')
    checar(await gm.evaluate(f"{LISTA}.find((x) => x.id === 'b').dados.NOME") == 'Kira Mudada', 'e não escreve por cima da padrão')
    await fichas(gm)
    await gm.evaluate("__comuAbrir()"); await gm.wait_for_timeout(500)
    await gm.evaluate(IR_FICHA); await gm.wait_for_timeout(800)
    checar(await gm.evaluate(NOME) == 'Kira Mudada' and await gm.evaluate(CLASSES) == ['cm-padrao'], 'fechada a do NPC, a padrão volta')

    # sair da sala: a padrão sai junto
    await gm.evaluate("__comuLugar.ir('lobby:mestre')"); await gm.wait_for_timeout(400)
    await gm.locator('#comu .cm-conta:visible').first.click(); await gm.wait_for_timeout(1300)
    await gm.click('#cm-conta-painel button:has-text("Sair da sala")'); await gm.wait_for_timeout(700)
    await gm.evaluate("__comuLugar.ir(null)"); await gm.wait_for_timeout(500)
    checar(await gm.evaluate(CLASSES) == ['cm-semficha'], f'fora da sessão, o mestre fica sem ficha, como antes: {await gm.evaluate(CLASSES)}')

    # apagar a padrão avisa, e o mestre volta a cair na sala
    await fichas(gm)
    await gm.locator('#comu [data-fx="b"] .cm-fx-pts').click()
    await gm.locator('#comu .cm-fx-menu button:text-is("Apagar")').click(); await gm.wait_for_timeout(400)
    checar('ficha padrão em Mesa Um' in (await txt(gm, '.cfm p') or ''), f'apagar avisa onde é a padrão: {await txt(gm, ".cfm p")}')
    await gm.click('.cfm .ok'); await gm.wait_for_timeout(500)
    await gm.evaluate("__comuLugar.ir('lobby:mestre')"); await gm.wait_for_timeout(400)
    await entrar(gm, 'Mesa Um')
    checar((await gm.evaluate(LUGAR)).startswith('sala:'), 'sem a padrão dela, a Mesa Um abre na sala')

    # tirar sem apagar
    await fichas(gm)
    await padrao_da(gm, 'a', [], 'Mudar padrão'); await padrao_da(gm, 'c', [], 'Mudar padrão')
    checar(await gm.evaluate(PADRAO) == {} and await gm.evaluate(SELOS) == {}, 'desmarcar as sessões tira a padrão')

    # marcada na primeira versão: vale em todas, até escolher as sessões
    await gm.evaluate(f"(() => {{ const l = {LISTA}; l.find((x) => x.id === 'a').padrao = true; localStorage.setItem('{CHAVE}', JSON.stringify(l)); }})()")
    await fichas(gm)
    checar(await gm.evaluate(SELOS) == {'a': 'Padrão em todas as sessões'}, f'da primeira versão: {await gm.evaluate(SELOS)}')
    await gm.evaluate("__comuLugar.ir('lobby:mestre')"); await gm.wait_for_timeout(400)
    await entrar(gm, 'Mesa Três')
    checar(await gm.evaluate(NOME) == 'Yuii' and await gm.evaluate(CLASSES) == ['cm-padrao'], 'da primeira versão: continua abrindo')
    await fichas(gm)
    await padrao_da(gm, 'c', ['Mesa Três'])
    checar(await gm.evaluate(SELOS) == {'a': 'Padrão em 2 sessões', 'c': 'Padrão em Mesa Três'}, f'a escolhida passa na frente dela: {await gm.evaluate(SELOS)}')
    await padrao_da(gm, 'a', ['Mesa Um'], 'Mudar padrão')
    checar(await gm.evaluate(PADRAO) == {'a': ['Mesa Um'], 'c': ['Mesa Três']} and not await gm.evaluate(f"{LISTA}.some((x) => x.padrao)"), f'escolheu: deixa de valer em todas: {await gm.evaluate(PADRAO)}')

    # como player a padrão não entra: vale a ficha das sessões
    p1 = await ctx.new_page(); p1.on('pageerror', lambda e: erros.append(str(e)))
    await p1.goto('https://ficha.test/index.html#u=p1&login=1'); await p1.wait_for_timeout(1500)
    await p1.click('.sk-escolha.player'); await buscar(p1, codigo)
    await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
    checar(await p1.evaluate(NOME) == 'Do Player' and await p1.evaluate(CLASSES) == [], f'como player entra a ficha das sessões, não a padrão: {await p1.evaluate(NOME)}')
    await ctx.close()


async def main():
    erros = []
    async with async_playwright() as p:
        b = await lancar(p)
        # sem conta: a janela explica
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}); await ctx.route('**/*', handler)
        await ctx.add_init_script("try{localStorage.setItem(%r,%r)}catch(e){}" % (CHAVE, json.dumps(GUARD)))
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#u=p1'); await pg.wait_for_timeout(1500)
        await fichas(pg); await menu_da(pg, 'b', 'Tornar padrão')
        checar('Entre na sua conta' in (await txt(pg, '.cm-fxp') or ''), f'sem conta: {await txt(pg, ".cm-fxp")}')
        await ctx.close()
        for tela, cel in (((1400, 900), False), ((393, 852), True)):
            for rolar in (False, True):
                await livros(b, erros, tela, cel, rolar)
        await mestre(b, erros)
        await b.close()
    checar(not erros, f'sem erro de página: {erros}')
    print('FALHAS:', len(FALHAS))
    sys.exit(1 if FALHAS else 0)

asyncio.run(main())
