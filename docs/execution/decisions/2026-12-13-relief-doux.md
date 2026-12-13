# Relief « Doux » · 2026-12-13

- **Demande.** Jérôme trouve l’Épure un peu plate : « mettre un peu de relief ». Trois niveaux montrés en captures (1440 et 390 px, clair et sombre), il choisit le 2 « Doux ».
- **Décision.** Fond de page gris chaud (#F4F4F1), cartes et listes blanches à filet très léger portées par une ombre douce, carte cliquable qui se soulève au survol, boutons principaux et secondaires en relief, barre d’onglets du bas ombrée. En sombre, le relief vient de surfaces plus claires que le fond et d’un liseré lumineux en haut des cartes. Au téléphone, la séance du jour redevient une carte (remplace ce point de 2026-12-09-epure-eleve).
- **Comment.** Nouveaux jetons dans design/tokens.css (`--ds-card-rule`, `--ds-elev-1`, `--ds-elev-2`, `--ds-btn-elev`, `--ds-btn-elev-soft`, `--ds-bar-elev`), appliqués aux 35 cadres de carte et de liste ; un seul endroit à régler pour changer de niveau.
- **Vérifié.** Les deux rôles au navigateur à 1440 et 390 px, clair et sombre (accueil, élèves, calendrier, bibliothèque ; aujourd’hui, programme, progression), sans erreur de page. Contraste du texte secondaire sur le nouveau fond ≥ 4,5:1.
- **Non vérifié.** Retour de séance et messages (PR 230 en cours) : ils prennent le fond et les boutons, pas encore l’ombre de leurs cartes.

## Pour ETAT.md après la fusion

- Fait et en ligne : relief « Doux » sur toute l’appli (fond gris chaud, cartes et boutons en relief, jetons d’élévation).
- En cours et à suivre : ombre des cartes du retour de séance et des messages après la PR 230.
- Pour le fondateur : rien.
