"""Livro grande no celular (tela de Galaxy S23): rolar muito rápido pra longe não deixa as páginas sem carregar.
Depois de parar, a página da tela e as vizinhas aparecem; voltando rápido pra cima e descendo de novo também,
com o dedo jogando a tela e quando o navegador fica sem memória pra desenhar algumas páginas (elas tentam de novo).
A memória não cresce com o livro: só as páginas perto da tela guardam imagem.
Sem livro no aparelho, o leitor de PDF nem baixa.
Simula um celular (tela 360x780, densidade 3, toque e processador 4x mais lento)."""
import asyncio
import io
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
from PIL import Image  # noqa: E402

FALHAS = []
PAGINAS = int(os.environ.get('ROLAGEM_PAGINAS', '458'))


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA') + ' ' + msg)
    if not ok:
        FALHAS.append(msg)


def jpeg(seed):
    """Uma arte de página (blocos coloridos com ruído), ~50 KB, diferente em cada página."""
    r = random.Random(seed)
    im = Image.new('RGB', (600, 800), (r.randrange(256), r.randrange(256), r.randrange(256)))
    px = im.load()
    for _ in range(60):
        x0, y0 = r.randrange(600), r.randrange(800)
        c = (r.randrange(256), r.randrange(256), r.randrange(256))
        for x in range(x0, min(600, x0 + r.randrange(40, 200)), 2):
            for y in range(y0, min(800, y0 + r.randrange(40, 200)), 2):
                px[x, y] = c
    b = io.BytesIO()
    im.save(b, 'JPEG', quality=30)
    return b.getvalue(), im.size


def pdf(paginas):
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', None, b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    kids = []
    for i in range(1, paginas + 1):
        dados, (w, h) = jpeg(i)
        objs.append(f'<< /Type /XObject /Subtype /Image /Width {w} /Height {h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {len(dados)} >>\nstream\n'.encode() + dados + b'\nendstream')
        img = len(objs)
        linhas = ''.join(f'BT /F1 9 Tf 40 {760 - k * 11} Td (Linha {k} da pagina {i}: texto do livro pra camada selecionavel) Tj ET\n' for k in range(60))
        cs = (f'q 532 0 0 700 40 50 cm /Im1 Do Q\nBT /F1 40 Tf 200 400 Td (Pagina {i}) Tj ET\n' + linhas).encode()
        objs.append(b'<< /Length ' + str(len(cs)).encode() + b' >>\nstream\n' + cs + b'\nendstream')
        cid = len(objs)
        objs.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> /XObject << /Im1 {img} 0 R >> >> /Contents {cid} 0 R >>'.encode())
        kids.append(len(objs))
    objs[1] = b'<< /Type /Pages /Kids [' + b' '.join(f'{k} 0 R'.encode() for k in kids) + f'] /Count {paginas} >>'.encode()
    out = bytearray(b'%PDF-1.4\n')
    pos = []
    for i, o in enumerate(objs, 1):
        pos.append(len(out))
        out += f'{i} 0 obj\n'.encode() + o + b'\nendobj\n'
    xref = len(out)
    out += f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode()
    for p in pos:
        out += f'{p:010d} 00000 n \n'.encode()
    out += f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode()
    return bytes(out)


# as páginas que aparecem na área de leitura agora, e o estado de cada uma
NA_TELA = """() => { const v = document.querySelector('#lv-view'), r = v.getBoundingClientRect();
  return [...v.querySelectorAll('.lv-stack img')].filter((im) => { const b = im.getBoundingClientRect();
    return b.bottom > r.top && b.top < r.bottom; }).map((im) => ({ pg: +im.dataset.pg, ok: im.classList.contains('ok'),
    src: !!im.getAttribute('src'), want: im.dataset.want || '' })); }"""
# quantas páginas do livro inteiro estão com imagem agora (memória presa)
COM_IMAGEM = "document.querySelectorAll('#lv-view .lv-stack img[src]').length"
TEXTOS = "document.querySelectorAll('#lv-view .textLayer').length"
# conta as imagens de página guardadas (blob) e deixa o teste fazer o navegador falhar ao gerar a imagem (memória cheia)
ESPIAO = """(() => { let vivos = 0; const c = URL.createObjectURL.bind(URL), r = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = (o) => { const u = c(o); vivos++; return u; };
  URL.revokeObjectURL = (u) => { vivos--; r(u); };
  Object.defineProperty(window, '__blobsVivos', { get: () => vivos });
  window.__falharDesenho = 0; const tb = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (cb, ...a) {
    if (window.__falharDesenho > 0) { window.__falharDesenho--; setTimeout(() => cb(null)); return; }
    return tb.call(this, cb, ...a); }; })()"""


async def rolar_rapido(pg, ate, passos=25, intervalo=30):
    """Arrasta a rolagem até a página `ate` em poucos passos grandes (um dedo jogando a tela)."""
    await pg.evaluate("""async ([ate, passos, intervalo]) => { const v = document.querySelector('#lv-view');
      const alvo = v.querySelector(`.lv-stack img[data-pg="${ate}"]`).offsetTop, ini = v.scrollTop;
      for (let i = 1; i <= passos; i++) { v.scrollTop = ini + (alvo - ini) * i / passos; await new Promise((r) => setTimeout(r, intervalo)); } }""",
                      [ate, passos, intervalo])


