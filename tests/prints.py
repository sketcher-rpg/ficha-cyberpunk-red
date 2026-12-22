"""Prints de antes e depois, sempre da tela inteira. Quem roda é a ação Prints; pra pedir, use tools/prints.sh.

    python3 tests/prints.py <pasta-antes> <pasta-depois> <saida>     (o roteiro vem em ROTEIRO)

O roteiro é o corpo de uma função Python assíncrona que recebe `s` e roda igual nas duas versões, em cada tela e tema:

    pg = await s.abrir('#solo=1')            uma aba do site (o começo do endereço é opcional)
    gm, p1 = await s.sala()                  mestre e player numa sessão com a sala aberta (p1 já na ficha)
    await s.foto(pg, 'anotacoes')            um print da tela inteira
    s.fase ('antes'/'depois'), s.tela, s.tema, s.cel      pra quando o passo só existe numa delas

Tudo de tests/apoio.py também está à mão (IR_FICHA, buscar, txt...). TELAS e TEMAS escolhem o que fotografar.
Sai um PNG por print, com o antes e o depois lado a lado, e resumo.txt com o que mudou, o que ficou igual e os erros. O brilho sorteado dos botões também conta como mudança, então
uma diferença pequena pode ser só ele: olhe o print.
"""
import asyncio
import os
import subprocess
import sys
import textwrap
import traceback

TELAS = {'pc': (1400, 900), 'pc-grande': (1920, 1080), 'celular': (393, 852), 'estreito': (360, 740), 'deitado': (852, 393)}
FASES = ('antes', 'depois')


def lista(nome, padrao, validos):
    itens = [x.strip() for x in (os.environ.get(nome) or padrao).split(',') if x.strip()]
    errados = [x for x in itens if x not in validos]
    if errados:
        sys.exit(f'{nome}: não conheço {", ".join(errados)}. Vale: {", ".join(validos)}')
    return itens


def combinacoes():
    return [(t, c) for t in lista('TELAS', 'pc,celular', TELAS) for c in lista('TEMAS', 'claro,escuro', ('claro', 'escuro'))]


def compilar():
    """o roteiro vira uma função; erro de escrita aparece antes de abrir navegador"""
    corpo = textwrap.dedent(os.environ.get('ROTEIRO') or '').strip('\n')
    if not corpo.strip():
        sys.exit('Falta o roteiro (ROTEIRO)')
    escopo = {}
    exec(compile('async def roteiro(s):\n' + textwrap.indent(corpo, '    '), 'roteiro', 'exec'), escopo)
    return escopo


