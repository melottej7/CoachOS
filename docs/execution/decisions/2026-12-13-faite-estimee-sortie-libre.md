# « Faite » = réalisée ; durée estimée et sortie libre à part · 2026-12-13

- **Problème.** Audit UX externe (priorité 4) : sans durée saisie, l’élève lisait « Volume réalisé 30 min » et le coach « non renseignée » ; après une sortie libre, la régularité annonçait « 2 faites sur 2 » pour une seule séance prévue.
- **Décision.** Jérôme (13 déc.) : « Faite » veut dire réalisée, pas la durée exacte. La durée prévue reprise faute de durée déclarée est dite « estimée d’après le programme » (Progression) et « prévue · à confirmer » (retour, côté coach). Une séance ajoutée par l’élève compte dans le volume, pas dans la régularité : « 1 prévue faite sur 1 · + 1 sortie libre ».
- **Comment.** `summarize` : `extra` (séances `added_by_athlete`), `estimatedSeconds`, définitions mises à jour. Aucune migration, aucun changement d’API.
- **Vérifié.** Test du domaine (20 min déclarées + 30 min estimées, correction à 26 min = 46 min), typecheck ; parcours progression-graphique, forme-fatigue, retour-partout, seance-eleve ; vu au navigateur (Progression 390 et 1440 px, retour du coach 1440 px). **Non vérifié** : suite complète (sur GitHub). **Pas fait** : la question « 30 min comme prévu ? » après l’envoi.

## Pour ETAT.md après la fusion

- Fait et en ligne : durée « estimée d’après le programme » et sortie libre comptée à part dans la Progression (audit UX, tranche 3 bis).
- Pour le fondateur : rien.
