"""Grupos das páginas salvas (livros/marcacoes.js): sem grupo a lista é a de sempre; o + cria um grupo ali mesmo (nome
e cor da barra); o grupo vira uma linha fininha com o nome na cor dele, que abre e fecha; na janela da página salva
(com a página do livro de fundo) escolhe o grupo; arrastar pelos pontinhos troca de grupo; o menu do grupo apaga sem
apagar as páginas. Tudo fica no aparelho."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
from teste_livro_mesa import pdf_teste  # noqa: E402

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)


LINHAS = "[...document.querySelectorAll('#lv-marks > *')].map(e => e.classList.contains('lv-grupo') ? 'G:' + e.querySelector('.lv-grupo-nome').textContent + ':' + e.querySelector('.lv-grupo-n').textContent : e.classList.contains('bmark') ? 'P' : e.className)"


async def main():
    arq = os.path.join(SAIDA, 'Livro G.pdf')
    with open(arq, 'wb') as f:
        f.write(pdf_teste(5, 1000))
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 800})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        erros = []
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html'); await pg.wait_for_timeout(1500)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
        await pg.evaluate("showPage(5)"); await pg.wait_for_timeout(600)
        await pg.set_input_files('input[type=file][accept*="pdf"]', arq); await pg.wait_for_timeout(1800)
        await pg.evaluate("document.getElementById('lvb-menu').click()"); await pg.wait_for_timeout(800)
        # duas páginas salvas
        for n in range(2):
            if n:
                await pg.evaluate("document.getElementById('lvb-next').click()"); await pg.wait_for_timeout(600)
            await pg.evaluate("document.getElementById('lv-save').click()"); await pg.wait_for_timeout(500)
            checar(await pg.evaluate("document.getElementById('bkmodal').classList.contains('open')"), 'salvar abre a janela da página salva')
            await pg.evaluate("document.getElementById('bk-save').click()"); await pg.wait_for_timeout(300)
        # salvar de novo a mesma página abre a que já existe, em vez de criar outra igual
        await pg.evaluate("document.getElementById('lvb-salvar').click()"); await pg.wait_for_timeout(500)
        checar(await pg.input_value('#bk-page') == '2', 'página já salva: o botão de salvar abre ela pra editar')
        await pg.evaluate("document.getElementById('bk-save').click()"); await pg.wait_for_timeout(300)
        marcas = await pg.evaluate("document.querySelectorAll('#lvregua i').length")
        checar(marcas == 2, f'a régua da barra de baixo marca as páginas salvas: {marcas}')
        linhas = await pg.evaluate(LINHAS)
        checar(linhas == ['P', 'P', 'lv-grupo-mais'], f'sem grupo: as páginas como sempre e o + no fim: {linhas}')
        # cria o grupo pelo +
        await pg.evaluate("document.querySelector('#lv-marks .lv-grupo-mais').click()"); await pg.wait_for_timeout(300)
        await pg.fill('#lv-marks .lv-criar-nome', 'Combate')
        await pg.evaluate("document.querySelector('#lv-marks .lv-criar-ok').click()"); await pg.wait_for_timeout(300)
        linhas = await pg.evaluate(LINHAS)
        checar(linhas == ['G:Combate:0', 'G:Outros:2', 'lv-grupo-mais'], f'grupo criado: linha do grupo e "Sem grupo" com as 2: {linhas}')
        cor = await pg.evaluate("document.querySelector('#lv-marks .lv-grupo .lv-grupo-nome').style.color")
        checar(cor.startswith('rgb'), f'o nome do grupo vem na cor dele: {cor}')
        # na janela, escolhe o grupo; a página do livro aparece de fundo
        await pg.evaluate("document.querySelector('#lv-marks .lv-grupo[data-g=\"\"]').click()"); await pg.wait_for_timeout(300)
        await pg.evaluate("[...document.querySelectorAll('#lv-marks .bmark .bbtns button')].find(b => b.textContent === 'Editar').click()"); await pg.wait_for_timeout(1200)
        # o título de fábrica acompanha a página; escrito à mão, fica
        await pg.fill('#bk-page', '3'); await pg.wait_for_timeout(200)
        t = await pg.input_value('#bk-title')
        checar(t.endswith('pág. 3'), f'título de fábrica acompanha a página: {t}')
        await pg.fill('#bk-title', 'Minha página'); await pg.fill('#bk-page', '1'); await pg.wait_for_timeout(200)
        checar(await pg.input_value('#bk-title') == 'Minha página', 'título escrito à mão não muda com a página')
        foto = await pg.evaluate("(() => { const i = document.getElementById('bk-img'); return { src: !!i.getAttribute('src'), num: document.getElementById('bk-num').textContent }; })()")
        checar(foto['src'] and foto['num'] == '1', f'a página do livro de fundo, com o número: {foto}')
        opc = await pg.evaluate("[...document.querySelectorAll('#bk-grupos .bk-g')].map(b => b.textContent)")
        checar(opc == ['Outros', 'Combate', '+'], f'os grupos na janela, com o + no fim: {opc}')
        await pg.evaluate("[...document.querySelectorAll('#bk-grupos .bk-g')].find(b => b.textContent === 'Combate').click()")
        await pg.evaluate("document.getElementById('bk-save').click()"); await pg.wait_for_timeout(300)
        linhas = await pg.evaluate(LINHAS)
        checar(linhas[:2] == ['G:Combate:1', 'P'] and 'G:Outros:1' in linhas, f'salvou no grupo (que fica aberto): {linhas}')
        cor = await pg.evaluate("[...document.querySelectorAll('#lvregua i')].map(i => i.style.background)")
        checar(any(cor) and not all(cor), f'na régua, a página do grupo tem a cor dele: {cor}')
        # arrastar o card (de qualquer ponto, menos os botões) pro "Outros"
        pega = await pg.evaluate("(() => { const r = document.querySelector('#lv-marks .bmark .bi').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()")
        alvo = await pg.evaluate("(() => { const r = document.querySelector('#lv-marks .lv-grupo[data-g=\"\"]').getBoundingClientRect(); return [r.x + 40, r.y + r.height / 2]; })()")
        await pg.mouse.move(*pega); await pg.mouse.down()
        await pg.mouse.move(alvo[0], alvo[1], steps=6); await pg.mouse.up(); await pg.wait_for_timeout(300)
        linhas = await pg.evaluate(LINHAS)
        checar('G:Combate:0' in linhas and 'G:Outros:2' in linhas, f'arrastou o card pro "Outros": {linhas}')
        # reorganizar: arrastar uma página pra antes da outra, e um grupo pra antes do outro
        ids = await pg.evaluate("[...document.querySelectorAll('#lv-marks .bmark')].map(c => c.dataset.id)")
        de = await pg.evaluate("(() => { const r = document.querySelectorAll('#lv-marks .bmark')[1].querySelector('.bi').getBoundingClientRect(); return [r.x + 20, r.y + r.height / 2]; })()")
        pra = await pg.evaluate("(() => { const r = document.querySelectorAll('#lv-marks .bmark')[0].getBoundingClientRect(); return [r.x + 30, r.y + 6]; })()")
        await pg.mouse.move(*de); await pg.mouse.down(); await pg.mouse.move(pra[0], pra[1], steps=6); await pg.mouse.up(); await pg.wait_for_timeout(300)
        ids2 = await pg.evaluate("[...document.querySelectorAll('#lv-marks .bmark')].map(c => c.dataset.id)")
        checar(ids2 == ids[::-1], f'arrastou a 2ª página pra antes da 1ª: {ids} → {ids2}')
        await pg.evaluate("document.querySelector('#lv-marks .lv-grupo-mais').click()"); await pg.wait_for_timeout(200)
        await pg.fill('#lv-marks .lv-criar-nome', 'NPCs')
        await pg.evaluate("document.querySelector('#lv-marks .lv-criar-ok').click()"); await pg.wait_for_timeout(300)
        de = await pg.evaluate("(() => { const r = document.querySelector('#lv-marks .lv-grupo[data-g=\"NPCs\"]').getBoundingClientRect(); return [r.x + 40, r.y + r.height / 2]; })()")
        pra = await pg.evaluate("(() => { const r = document.querySelector('#lv-marks .lv-grupo[data-g=\"Combate\"]').getBoundingClientRect(); return [r.x + 40, r.y + 3]; })()")
        await pg.mouse.move(*de); await pg.mouse.down(); await pg.mouse.move(pra[0], pra[1], steps=6); await pg.mouse.up(); await pg.wait_for_timeout(300)
        ordem = await pg.evaluate("[...document.querySelectorAll('#lv-marks .lv-grupo')].map(e => e.dataset.g)")
        checar(ordem == ['NPCs', 'Combate', ''], f'arrastou o grupo NPCs pra antes de Combate: {ordem}')
        # menu do grupo (botão direito) apaga o grupo sem apagar as páginas
        await pg.evaluate("document.querySelector('#lv-marks .lv-grupo[data-g=\"Combate\"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))"); await pg.wait_for_timeout(300)
        checar(await pg.evaluate("!!document.querySelector('#lv-marks .lv-gmenu')"), 'botão direito no grupo abre o menu')
        await pg.evaluate("document.querySelector('#lv-marks .lv-gmenu-apagar').click()"); await pg.wait_for_timeout(300)
        await pg.click('.cfm .ok'); await pg.wait_for_timeout(300)
        linhas = await pg.evaluate(LINHAS)
        checar(linhas[:1] == ['G:NPCs:0'] and linhas.count('P') == 2, f'grupo apagado: as páginas continuam, sem grupo: {linhas}')
        await pg.reload(); await pg.wait_for_timeout(1500)
        n = await pg.evaluate("JSON.parse(localStorage.getItem('cpr-livros-v1') || '[]').length")
        checar(n == 2, f'as páginas salvas continuam depois de recarregar: {n}')
        # a gaveta estica puxando a borda
        await pg.evaluate("showPage(5)"); await pg.wait_for_timeout(500)
        await pg.evaluate("document.getElementById('lvb-menu').click()"); await pg.wait_for_timeout(800)
        r = await pg.evaluate("(() => { const r = document.querySelector('#lvdrawer .lv-gw-pega').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, document.getElementById('lvdrawer').getBoundingClientRect().width]; })()")
        await pg.mouse.move(r[0], r[1]); await pg.mouse.down(); await pg.mouse.move(r[0] - 150, r[1], steps=5); await pg.mouse.up(); await pg.wait_for_timeout(300)
        w = await pg.evaluate("document.getElementById('lvdrawer').getBoundingClientRect().width")
        checar(w > r[2] + 100 and await pg.evaluate("+localStorage.getItem('cpr-lv-gaveta') > 0"), f'a gaveta esticou e ficou guardada: {r[2]} → {w}')
        checar(not erros, f'sem erro no console: {erros[:3]}')
        await b.close()
    if falhas:
        sys.exit(1)


asyncio.run(main())
