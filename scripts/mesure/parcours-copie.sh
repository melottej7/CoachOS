#!/usr/bin/env bash
# Parcours de bout en bout sur une copie figée du dépôt : on peut continuer à travailler, et en lancer deux à la fois.
# Usage : scripts/mesure/parcours-copie.sh <nom> <port> <specs…>   (résultat : .data/parcours/<nom>.log)
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; NAME="$1"; PORT="$2"; shift 2
D="$ROOT/.data/parcours/$NAME"; mkdir -p "$D"
rsync -a --delete --exclude node_modules --exclude .data --exclude .git --exclude '.next' --exclude '.next-e2e' --exclude test-results "$ROOT/" "$D/"
[ -e "$D/node_modules" ] || cp -cR "$ROOT/node_modules" "$D/node_modules"
cd "$D" && SHOTS="$ROOT/.data/shots" E2E_PORT="$PORT" npx playwright test "$@" --reporter=line > "$ROOT/.data/parcours/$NAME.log" 2>&1
echo "fin $?" >> "$ROOT/.data/parcours/$NAME.log"
