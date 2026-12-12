"""Criação rápida (Pacote Completo): grupo no menu ☰, os 6 passos com as contas e limites do livro, a página do
livro mostrada no guia (achando no PDF o número impresso, que fica deslocado por causa da capa) e o "Preencher a
ficha" gravando tudo (pergunta antes de trocar o que já estava preenchido)."""
import asyncio
import os
import sys
import zlib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

FALHAS = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA') + ' ' + msg)
    if not ok:
        FALHAS.append(msg)


def pdf_numerado(paginas=40, desloc=2, sem_numero=(32,)):
    """PDF com texto: a página i do PDF tem o número impresso i - desloc (as primeiras são capa); as de
    sem_numero (abertura de capítulo) não trazem o número."""
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', None,
            b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    kids = []
    for i in range(1, paginas + 1):
        n = i - desloc
        linhas = [f'BT /F1 18 Tf 72 740 Td (Capitulo de teste) Tj ET']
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

        # ---------- menu ----------
        await pg.click('#btn-menu'); await pg.wait_for_timeout(300)
        grupos = await pg.evaluate("[...document.querySelectorAll('#menu .m-sec')].map(b=>b.textContent.replace('▾','').trim())")
        checar(grupos[-1].startswith('Criação rápida') and 'Ficha' in grupos[-2], f'"Criação rápida" é o último grupo do menu, depois de Ficha: {grupos}')
        await pg.click('#btn-criar-completo'); await pg.wait_for_timeout(300)
        checar(await pg.evaluate("!document.getElementById('sk-cria').hidden && !document.getElementById('menu').classList.contains('open')"), 'abre o guia e fecha o menu')
        checar(await pg.evaluate("document.querySelector('.sk-cria-rodape .pri').disabled"), 'sem Papel não dá pra seguir')
        papeis = await pg.evaluate("[...document.querySelectorAll('.sk-cria-papel b')].map(b=>b.textContent)")
        checar(len(papeis) == 10, f'os 10 Papéis: {papeis}')
        await pg.click('.sk-cria-papel:has-text("Solo")'); await pg.wait_for_timeout(150)
        await pg.fill('.sk-cria-in', 'Kira')
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-1-papel.png'))
        await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(150)

        # ---------- Lifepath (sem PDF: avisa onde pôr o livro) ----------
        await pg.fill('.sk-cria-in', 'Japonês')
        await pg.click('.sk-cria-ref:has-text("Lifepath de Solo")'); await pg.wait_for_timeout(200)
        aviso = await txt(pg, '.sk-cria-sem')
        checar(bool(aviso) and 'Livros' in aviso and '55' in aviso, f'sem PDF, a referência diz onde adicionar o livro: {aviso}')
        await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(150)

        # ---------- Atributos ----------
        cont = await txt(pg, '.sk-cria-cont')
        checar(cont.startswith('60 de 62') and 'faltam 2' in cont, f'começa com 6 em tudo: {cont}')
        for _ in range(2):
            await pg.click('[aria-label="Aumentar BODY"]'); await pg.wait_for_timeout(80)
        cont = await txt(pg, '.sk-cria-cont')
        mais = await pg.evaluate("[...document.querySelectorAll('.sk-cria-atrs [aria-label^=Aumentar]')].filter(b=>!b.disabled).length")
        checar(cont.startswith('62 de 62') and mais == 0, f'gastou os 62 e nenhum + fica ativo: {cont} / {mais}')
        foco = await pg.evaluate("document.activeElement.getAttribute('aria-label')")
        checar(foco == 'Diminuir BODY', f'no limite, o foco passa pro − do mesmo atributo: {foco}')
        deriv = await pg.evaluate("[...document.querySelectorAll('.sk-cria-d')].map(d=>d.querySelector('small').textContent+'='+d.querySelector('b').textContent)")
        checar(deriv == ['Pontos de Vida=45', 'Gravemente Ferido=23', 'Resistência à Morte=8', 'Humanidade=60'], f'calculados: {deriv}')
        await pg.select_option('.sk-cria-sel', '70'); await pg.wait_for_timeout(100)
        checar('faltam 8' in await txt(pg, '.sk-cria-cont'), 'o mestre pode dar outra quantidade de pontos (70)')
        await pg.select_option('.sk-cria-sel', '62'); await pg.wait_for_timeout(100)
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-3-atributos.png'))
        await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(150)

        # ---------- Perícias ----------
        cont = await txt(pg, '.sk-cria-cont')
        checar(cont.startswith('26 de 86'), f'as 13 básicas começam no 2 (26 pontos): {cont}')
        checar(await pg.evaluate("document.querySelector('[aria-label=\"Diminuir Briga\"]').disabled"), 'básica não desce do 2')
        await pg.click('[aria-label="Aumentar Armas Pesadas"]'); await pg.wait_for_timeout(80)
        checar((await txt(pg, '.sk-cria-cont')).startswith('28 de 86'), 'perícia x2 custa 2 pontos por nível')
        await pg.click('[aria-label="Aumentar Ciência (1)"]'); await pg.wait_for_timeout(80)
        await pg.fill('[aria-label="Ciência: qual"] >> nth=0', 'Química')
        linha = await pg.evaluate("[...document.querySelectorAll('.sk-cria-per')].find(l=>l.textContent.includes('Armas Pesadas')).querySelector('.sk-cria-base').textContent")
        checar(linha == 'REF 6 + 1 = 7', f'mostra a conta da base (atributo + nível): {linha}')
        # quase sem pontos: a x2 não sobe com 1 ponto, a comum sobe
        await pg.evaluate("(()=>{const e=__criacaoRapida.estado();e.per['NVL 46 ARMAS A']=6;e.per['NVL 48 ARMAS B']=6;e.per['NVL 37 LUTA']=6;e.per['NVL 38 LUTA']=6;e.per['NVL 63 TÉCNICAS']=6;e.per['NVL 4 ATENÇÃO']=6;e.per['NVL 11 CORPORAIS']=6;e.per['NVL 6 CORPORAIS']=6;e.per['NVL 51 SOCIAIS']=6;e.per['NVL 53 SOCIAIS']=4;e.per['NVL 12 CONDUÇÃO']=6;e.per['NVL 2 ATENÇÃO']=6;e.per['NVL 3 ATENÇÃO']=2;__criacaoRapida.pintar()})()")
        cont = await txt(pg, '.sk-cria-cont')
        x2 = await pg.evaluate("document.querySelector('[aria-label=\"Aumentar Demolições\"]').disabled")
        comum = await pg.evaluate("document.querySelector('[aria-label=\"Aumentar Furto\"]').disabled")
        checar(cont.startswith('85 de 86') and x2 and not comum, f'com 1 ponto sobrando: x2 travada, comum liberada ({cont})')
        maxi = await pg.evaluate("document.querySelector('[aria-label=\"Aumentar Briga\"]').disabled")
        checar(maxi, 'nenhuma perícia passa de 6')
        lingua = await pg.evaluate("[...document.querySelectorAll('.sk-cria-per.fixa')].map(l=>l.textContent)")
        checar(len(lingua) == 1 and 'Japonês' in lingua[0] and 'de graça' in lingua[0], f'a língua de origem aparece no 4, de graça: {lingua}')
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-4-pericias.png'))
        await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(150)

        # ---------- Compras e Pronto ----------
        checar('2.550 eb' in await txt(pg, '.sk-cria-grana') and '800 eb' in await txt(pg, '.sk-cria-grana'), 'compras: 2.550 eb e 800 eb de moda')
        await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(150)
        resumo = await txt(pg, '.sk-cria-resumo')
        checar('Kira · Solo (Consciência de Combate 4)' in resumo and 'BODY 8' in resumo and 'Vida 45' in resumo, f'resumo: {resumo[:160]}')
        avisos = await txt(pg, '.sk-cria-avisos')
        checar(avisos and 'Sobrou 1 ponto de perícia' in avisos, f'avisa o que sobrou: {avisos}')
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-6-pronto.png'))

        # Esc fecha e abrir de novo continua no mesmo passo
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(150)
        checar(await pg.evaluate("document.getElementById('sk-cria').hidden"), 'Esc fecha o guia')
        await pg.click('#btn-menu'); await pg.wait_for_timeout(250)
        await pg.click('#btn-criar-completo'); await pg.wait_for_timeout(200)
        checar(await pg.evaluate("document.querySelector('.sk-cria-passos .on').textContent") == '6Pronto', 'abrindo de novo, continua no passo onde parou')

        # preencher: a ficha tinha nome → pergunta antes
        await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(200)
        checar(await pg.evaluate("!!document.querySelector('.cfm')"), 'pergunta antes de trocar o que já estava na ficha')
        await pg.click('.cfm .ok'); await pg.wait_for_timeout(700)
        vals = {k: await pg.evaluate(CAMPO, k) for k in ['NOME', 'PAPEL', 'HABILIDADE DO PAPEL', 'NIVEL', 'TCO', 'EMP', 'EMP TOTAL', 'PONTOS DE VIDA', 'PONTOS DE VIDA 1', 'GRAVEMENTE FERIDO', 'RESISTÊNCIA A MORTE', 'HUMANIDADE', 'IDIOMA 1', 'NVL SUB IDIOMA 1', 'NVL 47 ARMAS B', 'CIÊNCIA 1', 'NVL SUB CIÊNCIA 1', 'NVL 1 ATENÇÃO', 'NVL 2 ATENÇÃO', 'NVL 5 ATENÇÃO', 'DINHEIRO']}
        esperado = {'NOME': 'Kira', 'PAPEL': 'Solo', 'HABILIDADE DO PAPEL': 'Consciência de Combate', 'NIVEL': '4', 'TCO': '8', 'EMP': '6', 'EMP TOTAL': '6',
                    'PONTOS DE VIDA': '45', 'PONTOS DE VIDA 1': '45', 'GRAVEMENTE FERIDO': '23', 'RESISTÊNCIA A MORTE': '8', 'HUMANIDADE': '60',
                    'IDIOMA 1': 'Japonês', 'NVL SUB IDIOMA 1': '4', 'NVL 47 ARMAS B': '1', 'CIÊNCIA 1': 'Química', 'NVL SUB CIÊNCIA 1': '1',
                    'NVL 1 ATENÇÃO': '2', 'NVL 2 ATENÇÃO': '6', 'NVL 5 ATENÇÃO': '', 'DINHEIRO': '2550'}
        dif = {k: (vals[k], v) for k, v in esperado.items() if vals[k] != v}
        checar(not dif, f'a ficha foi preenchida: {dif or "tudo certo"}')
        salvo = await pg.evaluate("(()=>{for(const k of Object.keys(localStorage)) if(k.includes('ficha')){try{const d=JSON.parse(localStorage.getItem(k));if(d&&d.PAPEL)return d}catch(e){}}return null})()")
        checar(bool(salvo) and salvo.get('PAPEL') == 'Solo' and salvo.get('PONTOS DE VIDA') == '45', 'e ficou salva no navegador')
        base = await pg.evaluate("[...document.querySelectorAll('.calc.base')].map(c=>c.textContent).filter(Boolean).length")
        checar(base > 0, f'a ficha recalculou as bases das perícias: {base}')
        checar(await pg.evaluate("document.getElementById('sk-cria').hidden"), 'o guia fecha depois de preencher')

        # ---------- página do livro: acha no PDF o número impresso ----------
        arq = os.path.join(SAIDA, 'Livro de Regras teste.pdf'); open(arq, 'wb').write(pdf_numerado())
        await pg.evaluate("showPage(5)"); await pg.wait_for_timeout(400)
        await pg.set_input_files('input[type=file][accept*="pdf"]', arq); await pg.wait_for_timeout(1500)
        livro = await pg.evaluate("Object.keys(LIVROS).find(id=>LIVROS[id].local)")
        r = await pg.evaluate("(b)=>Promise.all([5,29,30,31].map(n=>__criacaoRapida.paginaNoPdf(b,n)))", livro)
        checar(r == [7, 31, 32, 33], f'acha a página impressa no PDF (capa desloca 2), até a que não traz número: {r}')
        await pg.evaluate("showPage(0)"); await pg.wait_for_timeout(300)
        await pg.click('#btn-menu'); await pg.wait_for_timeout(250)
        await pg.click('#btn-criar-completo'); await pg.wait_for_timeout(200)
        await pg.click('.sk-cria-ref:has-text("Os Papéis")'); await pg.wait_for_timeout(1500)
        info = await txt(pg, '.sk-cria-pinfo')
        src = await pg.evaluate("document.querySelector('.sk-cria-pag').src")
        checar(info == 'pág. 31 do PDF' and src.startswith('blob:'), f'mostra a página do livro no guia: {info} {src[:20]}')
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-livro.png'))
        await pg.click('.sk-cria-lbar button:has-text("Abrir no leitor")'); await pg.wait_for_timeout(800)
        checar(await pg.evaluate("document.getElementById('sk-cria').hidden && !document.querySelector('.sk-cria-volta').hidden"), 'abrir no leitor esconde o guia e deixa o botão de voltar')
        await pg.click('.sk-cria-volta'); await pg.wait_for_timeout(200)
        checar(await pg.evaluate("!document.getElementById('sk-cria').hidden"), 'o botão volta pro guia')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
        await pg.evaluate("showPage(0)"); await pg.wait_for_timeout(300)

        # ---------- celular ----------
        await pg.set_viewport_size({'width': 390, 'height': 844}); await pg.wait_for_timeout(300)
        await pg.click('#btn-menu'); await pg.wait_for_timeout(250)
        await pg.click('#btn-criar-completo'); await pg.wait_for_timeout(200)
        for passo in (2, 3):
            await pg.evaluate(f"(()=>{{const e=__criacaoRapida.estado();e.papel='Solo';e.passo={passo};__criacaoRapida.pintar()}})()"); await pg.wait_for_timeout(150)
            larg = await pg.evaluate("(()=>{const c=document.querySelector('.sk-cria-corpo');return [c.scrollWidth,c.clientWidth]})()")
            checar(larg[0] <= larg[1] + 1, f'celular, passo {passo + 1}: sem rolagem de lado {larg}')
            await pg.screenshot(path=os.path.join(SAIDA, f'criacao-celular-{passo + 1}.png'))
        # ---------- etapas do mestre (Configurar) ----------
        await pg.set_viewport_size({'width': 1300, 'height': 860}); await pg.wait_for_timeout(200)
        await pg.evaluate("(()=>{const e=__criacaoRapida.estado();e.editando=false;e.passo=0;__criacaoRapida.pintar()})()"); await pg.wait_for_timeout(150)
        bts = await pg.evaluate("[...document.querySelectorAll('.sk-cria-topo-bts button')].map(b=>b.getAttribute('aria-label')||b.textContent)")
        checar(len(bts) == 3 and bts[1].startswith('Configurar'), f'Configurar fica entre Tabelas e o ✕: {bts}')
        await pg.click('.sk-cria-topo-bts button:has-text("Configurar")'); await pg.wait_for_timeout(200)
        checar(await txt(pg, '.sk-cria-corpo h3') == 'Etapas do mestre', 'Configurar abre o editor de etapas')
        await pg.click('.sk-cria-corpo button:has-text("+ Etapa")'); await pg.wait_for_timeout(200)
        await pg.fill('[aria-label="Nome da etapa"]', 'Contatos'); await pg.press('[aria-label="Nome da etapa"]', 'Tab')
        await pg.select_option('[aria-label="Entra depois de qual passo"]', 'lifepath')
        await pg.select_option('[aria-label="Adicionar bloco"]', 'escolha'); await pg.wait_for_timeout(200)
        await pg.fill('[aria-label="Escolha: campo da ficha"]', 'notas'); await pg.press('[aria-label="Escolha: campo da ficha"]', 'Tab')
        await pg.fill('[aria-label="Opções de Escolha"]', 'Fixer\nPolicial'); await pg.press('[aria-label="Opções de Escolha"]', 'Tab')
        salvo = await pg.evaluate("JSON.parse(localStorage.getItem('sk-cpr-criacao-tabelas')).etapas")
        ok = len(salvo) == 1 and salvo[0]['nome'] == 'Contatos' and salvo[0]['onde'] == 'lifepath' and salvo[0]['blocos'][0]['campo'] == 'NOTAS' and salvo[0]['blocos'][0]['opcoes'] == ['Fixer', 'Policial']
        checar(ok, f'o editor grava a etapa no aparelho (o campo digitado vira o da ficha): {salvo}')
        await pg.select_option('[aria-label="Adicionar bloco"]', 'valor'); await pg.wait_for_timeout(200)
        await pg.fill('[aria-label="Valor: campo da ficha"]', 'campo que nao tem'); await pg.press('[aria-label="Valor: campo da ficha"]', 'Tab')
        checar('não existe' in (await txt(pg, '.sk-cria-et-erro:not(:empty)') or ''), 'avisa quando o campo não existe na ficha')
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-etapas-editor.png'))
        await pg.click('.sk-cria-topo-bts button:has-text("Configurar")'); await pg.wait_for_timeout(200)
        await pg.evaluate("(()=>{const e=__criacaoRapida.estado();e.papel='Solo';e.metodo='pc';__criacaoRapida.pintar()})()"); await pg.wait_for_timeout(150)
        nav = await pg.evaluate("[...document.querySelectorAll('.sk-cria-passos span')].map(s=>s.textContent)")
        checar(nav == ['Papel', 'Lifepath', 'Contatos', 'Atributos', 'Perícias', 'Compras', 'Pronto'], f'a etapa entra depois do Lifepath: {nav}')

        # etapas completas (todas as funções), como viriam de um arquivo ou da mesa
        etapas = [
            {'id': 'gang', 'nome': 'Gangue', 'texto': 'De onde você veio.', 'onde': 'atributos', 'metodos': [], 'papeis': [], 'blocos': [
                {'tipo': 'texto', 'id': 't', 'txt': 'Escolha a sua gangue.'},
                {'tipo': 'escolha', 'id': 'e', 'nome': 'Gangue', 'campo': 'NOTAS', 'opcoes': ['Maelstrom', 'Valentinos', 'Tyger Claws']},
                {'tipo': 'roleta', 'id': 'r', 'nome': 'Rival', 'dado': 6, 'campo': 'FLUXO DE VIDA', 'linhas': [{'de': 1, 'ate': 6, 'txt': 'Os Animals'}]},
                {'tipo': 'livre', 'id': 'l', 'nome': 'Lembrança da gangue', 'campo': 'EQUIPAMENTO 1', 'dica': 'um objeto'},
                {'tipo': 'pontos', 'id': 'p', 'nome': 'Treino', 'total': 2, 'min': 0, 'max': 2, 'modo': 'somar', 'itens': [{'campo': 'TCO', 'nome': 'BODY', 'custo': 1}, {'campo': 'REF', 'nome': '', 'custo': 1}]},
                {'tipo': 'valor', 'id': 'v', 'campo': 'DINHEIRO', 'valor': '200', 'modo': 'somar'},
                {'tipo': 'pagina', 'id': 'g', 'nome': 'Gangues', 'pag': 12}]},
            {'id': 'deck', 'nome': 'Deck', 'onde': 'papel', 'papeis': ['Netrunner'], 'blocos': [{'tipo': 'valor', 'id': 'v', 'campo': 'NOTAS', 'valor': 'deck'}]},
            {'id': 'rr', 'nome': 'Só Ratos', 'onde': 'papel', 'metodos': ['rr'], 'blocos': []},
            {'id': 'lixo', 'nome': 'x', 'onde': 'nada', 'blocos': [{'tipo': 'virus'}, 'oi']}]
        await pg.evaluate("(e)=>{const c=JSON.parse(localStorage.getItem('sk-cpr-criacao-tabelas'));c.etapas=e;localStorage.setItem('sk-cpr-criacao-tabelas',JSON.stringify(c))}", etapas)
        await pg.reload(); await pg.wait_for_timeout(1200)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(500)
        lido = await pg.evaluate("__criacaoTab.atual().etapas.map(e=>e.id+':'+e.onde+':'+e.blocos.length)")
        checar(lido == ['gang:atributos:7', 'deck:papel:1', 'rr:papel:0', 'lixo:equip:0'], f'confere o que veio (tipo de bloco desconhecido sai): {lido}')
        await pg.evaluate("(()=>{const c=__criacaoTab.local();c.etapas=c.etapas.filter(e=>e.id!=='lixo');__criacaoTab.mudou()})()")
        await pg.click('#btn-menu'); await pg.wait_for_timeout(250)
        await pg.click('#btn-criar-completo'); await pg.wait_for_timeout(200)
        await pg.click('.sk-cria-papel:has-text("Netrunner")'); await pg.wait_for_timeout(150)
        nav = await pg.evaluate("[...document.querySelectorAll('.sk-cria-passos span')].map(s=>s.textContent)")
        checar(nav == ['Papel', 'Deck', 'Lifepath', 'Atributos', 'Gangue', 'Perícias', 'Compras', 'Pronto'], f'etapa só de um Papel aparece pra ele (e a só dos Ratos de Rua não): {nav}')
        await pg.click('.sk-cria-papel:has-text("Solo")'); await pg.wait_for_timeout(150)
        await pg.click('.sk-cria-passos li:nth-child(4) button'); await pg.wait_for_timeout(200)
        checar(await txt(pg, '.sk-cria-corpo h3') == 'Gangue', 'a etapa abre pela barra de passos')
        corpo = await txt(pg, '.sk-cria-corpo')
        checar('De onde você veio.' in corpo and 'Escolha a sua gangue.' in corpo and 'DINHEIRO' in corpo and '200' in corpo, f'mostra a explicação, o texto e o valor fixo: {corpo[:200]}')
        await pg.click('.sk-cria-opc:has-text("Valentinos")'); await pg.wait_for_timeout(100)
        checar(await pg.evaluate("document.querySelector('.sk-cria-opc.on').textContent") == 'Valentinos', 'a escolha marca a opção')
        await pg.click('[aria-label="Girar: Rival"]'); await pg.wait_for_timeout(2300)
        checar(await pg.evaluate("document.querySelector('.sk-cria-res').value") == 'Os Animals', 'a roleta da etapa sorteia')
        await pg.fill('[aria-label="Lembrança da gangue"]', 'Jaqueta dos Valentinos')
        await pg.click('[aria-label="Aumentar BODY"]'); await pg.wait_for_timeout(80)
        await pg.click('[aria-label="Aumentar BODY"]'); await pg.wait_for_timeout(80)
        cont = await txt(pg, '.sk-cria-corpo .sk-cria-cont')
        trava = await pg.evaluate("document.querySelector('[aria-label=\"Aumentar REF\"]').disabled")
        checar(cont.startswith('2 de 2') and trava, f'os pontos da etapa: gastou 2 de 2 e trava o resto ({cont})')
        checar(bool(await pg.evaluate("[...document.querySelectorAll('.sk-cria-ref')].some(b=>b.textContent.includes('Gangues')&&b.textContent.includes('12'))")), 'a página do livro vira um botão de referência')
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-etapa.png'))
        await pg.click('.sk-cria-passos li:last-child button'); await pg.wait_for_timeout(200)
        resumo = await txt(pg, '.sk-cria-resumo')
        checar('Gangue' in resumo and 'Valentinos' in resumo and 'Os Animals' in resumo, f'o Pronto mostra o que a etapa manda pra ficha: {resumo[-200:]}')
        await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(250)
        if await pg.evaluate("!!document.querySelector('.cfm')"):
            await pg.click('.cfm .ok'); await pg.wait_for_timeout(700)
        vals = {k: await pg.evaluate(CAMPO, k) for k in ['TCO', 'REF', 'PONTOS DE VIDA', 'RESISTÊNCIA A MORTE', 'DINHEIRO', 'EQUIPAMENTO 1', 'NOTAS', 'FLUXO DE VIDA']}
        esperado = {'TCO': '8', 'REF': '6', 'PONTOS DE VIDA': '45', 'RESISTÊNCIA A MORTE': '8', 'DINHEIRO': '2750', 'EQUIPAMENTO 1': 'Jaqueta dos Valentinos'}
        dif = {k: (vals[k], v) for k, v in esperado.items() if vals[k] != v}
        checar(not dif and 'Gangue: Valentinos' in (vals['NOTAS'] or '') and 'Rival: Os Animals' in (vals['FLUXO DE VIDA'] or ''),
               f'a etapa preenche a ficha (soma no BODY refaz a Vida; soma no dinheiro; Notas e Fluxo de Vida juntam): {dif or vals}')

        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    print('\ntudo certo' if not FALHAS else f'\n{len(FALHAS)} falha(s)')
    sys.exit(1 if FALHAS else 0)

asyncio.run(main())
