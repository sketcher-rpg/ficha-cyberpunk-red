"""Criação rápida: as opções. Cada opção (escolha e linha de roleta do mestre) tem a seta ▾, que abre embaixo o "Sobre"
dela e o que mais vai pra ficha; quem monta a criação vê também o lápis ✏️ (muda o nome, o Sobre e o que vai pra
ficha ali mesmo; trocar o nome acompanha nas condições das etapas; "Tirar a opção") e um + no fim da lista (põe mais
uma e já abre pra editar). A mesa (lápis do mestre na sessão e o player sem lápis) está em teste_criacao_mesa.py."""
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


CLICA = "(s)=>{const e=document.querySelector(s);if(!e)throw new Error('sem '+s);e.click()}"
ESCOLHA = """(()=>{const c=__criacaoDados.local(),e=c.etapas.find(x=>x.id==='papel');return e.blocos.find(b=>b.id==='papel').opcoes})()"""


async def clica(pg, sel, espera=250):
    await pg.evaluate(CLICA, sel); await pg.wait_for_timeout(espera)


async def main():
    erros = []
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1200, 'height': 900})
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
        await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(400)
        await pg.click('#btn-menu'); await pg.wait_for_timeout(250)
        await pg.click('#btn-criar'); await pg.wait_for_timeout(1200)

        n = await pg.evaluate("[document.querySelectorAll('.sk-cria-opcw').length,document.querySelectorAll('.sk-cria-mini.lapis').length,document.querySelectorAll('.sk-cria-novo').length]")
        checar(n == [13, 13, 2], f'cada opção com seta e lápis, e um + no fim de cada lista: {n}')
        checar(await pg.evaluate("!!document.querySelector('.sk-cria-passo-mais button')"), 'o mestre vê o + no fim dos passos')

        # ---------- a seta ----------
        await clica(pg, '[aria-label="Mais sobre: Rockerboy"]')
        mais = await pg.evaluate("[document.querySelector('.sk-cria-mais').textContent,document.querySelector('[aria-label=\"Mais sobre: Rockerboy\"]').getAttribute('aria-expanded')]")
        checar('Vai pra ficha' in mais[0] and 'Impacto Carismático' in mais[0] and mais[1] == 'true', f'a seta abre o que a opção põe na ficha: {mais}')
        await clica(pg, '[aria-label="Mais sobre: Rockerboy"]')
        checar(await pg.evaluate("!document.querySelector('.sk-cria-mais')"), 'a seta de novo fecha')
        await clica(pg, '[aria-label="Mais sobre: Ratos de Rua"]')
        checar('No lápis' in await pg.evaluate("document.querySelector('.sk-cria-mais').textContent"), 'opção sem nada: a dica do lápis (pra quem monta)')

        # ---------- o lápis: nome novo acompanha nas condições ----------
        await clica(pg, '.sk-cria-opc[aria-label="Solo"]')
        await clica(pg, '[aria-label="Editar: Solo"]')
        await pg.fill('[aria-label="Nome da opção"]', 'Solo Veterano')
        await pg.fill('[aria-label="Sobre a opção"]', 'Mercenário | com pipe')
        await clica(pg, '.sk-cria-mais.editar .pri', 400)
        ops = await pg.evaluate(ESCOLHA)
        solo = [o for o in ops if o.startswith('Solo')]
        checar(solo == ['Solo Veterano | HABILIDADE DO PAPEL = Consciência de Combate | NIVEL = 4 | SOBRE = Mercenário / com pipe'], f'o lápis salva nome e Sobre (sem quebrar as barras): {solo}')
        cond = await pg.evaluate("__criacaoDados.local().etapas.find(e=>e.id==='lp-solo').conds[0].valores")
        nav = await pg.evaluate("[...document.querySelectorAll('.sk-cria-passos span')].map(s=>s.textContent)")
        checar(cond == ['Solo Veterano'] and 'Lifepath do Solo' in nav, f'trocar o nome acompanha na condição da etapa e a marcada continua: {cond} {nav}')
        sobre = await pg.evaluate("[document.querySelector('.sk-cria-mais')?.textContent||'',document.querySelector('[aria-label=\"Mais sobre: Solo Veterano\"]').getAttribute('aria-expanded')]")
        checar('Mercenário / com pipe' in sobre[0] and sobre[1] == 'true', f'depois de salvar, a seta fica aberta mostrando o Sobre: {sobre}')

        # ---------- o + e tirar ----------
        await clica(pg, '[aria-label="Pôr opção: Papel"]', 400)
        novo = await pg.evaluate("[document.querySelector('[aria-label=\"Nome da opção\"]')?.value,(%s).at(-1)]" % ESCOLHA)
        checar(novo == ['Nova opção', 'Nova opção'], f'o + põe mais uma opção e já abre pra editar: {novo}')
        await pg.fill('[aria-label="Nome da opção"]', 'Corpo')
        await clica(pg, '.sk-cria-mais.editar .pri', 400)
        checar(await pg.evaluate("!!document.querySelector('.sk-cria-opc[aria-label=\"Corpo\"]')"), 'a opção nova aparece na lista')
        await clica(pg, '[aria-label="Editar: Corpo"]')
        await clica(pg, '.sk-cria-mais.editar .sk-cria-bt:nth-child(2)', 300)
        await clica(pg, '.cfm-bg .ok', 400)
        checar(await pg.evaluate("!document.querySelector('.sk-cria-opc[aria-label=\"Corpo\"]') && !(%s).includes('Corpo')" % ESCOLHA), '"Tirar a opção" tira')

        await clica(pg, '[aria-label="Pôr opção: Papel"]', 400)
        await clica(pg, '.sk-cria-mais.editar .sk-cria-bt:nth-child(3)', 400)
        checar(not any(o == 'Nova opção' for o in await pg.evaluate(ESCOLHA)), 'Cancelar logo depois do + não deixa a "Nova opção" na lista')

        # ---------- o + dos passos: etapa nova do mestre, aberta no Configurar ----------
        await clica(pg, '.sk-cria-passo-mais button', 600)
        nova = await pg.evaluate("""(()=>{const a=document.activeElement;return {foco:a&&a.getAttribute('aria-label'),valor:a&&a.value,
          cfg:!!document.querySelector('.sk-cria-ed-abas'),ult:__criacaoDados.local().etapas.at(-1).nome}})()""")
        checar(nova == {'foco': 'Nome da etapa', 'valor': 'Nova etapa', 'cfg': True, 'ult': 'Nova etapa'}, f'o + dos passos põe uma etapa nova e abre no Configurar, no nome dela: {nova}')
        await pg.keyboard.type('Implantes'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(300)
        await clica(pg, '.sk-cria-rodape .sk-cria-bt:not(.pri)', 600)
        nav = await pg.evaluate("[...document.querySelectorAll('.sk-cria-passos li:not(.sk-cria-passo-mais) span')].map(s=>s.textContent)")
        checar(nav[-2:] == ['Implantes', 'Pronto'], f'a etapa nova vira passo antes do Pronto: {nav}')
        dica = await pg.evaluate("(()=>{document.querySelectorAll('.sk-cria-passos li button')[0].click();return new Promise(r=>setTimeout(()=>r(document.querySelector('[aria-label=\"Nome do personagem\"]')?.placeholder),1500))})()")
        checar(dica == 'Opcional', f'o nome do personagem diz "Opcional": {dica}')

        # ---------- recarregar ----------
        await pg.reload(); await pg.wait_for_timeout(1200)
        checar(any(o.startswith('Solo Veterano') for o in await pg.evaluate(ESCOLHA)), 'fica salvo no aparelho')

        checar(not erros, f'sem erros na página: {erros[:3]}')
        await b.close()
    if FALHAS:
        print('FALHOU:', len(FALHAS)); sys.exit(1)
    print('TUDO OK')

asyncio.run(main())
