"""Gera as peças da tela inicial (src/inicio/) a partir dos SVGs exportados do desenho (um por tamanho de tela).

    python3 tools/inicio/gerar.py PASTA_DO_DESENHO PASTA_DAS_FONTES SAIDA

PASTA_DO_DESENHO: os SVGs "Sketcher · Desktop/Tablet/Celular" exportados do Figma (não vão pro repositório).
PASTA_DAS_FONTES: Alegreya[wght].ttf e Caveat[wght].ttf (Google Fonts, OFL). Precisa de Playwright + Chrome.
Depois: os arquivos arte-*.svg trocam IMG:<hash> pelas imagens de src/publico/inicio/ (fundo, pergaminho, mascote) e
ganham class="ini-arte"; a moldura e o canto saem do info-*.json (ver o commit que criou a tela inicial).

arte-<modo>.svg: o desenho sem fundo, sem moldura, sem os textos (viram <text> com a fonte), sem os cards dos
sistemas, a dica e o miolo do card da conta (esses viram HTML). moldura-<modo>.svg: as linhas da moldura.
"""
import asyncio, json, re, hashlib, base64, os, sys
from playwright.async_api import async_playwright

X = sys.argv[1].rstrip('/') + '/'
FONTES_DIR = sys.argv[2].rstrip('/')
OUT = sys.argv[3].rstrip('/') + '/'
IMG_NOMES = {}

C = '#EDC584'; ESC = '#2D1930'; CLARO = '#FBE0AE'; ROXO = '#633051'
def T(id_, linhas, tipo='misto', peso=400, cor=ESC, fam='Sk Alegreya', estrelas=None):
    return dict(id=id_, linhas=linhas if isinstance(linhas, list) else [linhas], tipo=tipo, peso=peso, cor=cor, fam=fam, estrelas=estrelas)

