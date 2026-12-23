"""Criação rápida: todo mundo começa com a criação do Cyberpunk; apagando tudo, fica vazia e o mestre monta as etapas no Configurar
(escolha, texto livre, pontos, roleta, valor, página do livro, etapa só pra uma resposta, tabela lida do PDF, aba
Livro, exemplos de temas sorteados), o player
segue os passos e o Pronto preenche a ficha (com as contas que dependem dos atributos). Também: a configuração de
antes (Tabelas) vira etapas, a página do livro aparece no guia e no celular nada passa da largura."""
import asyncio
import os
import sys
import unicodedata
import zlib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

FALHAS = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA') + ' ' + msg)
    if not ok:
        FALHAS.append(msg)


def pdf_numerado(paginas=40, desloc=2, sem_numero=(32,), tabela=20):
    """PDF com texto: a página i do PDF tem o número impresso i - desloc (as primeiras são capa); as de
    sem_numero (abertura de capítulo) não trazem o número. A página `tabela` tem uma tabela de rolagem."""
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', None,
            b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    kids = []
    for i in range(1, paginas + 1):
        n = i - desloc
        linhas = [f'BT /F1 18 Tf 72 740 Td (Capitulo de teste) Tj ET']
        if i == tabela:
            linhas += ['BT /F1 12 Tf 72 680 Td (Tabela de teste) Tj ET', 'BT /F1 10 Tf 72 650 Td (Roll) Tj ET',
                       'BT /F1 10 Tf 160 650 Td (Personalidade) Tj ET', 'BT /F1 10 Tf 360 650 Td (Gosto) Tj ET']
            for k, (a, g) in enumerate([('Timido e reservado', 'Musica'), ('Rebelde', 'Carros'), ('Arrogante', 'Armas')]):
                y = 630 - 20 * k
                linhas += [f'BT /F1 10 Tf 76 {y} Td ({k + 1}) Tj ET', f'BT /F1 10 Tf 160 {y} Td ({a}) Tj ET', f'BT /F1 10 Tf 360 {y} Td ({g}) Tj ET']
        if i == tabela + 1:
            linhas += ['BT /F1 12 Tf 72 680 Td (Atributos do Papel) Tj ET', 'BT /F1 10 Tf 72 650 Td (Roll) Tj ET',
                       'BT /F1 10 Tf 160 650 Td (INT) Tj ET', 'BT /F1 10 Tf 260 650 Td (REF) Tj ET']
            for k, (a, g) in enumerate([('6', '7'), ('8', '5')]):
                y = 630 - 20 * k
                linhas += [f'BT /F1 10 Tf 76 {y} Td ({k + 1}) Tj ET', f'BT /F1 10 Tf 160 {y} Td ({a}) Tj ET', f'BT /F1 10 Tf 260 {y} Td ({g}) Tj ET']
        if n >= 1 and i not in sem_numero:
            linhas.insert(0, f'BT /F1 12 Tf 300 40 Td ({n}) Tj ET')
        else:
            linhas.append('BT /F1 12 Tf 72 700 Td (sem numero) Tj ET')
        cs = '\n'.join(linhas).encode()
        objs.append(b'<< /Length ' + str(len(cs)).encode() + b' >>\nstream\n' + cs + b'\nendstream')
        cid = len(objs)
        objs.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {cid} 0 R >>'.encode())
        kids.append(len(objs))
    objs[1] = (b'<< /Type /Pages /Kids [' + b' '.join(f'{k} 0 R'.encode() for k in kids) + f'] /Count {paginas} >>'.encode())
    out = bytearray(b'%PDF-1.4\n')
    pos = []
    for i, o in enumerate(objs, 1):
        pos.append(len(out))
        out += f'{i} 0 obj\n'.encode() + o + b'\nendobj\n'
    xref = len(out)
    out += f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode()
    for p_ in pos:
        out += f'{p_:010d} 00000 n \n'.encode()
    out += f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode()
    return bytes(out)


CAMPO = "(k)=>{const e=document.querySelector(`[data-f=\"${k}\"]`);return e?e.value:null}"


