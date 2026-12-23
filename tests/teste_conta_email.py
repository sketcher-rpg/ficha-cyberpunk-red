"""Conta por e-mail e senha: criar, entrar, sair, esqueci a senha (pela tela inicial), entrar pela Comunidade (volta pra
ela, sem passar pela tela inicial) e excluir a conta confirmando com a senha. O Firebase falso guarda as contas no
navegador e responde com os mesmos códigos de erro do Firebase."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

URL = 'https://ficha.test/index.html#solo=1'
falhas = []


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)
    if not cond:
        falhas.append(msg)


JANELA = '#sk-conta-email'
ERRO = "(document.querySelector('#sk-conta-email .ini-erro')||{}).textContent||''"
CONTA = "JSON.stringify(window.__cmConta)"


async def preencher(pg, **campos):
    for k, v in campos.items():
        await pg.fill(f'{JANELA} input[name={k}]', v)


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        errs = []

        ctx = await b.new_context(primeira_visita=True, viewport={'width': 1440, 'height': 924}); await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(1500)

        # 1) sem conta: o card mostra Google, Criar conta e Entrar
        txt_conta = await txt(pg, '#sk-rpg .ini-conta') or ''
        checar('Entrar com Google' in txt_conta and 'Criar conta' in txt_conta and 'Já tem uma conta?' in txt_conta, 'sem conta: Google, Criar conta e "Já tem uma conta? Entrar"')

        # 2) criar conta: confere os campos antes de mandar
        await pg.click('#sk-rpg .ini-conta button:has-text("Criar conta")'); await pg.wait_for_timeout(200)
        checar(await pg.locator(f'{JANELA} .ini-janela[data-modo=criar]').is_visible(), 'Criar conta abre a janela')
        checar(await pg.evaluate("document.activeElement.name") == 'nome', 'com o foco no nome')
        await pg.click(f'{JANELA} button[type=submit]'); await pg.wait_for_timeout(150)
        checar('nome' in await pg.evaluate(ERRO), 'sem nome: pede o nome')
        await preencher(pg, nome='Lápis Verdinho', email='lapis@exemplo', senha='segredo1')
        await pg.click(f'{JANELA} button[type=submit]'); await pg.wait_for_timeout(150)
        checar('e-mail' in await pg.evaluate(ERRO), 'e-mail sem domínio: avisa')
        await preencher(pg, email='lapis@exemplo.com', senha='123')
        await pg.click(f'{JANELA} button[type=submit]'); await pg.wait_for_timeout(150)
        checar('6 caracteres' in await pg.evaluate(ERRO), 'senha curta: avisa')
        await pg.screenshot(path=os.path.join(SAIDA, 'conta_criar.png'))
        await preencher(pg, senha='segredo1')
        await pg.click(f'{JANELA} button[type=submit]'); await pg.wait_for_timeout(2000)
        conta = await pg.evaluate(CONTA)
        checar('"nome":"Lápis Verdinho"' in conta and '"provedor":"senha"' in conta, f'criou, recarregou e entrou: {conta}')
        checar('Lápis Verdinho' in (await txt(pg, '#sk-rpg .ini-conta') or '') and 'lapis@exemplo.com' in (await txt(pg, '#sk-rpg .ini-conta') or ''), 'o card mostra o nome e o e-mail')
        checar('Lápis Verdinho' in (await pg.evaluate("localStorage.getItem('sk-conta-vista')") or ''), 'a conta fica lembrada pra próxima abertura')
        uid = await pg.evaluate("__FAKE.user.uid")
        checar(await pg.evaluate(f"(__FAKE.store['usuarios/{uid}']||{{}}).nome") == 'Lápis Verdinho', 'o nome vai pro perfil (usuarios/{uid})')
        await pg.screenshot(path=os.path.join(SAIDA, 'conta_logado.png'))

        # 3) sair da conta (pergunta antes)
        await pg.click('#sk-rpg .ini-conta button:has-text("Sair da conta")'); await pg.wait_for_timeout(200)
        checar(await pg.locator('.cfm-bg').is_visible(), 'Sair pergunta antes (por cima da tela inicial)')
        await pg.click('.cfm-bg .ok'); await pg.wait_for_timeout(2000)
        checar(await pg.evaluate(CONTA) == 'null' and await pg.evaluate("localStorage.getItem('sk-conta-vista')") is None, 'saiu e esqueceu a conta deste aparelho')

        # 4) e-mail já usado; entrar com a senha errada e com a certa
        await pg.click('#sk-rpg .ini-conta button:has-text("Criar conta")'); await pg.wait_for_timeout(200)
        await preencher(pg, nome='Outro', email='lapis@exemplo.com', senha='outrasenha')
        await pg.click(f'{JANELA} button[type=submit]'); await pg.wait_for_timeout(300)
        checar('Já existe uma conta' in await pg.evaluate(ERRO), 'e-mail já usado: manda entrar')
        await pg.click(f'{JANELA} .ini-janela-pe button:has-text("Entrar")'); await pg.wait_for_timeout(200)
        checar(await pg.locator(f'{JANELA} .ini-janela[data-modo=entrar]').is_visible()
               and await pg.input_value(f'{JANELA} input[name=email]') == 'lapis@exemplo.com', 'troca pra Entrar levando o e-mail')
        await preencher(pg, senha='errada')
        await pg.click(f'{JANELA} button[type=submit]'); await pg.wait_for_timeout(300)
        checar('não conferem' in await pg.evaluate(ERRO), 'senha errada: "E-mail ou senha não conferem"')
        checar(await pg.evaluate("document.querySelector('#sk-conta-email button[type=submit]').disabled") is False, 'e o botão volta a funcionar')

        # 5) esqueci a senha: mesma resposta com ou sem conta
        await pg.click(f'{JANELA} button:has-text("Esqueci a senha")'); await pg.wait_for_timeout(200)
        checar(await pg.input_value(f'{JANELA} input[name=email]') == 'lapis@exemplo.com', 'Esqueci a senha leva o e-mail')
        await pg.click(f'{JANELA} button[type=submit]'); await pg.wait_for_timeout(300)
        checar('link chega' in (await txt(pg, f'{JANELA} .ini-ok') or '') and await pg.evaluate("(__FAKE.senhasNovas||[]).includes('lapis@exemplo.com')"), 'manda o link e avisa')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        checar(not await pg.locator(JANELA).is_visible(), 'Esc fecha a janela')
        checar(await pg.evaluate("escolhaRpg.aberta()"), 'e a tela inicial continua')

        # 6) entrar certo, pelo "Já tem uma conta? Entrar"
        await pg.click('#sk-rpg .ini-ja .ini-link'); await pg.wait_for_timeout(200)
        await preencher(pg, email='lapis@exemplo.com', senha='segredo1')
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(2000)
        checar('"provedor":"senha"' in await pg.evaluate(CONTA), 'Enter no formulário entra')
        await ctx.close()

        # 7) pela Comunidade (sem conta): "Entrar com e-mail" volta pra entrada das sessões, sem a tela inicial no meio
        ctx = await b.new_context(viewport={'width': 1300, 'height': 850}); await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(1500)
        await pg.evaluate("localStorage.setItem('fake-contas', JSON.stringify({'ana@exemplo.com': {uid: 'eana', senha: 'segredo2', nome: 'Ana'}}))")
        await pg.click('#comu .sk-escolha.player'); await pg.wait_for_timeout(400)
        await pg.click('#comu .cm-login button:has-text("Entrar com e-mail")'); await pg.wait_for_timeout(200)
        checar(await pg.locator(f'{JANELA} .ini-janela[data-modo=entrar]').is_visible(), 'Comunidade: "Entrar com e-mail" abre a janela por cima')
        await preencher(pg, email='ana@exemplo.com', senha='segredo2')
        await pg.click(f'{JANELA} button[type=submit]'); await pg.wait_for_timeout(2200)
        checar('"nome":"Ana"' in await pg.evaluate(CONTA), 'entrou como Ana')
        checar(not await pg.evaluate("escolhaRpg.aberta()") and await pg.evaluate("__comuLugar.atual()") == 'entrada', 'voltou pra entrada da Comunidade (sem a tela inicial)')

        # 8) excluir a conta de e-mail: pede a senha; errada não apaga nada
        await pg.click('#comu .cm-bar .cm-conta'); await pg.wait_for_timeout(300)
        await pg.click('.cm-conta-painel button:has-text("Excluir conta")'); await pg.wait_for_timeout(200)
        await pg.click('.cfm-bg .ok'); await pg.wait_for_timeout(200)
        checar(await pg.locator('.cfm-bg input[type=password]').is_visible(), 'excluir conta de e-mail pede a senha')
        await pg.fill('.cfm-bg input', 'errada'); await pg.click('.cfm-bg .ok'); await pg.wait_for_timeout(500)
        checar(any('senha não confere' in t for t in await toasts(pg)) and 'ana@exemplo.com' in await pg.evaluate("localStorage.getItem('fake-contas')"), 'senha errada: avisa e não apaga')
        await pg.click('#comu .cm-bar .cm-conta'); await pg.wait_for_timeout(300)
        await pg.click('.cm-conta-painel button:has-text("Excluir conta")'); await pg.wait_for_timeout(200)
        await pg.click('.cfm-bg .ok'); await pg.wait_for_timeout(200)
        await pg.fill('.cfm-bg input', 'segredo2'); await pg.click('.cfm-bg .ok'); await pg.wait_for_timeout(3500)
        checar('ana@exemplo.com' not in (await pg.evaluate("localStorage.getItem('fake-contas')") or ''), 'senha certa: a conta some')
        await ctx.close()

        print('errors', errs)
        if falhas:
            print('FALHOU:', len(falhas), 'checagens')
        await b.close()

asyncio.run(main())
