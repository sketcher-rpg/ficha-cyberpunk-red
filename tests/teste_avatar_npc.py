"""NPCs mostram o próprio retrato/iniciais — e não a foto de quem está logado.

Regressão: a Comunidade tinha duas funções `avatar` no mesmo escopo e a da conta substituía a dos NPCs.
"""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
        await ctx.route('**/*', handler)
        errs = []
        gm = await ctx.new_page()
        gm.on('pageerror', lambda e: errs.append(str(e)))
        await gm.goto('https://ficha.test/index.html#u=gm&login=1'); await gm.wait_for_timeout(1500)
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(1200)
        await gm.click('button:has-text("Nova sessão")'); await gm.fill('label:has-text("Nome da campanha") input', 'Teste de retratos')
        await gm.check('label:has-text("cidade de exemplo") input')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        await gm.locator('#comu button').filter(has_text='sala').first.click(); await gm.wait_for_timeout(1500)
        await gm.evaluate("__comuAbrir('npcs')"); await gm.wait_for_timeout(500)
        npcs = await gm.evaluate("""[...document.querySelectorAll('#comu .cm-ficha')].map(f => {
            const r = f.querySelector('.cm-retrato');
            const nome = (f.querySelector('.cm-nome') || f).textContent.trim();
            return { nome, retrato: !!r, ini: r ? r.textContent.trim() : null, contaNoLugar: !!f.querySelector('.cm-av-g') };
        })""")
        print('npcs:', npcs)
        if not npcs:
            print('FALHOU: nenhum NPC na cidade de exemplo')
        for n in npcs:
            if not n['retrato'] or n['contaNoLugar']:
                print(f"FALHOU: NPC {n['nome']!r} sem retrato próprio (mostrando o avatar da conta)")
        await gm.screenshot(path='tests/saida/avatar_npc.png')

        # Novo NPC: já vem com um boneco, dá pra trocar, e o documento guarda só o nome dele
        def checar(ok, msg):
            print(('ok   ' if ok else 'FALHOU: ') + msg)
        docs = "(nome)=>Object.entries(__FAKE.store).filter(([k,v])=>k.includes('/npcs/')&&v.nome===nome).map(([,v])=>[v.boneco||'',v.img||''])[0]"
        qual = "(s)=>{const i=document.querySelector(s);return i&&i.src?(BONECOS.find(b=>bonecoUrl(b.id)===i.src)||{id:'foto'}).id:''}"
        cartao = "(nome)=>{const f=[...document.querySelectorAll('#comu .cm-ficha')].find(x=>x.textContent.includes(nome)),i=f&&f.querySelector('.cm-retrato img');return i?(BONECOS.find(b=>bonecoUrl(b.id)===i.src)||{id:'foto'}).id:f?f.querySelector('.cm-retrato').textContent:null}"
        await gm.click('button:has-text("Novo NPC")'); await gm.wait_for_timeout(400)
        previa = 'img[width="90"]'
        um = await gm.evaluate(qual, previa)
        await gm.click('.cm-boneco-trocar'); await gm.wait_for_timeout(200)
        dois = await gm.evaluate(qual, previa)
        checar(um not in ('', 'foto') and dois not in ('', 'foto', um), f'Novo NPC vem com um boneco e o botão troca: {um} -> {dois}')
        await gm.fill('label:has-text("Nome") input.cm-in', 'Zeca Fio'); await gm.locator('button:has-text("Salvar")').last.click(); await gm.wait_for_timeout(900)
        checar(await gm.evaluate(docs, 'Zeca Fio') == [dois, ''] and await gm.evaluate(cartao, 'Zeca Fio') == dois, f'o NPC guarda só o nome do boneco e aparece com ele na lista: {await gm.evaluate(docs, "Zeca Fio")}')
        await gm.locator('#comu .cm-ficha', has_text='Zeca Fio').click(); await gm.wait_for_timeout(500)
        checar(await gm.evaluate(qual, '#comu .cm-npc-big img') == dois, 'a página do NPC mostra o boneco')
        # editar sem mexer no retrato mantém; a foto passa na frente e, tirando ela, o boneco volta
        await gm.locator('#comu button', has_text='Editar').first.click(); await gm.wait_for_timeout(400)
        checar(await gm.evaluate(qual, previa) == dois, 'Editar abre com o boneco dele')
        await gm.locator('button:has-text("Salvar")').last.click(); await gm.wait_for_timeout(700)
        checar(await gm.evaluate(docs, 'Zeca Fio') == [dois, ''], 'salvar a edição não muda o boneco')
        await gm.set_input_files('.cm-foto-box input[type=file]', os.path.join(ROOT, 'favicon-32.png')); await gm.wait_for_timeout(1500)
        d = await gm.evaluate(docs, 'Zeca Fio')
        checar(bool(d[1]) and await gm.evaluate(qual, '#comu .cm-npc-big img') == 'foto', f'com foto, vale a foto: {d}')
        # NPC de antes, sem foto nem boneco: continua com as iniciais até o mestre pôr um
        await gm.evaluate("(async()=>{const db=await claude.use('db'),k=Object.keys(__FAKE.store).find(k=>k.includes('/npcs/'));await db.doc(k.replace(/[^/]+$/,'velha')).set({nome:'Velha Guarda',papel:'',personalidade:'',bio:'',local:null,img:null,oculto:false,autor:'gm',ts:1})})()"); await gm.wait_for_timeout(900)
        await gm.evaluate("__comuEstado.npcAberto=null;__comuAbrir('npcs')"); await gm.wait_for_timeout(500)
        checar(await gm.evaluate(cartao, 'Velha Guarda') == 'VG', f'NPC antigo sem foto não muda sozinho: {await gm.evaluate(cartao, "Velha Guarda")}')
        await gm.locator('#comu .cm-ficha', has_text='Velha Guarda').click(); await gm.wait_for_timeout(500)
        await gm.locator('#comu button', has_text='Editar').first.click(); await gm.wait_for_timeout(400)
        await gm.click('.cm-boneco-trocar'); await gm.wait_for_timeout(200)
        tres = await gm.evaluate(qual, previa)
        await gm.locator('button:has-text("Salvar")').last.click(); await gm.wait_for_timeout(700)
        checar(tres not in ('', 'foto') and await gm.evaluate(docs, 'Velha Guarda') == [tres, ''], f'o mestre põe um boneco no NPC antigo pelo Editar: {tres}')
        # ficha nova de NPC (Fichas › Nova ficha de NPC) também já vem com um
        await gm.click('.cm-interruptor'); await gm.wait_for_timeout(500)
        await gm.click('.cm-tab[data-ferr="fichas"]'); await gm.wait_for_timeout(700)
        await gm.locator('.cm-fb-novo').first.click(); await gm.wait_for_timeout(1500)
        fichas = await gm.evaluate("Object.entries(__FAKE.store).filter(([k])=>k.includes('/fichasMestre/')).map(([,v])=>[BONECOS.some(b=>b.id===v.dados.__boneco),!!v.dados.__img])")
        checar(fichas.count([True, False]) == 1 and len(fichas) > 1 and await gm.evaluate(qual, '#portrait-img') not in ('', 'foto'), f'ficha nova de NPC já vem com um boneco, e as do exemplo ficam como estavam: {fichas}')
        print('errors', errs)
        await b.close()

asyncio.run(main())
