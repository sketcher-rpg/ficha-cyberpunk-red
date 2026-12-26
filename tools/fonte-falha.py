"""Faz a letra falhada do nome do RPG na entrada (src/fontes/sk-falha.woff2) a partir da Oxanium do site: recorta as letras A a Z em
faixas fora do lugar. Só roda quando alguém quiser mudar o desenho; o build não usa.

    pip install fonttools brotli shapely
    python3 tools/fonte-falha.py src/fontes/oxanium.woff2 src/fontes/sk-falha.woff2
"""
import random, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools import subset
from shapely.geometry import Polygon, box
from shapely.affinity import translate, skew
from shapely.ops import unary_union
src, out = sys.argv[1:3]
f = TTFont(src, recalcTimestamp=False)
f = instantiateVariableFont(f, {'wght': 800})
cm = f.getBestCmap(); gs = f.getGlyphSet()
def poli(nome):
    p = DecomposingRecordingPen(gs); gs[nome].draw(p); cs = []; c = []
    for op, a in p.value:
        if op == 'moveTo': c = [a[0]]
        elif op == 'lineTo': c.append(a[0])
        elif op == 'qCurveTo':
            pts = list(a); p0 = c[-1]
            for i, q in enumerate(pts[:-1]):
                e = pts[-1] if i == len(pts) - 2 else ((q[0] + pts[i+1][0]) / 2, (q[1] + pts[i+1][1]) / 2)
                for t in (.25, .5, .75, 1): c.append(((1-t)**2*p0[0]+2*t*(1-t)*q[0]+t*t*e[0], (1-t)**2*p0[1]+2*t*(1-t)*q[1]+t*t*e[1]))
                p0 = e
        elif op == 'curveTo':
            p0 = c[-1]; q1, q2, e = a
            for t in (.2, .4, .6, .8, 1): c.append(tuple((1-t)**3*p0[k]+3*t*(1-t)**2*q1[k]+3*t*t*(1-t)*q2[k]+t**3*e[k] for k in (0, 1)))
        elif op in ('closePath', 'endPath'):
            if len(c) > 2: cs.append(c)
    r = Polygon()
    for q in cs: r = r.symmetric_difference(Polygon(q).buffer(0))
    return r
H = f['OS/2'].sCapHeight or 700
L = [chr(c) for c in range(65, 91)]
faixa = lambda a, b: box(-3000, H * a, 3000, H * b)
random.seed(77)
novos = {}
for ch in L:
    n = cm[ord(ch)]; g = poli(n); w = f['hmtx'][n][0]
    x0, y0, x1, y1 = g.bounds; s = random.Random(ord(ch) * 7)
    g = g.intersection(faixa(-1, 2))
    # três faixas que saem do lugar, na mesma altura em todas as letras: a palavra inteira parece sinal falhando
    alto = translate(g.intersection(faixa(.665, 2)), 26)
    meio = translate(g.intersection(faixa(.36, .625)), -34)
    baixo = g.intersection(faixa(-1, .325))
    fio = g.intersection(faixa(.625, .665))
    r = [alto, meio, baixo, translate(fio, 10)]
    # riscos que escapam da letra
    e = .052 * H
    if s.random() < .62: y = H * .36; k = s.uniform(60, 120); r.append(Polygon([(x0 - 34 - k, y), (x0 + 20, y), (x0 + 20, y + e), (x0 - 34 - k + e, y + e)]))
    if s.random() < .55: y = H * (1 - .052); k = s.uniform(50, 110); r.append(Polygon([(x1 - 20, y), (x1 + 26 + k, y), (x1 + 26 + k + e, y + e), (x1 - 20, y + e)]) if g.intersects(box(x1 - 60, y, x1, y + e)) else Polygon())
    if s.random() < .5: k = s.uniform(50, 110); r.append(Polygon([(x1 - 20, 0), (x1 + k, 0), (x1 + k - e, e), (x1 - 20, e)]) if g.intersects(box(x1 - 60, 0, x1, e)) else Polygon())
    g = unary_union([p for p in r if not p.is_empty])
    # corte em diagonal, um por letra
    cx = s.uniform(x0 + .25 * (x1 - x0), x0 + .75 * (x1 - x0)); lado = s.choice((0, 1)); y = 0 if lado else .7 * H
    g = g.difference(Polygon([(cx, y - 10), (cx + 24, y - 10), (cx + 24 + .3 * H * .5, y + .3 * H + 10), (cx + .3 * H * .5, y + .3 * H + 10)]))
    novos[n] = (g, w)
op = subset.Options(); op.layout_features = []; op.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]; op.notdef_outline = True; op.hinting = False
sb = subset.Subsetter(op); sb.populate(unicodes=[32] + [ord(c) for c in L]); sb.subset(f)
from shapely.geometry.polygon import orient
for n, (g, w) in novos.items():
    pen = TTGlyphPen(None)
    for p in (g.geoms if hasattr(g, 'geoms') else [g]):
        if p.is_empty or p.geom_type != 'Polygon' or p.area < 60: continue
        p = orient(p.simplify(1.2), -1)
        for anel in [p.exterior, *p.interiors]:
            c = [(round(x), round(y)) for x, y in anel.coords[:-1]]
            pen.moveTo(c[0]); [pen.lineTo(q) for q in c[1:]]; pen.closePath()
    f['glyf'][n] = pen.glyph(); f['hmtx'][n] = (w, 0)
    f['glyf'][n].recalcBounds(f['glyf']); f['hmtx'][n] = (w, f['glyf'][n].xMin)
for r in f['name'].names:
    if r.nameID in (1, 4, 16): r.string = 'Sketcher Falha'
    if r.nameID in (3, 6): r.string = 'SketcherFalha-Regular'

f.flavor = None; f.flavor = 'woff2'; f.save(out)
