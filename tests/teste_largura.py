"""Nenhuma tela da Comunidade fica mais larga que a janela (nada de rolar de lado no PC nem no celular).

Abre a entrada, a página Fichas (com várias fichas e retrato), Mestre, Player e as seções de uma sala aberta,
no claro e no escuro, e confere que a página não rola de lado. Quando rola, mostra os elementos que passam da borda.
"""
import asyncio
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

FALHAS = []


def checar(ok, msg):
    print(('ok: ' if ok else 'FALHOU: ') + msg)
    if not ok:
        FALHAS.append(msg)


IMG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
FICHA = {'NOME': 'Red', 'PAPEL': 'Netrunner', 'NIVEL': '4', '__img': IMG}
GUARDADAS = [{'id': f'g{i}', 'sistema': 'cpr', 'salvoEm': '2026-12-22T0%d:00:00Z' % i, 'dados': dict(FICHA, **({} if i else {'__img': ''}))} for i in range(3)]

# quanto a página rola de lado, e quem passa da borda direita (os de fora, sem repetir os de dentro)
MEDIR = """() => {
  const nome = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/).join('.') : '');
  const d = document.documentElement, w = d.clientWidth;
  const sw = Math.max(d.scrollWidth, document.body.scrollWidth);
  scrollTo(99999, scrollY); const sx = scrollX; scrollTo(0, scrollY);
  // além da página, qualquer caixa que rola de lado (o corpo da Comunidade rola por dentro)
  const rolam = [];
  for (const e of [d, ...document.querySelectorAll('body, body *')]) {
    if (e !== d) { const cs = getComputedStyle(e); if (!/auto|scroll/.test(cs.overflowX) || cs.display === 'none' || !e.getClientRects().length) continue; }
    else if (sw <= w + 1 && sx === 0) continue;
    if (e !== d && e.scrollWidth <= e.clientWidth + 1) continue;
    // rolam de lado de propósito: a ficha com zoom, o quadro da História e a fileira de abas da sala no celular
    if (e !== d && e.matches('#stage, .cm-qvista, .cm-tabs')) continue;
    const caixa = e === d ? { left: 0, right: w } : e.getBoundingClientRect();
    const fora = [];
    for (const f of (e === d ? document.body : e).querySelectorAll('*')) {
      const r = f.getBoundingClientRect();
      if (!r.width || r.right <= caixa.right + 1) continue;
      if (fora.some((x) => x.contains(f))) continue;
      fora.push(f);
    }
    rolam.push(nome(e) + ' (' + e.clientWidth + ' de largura, conteúdo ' + e.scrollWidth + '): ' + fora.slice(0, 6).map((f) => nome(f) + ' até ' + Math.round(f.getBoundingClientRect().right)).join(' | '));
  }
  return { w, sw, sx, rolam };
}"""


async def conferir(pg, nome):
    await pg.wait_for_timeout(500)
    m = await pg.evaluate(MEDIR)
    ok = not m['rolam']
    checar(ok, f"{nome}: nada rola de lado (janela {m['w']})" + ('' if ok else f" — rolam: {m['rolam']}"))


async def rodada(b, tela, escuro, cel=False):
    suf = f"{tela['width']}{'-escuro' if escuro else ''}{'-cel' if cel else ''}"
    ctx = await b.new_context(viewport=tela, is_mobile=cel, has_touch=cel)
    await ctx.route('**/*', handler)
    await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%s');if(!localStorage.getItem('cpr-ficha-v1'))localStorage.setItem('cpr-ficha-v1',%r);if(!localStorage.getItem('sk-fichas-guardadas-v1'))localStorage.setItem('sk-fichas-guardadas-v1',%r)}catch(e){}"
                              % ('1' if escuro else '0', json.dumps(FICHA), json.dumps(GUARDADAS)))
    erros = []
    pg = await ctx.new_page(); pg.on('pageerror', lambda e: erros.append(str(e)))
    await pg.goto('https://ficha.test/index.html#u=gm&login=1'); await pg.wait_for_timeout(1500)
    await conferir(pg, f'{suf} entrada')
    await pg.click('#comu .cm-fichas-op'); await pg.wait_for_timeout(600)
    await conferir(pg, f'{suf} página Fichas')
    await pg.screenshot(path=os.path.join(SAIDA, f'largura_fichas_{suf}.png'))
    await pg.click('#comu .cm-fx-ficha .cm-pri'); await pg.wait_for_timeout(800)
    await conferir(pg, f'{suf} ficha guardada aberta')
    if not cel:
        await pg.evaluate("zoomMode='manual'; zoomVal=2; applyScale()"); await pg.wait_for_timeout(300)
        await pg.click('.cm-fx-marca'); await pg.wait_for_timeout(700)
        await conferir(pg, f'{suf} página Fichas voltando de uma ficha com zoom')
        await pg.screenshot(path=os.path.join(SAIDA, f'largura_fichas_zoom_{suf}.png'))
        await pg.evaluate("zoomMode='fit'; applyScale()")
    await pg.evaluate("__comuLugar.ir('entrada')"); await pg.wait_for_timeout(500)
    await pg.click('.sk-escolha.mestre'); await pg.wait_for_timeout(600)
    await conferir(pg, f'{suf} Mestre')
    await pg.evaluate("__comuLugar.ir('perfil:mestre')"); await pg.wait_for_timeout(700)
    await conferir(pg, f'{suf} perfil')
    await pg.evaluate("__comuLugar.ir('lobby:mestre')"); await pg.wait_for_timeout(500)
    await pg.click('button:has-text("Nova sessão")'); await pg.fill('label:has-text("Nome da campanha") input', 'Largura')
    await pg.click('#comu button:has-text("Criar sessão")'); await pg.wait_for_timeout(2500)
    await conferir(pg, f'{suf} sessão criada')
    await pg.evaluate("(() => { const s = __comuEstado.lob.minhas[0]; if (s) { __comuEstado.lob.ger = s.id; } })()")
    await pg.evaluate("__comuLugar.ir('lobby:mestre')"); await pg.wait_for_timeout(700)
    await conferir(pg, f'{suf} gerenciar sessão')
    await pg.evaluate("__comuEstado.lob.ger = null; __comuLugar.ir('entrada'); __comuLugar.ir('lobby:mestre')"); await pg.wait_for_timeout(700)
    await pg.locator('#comu button').filter(has_text='sala').first.click(); await pg.wait_for_timeout(1500)
    for sec in ('historia', 'npcs', 'chat', 'missoes', 'ferramentas'):
        await pg.evaluate(f"__comuAbrir('{sec}')"); await pg.wait_for_timeout(700)
        await conferir(pg, f'{suf} sala, {sec}')
    await pg.evaluate("__comuLugar.ir('fichas')"); await pg.wait_for_timeout(700)
    await conferir(pg, f'{suf} página Fichas saindo da sala')
    checar(not erros, f'{suf} sem erro de página: {erros}')
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        for tela in ({'width': 1864, 'height': 995}, {'width': 1400, 'height': 900}):
            for escuro in (False, True):
                await rodada(b, tela, escuro)
        await rodada(b, {'width': 393, 'height': 852}, True, cel=True)
        await b.close()
    if FALHAS:
        sys.exit(1)

asyncio.run(main())
