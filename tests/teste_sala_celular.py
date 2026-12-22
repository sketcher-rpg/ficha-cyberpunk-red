"""A sala da Comunidade no celular: o aviso não cobre o Enviar do chat (nem a barra de cima), as abas do player cabem na
largura e a beirada esmaece quando sobra aba, e as ferramentas da História ficam embaixo do quadro, sem cobrir ele."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
from sala_teste import Ponte, ligar_sala  # noqa: E402

falhas = []
R = "const R=(s)=>{const e=[...document.querySelectorAll(s)].find((x)=>x.getClientRects().length);return e?e.getBoundingClientRect():null};"
BATE = "const bate=(a,b)=>!!a&&!!b&&a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1;"


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHOU ') + msg)
    if not ok:
        falhas.append(msg)


async def main():
    ponte = Ponte()
    await ponte.iniciar()
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 360, 'height': 740}, is_mobile=True, has_touch=True)
        await ctx.route('**/*', handler)
        await ligar_sala(ctx, None, ponte)
        erros = []

        async def nova(u):
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
            await pg.route_web_socket('wss://sala.test/**', ponte.rota(pg, u))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1'); await pg.wait_for_timeout(1300)
            return pg

        async def ir(pg, sec):
            await pg.bring_to_front(); await pg.evaluate(f"__comuAbrir('{sec}')"); await pg.wait_for_timeout(500)

        gm = await nova('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa do celular')
        await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        code = await txt(gm, '.cm-codigo.grande span')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1500)
        p1 = await nova('p1')
        await p1.click('.sk-escolha.player'); await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)

        # ---------- aviso ----------
        await ir(p1, 'perfil')
        await p1.click('#comu button:has-text("Salvar perfil")'); await p1.wait_for_timeout(500)
        await ir(p1, 'chat')
        a = await p1.evaluate("(()=>{" + R + BATE + "const t=R('.cm-toast');return {tem:!!t,env:!!R('.cm-chat-envio'),campo:bate(t,R('.cm-chat-envio')),topo:bate(t,R('.cm-top'))}})()")
        checar(a == {'tem': True, 'env': True, 'campo': False, 'topo': False}, f'o aviso não cobre o campo do chat nem a barra de cima: {a}')

        # ---------- abas ----------
        MEDE = "(()=>{const t=document.querySelector('.cm-tabs');return [t.scrollWidth-t.clientWidth,t.classList.contains('cm-mais-e'),t.classList.contains('cm-mais-d')]})()"
        m = await p1.evaluate(MEDE)
        checar(m[0] <= 1 and not m[1] and not m[2], f'as cinco abas do player cabem numa tela de 360: {m}')
        await ir(gm, 'historia'); m = await gm.evaluate(MEDE)
        checar(m == [m[0], False, True] and m[0] > 4, f'pro mestre, sobra aba à direita e a beirada avisa: {m}')
        await ir(gm, 'perfil'); m = await gm.evaluate(MEDE)
        v = await gm.evaluate("(()=>{" + R + "return R('.cm-tab.on').right<=R('.cm-interruptor').left+1})()")
        checar(m[1] and v, f'a última aba aberta aparece inteira, fora de baixo do Mestre, e a beirada esmaece à esquerda: {m} {v}')
        await gm.evaluate("document.querySelector('.cm-tabs').scrollLeft=0"); await gm.wait_for_timeout(200)
        await gm.evaluate("dispatchEvent(new Event('focus'))"); await gm.wait_for_timeout(800)
        checar(await gm.evaluate("document.querySelector('.cm-tabs').scrollLeft") < 5, 'quem rolou as abas com o dedo não é puxado de volta')

        # ---------- quadro ----------
        QUADRO = ("(()=>{" + R + BATE + "const v=R('.cm-qvista'),c=R('.cm-qcena'),d=R('.cm-qlado'),z=R('.cm-qzoomb'),m=R('.cm-qvazio-cel');"
                  "return {cobre:bate(d,v),cabe:d.bottom<=c.bottom+1&&d.right<=c.right+1,larg:v.width/c.width>.95,alt:v.height,zoom:z.bottom<=v.bottom+1,"
                  "vazio:m?m.left>=v.left&&m.right<=v.right&&m.bottom<=z.top:null}})()")
        await ir(gm, 'historia'); q = await gm.evaluate(QUADRO)
        checar(not q['cobre'] and q['cabe'] and q['larg'] and q['zoom'], f'as ferramentas ficam fora do quadro: {q}')
        checar(q['vazio'] is True, 'o recado do quadro vazio cabe inteiro na tela')
        await gm.tap('.cm-qmaisb'); await gm.wait_for_timeout(200)
        await gm.tap('.cm-qdb[data-f="lapis"]'); await gm.wait_for_timeout(200)
        q = await gm.evaluate(QUADRO)
        checar(not q['cobre'] and q['cabe'] and q['alt'] > 180 and q['vazio'] is None, f'com o Mais e as cores abertos, ainda sobra quadro e o recado sai da frente: {q}')
        await gm.tap('.cm-qmaisb'); await gm.tap('.cm-qdb[data-f="mover"]')
        await ir(p1, 'historia'); q = await p1.evaluate(QUADRO)
        checar(not q['cobre'] and q['vazio'] is True, f'o player também vê o quadro livre: {q}')

        # ---------- deitado ----------
        await gm.bring_to_front(); await gm.set_viewport_size({'width': 800, 'height': 360}); await gm.wait_for_timeout(700)
        q = await gm.evaluate(QUADRO)
        n = await gm.evaluate("[...document.querySelectorAll('.cm-qdoca .cm-qdb')].filter(b=>b.offsetParent).length")
        checar(not q['cobre'] and q['cabe'] and q['vazio'] is True and n == 14, f'deitado, as 14 ferramentas ficam numa fileira embaixo: {n} {q}')

        print('erros:', erros)
        await b.close()
    ponte.proc.stdin.close()
    await ponte.proc.wait()
    sys.exit(1 if falhas or erros else 0)

asyncio.run(main())
