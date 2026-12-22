"""TEMPORÁRIO (sai antes de juntar na main): prints de tela inteira de cada tela, no claro e no escuro, e a conta do contraste.

    SKETCHER_SITE=<pasta do site> TEMA=claro|escuro OPCAO=a|b|c python3 tests/prints_tema.py <pasta de saída>
"""
import asyncio
import json
import os
import sys

DEST = sys.argv[1]
sys.argv = ['x', 'ok']
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import handler, lancar, async_playwright, IR_FICHA  # noqa: E402

os.makedirs(DEST, exist_ok=True)
ESCURO = os.environ.get('TEMA', 'escuro') == 'escuro'
OPCAO = os.environ.get('OPCAO', 'a')
CSS = {
    'a': '',
    'b': """@media screen{html.cpr-escuro{--bg:#000;--e-leitura:#000;--paper:#070708;--campo:#000;--cartao:#111215;--janela:#191a1e;--barra:#0c0c0e;--faixa:#26282e;--faixa2:#3d4048;
      --risco:#34363d;--e-risco:#26282e;--e-recuo:#0c0d0f;--e-faixa:#000;--linha:color-mix(in srgb,var(--red) 82%,var(--paper))}}""",
    'c': """@media screen{html.cpr-escuro{--bg:color-mix(in srgb,var(--red) 7%,#0b0a0b);--paper:color-mix(in srgb,var(--red) 10%,#121113);--campo:color-mix(in srgb,var(--red) 6%,#0d0c0e);
      --cartao:color-mix(in srgb,var(--red) 15%,#19181a);--janela:color-mix(in srgb,var(--red) 19%,#201f22);--barra:color-mix(in srgb,var(--red) 17%,#151416);
      --faixa:color-mix(in srgb,var(--red) 36%,#232123);--faixa2:color-mix(in srgb,var(--red) 18%,#454245);--risco:color-mix(in srgb,var(--red) 26%,#3b393c);--e-risco:color-mix(in srgb,var(--red) 20%,#2b292c);
      --e-recuo:color-mix(in srgb,var(--red) 11%,#151416);--e-faixa:color-mix(in srgb,var(--red) 5%,#0a090a);--linha:color-mix(in srgb,var(--red) 74%,var(--paper))}}""",
}[OPCAO]
UA_CEL = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
TELAS = [('pc', {'width': 1400, 'height': 900}, False), ('celular', {'width': 393, 'height': 852}, True)]
CONTRASTE = r"""() => {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const cor = (s) => { c.clearRect(0, 0, 1, 1); c.fillStyle = '#000'; c.fillStyle = s; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const sobre = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = (k) => { const f = k.slice(0, 3).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const ruins = {};
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const t = w.currentNode.textContent.trim(), e = w.currentNode.parentElement; if (!t || !e) continue;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    const topo = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
    if (!topo || !(e.contains(topo) || topo.contains(e))) continue;
    const st = getComputedStyle(e); if (st.visibility !== 'visible' || e.closest('svg,script,style')) continue;
    let op = 1, fundo = null, pilha = [], img = false;
    for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); op *= +s.opacity; if (!fundo) { if (s.backgroundImage !== 'none') { img = true; break; } const b = cor(s.backgroundColor); if (b[3] > .995) fundo = b; else if (b[3] > 0) pilha.push(b); } }
    if (img || !fundo) continue;
    for (const b of pilha.reverse()) fundo = sobre(b, fundo);
    const k = cor(st.color); k[3] *= op; const tx = sobre(k, fundo);
    const a = lum(tx), b2 = lum(fundo), razao = (Math.max(a, b2) + .05) / (Math.min(a, b2) + .05);
    const px = parseFloat(st.fontSize), grande = px >= 24 || (px >= 18.6 && +st.fontWeight >= 700);
    if (razao < (grande ? 3 : 4.5)) ruins[(e.className && e.className.baseVal === undefined ? e.tagName + '.' + e.className : e.tagName) + ' | ' + t.slice(0, 40)] = [+razao.toFixed(2), px, op < 1 ? 'apagado' : ''];
  }
  return ruins;
}"""


