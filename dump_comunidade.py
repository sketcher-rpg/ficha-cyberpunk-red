"""Dump das regras nas telas da Comunidade (mesmo roteiro do tests/prints_comunidade.py)."""
import asyncio, os, sys
SITE = os.environ['SKETCHER_SITE']
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(SITE, 'tests'))
from dump_comum import dump
sys.argv = ['x', 'ok']
from apoio import handler, lancar, async_playwright, IR_FICHA  # noqa: E402
UA_CEL = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
TELAS = [('celular', {'width': 393, 'height': 852}, True), ('pc', {'width': 1300, 'height': 850}, False)]

async def rodada(b, nome, tela, cel, escuro):
    sufixo = nome + ('-escuro' if escuro else '')
    ctx = await b.new_context(viewport=tela, is_mobile=cel, has_touch=cel, user_agent=UA_CEL if cel else None)
    await ctx.route('**/*', handler)
    await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%s')}catch(e){}" % ('1' if escuro else '0'))
    async def nova(u):
        pg = await ctx.new_page(); await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_timeout(1800); return pg
    async def foto(pg, n):
        await pg.wait_for_timeout(1200); await dump(pg, f'comu-{n}-{sufixo}')
    p1 = await nova('p1'); await foto(p1, '1-entrada-primeira-vez')
    gm = await nova('gm')
    await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(500)
    await gm.click('button:has-text("Nova sessão")')
    await foto(gm, '1b-nova-sessao')
    await gm.fill('label:has-text("Nome da campanha") input', 'Noites de Cromo')
    await gm.select_option('label:has-text("Entrada") select', 'automatica')
    await gm.check('label:has-text("cidade de exemplo") input')
    await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
    await foto(gm, '1c-sessao-criada')
    code = await gm.evaluate("(document.querySelector('.cm-codigo.grande span')||{}).textContent")
    await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1500)
    await p1.bring_to_front()
    await p1.click('.sk-escolha.player'); await p1.wait_for_timeout(500)
    await foto(p1, '2-player-codigo')
    await p1.fill('.cm-in-codigo', code)
    await p1.click('#comu button:has-text("Buscar sessão")'); await p1.wait_for_timeout(600)
    await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
    await p1.evaluate("__comuEstado.db.doc('perfis/p1').set({ apelido: 'Ana', ts: 1 })")
    await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(900)
    await p1.fill('[data-f="NOME"]', 'Kira Volt'); await p1.fill('[data-f="PAPEL"]', 'Netrunner'); await p1.wait_for_timeout(3000)
    await foto(p1, '6b-player-ficha')
    await p1.evaluate("__comuAbrir('chat')"); await p1.wait_for_timeout(900)
    await foto(p1, '6-sala-player')
    await gm.bring_to_front(); await gm.wait_for_timeout(1500)
    await foto(gm, '4-sala-mestre')
    for sec in ('historia', 'npcs', 'chat', 'missoes', 'perfil', 'combate', 'geradores', 'netrun', 'ferramentas'):
        try:
            await gm.evaluate(f"__comuAbrir('{sec}')"); await gm.wait_for_timeout(700); await foto(gm, f'5-sala-{sec}')
        except Exception as e: print('aba', sec, e)
    ABRIR = "(sel)=>{const b=[...document.querySelectorAll(sel)].find(x=>x.offsetParent!==null);if(b)b.click();return !!b}"
    for onde in ('#comu', '.toolbar'):
        if onde == '.toolbar':
            await gm.evaluate(IR_FICHA); await gm.wait_for_timeout(1200)
            await foto(gm, '3-escolha-ficha')
        for o in ('conta', 'sino'):
            ok = await gm.evaluate(ABRIR, f'{onde} .cm-{o}')
            await gm.wait_for_timeout(900)
            if ok: await foto(gm, f'7-{o}-aberto-{onde.strip(".#")}')
            await gm.keyboard.press('Escape'); await gm.evaluate("document.body.click()"); await gm.wait_for_timeout(400)
    await gm.evaluate("localStorage.removeItem('cpr-com-papel');localStorage.removeItem('cpr-com-sala')")
    g2 = await nova('gm'); await foto(g2, '0-entrada-continuar')
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        for nome, tela, cel in TELAS:
            for escuro in (False, True):
                try: await rodada(b, nome, tela, cel, escuro)
                except Exception as e: print('FALHOU', nome, escuro, e, flush=True)
        await b.close()
asyncio.run(main())
