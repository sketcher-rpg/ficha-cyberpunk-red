import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

ARQ = """{id:'arqT1',nome:'Torre Arasaka',local:'20º andar',principal:[
  {id:'a1',tipo:'senha',nome:'Senha',dv:6,rez:null,txt:'',pag:null},
  {id:'a2',tipo:'ice',nome:'Hellhound',dv:null,rez:20,txt:'',pag:null},
  {id:'a3',tipo:'arquivo',nome:'Folha de pagamento',dv:8,rez:null,txt:'SEGREDO-DO-MESTRE',pag:null}],
  ramos:[{id:'r1',de:'a2',andares:[{id:'b1',tipo:'no',nome:'Torreta',dv:8,rez:null,txt:'',pag:null}]}]}"""
FLUT = "(()=>{const e=document.querySelector('.cm-net-flut');return e&&!e.hidden?e.innerText.replace(/\\s+/g,' '):null})()"

async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}); await ctx.route('**/*', handler)
        errs = []
        async def nova(u):
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(u + str(e)))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_timeout(1300); return pg
        gm = await nova('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa NET'); await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2000)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator("#comu button").filter(has_text="sala").first.click(); await gm.wait_for_timeout(1200)
        p1 = await nova('p1'); await p1.click('.sk-escolha.player'); await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate("showPage(0)"); await p1.wait_for_timeout(400)
        await p1.fill('[data-f="NOME"]', 'Kira'); await p1.fill('[data-f="PAPEL"]', 'Netrunner'); await p1.fill('[data-f="NIVEL"]', '4')
        await p1.wait_for_timeout(2500)
        # o gerador vira Arquitetura do editor
        conv = await gm.evaluate("""(()=>{const a=__netrunTeste.doGerador({principal:[{andar:1,o:'Senha DV6'},{andar:2,o:'Arquivo DV8'},{andar:3,o:'Hellhound'}],galhos:[{de:2,andares:[{andar:3,o:'Nó de Controle DV8'}]}],dif:'Padrão'});return [a.principal.map(x=>x.tipo+':'+x.dv),a.ramos.length,a.ramos[0].andares[0].tipo, __netrunTeste.celulas(a).map(c=>c.col+'/'+c.lin).join(' ')]})()""")
        print('do gerador:', conv)
        if conv[0] != ['senha:6', 'arquivo:8', 'ice:None'] and conv[0] != ['senha:6', 'arquivo:8', 'ice:null']: print('FALHOU: tipos/DV do gerador', conv[0])
        if conv[2] != 'no' or conv[3] != '0/1 0/2 0/3 1/3': print('FALHOU: galho do gerador fora do lugar', conv)
        print('interface:', await gm.evaluate("[__netrunTeste.interfaceDe({PAPEL:'Netrunner',NIVEL:'4'}), __netrunTeste.interfaceDe({PAPEL:'Solo',NIVEL:'4'}), __netrunTeste.acoesPorTurno(4), __netrunTeste.acoesPorTurno(10)]"))
        # mestre: Arquitetura no aparelho, abre a Netrun pelas Ferramentas
        await gm.evaluate(f"localStorage.setItem(chaveLocal('net-arquiteturas'), JSON.stringify([{ARQ}]))")
        await gm.evaluate("__comuAbrir('ferramentas')"); await gm.wait_for_timeout(600)
        await gm.click('.cm-ferr-troca:has-text("Netrun")'); await gm.wait_for_timeout(600)
        tela = await txt(gm, '#comu .cm-principal')
        print('netrun mestre:', tela[:300])
        if 'Torre Arasaka' not in tela or 'Interface 4' not in tela: print('FALHOU: tela inicial da Netrun')
        await gm.click('#comu button:has-text("Começar Netrun")'); await gm.wait_for_timeout(2500)
        tela = await txt(gm, '#comu .cm-principal')
        print('mesa mestre:', tela[:300])
        if '3 Ações NET por Turno' not in tela: print('FALHOU: o mestre não vê as ações do Netrunner')
        # o player vê só o primeiro andar
        f = await p1.evaluate(FLUT); print('p1 fechado:', f)
        if not f or 'NET AO VIVO' not in f.upper(): print('FALHOU: painel NET não apareceu pro player')
        await p1.click('.cm-net-flut-cab'); await p1.wait_for_timeout(400)
        f = await p1.evaluate(FLUT); print('p1 aberto:', f[:300])
        if 'SENHA' not in f.upper() or 'HELLHOUND' in f.upper(): print('FALHOU: player deveria ver só o 1º andar')
        vivo = await p1.evaluate("JSON.stringify(window.__FAKE ? Object.entries(__FAKE.store).filter(([k])=>/vivo|sessoes\\//.test(k)).map(([k,v])=>v.netrun||null) : null)")
        if 'Hellhound' in vivo or 'SEGREDO' in vivo: print('FALHOU: andar escondido chegou na mesa')
        # Ação NET vai pro chat
        await p1.click('.cm-net-acao:has-text("Backdoor")'); await p1.wait_for_timeout(1500)
        await gm.evaluate("__comuAbrir('chat')"); await gm.wait_for_timeout(800)
        chat = await txt(gm, '#comu .cm-principal'); print('chat:', chat[-300:])
        if 'NET · Backdoor' not in chat or 'Interface 4' not in chat: print('FALHOU: rolagem não caiu no chat')
        # mestre mostra o Hellhound e põe o Netrunner nele
        await gm.evaluate("__comuAbrir('ferramentas')"); await gm.wait_for_timeout(800)
        await gm.click('.cm-net-andar:has-text("Hellhound")'); await gm.wait_for_timeout(300)
        await gm.click('#comu button:has-text("Netrunner aqui")'); await gm.wait_for_timeout(1800)
        await gm.click('#comu button:has-text("−5")'); await gm.wait_for_timeout(1800)
        f = await p1.evaluate(FLUT); print('p1 depois:', f[:300])
        if 'HELLHOUND' not in f.upper() or 'REZ 15' not in f.upper() or 'TORRETA' in f.upper(): print('FALHOU: player não viu o andar liberado/REZ')
        await gm.screenshot(path='tests/saida/netrun_gm.png'); await p1.screenshot(path='tests/saida/netrun_p1.png')
        # editor
        await gm.click('#comu button:has-text("Editar Arquitetura")'); await gm.wait_for_timeout(500)
        await gm.click('.cm-net-andar:has-text("Torreta")'); await gm.wait_for_timeout(300)
        ed = await txt(gm, '#comu .cm-principal'); print('editor:', ed[:200])
        if 'Galho daqui' in ed or 'Apagar andar' not in ed: print('FALHOU: painel do andar do galho')
        await gm.screenshot(path='tests/saida/netrun_editor.png')
        await gm.click('.cm-net-topo button:first-child'); await gm.wait_for_timeout(500)
        # encerrar
        gm.once('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await gm.click('#comu button:has-text("Encerrar Netrun")'); await gm.wait_for_timeout(500)
        cf = gm.locator('.cfm-bg button:has-text("Encerrar")')
        if await cf.count(): await cf.first.click()
        await gm.wait_for_timeout(2000)
        f = await p1.evaluate(FLUT); print('p1 no fim:', f)
        if f: print('FALHOU: painel continuou depois de encerrar')
        print('erros:', errs)
        await b.close()

asyncio.run(main())
