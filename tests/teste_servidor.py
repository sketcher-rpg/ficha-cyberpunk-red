"""Testes do servidor da sala (pasta servidor/): roda os testes do Node (node --test servidor/teste/).
Lógica da sala, conferência do token do Firebase, conferência de acesso no Firestore e o Durable Object com
SQLite de verdade (node:sqlite) e WebSockets de mentira."""
import os
import subprocess
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
pasta = os.path.join(RAIZ, 'servidor', 'teste')
arquivos = sorted(os.path.join(pasta, f) for f in os.listdir(pasta) if f.endswith('.test.mjs'))
r = subprocess.run(['node', '--no-warnings', '--test', *arquivos], cwd=os.path.join(RAIZ, 'servidor'), capture_output=True, text=True)
linhas = r.stdout.splitlines()
for l in linhas:
    if l.startswith('ok ') or l.startswith('not ok ') or l.startswith('# pass') or l.startswith('# fail'):
        print(l)
if r.returncode != 0:
    print(r.stdout[-4000:])
    print(r.stderr[-2000:])
    print('\nFALHA nos testes do servidor')
    sys.exit(1)
print('\ntudo certo')
