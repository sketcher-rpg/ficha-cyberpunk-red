"""Junta os resultados das partes (tests/rodar.py --parte) e dá um veredito só.

    python3 tests/juntar.py [pasta]        padrão: tests/partes

Só passa se cada teste escolhido rodou exatamente uma vez e todos passaram. Os escolhidos vêm de tests/escolher.py pela
variável TESTES (nomes separados por vírgula, "nenhum" ou "tudo"); sem ela, são todos os de tests/teste_*.py. Teste
que ficou de fora (uma parte que caiu no meio, por exemplo), repetido ou desconhecido conta como falha.
"""
import collections
import glob
import json
import os
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
pasta = sys.argv[1] if len(sys.argv) > 1 else os.path.join(AQUI, 'partes')
esperados = {os.path.basename(t)[6:-3] for t in glob.glob(os.path.join(AQUI, 'teste_*.py'))}
existem = len(esperados)
escolhidos = os.environ.get('TESTES') or 'tudo'
if escolhidos == 'nenhum':
    esperados = set()
elif escolhidos != 'tudo':
    esperados = set(escolhidos.split(','))
resultados = []
for arquivo in sorted(glob.glob(os.path.join(pasta, '**', 'parte-*.json'), recursive=True)):
    with open(arquivo, encoding='utf-8') as f:
        parte = json.load(f)
    print(f'{os.path.basename(arquivo)[:-5]}: {len(parte)} testes')
    resultados += parte
print()

passaram = 0
for r in sorted(resultados, key=lambda r: r['teste']):
    print(f"{'✗' if r['problemas'] else '✓'} {r['teste']} ({r['segundos']}s)")
    for p in r['problemas']:
        print('    ' + p)
    if r['problemas']:
        print(r['saida'])
    else:
        passaram += 1

vezes = collections.Counter(r['teste'] for r in resultados)
fora = sorted(esperados - set(vezes))
repetidos = sorted(t for t, n in vezes.items() if n > 1)
estranhos = sorted(set(vezes) - esperados)
print(f'\n{passaram} de {len(esperados)} passaram' + (f' (dos {existem}, só esses usam o que mudou)' if len(esperados) < existem else ''))
for aviso, nomes in (('Não rodaram', fora), ('Rodaram mais de uma vez', repetidos), ('Não eram pra rodar', estranhos)):
    if nomes:
        print(f'✗ {aviso}: {", ".join(nomes)}')
certo = (esperados or escolhidos == 'nenhum') and passaram == len(esperados) and not (fora or repetidos or estranhos)
if certo:
    print('Cada teste rodou uma vez só.' if esperados else 'Nada do que mudou entra nos testes.')
sys.exit(0 if certo else 1)
