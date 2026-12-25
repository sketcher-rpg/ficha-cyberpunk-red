"""Aba História com as ferramentas do Quadro da ficha (scripts/comunidade/historia-ferramentas.js), pelo servidor da sala:
o mestre tem Mão, Laço, Link, Nota, Desfazer/Refazer, Limpar tudo, cor livre, desenho do fundo e tela cheia; a borracha
apaga só o pedaço por onde passa; o quadro cresce pros lados; a imagem carregada tem bordinha preta; tudo chega no
player (que continua só com Mover, Marcar e Laser); nada é gravado no Firestore. No celular, a segunda coluna de
ferramentas abre no Mais e dois dedos dão zoom sem deixar risco."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
from sala_teste import Ponte, ligar_sala  # noqa: E402

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHOU ') + msg)
    if not ok:
        falhas.append(msg)


# ponto do quadro -> ponto da tela
PONTO = "([x,y])=>{const r=document.querySelector('.cm-qmundo').getBoundingClientRect(),z=__comuEstado.qz;return [r.left+x*z,r.top+y*z]}"
Q = "__comuEstado.d.quadro"
QUADRO_FS = "Object.keys(JSON.parse(localStorage.getItem('fakefs')||'{}')).filter(k=>/^sessoes\\/[^/]+\\/quadro\\//.test(k)||/conteudo\\/quadro$/.test(k)).sort()"


async def arrastar(pg, pts):
    await pg.mouse.move(*await pg.evaluate(PONTO, pts[0])); await pg.mouse.down()
    for p in pts[1:]:
        await pg.mouse.move(*await pg.evaluate(PONTO, p), steps=5)
    await pg.mouse.up(); await pg.wait_for_timeout(350)


async def clicar(pg, p):
    await pg.mouse.click(*await pg.evaluate(PONTO, p)); await pg.wait_for_timeout(300)


async def ferr(pg, f):
    await pg.click(f'.cm-qdb[data-f="{f}"]'); await pg.wait_for_timeout(150)


async def main():
    ponte = Ponte()
    await ponte.iniciar()
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.route('**/*', handler)
        await ligar_sala(ctx, None, ponte)
        erros = []

        async def nova(u, c=ctx):
            pg = await c.new_page()
            pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
            await pg.route_web_socket('wss://sala.test/**', ponte.rota(pg, u))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_timeout(1300)
            return pg

        gm = await nova('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa do quadro')
        await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1500)
        p1 = await nova('p1')
        await p1.click('.sk-escolha.player'); await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate("__comuAbrir('historia')"); await p1.wait_for_timeout(500)
        await gm.bring_to_front(); await gm.evaluate("__comuAbrir('historia')"); await gm.wait_for_timeout(700)
        fs0 = await gm.evaluate(QUADRO_FS)

        # ---------- a barra ----------
        doca = await gm.evaluate("[...document.querySelectorAll('.cm-qdoca .cm-qdb')].filter(b=>b.offsetParent).map(b=>b.dataset.f)")
        checar(doca == ['mover', 'mao', 'texto', 'nota', 'lapis', 'borracha', 'marca', 'laser', 'imagem', 'limpar', 'laco', 'link', 'desfazer', 'refazer'], f'o mestre tem todas as ferramentas: {doca}')
        fil = await gm.evaluate("""(()=>{const m=new Map();for(const b of document.querySelectorAll('.cm-qdoca .cm-qdb')){if(!b.offsetParent)continue;const y=Math.round(b.getBoundingClientRect().top);m.set(y,(m.get(y)||[]).concat(b.dataset.f))}
            return [...m].sort((a,b)=>a[0]-b[0]).map(x=>x[1].join('+'))})()""")
        checar(fil == ['mover+mao', 'texto+nota', 'lapis+borracha', 'marca+laser', 'imagem+limpar', 'laco+link', 'desfazer+refazer'], f'em fileiras de duas, na ordem certa: {fil}')
        dp = await p1.evaluate("[...document.querySelectorAll('.cm-qdoca .cm-qdb')].map(b=>b.dataset.f)")
        checar(dp == ['mover', 'marca', 'laser'], f'o player continua só com Mover, Marcar e Laser: {dp}')
        cabe = await gm.evaluate("""(()=>{const c=document.querySelector('.cm-qcena').getBoundingClientRect(),d=document.querySelector('.cm-qdoca').getBoundingClientRect();return d.top>=c.top&&d.bottom<=c.bottom})()""")
        checar(cabe, 'as ferramentas cabem na altura do quadro')
        l0 = await gm.evaluate("({...__comuEstado.qLim})")
        checar(l0['x0'] < 0 and l0['y0'] < 0 and l0['x1'] > 3200, f'o quadro cresceu pros lados, com sobra pra andar: {l0}')

        # ---------- desenhar e apagar só um pedaço ----------
        await ferr(gm, 'lapis')
        await arrastar(gm, [(700, 400), (1700, 400)])
        checar(await gm.evaluate(Q + '.length') == 1, 'um traço')
        await ferr(gm, 'borracha')
        await arrastar(gm, [(1200, 300), (1200, 500)])
        t = await gm.evaluate(Q + "[0]")
        xs = t['pts'][0::2]
        checar(t.get('cortes') and not any(1175 < x < 1225 for x in xs) and min(xs) < 720 and max(xs) > 1680, f'a borracha abriu um buraco no meio e o traço continua um só: {t.get("cortes")}')
        await p1.wait_for_timeout(200)
        checar(await p1.evaluate(Q + "[0].cortes") == t.get('cortes'), 'o player vê o mesmo buraco')
        await gm.keyboard.press('Control+z'); await gm.wait_for_timeout(400)
        checar(not (await gm.evaluate(Q + "[0].cortes") or []), 'Ctrl+Z fecha o buraco')
        await ferr(gm, 'refazer'); await gm.wait_for_timeout(300)
        checar(bool(await gm.evaluate(Q + "[0].cortes")), 'Refazer abre de novo')

        # ---------- nota, marca com número e link ----------
        await ferr(gm, 'nota'); await clicar(gm, (800, 800))
        await gm.keyboard.type('PISTA'); await gm.keyboard.press('Control+Enter'); await gm.keyboard.type('O cais 7 está vazio.'); await gm.keyboard.press('Enter'); await gm.wait_for_timeout(500)
        checar(await gm.evaluate("document.querySelectorAll('.cm-qnota').length") == 1, 'a nota aparece com a cara de holograma')
        await ferr(gm, 'marca'); await clicar(gm, (2000, 900)); await clicar(gm, (2300, 1300))
        n = await gm.evaluate(Q + ".filter(q=>q.tipo==='marca').map(q=>q.n)")
        checar(n == [1, 2], f'as marcas são numeradas: {n}')
        await ferr(gm, 'link')
        await clicar(gm, (900, 850)); await clicar(gm, (2000, 900))
        checar(await gm.evaluate("document.querySelectorAll('.cm-qlk').length") == 1, 'o link desenha a linha')
        await p1.bring_to_front(); await p1.wait_for_timeout(500)
        checar(await p1.evaluate("[document.querySelectorAll('.cm-qlk').length, document.querySelectorAll('.cm-qnota').length].join()") == '1,1', 'a nota e o link chegam no player')
        await gm.bring_to_front(); await gm.wait_for_timeout(300)

        # ---------- laço: pega, move tudo junto, pinta, duplica, apaga ----------
        antes = await gm.evaluate(Q)
        await ferr(gm, 'laco')
        await arrastar(gm, [(600, 250), (1800, 250), (1800, 1100), (600, 1100), (600, 260)])
        checar(await gm.evaluate("__comuEstado.qLaco && __comuEstado.qLaco.length") == 2, 'o laço pegou o traço e a nota')
        checar('2 itens' in (await txt(gm, '.cm-qselb') or ''), 'a barra da seleção diz quantos')
        await gm.click('.cm-qcor[aria-label="Cor #3fae5a"]'); await gm.wait_for_timeout(400)
        checar(await gm.evaluate(Q + ".find(q=>q.tipo==='traco').cor") == '#3fae5a', 'a cor pinta o que o laço pegou')
        await arrastar(gm, [(1500, 950), (1600, 1050)])
        dep = await gm.evaluate(Q)
        nota = lambda l: next(x for x in l if x.get('nota'))  # noqa: E731
        tr = lambda l: next(x for x in l if x['tipo'] == 'traco')  # noqa: E731
        dx, dt = nota(dep)['x'] - nota(antes)['x'], tr(dep)['pts'][0] - tr(antes)['pts'][0]
        checar(90 <= dx <= 110 and dx == dt, f'mover leva o traço e a nota juntos: {dx} {dt}')
        checar(next(x for x in dep if x.get('n') == 1)['x'] == next(x for x in antes if x.get('n') == 1)['x'], 'o que ficou fora do laço não anda')
        await gm.click('.cm-qselb button:has-text("Duplicar")'); await gm.wait_for_timeout(500)
        checar(await gm.evaluate(Q + '.length') == len(dep) + 2, 'duplicar')
        await gm.keyboard.press('Delete'); await gm.wait_for_timeout(500)
        checar(await gm.evaluate(Q + '.length') == len(dep), 'Delete apaga a cópia, que ficou selecionada')
        for _ in range(3):
            await gm.keyboard.press('Control+z'); await gm.wait_for_timeout(350)
        checar(nota(await gm.evaluate(Q))['x'] == nota(antes)['x'], 'desfazer até antes de mover')

        # ---------- imagem: bordinha preta ----------
        await gm.set_input_files('.cm-qdoca input[type=file]', 'src/publico/exemplo/mapa-exemplo.jpg'); await gm.wait_for_timeout(2500)
        som = await gm.evaluate("getComputedStyle(document.querySelector('.cm-q-imagem img')).boxShadow")
        checar('rgb(0, 0, 0)' in som and '5px' in som, f'a imagem tem a bordinha preta: {som}')

        meio = await gm.evaluate("""(()=>{const c=(s)=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]};
          const a=c('.cm-q-imagem'),b=c('.cm-qvista');return [Math.round(Math.abs(a[0]-b[0])),Math.round(Math.abs(a[1]-b[1]))]})()""")
        checar(max(meio) < 25, f'a imagem nasce no meio do que está na tela: {meio}')

        # ---------- desenho do fundo ----------
        await gm.click('.cm-qzfundo'); await gm.wait_for_timeout(300)
        await gm.click('.jn .cm-qdes:has-text("Hexágonos")'); await gm.click('.jn button:has-text("Salvar")'); await gm.wait_for_timeout(500)
        checar(await p1.evaluate("(__comuEstado.d.quadroConf||{}).des") == 'hex', 'o desenho do fundo chega no player')

        # ---------- mão, zoom, tela cheia ----------
        await ferr(gm, 'mao')
        c0 = await gm.evaluate(PONTO, (0, 0)); n0 = await gm.evaluate("JSON.stringify(%s)" % Q)
        await arrastar(gm, [(1000, 1000), (1300, 1200)])
        c1 = await gm.evaluate(PONTO, (0, 0))
        checar(c1[0] > c0[0] + 50 and await gm.evaluate("JSON.stringify(%s)" % Q) == n0, 'a Mão anda pela tela sem mexer em nada')
        await gm.click('.cm-qzcheia'); await gm.wait_for_timeout(500)
        r = await gm.evaluate("(()=>{const r=document.querySelector('.cm-qcena').getBoundingClientRect(),e=document.elementFromPoint(700,8);return [r.x,r.y,r.width,r.height,!!e.closest('.cm-qcena')]})()")
        checar(r == [0, 0, 1400, 900, True], f'tela cheia: só o quadro: {r}')
        await gm.keyboard.press('Escape'); await gm.wait_for_timeout(300)
        checar(not await gm.evaluate("document.querySelector('.cm-qcena').classList.contains('cm-qcheia')"), 'Esc sai da tela cheia')
        await gm.click('.cm-qzpct'); await gm.wait_for_timeout(400)
        dentro = await gm.evaluate("""(()=>{const v=document.querySelector('.cm-qvista').getBoundingClientRect();
          return [...document.querySelectorAll('.cm-qit')].every(e=>{const r=e.getBoundingClientRect();return r.left>=v.left-2&&r.right<=v.right+2&&r.top>=v.top-2&&r.bottom<=v.bottom+2})})()""")
        checar(dentro, 'o botão do zoom mostra tudo o que tem no quadro')

        # ---------- limpar e voltar ----------
        tudo = await gm.evaluate(Q + ".map(q=>q.id).sort()")
        await ferr(gm, 'limpar'); await gm.click('.cfm .ok'); await gm.wait_for_timeout(600)
        checar(await gm.evaluate(Q + '.length') == 0 and await p1.evaluate(Q + '.length') == 0, 'Limpar tudo esvazia pra mesa toda')
        await ferr(gm, 'desfazer'); await gm.wait_for_timeout(500)
        checar(await p1.evaluate(Q + ".map(q=>q.id).sort()") == tudo, 'Desfazer traz tudo de volta')
        checar(await gm.evaluate(QUADRO_FS) == fs0, 'nada foi gravado no Firestore')

        # ---------- celular ----------
        est = await ctx.storage_state()
        cel = await b.new_context(viewport={'width': 393, 'height': 852}, is_mobile=True, has_touch=True, storage_state=est)
        await cel.route('**/*', handler); await ligar_sala(cel, None, ponte)
        g2 = await nova('gm', cel)
        sid = await gm.evaluate("__comuEstado.sess.id")
        await g2.evaluate("(document.querySelector('.sk-escolha.mestre')||{click(){}}).click()"); await g2.wait_for_timeout(700)
        await g2.evaluate("(()=>{const b=[...document.querySelectorAll('#comu button')].find(b=>/Abrir sala|Entrar na sala|Mesa do quadro/.test(b.textContent));if(b)b.click()})()"); await g2.wait_for_timeout(1500)
        await g2.evaluate("__comuAbrir('historia')"); await g2.wait_for_timeout(800)
        checar(await g2.evaluate("(__comuEstado.sess||{}).id") == sid, 'o mestre abriu a mesma sala no celular')
        vis = "[...document.querySelectorAll('.cm-qdoca .cm-qdb')].filter(b=>b.offsetParent).length"
        checar(await g2.evaluate(vis) == 9, 'no celular, as quatro primeiras fileiras e o Mais')
        await g2.tap('.cm-qmaisb'); await g2.wait_for_timeout(300)
        checar(await g2.evaluate(vis) == 15, 'o Mais abre as outras')
        await g2.tap('.cm-qmaisb'); await g2.tap('.cm-qdb[data-f="lapis"]'); await g2.wait_for_timeout(200)
        q0, z0 = await g2.evaluate(Q + '.length'), await g2.evaluate('__comuEstado.qz')
        cdp = await cel.new_cdp_session(g2)
        v = await g2.evaluate("(()=>{const r=document.querySelector('.cm-qvista').getBoundingClientRect();return [r.x+r.width*.6,r.y+r.height*.4]})()")
        toque = lambda t, *ps: cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(ps)]})  # noqa: E731
        await toque('touchStart', (v[0], v[1]))
        await toque('touchStart', (v[0], v[1]), (v[0] + 40, v[1] + 40))
        for i in range(1, 9):
            await toque('touchMove', (v[0] - i * 6, v[1] - i * 6), (v[0] + 40 + i * 6, v[1] + 40 + i * 6)); await g2.wait_for_timeout(30)
        await toque('touchEnd'); await g2.wait_for_timeout(500)
        q1, z1 = await g2.evaluate(Q + '.length'), await g2.evaluate('__comuEstado.qz')
        checar(z1 > z0 * 1.5 and q1 == q0, f'dois dedos dão zoom e não deixam risco: {z0} → {z1}, {q0} → {q1}')
        print('errors', erros)
        await b.close()
    ponte.proc.stdin.close()
    await ponte.proc.wait()
    print('\ntudo certo' if not falhas else f'\n{len(falhas)} falha(s)')
    sys.exit(1 if falhas or erros else 0)

asyncio.run(main())
