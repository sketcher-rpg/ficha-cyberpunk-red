"""Anotações: abrir arquivo .txt e a cor da caneta.
.txt: cada arquivo vira uma página com o nome dele, sem mexer nas que já existem (a página em branco é aproveitada); entra
como texto puro (nada vira HTML, nem o nome do arquivo); acento certo em UTF-8, UTF-16 e no ANSI do Bloco de Notas antigo;
o que não cabe no navegador não entra, avisa e deixa tudo como estava; vazio e arquivo que não é texto avisam.
Caneta: a cor marcada vale pro que for digitado, continua ao mudar de linha, corrigir no meio da palavra não troca a cor,
com texto selecionado pinta só ele, o círculo cromático dá qualquer cor, e tudo continua depois de recarregar e no backup."""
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


CHAVE = "Object.keys(localStorage).find(k=>/notas/.test(k))||'cpr-notas-v2'"
GRAVAR = "(d)=>{localStorage.setItem(" + CHAVE + ",JSON.stringify(d))}"
GUARDADO = "JSON.parse(localStorage.getItem(" + CHAVE + "))"
TITULOS = "[...document.querySelectorAll('#np-abas .tm-aba span')].map(b=>b.textContent)"
LINHAS = "[...document.querySelectorAll('#npedit > div')].map(d=>d.textContent)"
# cada pedaço de texto da página com a cor gravada (a letra da página, grafite no claro, conta como a normal)
CORES = """(()=>{const o=[],w=document.createTreeWalker(document.querySelector('#npedit'),NodeFilter.SHOW_TEXT);
  while(w.nextNode()){const t=w.currentNode.textContent.replace(/\\u00a0/g,' '),p=getComputedStyle(w.currentNode.parentElement).color,c=p===getComputedStyle(document.querySelector('#npedit')).color?'rgb(223, 230, 238)':p;
    if(o.length&&o[o.length-1][1]===c)o[o.length-1][0]+=t;else o.push([t,c])}return o})()"""
CURSOR = """([linha,pos])=>{const d=document.querySelectorAll('#npedit > div')[linha],w=document.createTreeWalker(d,NodeFilter.SHOW_TEXT);let n,p=pos;
  while((n=w.nextNode())){if(p<=n.length){getSelection().collapse(n,p);return}p-=n.length}}"""
NORMAL, CIANO, AMARELO = 'rgb(223, 230, 238)', 'rgb(77, 225, 255)', 'rgb(255, 210, 63)'


def arq(nome, dados):
    return {'name': nome, 'mimeType': 'text/plain', 'buffer': dados}


async def abrir(pg, d=None):
    await pg.goto('https://ficha.test/index.html#solo=1'); await pg.wait_for_timeout(1200)
    await pg.evaluate(IR_FICHA); await pg.wait_for_timeout(300)
    if d:
        await pg.evaluate(GRAVAR, d)
    await recarregar(pg)


async def recarregar(pg):
    await pg.reload(); await pg.wait_for_timeout(1200)
    await pg.evaluate("showPage(3)"); await pg.wait_for_timeout(400)


