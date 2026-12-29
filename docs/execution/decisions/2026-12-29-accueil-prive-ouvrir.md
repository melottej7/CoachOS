# Accueil privé du fondateur : l’état de CoachOS lisible sans Terminal · 2026-12-29

- **Problème ou demande.** Jérôme ne lit pas les comptes rendus dans le Terminal ; il veut, comme pour La Bonne Adresse, une page qui s’ouvre dans Chrome avec l’état du projet.
- **Décision.** `Ouvrir.command` à la racine (double-clic) : récupère `main` depuis GitHub, exécute `scripts/ouvrir.mjs` et ouvre `.ouvrir/index.html`. Le script rend en HTML tous les `.md` de `docs/execution`, de `docs/execution/decisions` et de `docs` (142 pages, convertisseur Markdown maison, sans dépendance). L’accueil : cartes (site en ligne, ce qui t’attend, état, décisions, couverture, `/api/health`, Pull Requests), puis « Où en est », « En cours » et « Pour le fondateur » rendus sur la page. Aussi `npm run ouvrir`. `.ouvrir/` hors Git.
- **Raison.** Les fichiers existent déjà ; il manquait une lecture confortable, remise à jour en un geste.
- **Vérifié / non vérifié.** Vu dans Chrome à 1440 px et à 500 px (Chrome refuse plus étroit) ; liens internes résolus (3 liens restants vers des fichiers absents). Non vérifié : la section « Où en est CoachOS » d’ETAT.md est datée du 7 décembre et à rafraîchir.

## Pour ETAT.md après la fusion

- Où sont les choses : `Ouvrir.command` à la racine (double-clic) ouvre l’accueil privé `.ouvrir/index.html`, l’état et les décisions en pages lisibles (décision 2026-12-29-accueil-prive-ouvrir).
- En cours et à suivre : rafraîchir la section « Où en est CoachOS » d’ETAT.md (encore datée du 7 décembre).
