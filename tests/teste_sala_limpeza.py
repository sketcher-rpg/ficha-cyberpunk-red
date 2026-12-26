"""Etapa 5 da migração: o conteúdo do mestre (cidade, lugares, NPCs, missões, reputação e as missões aceitas) passa
pelo servidor da sala, e o site do mestre apaga do Firestore, uma vez por sessão, as cópias antigas do que já está no
servidor (chat, quadro e fundo, fichas, alertas, ataques, fichas e estado do mestre, livros e os pedaços deles). O que
ainda não foi pro servidor fica; o conteúdo do mestre fica no Firestore (não faz parte da limpeza)."""
import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403
from sala_teste import Ponte, ligar_sala, site_antigo  # noqa: E402

falhas = []


def checar(ok, msg):
    print(('ok   ' if ok else 'FALHA ') + msg)
    if not ok:
        falhas.append(msg)


CHAVES = """(sid) => Object.keys(JSON.parse(localStorage.getItem('fakefs') || '{}')).filter(k => k.includes(sid)).map(k => k.replace(sid, 'S').replace(/^data\\/users\\/gm\\/s-S/, 'priv')).sort()"""
LIVRO_VELHO = """async () => { const sid = __comuEstado.lob.minhas[0].id, db = { doc: (p) => ({ set: async (d) => { __FAKE.store[p] = d; __FAKE.save(); } }) }, base = 'mestres/gm/sessoes/' + sid + '/';
  const u = new Uint8Array(900000); for (let i = 0; i < u.length; i++) u[i] = (i * 5) & 255;
  const b64 = (x) => { let t = ''; for (let i = 0; i < x.length; i += 0x8000) t += String.fromCharCode.apply(null, x.subarray(i, i + 0x8000)); return btoa(t); };
  await db.doc(base + 'livrosPartes/velho~0').set({ livro: 'velho', i: 0, d: b64(u.subarray(0, 600000)) });
  await db.doc(base + 'livrosPartes/velho~1').set({ livro: 'velho', i: 1, d: b64(u.subarray(600000)) });
  await db.doc(base + 'livros/velho').set({ nome: 'Livro velho', paginas: 2, partes: 2, tamanho: u.length, autor: 'gm', ts: 1 });
  return sid; }"""


