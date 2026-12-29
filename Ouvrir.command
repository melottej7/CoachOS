#!/bin/zsh -l
# Double-clic : met le dossier à jour depuis GitHub, refait les pages de lecture et ouvre l’accueil privé dans le navigateur.
cd "$(dirname "$0")" || exit 1
[ -s "$HOME/.nvm/nvm.sh" ] && source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
if [ "$(git rev-parse --abbrev-ref HEAD 2>/dev/null)" = "main" ]; then
  git pull --ff-only -q origin main 2>/dev/null || echo "Pas de mise à jour depuis GitHub (hors ligne, ou dossier modifié) : la page montre l’état du Mac."
else
  git fetch -q origin main 2>/dev/null
fi
node scripts/ouvrir.mjs && open .ouvrir/index.html