async def main():
    erros = []
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, reduced_motion='reduce')
        await ctx.route('**/*', handler)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: erros.append(str(e)))
        await abrir(pg, {'cur': 0, 'pages': [{'html': '<div>minha nota</div>', 'imgs': [], 'title': 'Antiga'}]})

        # ---------- .txt ----------
        async def carregar(*a):
            await pg.set_input_files('#notes-txt', list(a)); await pg.wait_for_timeout(500)
        texto = 'Ação no cais\r\n\r\n  recuo & <b>não é negrito</b>\r\n<img src=x onerror="window.__furou=1">\r\n'
        await carregar(arq('Diário da Kira.txt', texto.encode('utf-8')))
        t, l = await pg.evaluate(TITULOS), await pg.evaluate(LINHAS)
        checar(t == ['Antiga', 'Diário da Kira'], f'o arquivo vira uma página com o nome dele, e a antiga continua: {t}')
        checar([x.replace('\u00a0', ' ') for x in l] == ['Ação no cais', '', '  recuo & <b>não é negrito</b>', '<img src=x onerror="window.__furou=1">'], f'texto puro, linha por linha: {l}')
        checar(await pg.evaluate("!window.__furou && !document.querySelector('#npedit img, #npedit b')"), 'nada do arquivo vira HTML')
        await carregar(arq('ansi.txt', 'Ação às três'.encode('cp1252')), arq('dezesseis.TXT', 'Coração'.encode('utf-16')))
        g = await pg.evaluate(GUARDADO)
        checar([x['html'] for x in g['pages'][2:]] == ['<div>Ação às três</div>', '<div>Coração</div>'], f'acento certo no ANSI e no UTF-16, um arquivo por página: {[x["html"] for x in g["pages"][2:]]}')
        checar(g['pages'][0]['html'] == '<div>minha nota</div>', 'a anotação que já existia não mudou')
        await carregar(arq('<img src=x onerror=window.__furou=1>.txt', b'nome ruim'))
        checar(await pg.evaluate("!window.__furou && !document.querySelector('#np-abas img')"), 'o nome do arquivo também é só texto')
        n = len(await pg.evaluate(TITULOS))
        await carregar(arq('vazio.txt', b''), arq('foto.txt', b'\x89PNG\x00\x00\x01'))
        av = await txt(pg, '.jn .jn-vazio') or ''
        checar('vazio.txt: está vazio' in av and 'foto.txt: não é um arquivo de texto' in av and len(await pg.evaluate(TITULOS)) == n, f'vazio e não-texto avisam e não entram: {av}')
        await pg.keyboard.press('Escape')
        # grande: cabe; grande demais: avisa e nada muda
        await carregar(arq('longo.txt', ('linha de campanha\n' * 20000).encode()))
        checar(await pg.evaluate("document.querySelectorAll('#npedit > div').length") == 20000, 'um texto de 20 mil linhas entra inteiro')
        antes = await pg.evaluate("localStorage.getItem(" + CHAVE + ")")
        await carregar(arq('gigante.txt', b'x' * 9_000_000)); await pg.wait_for_timeout(800)
        av = await txt(pg, '.jn .jn-vazio') or ''
        checar('não cabe' in av and await pg.evaluate("localStorage.getItem(" + CHAVE + ")") == antes, f'o que não cabe avisa e as anotações ficam iguais: {av}')
        checar(not await pg.evaluate("Object.keys(localStorage).some(k=>/folga/.test(k))"), 'o teste de espaço não deixa sobra')
        await pg.keyboard.press('Escape')
        await recarregar(pg)
        checar(len(await pg.evaluate(TITULOS)) == n + 1, 'recarregar mantém as páginas carregadas')
        # sem espaço ao digitar: a barra de baixo diz que não salvou
        await pg.evaluate("(()=>{let s='x'.repeat(1e6);while(s.length>50){try{localStorage.setItem('cheio'+Math.random(),s)}catch{s=s.slice(s.length/2|0)}}})()")
        await pg.click('#np-title'); await pg.keyboard.type(' mais'); await pg.evaluate("document.querySelector('#npedit').append('y'.repeat(5000))"); await pg.wait_for_timeout(900)
        st = await txt(pg, '#tm-st-salvo')
        checar('não salvou' in (st or ''), f'navegador cheio: a barra avisa em vez de dizer salvo: {st}')

        # ---------- caneta ----------
        await pg.evaluate("localStorage.clear()")
        await abrir(pg, {'cur': 0, 'pages': [{'html': '', 'imgs': []}]})
        await carregar(arq('unico.txt', b'so este'))
        checar(await pg.evaluate(TITULOS) == ['unico'], 'a página em branco é aproveitada')
        await pg.evaluate(GRAVAR, {'cur': 0, 'pages': [{'html': '', 'imgs': []}]}); await recarregar(pg)
        await pg.click('#npedit'); await pg.keyboard.type('um ')
        checar(await pg.evaluate("document.querySelector('#npedit').innerHTML.includes('style')") is False, 'na cor normal o texto fica sem estilo, como antes')
        await pg.click('.tm-pc[aria-label=Ciano]'); await pg.keyboard.type('dois'); await pg.keyboard.press('Enter'); await pg.keyboard.type('tres')
        await pg.wait_for_timeout(100)
        c = await pg.evaluate(CORES)
        checar(c == [['um ', NORMAL], ['doistres', CIANO]], f'escolher a cor vale pro que vem depois, e na linha de baixo: {c}')
        await pg.click('.tm-pc[aria-label=Amarelo]')
        await pg.evaluate(CURSOR, [0, 0]); await pg.wait_for_timeout(100); await pg.keyboard.type('zero '); await pg.wait_for_timeout(100)
        c = await pg.evaluate(CORES)
        checar(c[0] == ['zero ', AMARELO], f'mudar o cursor de lugar mantém a cor da caneta: {c}')
        await pg.evaluate(CURSOR, [1, 2]); await pg.wait_for_timeout(100); await pg.keyboard.type('RR'); await pg.wait_for_timeout(100)
        c = await pg.evaluate(CORES)
        checar(c[-1] == ['doistrRRes', CIANO], f'corrigir no meio da palavra continua na cor dela: {c}')
        await pg.click('.tm-pc[aria-label=Normal]')
        await pg.keyboard.press('End'); await pg.wait_for_timeout(100); await pg.keyboard.type(' fim'); await pg.wait_for_timeout(100)
        c = await pg.evaluate(CORES)
        checar(c[-1] == [' fim', NORMAL], f'voltar pra normal no fim de um texto colorido: {c}')
        # selecionado: pinta só ele
        await pg.evaluate("(()=>{const r=document.createRange();r.selectNodeContents(document.querySelectorAll('#npedit > div')[1]);getSelection().removeAllRanges();getSelection().addRange(r)})()")
        await pg.wait_for_timeout(100); await pg.click('.tm-pc[aria-label=Rosa]'); await pg.wait_for_timeout(100)
        c = await pg.evaluate(CORES)
        checar(c[-1] == ['trRRes fim', 'rgb(255, 122, 200)'] and await pg.evaluate("document.querySelector('.tm-pc.on').getAttribute('aria-label')") == 'Normal', f'com seleção pinta só o selecionado e a caneta não muda: {c}')
        # círculo cromático: a borda da direita é 90 graus, saturação cheia
        await pg.evaluate(CURSOR, [1, 10]); await pg.click('.tm-pc-roda'); await pg.wait_for_timeout(150)
        r = await pg.evaluate("(()=>{const q=(s)=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.top,r.width,r.height]};return [q('.tm-disco'),q('.tm-tela'),q('.tm-brilho')]})()")
        d, tl, br = r
        await pg.screenshot(path=os.path.join(SAIDA, 'anotacoes-caneta.png'))
        await pg.mouse.move(d[0] + d[2] / 2, d[1] + d[3] / 2); await pg.mouse.down()
        await pg.mouse.move(d[0] + d[2] + 20, d[1] + d[3] / 2, steps=4); await pg.mouse.up()
        livre = await txt(pg, '.tm-amostra span')
        await pg.mouse.click(br[0] + br[2] / 2, br[1] + br[3] / 2)
        meio = await txt(pg, '.tm-amostra span')
        checar(livre in ('#80ff00', '#7fff00', '#81ff00') and meio in ('#408000', '#3f8000', '#407f00', '#408100', '#418100'), f'o círculo dá a cor de onde solta e a barra escurece: {livre} → {meio}')
        await pg.keyboard.press('Escape')
        checar(await pg.evaluate("document.querySelector('#tm-roda').hidden && document.activeElement.id==='npedit'"), 'Esc fecha o círculo e o cursor continua no texto')
        await pg.keyboard.type(' livre'); await pg.wait_for_timeout(900)
        c = await pg.evaluate(CORES)
        esp = 'rgb(%d, %d, %d)' % tuple(int(meio[i:i + 2], 16) for i in (1, 3, 5))
        checar(c[-1] == [' livre', esp], f'a cor livre escreve: {c[-1]}')
        limpo = await pg.evaluate("__backup.lerBackup(JSON.stringify(__backup.montarBackup())).notas.pages[0].html")
        checar(esp in limpo and CIANO in limpo, 'as cores passam pela limpeza do backup')
        await recarregar(pg)
        checar(await pg.evaluate(CORES) == c, 'recarregar mantém as cores do texto')
        checar(await pg.evaluate("document.querySelector('.tm-pc-roda').classList.contains('on')"), 'a caneta continua na cor livre depois de recarregar')
        # no papel, cor clara escurece
        await pg.evaluate("buildPrintPages()")
        pap = await pg.evaluate("[...document.querySelectorAll('#print-root .npedit [style]')].map(e=>e.style.color).filter(Boolean)")
        checar(pap and CIANO not in pap and AMARELO not in pap, f'na impressão as cores claras escurecem: {pap}')

        # ---------- celular ----------
        for nome, w, h in (('em pé', 360, 740), ('deitado', 852, 393)):
            cel = await b.new_context(viewport={'width': w, 'height': h}, screen={'width': w, 'height': h}, is_mobile=True, has_touch=True, device_scale_factor=2, reduced_motion='reduce')
            await cel.route('**/*', handler)
            m = await cel.new_page(); m.on('pageerror', lambda e: erros.append(str(e)))
            await abrir(m, {'cur': 0, 'pages': [{'html': '<div>x</div>', 'imgs': [], 'title': 'Kira'}]})
            await m.tap('.tm-pc-roda'); await m.wait_for_timeout(200)
            q = await m.evaluate("""(()=>{const t=document.querySelector('.tm-tela').getBoundingClientRect(),dentro=(e)=>{const r=e.getBoundingClientRect();return r.left>=t.left&&r.right<=t.right+1&&r.top>=t.top&&r.bottom<=t.bottom+1};
              return {larg:document.documentElement.scrollWidth,cores:[...document.querySelectorAll('.tm-pc')].every(dentro),roda:dentro(document.querySelector('#tm-roda')),disco:dentro(document.querySelector('.tm-disco')),
              menor:Math.min(...[...document.querySelectorAll('.tm-pc')].map(e=>Math.round(e.getBoundingClientRect().width))),
              txt:(()=>{const b=document.querySelector('#nt-txt');return b.scrollWidth<=b.clientWidth+1&&dentro(b)})()}})()""")
            checar(q['larg'] <= w and q['cores'] and q['roda'] and q['disco'] and q['txt'] and q['menor'] >= 20, f'{nome}: cores, círculo e botão .txt cabem na tela: {q}')
            await m.screenshot(path=os.path.join(SAIDA, f'anotacoes-caneta-{w}.png'))
            await cel.close()

        checar(not erros, f'sem erros na página: {erros[:3]}')
        await b.close()
    if FALHAS:
        print('FALHOU:', len(FALHAS)); sys.exit(1)
    print('TUDO OK')

asyncio.run(main())
