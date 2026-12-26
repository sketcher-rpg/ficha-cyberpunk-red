"""Página Fichas (entrada da Comunidade), Google Drive (com um Google falso) e carregamento seguro de arquivo.

- A entrada mostra 03 Fichas; a página lista as fichas guardadas (começa com uma cópia da ficha deste aparelho),
  baixa o arquivo e salva no Drive (pasta Sketcher, sem duplicar ao salvar de novo).
- Carregar do Drive na página Fichas põe uma ficha nova na lista (limpa, sem trocar a do aparelho). Abrir uma ficha
  guardada mexe só na cópia; a ficha das sessões não muda, e voltar pra lista devolve ela na tela.
- Criar ficha ali abre uma ficha solta; Usar nas sessões troca a ficha do aparelho e guarda a antiga na lista.
- Abrir uma ficha guardada sai da sessão e do papel de mestre (a ficha não fica coberta pela escolha da sessão).
- Carregar do Drive pelo menu ☰ pergunta antes de trocar, limpa o HTML das anotações (nada de script/onerror) e só
  aceita imagem de dentro do arquivo; Cancelar não muda nada.
- Sem driveClientId, o menu ☰ avisa que o Drive não foi ligado.
- Ficha rápida do mestre: Baixar, Salvar no Drive e Carregar do Drive (troca a ficha do NPC depois de confirmar).
"""
import asyncio
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apoio import *  # noqa: E402,F401,F403

FALHAS = []


def checar(ok, msg):
    print(('ok: ' if ok else 'FALHOU: ') + msg)
    if not ok:
        FALHAS.append(msg)


GSI = """window.google=window.google||{};google.accounts={oauth2:{initTokenClient(c){return{requestAccessToken(){window.__pediuToken=(window.__pediuToken||0)+1;
setTimeout(()=>c.callback({access_token:'tok',expires_in:3600,scope:'https://www.googleapis.com/auth/drive.file'}),10)}}},hasGrantedAllScopes(){return true}}};"""
GAPI = """window.gapi={load(n,cb){window.google=window.google||{};google.picker={ViewId:{DOCS:'docs'},DocsViewMode:{LIST:'list'},Action:{PICKED:'picked',CANCEL:'cancel'},
DocsView:class{setMimeTypes(){return this}setIncludeFolders(){return this}setMode(){return this}},
PickerBuilder:class{setAppId(v){this.app=v;return this}setOAuthToken(){return this}setDeveloperKey(k){this.key=k;return this}setLocale(){return this}setTitle(){return this}addView(){return this}
setCallback(f){this.cb=f;return this}build(){const cb=this.cb;window.__picker={app:this.app,key:this.key};return{setVisible(){setTimeout(()=>cb(window.__pickerEscolhe?{action:'picked',docs:[{id:window.__pickerEscolhe}]}:{action:'cancel'}),10)}}}}};setTimeout(cb,0)}};"""