# ---------- fotografar uma versão (um processo pra cada, porque apoio.py lê a pasta do site ao ser importado) ----------
async def fotografar(fase, arvore, saida):
    montado = os.path.join(arvore, 'montado')
    os.environ['SKETCHER_SITE'] = montado if os.path.isfile(os.path.join(montado, 'index.html')) else arvore
    sys.path.insert(0, os.path.join(arvore, 'tests'))
    sys.argv = ['x', 'ok']
    import apoio
    import sala_teste
    escopo = compilar()
    escopo.update({k: v for k, v in vars(apoio).items() if not k.startswith('_')})
    avisos = []

    class Sessao:
        def __init__(self, tela, tema):
            self.fase, self.tela, self.tema, self.cel = fase, tela, tema, not tela.startswith('pc')
            self.ponte, self.ultima = None, None

        async def preparar(self, p):
            w, a = TELAS[self.tela]
            tam = {'width': w, 'height': a}
            self.b = await apoio.lancar(p)
            self.ctx = await self.b.new_context(viewport=tam, screen=tam, is_mobile=self.cel, has_touch=self.cel,
                                                device_scale_factor=2 if self.cel else 1, reduced_motion='reduce')
            await self.ctx.route('**/*', apoio.handler)
            await self.ctx.add_init_script("try{localStorage.setItem('cpr-escuro','%s')}catch(e){}" % ('1' if self.tema == 'escuro' else '0'))

        async def abrir(self, endereco='', quem=None):
            pg = await self.ctx.new_page()
            pg.on('pageerror', lambda e: avisos.append(f'erro na página ({self.tela}-{self.tema}): {e}'))
            if quem:
                endereco = f'#u={quem}&login=1'
                if self.ponte:
                    await pg.route_web_socket('wss://sala.test/**', self.ponte.rota(pg, quem))
            await pg.goto('https://ficha.test/index.html' + endereco)
            await pg.wait_for_timeout(1500)
            self.ultima = pg
            return pg

        async def sala(self, nome='Noites de Cromo', personagem='Kira Volt'):
            self.ponte = sala_teste.Ponte()
            await self.ponte.iniciar()
            await sala_teste.ligar_sala(self.ctx, None, self.ponte)
            gm = await self.abrir(quem='gm')
            await gm.click('.sk-escolha.mestre')
            await gm.click('button:has-text("Nova sessão")')
            await gm.fill('label:has-text("Nome da campanha") input', nome)
            await gm.select_option('label:has-text("Entrada") select', 'automatica')
            await gm.click('#comu button:has-text("Criar sessão")')
            await gm.wait_for_timeout(2500)
            codigo = await apoio.txt(gm, '.cm-codigo.grande span')
            await gm.locator('#comu button').filter(has_text='Abrir sala').first.click()
            await gm.wait_for_timeout(1200)
            p1 = await self.abrir(quem='p1')
            await p1.click('.sk-escolha.player')
            await apoio.buscar(p1, codigo)
            await p1.click('#comu button:has-text("Confirmar entrada")')
            await p1.wait_for_timeout(1500)
            await p1.evaluate(apoio.IR_FICHA)
            await p1.wait_for_timeout(900)
            await p1.evaluate("(d)=>{window.__fichaAplicar({...window.__fichaLocal(),...d},Object.keys(d));if(typeof save==='function')save()}", {'NOME': personagem})
            await p1.wait_for_timeout(2500)
            for pg in (gm, p1):  # os avisos da entrada saem da frente (aparecem em momentos diferentes a cada vez)
                await pg.evaluate("document.querySelectorAll('.cm-toast').forEach((t)=>t.remove())")
            return gm, p1

        async def foto(self, pg, nome, espera=700):
            self.ultima = pg
            await pg.bring_to_front()
            await pg.wait_for_timeout(espera)
            await pg.screenshot(path=os.path.join(saida, f'{self.tela}-{self.tema}-{nome}.png'))

        async def fechar(self):
            await self.b.close()
            if self.ponte:
                self.ponte.proc.stdin.close()
                await self.ponte.proc.wait()

    vez = asyncio.Semaphore(2)

    async def rodada(p, tela, tema):
        async with vez:
            s = Sessao(tela, tema)
            await s.preparar(p)
            try:
                await asyncio.wait_for(escopo['roteiro'](s), 240)
            except Exception as e:  # noqa: BLE001 (uma tela que falha não derruba as outras)
                linhas = [f.lineno - 1 for f in traceback.extract_tb(e.__traceback__) if f.filename == 'roteiro']
                onde = f' na linha {linhas[-1]} do roteiro' if linhas else ''
                avisos.append(f'FALHOU ({tela}-{tema}){onde}: {type(e).__name__}: {(str(e).splitlines() or [''])[0][:300]}')
                if s.ultima:
                    try:
                        await s.ultima.screenshot(path=os.path.join(saida, f'{tela}-{tema}-FALHOU.png'))
                    except Exception:  # noqa: BLE001
                        pass
            finally:
                await s.fechar()

    async with apoio.async_playwright() as p:
        await asyncio.gather(*(rodada(p, *c) for c in combinacoes()))
    with open(os.path.join(saida, 'avisos.txt'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(avisos))


# ---------- juntar as duas versões ----------
def juntar(pastas, saida):
    from PIL import Image, ImageChops, ImageDraw, ImageFont
    fonte = next((ImageFont.truetype(f, 28) for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',) if os.path.exists(f)), None) or ImageFont.load_default(28)
    resumo, falhou = [], False
    nomes = sorted({f for d in pastas.values() for f in os.listdir(d) if f.endswith('.png')})
    for nome in nomes:
        im = {k: Image.open(os.path.join(d, nome)).convert('RGB') for k, d in pastas.items() if os.path.exists(os.path.join(d, nome))}
        w, a = next(iter(im.values())).size
        folha = Image.new('RGB', (w * 2 + 60, a + 70), (138, 138, 138))
        d = ImageDraw.Draw(folha)
        for i, fase in enumerate(FASES):
            x = 20 + i * (w + 20)
            d.text((x, 10), fase.capitalize() + ('' if fase in im else ' (não tem este print)'), fill='white', font=fonte)
            if fase in im:
                folha.paste(im[fase], (x, 50))
        folha.save(os.path.join(saida, nome), optimize=True)
        if len(im) < 2:
            resumo.append(f'só {next(iter(im))}  {nome}')
        else:
            dif = ImageChops.difference(im['antes'], im['depois']).convert('L').point(lambda v: 255 if v else 0)
            n = dif.histogram()[255] * 100 / (w * a)
            resumo.append(f'mudou {n:.2f}%  {nome}' if n else f'igual  {nome}')
    for fase, d in pastas.items():
        caminho = os.path.join(d, 'avisos.txt')
        avisos = open(caminho, encoding='utf-8').read().splitlines() if os.path.exists(caminho) else ['FALHOU: não terminou (veja o log da ação)']
        falhou = falhou or any(x.startswith('FALHOU') for x in avisos)
        resumo += [f'{fase}: {x}' for x in avisos]
    texto = '\n'.join(resumo)
    print(texto)
    with open(os.path.join(saida, 'resumo.txt'), 'w', encoding='utf-8') as f:
        f.write(texto + '\n')
    return falhou or not nomes


if __name__ == '__main__':
    if sys.argv[1] == '--fase':
        asyncio.run(fotografar(*sys.argv[2:5]))
    else:
        antes, depois, saida = (os.path.abspath(x) for x in sys.argv[1:4])
        combinacoes()
        compilar()
        pastas = {k: os.path.join(saida + '-partes', k) for k in FASES}
        for pasta in (saida, *pastas.values()):
            os.makedirs(pasta, exist_ok=True)
        procs = [subprocess.Popen([sys.executable, os.path.abspath(__file__), '--fase', k, arv, pastas[k]], cwd=arv) for k, arv in zip(FASES, (antes, depois))]
        for pr in procs:
            pr.wait()
        sys.exit(1 if juntar(pastas, saida) else 0)
