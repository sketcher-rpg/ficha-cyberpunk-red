"""Criação rápida com as tabelas do livro: a criação do Cyberpunk RED diz onde está cada tabela (página, qual tabela,
qual coluna) e o guia lê do PDF que a pessoa pôs na página Livros, na hora (nada do livro fica no site). Aqui um PDF
de teste faz o papel do livro: tabela da região (com as línguas), da personalidade e de atributos do Rockerboy.
- a roleta vira linhas pra marcar + "Outra coisa" (sem o campo de escrever); sem a tabela no PDF, o campo de escrever
- a língua sai da linha da região marcada; Girar e Sortear tudo põem o resultado na hora (sem animação)
- atributos de Ratos de Rua: marcar a linha preenche os 10; "Outros números" e sem o livro: os números à mão
- tudo vai pra ficha no Pronto
- quem tinha o modelo de antes (sem etapas próprias) passa pro novo, guardando as linhas que leu; quem tem etapas
  próprias continua com a sua"""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

FALHAS = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA') + ' ' + msg)
    if not ok:
        FALHAS.append(msg)


# tabelas "por Papel" (perícias, armas, cyberware): o nome do Papel em cima de cada coluna, a lista embaixo; cada item
# é uma lista de linhas (a 2ª linha continua o item, 10 pontos abaixo); niveis: o número na direita
COLS = [('Rockerboy', 130), ('Solo', 290), ('Netrunner', 450)]
GRADES = {
    86: {'sub': ('Habilidade', 'Lvl'), 'niveis': {'Solo': [('Atletismo', 2), ('Briga', 6), ('Armas de uma Mão', 6), ('Disparo Automático', 6), ('Coisa Estranha', 4)],
                                                  'Rockerboy': [('Briga', 6)], 'Netrunner': [('Briga', 2)]}},
    88: {'sub': 'Habilidades', 'itens': {'Solo': [['Atletismo'], ['Briga'], ['Evasão'], ['Disparo Automático (x2)']], 'Rockerboy': [['Briga']], 'Netrunner': [['Briga']]}},
    98: {'sub': 'Armas/Armaduras', 'itens': {'Solo': [['Rifle de Assalto'], ['Arma Branca Pesada ou', 'Escudo Balístico'], ['Munição de Rifle Básica x70'],
                                                      ['Armadura Corporal', 'Blindagem Leve (SP11)'], ['Armadura de Cabeça', 'Blindagem Leve (SP11)']],
                                             'Rockerboy': [['Pistola Pesada']], 'Netrunner': [['Pistola Pesada']]}},
    117: {'sub': 'Cyberware', 'itens': {'Solo': [['Biomonitor'], ['Link Neural'], ['Sandevistan', 'Speedware ou Wolvers']], 'Rockerboy': [['Chemskin']], 'Netrunner': [['Link Neural']]},
          'perda': (14, 2)},
}


def linhas_grade(n):
    g, ls = GRADES[n], []
    t = lambda x, y, s: ls.append(f'BT /F1 9 Tf {x} {y} Td ({s}) Tj ET')
    for nome, cx in COLS:
        t(cx - 22, 640, nome)
        if isinstance(g['sub'], tuple):
            t(cx - 60, 626, g['sub'][0]); t(cx + 45, 626, g['sub'][1])
        else:
            t(cx - 30, 626, g['sub'])
        y = 604
        for linha in g.get('niveis', {}).get(nome, []):
            t(cx - 60, y, linha[0]); t(cx + 48, y, str(linha[1])); y -= 16
        for item in g.get('itens', {}).get(nome, []):
            for k, l in enumerate(item):
                t(cx - 60, y, l); y -= 10 if k + 1 < len(item) else 16
        if g.get('perda'):
            t(cx - 40, y - 30, f'{g["perda"][0]} Humanidade'); t(cx - 40, y - 41, f'Perdida (-{g["perda"][1]} EMP)')
    return ls


