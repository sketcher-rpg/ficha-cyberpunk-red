"""Chat da mesa (no lugar das Pistas): mestre e player conversam, o aviso chega em quem está em outra aba,
cada um apaga o que é seu (o mestre apaga tudo), as regras do banco barram o que não pode, a coluna do
lado mostra a conversa e as pistas antigas viram um arquivo só do mestre e saem do banco."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)


CHAT = "[...document.querySelectorAll('#comu .cm-chat-mesa .cm-cmsg')].map(m=>m.innerText.replace(/\\s+/g,' ').trim())"


async def main():
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 860})
        await ctx.route('**/*', handler)
        erros = []

        async def nova(u):
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1')
            await pg.wait_for_timeout(1300)
            return pg

        # mestre cria a sessão com a cidade de exemplo; player entra direto pelo código
        gm = await nova('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa do chat')
        await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.check('label:has-text("cidade de exemplo") input')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        code = await txt(gm, '.cm-codigo.grande span')
        st = await gm.evaluate("JSON.parse(localStorage.getItem('fakefs'))")
        checar(not [k for k in st if '/pistas/' in k or '/rascunhos/' in k], 'cidade de exemplo sem pistas')
        checar(any(k.endswith('/chat/ex-oi') for k in st), 'cidade de exemplo deixa a primeira mensagem no chat')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1500)
        await gm.evaluate("__comuAbrir('historia')"); await gm.wait_for_timeout(400)
        sid = await gm.evaluate("__comuEstado.sess && __comuEstado.sess.id")
        abas = await gm.evaluate("[...document.querySelectorAll('#comu .cm-tab')].map(t=>t.dataset.sec)")
        checar('chat' in abas and 'pistas' not in abas, f'aba Chat no lugar de Pistas: {abas}')
        menu = await gm.evaluate("[...document.querySelectorAll('#menu .cm-go')].map(t=>t.dataset.sec)")
        checar('chat' in menu and 'pistas' not in menu, f'menu ☰ com Chat: {menu}')

        p1 = await nova('p1')
        await p1.click('.sk-escolha.player')
        await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate("__comuEstado.db.doc('perfis/p1').set({ apelido: 'Ana', ts: 1 })")
        await p1.evaluate("__comuAbrir('pistas')"); await p1.wait_for_timeout(500)
        checar(await p1.evaluate("__comuEstado.sec") == 'chat', 'link antigo de Pistas abre o Chat')
        m = await p1.evaluate(CHAT)
        checar(len(m) == 1 and 'Mestre' in m[0] and 'Porto Sombrio' in m[0], f'player vê a mensagem do mestre com a marca: {m}')
        checar(await p1.locator('#comu .cm-chat-mesa .cm-cmsg:has-text("Porto Sombrio") .cm-chat-apagar').count() == 0, 'player não pode apagar a mensagem do mestre')

        # player escreve: Enter manda, Shift+Enter pula linha
        await p1.click('#comu .cm-chat-in')
        await p1.keyboard.type('Alguém sabe')
        await p1.keyboard.press('Shift+Enter')
        await p1.keyboard.type('da carga?')
        await p1.keyboard.press('Enter'); await p1.wait_for_timeout(700)
        st = await p1.evaluate("JSON.parse(localStorage.getItem('fakefs'))")
        minhas = [v for k, v in st.items() if k.startswith(f'sessoes/{sid}/chat/') and v.get('autor') == 'p1']
        checar(len(minhas) == 1 and minhas[0]['texto'] == 'Alguém sabe\nda carga?', f'mensagem do player gravada: {minhas}')
        checar(await p1.evaluate("document.querySelector('#comu .cm-chat-in').value") == '', 'caixa limpa depois de mandar')
        checar(await p1.locator('#comu .cm-cmsg.eu .cm-chat-apagar').count() == 1, 'player pode apagar a própria mensagem')
        foco = await p1.evaluate("document.activeElement && document.activeElement.classList.contains('cm-chat-in')")
        checar(foco, 'o foco volta pra caixa de escrever')

        # o mestre está na História: o aviso aparece na aba e na coluna do lado
        await gm.bring_to_front(); await gm.wait_for_timeout(1200)
        badge = await gm.evaluate("(document.querySelector('#comu .cm-tab[data-sec=chat] [data-n=chat]')||{}).textContent")
        checar(badge == '1', f'contador na aba Chat do mestre: {badge!r}')
        lado = await gm.evaluate("(document.querySelector('#comu .cm-lado')||{}).innerText || ''")
        checar('CHAT DA MESA' in lado.upper() and 'da carga?' in lado, 'coluna do lado mostra o chat')
        avisos = await toasts(gm)
        checar(any('carga' in t for t in avisos), f'aviso da mensagem pro mestre: {avisos}')
        await gm.evaluate("__comuAbrir('chat')"); await gm.wait_for_timeout(500)
        checar(await gm.locator('#comu .cm-chat-mesa .cm-chat-apagar').count() == 2, 'mestre pode apagar qualquer mensagem')
        await gm.fill('#comu .cm-chat-in', 'Fala com a Kira.')
        await gm.click('#comu .cm-chat-envio button'); await gm.wait_for_timeout(700)

        await p1.bring_to_front(); await p1.wait_for_timeout(900)
        m = await p1.evaluate(CHAT)
        checar(len(m) == 3 and 'Fala com a Kira.' in m[2] and 'Mestre' in m[2], f'player recebe a resposta do mestre: {m}')
        await p1.screenshot(path=os.path.join(SAIDA, 'chat_player.png'))

        # regras do banco
        regras = await p1.evaluate("""(async()=>{const db=__comuEstado.db, c=db.collection('sessoes/%s/chat'), out=[];
          for (const [n,d] of [['outro autor',{autor:'gm',texto:'x',ts:1}],['texto grande',{autor:'p1',texto:'x'.repeat(1001),ts:1}],
            ['campo a mais',{autor:'p1',texto:'x',ts:1,img:'a'}],['vazio',{autor:'p1',texto:'',ts:1}]]) { try { await c.add(d); out.push(n+':GRAVOU'); } catch(e){ out.push(n+':'+e.code); } }
          try { await db.collection('sessoes/%s/descobertas').add({autor:'p1',pista:'x',tipo:'nota',texto:'oi',ts:1}); out.push('descoberta:GRAVOU'); } catch(e){ out.push('descoberta:'+e.code); }
          const outra = (await c.get()).docs.find(d=>d.data().autor==='gm');
          try { await c.doc(outra.id).delete(); out.push('apagar do mestre:APAGOU'); } catch(e){ out.push('apagar do mestre:'+e.code); }
          return out;})()""" % (sid, sid))
        checar(not [r for r in regras if 'GRAVOU' in r or 'APAGOU' in r], f'banco barra o que não pode: {regras}')
        x = await nova('x')
        lx = await x.evaluate("(async()=>{try{await __comuEstado.db.collection('sessoes/%s/chat').get();return 'LEU'}catch(e){return e.code}})()" % sid)
        checar(lx != 'LEU', f'quem não é da mesa não lê o chat: {lx}')
        await x.close()

        # player apaga a dele
        await p1.click('#comu .cm-cmsg.eu .cm-chat-apagar', force=True)
        await p1.wait_for_timeout(300)
        await p1.locator('.cfm-bts button').last.click(); await p1.wait_for_timeout(700)
        st = await p1.evaluate("JSON.parse(localStorage.getItem('fakefs'))")
        checar(not [k for k, v in st.items() if k.startswith(f'sessoes/{sid}/chat/') and v.get('autor') == 'p1'], 'player apagou a própria mensagem')

        # pistas antigas (de antes do chat): o mestre baixa num arquivo e elas saem do banco
        await gm.bring_to_front()
        await gm.evaluate("""(()=>{const s=__FAKE.store, sid=%r;
          s['mestres/gm/sessoes/'+sid+'/pistas/pz']={titulo:'Carta velha',tipo:'documento',texto:'O cais fecha às três.',ts:1,autor:'gm'};
          s['data/users/gm/s-'+sid+'/rascunhos/pz']={titulo:'Carta velha',tipo:'documento',texto:'O cais fecha às três.',ts:1,autor:'gm'};
          s['data/users/gm/s-'+sid+'/rascunhos/rq']={titulo:'Enigma do píer',tipo:'enigma',texto:'Píer 7',pergunta:'Onde?',resposta:'curto-circuito',ts:2,autor:'gm'};
          s['sessoes/'+sid+'/descobertas/d1']={pista:'pz',autor:'p1',tipo:'nota',texto:'Acho que é o cais norte',ts:3};
          __FAKE.save(); __comuEstado.d.pistasAntigas = null; __comuAbrir('historia');})()""" % sid)
        await gm.wait_for_timeout(900)
        bt = gm.locator('#comu button:has-text("Baixar as pistas antigas (2)")')
        checar(await bt.count() == 1, 'botão de baixar as pistas antigas (2) pro mestre')
        await bt.click(); await gm.wait_for_timeout(300)
        async with gm.expect_download() as dl:
            await gm.locator('.cfm-bts button').last.click()
        d = await dl.value
        conteudo = open(await d.path(), encoding='utf-8').read()
        checar(d.suggested_filename == 'pistas-Mesa do chat.txt', f'nome do arquivo: {d.suggested_filename}')
        checar(all(t in conteudo for t in ['CARTA VELHA', 'O cais fecha às três.', 'ENIGMA DO PÍER', 'Resposta: curto-circuito', 'Ana: Acho que é o cais norte']),
               'arquivo com as pistas, a resposta e a teoria da mesa')
        await gm.wait_for_timeout(800)
        st = await gm.evaluate("JSON.parse(localStorage.getItem('fakefs'))")
        restos = [k for k in st if '/pistas/' in k or '/rascunhos/' in k or '/descobertas/' in k]
        checar(not restos, f'pistas antigas saíram do banco: {restos}')
        checar(await gm.locator('#comu button:has-text("Baixar as pistas antigas")').count() == 0, 'o botão some depois')
        checar(not erros, f'sem erros: {erros}')
        await b.close()
    if falhas:
        raise SystemExit(f'{len(falhas)} falha(s)')

asyncio.run(main())
