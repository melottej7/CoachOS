# L’essentiel d’abord au téléphone · calendrier coach · 2026-12-09

- **Problème ou demande.** Suite de la règle « l’essentiel d’abord » (décision 2026-12-09-essentiel-telephone-eleves) : à 390 px, la semaine de l’élève ne commençait qu’à mi-écran (course, programme, copies, sélecteur, flèches).
- **Décision.** « Ajouter une course », « Nouveau programme », « Refaire la semaine passée » et « Copier sur la suivante » passent dans une ligne repliée « Course, programme, copier la semaine » au téléphone, ouverte d’office sur ordinateur (nouveau composant `PhoneFold`). Au téléphone, la date au-dessus du titre et l’étiquette « Calendrier de » disparaissent (la semaine est entre les flèches), ainsi que la légende des statuts. « Publier la semaine » et le « + » restent visibles.
- **Raison.** La grille commence au premier écran ; les gestes rares restent à un toucher.
- **Vérifié.** Typecheck ; parcours actions-semaine, course-calendrier, calendrier-choix, calendrier-gestes, plus-calendrier et publier-brouillons verts ; vu à 390 et 1440 px. **Non vérifié** : suite complète (sur GitHub).

## Pour ETAT.md après la fusion

- Fait et en ligne : calendrier coach au téléphone, la semaine au premier écran (gestes secondaires repliés en une ligne).
- En cours et à suivre : dossier élève, accueil coach, « Aujourd’hui » élève.
- Pour le fondateur : rien.
