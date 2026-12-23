"""Vários aparelhos (e o mestre) mexendo na mesma ficha quase ao mesmo tempo: nenhuma mudança se perde e todos terminam
com a mesma ficha. Milhares de partidas simuladas com o servidor e o salvamento de verdade: tests/ficha_juntos.mjs."""
import os
import subprocess
import sys

r = subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ficha_juntos.mjs')], timeout=300)
sys.exit(r.returncode)
