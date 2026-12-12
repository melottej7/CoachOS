# Vercel ne déploie plus que main · 2026-12-09

- **Problème ou demande.** Le plan gratuit de Vercel bloque à 100 déploiements par 24 h ; chaque push de branche et de PR en créait un. Jérôme a choisi de ne déployer que la production.
- **Décision.** `apps/web/vercel.json` : `git.deploymentEnabled` = `{"**": false, "main": true}`. Plus de prévisualisation pour les branches (`**` couvre les noms avec `/`, comme `claude/...`) ; `main` reste déployé en production.
- **Raison.** Rien n'utilise les URL de prévisualisation : le contrôle exigé par GitHub (« Tests, types et construction ») tourne dans GitHub Actions et rejoue déjà la commande de construction de Vercel.
- **Vérifié / non vérifié.** Vérifié : CI et règle de `main` sans dépendance à Vercel. Non vérifié : absence de prévisualisation sur la PR suivante et déploiement de `main` après fusion (à constater sur Vercel).
- **Réexamen.** Si un passage en Pro de Vercel est décidé, ou si une revue visuelle sur prévisualisation devient utile.

## Pour ETAT.md après la fusion

- Fait et en ligne : Vercel ne déploie plus que `main` (fin des prévisualisations de branche, limite de 100 par jour).
- En cours et à suivre : rien.
- Pour le fondateur : rien.
