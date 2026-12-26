import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
sys.argv=['x','ok']

T = "(s)=>[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length).map(e=>e.innerText.replace(/\\s+/g,' ').trim())"
async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width':1400,'height':900}); await ctx.route('**/*', handler)
        errs=[]
        gm = await ctx.new_page(); gm.on('pageerror', lambda e: errs.append(str(e)))
        await gm.goto('https://ficha.test/index.html#u=gm&login=1'); await gm.wait_for_timeout(1300)
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(500)
        for nome in ('Noites de Cromo', 'Porto Sombrio'):
            await gm.click('button:has-text("Nova sessão")'); await gm.fill('label:has-text("Nome da campanha") input', nome)
            await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2000)
            await gm.click('#comu button:has-text("Suas sessões")'); await gm.wait_for_timeout(500)
        await gm.locator("#comu button").filter(has_text="Abrir sala").first.click(); await gm.wait_for_timeout(1500)
        print('na sala:', await gm.evaluate("__comuEstado.sess.nome"))
        # cor azul pelo menu da conta
        await gm.click('#comu .cm-conta'); await gm.wait_for_timeout(300)
        await gm.click('.cm-conta-painel .cm-cor[title="Azul"]'); await gm.wait_for_timeout(400)
        print('cor:', await gm.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--red')"), await gm.evaluate(T, '.cm-conta-painel .cm-cor.on'), await gm.evaluate("localStorage.getItem('cpr-tema-v2')"))
        await gm.screenshot(path='tests/saida/l_cores.png')
        await gm.click('.cm-conta-painel button:has-text("Sessões")'); await gm.wait_for_timeout(700)
        print('lista sem sair:', await gm.evaluate("[!!__comuEstado.sess, __comuEstado.verLobby]"), await gm.evaluate(T, '.cm-volta'), 'tabs escondidas', await gm.evaluate("document.querySelector('.cm-tabs').hidden"))
        await gm.screenshot(path='tests/saida/l_lista.png')
        await gm.click('.cm-volta button:has-text("Voltar pra sala")'); await gm.wait_for_timeout(700)
        print('voltou:', await gm.evaluate("[__comuEstado.sess.nome, __comuEstado.verLobby, __comuEstado.sec]"))
        # Sessões e Perfil ficam no menu da conta; o ☰ só tem as seções da sala
        await gm.click('#comu .cm-app'); await gm.wait_for_timeout(400)
        itens = await gm.evaluate("[...document.querySelectorAll('#menu .cm-go')].map(b=>b.textContent.replace(/\\d+$/,''))")
        print('☰ comunidade:', itens)
        if 'Sessões' in itens or 'Perfis' in itens: print('FALHOU: Sessões/Perfis ainda no menu da esquerda')
        await gm.keyboard.press('Escape'); await gm.wait_for_timeout(300)
        await gm.click('#comu .cm-conta'); await gm.wait_for_timeout(300)
        bts = await gm.evaluate("[...document.querySelectorAll('.cm-conta-painel button')].slice(0,2).map(b=>b.textContent)")
        print('conta começa com:', bts)
        if [b.rstrip('0123456789') for b in bts] != ['Perfil', 'Sessões']: print('FALHOU: Perfil e Sessões no alto do menu da conta')
        await gm.click('.cm-conta-painel button:has-text("Sessões")'); await gm.wait_for_timeout(600)
        print('pela conta:', await gm.evaluate("[!!__comuEstado.sess, __comuEstado.verLobby]"))
        # a última aberta fica em cima, no papel, uma vez só; as outras embaixo
        capa = await gm.evaluate("[...document.querySelectorAll('#comu .cm-ms-capa .cm-sessao-nome')].map(e=>e.textContent)")
        nomes = await gm.evaluate("[...document.querySelectorAll('#comu .cm-sessao .cm-sessao-nome')].map(e=>e.textContent)")
        if capa != ['Porto Sombrio'] or nomes[0] != 'Porto Sombrio' or len(nomes) != len(set(nomes)): print('FALHOU: a última sessão aberta devia estar em cima, uma vez só:', capa, nomes)
        # abrir a mesma sala pelo cartão: só volta
        await gm.locator("#comu .cm-sessao:has-text('Porto Sombrio') button:has-text('Abrir sala')").click(); await gm.wait_for_timeout(700)
        print('mesma sala:', await gm.evaluate("[__comuEstado.sess.nome, __comuEstado.verLobby]"))
        # trocar pra outra
        await gm.click('#comu .cm-conta'); await gm.wait_for_timeout(300)
        await gm.locator('.cm-conta-painel .cm-conta-item').first.click(); await gm.wait_for_timeout(1200)
        print('outra:', await gm.evaluate("[__comuEstado.sess.nome, __comuEstado.verLobby]"))
        await gm.click('#comu .cm-conta'); await gm.wait_for_timeout(300)
        await gm.click('.cm-conta-painel button:has-text("Sair da sala")'); await gm.wait_for_timeout(700)
        print('saiu:', await gm.evaluate("[__comuEstado.sess, __comuEstado.verLobby]"))
        await gm.locator("#comu button").filter(has_text="Abrir sala").first.click(); await gm.wait_for_timeout(1200)
        await gm.evaluate("__comuEstado.ferrVer='combate'; __comuAbrir('ferramentas')"); await gm.wait_for_timeout(700)
        await gm.screenshot(path='tests/saida/l_azul.png')
        await gm.evaluate("__cprEscuro(true)"); await gm.wait_for_timeout(400)
        await gm.screenshot(path='tests/saida/l_azul_escuro.png')
        print('errors', errs)
        await b.close()
asyncio.run(main())
