"""Geradores do mestre (Comunidade › Ferramentas › Geradores): inimigos prontos por nível, encontro (d100) e
Arquitetura NET, tudo lido do PDF do livro que o mestre pôs em Livros (nada do livro fica no site). Um PDF de teste faz
o papel do livro, com inimigos, encontros e tabelas inventados, nas páginas do Livro Básico:
- fichas prontas (412-416): nome girado na lateral, atributos, vida, armas e armadura (com a cópia escondida do modelo
  embaixo, como no livro), perícias e cyberware; o nível sai das frases ("… are considered Mooks")
- encontros (417-418): duas tabelas de d100 com "(1-50) Nome: texto (Use Fulano.)"
- Arquitetura NET (211): a tabela do lobby (1d6) e a dos outros andares (3d6, uma coluna por dificuldade)
- sem o livro: um aviso; com o livro: sortear, criar a ficha (perícia = base − atributo, armadura de cabeça e corpo,
  habilidade do Papel, cyberware), rolar o encontro e ver quem aparece, gerar a Arquitetura dentro das regras"""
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


def esc(s):
    return s.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)')


# ---------- inimigos inventados ----------
# (nome, atr1, atr2, vida, armadura, pb, armas, perícias, equipamento)
INIMIGOS = {
    412: [('Bouncer', ['3', '6', '5', '2', '4'], ['4', '—', '4', '6', '3'], ('35', '18', '6'), 'Kevlar', 7,
           [('Club', '2d6'), ('Heavy Pistol', '3d6')],
           'Athletics 9, Brawling 11, Handgun 10, Language (Native) 5, Language (Streetslang) 5, Local Expert (Your Home) 5, Perception 9, Stealth 7',
           'Heavy Pistol Ammo x20, Radio Communicator'),
          ('Street Punk', ['2', '6', '5', '2', '4'], ['2', '—', '4', '4', '3'], ('20', '10', '4'), 'Leather', 4,
           [('Cheap Pistol', '2d6'), ('Rippers', '2d6')],
           'Athletics 9, Brawling 9, Evasion 7, Handgun 12, Melee Weapon 11',
           'Pistol Ammo x30, Rippers, Techhair')],
    414: [('Hacker', ['7', '5', '4', '7', '4'], ['5', '—', '5', '3', '4'], ('30', '15', '3'), 'Bodyweight Suit', 11,
           [('Very Heavy Pistol', '4d6')],
           'Interface 4, Basic Tech 13, Cryptography 11, Handgun 10, Science (Chemistry) 9, Weird Trick 3',
           'Flashlight, Neural Link (Interface Plugs)')],
    416: [('Firebug', ['5', '8 (6)', '6 (4)', '7', '4'], ['4', '—', '6 (4)', '5', '3'], ('35', '18', '5'), 'M Armorjack', 13,
           [('Flamethrower', '3d6'), ('Heavy Pistol', '3d6')],
           'Combat Awareness 4, Athletics 11 (9), Demolition 13, Heavy Weapons 14',
           'Incendiary Grenade x1, Cybereye x2 (Anti-Dazzle x2), Nasal Filters'),
          ('Chrome Maniac', ['5', '8', '8', '5', '4'], ['7', '—', '8', '10', '0'], ('55', '28', '10'), 'Subdermal', 11,
           [('Popup SMG', '3d6'), ('Wolvers', '3d6')],
           'Athletics 16, Brawling 15, Melee Weapon 17',
           'Cyberarm x2 (Popup SMG, Wolvers), Subdermal Armor')],
}
FRASES = {
    412: ['Bouncers and Street Punks as presented here are considered Mooks (low level foes).'],
    414: ['The Hacker as presented here is considered a Lieutenant.'],
    416: ['The Firebug as presented here is considered a Mini Boss.', 'The Chrome Maniac is built to be a full on boss battle.'],
}


