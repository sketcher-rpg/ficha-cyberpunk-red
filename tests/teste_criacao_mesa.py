"""Criação rápida na mesa: qualquer mestre numa sessão sem criação manda sozinho a criação dele (a do Cyberpunk, se
não mexeu) pra mesa, uma vez só; o player dessa sessão recebe e não vê o Configurar."""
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


CRIACAO = "Object.entries(JSON.parse(localStorage.getItem('fakefs'))).filter(([k])=>k.endsWith('/conteudo/criacao')).map(([k,v])=>[k,(v.dados||'').length,(v.dados||'').includes('Jeito de criar')])"


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 860})
        await ctx.route('**/*', handler)
        erros = []

        async def nova(u):
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1')
            await pg.wait_for_timeout(1300)
            return pg

        async def sessao(pg, nome):
            await pg.click('.sk-escolha.mestre'); await pg.wait_for_timeout(400)
            await pg.click('button:has-text("Nova sessão")')
            await pg.fill('label:has-text("Nome da campanha") input', nome)
            await pg.select_option('label:has-text("Entrada") select', 'automatica')
            await pg.click('#comu button:has-text("Criar sessão")'); await pg.wait_for_timeout(2500)
            code = await txt(pg, '.cm-codigo.grande span')
            await pg.locator('#comu button').filter(has_text='Abrir sala').first.click(); await pg.wait_for_timeout(1500)
            return code

        # qualquer mestre: a criação do Cyberpunk vai sozinha pra mesa
        gm = await nova('gm')
        code = await sessao(gm, 'Mesa do mestre')
        await gm.evaluate("window.__cmConta={nome:'Gm',email:'gm@x'}")
        await gm.evaluate("window.dispatchEvent(new Event('sk-criacao-mesa'))"); await gm.wait_for_timeout(1200)
        mesa = await gm.evaluate(CRIACAO)
        checar(len(mesa) == 1 and mesa[0][2], f'a criação do Cyberpunk vai pra mesa de qualquer mestre: {mesa}')
        await gm.evaluate("window.dispatchEvent(new Event('sk-criacao-mesa'))"); await gm.wait_for_timeout(600)
        checar(len(await gm.evaluate(CRIACAO)) == 1, 'manda uma vez só')

        # o player da sessão recebe a criação da mesa
        p1 = await nova('p1')
        await p1.click('.sk-escolha.player')
        await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(500)
        await p1.click('#btn-menu'); await p1.wait_for_timeout(250)
        await p1.click('#btn-criar'); await p1.wait_for_timeout(300)
        nav = await p1.evaluate("[...document.querySelectorAll('.sk-cria-passos span')].map(s=>s.textContent)")
        checar(nav == ['Papel', 'Lifepath', 'Estilo de Vida', 'Pronto'], f'o player da sessão usa a criação da mesa: {nav}')
        ops = await p1.evaluate("[document.querySelectorAll('.sk-cria-mini.lapis').length,document.querySelectorAll('.sk-cria-novo').length,document.querySelectorAll('.sk-cria-opc').length]")
        checar(ops[0] == 0 and ops[1] == 0 and ops[2] > 10, f'o player vê as opções, mas não o lápis nem o + do mestre: {ops}')
        checar(await p1.evaluate("!document.querySelector('.sk-cria-passo-mais')"), 'o player não vê o + dos passos')

        # o mestre muda a opção ali mesmo (lápis) e a mesa recebe na hora
        await gm.evaluate(IR_FICHA); await gm.wait_for_timeout(400)
        await gm.click('#btn-menu'); await gm.wait_for_timeout(250)
        await gm.click('#btn-criar'); await gm.wait_for_timeout(1200)
        await gm.evaluate('''document.querySelector('[aria-label="Editar: Solo"]').click()'''); await gm.wait_for_timeout(300)
        await gm.fill('[aria-label="Sobre a opção"]', 'Mata por contrato')
        await gm.click('.sk-cria-mais.editar .pri'); await gm.wait_for_timeout(1500)
        na_mesa = await gm.evaluate("(()=>{const m=window.__cmCriacao.tabelas();return m&&m.dados.includes('SOBRE = Mata por contrato')})()")
        checar(na_mesa, 'o lápis do mestre muda a criação da mesa na hora')
        await p1.evaluate("window.dispatchEvent(new Event('sk-criacao-mesa'))"); await p1.wait_for_timeout(800)
        await p1.evaluate('''document.querySelector('.sk-cria-opc[aria-label="Solo"]').click()'''); await p1.wait_for_timeout(300)
        checar('Mata por contrato' in (await p1.evaluate("document.querySelector('.sk-cria-opc[aria-label=\"Solo\"] .sk-cria-opc-sobre')?.textContent") or ''), 'o player vê o "Sobre" do Solo embaixo do nome')

        # a criação da mesa vazia (ou só com etapas que dependem de escolha) não deixa o player na tela vazia: vale a dele
        await p1.click('.sk-cria-x'); await p1.wait_for_timeout(300)
        await gm.click('.sk-cria-x'); await gm.wait_for_timeout(300)
        for vazia in ('{"v":2,"etapas":[]}', '{"v":2,"etapas":[{"id":"x","nome":"X","conds":[{"bloco":"papel:papel","valores":["Solo"]}],"blocos":[{"tipo":"texto","id":"t","txt":"oi"}]}]}'):
            await gm.evaluate("(j)=>window.__cmCriacao.salvar({dados:j})", vazia); await gm.wait_for_timeout(1200)
            await p1.evaluate("window.dispatchEvent(new Event('sk-criacao-mesa'))"); await p1.wait_for_timeout(500)
            await p1.click('#btn-menu'); await p1.wait_for_timeout(250)
            await p1.click('#btn-criar'); await p1.wait_for_timeout(500)
            v = await p1.evaluate("[__criacaoDados.origem(),[...document.querySelectorAll('.sk-cria-passos span')].map(s=>s.textContent).slice(0,2),document.querySelector('.sk-cria-corpo h3')?.textContent]")
            # (o mestre na sala manda a dele de novo sozinho; antes disso, o player usa a do aparelho)
            checar(v[0] in ('local', 'mesa') and v[1] == ['Papel', 'Lifepath'] and v[2] != 'Criação vazia', f'mesa sem começo ({vazia[:30]}…): o player não fica na tela vazia: {v}')
            await p1.click('.sk-cria-x'); await p1.wait_for_timeout(300)
        # criação antiga na mesa, com a língua antes da região: o guia mostra a Região cultural primeiro (a língua sai dela)
        velha = await gm.evaluate("""(()=>{const m=JSON.parse(JSON.stringify(SISTEMA.criacao.modelo)),o=m.etapas.find(e=>e.id==='lifepath');
          const og=o.blocos.find(b=>b.id==='origem'); o.blocos.splice(o.blocos.indexOf(og),1); o.blocos.splice(o.blocos.findIndex(b=>b.id==='lingua4')+1,0,og);
          for(const b of o.blocos) if(b.id==='lingua'){b.nome='Língua de origem (da sua região)';delete b.livro}
          // de antes dos resumos: opções sem "Sobre" e o Background familiar sem linhas
          for(const b of o.blocos) if(b.id==='familia') b.linhas=[];
          for(const b of m.etapas[0].blocos) if(b.opcoes) b.opcoes=b.opcoes.map(x=>x.split(' | ').filter(p=>!p.startsWith('SOBRE')).join(' | '));
          return JSON.stringify(m)})()""")
        await gm.evaluate("(j)=>window.__cmCriacao.salvar({dados:j})", velha); await gm.wait_for_timeout(1200)
        await p1.evaluate("window.dispatchEvent(new Event('sk-criacao-mesa'))"); await p1.wait_for_timeout(500)
        await p1.click('#btn-menu'); await p1.wait_for_timeout(250)
        await p1.click('#btn-criar'); await p1.wait_for_timeout(500)
        await p1.click('.sk-cria-passos li:nth-child(2) button'); await p1.wait_for_timeout(1200)
        ordem = await p1.evaluate("[...document.querySelectorAll('.sk-cria-corpo .sk-cria-rtopo > b, .sk-cria-corpo .sk-cria-campo > span, .sk-cria-corpo h4')].map(x=>x.textContent).filter(t=>/Região|Língua/.test(t))")
        checar(ordem == ['Região cultural', 'Língua de origem (da sua região)'], f'criação antiga da mesa: Região cultural antes da Língua de origem: {ordem}')
        fam = await p1.evaluate("[...document.querySelectorAll('.sk-cria-corpo .sk-cria-rtopo > b')].some(b=>b.textContent==='Background familiar') && document.querySelector('.sk-cria-corpo').textContent.includes('Executivos Corporativos')")
        checar(fam, 'criação antiga da mesa: o Background familiar mostra as linhas do modelo')
        await p1.click('.sk-cria-passos li:nth-child(1) button'); await p1.wait_for_timeout(1200)
        await p1.evaluate('''document.querySelector('.sk-cria-opc[aria-label="Fixer"]').click()'''); await p1.wait_for_timeout(300)  # o resumo só aparece com a opção marcada
        so = await p1.evaluate("document.querySelector('.sk-cria-opc[aria-label=\"Fixer\"] .sk-cria-opc-sobre')?.textContent || ''")
        checar('mercado negro' in so, f'criação antiga da mesa: a opção sem "Sobre" mostra o resumo do modelo: {so[:80]}')
        await p1.click('.sk-cria-x'); await p1.wait_for_timeout(300)
        # o mestre: a mesa sem começo recebe de novo a criação dele sozinha; e "Mandar pra mesa" não manda criação vazia
        await gm.evaluate("window.dispatchEvent(new Event('sk-criacao-mesa'))"); await gm.wait_for_timeout(1500)
        de_novo = await gm.evaluate("(()=>{const m=window.__cmCriacao.tabelas();return !!(m&&m.dados.includes('Jeito de criar'))})()")
        checar(de_novo, 'a mesa sem começo recebe de novo a criação do mestre')
        # o mestre com uma ficha aberta: a Criação rápida começa em branco e sai numa ficha de NPC nova; a aberta não muda
        fichas = "Object.entries(__FAKE.store).filter(([k]) => k.includes('/fichasMestre/')).map(([, v]) => [v.tipo, (v.dados || {}).NOME || ''])"
        await gm.evaluate("__cmCriacao.criarFicha({ NOME: 'Já Existia', PAPEL: 'Tech' })"); await gm.wait_for_timeout(900)
        checar(await gm.evaluate(fichas) == [['npc', 'Já Existia']], f'uma ficha de NPC: {await gm.evaluate(fichas)}')
        await gm.click('#btn-menu'); await gm.wait_for_timeout(250); await gm.click('#btn-criar'); await gm.wait_for_timeout(900)
        await gm.evaluate('''document.querySelector('.sk-cria-opc[aria-label="Solo"]').click()'''); await gm.wait_for_timeout(300)
        await gm.click('.sk-cria-x'); await gm.wait_for_timeout(300)
        await gm.click('#btn-menu'); await gm.wait_for_timeout(250); await gm.click('#btn-criar'); await gm.wait_for_timeout(900)
        checar(await gm.evaluate("Object.keys(__criacaoRapida.estado().ex).length") == 0, 'mestre: abrir de novo começa em branco')
        await gm.evaluate('''document.querySelector('.sk-cria-opc[aria-label="Solo"]').click()'''); await gm.wait_for_timeout(300)
        await gm.click('.sk-cria-passos li:nth-last-child(2) button'); await gm.wait_for_timeout(1500)
        await gm.click('.sk-cria-rodape .pri'); await gm.wait_for_timeout(1500)
        checar(await gm.locator('.cfm').count() == 0, 'mestre: não pergunta se troca, porque nada é trocado')
        checar(sorted(await gm.evaluate(fichas)) == [['npc', ''], ['npc', 'Já Existia']], f'mestre: a criação saiu numa ficha nova: {await gm.evaluate(fichas)}')
        bon = await gm.evaluate("Object.entries(__FAKE.store).filter(([k]) => k.includes('/fichasMestre/')).map(([, v]) => [(v.dados || {}).NOME || '', BONECOS.some((b) => b.id === v.dados.__boneco), !!v.dados.__img])")
        checar(sorted(bon) == [['', True, False], ['Já Existia', False, False]], f'mestre: a ficha gerada já vem com um boneco, e a que existia fica como estava: {bon}')
        tela = await gm.evaluate("[document.body.classList.contains('cm-remota'), ...['NOME', 'PAPEL'].map((k) => document.querySelector(`[data-f=\"${k}\"]`).value)]")
        checar(tela == [True, '', 'Solo'], f'mestre: a ficha nova fica aberta: {tela}')
        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    print('\ntudo certo' if not falhas else f'\n{len(falhas)} falha(s)')
    sys.exit(1 if falhas else 0)


asyncio.run(main())
