"""TEMPORÁRIO: prints em tela inteira do aviso de ataque, do lado do mestre e da Arquitetura NET."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa
DEST, FASE, NOME = sys.argv[1:4]
import apoio; apoio.CFG = 'ok'
os.makedirs(DEST, exist_ok=True)
FICHA = {'NOME': 'Nitriz M', 'PONTOS DE VIDA': '34', 'PONTOS DE VIDA 1': '40', 'ARMADURA 1': 'Armadura Corporal Blindagem Leve', 'PB 1': '11', 'ARMADURA 2': 'Capacete', 'PB 2': '7'}
NAO = 'Contestar' if FASE == 'antes' else 'Não aceitar'
ARQ = """{id:'arqT1',nome:'Torre Arasaka',local:'20º andar',principal:[
  {id:'a1',tipo:'senha',nome:'Senha da portaria',dv:6,rez:null,txt:'',pag:null},
  {id:'a2',tipo:'demonio',nome:'',dv:null,rez:15,txt:'',pag:null},
  {id:'a3',tipo:'arquivo',nome:'Folha de pagamento',dv:8,rez:null,txt:'',pag:null}],
  ramos:[{id:'r1',de:'a2',andares:[{id:'b1',tipo:'no',nome:'Torreta',dv:8,rez:null,txt:'',pag:null}]}],ligacoes:[]}"""


async def main():
    cel = NOME == 'celular'
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 393, 'height': 852} if cel else {'width': 1400, 'height': 900}, is_mobile=cel, has_touch=cel, device_scale_factor=2 if cel else 1)
        await ctx.route('**/*', handler)

        async def nova(u):
            pg = await ctx.new_page(); await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_timeout(1500); return pg

        async def foto(pg, n):
            await pg.bring_to_front(); await pg.wait_for_timeout(900)
            await pg.screenshot(path=os.path.join(DEST, f'{NOME}-{n}-{FASE}.png'))
        gm = await nova('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Noites'); await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2000)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator('#comu button').filter(has_text='sala').first.click(); await gm.wait_for_timeout(1200)
        p1 = await nova('p1'); await p1.click('.sk-escolha.player'); await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(800)
        await p1.evaluate("(d)=>{window.__fichaAplicar({...window.__fichaLocal(),...d},Object.keys(d)); if(typeof save==='function')save()}", FICHA)
        await p1.wait_for_timeout(3000)
        await gm.bring_to_front()
        await gm.evaluate("__comuEstado.ferrVer='combate'; __comuAbrir('ferramentas')"); await gm.wait_for_timeout(900)
        await gm.click('.cm-cb-acoes button:has-text("Atacar")'); await gm.wait_for_timeout(400)
        await gm.locator('.cm-mira-alvo').first.click(); await gm.wait_for_timeout(400)
        await gm.fill('.cm-modal .cm-dano-in', '13'); await gm.evaluate("document.activeElement.blur()")
        await gm.mouse.move(2, 2)
        await gm.evaluate("document.querySelector('.cm-modal-corpo').scrollTop=99999"); await foto(gm, '2-mestre-janela-dano')
        await gm.click('.cm-modal button:has-text("Atacar")'); await gm.wait_for_timeout(1200)
        await p1.mouse.move(2, 2); await foto(p1, '1-player-aviso')
        await p1.click(f'.cm-modal-ataque button:has-text("{NAO}")'); await foto(p1, '1b-player-depois-de-escolher')
        await foto(gm, '3-mestre-decidir')
        await gm.click('.cm-modal-fixo button:has-text("Depois")'); await gm.wait_for_timeout(400)
        await foto(gm, '4-mestre-combate')
        # Arquitetura NET no editor, com o andar do tipo aberto
        await gm.evaluate(f"localStorage.setItem(chaveLocal('net-arquiteturas'), JSON.stringify([{ARQ}]))")
        await gm.click('.cm-tab[data-ferr="netrun"]'); await gm.wait_for_timeout(700)
        await gm.locator('#comu button:text-is("Editar"), #comu button:has-text("Editar")').first.click(); await gm.wait_for_timeout(700)
        await gm.locator('.cm-net-andar.t-demonio').first.click(); await gm.wait_for_timeout(500)
        if cel: await gm.evaluate("document.querySelector('.cm-net-painel').scrollIntoView({block:'start'})")
        await foto(gm, '5-arquitetura-net')
        await b.close()
asyncio_run = __import__('asyncio').run
asyncio_run(main())