MODOS = {
  'pc': dict(arq='Sketcher #U00b7 Desktop.svg', p='r.0', W=1440, H=924,
    fundo=['0', '1'], moldura=['2', '3'], cantos=['4', '5'],
    tirar=['152', '153.3.1', '153.5', '153.6', '154.55', '155.0.0.4', '155.0.0.5', '155.0.0.6', '156.3.0.3', '156.3.1.3', '156.3.2.3', '156.3.4', '156.4', '162.3', '162.4'],
    textos=[T('152.0', 'RPG HUB', 'caps', 700, C), T('153.3.1', 'O PORTAL DA SUA MESA', 'caps', 700, C),
            T('153.5', 'Seu hub de RPG', 'misto', 700, ESC, 'Sk Caveat'),
            T('153.6', ['Organize sua campanha, reúna seu grupo e jogue', 'sem limites.'], 'misto', 400, CLARO),
            T('154.55', 'GUARDIÃO DO PORTAL', 'caps', 700, C, estrelas='dois'),
            T('155.0.0.4.0', '01 / SISTEMAS', 'caps', 700, ROXO), T('155.0.0.4.1', 'Escolha seu sistema', 'misto', 800),
            T('156.3.0.3', 'Jogue com seus amigos em mesas online.'), T('156.3.1.3', 'Acesse seus livros e fichas em um só lugar.'),
            T('156.3.2.3', 'Tudo o que você precisa para sua campanha.'), T('156.3.4', 'Bora jogar?', 'misto', 700, ESC, 'Sk Caveat'),
            T('156.4.0', 'SKETCHER / RPG HUB', 'caps', 700, C), T('156.4.1', 'FEITO PARA A SUA MESA', 'caps', 700, C, estrelas='esq'),
            T('162.3.0', '02 / CONTA', 'caps', 700, ROXO), T('162.3.1', 'Bem-vindo ao Sketcher!', 'misto', 800)]),
  'tab': dict(arq='Sketcher #U00b7 Tablet.svg', p='r', W=820, H=1159,
    fundo=['0', '1'], moldura=['2', '3'], cantos=['4', '5'],
    tirar=['104', '105.3.1', '105.5', '105.6', '106.55', '107.0.0.4', '107.0.0.5', '107.0.0.6', '108.5.0.3', '108.5.1.3', '108.5.2.3', '108.7', '108.8', '114.3', '114.4'],
    textos=[T('104.0', 'RPG HUB', 'caps', 700, C), T('105.3.1', 'O PORTAL DA SUA MESA', 'caps', 700, C),
            T('105.5', 'Seu hub de RPG', 'misto', 700, ESC, 'Sk Caveat'),
            T('105.6', ['Organize sua campanha, reúna seu grupo e jogue sem', 'limites.'], 'misto', 400, CLARO),
            T('106.55', 'GUARDIÃO DO PORTAL', 'caps', 700, C, estrelas='dois'),
            T('107.0.0.4.0', '01 / SISTEMAS', 'caps', 700, ROXO), T('107.0.0.4.1', 'Escolha seu sistema', 'misto', 800),
            T('108.5.0.3', ['Jogue com seus amigos em mesas', 'online.']), T('108.5.1.3', ['Acesse seus livros e fichas em um só', 'lugar.']),
            T('108.5.2.3', ['Tudo o que você precisa para sua', 'campanha.']), T('108.7', 'Bora jogar?', 'misto', 700, ESC, 'Sk Caveat'),
            T('108.8.0', 'SKETCHER / RPG HUB', 'caps', 700, C), T('108.8.1', 'FEITO PARA A SUA MESA', 'caps', 700, C, estrelas='esq'),
            T('114.3.0', '02 / CONTA', 'caps', 700, ROXO), T('114.3.1', 'Bem-vindo ao Sketcher!', 'misto', 800)]),
  'cel': dict(arq='Sketcher #U00b7 Celular.svg', p='r.0', W=390, H=1509,
    fundo=['0', '1'], moldura=['2', '3'], cantos=['4', '5'],
    tirar=['104.3.1', '104.5', '104.6', '105.55', '106.0.0.4', '106.0.0.5', '106.0.0.6', '107.5.0.3', '107.5.1.3', '107.5.2.3', '107.7', '107.8', '113.3', '113.4'],
    textos=[T('104.3.1', 'O PORTAL DA SUA MESA', 'caps', 700, C),
            T('104.5', 'Seu hub de RPG', 'misto', 700, ESC, 'Sk Caveat'),
            T('104.6', ['Organize sua campanha, reúna seu grupo e jogue sem', 'limites.'], 'misto', 400, CLARO),
            T('105.55', 'GUARDIÃO DO PORTAL', 'caps', 700, C, estrelas='dois'),
            T('106.0.0.4.0', '01 / SISTEMAS', 'caps', 700, ROXO), T('106.0.0.4.1', 'Escolha seu sistema', 'misto', 800),
            T('107.5.0.3', 'Jogue com seus amigos em mesas online.'), T('107.5.1.3', 'Acesse seus livros e fichas em um só lugar.'),
            T('107.5.2.3', 'Tudo o que você precisa para sua campanha.'), T('107.7', 'Bora jogar?', 'misto', 700, ESC, 'Sk Caveat'),
            T('107.8.0', 'SKETCHER / RPG HUB', 'caps', 700, C), T('107.8.1', 'FEITO PARA A SUA MESA', 'caps', 700, C, estrelas='esq'),
            T('113.3.0', '02 / CONTA', 'caps', 700, ROXO), T('113.3.1', 'Bem-vindo ao Sketcher!', 'misto', 800)]),
}

FONTES = ('<style>'
          f'@font-face{{font-family:"Sk Alegreya";src:url(file://{FONTES_DIR}/Alegreya%5Bwght%5D.ttf);font-weight:400 900}}'
          f'@font-face{{font-family:"Sk Caveat";src:url(file://{FONTES_DIR}/Caveat%5Bwght%5D.ttf);font-weight:400 700}}'
          '</style>')