async def rodada(b, nome, tela, cel):
    ctx = await b.new_context(viewport=tela, is_mobile=cel, has_touch=cel, user_agent=UA_CEL if cel else None, device_scale_factor=2 if cel else 1, reduced_motion='reduce')
    await ctx.route('**/*', handler)
    await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%s')}catch(e){}" % ('1' if ESCURO else '0'))
    if CSS and ESCURO:
        await ctx.add_init_script("addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=%s;document.head.append(s)})" % json.dumps(CSS))
    erros, contraste = [], {}

    async def nova(u):
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
        await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_timeout(1800); return pg

    async def foto(pg, n):
        await pg.mouse.move(tela['width'] / 2, tela['height'] - 4)
        await pg.wait_for_timeout(1300 if not n[:2] in ("11", "12", "13") else 3200)
        await pg.evaluate("document.querySelectorAll('.cm-toast').forEach(t=>t.remove())")
        await pg.evaluate("(()=>{const s=document.getElementById('savestatus');if(s)s.textContent=s.textContent.replace(/\\d\\d:\\d\\d/,'12:00')})()")
        await pg.screenshot(path=os.path.join(DEST, f'{n}-{nome}.png'))
        contraste[f'{n}-{nome}'] = await pg.evaluate(CONTRASTE)

    async def passo(n, pg, fn):
        try:
            await pg.bring_to_front(); await fn(); await foto(pg, n)
        except Exception as e:  # noqa: BLE001
            print('NAO DEU', nome, n, str(e).splitlines()[0])

    p1 = await nova('p1')
    await passo('01-entrada', p1, lambda: p1.wait_for_timeout(10))
    gm = await nova('gm')
    await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(500)
    await passo('02-suas-sessoes', gm, lambda: gm.wait_for_timeout(10))
    await gm.click('button:has-text("Nova sessão")'); await gm.wait_for_timeout(300)
    await gm.fill('label:has-text("Nome da campanha") input', 'Noites de Cromo')
    await gm.select_option('label:has-text("Entrada") select', 'automatica')
    await gm.check('label:has-text("cidade de exemplo") input')
    await passo('03-nova-sessao', gm, lambda: gm.wait_for_timeout(10))
    await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
    code = await gm.evaluate("(document.querySelector('.cm-codigo.grande span')||{}).textContent")
    await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1500)

    await p1.bring_to_front(); await p1.click('.sk-escolha.player'); await p1.wait_for_timeout(500)
    await p1.fill('.cm-in-codigo', code); await p1.click('#comu button:has-text("Buscar sessão")'); await p1.wait_for_timeout(600)
    await passo('04-player-codigo', p1, lambda: p1.wait_for_timeout(10))
    await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
    await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(900)
    for k, v in {'NOME': 'Kira Volt', 'PAPEL': 'Netrunner', 'NIVEL': '4'}.items():
        await p1.fill(f'[data-f="{k}"]', v)
    await p1.wait_for_timeout(2500)
    for i, n in enumerate(['10-ficha-1', '11-ficha-2', '12-ficha-3', '13-anotacoes', '14-quadro', '15-livros']):
        await passo(n, p1, lambda i=i: p1.evaluate(f'showPage({i})'))

    async def menu():
        await p1.evaluate('showPage(0)'); await p1.wait_for_timeout(500); await p1.evaluate('openMenu(true)')
    await passo('16-menu', p1, menu)

    async def falar(pg, t):
        await pg.bring_to_front(); await pg.evaluate("__comuAbrir('chat')"); await pg.wait_for_timeout(600)
        await pg.fill('.cm-chat-envio .cm-ta', t); await pg.click('.cm-chat-envio .cm-btn'); await pg.wait_for_timeout(700)
    try:
        await p1.evaluate('openMenu(false)')
        await falar(gm, 'Vocês chegam no Bar Curto-Circuito às 23h. A chuva não para.')
        await falar(p1, 'Entro primeiro e procuro o contato no balcão.')
        await falar(gm, 'Ela está no fundo, de casaco vermelho.')
        await falar(p1, 'Sento na frente dela e peço dois cafés.')
    except Exception as e:  # noqa: BLE001
        print('NAO DEU', nome, 'conversa', str(e).splitlines()[0])
    await passo('20-sala-chat', p1, lambda: p1.evaluate("__comuAbrir('chat')"))
    for n, sec in [('21-sala-historia', 'historia'), ('22-sala-npcs', 'npcs'), ('23-sala-missoes', 'missoes'), ('24-sala-perfis', 'perfil')]:
        await passo(n, gm, lambda sec=sec: gm.evaluate(f"__comuAbrir('{sec}')"))

    async def npc():
        await gm.evaluate("__comuAbrir('npcs')"); await gm.wait_for_timeout(500); await gm.locator('.cm-ficha').first.click(timeout=3000)
    await passo('25-npc-aberto', gm, npc)

    async def ferr(v):
        await gm.evaluate(f"__comuEstado.ferrVer='{v}'; __comuAbrir('ferramentas')"); await gm.wait_for_timeout(700)

    async def fichas():
        await ferr('fichas')
        bt = gm.locator('button:has-text("Criar fichas de demonstração")')
        if await bt.count(): await bt.first.click(timeout=3000); await gm.wait_for_timeout(1800)
    await passo('30-ferramentas-fichas', gm, fichas)

    async def combate():
        await ferr('combate')
        await gm.locator('#comu .cm-fb-add, #comu button:has-text("Adicionar")').first.click(timeout=3000); await gm.wait_for_timeout(500)
    await passo('31-combate-escolher', gm, combate)

    async def combate2():
        for c in await gm.locator('.cm-modal .cm-add-item input[type=checkbox]').all():
            if not await c.is_checked(): await c.check()
        await gm.locator('.cm-modal-pe .cm-pri').first.click(timeout=3000); await gm.wait_for_timeout(1200)
    await passo('32-combate', gm, combate2)
    await passo('33-geradores', gm, lambda: ferr('geradores'))

    async def net():
        await ferr('netrun'); await gm.locator('#comu button:has-text("Nova Arquitetura")').first.click(timeout=3000)
    await passo('34-netrun', gm, net)

    async def escolha():
        await gm.evaluate("__comuAbrir('chat')"); await gm.wait_for_timeout(400); await gm.evaluate(IR_FICHA)
    await passo('35-escolha-ficha', gm, escolha)

    async def sino():
        await p1.evaluate("__comuAbrir('missoes')"); await p1.wait_for_timeout(400); await p1.click('#comu .cm-sino', timeout=3000)
    await passo('36-sino', p1, sino)

    async def conta():
        await p1.keyboard.press('Escape'); await p1.wait_for_timeout(300); await p1.click('#comu .cm-conta', timeout=3000)
    await passo('37-conta', p1, conta)

    async def confirmar():
        await p1.keyboard.press('Escape'); await p1.evaluate("window.confirmar && void confirmar('Apagar esta página de anotações? Não dá pra desfazer.')")
    await passo('38-confirmar', p1, confirmar)
    print(nome, 'erros:', erros)
    with open(os.path.join(DEST, f'contraste-{nome}.json'), 'w', encoding='utf-8') as f:
        json.dump(contraste, f, ensure_ascii=False, indent=1)
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        for nome, tela, cel in TELAS:
            try:
                await rodada(b, nome, tela, cel)
            except Exception as e:  # noqa: BLE001
                print('FALHOU', nome, str(e)[:400])
        await b.close()

asyncio.run(main())
