"""Cidade de exemplo de uma sessão nova com o servidor da sala ligado: tudo vai pro servidor, por uma conexão só, e nada
é gravado nos lugares antigos do Firestore (as regras não deixam mais). Confere também que o banco falso recusa esses
lugares, que o resto da criação da sessão passa, e que a sessão nasce mesmo se o servidor estiver fora do ar."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
from sala_teste import Ponte, ligar_sala  # noqa: E402

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)


# o que ficou no Firestore falso, com o id da sessão trocado por S
CHAVES = "(sid) => Object.keys(__FAKE.store).filter(k => k.includes(sid)).map(k => k.replaceAll(sid, 'S')).sort()"
TENTAR = """async (sid) => { const db = await claude.use('db'), out = [];
  for (const [p, d] of [['sessoes/S/chat/a', { autor: 'gm', texto: 'oi', ts: 1 }], ['sessoes/S/fichas/gm', { por: 'gm', nome: 'V' }], ['mestres/gm/sessoes/S/npcs/a', { nome: 'x' }],
    ['data/users/gm/s-S/fichasMestre/a', { nome: 'x' }], ['assets/a', { dono: 'gm', url: 'data:image/png;base64,AAAA', ts: 1 }]])
    out.push(await db.doc(p.replace('S', sid)).set(d).then(() => 'gravou ' + p, () => 'recusou'));
  return out; }"""


async def main():
    ponte = Ponte()
    await ponte.iniciar()
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 860})
        await ctx.route('**/*', handler)
        await ligar_sala(ctx, None, ponte)
        erros = []
        gm = await ctx.new_page()
        gm.on('pageerror', lambda e: erros.append(str(e)))
        rota, fora = ponte.rota(gm, 'gm'), {'sim': False}

        async def ws(w):
            if fora['sim']:
                return await w.close(code=1011, reason='fora do ar')
            await rota(w)
        await gm.route_web_socket('wss://sala.test/**', ws)
        await gm.goto('https://ficha.test/index.html#u=gm&login=1')
        await gm.wait_for_timeout(1300)
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)

        async def criar(nome, espera):
            await gm.click('button:has-text("Nova sessão")')
            await gm.fill('label:has-text("Nome da campanha") input', nome)
            await gm.check('label:has-text("cidade de exemplo") input')
            await gm.click('#comu button:has-text("Criar sessão")')
            await gm.wait_for_selector(f'#comu .cm-h h2:text-is("{nome}")', timeout=espera)

        await criar('Mesa nova', 15000)
        sid = ponte.abertas[-1][2] if ponte.abertas else ''
        checar(len(ponte.abertas) == 1, f'uma conexão só pra cidade de exemplo inteira: {ponte.abertas}')
        await gm.wait_for_timeout(500)
        checar(not ponte.de('gm'), 'e ela fecha no fim')
        fs = await gm.evaluate(CHAVES, sid)
        checar(fs == ['data/users/gm/s-S/convite/atual', 'mestres/gm/sessoes/S', 'sessoes/S'], f'no Firestore só a sessão, a marca e o convite: {fs}')
        checar(not await gm.evaluate('__FAKE.negados'), f"o banco não recusou nada: {await gm.evaluate('__FAKE.negados')}")

        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(2000)
        d = await gm.evaluate("""(() => { const d = __comuEstado.d; return { quadro: d.quadro.map(x => [x.id, x.tipo, x.w]), chat: d.chat.map(x => x.texto.slice(0, 27)), fichas: d.fichasM.filter(f => f.demo).length,
          npcs: d.npcs.map(x => x.nome), locais: d.locais.length, missoes: d.missoes.map(x => x.titulo), cidade: d.mapa && d.mapa.cidade }; })()""")
        checar(d == {'quadro': [['ex-mapa', 'imagem', 3200]], 'chat': ['Bem-vindos a Porto Sombrio!'], 'fichas': 9, 'npcs': ['Kira Volt'], 'locais': 7,
                     'missoes': ['Rastrear a carga'], 'cidade': 'Porto Sombrio (exemplo)'}, f'a sala abre com a cidade inteira: {d}')
        r = await gm.evaluate(TENTAR, sid)
        checar(r == ['recusou'] * 5, f'o banco recusa gravação nos lugares antigos, até do mestre: {r}')

        # o servidor da sala fora do ar: a sessão nasce, com o aviso de que a cidade não foi
        await gm.reload(); await gm.wait_for_timeout(1500)
        fora['sim'] = True
        await gm.evaluate("document.querySelector('.sk-escolha.mestre') && document.querySelector('.sk-escolha.mestre').click()"); await gm.wait_for_timeout(500)
        await criar('Mesa sem cidade', 30000)
        checar(any('cidade de exemplo não foi' in t for t in await toasts(gm)), f'avisa que a cidade não foi: {await toasts(gm)}')
        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    ponte.proc.stdin.close()
    await ponte.proc.wait()
    if falhas:
        print(f'\n{len(falhas)} falha(s)')
        sys.exit(1)
    print('\ntudo certo')


asyncio.run(main())
