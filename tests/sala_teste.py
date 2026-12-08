"""Apoio dos testes com o servidor da sala ligado: a lógica de verdade do servidor (servidor/src/sala.js) roda no
Node pela ponte tests/ponte_sala.mjs, e o Playwright liga nela as conexões WebSocket de cada aba.

    ponte = Ponte(); await ponte.iniciar()
    await ligar_sala(ctx)                  # firebase-config com salaUrl, e o servidor HTTP (excluir conta) de mentira
    await pg.route_web_socket('wss://sala.test/**', ponte.rota(pg, 'gm'))   # antes do goto

Na primeira vez que alguém entra numa sala, a ponte recebe o que estava no Firestore falso (como o servidor de
verdade faz com o token de quem entrou) e quem é o mestre da sessão (o dono, com a chave de mestre).
"""
import asyncio
import json
import os

AQUI = os.path.dirname(os.path.abspath(__file__))

# o que o servidor de verdade lê do Firestore na primeira vez (com o token de quem entrou): chat, quadro e o fundo
LER_ANTIGO = """([sid, uid]) => { const s = JSON.parse(localStorage.getItem('fakefs') || '{}');
  const gm = (s['sessoes/' + sid] || {}).gm || 'gm', priv = 'data/users/' + gm + '/s-' + sid + '/';
  const de = (pre) => Object.entries(s).filter(([k]) => k.startsWith(pre) && !k.slice(pre.length).includes('/')).map(([k, v]) => ({ id: k.split('/').pop(), ...v }));
  const na = (c) => de('sessoes/' + sid + '/' + c + '/');
  return { mestre: uid === gm && !!s['chaves/' + uid], chat: na('chat'),
    quadro: { itens: na('quadro'), conf: s['mestres/' + gm + '/sessoes/' + sid + '/conteudo/quadro'] || null },
    docs: { fichas: na('fichas'), alertas: na('alertas'), ataques: na('ataques'), fichasMestre: de(priv + 'fichasMestre/'), mestreEstado: de(priv + 'mestreEstado/') } }; }"""


class Ponte:
    """Liga as conexões WebSocket das abas ao servidor da sala rodando no Node."""

    def __init__(self):
        self.rotas, self.fila, self.n, self.fechadas, self.abertas, self.enviadas = {}, {}, 0, [], [], []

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
                self.enviadas.append((o['c'], o['envia']))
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
                    uid = (json.loads(m).get('token') or '').replace('fake:', '')
                    antigo = await pg.evaluate(LER_ANTIGO, [sid, uid])
                    self.mandar({'op': 'quem', 'c': c, 'mestre': antigo['mestre']})
                    self.mandar({'op': 'importar', 'sid': sid, 'chat': antigo['chat'], 'quadro': antigo['quadro'], 'docs': antigo['docs']})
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

    def recebido_por(self, quem):
        """tudo o que o servidor mandou pra essa pessoa (texto JSON de cada mensagem)"""
        cs = {c for c, q, _ in self.abertas if q == quem}
        return [t for c, t in self.enviadas if c in cs]




async def ligar_sala(ctx, posts=None):
    """firebase-config com o servidor da sala ligado e o servidor HTTP de mentira (guarda os POSTs em posts)."""
    await ctx.route('**/firebase-config.js', lambda r: r.fulfill(
        body='window.FIREBASE_CONFIG={apiKey:"teste",projectId:"x",salaUrl:"wss://sala.test/"};', content_type='text/javascript'))

    async def servidor_http(r):
        if posts is not None:
            posts.append((r.request.method, r.request.url, r.request.headers.get('authorization')))
        await r.fulfill(status=200, body='{"ok":true}', content_type='application/json', headers={'access-control-allow-origin': '*'})
    await ctx.route('https://sala.test/**', servidor_http)
