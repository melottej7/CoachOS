# Journal des changements faits avec l’IA, annulables 7 jours · 2026-12-08

- **Problème ou demande.** Tranche 7 du plan « côté coach pour 20 à 100 élèves » (validé le 8 décembre) : avant de laisser l’IA préparer ou ajuster (tranches 8 et 10), le coach doit voir ce qu’elle a changé et pouvoir revenir en arrière.
- **Décision.** En tête de l’aperçu du dossier élève, « Changements faits avec l’IA » (30 derniers jours) : quoi, quand, quelles séances, et « Annuler » pendant 7 jours, avec confirmation. Annuler : séance créée par l’IA retirée, séance modifiée remise comme avant (nouvelle révision, rien n’est effacé) ; ce qui était publié est republié (l’élève est prévenu une fois) ; une séance faite ou retouchée par le coach depuis est gardée, et le compte rendu le dit. Route `POST /athletes/{aid}/ai-changes/{cid}/undo`.
- **Écart au plan.** Pas de migration : le journal est lu dans `ai_suggestions` (programme enregistré : `saved` ; ajustements à venir : `applied` avec révision d’avant et d’après), l’annulation y est notée par élève (`undone`). Aujourd’hui, seuls les programmes écrits avec l’IA y figurent ; les tranches 8 et 10 y écriront leurs changements.
- **Vérifié.** Typecheck ; tests domaine (2) et serveur (2 : programme annulé avec séance retouchée gardée, séance modifiée remise et republiée, plus de 7 jours refusé, double annulation refusée, droits élève, autre espace, autre élève) ; contrat ; parcours `journal-ia` à 390 et 1440 px, élève refusé (404). **Non vérifié** : en ligne.

## Pour ETAT.md après la fusion

- Fait et en ligne : journal des changements faits avec l’IA dans le dossier élève, annulables 7 jours (décision 2026-12-08-journal-ia).
- En cours et à suivre : tranche 8, ajustements après retour et règles d’autonomie du coach.