def pdf_livro(paginas=120):
    """a página i do PDF tem o número impresso i - 1; as tabelas ficam nas páginas impressas 45, 46 e 74"""
    tabelas = {
        45: ['Regiao', 'Linguas'], 46: ['Personalidade'],
        74: ['INT', 'REF', 'DEX', 'TECH', 'COOL', 'WILL', 'LUCK', 'MOVE', 'BODY', 'EMP'],
    }
    linhas_de = {
        45: [['Norte', 'Ingles, Frances'], ['Sul', 'Portugues, Espanhol, Guarani'], ['Leste', 'Russo']],
        46: [['Timido'], ['Rebelde'], ['Arrogante']],
        74: [['7', '6', '6', '5', '6', '8', '7', '7', '3', '8'], ['5', '8', '7', '7', '7', '4', '8', '7', '7', '4']],
    }
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', None, b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>']
    kids = []
    for i in range(1, paginas + 1):
        n = i - 1
        ls = []
        if n >= 1:
            ls.append(f'BT /F1 12 Tf 300 40 Td ({n}) Tj ET')
        ls.append('BT /F1 18 Tf 72 740 Td (Capitulo) Tj ET')
        if n in GRADES:
            ls.extend(linhas_grade(n))
        if n in tabelas:
            cols = tabelas[n]
            passo = 45 if len(cols) > 3 else 180
            ls.append('BT /F1 10 Tf 72 650 Td (Roll) Tj ET')
            for k, c in enumerate(cols):
                ls.append(f'BT /F1 10 Tf {120 + k * passo} 650 Td ({c}) Tj ET')
            for r, linha in enumerate(linhas_de[n]):
                y = 630 - 20 * r
                ls.append(f'BT /F1 10 Tf 76 {y} Td ({r + 1}) Tj ET')
                for k, v in enumerate(linha):
                    ls.append(f'BT /F1 10 Tf {120 + k * passo} {y} Td ({v}) Tj ET')
        cs = '\n'.join(ls).encode('cp1252')
        objs.append(b'<< /Length ' + str(len(cs)).encode() + b' >>\nstream\n' + cs + b'\nendstream')
        cid = len(objs)
        objs.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {cid} 0 R >>'.encode())
        kids.append(len(objs))
    objs[1] = b'<< /Type /Pages /Kids [' + b' '.join(f'{k} 0 R'.encode() for k in kids) + f'] /Count {paginas} >>'.encode()
    out = bytearray(b'%PDF-1.4\n')
    pos = []
    for i, o in enumerate(objs, 1):
        pos.append(len(out))
        out += f'{i} 0 obj\n'.encode() + o + b'\nendobj\n'
    xref = len(out)
    out += f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode()
    for p in pos:
        out += f'{p:010d} 00000 n \n'.encode()
    out += f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode()
    return bytes(out)


CLICA = "(s)=>{const e=document.querySelector(s);if(!e)throw new Error('sem '+s);e.click()}"


async def clica(pg, sel, espera=250):
    await pg.evaluate(CLICA, sel); await pg.wait_for_timeout(espera)


async def seguir(pg):
    await clica(pg, '.sk-cria-rodape .pri', 1600)


async def abrir_criacao(pg):
    await pg.click('#btn-menu'); await pg.wait_for_timeout(250)
    await pg.click('#btn-criar'); await pg.wait_for_timeout(900)