class DriveFalso:
    def __init__(self):
        self.arqs = {}  # id -> {name, mime, parents, conteudo}
        self.n = 0

    def novo(self, **kw):
        self.n += 1
        i = f'f{self.n}'
        self.arqs[i] = kw
        return i

    async def rota(self, route):
        req = route.request
        url, met = req.url, req.method
        if req.headers.get('authorization') != 'Bearer tok':
            return await route.fulfill(status=401, body='{}')
        m = re.match(r'https://www\.googleapis\.com/(upload/)?drive/v3/files(?:/([^?]+))?(?:\?(.*))?$', url)
        if not m:
            return await route.fulfill(status=404, body='{}')
        up, fid, qs = m.group(1), m.group(2), m.group(3) or ''
        from urllib.parse import parse_qs, unquote
        q = parse_qs(qs)
        js = lambda o: route.fulfill(status=200, body=json.dumps(o), content_type='application/json')  # noqa: E731
        if up:
            corpo = req.post_data_buffer or b''
            bnd = re.search(r'boundary=(.+)', req.headers.get('content-type', '')).group(1).encode()
            partes = [p for p in corpo.split(b'--' + bnd) if b'\r\n\r\n' in p]
            meta = json.loads(partes[0].split(b'\r\n\r\n', 1)[1].rsplit(b'\r\n', 1)[0])
            conteudo = partes[1].split(b'\r\n\r\n', 1)[1].rsplit(b'\r\n', 1)[0].decode()
            if met == 'PATCH':
                self.arqs[unquote(fid)].update(conteudo=conteudo, name=meta.get('name'))
                i = unquote(fid)
            else:
                i = self.novo(name=meta['name'], mime=meta.get('mimeType'), parents=meta.get('parents', []), conteudo=conteudo)
            return await js({'id': i, 'name': self.arqs[i]['name'], 'webViewLink': 'https://drive.google.com/file/d/' + i})
        if fid:
            fid = unquote(fid)
            a = self.arqs.get(fid)
            if not a:
                return await route.fulfill(status=404, body='{}')
            if q.get('alt') == ['media']:
                return await route.fulfill(status=200, body=a['conteudo'], content_type='application/json')
            return await js({'id': fid, 'trashed': False, 'name': a['name'], 'size': str(len(a.get('conteudo') or ''))})
        if met == 'POST':
            meta = json.loads(req.post_data)
            return await js({'id': self.novo(name=meta['name'], mime=meta.get('mimeType'), parents=[], conteudo=None)})
        busca = q.get('q', [''])[0]
        nome = re.search(r"name='((?:[^'\\]|\\.)*)'", busca).group(1).replace("\\'", "'")
        pai = re.search(r"'([^']+)' in parents", busca)
        achou = [{'id': i, 'name': a['name']} for i, a in self.arqs.items() if a['name'] == nome and (not pai or pai.group(1) in a['parents'])
                 and ('folder' in busca) == (a.get('mime') == 'application/vnd.google-apps.folder')]
        return await js({'files': achou})


FICHA = {'NOME': 'Yuii', 'PAPEL': 'Solo', 'NIVEL': '4'}
MAU = {'app': 'cpr-ficha', 'versao': 1, 'sistema': 'cpr', 'ficha': {'NOME': 'Malandro', '__img': 'https://mau.example/x.png'},
       'notas': {'cur': 0, 'pages': [{'title': 'oi', 'html': '<div>ok<img src=x onerror="window.__xss=1"><script>window.__xss=2</script><a href="javascript:window.__xss=3">ln</a><b style="color:red">negrito</b></div>',
                                     'imgs': [{'src': 'https://mau.example/y.png', 'x': 1, 'y': 1, 'w': 10}, {'src': 'data:image/png;base64,iVBORw0KGgo=', 'x': 2, 'y': 2, 'w': 20}]}]}}


# na página Fichas: abre o menu ⋮ da ficha com esse nome e toca na ação
async def pelo_menu(pg, nome, acao):
    await pg.locator('#comu .cm-fx-ficha', has_text=nome).first.locator('.cm-fx-pts').click()
    await pg.locator(f'#comu .cm-fx-menu button:text-is("{acao}")').click()


async def contexto(b, drive, com_drive=True, **kw):
    ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, accept_downloads=True, **kw)
    await ctx.route('**/*', handler)
    if com_drive:
        await ctx.route('https://ficha.test/firebase-config.js', lambda r: r.fulfill(body='window.FIREBASE_CONFIG={apiKey:"teste",projectId:"x",messagingSenderId:"123",driveClientId:"cliente.apps.googleusercontent.com"};', content_type='text/javascript'))
        await ctx.route('https://accounts.google.com/gsi/client', lambda r: r.fulfill(body=GSI, content_type='text/javascript'))
        await ctx.route('https://apis.google.com/js/api.js', lambda r: r.fulfill(body=GAPI, content_type='text/javascript'))
        await ctx.route('https://www.googleapis.com/**', drive.rota)
    return ctx


