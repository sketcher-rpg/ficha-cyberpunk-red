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
  const d = document.documentElement, w = d.clientWidth;
  const sw = Math.max(d.scrollWidth, document.body.scrollWidth);
  scrollTo(99999, scrollY); const sx = scrollX; scrollTo(0, scrollY);
  const fora = [];
  if (sw > w + 1 || sx > 0) {
    for (const e of document.querySelectorAll('body *')) {
      const r = e.getBoundingClientRect();
      if (!r.width || r.right <= w + 1) continue;
      const cs = getComputedStyle(e);
      if (cs.position === 'fixed' && cs.visibility === 'hidden') continue;
      if (e.parentElement && fora.some((x) => x.el === e.parentElement)) continue;
      fora.push({ el: e, txt: e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/).join('.') : '') + ' right=' + Math.round(r.right) + ' pos=' + cs.position });
    }
  }
  return { w, sw, sx, fora: fora.slice(0, 12).map((x) => x.txt) };
}"""


async def conferir(pg, nome):
    await pg.wait_for_timeout(500)
    m = await pg.evaluate(MEDIR)
    ok = m['sw'] <= m['w'] + 1 and m['sx'] == 0
    checar(ok, f"{nome}: não rola de lado (janela {m['w']}, página {m['sw']}, rolou {m['sx']})" + ('' if ok else f" — passam da borda: {m['fora']}"))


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
    await pg.evaluate("__comuLugar.ir('entrada')"); await pg.wait_for_timeout(500)
    await pg.click('.sk-escolha.mestre'); await pg.wait_for_timeout(600)
    await conferir(pg, f'{suf} Mestre')
    await pg.click('button:has-text("Nova sessão")'); await pg.fill('label:has-text("Nome da campanha") input', 'Largura')
    await pg.click('#comu button:has-text("Criar sessão")'); await pg.wait_for_timeout(2500)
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