JS = r'''
async ([p, tirar, fundo, moldura, cantos, textos, W, H]) => {
  const svg = document.querySelector('svg');
  const no = (rel) => { const parts = (rel === '' ? p : p + '.' + rel).split('.').slice(1).map(Number); let el = svg; for (const k of parts) el = [...el.children].filter(c => c.tagName !== 'defs')[k]; return el; };
  await document.fonts.load('700 20px "Sk Alegreya"'); await document.fonts.load('400 20px "Sk Alegreya"'); await document.fonts.load('800 20px "Sk Alegreya"'); await document.fonts.load('700 20px "Sk Caveat"');
  const ctx = document.createElement('canvas').getContext('2d');
  const med = (t, peso, fam, tam) => { ctx.font = `${peso} ${tam}px "${fam}"`; ctx.letterSpacing = '0px'; const m = ctx.measureText(t); return { w: m.width, asc: m.actualBoundingBoxAscent, desc: m.actualBoundingBoxDescent, l: m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight }; };
  const r1 = (v) => Math.round(v * 100) / 100;
  // caixas dos textos antes de tirar
  const saida = { textos: [], moldura: [], cantos: [] };
  const caixas = textos.map(t => { const b = no(t.id).getBBox(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
  const nos = { tirar: tirar.map(no), fundo: fundo.map(no), moldura: moldura.map(no), cantos: cantos.map(no) };
  saida.moldura = nos.moldura.map(e => e.outerHTML);
  saida.cantos = nos.cantos.map(e => e.outerHTML);
  for (const e of [...nos.tirar, ...nos.fundo, ...nos.moldura, ...nos.cantos]) e.remove();
  // outros cantos (os 6 que sobraram: 3 cantos espelhados)
  const raiz = p === 'r' ? svg : no('');
  const resto = [...raiz.children].filter(c => c.tagName === 'path' && /C99665/.test(c.getAttribute('stroke') || '') );
  resto.forEach(e => e.remove());
  const ns = 'http://www.w3.org/2000/svg';
  for (const el of [...svg.querySelectorAll('path[fill="#D4A57F"]')]) {
    const b = el.getBBox(); const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', r1(b.x + b.width / 2)); c.setAttribute('cy', r1(b.y + b.height / 2)); c.setAttribute('r', r1(b.width / 2));
    c.setAttribute('fill', '#D4A57F'); if (el.getAttribute('opacity')) c.setAttribute('opacity', el.getAttribute('opacity')); el.replaceWith(c);
  }
  let nb = 0;
  for (const el of svg.querySelectorAll('path[fill="#D8AA74"], path[opacity="0.87"]')) el.setAttribute('class', 'ini-brilho b' + (nb++ % 4));
  for (const el of svg.querySelectorAll('circle[fill^="url(#paint"]')) el.setAttribute('class', 'ini-aura');
  // textos
  const grupo = document.createElementNS(ns, 'g'); grupo.setAttribute('class', 'ini-txt');
  // espaçamento dos rótulos em maiúsculas (o do "O PORTAL DA SUA MESA" vale pros que têm estrela)
  const refs = {};
  const ordem = textos.map((t, i) => i).sort((a, b) => (textos[a].estrelas ? 1 : 0) - (textos[b].estrelas ? 1 : 0));
  ordem.forEach((i) => { const t = textos[i];
    const bb = caixas[i];
    const linhas = t.linhas;
    let tam, ls = 0, texto0 = linhas[0];
    if (t.tipo === 'caps') {
      const m = med(texto0, t.peso, t.fam, 100);
      if (t.estrelas) {
        // tamanho do rótulo parecido; o espaçamento sai da largura do texto no desenho (sem as estrelas)
        const ref = refs[t.estrelas === 'dois' ? 'O PORTAL DA SUA MESA' : 'SKETCHER / RPG HUB']; tam = ref.tam;
        const alvo = t.estrelas === 'dois' ? bb.w * 0.7656 : bb.w - 14.2 * (bb.w / 132.1);
        const mm = med(texto0, t.peso, t.fam, tam); ls = (alvo - (mm.l + mm.r)) / (texto0.length - 1);
      }
      else {
        tam = bb.h / ((m.asc + m.desc) / 100);
        const mm = med(texto0, t.peso, t.fam, tam);
        ls = (bb.w - (mm.l + mm.r)) / (texto0.length - 1);
        refs[texto0] = { tam, ls };
      }
    } else {
      const larg = Math.max(...linhas.map(l => { const m = med(l, t.peso, t.fam, 100); return m.l + m.r; }));
      const iw = linhas.map(l => { const m = med(l, t.peso, t.fam, 100); return m.l + m.r; });
      const k = iw.indexOf(larg);
      tam = bb.w / (larg / 100);
    }
    const m0 = med(texto0, t.peso, t.fam, tam);
    const ult = linhas[linhas.length - 1], mu = med(ult, t.peso, t.fam, tam);
    // texto com estrelas: centraliza na caixa (as estrelas ficam nas pontas)
    const largTxt = (m0.l + m0.r) + ls * (texto0.length - 1);
    let x = bb.x + m0.l;
    const est = [];
    const tamEst = t.estrelas === 'esq' ? 8.2 : 9.2 * (tam / 10.87);
    if (t.estrelas === 'dois') { x = bb.x + (bb.w - largTxt) / 2 + m0.l; est.push(bb.x, bb.x + bb.w - tamEst); }
    if (t.estrelas === 'esq') { x = bb.x + bb.w - largTxt + m0.l; est.push(bb.x); }
    const y0 = bb.y + (t.estrelas ? (bb.h - (m0.asc + m0.desc)) / 2 : 0) + m0.asc;
    const yN = bb.y + bb.h - mu.desc;
    const passo = linhas.length > 1 ? (yN - y0) / (linhas.length - 1) : 0;
    const el = document.createElementNS(ns, 'text');
    el.setAttribute('fill', t.cor); el.setAttribute('font-family', t.fam); el.setAttribute('font-weight', t.peso); el.setAttribute('font-size', r1(tam));
    linhas.forEach((l, j) => {
      const sp = document.createElementNS(ns, 'tspan');
      const mj = med(l, t.peso, t.fam, tam);
      sp.setAttribute('x', r1(bb.x + mj.l + (t.estrelas ? x - bb.x - m0.l : 0)));
      sp.setAttribute('y', r1(y0 + passo * j));
      // largura exata do desenho (o espaçamento das letras vai junto)
      if (ls) sp.setAttribute('textLength', r1(mj.w + ls * (l.length - 1) + (t.estrelas ? 0 : 0)));
      if (ls) sp.setAttribute('lengthAdjust', 'spacing');
      sp.textContent = l; el.append(sp);
    });
    grupo.append(el);
    for (const ex of est) {
      const s = document.createElementNS(ns, 'path');
      const k = tamEst / 13, cy = bb.y + bb.h / 2;
      s.setAttribute('d', 'M6.5 0L8 4.9L13 6.5L8 8L6.5 13L5 8L0 6.5L5 4.9Z');
      s.setAttribute('transform', `translate(${r1(ex)} ${r1(cy - tamEst / 2)}) scale(${r1(k * 100) / 100})`);
      s.setAttribute('fill', t.cor); grupo.append(s);
    }
    saida.textos.push({ id: t.id, t: linhas, tam: r1(tam), ls: r1(ls), bb });
  });
  (p === 'r' ? svg : no('')).append(grupo);
  // defs que ninguém usa mais
  const usados = new Set();
  const refsDe = (el) => { const out = []; for (const a of el.attributes || []) { for (const m of a.value.matchAll(/url\(#([^)]+)\)/g)) out.push(m[1]); if (/href$/.test(a.name) && a.value.startsWith('#')) out.push(a.value.slice(1)); } return out; };
  const defs = svg.querySelector('defs');
  const fila = [];
  svg.querySelectorAll('*').forEach(el => { if (!el.closest('defs')) fila.push(...refsDe(el)); });
  while (fila.length) { const id = fila.pop(); if (usados.has(id)) continue; usados.add(id); const d = document.getElementById(id); if (d) d.querySelectorAll('*').forEach(x => fila.push(...refsDe(x))), fila.push(...refsDe(d)); }
  [...defs.children].forEach(d => { if (!usados.has(d.id)) d.remove(); });
  svg.removeAttribute('width'); svg.removeAttribute('height');
  saida.svg = svg.outerHTML;
  return saida;
}
'''

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=['--no-sandbox', '--allow-file-access-from-files'])
        for modo, M in MODOS.items():
            svg = open(X + M['arq'], encoding='utf-8').read()
            # imagens embutidas → arquivos
            def troca(m):
                iid, dados = m.group(1), m.group(3)
                h = hashlib.md5(base64.b64decode(dados)).hexdigest()[:8]
                return f'<image id="{iid}"{m.group(2)}xlink:href="IMG:{h}"'
            svg = re.sub(r'<image id="([^"]+)"([^>]*?)xlink:href="data:image/\w+;base64,([^"]+)"', troca, svg)
            html = f'<html><head>{FONTES}</head><body style="margin:0">{svg[svg.index("<svg"):]}</body></html>'
            open(OUT + '_pag.html', 'w').write(html)
            pg = await b.new_page()
            await pg.goto('file://' + OUT + '_pag.html')
            r = await pg.evaluate(JS, [M['p'], M['tirar'], M['fundo'], M['moldura'], M['cantos'], M['textos'], M['W'], M['H']])
            open(f'{OUT}arte-{modo}.svg', 'w').write(r['svg'])
            json.dump({k: v for k, v in r.items() if k != 'svg'}, open(f'{OUT}info-{modo}.json', 'w'), ensure_ascii=False, indent=1)
            print(modo, len(r['svg']), [ (t['t'][0][:18], t['tam'], t['ls']) for t in r['textos']])
            await pg.close()
        await b.close()
