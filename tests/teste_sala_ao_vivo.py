"""Chat da mesa e quadro da História pelo servidor da sala (scripts/comunidade/sala-ao-vivo.js + servidor/): com salaUrl configurado,
mestre e player conversam por WebSocket, sem gravar nem ler o chat no Firestore. A lógica do servidor roda de
verdade (tests/ponte_sala.mjs usa servidor/src/sala.js); o Playwright liga as conexões do navegador nela.
Confere: chat antigo importado, mensagem chegando na hora, quem pode apagar, conexão que cai e volta sozinha,
sair da sala fecha a conexão e o "excluir conta" chamando o servidor."""
import asyncio
import json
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
CHAT_FS = "Object.keys(JSON.parse(localStorage.getItem('fakefs')||'{}')).filter(k=>/^sessoes\\/[^/]+\\/chat\\//.test(k))"
QUADRO_FS = "Object.keys(JSON.parse(localStorage.getItem('fakefs')||'{}')).filter(k=>/^sessoes\\/[^/]+\\/quadro\\//.test(k)||/conteudo\\/quadro$/.test(k)).sort()"
# o que o servidor de verdade lê do Firestore na primeira vez (com o token de quem entrou): chat, quadro e o fundo
LER_ANTIGO = """(sid) => { const s = JSON.parse(localStorage.getItem('fakefs') || '{}');
  const de = (c) => Object.entries(s).filter(([k]) => k.startsWith('sessoes/' + sid + '/' + c + '/')).map(([k, v]) => ({ id: k.split('/').pop(), ...v }));
  return { chat: de('chat'), quadro: { itens: de('quadro'), conf: s['mestres/gm/sessoes/' + sid + '/conteudo/quadro'] || null } }; }"""


class Ponte:
    """Liga as conexões WebSocket das abas ao servidor da sala rodando no Node."""

    def __init__(self):
        self.rotas, self.fila, self.n, self.fechadas, self.abertas = {}, {}, 0, [], []

    async def iniciar(self):
        self.proc = await asyncio.create_subprocess_exec('node', os.path.join(AQUI, 'ponte_sala.mjs'),
                                                         stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE)
        self.tarefa = asyncio.create_task(self.ler())

    def mandar(self, o):
        self.proc.stdin.write((json.dumps(o) + '\n').encode())

    async def ler(self):
        while True:
            linha = await self.proc.stdout.readline()
            if not linha:
                return
            o = json.loads(linha)
            ws = self.rotas.get(o['c'])
            if not ws:
                continue
            if 'envia' in o:
                try:
                    ws.send(o['envia'])
                except Exception:
                    pass
            else:
                await self.derrubar(o['c'], o['fecha'], o['motivo'])

    async def derrubar(self, c, codigo=1012, motivo='reiniciando'):
        ws = self.rotas.pop(c, None)
        self.mandar({'op': 'fechar', 'c': c})
        if ws:
            try:
                await ws.close(code=codigo, reason=motivo)
            except Exception:
                pass

    def rota(self, pg, quem):
        async def h(ws):
            self.n += 1
            c, sid = self.n, ws.url.rsplit('/sala/', 1)[1]
            self.rotas[c] = ws
            self.abertas.append((c, quem, sid))
            self.mandar({'op': 'abrir', 'c': c, 'sid': sid})

            async def tratar(m, antes):
                if antes:
                    await antes
                if '"oi"' in m:  # o servidor de verdade importa o que ficou no Firestore com o token de quem entrou
                    antigo = await pg.evaluate(LER_ANTIGO, sid)
                    self.mandar({'op': 'importar', 'sid': sid, 'chat': antigo['chat'], 'quadro': antigo['quadro']})
                self.mandar({'op': 'msg', 'c': c, 'dado': m})

            def ao_receber(m):
                self.fila[c] = asyncio.ensure_future(tratar(m, self.fila.get(c)))

            def ao_fechar(codigo, motivo):
                if self.rotas.pop(c, None):
                    self.mandar({'op': 'fechar', 'c': c})
                self.fechadas.append((c, quem))
            ws.on_message(ao_receber)
            ws.on_close(ao_fechar)
        return h

    def de(self, quem):
        return [c for c, q, _ in self.abertas if q == quem and c in self.rotas]


