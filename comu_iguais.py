"""Comunidade: o mesmo roteiro do tests/prints_comunidade.py (mais os painéis da conta e do sino abertos e um aviso),
nos dois sites; compara os estilos calculados de cada elemento e guarda os prints da tela inteira.

    python3 comu_iguais.py ANTES DEPOIS SAIDA PARTE     (PARTE: pc | celular | pc-escuro | celular-escuro)
"""
import asyncio, json, os, sys
from estilos_iguais import DUMP, PROPS, FAKE, handler_para, diferencas, ANTES, DEPOIS, SAIDA, async_playwright
PARTE = sys.argv[4]
CEL = PARTE.startswith('celular'); ESC = PARTE.endswith('escuro')
TELA = {'width': 393, 'height': 852} if CEL else {'width': 1300, 'height': 850}
UA_CEL = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
SEM_SCOPE = os.environ.get('SEM_SCOPE') == '1'
IR_FICHA = ("(()=>{document.querySelector('#comu .cm-app').click();"
            "const i=Math.max(0,[...document.querySelectorAll('.sheet')].findIndex((s)=>s.classList.contains('active')));"
            "document.querySelectorAll('#menu .tab')[i].click()})()")
ABRIR = "(sel)=>{const b=[...document.querySelectorAll(sel)].find(x=>x.offsetParent!==null);if(b)b.click();return !!b}"
import re
TERMOS = re.search(r"TERMOS_VERSAO = '([^']+)'", open(os.path.join(DEPOIS, 'src/scripts/nucleo/termos.js'), encoding='utf-8').read()).group(1)

async def roteiro(b, root, fotos):
    ctx = await b.new_context(viewport=TELA, is_mobile=CEL, has_touch=CEL, user_agent=UA_CEL if CEL else None, service_workers='block')
    await ctx.route('**/*', handler_para(root))
    ini = "try{localStorage.setItem('cpr-escuro','%s');if(!localStorage.getItem('sk-termos'))localStorage.setItem('sk-termos',JSON.stringify({v:%r,ts:1}));if(!localStorage.getItem('sk-sistema'))localStorage.setItem('sk-sistema','cpr');sessionStorage.setItem('sk-pular-rpg','1');if(/login=1/.test(location.hash))sessionStorage.setItem('sk-fb','1');" % ('1' if ESC else '0', TERMOS)
    if SEM_SCOPE and root == DEPOIS: ini += "localStorage.setItem('sk-sem-scope','1');"
    await ctx.add_init_script(ini + "}catch(e){}")
    out = {}
    async def nova(u):
        pg = await ctx.new_page(); await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_timeout(1800); return pg
    async def foto(pg, n):
        await pg.wait_for_timeout(1200)
        await pg.evaluate("(()=>{document.querySelectorAll('.cm-toast').forEach(t=>t.style.animation='none')})()")
        out[n] = await pg.evaluate(DUMP, PROPS)
        if fotos: await pg.screenshot(path=os.path.join(SAIDA, f'comu-{n}-{PARTE}-{fotos}.png'))
    p1 = await nova('p1'); await foto(p1, '1-entrada-primeira-vez')
    gm = await nova('gm')
    await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(500)
    await gm.click('button:has-text("Nova sessão")'); await foto(gm, '1b-nova-sessao')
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
    await p1.evaluate("__comuAbrir('chat')"); await p1.wait_for_timeout(900)
    await foto(p1, '6-sala-player')
    await gm.bring_to_front(); await gm.wait_for_timeout(1500)
    await foto(gm, '4-sala-mestre')
    for sec in ('historia', 'npcs', 'chat', 'missoes', 'perfil'):
        await gm.evaluate(f"__comuAbrir('{sec}')"); await gm.wait_for_timeout(700); await foto(gm, f'5-sala-{sec}')
    for onde in ('#comu', '.toolbar'):
        if onde == '.toolbar':
            await gm.evaluate(IR_FICHA); await gm.wait_for_timeout(1200); await foto(gm, '3-escolha-ficha')
        for o in ('conta', 'sino'):
            if await gm.evaluate(ABRIR, f'{onde} .cm-{o}'):
                await gm.wait_for_timeout(1500); await foto(gm, f'7-{o}-aberto-{onde.strip(".#")}')
            await gm.keyboard.press('Escape'); await gm.evaluate("document.body.click()"); await gm.wait_for_timeout(500)
    await gm.evaluate("localStorage.removeItem('cpr-com-papel');localStorage.removeItem('cpr-com-sala')")
    g2 = await nova('gm'); await foto(g2, '0-entrada-continuar')
    await ctx.close()
    return out

async def main():
    os.makedirs(SAIDA, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        a1 = await roteiro(b, ANTES, 'antes')
        a2 = await roteiro(b, ANTES, None)
        d = await roteiro(b, DEPOIS, 'depois')
        await b.close()
    rel = {}
    for n in a1:
        ruido = {(k, pr) for k, _, pr, _ in diferencas(a1[n], a2.get(n, {}))}
        dif = [x for x in diferencas(a1[n], d.get(n, {})) if (x[0], x[2]) not in ruido]
        rel[n] = {'elementos': len(a1[n]), 'ruido': len(ruido), 'diferencas': dif}
        print(f'comu-{n}-{PARTE}: {len(a1[n])} elementos, {len(dif)} diferenças, ruído {len(ruido)}', flush=True)
    json.dump(rel, open(os.path.join(SAIDA, f'comu-relatorio-{PARTE}.json'), 'w'), ensure_ascii=False, indent=1)
asyncio.run(main())
