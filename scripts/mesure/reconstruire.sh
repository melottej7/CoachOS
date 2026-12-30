#!/usr/bin/env bash
# Construit puis relance le serveur de mesure (port 3300), base fictive neuve.
set -euo pipefail
cd "$(dirname "$0")/../.."
bash scripts/mesure/construire.sh > .data/mesure/build.log 2>&1 || { grep -nE "rror|assert" .data/mesure/build.log | head; exit 1; }
[ -f .data/mesure/pid ] && kill "$(cat .data/mesure/pid)" 2>/dev/null || true
sleep 1
nohup bash scripts/mesure/servir.sh > .data/mesure/serveur.log 2>&1 &
echo $! > .data/mesure/pid
for _ in $(seq 1 60); do curl -s -o /dev/null http://localhost:3300/demo && break; sleep 0.5; done
grep Espace .data/mesure/serveur.log
