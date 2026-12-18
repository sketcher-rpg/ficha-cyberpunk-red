"""Vetoriza os ícones dos sistemas (a imagem 900×300 com os três, do desenho) em SVG: duas cores por ícone.

    python3 tools/inicio/vetor.py sistemas.png SAIDA
"""
import sys
import cv2, numpy as np
from PIL import Image
im = np.array(Image.open(sys.argv[1]).convert('RGBA')).astype(np.float32)
H, W = im.shape[:2]
alpha = im[:, :, 3]
crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 50, 0.5)
nomes = ['cpr', 'dnd', 'op']
KS = {'cpr': 2, 'dnd': 2, 'op': 2}
UP = 4
for i, nome in enumerate(nomes):
    x0 = i * 300
    sub = im[:, x0:x0 + 300]
    # só os pixels bem opacos e longe das bordas (as bordas misturam as cores)
    op_ = (sub[:, :, 3] > 250).astype(np.uint8)
    miolo = cv2.erode(op_, np.ones((3, 3), np.uint8)) > 0
    lapl = np.abs(cv2.Laplacian(sub[:, :, :3].mean(2), cv2.CV_32F)) < 12
    px = sub[miolo & lapl][:, :3]
    K = KS[nome]
    _, lab, cent = cv2.kmeans(px, K, None, crit, 8, cv2.KMEANS_PP_CENTERS)
    cent = cent.astype(int)
    print(nome, ['#%02x%02x%02x' % tuple(c) for c in cent], np.bincount(lab.ravel()))
    rgb = im[:, :, :3]
    d = np.stack([((rgb - c) ** 2).sum(2) for c in cent], 2)
    rot = np.zeros(alpha.shape, int); rot[:, x0:x0 + 300] = d[:, x0:x0 + 300].argmin(2)
    ordem = list(np.argsort(-np.bincount(lab.ravel(), minlength=K)))
    partes = []
    for k in ordem:
        m = ((alpha[:, x0:x0 + 300] > 110) & (rot[:, x0:x0 + 300] == k)).astype(np.uint8) * 255
        if m.sum() < 255 * 20: continue
        big = cv2.resize(m, (300 * UP, 300 * UP), interpolation=cv2.INTER_LINEAR)
        big = cv2.GaussianBlur(big, (0, 0), UP * 0.6)
        _, big = cv2.threshold(big, 127, 255, cv2.THRESH_BINARY)
        cs, _ = cv2.findContours(big, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
        dd = []
        for c in cs:
            if cv2.contourArea(c) < 6 * UP * UP: continue
            a = cv2.approxPolyDP(c, 1.1, True).reshape(-1, 2) / UP
            dd.append('M' + 'L'.join(f'{x:.1f} {y:.1f}'.replace('.0 ', ' ') for x, y in a) + 'Z')
        if dd:
            cor = '#%02x%02x%02x' % tuple(cent[k])
            borda = '' if k == ordem[0] else f' stroke="{cor}" stroke-width="1.2" stroke-linejoin="round"'
            partes.append(f'<path fill="{cor}"{borda} fill-rule="evenodd" d="{"".join(dd)}"/>')
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">{"".join(partes)}</svg>'
    open(f'{sys.argv[2]}/{nome}.svg', 'w').write(svg)
    print(nome, len(svg))
