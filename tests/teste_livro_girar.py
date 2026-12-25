"""Livro no celular: virar de deitado pra em pé (e de volta) não perde a página nem o ponto dela. A altura das páginas muda
e o navegador às vezes zera a rolagem: o leitor fica na página em que estava, sem mostrar outra no caminho. Vale nos dois
sentidos, logo depois de rolar, com zoom, com páginas ainda carregando num aparelho lento e com PDF de páginas deitadas."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

FALHAS = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA') + ' ' + msg)
    if not ok:
        FALHAS.append(msg)


def pdf(paginas=60, w=612, h=792):
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', None, b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    kids = []
    for i in range(1, paginas + 1):
        cs = f'BT /F1 40 Tf 200 400 Td (Pagina {i}) Tj ET'.encode()
        objs.append(b'<< /Length ' + str(len(cs)).encode() + b' >>\nstream\n' + cs + b'\nendstream')
        cid = len(objs)
        objs.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {w} {h}] /Resources << /Font << /F1 3 0 R >> >> /Contents {cid} 0 R >>'.encode())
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


PAG = "[document.querySelector('#lvb-pg')?.value||'',document.querySelector('#lv-page').value]"
# as páginas são desenhadas num worker, que a CPU lenta da tela não atrasa: aqui cada resposta dele chega 1,5 s depois
WORKER_LENTO = """const W = Worker; window.Worker = class extends W { set onmessage(f) { super.onmessage = (e) => setTimeout(() => f.call(this, e), 1500); } };"""
EM_PE, DEITADO = {'width': 390, 'height': 844}, {'width': 844, 'height': 390}
# onde a leitura está: a página no meio da tela, quanto dela já passou, e o meio pro lado (com zoom)
PONTO = """window.__ponto = () => { const v = document.querySelector('#lv-view'), m = v.getBoundingClientRect().top + v.clientHeight / 2; let p = null, r = null;
  for (const i of v.querySelectorAll('.lv-stack img')) { const q = i.getBoundingClientRect(); if (q.top > m) break; p = i; r = q; }
  return { p: +p.dataset.pg, f: (m - r.top) / r.height, x: (v.scrollLeft + v.clientWidth / 2) / v.scrollWidth, larg: v.clientWidth }; };
  // as páginas que aparecem no meio da tela durante a virada, medidas depois de cada quadro desenhado (o primeiro com o
  // tamanho novo não conta: a medida pode cair antes de ele ser desenhado)
  window.__vigiar = (ms) => { const de = __ponto().larg, vistas = new Set(), fim = performance.now() + ms; let n = 0; window.__vistas = null;
    const q = () => requestAnimationFrame(() => setTimeout(() => { const a = __ponto(); if (a.larg !== de && n++) vistas.add(a.p);
      if (performance.now() < fim) q(); else window.__vistas = [...vistas]; })); q(); };"""


def rolar(p, f):
    """rola até o ponto f (0 a 1) da página p ficar no meio da tela"""
    return ("(()=>{const v=document.querySelector('#lv-view'),i=v.querySelector('.lv-stack img[data-pg=\"%d\"]');"
            "v.scrollTop=i.offsetTop+%s*i.offsetHeight-v.clientHeight/2})()" % (p, f))


async def aparelho(b, erros, tela, arq, lento=0):
    c = await b.new_context(viewport=tela, is_mobile=True, has_touch=True, device_scale_factor=2)
    await c.route('**/*', handler)
    if lento:
        await c.add_init_script(WORKER_LENTO)
    pg = await c.new_page()
    pg.on('pageerror', lambda e: erros.append(str(e)))
    await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
    await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
    await pg.evaluate("showPage(5)"); await pg.wait_for_timeout(600)
    await pg.set_input_files('input[type=file][accept*="pdf"]', arq); await pg.wait_for_timeout(2500)
    if lento:
        await (await c.new_cdp_session(pg)).send('Emulation.setCPUThrottlingRate', {'rate': lento})
    await pg.evaluate("window.__livroAbrir(Object.keys(LIVROS).find(id=>LIVROS[id].local), 30)"); await pg.wait_for_timeout(1000)
    await pg.evaluate(PONTO)
    return c, pg


async def girar(pg, tela, nome, espera=1000):
    """gira e confere: mesma página (na tela e no número), mesmo ponto dela, e nenhuma outra página no caminho"""
    a = await pg.evaluate('__ponto()')
    await pg.evaluate(f'__vigiar({espera - 200})')
    await pg.set_viewport_size(tela); await pg.wait_for_timeout(espera)
    await pg.wait_for_function('window.__vistas')
    d, vistas, num = await pg.evaluate('__ponto()'), await pg.evaluate('window.__vistas'), await pg.evaluate(PAG)
    igual = d['p'] == a['p'] and abs(d['f'] - a['f']) < 0.02 and abs(d['x'] - a['x']) < 0.02
    checar(igual and num == [str(a['p'])] * 2, f"{nome}: página {a['p']} a {a['f']:.2f} (lado {a['x']:.2f}) → {d['p']} a {d['f']:.2f} (lado {d['x']:.2f}), número {num}")
    checar(set(vistas) <= {a['p']}, f"{nome}: durante a virada só aparece a página {a['p']}: {vistas}")


async def viradas(b, erros, arq):
    for ini, outro, nome in ((EM_PE, DEITADO, 'de em pé'), (DEITADO, EM_PE, 'de deitado')):
        c, pg = await aparelho(b, erros, ini, arq)
        # no começo, no meio e no fim da página, ida e volta
        for p, f in ((41, 0.1), (25, 0.5), (52, 0.9)):
            await pg.evaluate(rolar(p, f)); await pg.wait_for_timeout(500)
            await girar(pg, outro, f'{nome}, ida'); await girar(pg, ini, f'{nome}, volta')
        # logo depois de rolar pra longe
        await pg.evaluate(rolar(12, 0.4)); await pg.wait_for_timeout(30)
        await girar(pg, outro, f'{nome}, logo depois de rolar'); await girar(pg, ini, f'{nome}, volta')
        # com zoom, olhando o lado direito da página
        for _ in range(3):
            await pg.click('#lvb-mais')
        await pg.wait_for_timeout(500)
        await pg.evaluate(rolar(33, 0.5))
        await pg.evaluate("(()=>{const v=document.querySelector('#lv-view');v.scrollLeft=v.scrollWidth*.7-v.clientWidth/2})()"); await pg.wait_for_timeout(500)
        for k in range(2):
            await girar(pg, outro, f'{nome}, com zoom, ida {k + 1}'); await girar(pg, ini, f'{nome}, com zoom, volta {k + 1}')
        await c.close()


async def lento(b, erros, arq):
    """aparelho lento, com as páginas da tela ainda carregando"""
    c, pg = await aparelho(b, erros, EM_PE, arq, lento=6)
    await pg.evaluate(rolar(50, 0.5)); await pg.wait_for_timeout(100)
    carregando = await pg.evaluate("!document.querySelector('.lv-stack img[data-pg=\"50\"]').classList.contains('ok')")
    checar(carregando, 'a página 50 ainda está carregando')
    await girar(pg, DEITADO, 'carregando, ida', 3000); await girar(pg, EM_PE, 'carregando, volta', 3000)
    await c.close()


async def deitadas(b, erros, arq):
    """PDF de páginas deitadas: em pé cabem várias na tela. A página aberta pelo número continua sendo a do topo."""
    c, pg = await aparelho(b, erros, EM_PE, arq)
    topo = "(()=>{const v=document.querySelector('#lv-view');return Math.round(v.querySelector('.lv-stack img[data-pg=\"30\"]').getBoundingClientRect().top-v.getBoundingClientRect().top)})()"
    for tela, nome in ((None, 'aberta'), (DEITADO, 'deitado'), (EM_PE, 'em pé de novo')):
        if tela:
            await pg.set_viewport_size(tela); await pg.wait_for_timeout(1000)
        num, t = await pg.evaluate(PAG), await pg.evaluate(topo)
        checar(num == ['30', '30'] and abs(t) <= 5, f'PDF de páginas deitadas, {nome}: página 30 no topo ({num}, a {t} px)')
    await c.close()


async def main():
    erros = []
    arq = os.path.join(SAIDA, 'Livro para girar.pdf')
    open(arq, 'wb').write(pdf())
    async with async_playwright() as p:
        b = await lancar(p)
        c = await b.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=2)
        await c.route('**/*', handler)
        pg = await c.new_page()
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
        await pg.evaluate("showPage(5)"); await pg.wait_for_timeout(600)
        await pg.set_input_files('input[type=file][accept*="pdf"]', arq); await pg.wait_for_timeout(2500)
        await pg.evaluate("window.__livroAbrir(Object.keys(LIVROS).find(id=>LIVROS[id].local), 30)"); await pg.wait_for_timeout(2500)
        checar(await pg.evaluate(PAG) == ['30', '30'], f'abre na página 30: {await pg.evaluate(PAG)}')

        # em pé, com o navegador zerando a rolagem no meio da virada
        await pg.set_viewport_size({'width': 390, 'height': 844})
        await pg.evaluate("document.querySelector('.lv-view, #lv-view').scrollTop=0")
        await pg.wait_for_timeout(1500)
        checar(await pg.evaluate(PAG) == ['30', '30'], f'em pé continua na página 30: {await pg.evaluate(PAG)}')
        await pg.set_viewport_size({'width': 844, 'height': 390}); await pg.wait_for_timeout(1500)
        checar(await pg.evaluate(PAG) == ['30', '30'], f'deitado de novo, página 30: {await pg.evaluate(PAG)}')
        # e rolar depois de virar continua trocando a página
        await pg.evaluate("(()=>{const v=document.querySelector('.lv-view, #lv-view');v.scrollTop+=v.querySelector('.lv-stack img[data-pg=\"31\"]').offsetTop-v.querySelector('.lv-stack img[data-pg=\"30\"]').offsetTop})()")
        await pg.wait_for_timeout(600)
        checar(await pg.evaluate(PAG) == ['31', '31'], f'rolar depois continua acompanhando: {await pg.evaluate(PAG)}')
        await c.close()
        larga = os.path.join(SAIDA, 'Livro de paginas deitadas.pdf')
        open(larga, 'wb').write(pdf(w=1100, h=612))
        await asyncio.gather(viradas(b, erros, arq), deitadas(b, erros, larga))
        await lento(b, erros, arq)
        checar(not erros, f'sem erros na página: {erros[:3]}')
        await b.close()
    if FALHAS:
        print('FALHOU:', len(FALHAS)); sys.exit(1)
    print('TUDO OK')

asyncio.run(main())