async def main():
    async with async_playwright() as p:
        b = await lancar(p); erros = []
        drive = DriveFalso()
        ctx = await contexto(b, drive)
        await ctx.add_init_script("try{if(!localStorage.getItem('cpr-ficha-v1'))localStorage.setItem('cpr-ficha-v1',%r)}catch(e){}" % json.dumps(FICHA))
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#u=p1'); await pg.wait_for_timeout(1500)

        # entrada: Mestre, Player, Fichas (com o retrato da última)
        ops = await pg.evaluate("[...document.querySelectorAll('#comu .cm-in-op .cm-in-tit')].map(e=>e.textContent)")
        checar(ops == ['Mestre', 'Player', 'Fichas'], f'entrada com Fichas: {ops}')
        checar(await pg.locator('#comu .cm-fichas-op .cm-fx-foto').count() == 1, 'Fichas mostra o retrato das guardadas')
        await pg.click('#comu .cm-fichas-op'); await pg.wait_for_timeout(500)
        cards = await pg.evaluate("[...document.querySelectorAll('#comu .cm-fx-ficha')].map(e=>e.innerText.replace(/\\s+/g,' '))")
        checar(len(cards) == 1 and 'yuii' in cards[0].lower() and 'solo 4' in cards[0].lower(), f'a cópia da ficha do aparelho aparece: {cards}')
        checar(await pg.evaluate("__voltar.lugar()") == 'fichas', 'o voltar sabe que está em Fichas')
        await pg.screenshot(path=os.path.join(SAIDA, 'fichas_pc.png'))

        # baixar
        async with pg.expect_download() as d:
            await pelo_menu(pg, 'Yuii', 'Baixar')
        dl = await d.value
        checar(dl.suggested_filename == 'ficha-Yuii-ficha.json', f'nome do arquivo: {dl.suggested_filename}')
        conteudo = json.load(open(await dl.path(), encoding='utf-8'))
        checar(conteudo.get('app') == 'cpr-ficha' and conteudo['ficha'].get('NOME') == 'Yuii', 'arquivo baixado é a ficha')

        # salvar no Drive duas vezes: uma pasta Sketcher e um arquivo só
        for _ in range(2):
            await pelo_menu(pg, 'Yuii', 'Salvar no Drive'); await pg.wait_for_timeout(800)
        st = await txt(pg, '#comu .cm-fx-status')
        pastas = [i for i, a in drive.arqs.items() if a.get('mime') == 'application/vnd.google-apps.folder']
        fichas = [a for a in drive.arqs.values() if a['name'] == 'ficha-Yuii-ficha.json']
        checar(len(pastas) == 1 and drive.arqs[pastas[0]]['name'] == 'Sketcher', f'pasta Sketcher criada uma vez: {pastas}')
        checar(len(fichas) == 1 and fichas[0]['parents'] == pastas and json.loads(fichas[0]['conteudo'])['ficha']['NOME'] == 'Yuii', f'ficha salva uma vez na pasta: {len(fichas)}')
        checar(st and 'Salvo no seu Google Drive' in st, f'aviso de salvo: {st}')
        checar(await pg.evaluate("window.__picker===undefined"), 'salvar não abre a janela de escolher')

        # carregar do Drive na página Fichas: entra como ficha nova, limpa, e a do aparelho não muda
        mau = drive.novo(name='mau.json', mime='application/json', parents=[], conteudo=json.dumps(MAU))
        await pg.evaluate(f"window.__pickerEscolhe={mau!r}")
        await pg.click('#comu .cm-fx-origem:has-text("Google Drive")'); await pg.wait_for_timeout(700)
        checar(await pg.locator('.cfm').count() == 0 or not await pg.locator('.cfm').first.is_visible(), 'trazer pra lista não pergunta (não troca nada)')
        checar(await pg.evaluate("window.__picker && window.__picker.app") == '123', 'janela do Drive com o número do projeto')
        cards = await pg.evaluate("[...document.querySelectorAll('#comu .cm-fx-ficha')].map(e=>e.innerText.toLowerCase())")
        checar(len(cards) == 2 and any('malandro' in c for c in cards), f'ficha do Drive entrou na lista: {cards}')
        guard = await pg.evaluate("JSON.parse(localStorage.getItem('sk-fichas-guardadas-v1'))")
        mal = [g for g in guard if g['dados'].get('NOME') == 'Malandro']
        checar(len(mal) == 1 and '__img' not in mal[0]['dados'], f'ficha guardada sem imagem de fora: {mal}')
        checar(await pg.evaluate("JSON.parse(localStorage.getItem('cpr-ficha-v1')).NOME") == 'Yuii', 'a ficha do aparelho (sessões) não muda')

        # abrir a ficha guardada: mexer nela muda só a cópia
        await pg.locator('#comu .cm-fx-ficha', has_text='Malandro').locator('button:has-text("Abrir ficha")').click(); await pg.wait_for_timeout(800)
        checar(await pg.evaluate("document.body.classList.contains('cm-guardada') && !document.body.classList.contains('comu-on')"), 'abriu a ficha guardada fora da Comunidade')
        checar(await pg.evaluate("document.querySelector('[data-f=\"NOME\"]').value") == 'Malandro', 'a tela mostra a ficha guardada')
        checar(await pg.locator('.cm-fx-marca').is_visible(), 'marca no canto com a ficha guardada')
        await pg.screenshot(path=os.path.join(SAIDA, 'ficha_guardada_pc.png'))

        # menu ☰ com a ficha guardada aberta: só o que é da ficha, e o grupo Ficha mexe na cópia
        await pg.evaluate("openMenu(true)"); await pg.wait_for_timeout(900)
        vis = await pg.evaluate("""(() => { const v = (s) => { const e = document.querySelector(s); return !!(e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'); };
          return { comu: v('#fold-comu'), rpg: v('#btn-rpg'), anot: v('#fold-paginas .tab[data-page="3"]'), livros: v('#fold-paginas .tab[data-page="5"]'),
                   pers: v('#fold-paginas .tab[data-page="0"]'), cyber: v('#fold-paginas .tab[data-page="2"]'), backup: v('#btn-savebak'), marca: v('.cm-fx-marca') }; })()""")
        checar(vis == {'comu': False, 'rpg': False, 'anot': False, 'livros': True, 'pers': True, 'cyber': True, 'backup': True, 'marca': False}, f'menu só com o que é da ficha, e Livros: {vis}')
        await pg.screenshot(path=os.path.join(SAIDA, 'ficha_guardada_menu_pc.png'))
        await pg.evaluate("openMenu(false)"); await pg.wait_for_timeout(400)
        await pg.evaluate("showPage(3)"); await pg.wait_for_timeout(300)
        checar(await pg.evaluate("[...document.querySelectorAll('.sheet')].findIndex(x=>x.classList.contains('active'))") == 0, 'não dá pra ir pras Anotações com a ficha guardada')
        async with pg.expect_download() as d:
            await pg.evaluate("salvarBackup()")
        dl = await d.value
        checar(dl.suggested_filename == 'ficha-Malandro-ficha.json' and json.load(open(await dl.path(), encoding='utf-8'))['ficha'].get('NOME') == 'Malandro', f'backup do menu baixa a ficha guardada: {dl.suggested_filename}')
        await pg.evaluate("""void aplicarBackupTexto(JSON.stringify({app:'cpr-ficha',sistema:'cpr',ficha:{NOME:'Do Arquivo'}}))"""); await pg.wait_for_timeout(500)
        checar('Só esta cópia muda' in (await txt(pg, '.cfm p') or ''), 'carregar backup pergunta antes de trocar a cópia')
        await pg.click('.cfm .ok'); await pg.wait_for_timeout(900)
        checar(await pg.evaluate("document.querySelector('[data-f=\"NOME\"]').value") == 'Do Arquivo' and await pg.evaluate("document.body.classList.contains('cm-guardada')"), 'o arquivo entrou na ficha guardada aberta')
        guard = await pg.evaluate("JSON.parse(localStorage.getItem('sk-fichas-guardadas-v1'))")
        checar(any(g['dados'].get('NOME') == 'Do Arquivo' for g in guard), 'a cópia guardou a ficha do arquivo')
        checar(await pg.evaluate("JSON.parse(localStorage.getItem('cpr-ficha-v1')).NOME") == 'Yuii', 'carregar backup na cópia não mexe na ficha das sessões')
        await pg.evaluate("(()=>{const f=document.querySelector('[data-f=\"NOME\"]');f.value='Malandro Jr';f.dispatchEvent(new Event('input',{bubbles:true}))})()")
        await pg.wait_for_timeout(900)
        guard = await pg.evaluate("JSON.parse(localStorage.getItem('sk-fichas-guardadas-v1'))")
        checar(any(g['dados'].get('NOME') == 'Malandro Jr' for g in guard), 'a mudança foi pra cópia')
        checar(await pg.evaluate("JSON.parse(localStorage.getItem('cpr-ficha-v1')).NOME") == 'Yuii', 'a ficha das sessões continua igual')
        # Limpar ficha: pergunta, limpa só a cópia aberta e ela continua na lista
        copia = "JSON.parse(localStorage.getItem('sk-fichas-guardadas-v1')).find((g) => g.id === %s).dados"
        cid = json.dumps(next(g['id'] for g in guard if g['dados'].get('NOME') == 'Malandro Jr'))
        antes = await pg.evaluate(copia % cid)
        ordem = await pg.evaluate("[[...document.querySelectorAll('#menu .m-sec')].pop().dataset.fold, ...['ficha', 'rpg'].map((k) => [...document.querySelectorAll('#fold-' + k + ' button')].map((b) => b.id).join(' '))]")
        checar(ordem == ['fold-rpg', 'btn-criar btn-clear', 'btn-rpg btn-savebak btn-loadbak btn-drive-salvar btn-drive-abrir'], f'RPG no fim do menu, com o backup; Limpar no grupo Ficha: {ordem}')
        for sim in (False, True):
            await pg.evaluate("openMenu(true)"); await pg.wait_for_timeout(700)
            await pg.click('#btn-clear'); await pg.wait_for_timeout(300)
            checar('Malandro Jr' in (await txt(pg, '.cfm p') or ''), 'Limpar pergunta, com o nome da ficha')
            await pg.click('.cfm .ok' if sim else '.cfm .no'); await pg.wait_for_timeout(700)
            checar(await pg.evaluate(copia % cid + '.NOME') == ('' if sim else 'Malandro Jr'), f'Limpar ficha, {"sim" if sim else "cancelar"}')
        checar(await pg.evaluate("JSON.parse(localStorage.getItem('cpr-ficha-v1')).NOME") == 'Yuii', 'Limpar a cópia não mexe na ficha das sessões')
        await pg.evaluate("(d) => { __fichaAplicar(d); save(); }", antes); await pg.wait_for_timeout(300)
        await pg.evaluate("openMenu(false)"); await pg.wait_for_timeout(400)
        await pg.click('.cm-fx-marca'); await pg.wait_for_timeout(700)
        checar(await pg.evaluate("__voltar.lugar()") == 'fichas' and not await pg.evaluate("document.body.classList.contains('cm-guardada')"), 'a marca volta pra lista')
        checar(await pg.evaluate("document.querySelector('[data-f=\"NOME\"]').value") == 'Yuii', 'voltar pra lista devolve a ficha do aparelho na tela')
        # apagar uma ficha guardada pergunta
        await pelo_menu(pg, 'Malandro Jr', 'Apagar'); await pg.wait_for_timeout(400)
        await pg.click('.cfm .ok'); await pg.wait_for_timeout(500)
        checar(await pg.locator('#comu .cm-fx-ficha').count() == 1, 'apagou a ficha guardada')

        # criar ficha solta e usar ela nas sessões: a do aparelho troca e a antiga fica guardada na lista
        await pg.click('#comu button:has-text("Criar ficha")'); await pg.wait_for_timeout(800)
        checar(await pg.evaluate("document.body.classList.contains('cm-guardada') && document.querySelector('[data-f=\"NOME\"]').value===''"), 'criar ficha abre uma ficha guardada vazia')
        await pg.fill('[data-f="NOME"]', 'Nova Vez'); await pg.wait_for_timeout(900)
        checar(await pg.evaluate("JSON.parse(localStorage.getItem('cpr-ficha-v1')).NOME") == 'Yuii', 'ficha criada aqui não mexe na das sessões')
        await pg.click('.cm-fx-marca'); await pg.wait_for_timeout(700)
        await pg.locator('#comu .cm-fx-ficha', has_text='Nova Vez').locator('button:has-text("Usar nas sessões")').click(); await pg.wait_for_timeout(400)
        pergunta = await txt(pg, '.cfm p')
        checar(pergunta and 'Nova Vez' in pergunta and 'Yuii' in pergunta, f'pergunta antes de usar nas sessões: {pergunta}')
        await pg.click('.cfm .ok'); await pg.wait_for_timeout(700)
        checar(await pg.evaluate("JSON.parse(localStorage.getItem('cpr-ficha-v1')).NOME") == 'Nova Vez', 'a ficha das sessões virou a escolhida')
        nomes = await pg.evaluate("JSON.parse(localStorage.getItem('sk-fichas-guardadas-v1')).map(g=>g.dados.NOME||'')")
        checar(sorted(nomes) == ['Nova Vez', 'Yuii', 'Yuii'], f'a antiga ficou guardada na lista: {nomes}')
        checar('sessões' in (await txt(pg, '#comu .cm-fx-status') or ''), 'aviso de que trocou')
        await pg.screenshot(path=os.path.join(SAIDA, 'fichas_usar_pc.png'))

        # pelo menu ☰ (carregarDoDrive): troca a ficha do aparelho, pergunta antes; Cancelar não muda nada
        await pg.evaluate("void carregarDoDrive()"); await pg.wait_for_timeout(700)
        pergunta = await txt(pg, '.cfm p')
        checar(pergunta and 'Nova Vez' in pergunta and 'Malandro' in pergunta, f'pergunta antes de trocar: {pergunta}')
        await pg.click('.cfm .no'); await pg.wait_for_timeout(600)
        checar(await pg.evaluate("JSON.parse(localStorage.getItem('cpr-ficha-v1')).NOME") == 'Nova Vez', 'cancelar não troca')

        # agora troca: recarrega com a ficha nova, anotações limpas, imagem de fora jogada fora
        await pg.evaluate("void carregarDoDrive()"); await pg.wait_for_timeout(700)
        await pg.click('.cfm .ok'); await pg.wait_for_timeout(2500)
        f = await pg.evaluate("JSON.parse(localStorage.getItem('cpr-ficha-v1'))")
        n = await pg.evaluate("JSON.parse(localStorage.getItem('cpr-notas-v2'))")
        html = n['pages'][0]['html']
        checar(f.get('NOME') == 'Malandro' and '__img' not in f, f'ficha trocada sem imagem de fora: {f}')
        checar('onerror' not in html and '<img' not in html and '<script' not in html and 'javascript:' not in html and 'negrito' in html and 'color' in html, f'anotações limpas: {html}')
        checar([i['src'][:10] for i in n['pages'][0]['imgs']] == ['data:image'], 'só a imagem de dentro do arquivo')
        await pg.evaluate("document.querySelector('#comu .cm-app') && document.querySelector('#comu .cm-app').click()")
        await pg.evaluate("window.__comuLugar && window.__comuLugar.ir(null); showPage(3)"); await pg.wait_for_timeout(600)
        checar(await pg.evaluate("window.__xss===undefined"), 'nada do arquivo rodou na página')

        # arquivo que não é ficha
        lixo = drive.novo(name='lixo.json', mime='application/json', parents=[], conteudo='{"oi":1}')
        await pg.evaluate(f"window.__pickerEscolhe={lixo!r}")
        await pg.evaluate("carregarDoDrive()"); await pg.wait_for_timeout(800)
        checar('não é uma ficha' in (await txt(pg, '#savestatus') or ''), 'arquivo errado avisa e não troca')
        checar(await pg.evaluate("JSON.parse(localStorage.getItem('cpr-ficha-v1')).NOME") == 'Malandro', 'arquivo errado não mexe na ficha')
        await ctx.close()

        # sem driveClientId: o menu avisa
        ctx = await contexto(b, drive, com_drive=False)
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: erros.append(str(e)))
        await pg.goto('https://ficha.test/index.html#u=p1'); await pg.wait_for_timeout(1500)
        await pg.click('#comu .cm-fichas-op'); await pg.wait_for_timeout(400)
        checar(await pg.locator('#comu .cm-fx-vazia').count() == 1, 'sem ficha: página vazia com Criar ficha')
        await pg.click('#comu .cm-fx-origem:has-text("Google Drive")'); await pg.wait_for_timeout(500)
        checar('ainda não foi ligado' in (await txt(pg, '#comu .cm-fx-status') or ''), 'sem configuração, avisa')
        await ctx.close()

        # ficha rápida do mestre
        ctx = await contexto(b, drive)
        gm = await ctx.new_page(); gm.on('pageerror', lambda e: erros.append(str(e)))
        await gm.goto('https://ficha.test/index.html#u=gm&login=1'); await gm.wait_for_timeout(1300)
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")'); await gm.fill('label:has-text("Nome da campanha") input', 'Drive')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2500)
        await gm.locator('#comu button').filter(has_text='sala').first.click(); await gm.wait_for_timeout(1500)
        await gm.evaluate("__comuEstado.ferrVer='fichas'; __comuAbrir('ferramentas')"); await gm.wait_for_timeout(800)
        await gm.click('button:has-text("Criar fichas de demonstração")'); await gm.wait_for_timeout(1500)
        await gm.locator('.cm-fb-npc:has-text("Okada")').click(); await gm.wait_for_timeout(700)
        bts = await gm.evaluate("[...document.querySelectorAll('.cm-fr-arq button')].map(b=>b.textContent)")
        checar(bts == ['Baixar', 'Salvar no Drive', 'Carregar do Drive'], f'botões de arquivo na ficha rápida: {bts}')
        await gm.screenshot(path=os.path.join(SAIDA, 'rapida_arquivo_pc.png'))
        await gm.click('[data-fr="drive-salvar"]'); await gm.wait_for_timeout(900)
        salvo = [a for a in drive.arqs.values() if a['name'] == 'ficha-Sargento Okada-ficha.json']
        checar(len(salvo) == 1 and json.loads(salvo[0]['conteudo'])['ficha']['NOME'] == 'Sargento Okada' and 'notas' not in json.loads(salvo[0]['conteudo']), 'ficha rápida salva só a ficha no Drive')
        outra = drive.novo(name='npc.json', mime='application/json', parents=[], conteudo=json.dumps({'app': 'cpr-ficha', 'sistema': 'cpr', 'ficha': {'NOME': 'Trocado', 'PONTOS DE VIDA': '30'}}))
        await gm.evaluate(f"window.__pickerEscolhe={outra!r}")
        await gm.click('[data-fr="drive-abrir"]'); await gm.wait_for_timeout(700)
        checar('Trocado' in (await txt(gm, '.cfm p') or ''), 'ficha rápida pergunta antes de trocar')
        await gm.click('.cfm .ok'); await gm.wait_for_timeout(1500)
        nomes = await gm.evaluate("__comuEstado.d.fichasM.map(f=>f.dados && f.dados.NOME)")
        checar('Trocado' in nomes and 'Sargento Okada' not in nomes, f'NPC trocado: {nomes}')
        # com a sessão aberta como mestre: Fichas › Criar ficha abre fora da sessão, sem a escolha de fichas por cima
        await gm.evaluate("__comuLugar.ir('fichas')"); await gm.wait_for_timeout(600)
        await gm.click('#comu .cm-fx-vazia button:has-text("Criar ficha")'); await gm.wait_for_timeout(900)
        est = await gm.evaluate("({sess: !!__comuEstado.sess, papel: __comuEstado.lob.papel || null, coberta: document.body.classList.contains('cm-semficha'), guardada: document.body.classList.contains('cm-guardada')})")
        checar(est == {'sess': False, 'papel': None, 'coberta': False, 'guardada': True}, f'ficha nova abre fora da sessão: {est}')
        conta = await txt(gm, '.cm-conta-papel')
        checar(conta and 'Drive' not in conta, f'o botão da conta não mostra mais a sessão: {conta}')
        await gm.screenshot(path=os.path.join(SAIDA, 'ficha_guardada_mestre_pc.png'))
        await ctx.close()

        checar(not erros, f'erros: {erros}')
        await b.close()
    if FALHAS:
        sys.exit(1)

asyncio.run(main())
