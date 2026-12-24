"""Criação rápida: as etapas não somem. Com o armazenamento cheio, a criação pronta volta a cada abertura e fica guardada
quando couber; quem já tinha perdido recebe de novo (quem apagou tudo de propósito, não); um arquivo que não é de
criação não esvazia nada; só com etapa em branco, dá pra trazer a criação pronta sem perder a própria; mandar pra mesa
uma criação encolhida avisa quais etapas somem; as respostas sobrevivem ao recarregar; fechar com o Esc ou o voltar
deixa o "Voltar pra criação"; e o player não vê "null" embaixo dos passos."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

FALHAS = []
PRONTA = ['Papel', 'Lifepath', 'Estilo de Vida', 'Pronto']
CHAVE = 'sk-cpr-criacao-tabelas'


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHOU') + ' ' + msg)
    if not ok:
        FALHAS.append(msg)


PASSOS = "[...document.querySelectorAll('.sk-cria-passos:not([hidden]) li:not(.sk-cria-passo-mais) span')].map(s=>s.textContent)"
# enche o armazenamento e deixa livre só um restinho (cabem as marcas pequenas, a criação não)
ENCHER = """(()=>{let n=0,t=1<<20;while(t>=64){try{localStorage.setItem('cheio-'+n,'x'.repeat(t));n++}catch{t>>=1}}
  localStorage.removeItem('cheio-0');let u=(1<<20)-8000;while(u>64){try{localStorage.setItem('cheio-0','x'.repeat(u));break}catch{u-=1000}}
  try{localStorage.setItem('prova','x'.repeat(30000));localStorage.removeItem('prova');return false}catch{}
  localStorage.setItem('prova','5');localStorage.removeItem('prova');return true})()"""
ESVAZIAR = "Object.keys(localStorage).filter(k=>k.startsWith('cheio-')).forEach(k=>localStorage.removeItem(k))"


async def main():
    erros = []
    async with async_playwright() as p:
        b = await lancar(p)

        async def aparelho():
            ctx = await b.new_context(viewport={'width': 1300, 'height': 860}, reduced_motion='reduce')
            await ctx.route('**/*', handler)
            return ctx

        async def nova(ctx, fim='#solo=1'):
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: erros.append(str(e)))
            await pg.goto('https://ficha.test/index.html' + fim); await pg.wait_for_timeout(1200)
            return pg

        async def abrir(pg):
            # a Comunidade aberta esconde o que está por baixo: vai pra ficha primeiro, como a pessoa faz
            if await pg.evaluate("(()=>{const c=document.getElementById('comu');return !!c&&c.getClientRects().length>0})()"):
                await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
            await pg.evaluate('__criacaoRapida.abrir()'); await pg.wait_for_timeout(300)

        async def recarregar(pg):
            await pg.reload(); await pg.wait_for_timeout(1200)

        # ---------- armazenamento cheio ----------
        ctx = await aparelho(); pg = await nova(ctx)
        checar(await pg.evaluate(ENCHER), 'preparo: armazenamento cheio, só cabem as marcas')
        await abrir(pg)
        checar(await pg.evaluate(PASSOS) == PRONTA, f'cheio, primeira abertura: {await pg.evaluate(PASSOS)}')
        await recarregar(pg); await abrir(pg)
        checar(await pg.evaluate(PASSOS) == PRONTA, f'cheio, depois de recarregar as etapas continuam: {await pg.evaluate(PASSOS)}')
        await pg.evaluate(ESVAZIAR); await recarregar(pg); await abrir(pg)
        g = await pg.evaluate(f"(JSON.parse(localStorage.getItem('{CHAVE}')||'null')||{{etapas:[]}}).etapas.length")
        checar(await pg.evaluate(PASSOS) == PRONTA and g > 20, f'com espaço de novo, a criação fica guardada ({g} etapas)')
        await ctx.close()

        # mudança que não coube: avisa
        ctx = await aparelho(); pg = await nova(ctx); await abrir(pg)
        await pg.evaluate(ENCHER)
        await pg.evaluate("__criacaoDados.editar(c=>{c.etapas[0].texto='y'.repeat(20000)})"); await pg.evaluate('__criacaoRapida.pintar()'); await pg.wait_for_timeout(200)
        av = await pg.evaluate("(()=>{const a=document.querySelector('.sk-cria-aviso');return a&&!a.hidden?a.textContent:''})()")
        checar('não coube' in av.lower(), f'mudança que não coube no aparelho avisa: {av}')
        await ctx.close()

        # ---------- quem já perdeu ----------
        ctx = await aparelho(); pg = await nova(ctx)
        await pg.evaluate(f"localStorage.removeItem('{CHAVE}');localStorage.setItem('{CHAVE}-modelo','5')")
        await recarregar(pg); await abrir(pg)
        checar(await pg.evaluate(PASSOS) == PRONTA, f'quem perdeu com o navegador cheio recebe de novo: {await pg.evaluate(PASSOS)}')
        # apagou tudo de propósito: continua vazia, com o botão pra trazer
        await pg.evaluate("__criacaoDados.trocar({v:2,etapas:[]})"); await recarregar(pg); await abrir(pg)
        checar(await txt(pg, '.sk-cria-corpo h3') == 'Criação vazia', 'quem apagou tudo de propósito continua vazia')
        # só uma etapa em branco (o print do player): traz a pronta e guarda a etapa dele
        await pg.evaluate("__criacaoDados.trocar({v:2,etapas:[{id:'minha',nome:'Nova etapa',blocos:[]}]})"); await recarregar(pg); await abrir(pg)
        antes = await pg.evaluate(PASSOS)
        tem = await pg.evaluate("(()=>{const b=[...document.querySelectorAll('.sk-cria-corpo button')].find(x=>x.textContent.includes('Trazer a criação pronta'));if(b)b.click();return !!b})()")
        await pg.wait_for_timeout(300)
        depois = await pg.evaluate(PASSOS)
        checar(antes == ['Nova etapa', 'Pronto'] and tem and depois == PRONTA[:3] + ['Nova etapa', 'Pronto'], f'só com etapa em branco, um toque traz a pronta e a própria fica: {antes} → {depois}')
        g = await pg.evaluate(f"JSON.parse(localStorage.getItem('{CHAVE}')).etapas.map(e=>e.id)")
        checar(len(g) > 20 and g[-1] == 'minha', 'e fica guardada')
        # etapa apagada volta no lugar dela e o que foi mexido fica
        r = await pg.evaluate("""(()=>{const D=__criacaoDados;if(!D.repor)return null;const c=D.local();c.etapas[0].nome='Meu Papel';c.etapas.splice(1,1);D.mudou();D.repor();return D.local().etapas.slice(0,2).map(e=>e.nome)})()""")
        checar(r == ['Meu Papel', 'Lifepath'], f'trazer de volta não mexe no que a pessoa mudou: {r}')

        # ---------- arquivo errado ----------
        await pg.evaluate("document.querySelector('.sk-cria-passo-mais button').click()"); await pg.wait_for_timeout(300)
        n0 = await pg.evaluate('__criacaoDados.local().etapas.length')
        for nome, corpo in (('ficha.json', '{"app":"cpr-ficha","versao":1,"ficha":{"NOME":"Kira"}}'), ('vazia.json', '{"v":2,"etapas":[]}')):
            await pg.set_input_files('.sk-cria-corpo input[type=file]', {'name': nome, 'mimeType': 'application/json', 'buffer': corpo.encode()}); await pg.wait_for_timeout(400)
            if await pg.query_selector('.cfm .ok'):
                await pg.click('.cfm .ok'); await pg.wait_for_timeout(400)
            n = await pg.evaluate('__criacaoDados.local().etapas.length')
            checar(n == n0, f'abrir {nome} no lugar de uma criação não apaga nada: {n0} → {n}')
        await ctx.close()

        # ---------- as respostas ----------
        ctx = await aparelho(); pg = await nova(ctx); await abrir(pg)
        await pg.fill('.sk-cria-corpo [aria-label="Nome do personagem"]', 'Kira Volt')
        await pg.evaluate('''document.querySelector('.sk-cria-opc[aria-label="Solo"]').click()'''); await pg.wait_for_timeout(200)
        await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(400)
        await recarregar(pg); await abrir(pg)
        e = await pg.evaluate("[__criacaoRapida.estado().passo,Object.values(__criacaoRapida.estado().ex)]")
        checar(e[0] == 1 and 'Solo' in e[1] and 'Kira Volt' in e[1], f'recarregar não perde as respostas nem o passo: {e}')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        v = await pg.evaluate("[document.getElementById('sk-cria').hidden,document.querySelector('.sk-cria-volta').hidden]")
        checar(v == [True, False], f'fechou pelo Esc no meio: fica o "Voltar pra criação": {v}')
        await pg.click('.sk-cria-volta'); await pg.wait_for_timeout(300)
        checar(await pg.evaluate('__criacaoRapida.estado().passo') == 1, 'e ele volta no mesmo passo')
        await pg.click('.sk-cria-x'); await pg.wait_for_timeout(200)
        checar(await pg.evaluate("document.querySelector('.sk-cria-volta').hidden"), 'no ✕ fecha de vez')
        await ctx.close()

        # ---------- a mesa ----------
        ctx = await aparelho(); gm = await nova(ctx, '#u=gm&login=1')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa')
        await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(2500)
        p1 = await nova(ctx, '#u=p1&login=1')
        await p1.click('.sk-escolha.player'); await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(500); await abrir(p1)
        origem = await p1.evaluate('__criacaoDados.origem()')
        solto = await p1.evaluate("[...document.querySelector('.sk-cria-passos').childNodes].filter(n=>n.nodeType===3).map(n=>n.data)")
        checar(origem == 'mesa' and solto == [], f'o player da mesa não vê "null" embaixo dos passos: {origem} {solto}')
        # o mestre com a criação encolhida: Mandar pra mesa avisa, e cancelar não muda nada
        await gm.evaluate(IR_FICHA); await gm.wait_for_timeout(400)
        await gm.evaluate("__criacaoDados.trocar({v:2,etapas:[{id:'n',nome:'Nova etapa',blocos:[{tipo:'livre',id:'x',nome:'Apelido',campo:'NOME'}]}]})")
        await abrir(gm); await gm.evaluate("document.querySelector('.sk-cria-passo-mais button').click()"); await gm.wait_for_timeout(300)
        await gm.click('.sk-cria-ed-mesa button:has-text("Mandar pra mesa")'); await gm.wait_for_timeout(600)
        aviso = await gm.evaluate("document.querySelector('.cfm p')?.textContent||''")
        checar('Lifepath' in aviso, f'mandar uma criação encolhida avisa o que some: {aviso}')
        if aviso:
            await gm.click('.cfm .no'); await gm.wait_for_timeout(600)
        await p1.evaluate("window.dispatchEvent(new Event('sk-criacao-mesa'))"); await p1.wait_for_timeout(600)
        checar(await p1.evaluate(PASSOS) == PRONTA, f'e os players continuam com as etapas: {await p1.evaluate(PASSOS)}')
        # etapa com um texto em branco não conta como criação: os players não ficam na tela vazia
        await gm.evaluate("__criacaoDados.trocar({v:2,etapas:[]})")  # senão o mestre manda a dele sozinho
        await gm.evaluate("(j)=>window.__cmCriacao.salvar({dados:j})", '{"v":2,"etapas":[{"id":"n","nome":"Nova etapa","blocos":[{"tipo":"texto","id":"t","txt":""}]}]}'); await gm.wait_for_timeout(1000)
        await p1.evaluate("window.dispatchEvent(new Event('sk-criacao-mesa'))"); await p1.wait_for_timeout(500)
        checar(await p1.evaluate(PASSOS) == PRONTA, f'mesa só com um texto em branco: o player usa a dele: {await p1.evaluate(PASSOS)}')

        checar(not erros, f'sem erro de página: {len(erros)} {erros[:3] or ""}')
        await b.close()
    print('\ntudo certo' if not FALHAS else f'\n{len(FALHAS)} falha(s)')
    sys.exit(1 if FALHAS else 0)


asyncio.run(main())