async def main():
    erros = []
    arq = os.path.join(SAIDA, 'Livro de teste (tabelas).pdf')
    open(arq, 'wb').write(pdf_livro())
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 900})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)

        # ---------- sem o livro: um aviso e o campo de escrever; atributos à mão ----------
        await abrir_criacao(pg)
        await clica(pg, '.sk-cria-opc[aria-label="Ratos de Rua"]')
        await clica(pg, '.sk-cria-opc[aria-label="Rockerboy"]')
        await seguir(pg)
        # (o Background familiar não depende do livro: vem com as linhas resumidas do modelo)
        sem = await pg.evaluate("""(()=>{const ls=[...document.querySelectorAll('.sk-cria-lin')];return {aviso:!!document.querySelector('.sk-cria-semlivro'),
          linhas:ls.length,daFamilia:ls.every(l=>/Background familiar/.test(l.getAttribute('aria-label')||'')),
          campos:document.querySelectorAll('.sk-cria-rcard.vazio input').length,nota:document.querySelector('.sk-cria-rcard.vazio small').textContent}})()""")
        checar(sem['aviso'] and sem['linhas'] >= 10 and sem['daFamilia'] and sem['campos'] >= 18 and sem['nota'] == 'sem o livro', f'sem o livro: um aviso só e o campo de escrever em cada tabela: {sem}')
        await pg.fill('[aria-label="Região cultural"]', 'Marte')
        await seguir(pg); await seguir(pg)
        nums = await pg.evaluate("[...document.querySelectorAll('.sk-cria-num span')].map(s=>s.textContent)")
        checar(nums == ['INT', 'REF', 'DES', 'TEC', 'CAR', 'VON', 'SOR', 'MOV', 'BODY', 'EMP'], f'atributos sem o livro: os 10 números à mão: {nums}')
        await pg.fill('[aria-label="Atributos do Rockerboy: INT"]', '4')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)

        # ---------- com o livro ----------
        await pg.evaluate("showPage(5)"); await pg.wait_for_timeout(400)
        await pg.set_input_files('input[type=file][accept*="pdf"]', arq); await pg.wait_for_timeout(1500)
        livro = await pg.evaluate("Object.keys(LIVROS).find(id=>LIVROS[id].local)")
        r = await pg.evaluate("(b)=>Promise.all([45,74].map(n=>__criacaoRapida.paginaNoPdf(b,n)))", livro)
        checar(r == [46, 75], f'acha a página impressa no PDF: {r}')
        await pg.evaluate("showPage(0)"); await pg.wait_for_timeout(300)
        await abrir_criacao(pg)
        await pg.evaluate("[...document.querySelectorAll('.sk-cria-passos button')][1].click()"); await pg.wait_for_timeout(1800)
        rol = await pg.evaluate("""(()=>{const c=[...document.querySelectorAll('.sk-cria-rcard')];const de=(n)=>c.find(x=>x.querySelector('.sk-cria-rtopo b').textContent===n);
          const reg=de('Região cultural'),per=de('Personalidade'),roupa=de('Estilo de roupa');
          return {reg:[...reg.querySelectorAll('.sk-cria-lin')].map(b=>b.textContent),regOutra:reg.querySelector('.sk-cria-lin.on span')?.textContent,
            regCampo:!!reg.querySelector('input'),per:per.querySelectorAll('.sk-cria-lin').length,roupa:[roupa.classList.contains('vazio'),roupa.querySelector('small').textContent,!!roupa.querySelector('input')],
            aviso:!!document.querySelector('.sk-cria-semlivro')}})()""")
        checar(rol['reg'] == ['1Norte', '2Sul', '3Leste', '+Outra coisa'], f'a tabela do livro vira linhas pra marcar e "Outra coisa": {rol["reg"]}')
        checar(rol['regOutra'] == 'Outra coisa' and rol['regCampo'], 'o que foi escrito antes do livro ficou em "Outra coisa"')
        checar(rol['per'] == 4 and rol['roupa'] == [True, 'tabela não achada', True] and not rol['aviso'], f'tabela que não está no PDF: o campo de escrever: {rol["roupa"]}')

        await clica(pg, '.sk-cria-lin[aria-label="Região cultural: 2 · Sul"]')
        lin = await pg.evaluate("[[...document.querySelectorAll('[aria-label^=\"Língua de origem:\"]')].map(b=>b.textContent),!!document.querySelector('[aria-label=\"Região cultural: outra coisa\"]')]")
        checar(lin == [['Portugues', 'Espanhol', 'Guarani', 'Outra coisa'], False], f'marcar a região: some o campo e a língua vem das línguas dela: {lin}')
        await clica(pg, '.sk-cria-opc[aria-label="Língua de origem: Guarani"]')
        await clica(pg, '.sk-cria-lin[aria-label="Personalidade: Outra coisa"]')
        await pg.fill('[aria-label="Personalidade: outra coisa"]', 'Calado e curioso')
        await clica(pg, '[aria-label="Girar: Personalidade"]', 150)
        gir = await pg.evaluate("[document.querySelector('[aria-label^=\"Personalidade: \"].on span').textContent,!!document.querySelector('.sk-sorte'),document.querySelector('.sk-cria-rcard .sk-cria-sr')?.textContent]")
        checar(gir[0] in ('Timido', 'Rebelde', 'Arrogante') and not gir[1], f'Girar marca uma linha na hora, sem animação: {gir}')
        await clica(pg, '.sk-cria-lin[aria-label="Personalidade: Outra coisa"]')
        checar(await pg.evaluate("document.querySelector('[aria-label=\"Personalidade: outra coisa\"]').value") == 'Calado e curioso', 'voltar pra "Outra coisa" traz o texto escrito')
        await seguir(pg); await seguir(pg)

        # ---------- atributos: a linha da tabela do Papel ----------
        atr = await pg.evaluate("[...document.querySelectorAll('.sk-cria-lin')].map(b=>b.textContent)")
        checar(atr[0] == '1INT 7 · REF 6 · DES 6 · TEC 5 · CAR 6 · VON 8 · SOR 7 · MOV 7 · BODY 3 · EMP 8' and atr[-1] == '+Outros números',
               f'a tabela de atributos: cada linha com os 10, e "Outros números": {atr[0]} … {atr[-1]}')
        checar(await pg.evaluate("document.querySelector('.sk-cria-outra').classList.contains('on')"), 'os números já digitados ficam em "Outros números"')
        await clica(pg, '.sk-cria-lin[aria-label^="Atributos do Rockerboy: 2 · "]')
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-livro-atributos.png'))
        await pg.evaluate("[...document.querySelectorAll('.sk-cria-passos li:not(.sk-cria-passo-mais) button')].at(-1).click()"); await pg.wait_for_timeout(1800)
        res = await txt(pg, '.sk-cria-resumo')
        checar('Sul' in res and 'Guarani' in res and 'Calado e curioso' in res and 'REF' in res, f'o Pronto mostra o que vai pra ficha: {res[:220]}')
        await clica(pg, '.sk-cria-rodape .pri', 800)
        if await pg.evaluate("!!document.querySelector('.cfm-bg .ok')"):
            await clica(pg, '.cfm-bg .ok', 800)
        f = await pg.evaluate("(()=>{const v=(k)=>document.querySelector(`[data-f=\"${k}\"]`)?.value;return [v('ORIGENS CULTURAIS'),v('IDIOMA 1'),v('PERSONALIDADE'),v('INT'),v('REF'),v('EMP'),v('HUMANIDADE')]})()")
        checar(f == ['Sul', 'Guarani', 'Calado e curioso', '5', '8', '4', '40'], f'vai pra ficha (atributos e as contas deles): {f}')

        # ---------- tabelas por Papel: perícias (níveis e pontos), armas e cyberware do modelo, direto na ficha ----------
        await pg.evaluate("window.__fichaAplicar({}, [])") if False else None
        await abrir_criacao(pg)
        PASSO = "(n)=>{const b=[...document.querySelectorAll('.sk-cria-passos li:not(.sk-cria-passo-mais) button')].find(x=>x.textContent.replace(/^\\d+/,'')===n);if(!b)throw new Error('sem passo '+n);b.click()}"
        await pg.evaluate(PASSO, 'Papel'); await pg.wait_for_timeout(1800)
        await clica(pg, '.sk-cria-opc[aria-label="Ratos de Rua"]'); await clica(pg, '.sk-cria-opc[aria-label="Solo"]')
        await pg.evaluate(PASSO, 'Perícias'); await pg.wait_for_timeout(2600)
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-pericias-rr.png'))
        kit = await pg.evaluate("[...document.querySelectorAll('.sk-cria-kit li')].map(l=>[...l.children].map(c=>c.textContent).join('|'))")
        checar(kit == ['Armas de uma Mão|6', 'Atletismo|2', 'Briga|6', 'Coisa Estranha|4|não tem na ficha', 'Disparo Automático|6'], f'Ratos de Rua: as perícias do Papel com o nível, lidas do livro, em ordem alfabética: {kit}')
        await pg.evaluate(PASSO, 'Modelo do Papel'); await pg.wait_for_timeout(2600)
        mod = await pg.evaluate("[...document.querySelectorAll('.sk-cria-porop')].map(s=>[s.querySelector('h4').textContent,[...s.querySelectorAll('.sk-cria-kit li')].map(l=>l.textContent)])")
        checar(mod[0] == ['Suas escolhas', ['Arma Branca PesadaEscudo Balístico', 'Sandevistan SpeedwareWolvers']],
               f'as escolhas do Papel (o "ou", com as linhas quebradas num item só) juntas em cima: {mod[0]}')
        fixos = mod[1][1] if len(mod) > 1 else []
        checar(mod[1][0] == 'O que já vem com o Papel' and fixos[:4] == ['Rifle de Assalto', 'Munição de Rifle Básica x70', 'Armadura Corporal Blindagem Leve (SP11)', 'Armadura de Cabeça Blindagem Leve (SP11)']
               and fixos[-2:] == ['Biomonitor', 'Link Neural'] and await pg.evaluate("!document.querySelector('.sk-cria-ganhos').open")
               and 'Perda de Humanidade: 14 (EMP −2)' in await pg.evaluate("document.querySelector('.sk-cria-ganhos').textContent"),
               f'o que já vem sem escolher fica num grupo fechado, com a perda de Humanidade: {mod[1:]}')
        await pg.evaluate(PASSO, 'Pronto'); await pg.wait_for_timeout(1800)
        av = await pg.evaluate("[...document.querySelectorAll('.sk-cria-avisos li')].map(l=>l.textContent)")
        checar(any('Falta marcar 1 opção em Armas e armaduras' in a for a in av) and any('Falta marcar 1 opção em Cyberware' in a for a in av), f'o Pronto avisa o que falta marcar: {av}')
        await pg.evaluate(PASSO, 'Modelo do Papel'); await pg.wait_for_timeout(1800)
        await clica(pg, '.sk-cria-opc[aria-label="Escudo Balístico"]'); await clica(pg, '.sk-cria-opc[aria-label="Wolvers"]')
        await pg.screenshot(path=os.path.join(SAIDA, 'criacao-modelo-papel.png'))
        await pg.evaluate(PASSO, 'Pronto'); await pg.wait_for_timeout(1800)
        await clica(pg, '.sk-cria-rodape .pri', 800)
        if await pg.evaluate("!!document.querySelector('.cfm-bg .ok')"):
            await clica(pg, '.cfm-bg .ok', 800)
        CAMPOS = ['NVL 6 CORPORAIS', 'NVL 37 LUTA', 'NVL 46 ARMAS A', 'NVL 45 ARMAS A', 'ARMA 1', 'ARMADURA 1', 'ARMADURA 2', 'PB 2', 'ARMADURA 3', 'PB 3', 'MUNIÇÃO 1',
                  'CIBERMODA 1', 'EQUIPAMENTO NEURAL 1', 'CIBERBRAÇO DIREITO 1', 'DINHEIRO', 'EMP', 'EMP TOTAL', 'HUMANIDADE TOTAL', 'HUMANIDADE']
        f = await pg.evaluate("(ks)=>ks.map(k=>document.querySelector(`[data-f=\"${k}\"]`)?.value)", CAMPOS)
        quer = ['2', '6', '6', '6', 'Rifle de Assalto', 'Escudo Balístico', 'Armadura Corporal Blindagem Leve', '11', 'Armadura de Cabeça Blindagem Leve', '11',
                'Munição de Rifle Básica x70', 'Biomonitor', 'Link Neural', 'Wolvers', '500', '4', '2', '40', '26']
        checar(f == quer, f'vai tudo pra ficha (perícias, armas com a munição na linha da arma, PB, cyberware, 500 eb e a Humanidade perdida): {dict(zip(CAMPOS, f))}')
        # Edgerunners: as perícias do Papel viram pontos (86, de 2 a 6; x2 custa o dobro)
        await abrir_criacao(pg)
        await pg.evaluate(PASSO, 'Papel'); await pg.wait_for_timeout(1800)
        await clica(pg, '.sk-cria-opc[aria-label="Edgerunners"]'); await clica(pg, '.sk-cria-opc[aria-label="Solo"]')
        await pg.evaluate(PASSO, 'Perícias'); await pg.wait_for_timeout(2600)
        er = await pg.evaluate("[document.querySelector('.sk-cria-cont b')?.textContent,[...document.querySelectorAll('.sk-cria-per')].map(p=>p.textContent)]")
        checar(er[0] == '10 de 86' and er[1] == ['Atletismo2', 'Briga2', 'Disparo Automáticox22', 'Evasão2'], f'Edgerunners: pontos nas perícias do Papel, em ordem alfabética, começando no 2: {er}')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)

        # ---------- o modelo novo pra quem tinha o de antes ----------
        antes = {'v': 2, 'etapas': [
            {'id': 'lifepath', 'nome': 'Lifepath', 'blocos': [{'tipo': 'roleta', 'id': 'origem', 'nome': 'Região cultural', 'dado': 10, 'campo': 'ORIGENS CULTURAIS',
                                                               'linhas': [{'de': 1, 'ate': 10, 'txt': 'Lida pelo mestre'}]}]},
            {'id': 'lp-solo', 'nome': 'Lifepath do Solo', 'blocos': [{'tipo': 'roleta', 'id': 't', 'nome': 'Lifepath do Solo', 'dado': 10, 'campo': 'FLUXO DE VIDA', 'linhas': []}]}]}
        await pg.evaluate("(c)=>{localStorage.setItem('sk-cpr-criacao-tabelas',JSON.stringify(c));localStorage.setItem('sk-cpr-criacao-tabelas-modelo','1')}", antes)
        await pg.reload(); await pg.wait_for_timeout(1200)
        novo = await pg.evaluate("""(()=>{const c=__criacaoDados.atual(),e=(id)=>c.etapas.find(x=>x.id===id);
          return [c.etapas.length,e('lifepath').blocos.find(b=>b.id==='origem').linhas[0].txt,e('lp-solo').blocos.filter(b=>b.tipo==='roleta').length,localStorage.getItem('sk-cpr-criacao-tabelas-modelo')]})()""")
        checar(novo[0] > 20 and novo[1] == 'Lida pelo mestre' and novo[2] == 4 and novo[3] == '5', f'quem tinha o modelo de antes passa pro novo e guarda as linhas lidas: {novo}')
        propria = {'v': 2, 'etapas': antes['etapas'] + [{'id': 'minha', 'nome': 'Minha', 'blocos': [{'tipo': 'texto', 'id': 'x', 'txt': 'oi'}]}]}
        await pg.evaluate("(c)=>{localStorage.setItem('sk-cpr-criacao-tabelas',JSON.stringify(c));localStorage.setItem('sk-cpr-criacao-tabelas-modelo','1')}", propria)
        await pg.reload(); await pg.wait_for_timeout(1200)
        fica = await pg.evaluate("[__criacaoDados.atual().etapas.map(e=>e.id),localStorage.getItem('sk-cpr-criacao-tabelas-modelo')]")
        checar(fica == [['lifepath', 'lp-solo', 'minha'], '5'], f'quem tem etapas próprias continua com a sua: {fica}')

        # remendos (versões 3 e 4): o "Opcional" no nome e a etapa nova sem condição (Estilo de Vida); o resto do que o mestre
        # mexeu fica e as etapas que dependem do jeito de criar (que ele tirou) não entram
        rem = {'v': 2, 'etapas': [{'id': 'papel', 'nome': 'Papel', 'blocos': [
            {'tipo': 'livre', 'id': 'nome', 'nome': 'Nome do personagem', 'campo': 'NOME', 'dica': 'Dá pra deixar pra depois'},
            {'tipo': 'escolha', 'id': 'papel', 'nome': 'Papel', 'campo': 'PAPEL', 'opcoes': ['Solo Veterano | SOBRE = mexido pelo mestre']}]}]}
        await pg.evaluate("(c)=>{localStorage.setItem('sk-cpr-criacao-tabelas',JSON.stringify(c));localStorage.setItem('sk-cpr-criacao-tabelas-modelo','2')}", rem)
        await pg.reload(); await pg.wait_for_timeout(1200)
        r3 = await pg.evaluate("(()=>{const e=__criacaoDados.atual().etapas[0];return [e.blocos[0].dica,e.blocos[1].opcoes,__criacaoDados.atual().etapas.length,localStorage.getItem('sk-cpr-criacao-tabelas-modelo')]})()")
        checar(r3 == ['Opcional', ['Solo Veterano | SOBRE = mexido pelo mestre'], 2, '5'], f'remendo: muda só o que mudou e guarda o que o mestre mexeu: {r3}')

        checar(not erros, f'sem erros na página: {erros[:3]}')
        await b.close()
    if FALHAS:
        print('FALHOU:', len(FALHAS)); sys.exit(1)
    print('TUDO OK')

asyncio.run(main())
