"""Bonecos (nucleo/bonecos.js): a Criação rápida já vem com um sorteado, trocar mostra outro, a escolha sobrevive a
recarregar no meio, vai pra ficha (só o nome, nunca a imagem) e continua depois de salvar e recarregar. A foto da pessoa
entra no lugar do boneco e nunca é trocada por um; ficha que já existia não ganha boneco sozinha."""
import asyncio
import io
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)


FICHA = "(()=>{const f=__fichaLocal();return [f.__boneco||'',(f.__img||'').slice(0,11),f.PAPEL||'']})()"
QUAL = "(s)=>{const i=document.querySelector(s);return i&&i.src?(BONECOS.find(b=>bonecoUrl(b.id)===i.src)||{id:'outra'}).id:''}"
VISIVEL = "(s)=>{const e=document.querySelector(s);return !!e&&e.getClientRects().length>0}"
ULTIMO = "[...document.querySelectorAll('.sk-cria-passos li:not(.sk-cria-passo-mais) button')].pop().click()"
CRIA, CARTA = '.sk-cria-boneco img', '#portrait-img'


async def main():
    erros = []
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 900})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: erros.append(str(e)))

        async def abrir():
            await pg.goto('about:blank')
            await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1300)
            if await pg.evaluate(VISIVEL, '#comu'):
                await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(500)

        async def pronto():
            await pg.click('#btn-menu'); await pg.wait_for_timeout(250)
            await pg.click('#btn-criar'); await pg.wait_for_timeout(500)
            await pg.evaluate(ULTIMO); await pg.wait_for_timeout(2000)

        async def preencher():
            await pg.click('.sk-cria-rodape .pri'); await pg.wait_for_timeout(700)
            if await pg.query_selector('.cfm .ok'):
                await pg.click('.cfm .ok')
            await pg.wait_for_timeout(900)

        await abrir()
        lista = await pg.evaluate("[BONECOS.length,new Set(BONECOS.map(b=>b.id)).size,new Set(BONECOS.map(b=>bonecoUrl(b.id))).size]")
        checar(lista[0] >= 30 and len(set(lista)) == 1, f'pelo menos 30 bonecos, todos diferentes: {lista}')
        volta = await pg.evaluate("(()=>{let x=BONECOS[0].id;const v=new Set();for(let i=0;i<BONECOS.length;i++){v.add(x);x=trocarBoneco(x)}return [v.size===BONECOS.length,x===BONECOS[0].id]})()")
        checar(volta == [True, True], f'trocando, passa por todos e volta pro primeiro: {volta}')
        checar(await pg.evaluate("bonecoUrl('um-que-saiu')===bonecoUrl('um-que-saiu')&&bonecoUrl('um-que-saiu').startsWith('data:image/svg+xml')"), 'boneco tirado da lista: aparece outro, sempre o mesmo')
        sorteio = await pg.evaluate("[...new Set(Array.from({length:60},()=>sortearBoneco()))].length")
        checar(sorteio > 10, f'o sorteio varia: {sorteio} em 60')

        # ficha que já existia, sem foto: continua sem nada
        await pg.fill('[data-f="NOME"]', 'Antiga'); await pg.wait_for_timeout(900)
        await abrir()
        checar(await pg.evaluate(FICHA) == ['', '', ''] and not await pg.evaluate(VISIVEL, '#boneco-trocar') and not await pg.evaluate(VISIVEL, CARTA), 'ficha que já existia não ganha boneco sozinha')

        # Criação rápida: vem um, troca, e recarregar no meio não perde
        await pg.click('#btn-menu'); await pg.wait_for_timeout(250); await pg.click('#btn-criar'); await pg.wait_for_timeout(500)
        await pg.evaluate("document.querySelector('.sk-cria-opc[aria-label=\"Solo\"]').click()"); await pg.wait_for_timeout(300)
        await pg.evaluate(ULTIMO); await pg.wait_for_timeout(2000)
        um = await pg.evaluate(QUAL, CRIA)
        checar(um not in ('', 'outra'), f'o Pronto já mostra um boneco: {um}')
        await pg.click('.sk-cria-boneco button'); await pg.wait_for_timeout(200)
        dois = await pg.evaluate(QUAL, CRIA)
        checar(dois not in ('', 'outra', um), f'Trocar mostra outro: {dois}')
        await abrir(); await pronto()
        checar(await pg.evaluate(QUAL, CRIA) == dois, 'recarregar no meio da criação mantém o boneco escolhido')
        await preencher()
        f = await pg.evaluate(FICHA)
        checar(f == [dois, '', 'Solo'], f'a ficha guarda só o nome do boneco: {f}')
        checar(await pg.evaluate(QUAL, CARTA) == dois and await pg.evaluate(VISIVEL, CARTA), 'o boneco aparece no retrato da ficha')
        await pg.screenshot(path=os.path.join(SAIDA, 'bonecos-ficha.png'))

        # salvar e recarregar, trocar na própria ficha
        await abrir()
        checar(await pg.evaluate(QUAL, CARTA) == dois and await pg.evaluate(FICHA) == f, 'depois de recarregar continua o mesmo')
        await pg.click('#boneco-trocar'); await pg.wait_for_timeout(900)
        tres = await pg.evaluate(QUAL, CARTA)
        checar(tres not in ('', 'outra', dois) and (await pg.evaluate(FICHA))[0] == tres, f'o botão no canto do retrato troca e salva: {tres}')

        # a foto da pessoa entra no lugar e nunca é trocada
        png = io.BytesIO(); Image.new('RGB', (40, 40), (20, 120, 60)).save(png, 'PNG')
        await pg.set_input_files('#portrait-file', {'name': 'eu.png', 'mimeType': 'image/png', 'buffer': png.getvalue()}); await pg.wait_for_timeout(1200)
        minha = await pg.evaluate('__fichaLocal().__img')
        f = await pg.evaluate(FICHA)
        checar(f[:2] == ['', 'data:image/'] and not await pg.evaluate(VISIVEL, '#boneco-trocar'), f'pôr a foto tira o boneco e o botão de trocar: {f}')
        await abrir()
        checar(await pg.evaluate("document.querySelector('#portrait-img').src") == minha, 'a foto continua depois de recarregar')
        await pronto()
        checar(not await pg.evaluate(VISIVEL, '.sk-cria-boneco'), 'com foto na ficha, a criação não oferece boneco')
        await pg.evaluate("__criacaoRapida.estado().boneco='moicano'")  # nem com um que sobrou na criação
        await pg.click('.sk-cria-passos li:first-child button'); await pg.wait_for_timeout(1800)
        await pg.evaluate("document.querySelector('.sk-cria-opc[aria-label=\"Fixer\"]').click()"); await pg.wait_for_timeout(300)
        await pg.evaluate(ULTIMO); await pg.wait_for_timeout(2000)
        await preencher()
        f = await pg.evaluate(FICHA)
        checar(f == ['', 'data:image/', 'Fixer'] and await pg.evaluate('__fichaLocal().__img') == minha, f'gerar outro personagem na mesma ficha não troca a foto: {f}')
        # os dois juntos (outro aparelho mandou): a foto ganha
        await pg.evaluate("__fichaAplicar({...collect(),__boneco:'visor'},['__boneco'])"); await pg.wait_for_timeout(200)
        checar(await pg.evaluate("[document.querySelector('#portrait-img').src,collect().__img,retratoDe(collect())]") == [minha] * 3, 'foto e boneco na mesma ficha: vale a foto')
        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    print('\ntudo certo' if not falhas else f'\nFALHOU: {len(falhas)}')
    sys.exit(1 if falhas else 0)


asyncio.run(main())