async def main():
    ponte = Ponte()
    await ponte.iniciar()
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 860})
        await ctx.route('**/*', handler)
        await ctx.route('**/firebase-config.js', lambda r: r.fulfill(
            body='window.FIREBASE_CONFIG={apiKey:"teste",projectId:"x",salaUrl:"wss://sala.test/"};', content_type='text/javascript'))
        posts = []

        async def servidor_http(r):
            posts.append((r.request.method, r.request.url, r.request.headers.get('authorization')))
            await r.fulfill(status=200, body='{"ok":true}', content_type='application/json', headers={'access-control-allow-origin': '*'})
        await ctx.route('https://sala.test/**', servidor_http)
        erros = []

        async def nova(u):
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: erros.append(u + ' ' + str(e)))
            await pg.route_web_socket('wss://sala.test/**', ponte.rota(pg, u))
            await pg.goto(f'https://ficha.test/index.html#u={u}&login=1')
            await pg.wait_for_timeout(1300)
            return pg

        gm = await nova('gm')
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa ao vivo')
        await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.check('label:has-text("cidade de exemplo") input')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        code = await txt(gm, '.cm-codigo.grande span')
        checar(not ponte.abertas, 'no lobby ainda não conecta na sala')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(1500)
        checar(len(ponte.de('gm')) == 1, f'o mestre abriu a sala: uma conexão ({ponte.abertas})')
        await gm.evaluate("__comuAbrir('chat')"); await gm.wait_for_timeout(500)
        m = await gm.evaluate(CHAT)
        checar(len(m) == 1 and 'Porto Sombrio' in m[0], f'o chat antigo (do Firestore) foi importado pro servidor: {m}')

        p1 = await nova('p1')
        await p1.click('.sk-escolha.player')
        await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate("__comuAbrir('chat')"); await p1.wait_for_timeout(600)
        checar(len(ponte.de('p1')) == 1, 'o player entrou na sala: uma conexão')
        m = await p1.evaluate(CHAT)
        checar(len(m) == 1 and 'Porto Sombrio' in m[0], f'o player vê o chat que já existia: {m}')

        fs0 = await gm.evaluate(CHAT_FS)
        await p1.fill('#comu .cm-chat-in', 'Oi do player')
        await p1.click('#comu .cm-chat-envio button'); await p1.wait_for_timeout(500)
        await gm.bring_to_front(); await gm.wait_for_timeout(300)  # aba em segundo plano não redesenha
        m = await gm.evaluate(CHAT)
        checar(any('Oi do player' in x for x in m), f'a mensagem do player chega no mestre na hora: {m}')
        checar(await p1.evaluate("document.querySelector('#comu .cm-chat-in').value") == '', 'a caixa limpa depois de enviar')
        await gm.fill('#comu .cm-chat-in', 'Resposta do mestre')
        await gm.click('#comu .cm-chat-envio button'); await gm.wait_for_timeout(500)
        await p1.bring_to_front(); await p1.wait_for_timeout(300)
        m = await p1.evaluate(CHAT)
        checar(any('Resposta do mestre' in x for x in m), f'a do mestre chega no player: {m}')
        checar(await gm.evaluate(CHAT_FS) == fs0, 'nada do chat foi gravado no Firestore')

        # o player não apaga mensagem dos outros (o servidor recusa); o mestre apaga qualquer uma
        r = await p1.evaluate("__cmSala.enviar({t:'chat-', id:'ex-oi'}).then(()=>'apagou', e=>e.code)")
        checar(r == 'invalid_argument', f'o servidor recusa o player apagando a mensagem do mestre: {r}')
        botoes = await p1.evaluate("[...document.querySelectorAll('#comu .cm-chat-mesa .cm-chat-apagar')].length")
        checar(botoes == 1, f'o player só tem o botão de apagar na mensagem dele: {botoes}')
        await gm.bring_to_front(); await gm.wait_for_timeout(300)
        msg_p1 = gm.locator('#comu .cm-chat-mesa .cm-cmsg', has_text='Oi do player')
        await msg_p1.hover()
        await msg_p1.locator('.cm-chat-apagar').click(); await gm.wait_for_timeout(200)
        await gm.click('.cfm button:has-text("Apagar")'); await gm.wait_for_timeout(500)
        await p1.bring_to_front(); await p1.wait_for_timeout(300)
        m = await p1.evaluate(CHAT)
        checar(not any('Oi do player' in x for x in m) and any('Resposta' in x for x in m), f'o mestre apagou a mensagem do player e sumiu pra todos: {m}')

        # ---------- quadro da História pelo servidor ----------
        await gm.evaluate("__comuAbrir('historia')"); await gm.wait_for_timeout(700)
        q = await gm.evaluate("__comuEstado.d.quadro.map(q=>q.id+':'+q.tipo)")
        checar('ex-mapa:imagem' in q, f'o quadro antigo (mapa da cidade de exemplo) foi importado: {q}')
        checar(await gm.evaluate("document.querySelectorAll('.cm-qtabua .cm-q-imagem').length") == 1, 'o mapa aparece no quadro')
        qfs0 = await gm.evaluate(QUADRO_FS)
        await p1.evaluate("__comuAbrir('historia')"); await p1.wait_for_timeout(700)
        v2 = await p1.evaluate("(()=>{const r=document.querySelector('.cm-qvista').getBoundingClientRect();return [r.x,r.y]})()")
        await p1.click('.cm-qdb[data-f="texto"]'); await p1.mouse.click(v2[0] + 500, v2[1] + 80); await p1.wait_for_timeout(300)
        await p1.keyboard.type('Kira: eu não confio no fixer.'); await p1.keyboard.press('Control+Enter'); await p1.wait_for_timeout(700)
        t = await gm.evaluate("(__comuEstado.d.quadro.find(q=>q.texto&&q.texto.includes('fixer'))||{}).autor")
        checar(t == 'p1', f'o texto do player chega no quadro do mestre: {t}')
        await gm.bring_to_front(); await gm.wait_for_timeout(300)  # aba em segundo plano não redesenha
        checar(await gm.evaluate("[...document.querySelectorAll('.cm-qtexto')].some(e=>e.textContent.includes('fixer'))"), 'e aparece desenhado')
        # o mestre desenha: o traço chega no player
        v = await gm.evaluate("(()=>{const r=document.querySelector('.cm-qvista').getBoundingClientRect();return [r.x,r.y]})()")
        await gm.click('.cm-qdb[data-f="lapis"]'); await gm.wait_for_timeout(200)
        await gm.mouse.move(v[0] + 300, v[1] + 330); await gm.mouse.down()
        for i in range(20):
            await gm.mouse.move(v[0] + 300 + i * 15, v[1] + 330 + (i % 5) * 8)
        await gm.mouse.up(); await gm.wait_for_timeout(700)
        await p1.bring_to_front(); await p1.wait_for_timeout(300)
        n = await p1.evaluate("__comuEstado.d.quadro.filter(q=>q.tipo==='traco').length")
        checar(n == 1 and await p1.evaluate("document.querySelectorAll('.cm-qtracos path').length") == 1, f'o traço do mestre chega no player: {n}')
        # o player não apaga o mapa do mestre; o mestre move o texto do player
        r = await p1.evaluate("__cmSala.enviar({t:'quadro-', id:'ex-mapa'}).then(()=>'apagou', e=>e.code)")
        checar(r == 'invalid_argument', f'o servidor recusa o player apagando o mapa do mestre: {r}')
        await gm.bring_to_front(); await gm.wait_for_timeout(300)
        await gm.click('.cm-qdb[data-f="mover"]'); await gm.wait_for_timeout(200)
        el = await gm.evaluate("(()=>{const e=[...document.querySelectorAll('.cm-q-texto')].find(x=>x.textContent.includes('fixer'));const r=e.getBoundingClientRect();return [r.x+20,r.y+10]})()")
        antes = await p1.evaluate("__comuEstado.d.quadro.find(q=>q.texto&&q.texto.includes('fixer')).x")
        await gm.mouse.move(el[0], el[1]); await gm.mouse.down(); await gm.mouse.move(el[0] + 100, el[1] + 60, steps=5); await gm.mouse.up(); await gm.wait_for_timeout(700)
        depois = await p1.evaluate("__comuEstado.d.quadro.find(q=>q.texto&&q.texto.includes('fixer')).x")
        checar(depois > antes, f'o mestre moveu o texto do player e o player viu: {antes} → {depois}')
        # o fundo do mestre chega no player
        await gm.click('.cm-qzfundo'); await gm.wait_for_timeout(300)
        await gm.click('.jn .cm-qfp:has-text("Claro")'); await gm.click('.jn button:has-text("Salvar")'); await gm.wait_for_timeout(700)
        f = await p1.evaluate("getComputedStyle(document.querySelector('.cm-qtabua')).getPropertyValue('--q-fundo').trim()")
        checar(f == '#f4f1ea', f'o fundo que o mestre escolheu chega no player: {f}')
        # a borracha do mestre apaga o traço pra todos
        await gm.click('.cm-qdb[data-f="borracha"]'); await gm.wait_for_timeout(200)
        await gm.mouse.move(v[0] + 280, v[1] + 300); await gm.mouse.down()
        for i in range(30):
            await gm.mouse.move(v[0] + 280 + i * 12, v[1] + 330 + (i % 5) * 8)
        await gm.mouse.up(); await gm.wait_for_timeout(700)
        n = await p1.evaluate("__comuEstado.d.quadro.filter(q=>q.tipo==='traco').length")
        checar(n == 0, f'a borracha apagou o traço pra todo mundo: {n}')
        await gm.click('.cm-qdb[data-f="mover"]')
        checar(await gm.evaluate(QUADRO_FS) == qfs0, 'nada do quadro foi gravado no Firestore')
        await gm.evaluate("__comuAbrir('chat')"); await p1.evaluate("__comuAbrir('chat')"); await gm.wait_for_timeout(300)

        # a conexão do player cai (servidor reiniciou): volta sozinha e continua recebendo
        for c in ponte.de('p1'):
            await ponte.derrubar(c)
        await p1.wait_for_timeout(2500)
        checar(len(ponte.de('p1')) == 1, f'o player reconectou sozinho ({ponte.abertas})')
        await gm.fill('#comu .cm-chat-in', 'Depois de cair')
        await gm.click('#comu .cm-chat-envio button'); await gm.wait_for_timeout(500)
        await p1.bring_to_front(); await p1.wait_for_timeout(300)
        m = await p1.evaluate(CHAT)
        checar(any('Depois de cair' in x for x in m), f'depois de reconectar a mensagem chega: {m}')
        q = await p1.evaluate("__comuEstado.d.quadro.map(q=>q.tipo).sort().join()")
        checar(q == 'imagem,texto', f'depois de reconectar o quadro volta inteiro: {q}')

        # sem conexão com o servidor: enviar avisa e a mensagem fica na caixa
        await p1.evaluate("__cmSala.sair()")
        await p1.fill('#comu .cm-chat-in', 'Sem conexão')
        await p1.click('#comu .cm-chat-envio button'); await p1.wait_for_timeout(800)
        checar(await p1.evaluate("document.querySelector('#comu .cm-chat-in').value") == 'Sem conexão'
               and any('Erro' in t for t in await toasts(p1)), 'sem conexão, enviar avisa o erro e o texto não some')

        # sair da sala fecha a conexão do mestre
        n = len(ponte.fechadas)
        await gm.click('#comu .cm-bar .cm-conta')
        await gm.click('#cm-conta-painel button:has-text("Sair da sala")'); await gm.wait_for_timeout(500)
        checar(len(ponte.fechadas) > n and not ponte.de('gm'), 'saindo da sala, a conexão fecha')
        await gm.wait_for_timeout(2500)
        checar(not ponte.de('gm'), 'e não fica tentando conectar de novo')

        # excluir conta: o site pede pro servidor apagar o que a pessoa escreveu (com o token do login)
        sid = ponte.abertas[-1][2]
        await p1.evaluate("(sid) => __cmSala.apagarMeus(sid)", sid)
        checar(posts and posts[-1][0] == 'POST' and posts[-1][1] == f'https://sala.test/sala/{sid}/apagar-meus' and posts[-1][2] == 'Bearer fake:p1',
               f'excluir conta chama o servidor com o token: {posts}')

        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    ponte.proc.stdin.close()
    await ponte.proc.wait()
    if falhas:
        print(f'\n{len(falhas)} falha(s)')
        sys.exit(1)
    print('\ntudo certo')


asyncio.run(main())
