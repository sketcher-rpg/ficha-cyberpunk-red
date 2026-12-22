#!/usr/bin/env bash
# Prints de antes e depois da tela inteira, tirados pela ação Prints do GitHub, sem criar ramo.
#
#   tools/prints.sh <ramo> <roteiro.py> <pasta> [telas] [temas]
#
# O ramo já tem que estar no GitHub. O roteiro fica fora do repositório; o que dá pra usar nele está em tests/prints.py:
#   pg = await s.abrir('#solo=1'); await pg.evaluate("showPage(3)"); await s.foto(pg, 'anotacoes')
# telas: pc,pc-grande,celular,estreito,deitado (padrão pc,celular). temas: claro,escuro (padrão os dois).
# Espera terminar e deixa na pasta um PNG por print (antes e depois lado a lado) e o resumo.txt.
set -euo pipefail
[ $# -ge 3 ] || { sed -n '2,10p' "$0"; exit 1; }
ramo=$1 roteiro=$2 pasta=$3 telas=${4:-pc,celular} temas=${5:-claro,escuro}
api=repos/sketcher-rpg/ficha-cyberpunk-red
url=https://github.com/sketcher-rpg/ficha-cyberpunk-red
acao=$api/actions/workflows/prints.yml

rodada() { gh api "$acao/runs?event=workflow_dispatch&per_page=20" --jq "[.workflow_runs[]|select(.display_title==\"Prints de $ramo\")][0]|$1"; }
velha=$(rodada '.id // 0')
gh api -X POST "$acao/dispatches" -f ref="${PRINTS_REF:-main}" -f "inputs[ramo]=$ramo" -F "inputs[roteiro]=@$roteiro" \
  -f "inputs[telas]=$telas" -f "inputs[temas]=$temas" -f "inputs[antes]=${PRINTS_ANTES:-}" >/dev/null
id=$velha
for _ in $(seq 60); do
  [ "$id" != "$velha" ] && break
  sleep 3; id=$(rodada '.id // 0')
done
[ "$id" != "$velha" ] || { echo 'A rodada não apareceu no GitHub'; exit 1; }
echo "$url/actions/runs/$id"
fim=null
for _ in $(seq 120); do
  fim=$(gh api "$api/actions/runs/$id" --jq '.conclusion // "null"')
  [ "$fim" != null ] && break
  sleep 10
done
echo "terminou: $fim"

mkdir -p "$pasta"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git init -q "$tmp"
git -C "$tmp" fetch -q --depth 1 "$url" "refs/prints/$ramo"
[ "$(git -C "$tmp" log -1 --format=%s FETCH_HEAD)" = "$id" ] || { echo 'Esta rodada não deixou prints: veja o log dela'; exit 1; }
git -C "$tmp" archive FETCH_HEAD | tar -x -C "$pasta"
cat "$pasta/resumo.txt"
[ "$fim" = success ]
