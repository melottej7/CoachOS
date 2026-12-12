# « + » toujours visible sur le calendrier du coach · 2026-12-08

- **Problème ou demande.** Idée restante de l’audit d’interface (décision 2026-12-08-audit-interface) : Nolio et Final Surge gardent un « + » toujours visible ; sur téléphone, CoachOS empilait trois boutons dans l’en-tête du calendrier, et « Nouvelle séance » disparaissait dès qu’on faisait défiler.
- **Décision.** En dessous de 768 px, « Nouvelle séance » quitte l’en-tête et devient un bouton rond « + » collé en bas à droite, au-dessus des onglets ; il ouvre la nouvelle séance du jour (ou du lundi pour une autre semaine). Un espace en fin de page évite qu’il cache le dernier bouton. Sur ordinateur, rien ne change. « Ajouter une course » et « Nouveau programme » restent en haut ; « Ajouter » reste sous chaque jour.
- **Raison.** Le geste le plus fréquent du coach est toujours sous le pouce, et l’en-tête perd une ligne (environ 50 px).
- **Vérifié.** Typecheck, parcours `plus-calendrier` à 390 et 1440 px (visible après défilement, pas de débordement, ouvre la séance), `actions-semaine` et `vue-par-eleve` toujours verts. **Non vérifié** : en ligne.

## Pour ETAT.md après la fusion

- Fait et en ligne : « + » toujours visible sur le calendrier du coach au téléphone (décision 2026-12-08-plus-calendrier).
- En cours et à suivre : rien.