async def main():
    ponte = Ponte()
    await ponte.iniciar()
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 860})
        await ctx.route('**/*', handler)
        await ligar_sala(ctx, None, ponte)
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
        await gm.fill('label:has-text("Nome da campanha") input', 'Mesa da limpeza')
        await gm.select_option('label:has-text("Entrada") select', 'automatica')
        await gm.check('label:has-text("cidade de exemplo") input')
        await site_antigo(gm, True)  # uma mesa criada antes do servidor da sala: a cidade de exemplo fica no Firestore
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        await site_antigo(gm, False)
        code = await txt(gm, '.cm-codigo.grande span')
        sid = await gm.evaluate(LIVRO_VELHO)
        antes = await gm.evaluate(CHAVES, sid)
        checar(any('/chat/' in k for k in antes) and any('fichasMestre' in k for k in antes) and any('livrosPartes' in k for k in antes),
               f'antes, o Firestore tem chat, fichas do mestre e o livro em pedaços ({len(antes)} documentos)')
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click()
        for _ in range(30):  # a limpeza começa uns segundos depois de abrir a sala
            await gm.wait_for_timeout(1000)
            depois = await gm.evaluate(CHAVES, sid)
            if not any('/chat/' in k or 'livrosPartes' in k for k in depois) and any('cópias antigas' in t for t in await toasts(gm)):
                break
        depois = await gm.evaluate(CHAVES, sid)
        sobrou = [k for k in depois if any(x in k for x in ('/chat/', '/quadro/', 'fichasMestre', 'mestreEstado', '/livros/', 'livrosPartes', 'conteudo/quadro'))]
        checar(not sobrou, f'as cópias antigas saíram do Firestore: {sobrou}')
        fica = [k for k in depois if any(x in k for x in ('/npcs/', '/locais/', '/missoes/', 'conteudo/mapa'))]
        checar(len(fica) >= 10, f'o conteúdo do mestre continua no Firestore ({len(fica)} documentos)')
        checar(any('cópias antigas apagadas' in t for t in await toasts(gm)), 'o mestre é avisado da limpeza')
        d = await gm.evaluate("""(() => { const d = __comuEstado.d; return { quadro: d.quadro.map(x => x.id), chat: d.chat.map(x => x.id), fm: d.fichasM.length,
          npcs: d.npcs.map(x => x.nome), locais: d.locais.length, missoes: d.missoes.length, mapa: d.mapa && d.mapa.cidade, livros: (d.livrosMesa || []).map(l => [l.id, !!l.arquivo]) }; })()""")
        checar(d['quadro'] == ['ex-mapa'] and d['chat'] == ['ex-oi'] and d['fm'] == 9, f'quadro, chat e fichas continuam (do servidor): {d}')
        checar(d['npcs'] == ['Kira Volt'] and d['locais'] == 7 and d['missoes'] == 1 and 'Porto Sombrio' in (d['mapa'] or ''), 'cidade, lugares, NPCs e missões vêm do servidor')
        checar(d['livros'] == [['velho', True]], f'o livro velho foi pro servidor antes de sair do Firestore: {d["livros"]}')

        # o mestre sai e abre a sala de novo: tudo continua e a limpeza não roda outra vez
        await gm.wait_for_timeout(7500)  # os avisos somem
        await gm.click('#comu .cm-bar .cm-conta')
        await gm.click('#cm-conta-painel button:has-text("Sair da sala")'); await gm.wait_for_timeout(500)
        await gm.locator('#comu button').filter(has_text='Abrir sala').first.click(); await gm.wait_for_timeout(6000)
        n = await gm.evaluate("__comuEstado.sess ? __comuEstado.d.fichasM.length : -1")
        checar(n == 9, f'de volta à sala, as fichas do mestre estão lá: {n}')
        checar(not any('cópias antigas' in t for t in await toasts(gm)), 'a limpeza não roda de novo')

        # o player entra, vê o NPC e aceita a missão: vai pro servidor, não pro Firestore
        p1 = await nova('p1')
        await p1.click('.sk-escolha.player')
        await buscar(p1, code)
        await p1.click('#comu button:has-text("Confirmar entrada")'); await p1.wait_for_timeout(1500)
        await p1.evaluate("__comuAbrir('missoes')"); await p1.wait_for_timeout(600)
        await p1.click('#comu button:has-text("Aceitar missão")'); await p1.wait_for_timeout(800)
        ac = await gm.evaluate("(__comuEstado.d.aceites || []).map(a => a.id)")
        checar(ac == ['ex-m1_p1'], f'a missão aceita chega no mestre pelo servidor: {ac}')
        await gm.evaluate("([sid]) => __cmSala.col(sid, 'npcs').doc('ex-kira').update({ papel: 'Informante e traidora' })", [sid])
        await p1.wait_for_timeout(600)
        papel = await p1.evaluate("(__comuEstado.d.npcs.find(n => n.id === 'ex-kira') || {}).papel")
        checar(papel == 'Informante e traidora', f'o NPC editado pelo mestre chega no player: {papel}')
        fs = await gm.evaluate(CHAVES, sid)
        checar(not any('/aceites/' in k for k in fs), 'a missão aceita não foi pro Firestore')
        papel_fs = await gm.evaluate("([sid]) => (JSON.parse(localStorage.getItem('fakefs'))['mestres/gm/sessoes/' + sid + '/npcs/ex-kira'] || {}).papel", [sid])
        checar(papel_fs == 'Informante', f'o Firestore não foi tocado na edição do NPC: {papel_fs}')
        checar(not erros, f'sem erro de página: {erros}')
        await b.close()
    ponte.proc.stdin.close()
    await ponte.proc.wait()
    if falhas:
        print(f'\n{len(falhas)} falha(s)')
        sys.exit(1)
    print('\ntudo certo')


asyncio.run(main())
