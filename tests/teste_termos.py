"""Termos de Uso e Privacidade: aceite obrigatório na primeira visita, comprovante na conta, páginas próprias,
links fixos e "Excluir conta" apagando os dados da pessoa (e as sessões, se for mestre)."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        # ---- 1) primeira visita: a tela de aceite cobre tudo ----
        ctx = await b.new_context(viewport={'width': 1280, 'height': 860}, termos=False)
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        erros = []
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#u=p1&login=1')
        await pg.wait_for_timeout(1500)
        checar(await pg.locator('#sk-termos').is_visible(), 'tela de aceite aparece na primeira visita')
        checar(await pg.locator('.sk-termos-ir').is_disabled(), 'sem marcar, não dá pra continuar')
        await pg.keyboard.press('Escape')
        checar(await pg.locator('#sk-termos').count() == 1, 'Esc não fecha a tela de aceite')
        links = await pg.evaluate("[...document.querySelectorAll('#sk-termos a')].map(a => a.getAttribute('href'))")
        checar(links == ['termos.html', 'privacidade.html'], f'links pros Termos e a Privacidade: {links}')
        await pg.screenshot(path=os.path.join(SAIDA, 'termos-aceite.png'))
        await pg.click('#sk-termos-ok')
        await pg.click('.sk-termos-ir')
        await pg.wait_for_timeout(300)
        checar(await pg.locator('#sk-termos').count() == 0, 'aceitar fecha a tela')
        aceite = await pg.evaluate("JSON.parse(localStorage.getItem('sk-termos'))")
        checar(aceite and aceite['v'] == TERMOS_VERSAO, f'aceite guardado com a versão: {aceite}')
        reg = await pg.evaluate("__FAKE.store['usuarios/p1']")
        checar(reg and reg.get('termos') == TERMOS_VERSAO and reg.get('termosTs'), f'comprovante do aceite na conta: {reg}')
        await pg.reload()
        await pg.wait_for_timeout(1200)
        checar(await pg.locator('#sk-termos').count() == 0, 'aceito uma vez, não aparece de novo')
        # versão nova dos termos: pede de novo
        await pg.evaluate("localStorage.setItem('sk-termos', JSON.stringify({ v: '2000-01-01', ts: 1 }))")
        await pg.reload()
        await pg.wait_for_timeout(1200)
        checar(await pg.locator('#sk-termos').count() == 1, 'versão nova dos termos pede o aceite de novo')
        await pg.click('#sk-termos-ok')
        await pg.click('.sk-termos-ir')
        # links fixos no menu
        menu = await pg.evaluate("[...document.querySelectorAll('#menu .sk-legal a')].map(a => a.getAttribute('href'))")
        checar(menu == ['termos.html', 'privacidade.html'], f'links no menu: {menu}')
        # páginas próprias
        for pag, titulo in [('termos.html', 'Termos de Uso'), ('privacidade.html', 'Política de Privacidade')]:
            p2 = await ctx.new_page()
            await p2.goto('https://ficha.test/' + pag)
            h1 = await txt(p2, 'h1')
            corpo = await p2.evaluate('document.body.innerText')
            # a versão do aceite (TERMOS_VERSAO) é a da página que mudou por último; a outra mostra a versão dela
            versao = TERMOS_VERSAO in corpo if pag == 'termos.html' else 'Versão ' in corpo
            checar(h1 == titulo and versao and 'matheus95533@gmail.com' in corpo, f'{pag}: título, versão e contato')
            if pag == 'termos.html':
                checar('Homebrew Content Policy of R. Talsorian Games' in corpo, 'aviso da R. Talsorian nos Termos')
            await p2.screenshot(path=os.path.join(SAIDA, pag.replace('.html', '.png')), full_page=False)
            await p2.close()
        checar(not erros, f'sem erros: {erros}')
        await ctx.close()

        # ---- 2) excluir conta: mestre com sessão + player que entrou nela ----
        ctx = await b.new_context(viewport={'width': 1280, 'height': 860})
        await ctx.route('**/*', handler)
        gm = await ctx.new_page()
        gm.on('pageerror', lambda e: erros.append('gm ' + str(e)))
        await gm.goto('https://ficha.test/index.html#u=gm&login=1')
        await gm.wait_for_timeout(1300)
        await gm.click('.sk-escolha.mestre')
        await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa pra apagar')
        await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")')
        await gm.wait_for_timeout(2000)
        code = await txt(gm, '.cm-codigo.grande span')
        p1 = await ctx.new_page()
        p1.on('pageerror', lambda e: erros.append('p1 ' + str(e)))
        await p1.goto('https://ficha.test/index.html#u=p1&login=1')
        await p1.wait_for_timeout(1300)
        await p1.click('.sk-escolha.player')
        await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")')
        await p1.wait_for_timeout(1500)
        sid = await p1.evaluate("__comuEstado.sess && __comuEstado.sess.id")
        await p1.evaluate("__comuEstado.db.doc('perfis/p1').set({ apelido: 'Ana', ts: 1 })")
        await p1.evaluate("__comuEstado.db.collection('sessoes/%s/quadro').add({ autor: 'p1', tipo: 'texto', texto: 'oi', x: 10, y: 10, ts: 1 })" % sid)
        await p1.evaluate("__comuEstado.db.collection('sessoes/%s/chat').add({ autor: 'p1', texto: 'oi mesa', ts: 2 })" % sid)
        # recado do mural antigo (de antes da História): também é apagado com a conta
        await p1.evaluate("__FAKE.store['sessoes/%s/mural/velho-p1'] = { autor: 'p1', texto: 'oi', ts: 1 }; __FAKE.save()" % sid)
        await p1.wait_for_timeout(500)

        async def excluir(pg):
            pg.on('dialog', lambda d: d.accept())
            await pg.evaluate("document.querySelector('.cm-conta') && document.querySelector('.cm-conta').click()")
            await pg.wait_for_timeout(300)
            bt = pg.locator('button:has-text("Excluir conta")')
            checar(await bt.count() >= 1, 'botão "Excluir conta" no menu da conta')
            await bt.first.click()
            for _ in range(2):
                await pg.wait_for_timeout(300)
                await pg.locator('.cfm-bts button').last.click()
            await pg.wait_for_timeout(3000)

        await excluir(p1)
        st = await gm.evaluate("JSON.parse(localStorage.getItem('fakefs'))")
        # o registro de membro (membros/p1) é do mestre: fica até ele tirar
        restos = [k for k in st if ('p1' in k.split('/') and '/membros/' not in k) or (k.startswith('sessoes/%s/' % sid) and st[k].get('autor') == 'p1')]
        checar(not restos, f'player: nada dele ficou no banco: {restos}')
        exc = await gm.evaluate("JSON.parse(localStorage.getItem('fake-excluidas') || '[]')")
        checar('p1' in exc, f'conta do player excluída no login: {exc}')

        await gm.reload()
        await gm.wait_for_timeout(1500)
        await excluir(gm)
        st = await gm.evaluate("JSON.parse(localStorage.getItem('fakefs'))")
        restos = [k for k in st if sid in k or k in ('perfis/gm', 'usuarios/gm', 'pedidos/gm') or k.startswith('data/users/gm/')]
        checar(not restos, f'mestre: a sessão dele e os dados dele saíram do banco: {restos}')
        checar(not erros, f'sem erros: {erros}')
        await b.close()
    if falhas:
        raise SystemExit(f'{len(falhas)} falha(s)')

asyncio.run(main())
