"""Roda todos os testes (tests/teste_*.py) e dá um veredito só.

    python3 tests/rodar.py                 todos
    python3 tests/rodar.py combate ajuda   só os que têm essas palavras no nome
    python3 tests/rodar.py --parte 2/4     só a 2ª de 4 partes (é assim que o GitHub divide entre as máquinas)
    python3 tests/rodar.py --so chat,lobby só esses, pelo nome certo (a lista vem de tests/escolher.py; "tudo" = todos)

A divisão em partes é sempre a mesma pros mesmos arquivos, e as partes juntas dão a lista toda, sem repetir. Teste novo
entra sozinho numa delas. Cada parte guarda o resultado em tests/partes/, e tests/juntar.py confere e dá o veredito.

Um teste passa quando: termina sem erro, não mostra Traceback, não escreve FALHOU e todas as
linhas de erros da página ("errors [...]", "erros: [...]") vêm vazias.
Precisa de: pip install playwright (e um Chrome/Chromium). O site testado é o de montado/
(gere antes com `npm run build`) ou o da pasta em SKETCHER_SITE.
"""
import concurrent.futures as cf
import glob
import json
import os
import re
import subprocess
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
filtros = sys.argv[1:]
parte = None
if '--parte' in filtros:
    i = filtros.index('--parte')
    parte, partes = (int(x) for x in filtros[i + 1].split('/'))
    del filtros[i:i + 2]
    if not 1 <= parte <= partes:
        sys.exit(f'--parte {parte}/{partes}: a parte vai de 1 a {partes}')
testes = sorted(glob.glob(os.path.join(AQUI, 'teste_*.py')))
if '--so' in filtros:
    i = filtros.index('--so')
    so = filtros[i + 1]
    del filtros[i:i + 2]
    if so != 'tudo':
        nomes = set(so.split(','))
        testes = [t for t in testes if os.path.basename(t)[6:-3] in nomes]
        if len(testes) != len(nomes):
            sys.exit(f'--so {so}: tem nome que não é de nenhum teste')
if filtros:
    testes = [t for t in testes if any(f in os.path.basename(t) for f in filtros)]


def peso(caminho):
    """Quanto o teste deve demorar, mais ou menos em segundos: as esperas fixas dele mais um pouco pelo tamanho."""
    fonte = open(caminho, encoding='utf-8').read()
    return sum(int(ms) for ms in re.findall(r'wait_for_timeout\((\d+)\)', fonte)) / 1000 + len(fonte) / 1000


def dividir(caminhos, n):
    """n partes com tempo parecido: do mais demorado pro mais rápido, cada teste vai pra parte mais folgada."""
    grupos = [[0, []] for _ in range(n)]
    for peso_, caminho in sorted(((peso(c), c) for c in caminhos), key=lambda x: (-x[0], os.path.basename(x[1]))):
        folgada = min(grupos, key=lambda g: g[0])
        folgada[0] += peso_
        folgada[1].append(caminho)
    return [g[1] for g in grupos]


if parte:
    testes = dividir(testes, partes)[parte - 1]

ERROS = re.compile(r'(?:errors|erros)\s*:?\s*\[(.*)\]')


def rodar(caminho):
    ini = time.time()
    try:
        r = subprocess.run([sys.executable, caminho], cwd=RAIZ, capture_output=True, text=True, timeout=420)
        saida = r.stdout + r.stderr
        problemas = []
        if r.returncode != 0:
            problemas.append(f'saiu com código {r.returncode}')
        if 'Traceback' in saida:
            problemas.append('exceção no teste')
        if 'FALHOU' in saida:
            problemas += [ln.strip() for ln in saida.splitlines() if 'FALHOU' in ln][:5]
        for m in ERROS.finditer(saida):
            if m.group(1).strip():
                problemas.append('erros na página: ' + m.group(1).strip()[:300])
    except subprocess.TimeoutExpired:
        saida, problemas = '', ['passou do tempo (7 min)']
    return caminho, problemas, saida, time.time() - ini


falhas = 0
resultados = []
with cf.ThreadPoolExecutor(max_workers=int(os.environ.get('TESTES_JUNTOS', '3'))) as ex:
    for caminho, problemas, saida, seg in ex.map(rodar, testes):
        nome = os.path.basename(caminho)[6:-3]
        resultados.append({'teste': nome, 'problemas': problemas, 'segundos': round(seg), 'saida': saida[-3000:] if problemas else ''})
        if problemas:
            falhas += 1
            print(f'✗ {nome} ({seg:.0f}s)')
            for p in problemas:
                print('    ' + p)
            if os.environ.get('MOSTRAR'):
                print(saida[-3000:])
        else:
            print(f'✓ {nome} ({seg:.0f}s)')
if parte:
    pasta = os.path.join(AQUI, 'partes')
    os.makedirs(pasta, exist_ok=True)
    with open(os.path.join(pasta, f'parte-{parte}.json'), 'w', encoding='utf-8') as f:
        json.dump(resultados, f, ensure_ascii=False)
print(f'\n{len(testes) - falhas} de {len(testes)} passaram')
sys.exit(1 if falhas else 0)
