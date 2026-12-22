# TEMPORÁRIO (sai antes de juntar): prints antes/depois da tela inicial, diferença de pixels e tempo de abertura.
import asyncio, functools, gzip, os, statistics, sys, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *
from PIL import Image, ImageChops, ImageDraw
S = {'antes': os.environ['ANTES'], 'depois': os.environ['DEPOIS']}
OUT = 'prints'; os.makedirs(OUT, exist_ok=True)
class H(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def do_GET(self):
        fp = self.translate_path(self.path)
        if os.path.isdir(fp): fp = os.path.join(fp, 'index.html')
        if not os.path.isfile(fp): self.send_response(404); self.send_header('Content-Length', '0'); self.end_headers(); return
        d = open(fp, 'rb').read(); self.send_response(200); self.send_header('Content-Type', self.guess_type(fp))
        if fp.endswith(('.js', '.css', '.html')): d = gzip.compress(d, 6); self.send_header('Content-Encoding', 'gzip')
        self.send_header('Content-Length', str(len(d))); self.end_headers(); self.wfile.write(d)
    def log_message(self, *a): pass
TELAS = [('pc', {'width': 1440, 'height': 900}, False), ('tablet', {'width': 820, 'height': 1180}, True), ('celular', {'width': 390, 'height': 844}, True), ('celular-deitado', {'width': 844, 'height': 390}, True)]
VE = "new Promise(r=>{const v=()=>{const t=document.getElementById('sk-rpg');if(t&&!t.hidden&&t.querySelector('.ini-arte path'))requestAnimationFrame(()=>requestAnimationFrame(()=>r(performance.now())));else setTimeout(v,5)};v()})"
async def main():
    urls = {}
    for k, d in S.items():
        s = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=d)); threading.Thread(target=s.serve_forever, daemon=True).start(); urls[k] = f'http://localhost:{s.server_port}/'
    async with async_playwright() as p:
        b = await lancar(p)
        for nome, vp, cel in TELAS:
            for esc in (0, 1):
                im = {}
                for k, u in urls.items():
                    ctx = await b.new_context(primeira_visita=True, viewport=vp, is_mobile=cel, has_touch=cel, reduced_motion='reduce', color_scheme='dark' if esc else 'light')
                    await ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%d')}catch(e){}" % esc)
                    await ctx.route(lambda x: not x.startswith('http://localhost'), lambda r: r.abort())
                    pg = await ctx.new_page(); await pg.goto(u); await pg.wait_for_timeout(2500)
                    f = f'{OUT}/_{k}.png'; await pg.screenshot(path=f); im[k] = Image.open(f).convert('RGB').copy(); os.remove(f)
                    fundo = await pg.evaluate("(()=>{const t=document.getElementById('sk-rpg');t.scrollTop=t.scrollHeight;return t.querySelector('.ini-arte').outerHTML.length+' '+t.dataset.modo+' anim='+t.classList.contains('efeitos')})()"); await pg.wait_for_timeout(300)
                    await pg.screenshot(path=f); im[k + 'f'] = Image.open(f).convert('RGB').copy(); os.remove(f)
                    print(nome, esc, k, fundo); await ctx.close()
                dif = [ImageChops.difference(im['antes' + x], im['depois' + x]).getbbox() for x in ('', 'f')]
                print('DIF', nome, 'escuro' if esc else 'claro', dif)
                a, d = im['antes'], im['depois']; dei = a.width > a.height; g = 24; t = 44
                q = Image.new('RGB', (a.width, 2 * a.height + 2 * t) if dei else (2 * a.width + g, a.height + t), 'white'); dr = ImageDraw.Draw(q)
                from PIL import ImageFont
                ft = ImageFont.load_default(28)
                dr.text((10, 6), 'ANTES', 'black', ft); q.paste(a, (0, t))
                pos = (0, a.height + 2 * t) if dei else (a.width + g, t); dr.text((pos[0] + 10, pos[1] - t + 6), 'DEPOIS', 'black', ft); q.paste(d, pos)
                q.save(f"{OUT}/{nome}-{'escuro' if esc else 'claro'}-antes-depois.png")
        for rede, down, lat in [('4G lento', 1.6e6 / 8, 150), ('4G bom', 9e6 / 8, 60)]:
            for k, u in list(urls.items()):
                ts, kb = [], 0
                for _ in range(5):
                    ctx = await b.new_context(primeira_visita=True, viewport=TELAS[2][1], is_mobile=True, has_touch=True)
                    await ctx.route(lambda x: not x.startswith('http://localhost'), lambda r: r.abort())
                    pg = await ctx.new_page(); c = await ctx.new_cdp_session(pg); await c.send('Network.enable')
                    tot = []; c.on('Network.loadingFinished', lambda e: tot.append(e['encodedDataLength']))
                    await c.send('Network.emulateNetworkConditions', {'offline': False, 'latency': lat, 'downloadThroughput': down, 'uploadThroughput': down})
                    await pg.goto(u, wait_until='commit'); ts.append(await pg.evaluate(VE)); await pg.wait_for_load_state('load'); kb = sum(tot) / 1024; await ctx.close()
                print('TEMPO', rede, k, round(statistics.median(ts)), 'ms', [round(x) for x in ts], 'baixado', round(kb), 'KB')
        await b.close()
asyncio.run(main())