asyncio.run(main())

# ---------- enxuga: números com 2 casas e caminhos repetidos viram <use> ----------
def enxuga(s, modo):
    def num(m):
        v = float(m.group(0)); t = f'{v:.2f}'.rstrip('0').rstrip('.')
        return '0' if t in ('-0', '') else t
    s = re.sub(r' d="([^"]*)"', lambda m: ' d="' + re.sub(r'-?\d+\.\d{3,}', num, m.group(1)) + '"', s)
    # mesmo d em mais de um lugar: guarda uma vez
    from collections import Counter
    ds = Counter(re.findall(r' d="([^"]{400,})"', s))
    n = 0
    for d, k in ds.items():
        if k < 2: continue
        n += 1; pid = f'ini-{modo}-c{n}'
        defs_add = f'<path id="{pid}" d="{d}"/>'
        # o primeiro que já tem id vira referência também
        s = re.sub(r'<path id="([^"]+)" d="%s"' % re.escape(d), lambda m: f'<path id="{m.group(1)}" d="{d}"', s)
        s = s.replace(f' d="{d}"', f' DREF="{pid}"')
        s = s.replace('<defs>', '<defs>' + defs_add, 1)
        s = s.replace(f'<path id="{pid}" DREF="{pid}"/>', defs_add)
    s = re.sub(r'<path((?: [\w:-]+="[^"]*")*?) DREF="([^"]+)"((?: [\w:-]+="[^"]*")*)\s*/?>(</path>)?', lambda m: f'<use href="#{m.group(2)}"{m.group(1)}{m.group(3)}/>', s)
    # <path id="x" DREF="y"> (tinha id próprio): vira <use id="x" ...>
    s = s.replace('></use>', '/>')
    return s

for modo in MODOS:
    a = open(f'{OUT}arte-{modo}.svg').read()
    b = enxuga(a, modo)
    open(f'{OUT}arte-{modo}.svg', 'w').write(b)
    print('enxuto', modo, len(a), '→', len(b))
