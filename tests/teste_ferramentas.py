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
        async def nova(u, extra=''):
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(u+str(e)))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1{extra}'); await pg.wait_for_timeout(1300); return pg
        # ---- acesso de mestre: sem senha; a conta é liberada no console ----
        m2 = await nova('m2', '&semchave')
        await m2.click('.sk-escolha.mestre'); await m2.wait_for_timeout(600)
        tela = await txt(m2, '#comu .cm-body')
        print('m2 tela:', tela[:160])
        assert 'ainda não tem acesso de mestre' in tela and 'm2' in await txt(m2, '.cm-acesso-cod span'), 'tela de quem não tem acesso mostra o código da conta'
        assert await m2.locator('.cm-acesso input[type=password]').count() == 0, 'não existe mais campo de senha'
        r = await m2.evaluate("""(async()=>{const db=await claude.use('db');try{await db.doc('chaves/m2').set({senha:'999',ts:1});return 'GRAVOU'}catch(e){return e.code}})()""")
        assert r != 'GRAVOU', f'ninguém se libera pelo site: {r}'
        r = await m2.evaluate("""(async()=>{const db=await claude.use('db');try{await db.doc('mestres/m2/sessoes/zz').set({gm:'m2',nome:'x'});return 'GRAVOU'}catch(e){return e.code}})()""")
        assert r != 'GRAVOU', f'sem acesso não cria sessão direto no banco: {r}'
        # o responsável libera no console (no Firebase falso: grava direto no armazenamento)
        await m2.evaluate("__FAKE.store['chaves/m2'] = { ts: 1 }; __FAKE.save()")
        await m2.reload(); await m2.wait_for_timeout(1300)
        await m2.click('.sk-escolha.mestre'); await m2.wait_for_timeout(800)
        tela = await txt(m2, '#comu .cm-body')
        print('m2 liberado:', tela[:80])
        assert 'Nova sessão' in tela, 'depois de liberado no console, entra como mestre'
        await m2.close()
        # ---- mestre sem ficha ----
        gm = await nova('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa ferramentas'); await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2000)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator("#comu button").filter(has_text="sala").first.click(); await gm.wait_for_timeout(1200)
        print('gm abas:', await gm.evaluate("[...document.querySelectorAll('.cm-tab')].filter(t=>!t.hidden).map(t=>t.textContent)"))
        p1 = await nova('p1'); await p1.click('.sk-escolha.player'); await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        print('p1 abas:', await p1.evaluate("[...document.querySelectorAll('.cm-tab')].filter(t=>!t.hidden).map(t=>t.textContent)"))
        await p1.evaluate("showPage(0)"); await p1.wait_for_timeout(500)
        campo = await p1.evaluate("fields.map(f=>f.dataset.f).find(k=>/HP|PV|VIDA/i.test(k)) || fields[20].dataset.f")
        print('campo extra:', campo)
        await p1.fill('[data-f="NOME"]', 'Kira'); await p1.fill('[data-f="PAPEL"]', 'Netrunner'); await p1.wait_for_timeout(2500)
        print('doc ficha p1:', await p1.evaluate("(()=>{const k=Object.keys(__FAKE.store).find(k=>/fichas\\/p1$/.test(k));return k&&[__FAKE.store[k].dados.NOME,__FAKE.store[k].por]})()"))
        # mestre
        await gm.evaluate("__comuAbrir('ferramentas')"); await gm.wait_for_timeout(800)
        print('ferramentas:', await txt(gm, '#comu .cm-principal'))
        await gm.dblclick('.cm-fb-player'); await gm.wait_for_timeout(1200)
        print('gm vê:', await gm.evaluate(V('NOME')), await gm.evaluate(V('PAPEL')), 'barra:', await gm.evaluate("!document.getElementById('cm-remota').hidden"), 'semficha?', await gm.evaluate("document.body.classList.contains('cm-semficha')"))
        await gm.fill(f'[data-f="{campo}"]', '42'); await gm.fill('[data-f="PAPEL"]', 'Solo'); await gm.wait_for_timeout(2500)
        print('p1 recebeu:', await p1.evaluate(V(campo)), await p1.evaluate(V('PAPEL')), 'toast:', await p1.evaluate("[...document.querySelectorAll('.cm-toast')].map(t=>t.textContent).join(' | ')"))
        print('p1 salvo local:', await p1.evaluate(f"JSON.parse(localStorage.getItem('cpr-ficha-v1'))['{campo}']"))
        print('gm local intacto:', await gm.evaluate(f"(JSON.parse(localStorage.getItem('cpr-ficha-v1'))||{{}})['{campo}']"))
        await p1.fill('[data-f="NOME"]', 'Kira Volt'); await p1.wait_for_timeout(3000)
        print('gm recebeu do p1:', await gm.evaluate(V('NOME')))
        await gm.screenshot(path='tests/saida/ferr_gm.png')
        await gm.click('#cm-remota button:has-text("Fichas")'); await gm.wait_for_timeout(800)
        await gm.evaluate("document.querySelector('.cm-bar .cm-app') && 0")
        print('gm de volta: comunidade aberta', await gm.evaluate("document.body.classList.contains('comu-on')"), 'campos limpos', repr(await gm.evaluate(V('NOME'))))
        await gm.evaluate("showPage(1)"); await gm.wait_for_timeout(600)
        print('gm sem ficha:', await gm.evaluate("document.body.classList.contains('cm-semficha')"))
        await gm.evaluate("showPage(0)"); await gm.wait_for_timeout(600)
        await gm.screenshot(path='tests/saida/ferr_semficha.png')
        # no lugar do aviso, o mestre escolhe ali mesmo: jogadores e, separado, NPCs e monstros
        ESC = "(()=>{const e=document.getElementById('cm-escolha-ficha');return e&&!e.hidden?[...e.querySelectorAll('.cm-sf-parte')].map(p=>p.innerText.replace(/\\s+/g,' ')):null})()"
        esc = await gm.evaluate(ESC)
        print('escolha do mestre:', esc)
        if not esc or len(esc) != 2 or 'Kira Volt' not in esc[0]: print('FALHOU: a escolha de fichas do mestre não mostra o jogador')
        await gm.click('#cm-escolha-ficha .cm-sf-player'); await gm.wait_for_timeout(1000)
        aberta = await gm.evaluate("[document.body.classList.contains('cm-remota'), document.getElementById('cm-escolha-ficha').hidden]")
        print('abriu pela escolha:', aberta, await gm.evaluate(V('NOME')))
        if aberta != [True, True] or await gm.evaluate(V('NOME')) != 'Kira Volt': print('FALHOU: escolher o jogador não abriu a ficha dele')
        await gm.click('#cm-remota button:has-text("Fichas")'); await gm.wait_for_timeout(700)
        await gm.evaluate("showPage(2)"); await gm.wait_for_timeout(500)
        print('escolha na página 3 também:', await gm.evaluate("!document.getElementById('cm-escolha-ficha').hidden"))
        await gm.evaluate("showPage(3)"); await gm.wait_for_timeout(500)
        if not await gm.evaluate("document.getElementById('cm-escolha-ficha').hidden"): print('FALHOU: a escolha aparece nas Anotações')
        # NPC e monstro
        await gm.evaluate("__comuAbrir('ferramentas')"); await gm.wait_for_timeout(600)
        await gm.locator('.cm-fb-novo').nth(0).click(); await gm.wait_for_timeout(1200)
        print('npc nova aberta:', await gm.evaluate("[document.body.classList.contains('cm-remota'), document.querySelector('.cm-ml-tit small').textContent]"), repr(await gm.evaluate(V('NOME'))))
        await gm.fill('[data-f="NOME"]', 'Kira Volt'); await gm.fill('[data-f="PAPEL"]', 'Informante'); await gm.wait_for_timeout(1500)
        await gm.locator('.cm-fb-novo').nth(1).evaluate("e=>0")
        await gm.click('#cm-remota button:has-text("Fichas")'); await gm.wait_for_timeout(700)
        await gm.locator('.cm-fb-novo').nth(1).click(); await gm.wait_for_timeout(1200)
        await gm.fill('[data-f="NOME"]', 'Ciberpsicopata'); await gm.fill('[data-f="PONTOS DE VIDA"]', '55'); await gm.wait_for_timeout(1500)
        print('trocar no select:', await gm.evaluate("[...document.querySelectorAll('#cm-remota .cm-ml-item')].map(o=>o.parentElement.label+':'+o.textContent)"))
        await gm.click('#cm-remota button:has-text("Fichas")'); await gm.wait_for_timeout(700)
        print('blocos:', await gm.evaluate("[...document.querySelectorAll('.cm-fb:not(.cm-fb-novo)')].map(b=>b.innerText.split(String.fromCharCode(10)).filter(Boolean).join(' | '))"))
        await gm.screenshot(path='tests/saida/ferr_blocos.png', full_page=True)
        await gm.set_viewport_size({'width':390,'height':844}); await gm.wait_for_timeout(600)
        await gm.screenshot(path='tests/saida/ferr_blocos_cel.png')
        await gm.set_viewport_size({'width':1400,'height':900}); await gm.wait_for_timeout(300)
        # reabre a NPC e confere que guardou
        await gm.locator('.cm-fb-npc').first.dblclick(); await gm.wait_for_timeout(1000)
        print('npc reaberta:', await gm.evaluate(V('NOME')), await gm.evaluate(V('PAPEL')))
        await gm.click('#cm-remota button:has-text("Fichas")'); await gm.wait_for_timeout(600)
        print('p1 lê ficha de NPC do mestre:', await p1.evaluate("""(async()=>{const db=await claude.use('db');const k=Object.keys(__FAKE.store).find(k=>/fichasMestre/.test(k));try{await db.doc(k).get();return 'LEU'}catch(e){return e.code}})()"""))
        gm.on('dialog', lambda d: None)
        await gm.locator('.cm-fb-monstro .cm-fb-x').first.click(); await gm.wait_for_timeout(400)
        print('confirm:', await gm.evaluate("[...document.querySelectorAll('.cfm, [class*=cfm], dialog')].map(e=>e.className+':'+e.innerText.slice(0,80))"))
        await gm.click('.cfm .ok'); await gm.wait_for_timeout(1500)
        print('depois de apagar monstro:', await gm.evaluate("document.querySelectorAll('.cm-fb-monstro').length"))
        await gm.evaluate("showPage(0)"); await gm.wait_for_timeout(600)
        esc = await gm.evaluate(ESC)
        print('escolha com a NPC:', esc)
        if not esc or 'Kira Volt' not in esc[1] or 'NPC' not in esc[1]: print('FALHOU: a NPC não aparece na parte de NPCs e monstros')
        await gm.screenshot(path='tests/saida/ferr_escolha.png')
        await gm.set_viewport_size({'width':390,'height':844}); await gm.wait_for_timeout(500)
        await gm.screenshot(path='tests/saida/ferr_escolha_cel.png')
        await gm.set_viewport_size({'width':1400,'height':900}); await gm.wait_for_timeout(300)
        # intruso tenta ler/forjar
        x = await nova('x')
        print('intruso lê ficha:', await x.evaluate("""(async()=>{const db=await claude.use('db');const k=Object.keys(__FAKE.store).find(k=>/fichas\\/p1$/.test(k));try{await db.doc(k).get();return 'LEU'}catch(e){return e.code}})()"""))
        print('p1 escreve ficha de outro:', await p1.evaluate("""(async()=>{const db=await claude.use('db');const k=Object.keys(__FAKE.store).find(k=>/fichas\\/p1$/.test(k)).replace('/p1','/p2');try{await db.doc(k).set({dados:{},por:'p1'});return 'GRAVOU'}catch(e){return e.code}})()"""))
        print('neg', await neg(gm), await neg(p1))
        print('errors', errs)
        await b.close()
asyncio.run(main())
