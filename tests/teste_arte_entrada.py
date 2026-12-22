"""Arte da tela inicial: cada aparelho baixa só a do tamanho dele, e a tela nunca aparece sem ela (nem com a arte
demorando). Girar o celular busca a outra na hora; sem internet, fica a que já tem, inteira na tela, e troca quando a
internet volta. O service worker guarda as que foram usadas, e o site abre com a arte sem internet."""
import asyncio
import functools
import os
import re
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)


URL = 'https://ficha.test/index.html#solo=1'
# anota se a tela inicial apareceu alguma vez sem a arte
VIGIA = """window.__semArte = 0; window.__abriu = 0;
new MutationObserver(() => { const t = document.getElementById('sk-rpg'); if (!t || t.hidden) return; window.__abriu = 1; if (!t.querySelector('.ini-arte path')) window.__semArte++; })
  .observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });"""
ESTADO = """(() => { const t = document.getElementById('sk-rpg'), a = t.querySelectorAll('.ini-arte');
  const fora = [...t.querySelectorAll('.ini-card,.ini-conta,.ini-comecar')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 0.5; }).length;
  return [t.dataset.modo, a.length, a[0] ? a[0].getAttribute('viewBox') : '', fora]; })()"""
CERTO = {'pc': ['pc', 1, '0 0 1440 924', 0], 'tab': ['tab', 1, '0 0 820 1159', 0], 'cel': ['cel', 1, '0 0 390 1509', 0]}
GUARDADAS = "(async () => (await (await caches.open('sketcher-v2')).keys()).map((r) => (/arte-(\\w+)-/.exec(r.url) || [])[1]).filter(Boolean).sort().join())()"


class Servidor(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')  # sem a cópia do navegador: só vale a do service worker
        super().end_headers()

    def log_message(self, *a): pass


async def main():
    errs = []
    async with async_playwright() as p:
        b = await lancar(p)

        async def abrir(vp, demora=0, **kw):
            ctx = await b.new_context(primeira_visita=True, viewport=vp, **kw)
            baixadas, corta = [], []
            await ctx.route('**/*', handler)

            async def arte(route):
                tam = re.search(r'arte-(\w+)-', route.request.url).group(1)
                baixadas.append(tam)
                if tam in corta: return await route.abort()
                if demora: await asyncio.sleep(demora)
                await handler(route)
            await ctx.route('**/site/arte-*', arte)
            await ctx.add_init_script(VIGIA)
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(URL); await pg.wait_for_timeout(1200)
            return ctx, pg, baixadas, corta

        for modo, vp, kw in [('pc', {'width': 1440, 'height': 924}, {}), ('tab', {'width': 820, 'height': 1180}, {'is_mobile': True, 'has_touch': True}),
                             ('cel', {'width': 390, 'height': 844}, {'is_mobile': True, 'has_touch': True})]:
            ctx, pg, baixadas, _ = await abrir(vp, demora=1, **kw)
            checar(set(baixadas) == {modo}, f'{modo}: só a arte dele é baixada ({baixadas})')
            checar(await pg.evaluate(ESTADO) == CERTO[modo], f'{modo}: composição e arte certas')
            checar(await pg.evaluate('[window.__abriu, window.__semArte]') == [1, 0], f'{modo}: a tela não aparece sem a arte, mesmo com ela demorando 1 s')
            await ctx.close()

        # girar o celular, com e sem internet
        ctx, pg, baixadas, corta = await abrir({'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        corta.append('tab')
        await pg.set_viewport_size({'width': 844, 'height': 390}); await pg.wait_for_timeout(600)
        checar(await pg.evaluate(ESTADO) == CERTO['cel'], 'girou sem internet: fica a arte que já tem, sem nada pra fora')
        corta.clear()
        await pg.evaluate("dispatchEvent(new Event('online'))"); await pg.wait_for_timeout(600)
        checar(await pg.evaluate(ESTADO) == CERTO['tab'], 'a internet voltou: entra a composição certa')
        antes = len(baixadas)
        await pg.set_viewport_size({'width': 390, 'height': 844}); await pg.wait_for_timeout(400)
        await pg.set_viewport_size({'width': 844, 'height': 390}); await pg.wait_for_timeout(400)
        checar(await pg.evaluate(ESTADO) == CERTO['tab'] and len(baixadas) == antes, 'girar de novo não baixa outra vez')
        checar(await pg.evaluate('window.__semArte') == 0, 'girando, nunca fica sem arte')
        await ctx.close()

        # sem internet, com um servidor de verdade (o service worker não passa pelas rotas do teste)
        srv = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Servidor, directory=ROOT))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        url = f'http://localhost:{srv.server_port}/'
        ctx = await b.new_context(primeira_visita=True, viewport={'width': 390, 'height': 844}, service_workers='allow')
        await ctx.route(lambda u: not u.startswith(url), lambda rota: rota.abort())
        pg = await ctx.new_page()

        async def guardou(quais):
            g = ''
            for _ in range(40):
                g = await pg.evaluate(GUARDADAS)
                if g == quais: break
                await pg.wait_for_timeout(250)
            return g
        await pg.goto(url)
        await pg.evaluate("navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => 1)")
        await pg.reload(); await pg.wait_for_timeout(1500)  # a segunda abertura já passa pelo service worker
        g = await guardou('cel')
        checar(g == 'cel', f'o service worker guarda só a arte usada ({g})')
        await pg.set_viewport_size({'width': 844, 'height': 390})
        g = await guardou('cel,tab')
        checar(g == 'cel,tab', f'girou: guarda a outra também ({g})')
        await pg.set_viewport_size({'width': 390, 'height': 844})
        await pg.reload(); await pg.wait_for_timeout(2000)
        g = await pg.evaluate(GUARDADAS)
        checar(g == 'cel,tab', f'abrir de novo não apaga as guardadas ({g})')
        srv.shutdown(); srv.server_close()
        await pg.reload(); await pg.wait_for_timeout(1200)
        checar(await pg.evaluate(ESTADO) == CERTO['cel'], 'sem internet o site abre com a arte')
        await pg.set_viewport_size({'width': 844, 'height': 390}); await pg.wait_for_timeout(800)
        checar(await pg.evaluate(ESTADO) == CERTO['tab'], 'e girar sem internet usa a guardada')
        await b.close()
    print('errors', errs)

asyncio.run(main())
