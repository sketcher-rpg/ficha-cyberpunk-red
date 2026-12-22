"""Bloco "Suas fichas" no menu da conta, logo abaixo de RPG: mostra a última ficha mexida e quantas tem, e leva pra
página Fichas de qualquer lugar (entrada, ficha, ficha guardada, leitura de livro, sessão como mestre e como player)
sem perder o que estava sendo digitado, sem sair da sessão e sem trocar o papel da pessoa."""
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
LONGO = 'Maximiliano Augusto Albuquerque de Night City Terceiro, o Inquebrável Navalha'
GUARD = [{'id': 'a', 'sistema': 'cpr', 'salvoEm': '2026-12-10T12:00:00Z', 'dados': {'NOME': 'Doc'}},
         {'id': 'b', 'sistema': 'cpr', 'salvoEm': '2026-12-21T12:00:00Z', 'dados': {'NOME': 'Yuii', 'PAPEL': 'Solo'}},
         {'id': 'c', 'sistema': 'cpr', 'salvoEm': '2026-12-15T12:00:00Z', 'dados': {'NOME': 'Kira'}}]
BLOCO = """() => { const p = document.getElementById('cm-conta-painel'), b = p.querySelector('.cm-conta-ficha');
  if (!b) return null; const s = b.closest('.cm-conta-sec'), bt = s.querySelector('button'), r = (e) => e.getBoundingClientRect(), pr = r(p);
  return { nome: b.textContent, sub: s.querySelector('small').textContent, ordem: [...p.querySelectorAll('.cm-conta-rot')].map((e) => e.textContent),
           cabe: r(bt).right <= pr.right + 1 && r(b).left >= pr.left - 1 && r(b).right <= r(bt).left && p.scrollWidth <= p.clientWidth + 1 }; }"""
ONDE = "() => { const c = document.getElementById('comu'), e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return [window.__comuLugar.atual(), !!e && c.contains(e), !!document.querySelector('#comu .cm-fx')]; }"
NAS_FICHAS = ['fichas', True, True]
BOTAO = '#cm-conta-painel button:has-text("Abrir fichas")'


async def painel(pg):
    """abre o menu da conta pelo botão que estiver à vista"""
    for b in await pg.locator('.cm-conta').all():
        # a barra da ficha continua por baixo da Comunidade: vale o botão que está por cima de tudo
        if await b.is_visible() and await b.evaluate("(e) => { const r = e.getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!x && e.contains(x); }"):
            await b.click(); await pg.wait_for_timeout(1300)
            return await pg.evaluate(BLOCO)
    raise AssertionError('nenhum botão da conta à vista')


async def ir(pg):
    await pg.click(BOTAO); await pg.wait_for_timeout(600)
    return await pg.evaluate(ONDE)