async def main():
    erros = []
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 860})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(500)
        await pg.fill('[data-f="NOME"]', 'Antigo'); await pg.wait_for_timeout(600)

        # ---------- menu: um botão só; todo mundo começa com a criação do Cyberpunk; apagando, fica vazia ----------
        await pg.click('#btn-menu'); await pg.wait_for_timeout(300)
        grupos = await pg.evaluate("[...document.querySelectorAll('#menu .m-sec')].map(b=>b.textContent.replace('▾','').trim())")
        checar(not any(g.startswith('Criação rápida') for g in grupos), f'sem grupo "Criação rápida" no menu: {grupos}')
        itens = await pg.evaluate("[...document.querySelectorAll('#fold-ficha button')].map(b=>b.textContent.trim())")
        checar(itens[0] == 'Criar personagem', f'"Criar personagem" é o primeiro do grupo Ficha: {itens}')
        await pg.click('#btn-criar'); await pg.wait_for_timeout(300)
        checar(await pg.evaluate("!document.getElementById('sk-cria').hidden && !document.getElementById('menu').classList.contains('open')"), 'abre o guia e fecha o menu')
        nav = await pg.evaluate("[...document.querySelectorAll('.sk-cria-passos span')].map(s=>s.textContent)")
        checar(nav == ['Papel', 'Lifepath', 'Estilo de Vida', 'Pronto'], f'qualquer conta começa com a criação do Cyberpunk: {nav}')
        await pg.click('.sk-cria-x'); await pg.wait_for_timeout(150)
        await pg.evaluate("__criacaoDados.trocar({v:2,etapas:[]})")
        await pg.click('#btn-menu'); await pg.wait_for_timeout(250); await pg.click('#btn-criar'); await pg.wait_for_timeout(300)
        vazio = await txt(pg, '.sk-cria-corpo h3')
        sem = await pg.evaluate("document.querySelector('.sk-cria-passos').hidden && document.querySelector('.sk-cria-rodape .pri').hidden")
        checar(vazio == 'Criação vazia' and sem, f'sem etapas do mestre, nada de passo pronto: {vazio}')
        bts = await pg.evaluate("[...document.querySelectorAll('.sk-cria-topo-bts button')].map(b=>b.getAttribute('aria-label')||b.textContent)")
        checar(len(bts) == 2 and bts[0].startswith('Configurar'), f'no topo, Configurar e o ✕ (Tabelas saiu): {bts}')
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-vazia.png'))

        # ---------- o mestre monta no Configurar ----------
        await pg.click('.sk-cria-corpo button:has-text("Montar no Configurar")'); await pg.wait_for_timeout(200)
        checar(await txt(pg, '.sk-cria-corpo h3') == 'Montar a criação', 'o botão leva pro Configurar')
        await pg.click('.sk-cria-corpo button:has-text("+ Etapa")'); await pg.wait_for_timeout(200)
        await pg.fill('[aria-label="Nome da etapa"]', 'Papel'); await pg.press('[aria-label="Nome da etapa"]', 'Tab')
        await pg.select_option('[aria-label="Adicionar bloco"]', 'escolha'); await pg.wait_for_timeout(200)
        await pg.fill('[aria-label="Escolha: campo da ficha"]', 'papel'); await pg.press('[aria-label="Escolha: campo da ficha"]', 'Tab')
        await pg.fill('[aria-label="Opções de Escolha"]', 'Solo | HABILIDADE DO PAPEL = Consciência de Combate\nNetrunner'); await pg.press('[aria-label="Opções de Escolha"]', 'Tab')
        await pg.select_option('[aria-label="Adicionar bloco"]', 'valor'); await pg.wait_for_timeout(200)
        await pg.fill('[aria-label="Valor: campo da ficha"]', 'campo que nao tem'); await pg.press('[aria-label="Valor: campo da ficha"]', 'Tab')
        checar('não existe' in (await txt(pg, '.sk-cria-et-erro:not(:empty)') or ''), 'avisa quando o campo não existe na ficha')
        await pg.click('.sk-cria-corpo button:has-text("+ Etapa")'); await pg.wait_for_timeout(200)
        await pg.click('.sk-cria-et >> nth=1 >> button:has-text("Só se")'); await pg.wait_for_timeout(200)
        resp = await pg.evaluate("[...document.querySelectorAll('.sk-cria-et')].pop().querySelector('[aria-label=\"Condição 1: pra quais respostas\"]')?.textContent")
        checar(resp == 'SoloNetrunner', f'a etapa pode aparecer só pra uma resposta de uma escolha de outra etapa: {resp}')
        await pg.click('.sk-cria-et >> nth=1 >> .sk-cria-chip:has-text("Netrunner")'); await pg.wait_for_timeout(200)
        salvo = await pg.evaluate("JSON.parse(localStorage.getItem('sk-cpr-criacao-tabelas'))")
        e0 = salvo['etapas'][0]
        ok = salvo['v'] == 2 and len(salvo['etapas']) == 2 and e0['nome'] == 'Papel' and e0['blocos'][0]['campo'] == 'PAPEL' and len(e0['blocos'][0]['opcoes']) == 2
        ok = ok and salvo['etapas'][1]['conds'] == [{'bloco': e0['id'] + ':' + e0['blocos'][0]['id'], 'valores': ['Netrunner']}]
        checar(ok, f'o editor grava no aparelho (o campo digitado vira o da ficha): {salvo}')
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-configurar.png'))
        tema = await pg.evaluate("__criacaoEtapas.tema()")
        ph = await pg.evaluate("document.querySelector('[aria-label=\"Nome da etapa\"]').placeholder")
        checar(tema in await txt(pg, '.sk-cria-tema') and ph.startswith('Nome da etapa (ex.: ') and 'Gangue' not in ph or tema == 'cyberpunk', f'as dicas trazem exemplos do tema sorteado ({tema}): {ph}')
        await pg.click('.sk-cria-link:has-text("Sortear outro tema")'); await pg.wait_for_timeout(150)
        checar(await pg.evaluate("__criacaoEtapas.tema()") != tema, 'dá pra sortear outro tema')

        # ---------- ler a tabela do PDF pra uma roleta ----------
        arq = os.path.join(SAIDA, 'Livro de Regras teste.pdf'); open(arq, 'wb').write(pdf_numerado())
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
        await pg.evaluate("showPage(5)"); await pg.wait_for_timeout(400)
        await pg.set_input_files('input[type=file][accept*="pdf"]', arq); await pg.wait_for_timeout(1500)
        livro = await pg.evaluate("Object.keys(LIVROS).find(id=>LIVROS[id].local)")
        r = await pg.evaluate("(b)=>Promise.all([5,29,30,31].map(n=>__criacaoRapida.paginaNoPdf(b,n)))", livro)
        checar(r == [7, 31, 32, 33], f'acha a página impressa no PDF (capa desloca 2), até a que não traz número: {r}')
        await pg.evaluate("showPage(0)"); await pg.wait_for_timeout(300)
        await pg.click('#btn-menu'); await pg.wait_for_timeout(250)
        await pg.click('#btn-criar'); await pg.wait_for_timeout(200)
        checar(await txt(pg, '.sk-cria-corpo h3') == 'Montar a criação', 'abrindo de novo, continua no Configurar')
        await pg.click('.sk-cria-ed-abas button:has-text("Livro")'); await pg.wait_for_timeout(200)
        await pg.fill('[aria-label="Página impressa no livro"]', '29'); await pg.press('[aria-label="Página impressa no livro"]', 'Enter'); await pg.wait_for_timeout(1500)
        info = await txt(pg, '.sk-cria-pinfo')
        checar(info == 'pág. 31 do PDF' and await pg.evaluate("document.querySelector('.sk-cria-pag').src.startsWith('blob:')"), f'a aba Livro do Configurar mostra a página do livro: {info}')
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-aba-livro.png'))
        await pg.click('.sk-cria-ed-abas button:has-text("Etapas")'); await pg.wait_for_timeout(200)
        await pg.select_option('[aria-label="Adicionar bloco"] >> nth=-1', 'roleta'); await pg.wait_for_timeout(200)
        await pg.fill('[aria-label$="página impressa da tabela no livro"]', '18')
        await pg.click('.sk-cria-corpo button:has-text("Ler a tabela")'); await pg.wait_for_timeout(1500)
        ops = await pg.evaluate("[...document.querySelectorAll('[aria-label$=\"qual tabela da página\"] option')].map(o=>o.textContent)")
        checar(len(ops) == 4 and 'Personalidade' in ops[2], f'acha a tabela da página e oferece as colunas: {ops} {await txt(pg, ".sk-cria-et-erro")}')
        if len(ops) > 2:
            await pg.select_option('[aria-label$="qual tabela da página"]', '1'); await pg.wait_for_timeout(300)
        lido = await pg.evaluate("(()=>{const c=__criacaoDados.local();const b=c.etapas[1].blocos[0];return b&&[b.nome,b.linhas.map(l=>l.de+' '+l.txt)]})()")
        checar(bool(lido) and lido[1] == ['1 Timido e reservado', '2 Rebelde', '3 Arrogante'], f'a roleta recebe as linhas da coluna: {lido}')
        await pg.select_option('[aria-label="Adicionar bloco"] >> nth=-1', 'roleta'); await pg.wait_for_timeout(200)
        await pg.fill('[aria-label$="página impressa da tabela no livro"] >> nth=-1', '19')
        await pg.click('.sk-cria-corpo button:has-text("Ler a tabela") >> nth=-1'); await pg.wait_for_timeout(1500)
        ops = await pg.evaluate("[...[...document.querySelectorAll('[aria-label$=\"qual tabela da página\"]')].pop().options].map(o=>o.textContent)")
        checar(len(ops) > 1 and 'cada coluna no seu campo' in ops[1], f'colunas com nome de campo da ficha viram campos: {ops}')
        if len(ops) > 1:
            await pg.select_option('[aria-label$="qual tabela da página"] >> nth=-1', '0'); await pg.wait_for_timeout(300)
        lido = await pg.evaluate("(()=>{const b=__criacaoDados.local().etapas[1].blocos[1];return b&&b.linhas.map(l=>l.txt)})()")
        checar(lido == ['INT 6 · REF 7 | INT = 6 | REF = 7', 'INT 8 · REF 5 | INT = 8 | REF = 5'], f'cada linha preenche os campos das colunas: {lido}')

        # ---------- a configuração de antes (Tabelas) vira etapa ----------
        v1 = {'v': 1, 'lifepath': [{'id': 'origem', 'nome': 'Região cultural', 'dado': 10, 'campo': 'ORIGENS CULTURAIS', 'linhas': [{'de': 1, 'ate': 1, 'txt': 'América do Norte'}]},
                                    {'id': 'amigo', 'nome': 'Amigo', 'dado': 10, 'campo': 'AMIGOS #', 'grupo': 'amigos', 'linhas': [{'de': 1, 'ate': 1, 'txt': 'Um irmão'}]},
                                    {'id': 'vazia', 'nome': 'Vazia', 'linhas': []}],
              'papeis': {'Solo': {'lifepath': [{'nome': 'Tipo', 'linhas': [{'de': 1, 'ate': 1, 'txt': 'Guarda-costas'}]}], 'pericias': 'Percepção 6'}}}
        await pg.evaluate("(c)=>localStorage.setItem('sk-cpr-criacao-tabelas',JSON.stringify(c))", v1)
        await pg.reload(); await pg.wait_for_timeout(1200)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(500)
        mig = await pg.evaluate("__criacaoDados.atual().etapas.map(e=>[e.nome,e.blocos.map(b=>b.tipo+':'+(b.campo||'')+':'+(b.nome||''))])")
        checar(mig == [['Tabelas antigas', ['roleta:ORIGENS CULTURAIS:Região cultural', 'roleta:AMIGOS 1:Amigo', 'roleta:FLUXO DE VIDA:Solo: Tipo', 'texto::']]],
               f'o que o mestre tinha digitado nas Tabelas vira uma etapa de roletas: {mig}')
        velho = {'v': 2, 'etapas': [{'id': 'a', 'nome': 'Papel', 'blocos': [{'tipo': 'escolha', 'id': 'p', 'campo': 'PAPEL', 'opcoes': ['Solo', 'Tech']}]},
                                    {'id': 'b', 'nome': 'Só Tech', 'papeis': ['Tech'], 'blocos': []}]}
        cond = await pg.evaluate("(c)=>__criacaoDados.limpar(c).etapas[1].conds", velho)
        checar(cond == [{'bloco': 'a:p', 'valores': ['Tech']}], f'"papeis" de antes vira a condição na escolha do campo PAPEL: {cond}')
        cond = await pg.evaluate("()=>__criacaoDados.limpar({v:2,etapas:[{id:'x',cond:{bloco:'a:p',valores:['Solo']}}]}).etapas[0].conds")
        checar(cond == [{'bloco': 'a:p', 'valores': ['Solo']}], f'"cond" (uma só) de antes vira a lista de condições: {cond}')

        # ---------- o player segue a criação ----------
        etapas = [
            {'id': 'papel', 'nome': 'Papel', 'blocos': [
                {'tipo': 'livre', 'id': 'n', 'nome': 'Nome do personagem', 'campo': 'NOME'},
                {'tipo': 'escolha', 'id': 'p', 'nome': 'Papel', 'campo': 'PAPEL', 'opcoes': ['Solo | HABILIDADE DO PAPEL = Consciência de Combate | NIVEL = 4', 'Netrunner | HABILIDADE DO PAPEL = Interface']},
                {'tipo': 'escolha', 'id': 'j', 'nome': 'Jeito', 'campo': '', 'opcoes': ['Rápido', 'Calculado']}]},
            {'id': 'atr', 'nome': 'Atributos', 'texto': 'Divida os pontos.', 'blocos': [
                {'tipo': 'pontos', 'id': 'a', 'nome': 'Corpo', 'total': 7, 'min': 2, 'max': 4, 'modo': 'definir', 'itens': [{'campo': 'TCO', 'nome': 'BODY'}, {'campo': 'FVO', 'nome': 'VON', 'min': 3}]}]},
            {'id': 'gang', 'nome': 'Gangue', 'conds': [{'bloco': 'papel:p', 'valores': ['Solo']}, {'bloco': 'papel:j', 'valores': ['Calculado']}], 'blocos': [
                {'tipo': 'texto', 'id': 't', 'txt': 'Escolha a sua gangue.'},
                {'tipo': 'roleta', 'id': 'r', 'nome': 'Rival', 'dado': 6, 'campo': 'FLUXO DE VIDA', 'linhas': [{'de': 1, 'ate': 6, 'txt': 'Os Animals | NOTAS = Rival dos Animals'}]},
                {'tipo': 'valor', 'id': 'v', 'campo': 'DINHEIRO', 'valor': '200', 'modo': 'somar'},
                {'tipo': 'pagina', 'id': 'g', 'nome': 'Gangues', 'pag': 12}]},
            {'id': 'deck', 'nome': 'Deck', 'cond': {'bloco': 'papel:p', 'valores': ['Netrunner']}, 'blocos': [{'tipo': 'valor', 'id': 'v', 'campo': 'NOTAS', 'valor': 'deck'}]}]
        await pg.evaluate("(e)=>{__criacaoDados.trocar({v:2,etapas:e})}", etapas)
        await pg.click('#btn-menu'); await pg.wait_for_timeout(250)
        await pg.click('#btn-criar'); await pg.wait_for_timeout(200)
        nav = lambda: pg.evaluate("[...document.querySelectorAll('.sk-cria-passos span')].map(s=>s.textContent)")
        checar(await nav() == ['Papel', 'Atributos', 'Pronto'], f'sem resposta, as etapas que dependem dela ficam de fora: {await nav()}')
        await pg.fill('[aria-label="Nome do personagem"]', 'Kira')
        await pg.click('.sk-cria-opc:has-text("Netrunner")'); await pg.wait_for_timeout(100)
        checar(await nav() == ['Papel', 'Atributos', 'Deck', 'Pronto'], f'Netrunner: entra a etapa dele: {await nav()}')
        await pg.click('.sk-cria-opc:has-text("Solo")'); await pg.wait_for_timeout(100)
        checar(await nav() == ['Papel', 'Atributos', 'Pronto'], f'Solo, sem o jeito: a etapa com duas condições ainda fica de fora: {await nav()}')
        await pg.click('.sk-cria-opc:has-text("Calculado")'); await pg.wait_for_timeout(100)
        checar(await nav() == ['Papel', 'Atributos', 'Gangue', 'Pronto'], f'Solo e Calculado: entra a etapa (as duas condições valem): {await nav()}')
        checar(await pg.evaluate("document.querySelector('.sk-cria-opc.on').textContent") == 'Solo', 'a escolha marca a opção (sem o resto da linha)')
        await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(150)
        checar((await txt(pg, '.sk-cria-cont')).startswith('5 de 7'), f'pontos começam no mínimo (a VON tem mínimo 3 só dela): {await txt(pg, ".sk-cria-cont")}')
        checar(await pg.evaluate("document.querySelector('[aria-label=\"Diminuir VON\"]').disabled"), 'não desce abaixo do mínimo do item')
        await pg.click('[aria-label="Aumentar BODY"]'); await pg.wait_for_timeout(80)
        await pg.click('[aria-label="Aumentar BODY"]'); await pg.wait_for_timeout(80)
        cont = await txt(pg, '.sk-cria-cont')
        trava = await pg.evaluate("document.querySelector('[aria-label=\"Aumentar VON\"]').disabled && document.querySelector('[aria-label=\"Aumentar BODY\"]').disabled")
        checar(cont.startswith('7 de 7') and trava, f'gastou os pontos e trava (e o máximo também): {cont}')
        await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(150)
        corpo = await txt(pg, '.sk-cria-corpo')
        checar('Escolha a sua gangue.' in corpo and 'DINHEIRO' in corpo and '200' in corpo, f'mostra o texto e o valor fixo: {corpo[:160]}')
        await pg.click('[aria-label="Girar: Rival"]'); await pg.wait_for_timeout(150)
        gir = await pg.evaluate("[document.querySelector('.sk-cria-lin.on span')?.textContent,!!document.querySelector('.sk-sorte'),!!document.querySelector('.sk-cria-res')]")
        checar(gir == ['Os Animals', False, False], f'a roleta sorteia na hora (sem animação) e marca a linha, sem o campo de escrever: {gir}')
        await pg.click('.sk-cria-ref:has-text("Gangues")'); await pg.wait_for_timeout(1500)
        info = await txt(pg, '.sk-cria-pinfo')
        src = await pg.evaluate("document.querySelector('.sk-cria-pag').src")
        checar(info == 'pág. 14 do PDF' and src.startswith('blob:'), f'a página do livro aparece no guia: {info} {src[:20]}')
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-etapa.png'))
        await pg.click('.sk-cria-lbar button:has-text("Abrir no leitor")'); await pg.wait_for_timeout(800)
        checar(await pg.evaluate("document.getElementById('sk-cria').hidden && !document.querySelector('.sk-cria-volta').hidden"), 'abrir no leitor esconde o guia e deixa o botão de voltar')
        await pg.click('.sk-cria-volta'); await pg.wait_for_timeout(200)
        checar(await pg.evaluate("!document.getElementById('sk-cria').hidden"), 'o botão volta pro guia, no mesmo passo')
        await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(150)
        resumo = await txt(pg, '.sk-cria-resumo')
        checar('Kira' in resumo and 'Solo' in resumo and 'Os Animals' in resumo and 'BODY: 4' in resumo, f'o Pronto mostra o que vai pra ficha: {resumo}')
        checar(not await pg.evaluate("!!document.querySelector('.sk-cria-avisos')"), 'sem aviso quando está tudo escolhido')
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-pronto.png'))
        await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(250)
        checar(await pg.evaluate("!!document.querySelector('.cfm')"), 'pergunta antes de trocar o que já estava na ficha')
        await pg.click('.cfm .ok'); await pg.wait_for_timeout(700)
        vals = {k: await pg.evaluate(CAMPO, k) for k in ['NOME', 'PAPEL', 'HABILIDADE DO PAPEL', 'NIVEL', 'TCO', 'FVO', 'INT', 'PONTOS DE VIDA', 'PONTOS DE VIDA 1', 'GRAVEMENTE FERIDO', 'RESISTÊNCIA A MORTE', 'HUMANIDADE', 'DINHEIRO', 'NOTAS', 'FLUXO DE VIDA']}
        esperado = {'NOME': 'Kira', 'PAPEL': 'Solo', 'HABILIDADE DO PAPEL': 'Consciência de Combate', 'NIVEL': '4', 'TCO': '4', 'FVO': '3', 'INT': '',
                    'PONTOS DE VIDA': '30', 'PONTOS DE VIDA 1': '30', 'GRAVEMENTE FERIDO': '15', 'RESISTÊNCIA A MORTE': '4', 'HUMANIDADE': '', 'DINHEIRO': '200', 'NOTAS': 'Rival dos Animals', 'FLUXO DE VIDA': 'Rival: Os Animals'}
        dif = {k: (vals[k], v) for k, v in esperado.items() if vals[k] != v}
        checar(not dif, f'a ficha recebe só o que as etapas mandam (e as contas do BODY e da VON): {dif or "tudo certo"}')
        salvo = await pg.evaluate("(()=>{for(const k of Object.keys(localStorage)) if(k.includes('ficha')){try{const d=JSON.parse(localStorage.getItem(k));if(d&&d.PAPEL)return d}catch(e){}}return null})()")
        checar(bool(salvo) and salvo.get('PAPEL') == 'Solo' and salvo.get('PONTOS DE VIDA') == '30', 'e ficou salva no navegador')
        checar(await pg.evaluate("document.getElementById('sk-cria').hidden"), 'o guia fecha depois de preencher')

        # ---------- celular ----------
        await pg.set_viewport_size({'width': 390, 'height': 844}); await pg.wait_for_timeout(300)
        await pg.click('#btn-menu'); await pg.wait_for_timeout(250)
        await pg.click('#btn-criar'); await pg.wait_for_timeout(200)
        await pg.click('.sk-cria-opc:has-text("Solo")'); await pg.click('.sk-cria-opc:has-text("Calculado")'); await pg.wait_for_timeout(100)
        for passo in (0, 1, 2):
            await pg.evaluate(f"(()=>{{const e=__criacaoRapida.estado();e.passo={passo};__criacaoRapida.pintar()}})()"); await pg.wait_for_timeout(150)
            larg = await pg.evaluate("(()=>{const c=document.querySelector('.sk-cria-corpo');return [c.scrollWidth,c.clientWidth]})()")
            checar(larg[0] <= larg[1] + 1, f'celular, passo {passo + 1}: sem rolagem de lado {larg}')
            await pg.screenshot(path=os.path.join(SAIDA, f'criacao-celular-{passo + 1}.png'))
        await pg.click('.sk-cria-topo-bts button:has-text("Configurar")'); await pg.wait_for_timeout(200)
        await pg.evaluate("document.querySelectorAll('.sk-cria-et').forEach(d=>d.open=true)"); await pg.wait_for_timeout(150)
        larg = await pg.evaluate("(()=>{const c=document.querySelector('.sk-cria-corpo');return [c.scrollWidth,c.clientWidth]})()")
        checar(larg[0] <= larg[1] + 1, f'celular, Configurar: sem rolagem de lado {larg}')
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-celular-configurar.png'))
        # ---------- quem já montou a sua continua com ela; aparelho novo ganha a do Cyberpunk ----------
        await pg.click('.sk-cria-x'); await pg.wait_for_timeout(150)
        await pg.evaluate("(()=>{const e=__criacaoRapida.estado();e.editando=false;e.passo=0;__criacaoDados.trocar({v:2,etapas:[{id:'x',nome:'Nova etapa',blocos:[]}]})})()")
        await pg.click('#btn-menu'); await pg.wait_for_timeout(250); await pg.click('#btn-criar'); await pg.wait_for_timeout(200)
        checar(await pg.evaluate("[...document.querySelectorAll('.sk-cria-passos span')].map(s=>s.textContent).join()") == 'Nova etapa,Pronto', 'quem já mexeu continua com a criação dela')
        await pg.click('.sk-cria-x'); await pg.wait_for_timeout(150)
        await pg.evaluate("localStorage.removeItem('sk-cpr-criacao-tabelas-modelo')")
        await pg.click('#btn-menu'); await pg.wait_for_timeout(250); await pg.click('#btn-criar'); await pg.wait_for_timeout(200)
        nav = await pg.evaluate("[...document.querySelectorAll('.sk-cria-passos span')].map(s=>s.textContent)")
        refs = await pg.evaluate("[...document.querySelectorAll('.sk-cria-ref')].map(b=>b.textContent)")
        checar(nav == ['Papel', 'Lifepath', 'Estilo de Vida', 'Pronto'] and len(refs) == 2, f'aparelho novo ganha a do Cyberpunk com as páginas do livro: {nav} {refs}')
        await pg.click('.sk-cria-opc:has-text("Pacote Completo")'); await pg.click('.sk-cria-opc:has-text("Solo")'); await pg.wait_for_timeout(100)
        nav = await pg.evaluate("[...document.querySelectorAll('.sk-cria-passos span')].map(s=>s.textContent)")
        checar(nav == ['Papel', 'Lifepath', 'Lifepath do Solo', 'Atributos', 'Perícias', 'Compras', 'Estilo de Vida', 'Pronto'], f'Pacote Completo do Solo: {nav}')
        # as perícias aparecem em ordem alfabética (a criação guardada continua na ordem da ficha) e o nível fica na perícia certa
        await pg.click('.sk-cria-passos li:nth-child(5) button'); await pg.wait_for_timeout(1200)
        # (sem contar o passo de antes, que ainda está saindo da tela na passagem)
        NOMES = "[...document.querySelectorAll('.sk-cria-per .sk-cria-pn')].filter(x=>!x.closest('.sk-cria-fantasma')).map(x=>x.firstChild.textContent)"
        sem_acento = lambda t: ''.join(c for c in unicodedata.normalize('NFD', t.lower()) if not unicodedata.combining(c))
        per = await pg.evaluate(NOMES)
        checar(len(per) == 71 and [sem_acento(x[:8]) for x in per] == sorted(sem_acento(x[:8]) for x in per) and per[0] == 'Apostar' and per.index('Educação') < per.index('Eletrônica/Tec. de Segurança'),
               f'perícias em ordem alfabética, sem o acento atrapalhar: {per}')
        guardada = await pg.evaluate("__criacaoDados.atual().etapas.find(e=>e.id==='per-pc').blocos[0].itens.slice(0,2).map(i=>i.nome)")
        checar(guardada == ['Concentração', 'Ocultar/Revelar Objeto'], f'a criação guardada não muda de ordem: {guardada}')
        await pg.click('[aria-label="Aumentar Percepção"]'); await pg.wait_for_timeout(150)
        nv = await pg.evaluate("Object.entries(__criacaoRapida.estado().ex['per-pc:p']||{})")
        checar(nv == [['NVL 4 ATENÇÃO', 3]] and await pg.evaluate(NOMES) == per, f'o + sobe a perícia da linha, e a lista não se mexe: {nv}')
        await pg.click('.sk-cria-passos li:nth-child(4) button'); await pg.wait_for_timeout(1200)
        atr = await pg.evaluate(NOMES)
        checar(atr == [i['nome'] for i in await pg.evaluate("SISTEMA.criacao.modelo.etapas.find(e=>e.id==='atr-pc').blocos[0].itens")], f'os atributos continuam na ordem da ficha: {atr}')
        await pg.click('.sk-cria-passos li:nth-child(1) button'); await pg.wait_for_timeout(1200)
        await pg.click('.sk-cria-opc:has-text("Ratos de Rua")'); await pg.wait_for_timeout(100)
        nav = await pg.evaluate("[...document.querySelectorAll('.sk-cria-passos span')].map(s=>s.textContent)")
        checar(nav == ['Papel', 'Lifepath', 'Lifepath do Solo', 'Atributos', 'Perícias', 'Modelo do Papel', 'Estilo de Vida', 'Pronto'], f'Ratos de Rua do Solo, no caminho do livro: {nav}')
        # sem descrição no Lifepath e nos Atributos
        await pg.click('.sk-cria-passos li:nth-child(2) button'); await pg.wait_for_timeout(1200)
        DESC = "(t)=>{const h=[...document.querySelectorAll('.sk-cria-corpo > h3')].find(x=>x.textContent===t);const p=h&&h.nextElementSibling;return p&&p.matches('.sk-cria-txt:not(.sk-cria-semlivro)')?p.textContent:''}"
        dsc = await pg.evaluate(DESC, 'Lifepath'); checar(not dsc, f'o Lifepath não tem mais a descrição: {dsc}')
        await pg.click('.sk-cria-passos li:nth-child(4) button'); await pg.wait_for_timeout(1200)
        dsc = await pg.evaluate(DESC, 'Atributos'); checar(not dsc, f'os Atributos não têm mais a descrição: {dsc}')

        # fluxograma do Rockerboy (pág. 54): grupo ou solo → já esteve num grupo? → por que saiu
        await pg.click('.sk-cria-passos li:nth-child(1) button'); await pg.wait_for_timeout(1200)
        await pg.click('.sk-cria-opc[aria-label="Rockerboy"]'); await pg.wait_for_timeout(100)
        await pg.click('.sk-cria-passos li:nth-child(3) button'); await pg.wait_for_timeout(1200)
        grupos = lambda: pg.evaluate("[...document.querySelectorAll('.sk-cria-corpo h4, .sk-cria-corpo .sk-cria-rtopo > b')].map(x=>x.textContent)")
        g0 = await grupos()
        checar('Já esteve em um grupo?' not in g0 and 'Por que saiu do grupo' not in g0, f'antes de responder, as perguntas do caminho solo não aparecem: {g0}')
        await pg.click('.sk-cria-opc[aria-label="Carreira solo"]'); await pg.wait_for_timeout(150)
        g1 = await grupos()
        checar('Já esteve em um grupo?' in g1 and 'Por que saiu do grupo' not in g1, f'carreira solo: pergunta se já esteve num grupo: {g1}')
        await pg.click('.sk-cria-opc[aria-label="Sim"]'); await pg.wait_for_timeout(150)
        checar('Por que saiu do grupo' in await grupos(), 'já esteve: pergunta por que saiu')
        await pg.click('.sk-cria-opc[aria-label="Em grupo"]'); await pg.wait_for_timeout(150)
        g2 = await grupos()
        checar('Já esteve em um grupo?' not in g2 and 'Por que saiu do grupo' not in g2, f'em grupo: o caminho solo some: {g2}')

        # quem estava no modelo de antes (versão 3) passa pro caminho do livro e não perde as etapas próprias
        velho = await pg.evaluate("""(()=>{const m=JSON.parse(JSON.stringify(SISTEMA.criacao.modelo));
          m.etapas=m.etapas.filter(e=>!['per-rr','modelo','vida'].includes(e.id));
          m.etapas.push({id:'modelo-rr',nome:'Modelo do Papel',texto:'',conds:[],blocos:[]},{id:'equip',nome:'Equipamento',texto:'',conds:[],blocos:[{tipo:'valor',id:'din',campo:'DINHEIRO',valor:'500'}]},
            {id:'minha',nome:'Minha etapa',texto:'',conds:[],blocos:[{tipo:'livre',id:'x',nome:'Apelido',campo:'NOME'}]});
          const o=m.etapas.find(e=>e.id==='lifepath'); o.texto='A história do personagem: em cada tabela, gire ou marque uma linha.';
          const og=o.blocos.find(b=>b.id==='origem'); og.linhas=[{de:1,ate:1,txt:'Linha lida do PDF'}];
          // como nas criações antigas: a língua antes da região cultural
          o.blocos.splice(o.blocos.indexOf(og),1); o.blocos.splice(o.blocos.findIndex(b=>b.id==='lingua4')+1,0,og); o.blocos.find(b=>b.id==='lingua').nome='Língua de origem (da sua região)';
          localStorage.setItem('sk-cpr-criacao-tabelas', JSON.stringify(m)); localStorage.setItem('sk-cpr-criacao-tabelas-modelo','3');})()""")
        await pg.reload(); await pg.wait_for_timeout(1500)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
        r4 = await pg.evaluate("""(()=>{const c=JSON.parse(localStorage.getItem('sk-cpr-criacao-tabelas')||'{}'); return {ids:(c.etapas||[]).map(e=>e.id),
          lp:(c.etapas||[]).find(e=>e.id==='lifepath'), marca:localStorage.getItem('sk-cpr-criacao-tabelas-modelo')}})()""")
        if r4['marca'] != '5':
            await pg.click('#btn-menu'); await pg.wait_for_timeout(250); await pg.click('#btn-criar'); await pg.wait_for_timeout(300)
            r4 = await pg.evaluate("""(()=>{const c=JSON.parse(localStorage.getItem('sk-cpr-criacao-tabelas')||'{}'); return {ids:(c.etapas||[]).map(e=>e.id),
              lp:(c.etapas||[]).find(e=>e.id==='lifepath'), marca:localStorage.getItem('sk-cpr-criacao-tabelas-modelo')}})()""")
        ids = r4['ids']
        checar(r4['marca'] == '5' and 'modelo' in ids and 'per-rr' in ids and 'vida' in ids and 'equip' not in ids and 'modelo-rr' not in ids and ids[-1] == 'minha',
          f'o remendo 4 põe o caminho do livro e a etapa própria fica no fim: {ids}')
        checar(r4['lp']['texto'] == '' and r4['lp']['blocos'][0]['linhas'][0]['txt'] == 'Linha lida do PDF', 'as linhas lidas do PDF ficam')
        lp3 = [[b['id'], b.get('nome')] for b in r4['lp']['blocos'][:3]]
        checar(lp3 == [['origem', 'Região cultural'], ['lingua', 'Língua de origem'], ['lingua4', None]], f'o remendo 5 põe a Região cultural antes da Língua de origem: {lp3}')

        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    print('\ntudo certo' if not FALHAS else f'\n{len(FALHAS)} falha(s)')
    sys.exit(1 if FALHAS else 0)

asyncio.run(main())