def bloco(t, y0, ini):
    nome, a1, a2, vida, arm, pb, armas, peric, equip = ini
    xs = [149, 234, 319, 404, 489]
    for k, lab in enumerate(['INT', 'REF', 'DEX', 'TECH', 'COOL']):
        t(xs[k] - 30, y0 + 12, lab, 7)
    for k, v in enumerate(a1):
        t(xs[k], y0, v, 20)
    for k, v in enumerate(a2):
        t(xs[k], y0 - 30, v, 20)
    t(120, y0 - 56, 'Hit Points', 7)
    for x, v in zip((192, 374, 510), vida):
        t(x, y0 - 68, v, 20)
    # a cópia escondida do modelo (como no livro): armadura na esquerda, armas na direita
    t(139, y0 - 98, 'Armor', 12); t(180, y0 - 98, 'Kevlar', 12)
    t(119, y0 - 116, 'Head', 12); t(192, y0 - 116, '7 SP', 12); t(119, y0 - 134, 'Body', 12); t(192, y0 - 134, '7 SP', 12)
    t(308, y0 - 98, 'Weapons', 12); t(244, y0 - 116, 'Old Shotgun', 12); t(392, y0 - 116, '5d6', 12); t(244, y0 - 134, 'Old Pistol', 12); t(392, y0 - 134, '4d6', 12)
    # a de verdade, por cima
    t(421, y0 - 98, 'Armor', 12); t(457, y0 - 98, ':', 12); t(462, y0 - 98, arm, 12)
    t(403, y0 - 116, 'Head', 12); t(476, y0 - 116, f'{pb} SP', 12); t(403, y0 - 134, 'Body', 12); t(476, y0 - 134, f'{pb} SP', 12)
    t(221, y0 - 98, 'Weapons', 12)
    for i, (n, d) in enumerate(armas):
        xn, xd = (107, 215) if i % 2 == 0 else (252, 366)
        y = y0 - 116 - 18 * (i // 2)
        t(xn, y, n, 12); t(xd, y, d, 12)
    # perícias e cyberware: rótulo pequeno e o texto em linhas
    def texto(y, rot, txt, x):
        t(111, y, rot, 7)
        linhas, atual = [], ''
        for p in txt.split(' '):
            if len(atual) + len(p) > 70:
                linhas.append(atual); atual = p
            else:
                atual = (atual + ' ' + p).strip()
        linhas.append(atual)
        for k, l in enumerate(linhas):
            t(x, y - 1 - 11 * k, l, 10)
    texto(y0 - 170, 'Skill Bases', peric, 150)
    texto(y0 - 220, 'Cyberware & Special Equipment', equip, 199)
    t(99, y0 - 300, nome, 24, rot=True)


# ---------- encontros inventados ----------
ENCONTROS = [
    ('Daytime Encounters in Test City', [
        ('1-50', 'Street Fight', 'Some punks pick a fight with whoever looks at them wrong. (Use Street Punks.)'),
        ('51-80', 'Door Check', 'A pair of bouncers wants to see some ID before you go in. (Use Bouncers; Add a Club.)'),
        ('81-95', 'Lost Signal', 'A lone hacker is trying to break into a parking meter. (Use Hacker.)'),
        ('96-99', 'Hot Night', 'Someone set fire to the market and is still around. (Use Firebug.)'),
        ('00', 'Rage', 'A full chrome rampage right in front of you. (Use Chrome Maniacs.)'),
    ]),
    ('Evening Encounters in Test City', [
        ('1-20', 'Quiet Street', 'Nothing happens, but you feel watched the whole way. (Use Bouncers.)'),
        ('21-40', 'Night Market', 'Vendors everywhere, and a pickpocket among them. (Use Street Punks.)'),
        ('41-60', 'Blackout', 'The lights go out on the whole block for an hour. (Use Hacker.)'),
        ('61-90', 'Sirens', 'A patrol drives by and stops to ask questions. (Use Bouncers.)'),
        ('91-00', 'Smoke', 'A building is burning two streets away. (Use Firebug.)'),
    ]),
]


def paginas_encontro():
    linhas = []
    for tit, ents in ENCONTROS:
        linhas.append(tit)
        for r, n, txt in ents:
            frase, atual = f'({r}) {n}: {txt}', ''
            for p in frase.split(' '):
                if len(atual) + len(p) > 60:
                    linhas.append(atual); atual = p
                else:
                    atual = (atual + ' ' + p).strip()
            linhas.append(atual)
    meio = len(linhas) // 2
    return {417: linhas[:meio], 418: linhas[meio:]}


# ---------- Arquitetura NET inventada ----------
LOBBY = ['Arquivo DV6', 'Senha DV6', 'Senha DV8', 'Vespa', 'Fantasma', 'Matador']
DIFS = ['Piso Básico', 'Piso Padrão', 'Piso Incomum', 'Piso Avançado']
PROG = ['Cão', 'Vespa', 'Corvo x2', 'Cão', 'Fantasma', 'Corvo', 'Senha DV{d}', 'Arquivo DV{d}', 'Nó de Controle DV{d}', 'Senha DV{d}',
        'Gambá', 'Áspide', 'Escorpião', 'Matador, Gambá', 'Fantasma x3', 'Lich']


def pagina_net(t):
    t(103, 523, 'Roll', 10); t(168, 523, 'Piso Lobby', 10)
    for i, v in enumerate(LOBBY):
        y = 502 - 16.7 * i
        t(108, y, str(i + 1), 10); t(166, y, v, 10)
    t(72, 347, 'Roll', 10); t(68, 335, '(3d6)', 10)
    for k, d in enumerate(DIFS):
        t(127 + 106 * k, 341, d, 10)
    for r in range(3, 19):
        y = 314 - 16.6 * (r - 3)
        t(78 if r < 10 else 75, y, str(r), 10)
        for k in range(4):
            t(134 + 106 * k, y, PROG[r - 3].format(d=6 + 2 * k), 10)


def pdf_livro(paginas=440):
    """a página i do PDF tem o número impresso i - 1"""
    objs = [b'<< /Type /Catalog /Pages 2 0 R >>', None, b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>']
    kids = []
    enc = paginas_encontro()
    for i in range(1, paginas + 1):
        n = i - 1
        ls = []

        def t(x, y, s, tam=10, rot=False):
            m = f'0 1 -1 0 {x} {y}' if rot else f'1 0 0 1 {x} {y}'
            ls.append(f'BT /F1 {tam} Tf {m} Tm ({esc(s)}) Tj ET')
        if n >= 1:
            t(300, 40, str(n), 12)
        t(72, 740, 'Capitulo de teste', 18)
        if n in INIMIGOS:
            for k, ini in enumerate(INIMIGOS[n]):
                bloco(t, 679 - 360 * k, ini)
            for k, f in enumerate(FRASES.get(n, [])):
                t(80, 340 - 13 * k, f, 11)
        if n in enc:
            for k, l in enumerate(enc[n]):
                t(63, 700 - 13.6 * k, l, 10)
        if n == 211:
            pagina_net(t)
        cs = '\n'.join(ls).encode('cp1252')
        objs.append(b'<< /Length ' + str(len(cs)).encode() + b' >>\nstream\n' + cs + b'\nendstream')
        cid = len(objs)
        objs.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {cid} 0 R >>'.encode())
        kids.append(len(objs))
    objs[1] = b'<< /Type /Pages /Kids [' + b' '.join(f'{k} 0 R'.encode() for k in kids) + f'] /Count {paginas} >>'.encode()
    out = bytearray(b'%PDF-1.4\n')
    pos = []
    for i, o in enumerate(objs, 1):
        pos.append(len(out))
        out += f'{i} 0 obj\n'.encode() + o + b'\nendobj\n'
    xref = len(out)
    out += f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode()
    for p in pos:
        out += f'{p:010d} 00000 n \n'.encode()
    out += f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode()
    return bytes(out)


CLICA = "(s)=>{const e=document.querySelector(s);if(!e)throw new Error('sem '+s);e.click()}"


async def clica(pg, sel, espera=300):
    await pg.evaluate(CLICA, sel); await pg.wait_for_timeout(espera)


async def main():
    erros = []
    arq = os.path.join(SAIDA, 'Livro de teste (geradores).pdf')
    open(arq, 'wb').write(pdf_livro())
    async with async_playwright() as p:
        b = await lancar(p)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 900})
        await ctx.route('**/*', handler)
        gm = await ctx.new_page()
        gm.on('pageerror', lambda e: erros.append(str(e)))
        await gm.goto('https://ficha.test/index.html#u=gm&login=1'); await gm.wait_for_timeout(1300)
        await gm.click('.sk-escolha.mestre'); await gm.wait_for_timeout(400)
        await gm.click('button:has-text("Nova sessão")')
        await gm.fill('label:has-text("Nome da campanha") input', 'Geradores')
        await gm.click('#comu button:has-text("Criar sessão")'); await gm.wait_for_timeout(2000)
        await gm.locator("#comu button").filter(has_text="sala").first.click(); await gm.wait_for_timeout(1200)

        # ---------- menu: Geradores ----------
        await gm.click('.cm-interruptor'); await gm.wait_for_timeout(400)
        menu = await gm.evaluate("[...document.querySelectorAll('.cm-tab')].filter(t=>!t.hidden).map(t=>t.textContent)")
        checar('Geradores' in menu, f'o interruptor Mestre mostra a aba Geradores: {menu}')
        await gm.click('.cm-tab[data-ferr="geradores"]'); await gm.wait_for_timeout(600)
        topo = await gm.evaluate("[document.querySelector('.cm-h h2').textContent,[...document.querySelectorAll('.cm-tab')].filter(t=>!t.hidden).map(b=>b.textContent+(b.classList.contains('on')?'*':''))]")
        checar(topo == ['Geradores', ['Fichas', 'Combate', 'Geradores*', 'Netrun', 'Ver como player']], f'a tela Geradores, com as abas do mestre: {topo}')
        sem = await txt(gm, '.cm-ger-sem')
        checar(bool(sem) and 'PDF do Livro Básico' in sem, f'sem o livro: o aviso de pôr o PDF: {sem}')

        # ---------- com o livro ----------
        await gm.set_input_files('input[type=file][accept*="pdf"]', arq); await gm.wait_for_timeout(2000)
        livro = await gm.evaluate("Object.keys(LIVROS).find(id=>LIVROS[id].local)")
        checar(bool(livro), f'o PDF entrou nos livros: {livro}')
        await gm.click('.cm-tab[data-ferr="fichas"]'); await gm.wait_for_timeout(300)
        await gm.click('.cm-tab[data-ferr="geradores"]'); await gm.wait_for_timeout(300)
        await gm.wait_for_function("document.querySelector('.cm-ger-ctrl')", timeout=30000)
        niveis = await gm.evaluate("[...document.querySelectorAll('.cm-ger-ctrl [aria-label=\"Nível dos inimigos\"] button')].map(b=>b.textContent+(b.classList.contains('on')?'*':''))")
        checar(niveis == ['Capangas*', 'Tenentes', 'Minichefes', 'Chefe', 'Qualquer'], f'os níveis que o livro tem: {niveis}')
        lidos = await gm.evaluate("__geradoresTeste.ler('inimigos').then(l=>l.map(n=>[n.nome,n.nivel,n.hp,n.armadura.tipo,n.armadura.corpo,n.armas.map(a=>a.join(' ')).join(' | '),n.penalidade]))")
        checar(lidos == [
            ['Bouncer', 'mook', 35, 'Kevlar', 7, 'Club 2d6 | Heavy Pistol 3d6', 0],
            ['Street Punk', 'mook', 20, 'Leather', 4, 'Cheap Pistol 2d6 | Rippers 2d6', 0],
            ['Hacker', 'tenente', 30, 'Bodyweight Suit', 11, 'Very Heavy Pistol 4d6', 0],
            ['Firebug', 'minichefe', 35, 'M Armorjack', 13, 'Flamethrower 3d6 | Heavy Pistol 3d6', 2],
            ['Chrome Maniac', 'chefe', 55, 'Subdermal', 11, 'Popup SMG 3d6 | Wolvers 3d6', 0]], f'as fichas prontas lidas do PDF (sem a cópia escondida do modelo): {lidos}')
        dica = await txt(gm, '.cm-ger-dica')
        checar(dica == 'O livro sugere 1 capanga pra 1 player.', f'quantos o livro sugere: {dica}')
        await gm.fill('[aria-label="Quantos inimigos"]', '3')
        await clica(gm, '.cm-ger-corpo .cm-row .cm-pri', 500)
        cards = await gm.evaluate("[...document.querySelectorAll('.cm-ger-npc')].map(c=>c.querySelector('.cm-ger-npc-topo b').textContent)")
        checar(len(cards) == 3 and all(c in ('Bouncer', 'Street Punk') for c in cards), f'Sortear: 3 capangas: {cards}')
        await gm.screenshot(path=os.path.join(SAIDA, 'geradores-inimigos.png'))

        # tenente: a ficha criada
        await clica(gm, '[aria-label="Nível dos inimigos"] button:nth-child(2)')
        await clica(gm, '.cm-ger-corpo .cm-row .cm-pri', 500)
        card = await gm.evaluate("(()=>{const c=document.querySelector('.cm-ger-npc');return [[...c.querySelector('.cm-ger-npc-topo').children].filter(e=>e.tagName!=='BUTTON').map(e=>e.textContent).join(' '),[...c.querySelectorAll('.cm-ger-atr b')].map(b=>b.textContent).join(' '),c.querySelector('.cm-ger-txt').innerText]})()")
        checar(card[0] == 'Hacker Tenente' and card[1] == '7 5 4 7 4 5 — 5 3 4' and 'Bodyweight Suit · PB 11 cabeça, 11 corpo' in card[2], f'o cartão do tenente: {card}')
        await clica(gm, '.cm-ger-npc .cm-ger-npc-pe .cm-pri', 1500)
        f = await gm.evaluate("(()=>{const f=(__comuEstado.d.fichasM||[]).find(x=>x.nome==='Hacker');return f?[f.tipo,f.lado,f.dados]:null})()")
        checar(f is not None and f[0] == 'npc' and f[1] == 'inimigo', f'Criar ficha: vai pras fichas de NPC, do lado dos inimigos: {f and f[:2]}')
        if f:
            d = f[2]
            ok = (d.get('INT') == '7' and d.get('PONTOS DE VIDA') == '30' and d.get('PAPEL') == 'Netrunner' and d.get('HABILIDADE DO PAPEL') == 'Interface' and d.get('NIVEL') == '4'
                  and d.get('NVL 59 TÉCNICAS') == '6' and d.get('NVL 22 EDUCAÇÃO A') == '4' and d.get('NVL 46 ARMAS A') == '5' and d.get('CIÊNCIA 1') == 'Chemistry' and d.get('NVL SUB CIÊNCIA 1') == '2'
                  and d.get('ARMADURA 1') == 'Corpo — Bodyweight Suit' and d.get('PB 1') == '11' and d.get('ARMADURA 2') == 'Cabeça — Bodyweight Suit'
                  and d.get('ARMA 1') == 'Very Heavy Pistol' and d.get('DANO 1') == '4d6' and d.get('EQUIPAMENTO NEURAL 1') == 'Neural Link (Interface Plugs)'
                  and d.get('EQUIPAMENTO 1') == 'Flashlight' and 'Weird Trick 3' in d.get('NOTAS', ''))
            checar(ok, f'a ficha: atributos, vida, Papel, perícia = base − atributo, armadura, armas, cyberware; o que não tem campo vai pras notas: {d}')
            # o boneco: já vem um no cartão, tocar troca, e a ficha leva o que está na tela
            foto = "document.querySelector('.cm-ger-npc .cm-ger-foto img').src"
            ids = "(src)=>BONECOS.map(b=>b.id).filter(id=>bonecoUrl(id)===src)"
            checar(await gm.evaluate(ids, await gm.evaluate(foto)) == [d.get('__boneco')] and '__img' not in d, f'a ficha criada leva só o nome do boneco do cartão: {d.get("__boneco")}')
            antes = await gm.evaluate(foto)
            await clica(gm, '.cm-ger-npc .cm-ger-foto')
            checar(await gm.evaluate(foto) != antes, 'tocar no boneco do cartão troca por outro')
        # minichefe com "8 (6)": o atributo sem armadura e a penalidade; criar de novo numera
        await clica(gm, '[aria-label="Nível dos inimigos"] button:nth-child(3)')
        await clica(gm, '[aria-label="Criar a ficha como"] button:nth-child(2)')
        await gm.fill('[aria-label="Quantos inimigos"]', '2')
        await clica(gm, '.cm-ger-corpo .cm-row .cm-pri', 500)
        await gm.evaluate("[...document.querySelectorAll('.cm-ger-corpo .cm-row .cm-btn')].find(b=>b.textContent.startsWith('Criar as')).click()"); await gm.wait_for_timeout(1500)
        fb = await gm.evaluate("(__comuEstado.d.fichasM||[]).filter(x=>/^Firebug/.test(x.nome)).map(x=>[x.nome,x.tipo,x.dados.REF,x.dados['PENALIDADE 1'],x.dados['NVL 6 CORPORAIS'],x.dados['CIBERÓPTICO DIREITO 1'],x.dados['CAIXA DE SELEÇÃO CIBERÓPTICO DIREITO'],x.dados['CYBERWARE INTERNO 1']]).sort()")
        checar(fb == [['Firebug 1', 'monstro', '8', '-2', '5', 'Cybereye x2 (Anti-Dazzle x2)', True, 'Nasal Filters'], ['Firebug 2', 'monstro', '8', '-2', '5', 'Cybereye x2 (Anti-Dazzle x2)', True, 'Nasal Filters']],
               f'"Criar as 2 fichas" como monstro: numeradas, REF sem armadura, penalidade, cyberware no lugar: {fb}')

        # ---------- encontro ----------
        await clica(gm, '.cm-ger > .cm-ger-seg button:nth-child(2)', 800)
        await gm.wait_for_function("document.querySelector('[aria-label=\"Tabela de encontro\"]')", timeout=30000)
        horas = await gm.evaluate("[...document.querySelectorAll('[aria-label=\"Tabela de encontro\"] button')].map(b=>b.textContent)")
        checar(horas == ['Dia', 'Noite'], f'as duas tabelas de encontro: {horas}')
        enc = await gm.evaluate("__geradoresTeste.ler('encontros').then(t=>t.map(x=>[x.titulo,x.entradas.map(e=>[e.de,e.ate,e.nome])]))")
        checar(enc == [['Daytime Encounters in Test City', [[1, 50, 'Street Fight'], [51, 80, 'Door Check'], [81, 95, 'Lost Signal'], [96, 99, 'Hot Night'], [100, 100, 'Rage']]],
                       ['Evening Encounters in Test City', [[1, 20, 'Quiet Street'], [21, 40, 'Night Market'], [41, 60, 'Blackout'], [61, 90, 'Sirens'], [91, 100, 'Smoke']]]],
               f'as entradas lidas do PDF (00 = 100): {enc}')
        await clica(gm, '.cm-ger-corpo .cm-row .cm-pri', 600)
        rol = await gm.evaluate("[+document.querySelector('.cm-ger-rolagem').textContent,document.querySelector('.cm-ger-enc-topo span b').textContent]")
        faixas = {'Street Fight': (1, 50), 'Door Check': (51, 80), 'Lost Signal': (81, 95), 'Hot Night': (96, 99), 'Rage': (100, 100)}
        r0 = 100 if rol[0] == 0 else rol[0]
        checar(rol[1] in faixas and faixas[rol[1]][0] <= r0 <= faixas[rol[1]][1], f'Rolar d100: a entrada da faixa do número: {rol}')
        await gm.evaluate("document.querySelector('.cm-ger-tabela').open=true")
        await gm.evaluate("[...document.querySelectorAll('.cm-ger-ent')].find(b=>b.textContent.includes('Door Check')).click()"); await gm.wait_for_timeout(500)
        esc_ = await gm.evaluate("[document.querySelector('.cm-ger-enc-txt').textContent,[...document.querySelectorAll('.cm-ger-grupo .cm-ger-npc-topo b')].map(b=>b.textContent)]")
        checar(esc_[0] == 'A pair of bouncers wants to see some ID before you go in. (Use Bouncers; Add a Club.)' and esc_[1] == ['Bouncer'], f'escolher na tabela: o texto e quem aparece, pra criar a ficha: {esc_}')
        await gm.evaluate("[...document.querySelectorAll('.cm-ger-ent')].find(b=>b.textContent.includes('Rage')).click()"); await gm.wait_for_timeout(500)
        rage = await gm.evaluate("[...document.querySelectorAll('.cm-ger-ent.on small')].map(s=>s.textContent).concat([...document.querySelectorAll('.cm-ger-grupo .cm-ger-npc-topo b')].map(b=>b.textContent))")
        checar(rage == ['00', 'Chrome Maniac'], f'"(00)" é o 100 e "Chrome Maniacs" acha o Chrome Maniac: {rage}')
        await gm.screenshot(path=os.path.join(SAIDA, 'geradores-encontro.png'))

        # ---------- Arquitetura NET ----------
        await clica(gm, '.cm-ger > .cm-ger-seg button:nth-child(3)', 800)
        await gm.wait_for_function("document.querySelector('[aria-label=\"Dificuldade da Arquitetura\"]')", timeout=30000)
        difs = await gm.evaluate("[...document.querySelectorAll('[aria-label=\"Dificuldade da Arquitetura\"] button')].map(b=>b.textContent+(b.classList.contains('on')?'*':''))")
        checar(difs == ['Básico', 'Padrão*', 'Incomum', 'Avançado'], f'as dificuldades vêm das colunas da tabela: {difs}')
        await clica(gm, '.cm-ger-corpo .cm-row .cm-pri', 500)
        mapa = await gm.evaluate("[document.querySelectorAll('.cm-ger-andar').length,document.querySelectorAll('.cm-ger-andar.lobby').length,document.querySelector('.cm-ger-resumo').textContent]")
        checar(mapa[0] >= 3 and mapa[1] == 2 and mapa[2].startswith(f'{mapa[0]} andares'), f'Gerar: um quadrado por andar, os 2 primeiros do lobby: {mapa}')
        await gm.screenshot(path=os.path.join(SAIDA, 'geradores-net.png'))
        # as regras, em muitas Arquiteturas
        regras = await gm.evaluate("""(async()=>{const bad=[];const col=['6','8','10','12'];
          for(let n=0;n<150;n++){const dif=n%4,a=await __geradoresTeste.arquitetura(dif);const P=a.principal.length;
            const tot=P+a.galhos.reduce((s,g)=>s+g.andares.length,0);
            if(tot!==a.total||tot<3||tot>18)bad.push('total '+tot+' '+a.total);
            if(!a.principal[0].lobby||!a.principal[1].lobby||a.principal.slice(2).some(x=>x.lobby))bad.push('lobby');
            for(const g of a.galhos){if(g.de<2||g.de+g.andares.length>=P)bad.push('galho '+g.de+'+'+g.andares.length+' P'+P);}
            const todos=[...a.principal.slice(2),...a.galhos.flatMap(g=>g.andares)].map(x=>x.o);
            for(const o of todos){if(/DV/.test(o)&&!o.endsWith('DV'+col[dif]))bad.push('coluna '+o);}
            const progs=[...a.principal,...a.galhos.flatMap(g=>g.andares)].map(x=>x.o).filter(o=>!/Arquivo|Nó de Controle/.test(o));
            const rep=progs.filter((o,i)=>progs.indexOf(o)!==i);if(rep.length&&new Set(progs).size<8)bad.push('repetido '+rep);}
          return bad})()""")
        checar(regras == [], f'150 Arquiteturas: 3d6 andares, lobby nos 2 primeiros, galhos só depois do 2º e mais curtos que o principal, a coluna da dificuldade, Programa/Senha sem repetir: {regras[:5]}')

        formas = await gm.evaluate("""(async()=>{const bad=[],vistos={};
          for(let n=0;n<120;n++){const f=['garfo','tridente','h','surpresa'][n%4],a=await __geradoresTeste.arquitetura(n%4,f);const P=a.principal.length;vistos[a.formato]=1;
            const tot=P+a.galhos.reduce((s,g)=>s+g.andares.length,0);
            if(tot!==a.total||tot>18)bad.push(f+' total '+tot);
            for(const g of a.galhos){if(g.de<2||g.de+g.andares.length>P)bad.push(f+' galho '+g.de+'+'+g.andares.length+' P'+P);}
            if(f==='garfo'&&a.galhos.length!==1)bad.push('garfo '+a.galhos.length);
            if(f==='tridente'&&(a.galhos.length!==2||a.galhos[0].de!==a.galhos[1].de))bad.push('tridente');
            if(f==='h'){const l=a.ligacoes[0];if(a.galhos.length!==1||a.galhos[0].de!==2||!l||a.principal[l.a[1]].andar!==a.galhos[0].andares[l.b[1]].andar)bad.push('h '+JSON.stringify(l));}}
          return [bad,Object.keys(vistos).sort()]})()""")
        checar(formas[0] == [] and len(formas[1]) >= 3, f'formatos Garfo, Tridente, H e Surpresa: {formas[0][:5]} {formas[1]}')
        await gm.click('.cm-net-fmt:has(b:text-is("H"))'); await gm.click('#comu button:has-text("Gerar")'); await gm.wait_for_timeout(500)
        hmapa = await gm.evaluate("[document.querySelector('.cm-ger-resumo').textContent, document.querySelectorAll('.cm-net-linhas path.ponte').length]")
        checar(hmapa[0].startswith('H ·') and hmapa[1] == 1, f'o gerador desenha o H com a ponte: {hmapa}')
        await gm.screenshot(path='tests/saida/ger_h.png')

        checar(not erros, f'sem erros na página: {erros}')
        await b.close()
    if FALHAS:
        print(f'\n{len(FALHAS)} falha(s)')
        sys.exit(1)


asyncio.run(main())