async def sem_sessao(b, erros):
    async def nova(guard=None, tela=(1300, 860), cel=False, conta='#u=p1&login=1'):
        ctx = await b.new_context(viewport={'width': tela[0], 'height': tela[1]}, is_mobile=cel, has_touch=cel)
        await ctx.route('**/*', handler)
        if guard is not None:
            await ctx.add_init_script("if(!localStorage.getItem(%r))localStorage.setItem(%r,%r)" % (CHAVE, CHAVE, json.dumps(guard)))
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html' + conta); await pg.wait_for_timeout(1500)
        return ctx, pg

    # sem nenhuma ficha, com conta e sem conta
    for conta in ('#u=p1&login=1', '#u=p1'):
        ctx, pg = await nova(conta=conta)
        d = await painel(pg)
        checar(d['nome'] == 'Nenhuma ainda' and d['cabe'], f'{conta}: sem ficha, texto curto: {d}')
        checar(await pg.evaluate(f"localStorage.getItem('{CHAVE}')") is None, f'{conta}: abrir o menu não cria a lista')
        checar(await ir(pg) == NAS_FICHAS, f'{conta}: vai pra página Fichas pela entrada')
        checar(await pg.evaluate("document.getElementById('cm-conta-painel').hidden"), f'{conta}: o menu fecha')
        await ctx.close()

    ctx, pg = await nova(GUARD)
    d = await painel(pg)
    i = d['ordem'].index('RPG')
    checar(d['ordem'][i:i + 3] == ['RPG', 'Suas fichas', 'Aparência'], f'fica logo abaixo de RPG: {d["ordem"]}')
    checar(d['nome'] == 'Yuii' and '3\u00a0fichas' in d['sub'], f'mostra a última mexida e quantas tem: {d}')
    checar(await ir(pg) == NAS_FICHAS, 'pela entrada')

    # já na página Fichas, com uma marcada: o botão só fecha o menu
    await pg.evaluate("document.querySelector('#comu [data-fx=\"a\"] .cm-fx-abre').focus()")
    await pg.click('#comu .cm-fx-todas'); await pg.wait_for_timeout(300)
    n = await pg.evaluate("document.querySelectorAll('#comu .cm-fx-on').length")
    await painel(pg)
    checar(await ir(pg) == NAS_FICHAS and n == 3 and await pg.evaluate("document.querySelectorAll('#comu .cm-fx-on').length") == 3, f'já na página Fichas: nada muda ({n} marcadas)')
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)

    # da página Fichas, Perfil e Sessões do mesmo menu continuam levando pro lugar deles
    await painel(pg); await pg.click('#cm-conta-painel button:has-text("Perfil")'); await pg.wait_for_timeout(500)
    checar((await pg.evaluate(ONDE))[0] == 'perfil:', f'Perfil sai da página Fichas: {await pg.evaluate(ONDE)}')
    await painel(pg); checar(await ir(pg) == NAS_FICHAS, 'pelo Perfil')
    await painel(pg); await pg.click('#cm-conta-painel button:has-text("Sessões")'); await pg.wait_for_timeout(500)
    checar((await pg.evaluate(ONDE))[0] == 'entrada', f'Sessões sai da página Fichas: {await pg.evaluate(ONDE)}')

    # como player, na lista de sessões: o papel fica, e o voltar do navegador devolve pra lista com o nome certo
    await pg.click('.sk-escolha.player'); await pg.wait_for_timeout(500)
    await painel(pg); checar(await ir(pg) == NAS_FICHAS, 'pela lista de sessões')
    checar(await pg.evaluate("__comuEstado.lob.papel") == 'player', 'continua como player')
    await pg.go_back(); await pg.wait_for_timeout(600)
    cid = await txt(pg, '#comu .cm-cidade')
    checar((await pg.evaluate(ONDE))[0] == 'lobby:player' and 'Sess' in (cid or ''), f'o voltar do navegador devolve pra lista de sessões: {cid}')
    await painel(pg); await ir(pg)
    checar('Sessões' in (await txt(pg, '#comu .cm-fx-volta')), 'o voltar da página diz pra onde vai')
    await pg.click('#comu .cm-fx-volta'); await pg.wait_for_timeout(400)
    checar((await pg.evaluate(ONDE))[0] == 'lobby:player', 'e vai')

    # com a ficha aberta: o que acabou de ser digitado fica
    await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(800)
    await painel(pg); await pg.keyboard.press('Escape')
    await pg.fill('[data-f="NOME"]', 'Digitado Agora')
    await pg.evaluate("() => { document.querySelector('.toolbar .cm-conta').click(); [...document.querySelectorAll('#cm-conta-painel button')].find((b) => b.textContent === 'Abrir fichas').click(); }")
    salvo = await pg.evaluate("Object.keys(localStorage).filter((k) => k.endsWith('cpr-ficha-v1')).map((k) => JSON.parse(localStorage.getItem(k)).NOME)")
    await pg.wait_for_timeout(600)
    checar('Digitado Agora' in salvo and await pg.evaluate(ONDE) == NAS_FICHAS, f'pela ficha, sem perder o que foi digitado: {salvo}')

    # com uma ficha guardada aberta: a cópia guarda o que foi digitado
    await pg.click('#comu [data-fx="a"] .cm-fx-abre'); await pg.wait_for_timeout(900)
    await pg.fill('[data-f="NOME"]', 'Doc Novo')
    await pg.evaluate("() => { document.querySelector('.toolbar .cm-conta').click(); [...document.querySelectorAll('#cm-conta-painel button')].find((b) => b.textContent === 'Abrir fichas').click(); }")
    await pg.wait_for_timeout(600)
    nomes = await pg.evaluate(f"JSON.parse(localStorage.getItem('{CHAVE}')).map((x) => x.dados.NOME)")
    checar(sorted(nomes) == ['Doc Novo', 'Kira', 'Yuii'] and await pg.evaluate(ONDE) == NAS_FICHAS, f'pela ficha guardada, sem perder o que foi digitado: {nomes}')
    checar(not await pg.evaluate("document.body.classList.contains('cm-guardada')"), 'e a cópia fecha')
    d = await painel(pg)
    checar(d['nome'] == 'Doc Novo', f'o menu mostra a que acabou de mudar: {d["nome"]}')
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)

    # na leitura de um livro, a conta fica na barra da leitura
    await pg.evaluate("window.__comuLugar.ir(null)"); await pg.evaluate("showPage(5)"); await pg.wait_for_timeout(900)
    await pg.click('#lvbar .cm-conta'); await pg.wait_for_timeout(1300)
    checar(await ir(pg) == NAS_FICHAS, f'pela leitura de um livro: {await pg.evaluate(ONDE)}')
    await ctx.close()

    # nome muito comprido no celular: não empurra o botão pra fora
    for tela in ((390, 844), (320, 640)):
        ctx, pg = await nova([dict(GUARD[1], dados={'NOME': LONGO}), {'id': 'z', 'sistema': 'cpr', 'salvoEm': '2026-12-01T12:00:00Z', 'dados': {'NOME': 'X' * 60}}], tela, True)
        d = await painel(pg)
        checar(d['nome'] == LONGO and d['cabe'], f'{tela[0]}px: nome comprido cabe: {d}')
        await pg.screenshot(path=os.path.join(SAIDA, f'conta_fichas_{tela[0]}.png'))
        checar(await ir(pg) == NAS_FICHAS, f'{tela[0]}px: vai pra página Fichas')
        await ctx.close()


