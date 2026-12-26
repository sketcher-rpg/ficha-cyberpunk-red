"""Fontes em arquivo próprio (site/*.woff): nenhuma dentro do CSS, as quatro carregam e, depois de o site abrir com
o service worker, elas continuam valendo sem internet (o sw.js guarda o que o <head> pede em site/).
"""
import asyncio
import functools
import glob
import os
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403


def checar(cond, msg):
    print(('ok: ' if cond else 'FALHOU: ') + msg)


FONTES = ['Ficha Sans', 'Sketcher Titulo', 'Sk Alegreya', 'Sk Caveat', 'Sketcher Cartaz', 'Sketcher Falha']
CARREGAM = """async (nomes) => { const r = {}; for (const n of nomes) { try { r[n] = (await document.fonts.load(`700 20px "${n}"`)).length > 0; } catch { r[n] = false; } } return r; }"""
GUARDADAS = "(async () => (await (await caches.open('sketcher-v2')).keys()).filter((r) => /\\/site\\/.*\\.woff2?$/.test(r.url)).length)()"


class Servidor(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')  # sem a cópia do navegador: só vale a do service worker
        super().end_headers()

    def log_message(self, *a): pass


async def main():
    css = ''.join(open(f, encoding='utf-8').read() for f in glob.glob(os.path.join(ROOT, 'site', '*.css')))
    checar(css and 'data:font' not in css, 'nenhuma fonte dentro do CSS')
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 850})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        await pg.goto('https://ficha.test/index.html')
        r = await pg.evaluate(CARREGAM, FONTES)
        checar(all(r.values()), f'as quatro fontes carregam: {r}')
        await ctx.close()

        # sem internet, com um servidor de verdade (o service worker não passa pelas rotas do teste)
        srv = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Servidor, directory=ROOT))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        url = f'http://localhost:{srv.server_port}/'
        ctx = await b.new_context(viewport={'width': 1300, 'height': 850}, service_workers='allow')
        await ctx.route(lambda u: not u.startswith(url), lambda rota: rota.abort())
        pg = await ctx.new_page()
        await pg.goto(url)
        await pg.evaluate("navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => 1)")
        await pg.reload()  # a segunda abertura já passa pelo service worker, que guarda tudo
        n = 0
        for _ in range(40):
            n = await pg.evaluate(GUARDADAS)
            if n >= len(FONTES): break
            await pg.wait_for_timeout(250)
        checar(n == len(FONTES), f'o service worker guardou as fontes ({n})')
        srv.shutdown(); srv.server_close()
        await pg.reload()
        checar(await pg.evaluate("!!document.getElementById('stage')"), 'sem internet o site abre')
        r = await pg.evaluate(CARREGAM, FONTES)
        checar(all(r.values()), f'sem internet as quatro fontes carregam: {r}')
        await b.close()

asyncio.run(main())
