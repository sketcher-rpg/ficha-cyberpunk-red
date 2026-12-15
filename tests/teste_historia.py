import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
sys.argv=['x','ok']

T = "(s)=>[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length).map(e=>e.innerText.replace(/\\s+/g,' ').trim())"
async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width':1400,'height':900}); await ctx.route('**/*', handler)
        errs=[]
        async def pg(u):
            x = await ctx.new_page(); x.on('pageerror', lambda e: errs.append(u+' '+str(e)))
            await x.goto(f'https://ficha.test/index.html#u={u}&login=1'); await x.wait_for_timeout(1300); return x
        gm = await pg('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(500)
        await gm.click('button:has-text("Nova sessão")'); await gm.fill('label:has-text("Nome da campanha") input', 'Noites de Cromo')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        code = await gm.evaluate("document.querySelector('.cm-codigo.grande span').textContent")
        p1 = await pg('p1')
        await p1.click('.sk-escolha.player'); await p1.wait_for_timeout(300)
        await p1.fill('.cm-in-codigo', code); await p1.click('#comu button:has-text("Buscar sessão")'); await p1.wait_for_timeout(1200)
        await p1.click('#comu button:has-text("Solicitar entrada")'); await p1.wait_for_timeout(1200)
        await gm.bring_to_front(); await gm.wait_for_timeout(600)
        await gm.click('#comu button:has-text("Aprovar")'); await gm.wait_for_timeout(900)
        await p1.bring_to_front(); await p1.wait_for_timeout(900)
        await p1.click('#comu button:has-text("Entrar na sala")'); await p1.wait_for_timeout(1500)
        await p1.fill('[data-f="NOME"]', 'Kira Navalha') if False else None
        await p1.evaluate(IR_FICHA); await p1.wait_for_timeout(800)
        await p1.fill('[data-f="NOME"]', 'Kira Navalha'); await p1.wait_for_timeout(2500)
        print('p1 marca antes:', await p1.evaluate(T, '.cm-marca'))
        await gm.bring_to_front()
        await gm.bring_to_front()
        await gm.locator("#comu button").filter(has_text="Abrir sala").first.click(); await gm.wait_for_timeout(1500)
        await gm.evaluate("__comuAbrir('historia')"); await gm.wait_for_timeout(500)  # a sala abre em Perfis
        print('aba:', await gm.evaluate("[__comuEstado.sec, [...document.querySelectorAll('.cm-tabs button')].map(b=>b.textContent.trim()).join('|')]"))
        await gm.wait_for_timeout(600); await gm.screenshot(path='tests/saida/h_vazio.png')
        v = await gm.evaluate("(()=>{const r=document.querySelector('.cm-qvista').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()")
        # texto
        await gm.click('.cm-qdb[data-f="texto"]'); await gm.wait_for_timeout(200)
        await gm.evaluate("window.__lg=[]; const o=HTMLTextAreaElement.prototype.remove; HTMLTextAreaElement.prototype.remove=function(){window.__lg.push('remove '+new Error().stack.split('\\n').slice(1,4).join('|'));return o.call(this)}; const rc0=Element.prototype.replaceChildren; Element.prototype.replaceChildren=function(...a){if(this.classList&&this.classList.contains('cm-qtabua'))window.__lg.push('rc '+new Error().stack.split('\\n').slice(2,7).map(x=>x.trim().slice(3,60)).join('|'));return rc0.apply(this,a)}; document.addEventListener('focusout',e=>window.__lg.push('focusout '+e.target.className+' -> '+(e.relatedTarget&&e.relatedTarget.className)),true)")
        await gm.mouse.click(v[0]+220, v[1]+120); await gm.wait_for_timeout(300)
        print('log', await gm.evaluate("window.__lg"))
        print('editor?', await gm.evaluate("[__comuEstado.qFerr, __comuEstado.escreve, !!document.querySelector('.cm-qeditor'), document.activeElement.className, document.elementFromPoint(%d,%d).className]" % (v[0]+220, v[1]+120)))
        await gm.keyboard.type('Noite 1: o grupo chegou em Watson.'); await gm.keyboard.press('Control+Enter'); await gm.wait_for_timeout(800)
        # desenho
        await gm.click('.cm-qdb[data-f="lapis"]'); await gm.wait_for_timeout(200)
        await gm.click('.cm-qcor[aria-label="Cor #cf2b21"]')
        await gm.mouse.move(v[0]+300, v[1]+330); await gm.mouse.down()
        for i in range(20): await gm.mouse.move(v[0]+300+i*15, v[1]+330+ (i%5)*8)
        await gm.mouse.up(); await gm.wait_for_timeout(800)
        # imagem
        await gm.set_input_files('.cm-qdoca input[type=file]', 'src/publico/exemplo/mapa-exemplo.jpg'); await gm.wait_for_timeout(2500)
        print('itens gm:', await gm.evaluate("__comuEstado.d.quadro.map(q=>q.tipo)"))
        # fundo escuro
        await gm.click('.cm-qzfundo'); await gm.wait_for_timeout(300)
        await gm.click('.jn .cm-qfp:has-text("Rede")'); await gm.click('.jn button:has-text("Salvar")'); await gm.wait_for_timeout(800)
        await gm.click('.cm-qdb[data-f="mover"]'); await gm.wait_for_timeout(300)
        await gm.screenshot(path='tests/saida/h_gm.png')
        await gm.click('.cm-qdb[data-f="lapis"]'); await gm.wait_for_timeout(300); await gm.screenshot(path='tests/saida/h_gm_lapis.png'); await gm.click('.cm-qdb[data-f="mover"]')
        # player
        await p1.bring_to_front(); await p1.evaluate("__comuAbrir('historia')"); await p1.wait_for_timeout(1500)
        print('itens p1:', await p1.evaluate("__comuEstado.d.quadro.map(q=>q.tipo)"), await p1.evaluate("getComputedStyle(document.querySelector('.cm-qtabua')).getPropertyValue('--q-fundo')"))
        v2 = await p1.evaluate("(()=>{const r=document.querySelector('.cm-qvista').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()")
        # o player só marca e usa o laser (texto, desenho, borracha e imagem são do mestre)
        doca = await p1.evaluate("[...document.querySelectorAll('.cm-qdoca .cm-qdb')].map(b=>b.dataset.f)")
        print('doca p1:', doca)
        if doca != ['mover', 'marca', 'laser']: print('FALHOU: o player só tem Mover, Marcar e Laser', doca)
        await p1.click('.cm-qdb[data-f="marca"]'); await p1.mouse.click(v2[0]+500, v2[1]+80); await p1.wait_for_timeout(900)
        marca = await p1.evaluate("(__comuEstado.d.quadro.find(q=>q.tipo==='marca')||{}).autor")
        print('marca do p1:', marca, await p1.evaluate("document.querySelectorAll('.cm-q-marca').length"))
        if marca != 'p1': print('FALHOU: o player marca um ponto')
        await p1.click('.cm-qdb[data-f="laser"]')
        await p1.mouse.move(v2[0]+300, v2[1]+300); await p1.mouse.down()
        for i in range(8): await p1.mouse.move(v2[0]+300+i*20, v2[1]+300+i*6)
        laser = await p1.evaluate("document.querySelectorAll('.cm-qlaser path').length")
        await p1.mouse.up(); await p1.wait_for_timeout(1700)
        depois = await p1.evaluate("document.querySelectorAll('.cm-qlaser path').length")
        print('laser:', laser, '->', depois, '| no quadro:', await p1.evaluate("__comuEstado.d.quadro.map(q=>q.tipo).join()"))
        if laser != 1 or depois != 0: print('FALHOU: o laser aparece e some sozinho')
        # p1 tenta arrastar o texto do mestre: não pode
        await p1.click('.cm-qdb[data-f="mover"]'); await p1.wait_for_timeout(200)
        el = await p1.evaluate("(()=>{const e=[...document.querySelectorAll('.cm-q-texto')].find(x=>x.textContent.includes('Watson'));const r=e.getBoundingClientRect();return [r.x+20,r.y+10, e.className]})()")
        await p1.mouse.move(el[0], el[1]); await p1.mouse.down(); await p1.mouse.move(el[0]+120, el[1]+80, steps=5); await p1.mouse.up(); await p1.wait_for_timeout(600)
        print('p1 moveu do mestre?', el[2], await p1.evaluate("__comuEstado.d.quadro.find(q=>q.texto&&q.texto.includes('Watson')).x"))
        # mestre move a marca do player
        await gm.bring_to_front(); await gm.wait_for_timeout(800)
        el = await gm.evaluate("(()=>{const e=document.querySelector('.cm-q-marca .cm-qmarca-alvo');const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")
        antes = await gm.evaluate("__comuEstado.d.quadro.find(q=>q.tipo==='marca').x")
        await gm.mouse.move(el[0], el[1]); await gm.mouse.down(); await gm.mouse.move(el[0]+100, el[1]+60, steps=5); await gm.mouse.up(); await gm.wait_for_timeout(800)
        depois = await gm.evaluate("__comuEstado.d.quadro.find(q=>q.tipo==='marca').x")
        print('mestre moveu a marca do player:', antes, '->', depois)
        if not depois > antes: print('FALHOU: o mestre mexe na marca do player')
        # o mestre vê como player (Ferramentas) e volta
        await gm.click('.cm-tab[data-sec="ferramentas"]'); await gm.wait_for_timeout(300)
        await gm.click('.cm-fm-como'); await gm.wait_for_timeout(600)
        como = await gm.evaluate("""[__comuEstado.mestre, !document.querySelector('.cm-como').hidden, [...document.querySelectorAll('.cm-qdoca .cm-qdb')].map(b=>b.dataset.f).join(),
          document.querySelector('.cm-tab[data-sec="ferramentas"]').hidden]""")
        print('vendo como player:', como)
        if como != [False, True, 'mover,marca,laser', True]: print('FALHOU: ver como player', como)
        n0 = await gm.evaluate("__comuEstado.d.quadro.length")
        await gm.click('.cm-qdb[data-f="marca"]'); await gm.mouse.click(v[0]+600, v[1]+200); await gm.wait_for_timeout(600)
        if await gm.evaluate("__comuEstado.d.quadro.length") != n0: print('FALHOU: vendo como player, nada é gravado')
        await gm.screenshot(path='tests/saida/h_como_player.png')
        await gm.click('.cm-como button'); await gm.wait_for_timeout(600)
        volta = await gm.evaluate("[__comuEstado.mestre, document.querySelector('.cm-como').hidden, document.querySelectorAll('.cm-qdoca .cm-qdb').length]")
        print('de volta:', volta)
        if volta != [True, True, 7]: print('FALHOU: voltar pro mestre', volta)
        await p1.bring_to_front(); await p1.wait_for_timeout(800)
        await p1.screenshot(path='tests/saida/h_p1.png')
        print('sino p1:', await p1.evaluate("document.querySelector('#comu .cm-sino .cm-n').textContent"))
        # o que sobrou das versões antigas: o mapa e os recados do mural; o mestre leva pro quadro
        sid = await gm.evaluate("__comuEstado.sess.id")
        await gm.evaluate("""(()=>{const sid=%r, st=__FAKE.store;
          st['mestres/gm/sessoes/'+sid+'/conteudo/mapa']={cidade:'Watson',img:'d047cb35c00e6aebc7ce5a6dd96966ae',autor:'gm',ts:5};
          st['sessoes/'+sid+'/mural/m1']={autor:'p1',texto:'Alguém viu o caminhão no cais?',ts:10,reacoes:{gm:'🔥'}};
          st['sessoes/'+sid+'/mural/m2']={autor:'gm',mestre:true,texto:'Encontro amanhã às 22h.',ts:20};
          st['sessoes/'+sid+'/comentarios/c1']={post:'m1',autor:'gm',texto:'Era da Arasaka.',ts:11};
          st['sessoes/'+sid+'/denuncias/p1']={itens:[{tipo:'post',alvo:'m2',ts:30}],ts:30};
          __FAKE.save();})()""" % sid)
        await p1.bring_to_front(); await p1.reload(); await p1.wait_for_timeout(1500)
        print('p1 sem botões do mestre:', await p1.evaluate("[...document.querySelectorAll('#comu .cm-qlug button')].map(b=>b.textContent)"))
        await gm.bring_to_front(); await gm.evaluate("__comuEstado.d.muralAntigo=null; __comuAbrir('npcs')"); await gm.wait_for_timeout(300)
        await gm.evaluate("__comuAbrir('historia')"); await gm.wait_for_timeout(1500)
        bts = await gm.evaluate("[...document.querySelectorAll('#comu .cm-qlug button')].map(b=>b.textContent)")
        print('botões do mestre:', bts)
        if not any('recados antigos' in x and '(2)' in x for x in bts) or not any('mapa antigo' in x for x in bts): print('FALHOU: faltam os botões do mapa e dos recados antigos')
        await gm.click('#comu button:has-text("Pôr os recados antigos")'); await gm.wait_for_timeout(300); await gm.click('.cfm .ok'); await gm.wait_for_timeout(2500)
        await gm.click('#comu button:has-text("Pôr o mapa antigo")'); await gm.wait_for_timeout(1500)
        await gm.screenshot(path='tests/saida/h_antigos.png')
        st = await gm.evaluate("__FAKE.store")
        textos = [v.get('texto') for k, v in st.items() if k.startswith('sessoes/%s/quadro/' % sid) and v.get('tipo') == 'texto']
        sobrou = [k for k in st if any(k.startswith('sessoes/%s/%s/' % (sid, c)) for c in ('mural', 'comentarios', 'denuncias'))]
        print('recados no quadro:', [t for t in textos if 'cais' in t or '22h' in t], '| sobrou do mural:', sobrou)
        if not any('Ana' in t and 'cais' in t and 'Arasaka' in t for t in textos) or not any(t.startswith('Mestre: Encontro') for t in textos): print('FALHOU: recados antigos não foram pro quadro')
        if sobrou: print('FALHOU: o mural antigo não foi apagado', sobrou)
        mapa = st.get('mestres/gm/sessoes/%s/conteudo/mapa' % sid) or {}
        img = [k for k, v in st.items() if k.startswith('sessoes/%s/quadro/' % sid) and v.get('img') == 'd047cb35c00e6aebc7ce5a6dd96966ae']
        print('mapa antigo:', mapa.get('cidade'), mapa.get('img'), img)
        if mapa.get('img') or not img or mapa.get('cidade') != 'Watson': print('FALHOU: mapa antigo')
        bts = await gm.evaluate("[...document.querySelectorAll('#comu .cm-qlug button')].map(b=>b.textContent)")
        print('botões depois:', bts)
        if any('antigo' in x for x in bts): print('FALHOU: botões das coisas antigas continuam')
        print('errors', errs)
        await b.close()
asyncio.run(main())
