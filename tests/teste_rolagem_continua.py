"""Menu ☰ → Páginas: separadas (o jeito de quem nunca escolheu, uma por vez) ou rolar como PDF, e a troca entre os dois.
Rolando, as páginas da ficha ficam uma embaixo da outra e rolar passa de uma pra outra, como num leitor de PDF
(nucleo/sequencia.js). No PC e no celular em pé e deitado: a página aberta acompanha a rolagem, o menu leva até a página,
o que se escreve em cada uma funciona e salva, o zoom e o giro não perdem o ponto, o voltar volta pro ponto em que a
pessoa estava, o Quadro não prende a rolagem nem risca sozinho, e os Livros continuam sendo o leitor de tela cheia."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403


def checar(ok, msg):
    print(('ok: ' if ok else 'FALHOU: ') + msg)


ATIVA = "[...document.querySelectorAll('.sheet')].findIndex((s)=>s.classList.contains('active'))"
MENU = "[...document.querySelectorAll('#menu .tab')].findIndex((s)=>s.classList.contains('active'))"
# as páginas que aparecem na fila, com o topo e a altura na tela
FILA = "[...document.querySelectorAll('#stage > .scaler')].map((s,i)=>[i,s.getClientRects().length?s.getBoundingClientRect():null]).filter(([,r])=>r).map(([i,r])=>[i,Math.round(r.top),Math.round(r.height)])"
# distância do topo da página i até onde uma página encosta (0 = encostada)
FORA = """(i)=>{const st=document.querySelector('#stage'),tb=document.body.classList.contains('land')?0:document.querySelector('.toolbar').offsetHeight;
  return Math.round(document.querySelectorAll('#stage > .scaler')[i].getBoundingClientRect().top-tb-parseFloat(getComputedStyle(st).paddingTop))}"""
MEIO = "(i)=>{const r=document.querySelectorAll('#stage > .scaler')[i].getBoundingClientRect();return (innerHeight/2-r.top)/r.height}"
CAPA = "!document.querySelector('.qd-capa').hidden"
ROLAR = "try{localStorage.setItem('sk-paginas','rolar')}catch(e){}"
RISCOS = "document.querySelectorAll('#board .qd-tile').length"


async def rolar_ate(pg, i, passo=120):
    """gira a rodinha até a página i ser a aberta"""
    for _ in range(80):
        if await pg.evaluate(ATIVA) == i:
            return True
        await pg.mouse.wheel(0, passo); await pg.wait_for_timeout(40)
        if _ % 4 == 3:
            await pg.wait_for_timeout(180)
    return await pg.evaluate(ATIVA) == i


async def pc(b, erros):
    ctx = await b.new_context(viewport={'width': 1400, 'height': 900}); await ctx.route('**/*', handler)
    await ctx.add_init_script(ROLAR)
    pg = await ctx.new_page(); pg.on('pageerror', lambda e: erros.append(str(e)))
    await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
    await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(700)
    f = await pg.evaluate(FILA)
    checar([x[0] for x in f] == [0, 1, 2, 3, 4], f'PC: ficha, Anotações e Quadro na fila, Livros fora ({f})')
    checar(all(b_[1] >= a[1] + a[2] for a, b_ in zip(f, f[1:])), 'PC: uma embaixo da outra, sem encavalar')
    checar(await pg.evaluate(ATIVA) == 0 and await pg.evaluate('scrollY') == 0, 'PC: abre na página 1, no topo')
    checar(await pg.evaluate("getComputedStyle(document.querySelectorAll('.sheet')[1]).contentVisibility") == 'auto', 'PC: página fora da tela não é desenhada')

    # rolando: passa da 1 pra 2, com as duas na tela no meio do caminho
    await pg.evaluate("window.__ev=[];addEventListener('sk:pagina',(e)=>__ev.push([e.detail.pagina,!!e.detail.rolando]))")
    hist = await pg.evaluate('history.length')
    await pg.mouse.move(700, 500)
    await pg.mouse.wheel(0, 380); await pg.wait_for_timeout(350)
    f = await pg.evaluate(FILA)
    checar(f[0][1] + f[0][2] > 100 and f[1][1] < 800, f'PC: no meio da passagem as duas aparecem ({f[:2]})')
    checar(await rolar_ate(pg, 1), 'PC: rolar abre a página 2')
    checar(await pg.evaluate(MENU) == 1, 'PC: o menu marca a página 2')
    checar(await pg.evaluate('__ev') == [[1, True]], f"PC: a troca avisa as outras partes ({await pg.evaluate('__ev')})")
    await pg.wait_for_timeout(900)
    checar(await pg.evaluate('history.length') == hist, 'PC: rolar não cria passos no voltar')

    # os campos de qualquer página funcionam e salvam
    campos = await pg.evaluate("[0,1,2].map((i)=>[...document.querySelectorAll('.sheet')[i].querySelectorAll('input[data-f]:not([type=checkbox]):not([type=number]):not([readonly]),textarea[data-f]')].map((e)=>e.dataset.f).filter(Boolean)[0])")
    for i, c in enumerate(campos):
        await pg.evaluate(f'showPage({i})'); await pg.wait_for_timeout(200)
        await pg.locator(f'.sheet >> nth={i}').locator(f'[data-f="{c}"]').first.fill(f'Teste {i}')
    await pg.wait_for_timeout(1200)
    salvo = await pg.evaluate("localStorage.getItem('cpr-ficha-v1')")
    checar(all(f'Teste {i}' in salvo for i in range(3)), f'PC: campos das 3 páginas salvam ({campos})')

    # o menu leva até a página, encostada no topo
    for i in (3, 1, 2):
        await pg.click('#btn-menu'); await pg.wait_for_timeout(250)
        await pg.click(f'#menu .tab >> nth={i}'); await pg.wait_for_timeout(350)
        checar(await pg.evaluate(ATIVA) == i and abs(await pg.evaluate(FORA, i)) <= 2, f'PC: o menu leva até a página {i + 1} (fora {await pg.evaluate(FORA, i)} px)')

    # voltar: volta pro ponto da página em que estava, não pro começo dela
    await pg.mouse.move(700, 500); await pg.mouse.wheel(0, 200); await pg.wait_for_timeout(400)
    antes = await pg.evaluate(FORA, 2)
    await pg.click('#btn-menu'); await pg.wait_for_timeout(250); await pg.click('#menu .tab >> nth=0'); await pg.wait_for_timeout(600)
    await pg.go_back(); await pg.wait_for_timeout(600)
    checar(await pg.evaluate(ATIVA) == 2 and abs(await pg.evaluate(FORA, 2) - antes) <= 3, f'PC: o voltar volta pro mesmo ponto da página 3 ({antes} → {await pg.evaluate(FORA, 2)})')

    # zoom com a rodinha: fica no ponto do mouse, na página que está embaixo dele; e a janela mudar não troca de página
    await pg.evaluate('showPage(1)'); await pg.wait_for_timeout(300)
    await pg.mouse.move(700, 500); m0 = await pg.evaluate(MEIO, 1)
    await pg.keyboard.down('Control')
    for _ in range(5):
        await pg.mouse.wheel(0, -100); await pg.wait_for_timeout(100)
    await pg.keyboard.up('Control'); await pg.wait_for_timeout(350)
    m1 = await pg.evaluate(MEIO, 1)
    checar(await pg.evaluate('zoomMode') == 'manual' and await pg.evaluate(ATIVA) == 1 and abs(m1 - m0) < 0.1, f'PC: o zoom continua no mesmo ponto da página 2 ({m0:.2f} → {m1:.2f})')
    checar(await pg.evaluate("(()=>{const l=document.querySelector('.rola-lado'),r=l.getBoundingClientRect();if(l.hidden||Math.abs(r.bottom-innerHeight)>1)return false;l.scrollLeft=120;return true})()"), 'PC: com zoom, a barra de rolar de lado fica no pé da tela')
    await pg.wait_for_timeout(150)
    checar(abs(await pg.evaluate("document.querySelector('.stage').scrollLeft") - 120) <= 2, 'PC: e ela rola a ficha de lado')
    await pg.keyboard.press('Control+0'); await pg.wait_for_timeout(300)
    checar(await pg.evaluate(ATIVA) == 1 and abs(await pg.evaluate(FORA, 1)) <= 2, 'PC: Ctrl+0 encaixa a página 2 de volta')
    await pg.set_viewport_size({'width': 1100, 'height': 700}); await pg.wait_for_timeout(500)
    checar(await pg.evaluate(ATIVA) == 1 and abs(await pg.evaluate(FORA, 1)) <= 3, f'PC: mudar a janela não sai da página 2 ({await pg.evaluate(FORA, 1)} px)')
    await pg.set_viewport_size({'width': 1400, 'height': 900}); await pg.wait_for_timeout(400)

    # o Quadro: chegando pela rolagem ele descansa (não prende a rodinha nem risca); tocar põe em uso
    checar(await pg.evaluate(RISCOS) == 0, 'PC: o Quadro ainda não foi riscado')
    await pg.mouse.move(700, 500)
    checar(await rolar_ate(pg, 4), 'PC: rolando chega no Quadro')
    checar(await pg.evaluate(CAPA), 'PC: o Quadro chega em repouso')
    await pg.wait_for_timeout(500)
    checar(await rolar_ate(pg, 3, -120), 'PC: a rodinha em cima do Quadro continua rolando as páginas')
    checar(await pg.evaluate(RISCOS) == 0, 'PC: passar pelo Quadro não risca')
    await rolar_ate(pg, 4); await pg.wait_for_timeout(400)
    await pg.click('.qd-capa'); await pg.wait_for_timeout(200)
    checar(not await pg.evaluate(CAPA) and await pg.evaluate(RISCOS) == 0, 'PC: o clique que põe em uso não risca')
    r = await pg.evaluate("(()=>{const r=document.querySelector('#qd-palco').getBoundingClientRect();return [r.left+r.width/2,Math.min(innerHeight-120,r.top+r.height/2)]})()")
    await pg.mouse.move(*r); await pg.mouse.down(); await pg.mouse.move(r[0] + 60, r[1] + 30, steps=4); await pg.mouse.up(); await pg.wait_for_timeout(200)
    checar(await pg.evaluate(RISCOS) > 0, 'PC: em uso, o Quadro desenha')
    await pg.evaluate('showPage(0)'); await pg.wait_for_timeout(300)
    checar(await pg.evaluate(CAPA), 'PC: saindo do Quadro ele volta ao repouso')
    await pg.evaluate('showPage(4)'); await pg.wait_for_timeout(300)
    checar(not await pg.evaluate(CAPA), 'PC: aberto pelo menu, o Quadro já vem em uso')

    # no papel: cada página da ficha inteira, sem o espaço que separa elas na tela
    await pg.emulate_media(media='print')
    papel = await pg.evaluate("[0,1,2].map((i)=>{const s=document.querySelectorAll('#stage > .scaler')[i],c=getComputedStyle(s);return [c.display,c.marginTop,getComputedStyle(s.querySelector('.sheet')).contentVisibility]})")
    await pg.emulate_media(media='screen')
    checar(papel == [['block', '0px', 'visible']] * 3, f'PC: impressão igual a antes ({papel})')

    # Livros: o leitor sozinho, e a fila volta depois
    await pg.evaluate('showPage(5)'); await pg.wait_for_timeout(500)
    checar(await pg.evaluate("document.body.classList.contains('reading')") and [x[0] for x in await pg.evaluate(FILA)] == [5], 'PC: Livros é o leitor, sem a fila por baixo')
    await pg.evaluate('showPage(2)'); await pg.wait_for_timeout(400)
    checar(len(await pg.evaluate(FILA)) == 5 and abs(await pg.evaluate(FORA, 2)) <= 2, 'PC: saindo dos Livros a fila volta')
    await ctx.close()


async def celular(b, erros):
    ctx = await b.new_context(viewport={'width': 393, 'height': 852}, is_mobile=True, has_touch=True, device_scale_factor=2); await ctx.route('**/*', handler)
    await ctx.add_init_script(ROLAR)
    pg = await ctx.new_page(); pg.on('pageerror', lambda e: erros.append(str(e)))
    await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
    await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(700)
    checar(await pg.evaluate(ATIVA) == 0 and [x[0] for x in await pg.evaluate(FILA)] == [0, 1, 2, 3, 4], 'celular: página 1 aberta, as outras embaixo')
    # em pé a ficha abre no tamanho de leitura; na página inteira cabem várias na tela: tocar numa amplia aquela
    await pg.click('.zmc button:has-text("Página inteira")'); await pg.wait_for_timeout(400)
    f = await pg.evaluate(FILA)
    await pg.touchscreen.tap(200, f[1][1] + f[1][2] / 2); await pg.wait_for_timeout(500)
    checar(await pg.evaluate("zoomMode") == 'manual' and 0.69 < await pg.evaluate('zoomVal') < 0.71 and await pg.evaluate(ATIVA) == 1, 'celular: tocar na página 2 amplia a página 2')
    # ampliada e rolada de lado, as Anotações continuam na tela
    await pg.evaluate("document.querySelector('.stage').scrollLeft=300"); await pg.wait_for_timeout(200)
    x = await pg.evaluate("document.querySelectorAll('#stage > .scaler')[3].getBoundingClientRect().left")
    checar(0 <= x <= 20, f'celular: com a ficha rolada de lado, as Anotações ficam na tela (x {x:.0f})')
    await pg.click('.zmc button:has-text("Página inteira")'); await pg.wait_for_timeout(400)
    checar(await pg.evaluate("zoomMode") == 'fit' and await pg.evaluate(ATIVA) == 1 and abs(await pg.evaluate(FORA, 1)) <= 2, 'celular: Página inteira volta pra página 2')

    # virar o aparelho não troca de página
    for i in (2, 3):
        await pg.evaluate(f'showPage({i})'); await pg.wait_for_timeout(300)
        await pg.set_viewport_size({'width': 852, 'height': 393}); await pg.wait_for_timeout(900)
        checar(await pg.evaluate("document.body.classList.contains('land')") and await pg.evaluate(ATIVA) == i and abs(await pg.evaluate(FORA, i)) <= 6,
               f'celular: deitou, continua na página {i + 1} (fora {await pg.evaluate(FORA, i)} px)')
        await pg.set_viewport_size({'width': 393, 'height': 852}); await pg.wait_for_timeout(900)
        checar(await pg.evaluate(ATIVA) == i and abs(await pg.evaluate(FORA, i)) <= 6, f'celular: em pé de novo, página {i + 1} (fora {await pg.evaluate(FORA, i)} px)')

    # arrastar o dedo de verdade: passa pelas páginas e atravessa o Quadro sem riscar
    cdp = await ctx.new_cdp_session(pg)

    async def arrastar(dy, y=600):
        for k in range(13):
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove' if k else 'touchStart', 'touchPoints': [{'x': 196, 'y': y + dy * k / 12}]})
            await pg.wait_for_timeout(16)
        await pg.wait_for_timeout(120)
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); await pg.wait_for_timeout(300)
    await pg.evaluate('showPage(0)'); await pg.wait_for_timeout(300)
    onde = await pg.evaluate("(()=>{const e=document.elementFromPoint(196,600);return e?e.tagName+'.'+e.className:''})()")
    vistas = []
    for _ in range(14):
        await arrastar(-300); a = await pg.evaluate(ATIVA)
        if a not in vistas:
            vistas.append(a)
    checar(vistas == sorted(vistas) and vistas[-1] == 4, f'celular: arrastando passa pelas páginas até o Quadro ({vistas}, dedo em {onde}, rolagem {await pg.evaluate("scrollY")})')
    fim = await pg.evaluate('scrollY')
    await arrastar(300, 400)
    checar(await pg.evaluate('scrollY') < fim - 150 and await pg.evaluate(RISCOS) == 0, 'celular: o dedo em cima do Quadro rola a página e não risca')
    await ctx.close()


async def mestre(b, erros):
    # o mestre sem ficha aberta escolhe a ficha na página dela; Anotações e Quadro continuam em sequência
    ctx = await b.new_context(viewport={'width': 1400, 'height': 900}); await ctx.route('**/*', handler)
    await ctx.add_init_script(ROLAR)
    pg = await ctx.new_page(); pg.on('pageerror', lambda e: erros.append(str(e)))
    await pg.goto('https://ficha.test/index.html#u=gm&login=1'); await pg.wait_for_timeout(1500)
    await pg.click('.sk-escolha.mestre'); await pg.wait_for_timeout(400)
    await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(500)
    checar([x[0] for x in await pg.evaluate(FILA)] == [0], f'mestre sem ficha: só a escolha de ficha ({await pg.evaluate(FILA)})')
    await pg.evaluate('showPage(3)'); await pg.wait_for_timeout(400)
    checar([x[0] for x in await pg.evaluate(FILA)] == [3, 4] and await pg.evaluate("document.querySelector('#cm-escolha-ficha').hidden"), 'mestre sem ficha: Anotações e Quadro em sequência')
    await ctx.close()


MODO = "sequencia.modo()"
MARCADO = "[...document.querySelectorAll('.cm-paginas [data-modo]')].filter((b)=>b.getAttribute('aria-pressed')==='true').map((b)=>b.dataset.modo).join()"
CONTA = "document.querySelector('.toolbar .cm-conta').click()"


async def escolher(pg, modo):
    # no menu da conta, que abre também pra quem não entrou
    await pg.evaluate(CONTA); await pg.wait_for_timeout(700)
    await pg.click(f'.cm-paginas [data-modo={modo}]'); await pg.wait_for_timeout(300)
    checar(await pg.evaluate(MARCADO) == modo and await pg.is_visible('#cm-conta-painel'), f'menu da conta: {modo} fica marcado, com o menu aberto')
    await pg.evaluate(CONTA); await pg.wait_for_timeout(300)


async def modos(b, erros, cel):
    # quem nunca escolheu: separadas, como sempre foi; a escolha no menu da conta troca sem sair da página e fica no aparelho
    tela = {'width': 393, 'height': 852} if cel else {'width': 1400, 'height': 900}
    n = 'celular' if cel else 'PC'
    ctx = await b.new_context(viewport=tela, is_mobile=cel, has_touch=cel); await ctx.route('**/*', handler)
    pg = await ctx.new_page(); pg.on('pageerror', lambda e: erros.append(str(e)))
    await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
    await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(700)
    checar(await pg.evaluate(MODO) == 'separadas' and [x[0] for x in await pg.evaluate(FILA)] == [0], f'{n}: sem escolher, uma página por vez ({await pg.evaluate(FILA)})')
    if not cel:
        await pg.mouse.move(700, 500); await pg.mouse.wheel(0, 1500); await pg.wait_for_timeout(400)
        checar(await pg.evaluate(ATIVA) == 0, 'PC: separadas, rolar não troca de página')
    for i in (1, 4, 3, 2):
        await pg.evaluate(f'showPage({i})'); await pg.wait_for_timeout(250)
        checar([x[0] for x in await pg.evaluate(FILA)] == [i] and await pg.evaluate('scrollY') == 0, f'{n}: separadas, só a página {i + 1}')
        if i == 4:
            checar(not await pg.evaluate(CAPA), f'{n}: separadas, o Quadro já vem em uso')
    await pg.locator('.sheet >> nth=2').locator('[data-f="CIBERÁUDIO 1"]').first.evaluate("(e)=>{e.value='olho';e.dispatchEvent(new Event('input',{bubbles:true}))}")
    await pg.evaluate(CONTA); await pg.wait_for_timeout(700)
    checar(await pg.evaluate(MARCADO) == 'separadas', f'{n}: o menu da conta mostra Separadas marcada')
    await pg.evaluate(CONTA); await pg.wait_for_timeout(300)
    if cel:
        await pg.set_viewport_size({'width': 852, 'height': 393}); await pg.wait_for_timeout(800)
        checar([x[0] for x in await pg.evaluate(FILA)] == [2], 'celular: separadas, deitar continua na página 3')
        await pg.set_viewport_size(tela); await pg.wait_for_timeout(800)

    await escolher(pg, 'rolar')
    checar(await pg.evaluate(MODO) == 'rolar' and len(await pg.evaluate(FILA)) == 5, f'{n}: escolhendo no menu, as páginas entram em sequência')
    checar(await pg.evaluate(ATIVA) == 2 and abs(await pg.evaluate(FORA, 2)) <= 2, f'{n}: e continua na página 3 ({await pg.evaluate(FORA, 2)} px)')
    await pg.evaluate("(()=>{const r=document.querySelectorAll('#stage > .scaler')[3].getBoundingClientRect();window.scrollBy({top:r.top-120,behavior:'instant'})})()")
    await escolher(pg, 'separadas')
    checar(await pg.evaluate(ATIVA) == 3 and [x[0] for x in await pg.evaluate(FILA)] == [3], f'{n}: de volta a separadas, fica na página que estava na tela ({await pg.evaluate(ATIVA)})')
    await escolher(pg, 'rolar')
    await pg.evaluate('window.scrollTo(0,999999)'); await pg.wait_for_timeout(500)
    checar(await pg.evaluate(ATIVA) == 4 and await pg.evaluate(CAPA), f'{n}: rolando, o Quadro chega em repouso')
    await escolher(pg, 'separadas')
    checar(await pg.evaluate(ATIVA) == 4 and not await pg.evaluate(CAPA), f'{n}: trocando pra separadas no Quadro, ele fica em uso')
    await escolher(pg, 'rolar')
    await pg.wait_for_timeout(900)
    checar(await pg.evaluate("window.__fichaLocal()['CIBERÁUDIO 1']") == 'olho', f'{n}: trocar de jeito não mexe na ficha')
    await pg.reload(); await pg.wait_for_timeout(1300)
    checar(await pg.evaluate(MODO) == 'rolar' and await pg.evaluate("document.querySelector('#stage').classList.contains('rolar')"), f'{n}: a escolha fica guardada no aparelho')
    await ctx.close()


async def main():
    erros = []
    async with async_playwright() as p:
        b = await lancar(p)
        await pc(b, erros)
        await celular(b, erros)
        await mestre(b, erros)
        await modos(b, erros, False)
        await modos(b, erros, True)
        await b.close()
    print('errors', erros)

asyncio.run(main())