async def esperar_tela(pg, ms=25000):
    fim = asyncio.get_event_loop().time() + ms / 1000
    while True:
        t = await pg.evaluate(NA_TELA)
        if t and all(x['ok'] for x in t):
            return t, True
        if asyncio.get_event_loop().time() > fim:
            return t, False
        await pg.wait_for_timeout(500)


async def main():
    erros = []
    arq = os.path.join(SAIDA, 'Livro grande.pdf')
    open(arq, 'wb').write(pdf(PAGINAS))
    print(f'PDF de teste: {PAGINAS} páginas, {os.path.getsize(arq) / 1048576:.1f} MB')
    async with async_playwright() as p:
        b = await lancar(p)
        c = await b.new_context(viewport={'width': 360, 'height': 780}, is_mobile=True, has_touch=True, device_scale_factor=3)
        await c.route('**/*', handler)
        await c.add_init_script(ESPIAO)
        pg = await c.new_page()
        pg.on('pageerror', lambda e: erros.append(str(e)))
        pedidos = []
        pg.on('request', lambda r: pedidos.append(r.url))
        cdp = await c.new_cdp_session(pg)
        await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
        await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1500)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
        await pg.evaluate("showPage(5)"); await pg.wait_for_timeout(600)
        # sem nenhum livro no aparelho, o leitor de PDF (lib/pdf.js) não é baixado: só quando a pessoa adiciona um
        checar(not any('/lib/pdf' in u for u in pedidos), f'sem livro, o leitor de PDF não baixa: {[u for u in pedidos if "/lib/pdf" in u]}')
        await pg.set_input_files('input[type=file][accept*="pdf"]', arq); await pg.wait_for_timeout(6000)
        await pg.evaluate("window.__livroAbrir(Object.keys(LIVROS).find(id=>LIVROS[id].local), 1)")
        t, ok = await esperar_tela(pg)
        checar(ok, f'abre na página 1 com a página na tela: {t}')
        checar(any('/lib/pdf.js' in u for u in pedidos), 'com o livro adicionado, o leitor de PDF baixou')

        for i, (ate, passos) in enumerate([(300, 25), (120, 10), (440, 15), (200, 8), (PAGINAS - 2, 20)]):
            await rolar_rapido(pg, ate, passos)
            t, ok = await esperar_tela(pg)
            n, tx = await pg.evaluate(COM_IMAGEM), await pg.evaluate(TEXTOS)
            print(f'   depois da rolagem {i + 1}: {n} páginas com imagem guardada, {tx} camadas de texto')
            checar(ok, f'rolagem rápida {i + 1} até a página {ate}: a tela carregou {t}')
            if not ok:
                await pg.screenshot(path=os.path.join(SAIDA, f'rolagem_rapida_{i + 1}.png'))
        # a rodinha / o dedo jogando a tela com força, várias vezes seguidas
        await pg.mouse.move(180, 450)
        for i, dy in enumerate([9000, -6000, 12000]):
            for _ in range(8):
                await pg.mouse.wheel(0, dy / 8); await pg.wait_for_timeout(25)
            t, ok = await esperar_tela(pg)
            checar(ok, f'jogando a tela {i + 1}: a tela carregou {t}')
        # o navegador fica sem memória pra gerar as imagens por uns segundos bem quando a pessoa para numa página nova:
        # depois que a memória volta, a página da tela aparece (antes ela ficava "carregando" pra sempre)
        await pg.evaluate("window.__falharDesenho = 1000")
        await pg.evaluate("(() => { const v = document.querySelector('#lv-view'); v.scrollTop = v.querySelector('.lv-stack img[data-pg=\"60\"]').offsetTop; })()")
        await pg.wait_for_timeout(5000)
        await pg.evaluate("window.__falharDesenho = 0")
        t, ok = await esperar_tela(pg)
        checar(ok, f'memória cheia por uns segundos: depois a tela carregou {t}')
        await pg.screenshot(path=os.path.join(SAIDA, f"rolagem_rapida_memoria_{os.environ.get('PRINT_TAG', 'teste')}.png"))
        # lendo o livro de verdade (descendo página por página): a memória não cresce com o livro
        for pgn in range(62, 182, 6):
            await pg.evaluate(f"(() => {{ const v = document.querySelector('#lv-view'); v.scrollTop = v.querySelector('.lv-stack img[data-pg=\"{pgn}\"]').offsetTop; }})()")
            await esperar_tela(pg, 15000)
        # a memória não fica presa: só as páginas perto da tela guardam imagem
        n, bl = await pg.evaluate(COM_IMAGEM), await pg.evaluate('window.__blobsVivos')
        print(f'   no fim: {n} páginas com imagem na tela, {bl} imagens guardadas na memória')
        checar(n <= 40, f'no fim, só as páginas perto da tela mostram imagem: {n}')
        checar(bl <= 60, f'no fim, a memória guarda poucas páginas desenhadas: {bl}')
        checar(not erros, f'sem erros na página: {erros[:3]}')
        await b.close()
    if FALHAS:
        print('FALHOU:', len(FALHAS)); sys.exit(1)
    print('TUDO OK')

asyncio.run(main())
