# Programme IA : moins de séances « à corriger » · 2026-12-21

- **Demande.** Jérôme : un programme demandé à l’IA (trail) revient avec plusieurs séances « à corriger ».
- **Cause.** Deux écritures de l’IA que le lecteur refusait : du renforcement dans une séance de trail sans le mot « renfo » (`3×45" gainage`, que la consigne de l’IA donnait elle-même en exemple), et un « + » dans une consigne (`« environ 250 m D+ »`), qui coupait l’étape en deux.
- **Décision.** (1) Une consigne « … » se lit d’un bloc : son « + » ou ses parenthèses ne coupent plus l’étape. (2) « renfo » devant une répétition vaut pour chacune de ses étapes (`renfo 3×45" gainage`). (3) Relecture du brouillon IA : en endurance, une ligne illisible qui commence par des séries ou des secondes et sans zone est relue en renfo, seulement si elle se lit alors sans erreur. (4) La consigne de l’IA dit d’écrire « renfo » et d’éviter « + » dans les consignes.
- **Vérifié.** Cas de la capture reproduits puis lus sans erreur ; tests domaine et serveur (1 083), typecheck, construction. **Non vérifié** : nouvelle demande réelle à l’IA en ligne ; pas de changement d’écran, donc pas de passage au navigateur.

## Pour ETAT.md après la fusion

- Fait et en ligne : programme IA, le renfo dans une séance d’endurance et les consignes avec « + » (D+) ne sont plus « à corriger ».
- En cours et à suivre : rien.
- Pour le fondateur : rien.