async def na_sessao(b, erros):
    ctx = await b.new_context(viewport={'width': 1300, 'height': 860}); await ctx.route('**/*', handler)

    async def nova(u):
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
        await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_timeout(1300)
        return pg

    NO_MESTRE = "((__comuEstado.d.fichas || []).find((f) => f.id === 'p1') || { dados: {} }).dados.NOME"
    LIGADA = "[!!__comuEstado.sess, __comuEstado.lob.papel]"
    gm = await nova('gm')
    await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
    await gm.click('button:has-text("Nova sessão")')
    await gm.fill('label:has-text("Nome da campanha") input', 'Mesa')
    await gm.select_option('label:has-text("Entrada") select', 'automatica')
    await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
    code = await txt(gm, '.cm-codigo.grande span')
    await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1500)
    p1 = await nova('p1')
    await p1.click('.sk-escolha.player'); await buscar(p1, code)
    await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
    await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(600)
    await p1.fill('[data-f="NOME"]', 'Kira'); await p1.wait_for_timeout(2500)

    # player, com a ficha aberta: continua na sessão, e a ficha continua indo pro mestre depois de voltar
    await painel(p1); checar(await ir(p1) == NAS_FICHAS, 'player: pela ficha, numa sessão')
    checar(await p1.evaluate(LIGADA) == [True, 'player'], f'player: continua na sessão, como player: {await p1.evaluate(LIGADA)}')
    await painel(p1); await p1.click('#cm-conta-painel button:has-text("Ir pra sala")'); await p1.wait_for_timeout(600)
    checar((await p1.evaluate(ONDE))[0].startswith('sala:'), 'player: volta pra sala')
    await painel(p1); checar(await ir(p1) == NAS_FICHAS, 'player: pela sala')
    await painel(p1); await p1.click('#cm-conta-painel button:has-text("Sessões")'); await p1.wait_for_timeout(500)
    checar((await p1.evaluate(ONDE))[0] == 'lobby:player', f'player: Sessões mostra as sessões: {await p1.evaluate(ONDE)}')
    await painel(p1); await p1.click('#cm-conta-painel button:has-text("Ir pra sala")'); await p1.wait_for_timeout(500)
    await painel(p1); await p1.click('#cm-conta-painel button:has-text("Ir pra ficha")'); await p1.wait_for_timeout(900)
    await p1.fill('[data-f="NOME"]', 'Kira Depois'); await p1.wait_for_timeout(2500)
    nome = await gm.evaluate(NO_MESTRE)
    checar(nome == 'Kira Depois', f'player: o que ele muda depois continua chegando no mestre: {nome}')

    # mestre, com a ficha do player aberta e acabando de digitar: a mudança chega e a sessão fica
    await gm.bring_to_front()
    await painel(gm); checar(await ir(gm) == NAS_FICHAS, 'mestre: pela sala')
    checar(await gm.evaluate(LIGADA) == [True, 'mestre'], f'mestre: continua na sessão, como mestre: {await gm.evaluate(LIGADA)}')
    await gm.evaluate("__comuEstado.ferrVer='fichas'; __comuAbrir('ferramentas')"); await gm.wait_for_timeout(800)
    await gm.locator('.cm-fb-player', has_text='Kira').first.dblclick(); await gm.wait_for_timeout(1500)
    await gm.fill('[data-f="NOME"]', 'Kira do Mestre')
    await gm.evaluate("() => { document.querySelector('.toolbar .cm-conta').click(); [...document.querySelectorAll('#cm-conta-painel button')].find((b) => b.textContent === 'Abrir fichas').click(); }")
    await gm.wait_for_timeout(600)
    checar(await gm.evaluate(ONDE) == NAS_FICHAS and not await gm.evaluate("document.body.classList.contains('cm-remota')"), 'mestre: pela ficha do player, que fecha')
    await p1.bring_to_front(); await p1.wait_for_timeout(1500)
    nome = await p1.evaluate("document.querySelector('[data-f=\"NOME\"]').value")
    checar(nome == 'Kira do Mestre', f'mestre: o que ele acabou de digitar chega no player: {nome}')
    await ctx.close()


async def main():
    erros = []
    async with async_playwright() as p:
        b = await lancar(p)
        await sem_sessao(b, erros)
        await na_sessao(b, erros)
        await b.close()
    checar(not erros, f'sem erro de página: {erros}')
    print('FALHAS:', len(FALHAS))
    sys.exit(1 if FALHAS else 0)

asyncio.run(main())
