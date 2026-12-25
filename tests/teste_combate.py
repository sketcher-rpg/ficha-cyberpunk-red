import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
sys.argv=['x','ok']

V = lambda k: f"(document.querySelector('[data-f=\"{k}\"]')||{{}}).value"
async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width':1400,'height':900}); await ctx.route('**/*', handler)
        errs=[]
        async def nova(u):
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(u+str(e)))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_timeout(1300); return pg
        gm = await nova('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Combate'); await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.fill('label:has-text("Limite") input', '4') if await gm.locator('label:has-text("Limite") input').count() else None
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2000)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator("#comu button").filter(has_text="sala").first.click(); await gm.wait_for_timeout(1200)
        pls = {}
        for u, nm, pv in (('p1','Kira','40'), ('p2','Rex','30')):
            pg = await nova(u); await pg.click('.sk-escolha.player'); await buscar(pg, code)
            await pg.click('#comu button:has-text("Confirmar entrada")'); await pg.wait_for_timeout(1500)
            await pg.evaluate("showPage(0)"); await pg.wait_for_timeout(300)
            await pg.fill('[data-f="NOME"]', nm); await pg.fill('[data-f="PONTOS DE VIDA"]', pv)
            if u == 'p1': await pg.fill('[data-f="ARMADURA 1"]', 'Jaqueta blindada'); await pg.fill('[data-f="PB 1"]', '11')
            await pg.wait_for_timeout(2200)
            await pg.evaluate("__comuAbrir('historia')"); await pg.wait_for_timeout(300)
            pls[u] = pg
        p1, p2 = pls['p1'], pls['p2']
        # menu que desce
        await gm.wait_for_timeout(800)
        await gm.click('.cm-interruptor'); await gm.wait_for_timeout(500)
        print('interruptor Mestre:', await gm.evaluate("[document.querySelector('.cm-interruptor').getAttribute('aria-checked'), [...document.querySelectorAll('.cm-tab')].filter(t=>!t.hidden).map(t=>t.textContent)]"))
        await gm.screenshot(path='tests/saida/cb_menu.png')
        await gm.click('.cm-tab[data-ferr="fichas"]'); await gm.wait_for_timeout(600)
        print('pagina fichas:', await gm.evaluate("document.querySelector('.cm-h h2').textContent"))
        await gm.locator('.cm-fb-novo').nth(1).click(); await gm.wait_for_timeout(1200)
        await gm.fill('[data-f="NOME"]', 'Ciberpsicopata'); await gm.fill('[data-f="PONTOS DE VIDA"]', '60'); await gm.wait_for_timeout(1500)
        print('painel direita:', await gm.evaluate("[!document.getElementById('cm-remota').hidden, document.body.classList.contains('cm-lado-on'), window.__ladoW, document.querySelector('.cm-ml-tit b').textContent]"))
        # combate: o mestre escolhe quem entra
        await gm.click('#cm-remota button:has-text("+ Aliado")'); await gm.wait_for_timeout(400)
        print('picker aliado:', await gm.evaluate("[...document.querySelectorAll('.cm-add-item')].map(e=>e.innerText.replace(/\\s+/g,' '))"))
        for cb in await gm.locator('.cm-add-item:has-text("PJ") input').all(): await cb.check()
        await gm.click('.cm-modal button:has-text("Adicionar ao combate")'); await gm.wait_for_timeout(1000)
        await gm.click('#cm-remota button:has-text("+ Inimigo")'); await gm.wait_for_timeout(400)
        print('picker inimigo:', await gm.evaluate("[...document.querySelectorAll('.cm-add-item')].map(e=>e.innerText.replace(/\\s+/g,' '))"))
        await gm.fill('.cm-add-filtros input[type=search]', 'zzz'); await gm.wait_for_timeout(200)
        print('filtro nome vazio:', await gm.evaluate("document.querySelector('.cm-add-lista').innerText"))
        await gm.fill('.cm-add-filtros input[type=search]', 'ciber'); await gm.wait_for_timeout(200)
        for cb in await gm.locator('.cm-add-item input').all(): await cb.check()
        await gm.screenshot(path='tests/saida/cb_picker.png')
        await gm.click('.cm-modal button:has-text("Adicionar ao combate")'); await gm.wait_for_timeout(1000)
        print('ordem:', await gm.evaluate("__comuEstado.d.ordem.lista.map(x=>x.tipo)"))
        print('vez:', await gm.evaluate("[document.querySelector('.cm-ml-vez-tit b').textContent, document.body.classList.contains('cm-vez-ficha'), [...document.querySelectorAll('.cm-ml-item.cm-vez')].map(e=>e.textContent)]"))
        await gm.click('#cm-remota button:has-text("Próxima vez")'); await gm.wait_for_timeout(1200)
        print('depois de passar:', await gm.evaluate("[document.querySelector('.cm-ml-vez-tit b').textContent, document.querySelector('.cm-ml-tit b').textContent, document.body.classList.contains('cm-vez-ficha')]"))
        await gm.screenshot(path='tests/saida/cb_painel.png')
        # alerta
        await gm.click('#cm-remota button:has-text("Alertar players")'); await gm.wait_for_timeout(300)
        await gm.fill('.cm-modal textarea', 'Combate! Todo mundo na ficha.'); await gm.click('.cm-modal button:has-text("Alertar")'); await gm.wait_for_timeout(1500)
        print('p1 alerta:', await p1.evaluate("[document.querySelector('.cm-modal-alerta') && document.querySelector('.cm-modal-alerta').innerText.split(String.fromCharCode(10)).filter(Boolean), document.body.classList.contains('comu-on')]"))
        await p1.screenshot(path='tests/saida/cb_alerta.png')
        await p1.click('.cm-modal-alerta button'); await p2.click('.cm-modal-alerta button')
        # ataque (volta pro monstro)
        await gm.click('#cm-remota .cm-ml-item:has-text("Ciberpsicopata")'); await gm.wait_for_timeout(900)
        await gm.click('#cm-remota button:has-text("Atacar")'); await gm.wait_for_timeout(400)
        print('mira:', await gm.evaluate("[document.querySelector('.cm-modal-tit').textContent, ...[...document.querySelectorAll('.cm-mira-alvo')].map(e=>e.innerText.replace(/\\s+/g,' '))]"))
        await gm.screenshot(path='tests/saida/cb_mira.png')
        await gm.click('.cm-modal button:has-text("Atacar vários")'); await gm.wait_for_timeout(200)
        for a in await gm.locator('.cm-mira-alvo').all(): await a.click()
        await gm.click('.cm-modal button:has-text("Continuar")'); await gm.wait_for_timeout(400)
        vagas = await gm.evaluate("['.cm-dano-de b','.cm-dano-alvo b'].map(s=>document.querySelector('.cm-modal '+s).textContent)")
        print('dano:', vagas)
        if vagas != ['Ciberpsicopata', 'Kira, Rex']: print('FALHOU: a janela do dano mostra quem ataca e quem recebe:', vagas)
        sem = await gm.evaluate("!document.querySelector('.cm-modal textarea')")
        if not sem: print('FALHOU: o Dano ainda tem o campo de "O que acontece"')
        arms = await gm.evaluate("[...document.querySelectorAll('.cm-dano-arms select')].map(s=>s.selectedOptions[0].textContent)")
        print('armaduras:', arms)
        if arms != ['Jaqueta blindada (PB 11)', 'Sem armadura na ficha']: print('FALHOU: a armadura de cada alvo vem da ficha')
        await gm.fill('.cm-modal input[type=number]', '15'); await gm.wait_for_timeout(200)
        conta = await gm.evaluate("[...document.querySelectorAll('.cm-modal .cm-dn')].map(e=>e.getAttribute('aria-label')).join(String.fromCharCode(10))")
        print('conta:', conta)
        if '15 − PB 11 (Jaqueta blindada) = 4 → −4 PV (40 → 36) · PB 11 → 10' not in conta or '15 de dano → −15 PV (30 → 15)' not in conta: print('FALHOU: a conta do dano com a armadura')
        await gm.click('.cm-seg-b:has-text("Cabeça")'); await gm.wait_for_timeout(150)
        conta = await gm.evaluate("[...document.querySelectorAll('.cm-modal .cm-dn')].map(e=>e.getAttribute('aria-label')).join(String.fromCharCode(10))")
        if '×2 na cabeça → −8 PV (40 → 32)' not in conta: print('FALHOU: na cabeça o que passa dobra:', conta)
        await gm.click('.cm-dano-ign button:has-text("Ignorar toda")'); await gm.wait_for_timeout(150)
        conta = await gm.evaluate("[...document.querySelectorAll('.cm-modal .cm-dn')].map(e=>e.getAttribute('aria-label')).join(String.fromCharCode(10))")
        if '15 de dano · ×2 na cabeça → −30 PV (40 → 10)' not in conta: print('FALHOU: ignorar armadura:', conta)
        await gm.click('.cm-dano-ign button:has-text("Usar toda")'); await gm.click('.cm-seg-b:has-text("Corpo")'); await gm.wait_for_timeout(150)
        await gm.select_option('.cm-dano-lesao select', '+'); await gm.fill('.cm-modal input[aria-label="Outra lesão"]', 'Costela quebrada')
        await gm.screenshot(path='tests/saida/cb_ataque_gm.png')
        await gm.click('.cm-modal button:has-text("Atacar")'); await gm.wait_for_timeout(1500)
        print('p1 vê ataque:', await p1.evaluate("document.querySelector('.cm-modal-ataque') && document.querySelector('.cm-modal-ataque').innerText.split(String.fromCharCode(10)).filter(Boolean)"))
        await p1.screenshot(path='tests/saida/cb_ataque_p1.png')
        # forjas
        print('p1 forja estado:', await p1.evaluate("""(async()=>{const db=await claude.use('db');const k=Object.keys(__FAKE.store).find(k=>/ataques\\//.test(k)&&__FAKE.store[k].alvo==='p1');try{await db.doc(k).update({estado:'defendeu'});return 'GRAVOU'}catch(e){return e.code}})()"""))
        print('p1 mexe no ataque do p2:', await p1.evaluate("""(async()=>{const db=await claude.use('db');const k=Object.keys(__FAKE.store).find(k=>/ataques\\//.test(k)&&__FAKE.store[k].alvo==='p2');try{await db.doc(k).update({estado:'aceito'});return 'GRAVOU'}catch(e){return e.code}})()"""))
        await p1.click('.cm-modal-ataque button.cm-pri:has-text("Aceitar")'); await p1.wait_for_timeout(2500)
        r1 = [await p1.evaluate(V('PONTOS DE VIDA')), await p1.evaluate(V('PB 1')), await p1.evaluate(V('LESÕES CRÍTICAS'))]
        print('p1 PV:', r1, '| no mestre:', await gm.evaluate("(()=>{const k=Object.keys(__FAKE.store).find(k=>/fichas\\/p1$/.test(k));return __FAKE.store[k].dados['PONTOS DE VIDA']})()"))
        if r1 != ['36', '10', 'Costela quebrada']: print('FALHOU: o player aceita: PV, PB e a lesão na ficha', r1)
        await p2.click('.cm-modal-ataque button:has-text("Não aceitar")'); await p2.wait_for_timeout(1500)
        print('p2 modal fechou:', await p2.evaluate("!document.querySelector('.cm-modal-ataque')"), 'pagina', await p2.evaluate("[...document.querySelectorAll('.sheet')].findIndex(x=>x.classList.contains('active'))"))
        print('gm decide:', await gm.evaluate("document.querySelector('.cm-modal-fixo') && document.querySelector('.cm-modal-fixo').innerText.split(String.fromCharCode(10)).filter(Boolean)"))
        await gm.screenshot(path='tests/saida/cb_decidir.png')
        await gm.fill('.cm-modal-fixo input[type=number]', '8'); await gm.click('.cm-modal-fixo button:has-text("Não conseguiu")'); await gm.wait_for_timeout(2500)
        r2 = [await p2.evaluate(V('PONTOS DE VIDA')), await p2.evaluate(V('LESÕES CRÍTICAS'))]
        if r2 != ['22', 'Costela quebrada']: print('FALHOU: o mestre decide: PV e a lesão na ficha do p2', r2)
        print('p2 PV:', await p2.evaluate(V('PONTOS DE VIDA')), 'toasts:', await p2.evaluate("[...document.querySelectorAll('.cm-toast')].map(t=>t.innerText.replace(/\\s+/g,' ')).join(' || ')"))
        # blocos com brilho
        await gm.click('#cm-remota button:has-text("Combate")'); await gm.wait_for_timeout(800)
        print('pagina combate:', await gm.evaluate("document.querySelector('#comu .cm-principal').innerText.split(String.fromCharCode(10)).filter(Boolean).slice(0,30)"))
        await gm.screenshot(path='tests/saida/cb_combate.png', full_page=True)
        grupos = "[...document.querySelectorAll('.cm-fb-grupo.cm-lado-aliado .cm-fb, .cm-fb-grupo.cm-lado-inimigo .cm-fb')].map(b=>b.closest('.cm-fb-grupo').className.split('cm-lado-')[1]+':'+b.innerText.split(String.fromCharCode(10)).filter(Boolean).slice(0,4).join(' '))"
        print('grupos:', await gm.evaluate(grupos))
        print('brilho:', await gm.evaluate("[...document.querySelectorAll('.cm-fb-w.cm-vez')].map(e=>e.innerText.split(String.fromCharCode(10)).slice(0,3).join(' '))"))
        print('lado antes:', await gm.evaluate("__comuEstado.d.fichasM.map(f=>f.lado)"), await gm.locator('.cm-fb-lado').count())
        await gm.click('.cm-fb-lado'); await gm.wait_for_timeout(1500)
        print('lado depois:', await gm.evaluate("__comuEstado.d.fichasM.map(f=>f.lado)"), await toasts(gm))
        print('depois de trocar lado:', await gm.evaluate(grupos))
        await gm.click('.cm-fb-lado'); await gm.wait_for_timeout(1000)
        await gm.set_viewport_size({'width':390,'height':844}); await gm.wait_for_timeout(400)
        await gm.screenshot(path='tests/saida/cb_combate_cel.png', full_page=True)
        await gm.set_viewport_size({'width':1400,'height':900}); await gm.wait_for_timeout(300)
        # a ordem de jogada: coluna com o X, o botão que abre de novo, e a mesma vez na sala do player
        LADO = "(()=>{const l=document.querySelector('.cm-ordem-lado'),b=document.querySelector('.cm-vez-bt');return [!!l&&l.getClientRects().length>0,!!b&&b.getClientRects().length>0]})()"
        NOMES = "[...document.querySelectorAll('.cm-ordem-lado .cm-oj-txt b')].map(e=>e.textContent)"
        DA_VEZ = "(document.querySelector('.cm-ordem-lado li.on b')||{}).textContent"
        if await gm.evaluate(LADO) != [True, False]: print('FALHOU: no combate a ordem abre na lateral:', await gm.evaluate(LADO))
        await gm.click('.cm-oj-fecha'); await gm.wait_for_timeout(200)
        if await gm.evaluate(LADO) != [False, True]: print('FALHOU: o X fecha a ordem e mostra o botão:', await gm.evaluate(LADO))
        await gm.click('.cm-vez-bt'); await gm.wait_for_timeout(200)
        if await gm.evaluate(LADO) != [True, False]: print('FALHOU: o botão abre a ordem de novo:', await gm.evaluate(LADO))
        await p1.bring_to_front(); await p1.evaluate("__comuAbrir('missoes')"); await p1.wait_for_timeout(900)
        nomes = [await gm.evaluate(NOMES), await p1.evaluate(NOMES)]
        if len(nomes[0]) != 3 or nomes[0] != nomes[1]: print('FALHOU: o player vê a mesma ordem do mestre:', nomes)
        if await p1.locator('.cm-ordem-lado button.cm-oj-l').count(): print('FALHOU: o player não pode passar a vez')
        antes = await p1.evaluate(DA_VEZ)
        await gm.bring_to_front(); await gm.click('.cm-cb-passa button:has-text("Próxima vez")'); await gm.wait_for_timeout(900)
        await p1.bring_to_front(); await p1.wait_for_timeout(700)
        vez = [await gm.evaluate(DA_VEZ), await p1.evaluate(DA_VEZ)]
        if vez[0] != vez[1] or vez[1] == antes: print('FALHOU: a vez anda no player quando o mestre passa:', antes, vez)
        print('ordem na lateral:', nomes[0], '| vez:', vez)
        await p1.screenshot(path='tests/saida/cb_ordem_player.png')
        await gm.bring_to_front(); await gm.click('.cm-ordem-lado li:has-text("Rex") button'); await gm.wait_for_timeout(900)
        if await gm.evaluate(DA_VEZ) != 'Rex': print('FALHOU: tocar no nome passa a vez:', await gm.evaluate(DA_VEZ))
        # aliado ataca inimigo: a ficha é do mestre, então o dano sai na hora, com a armadura e a lesão
        PVM = "(()=>{const d=__comuEstado.d.fichasM.find(f=>f.dados.NOME==='Ciberpsicopata').dados;return d['PONTOS DE VIDA']})()"
        await gm.click('.cm-cb-acoes button:has-text("Atacar")'); await gm.wait_for_timeout(400)
        await gm.click('.cm-dano-de'); await gm.click('.cm-mira-alvo:has-text("Kira")'); await gm.wait_for_timeout(200)
        await gm.click('.cm-mira-alvo:has-text("Ciberpsicopata")'); await gm.wait_for_timeout(300)
        vagas = await gm.evaluate("['.cm-dano-de b','.cm-dano-alvo b'].map(s=>document.querySelector('.cm-modal '+s).textContent)")
        if vagas != ['Kira', 'Ciberpsicopata']: print('FALHOU: quem ataca e quem recebe saem das fichas tocadas:', vagas)
        pv0 = int(await gm.evaluate(PVM)); n0 = await gm.evaluate("__comuEstado.d.ataques.length")
        await gm.fill('.cm-modal .cm-dano-in', '7'); await gm.click('.cm-modal button:has-text("Aplicar dano")'); await gm.wait_for_timeout(1200)
        pv1 = int(await gm.evaluate(PVM)); at = await gm.evaluate("(({alvoNome,de,estado,danoFinal})=>[de,alvoNome,estado,danoFinal])(__comuEstado.d.ataques[0])")
        if pv1 != pv0 - 7 or await gm.evaluate("__comuEstado.d.ataques.length") != n0 + 1: print('FALHOU: o dano num inimigo sai na hora:', pv0, pv1)
        print('aliado ataca inimigo:', pv0, '->', pv1, at)
        # celular: a lista abre em tela cheia, começando por quem está na vez
        await gm.set_viewport_size({'width':390,'height':844}); await gm.wait_for_timeout(300)
        await gm.click('.cm-vez-bt'); await gm.wait_for_timeout(300)
        cheia = await gm.evaluate("(()=>{const r=document.querySelector('.cm-modal-oj .cm-modal').getBoundingClientRect();return [Math.round(r.width),Math.round(r.height),document.querySelector('.cm-modal-oj li b').textContent]})()")
        if cheia != [390, 844, 'Rex']: print('FALHOU: no celular a ordem abre em tela cheia, de quem está na vez pra frente:', cheia)
        await gm.click('.cm-modal-oj button:has-text("Próxima vez")'); await gm.wait_for_timeout(400)
        if await gm.evaluate("document.querySelector('.cm-modal-oj li b').textContent") == 'Rex': print('FALHOU: a lista aberta não acompanha a vez')
        await gm.click('.cm-modal-oj button:has-text("Fechar")'); await gm.set_viewport_size({'width':1400,'height':900}); await gm.wait_for_timeout(300)
        # no combate as abas dão lugar ao Voltar
        if await gm.locator('.cm-tab:visible').count(): print('FALHOU: no combate as abas somem')
        await gm.click('.cm-vez-volta'); await gm.wait_for_timeout(600)
        print('bloco na vez:', await gm.evaluate("[...document.querySelectorAll('.cm-fb-w.cm-vez')].map(e=>e.innerText.split(String.fromCharCode(10))[0])"))
        await gm.screenshot(path='tests/saida/cb_blocos.png', full_page=True)
        # celular: painel recolhido
        await gm.set_viewport_size({'width':390,'height':844}); await gm.wait_for_timeout(300)
        await gm.dblclick('.cm-fb-monstro'); await gm.wait_for_timeout(1000)
        print('cel:', await gm.evaluate("[document.getElementById('cm-remota').hidden, !document.getElementById('cm-aba-lado').hidden]"))
        await gm.click('.cm-ml-recolher'); await gm.wait_for_timeout(300)
        print('recolhido:', await gm.evaluate("[document.getElementById('cm-remota').hidden, !document.getElementById('cm-aba-lado').hidden]"))
        await gm.screenshot(path='tests/saida/cb_cel_fechado.png')
        await gm.click('#cm-aba-lado'); await gm.wait_for_timeout(400)
        await gm.screenshot(path='tests/saida/cb_cel.png')
        # tabela de lesão crítica do livro (2d6: as linhas começam no 2), lida do PDF na hora
        t = await gm.evaluate("""(()=>{const it=(s,x,y,w=30)=>({s,x,y,w});
          return tabelasDaPagina([it('Roll',81,665,20),it('(2d6)',77,653,25),it('Lesões',128,660),it('Efeitos das lesões',254,660,120),
            it('2',87,626,6),it('Olho Perdido',123,626,60),it('-4 nos testes de visão.',191,626,120),
            it('3',87,603,6),it('Lesão Cerebral',120,603,60),it('-2 em tudo.',191,603,80),
            it('4',87,581,6),it('Olho Danificado',119,581,70),it('-2 à distância.',191,581,80)]).map(t=>t.linhas.map(l=>l.de+':'+l.cols[0]))})()""")
        print('lesões 2d6:', t)
        if t != [['2:Olho Perdido', '3:Lesão Cerebral', '4:Olho Danificado']]: print('FALHOU: tabela de 2d6 do livro')
        print('neg', await neg(gm), await neg(p1), await neg(p2))
        print('errors', errs)
        await b.close()
asyncio.run(main())
