# Élèves : sélection, actions en lot et affichage compact · 2026-12-08

- **Problème ou demande.** Tranche 3 du plan « côté coach pour 20 à 100 élèves » (validé le 8 décembre) : à 50 élèves, chaque geste répété se faisait élève par élève.
- **Décision.** Sur la page Élèves, une case à cocher par élève et « Tout sélectionner ». Une barre collée en bas propose : « Écrire à la sélection » (message unique, « {prénom} » remplacé, aperçu, bouton « Envoyer à N élèves » ; chacun le reçoit dans sa conversation, les invités sont exclus) et « Ajouter au groupe » (propriétaire de l’espace). Affichage « Détaillé / Compact » (une ligne par élève). Les autres gestes en lot (publier, décaler, modèle) viennent avec « Préparer la semaine » et l’assistant (tranches 6 et 10).
- **Raison.** Un geste pour dix élèves ; l’envoi reste explicite (CLAUDE.md).
- **Vérifié.** Typecheck ; nouveau parcours `effectif-lot` à 1440 et 390 px (message reçu par Noah, groupe rempli, compact sans débordement, élève sans accès) ; `aa-fluidite`, `invitation-lien`, `lien-espace`, `semaine-effectif`, `coach-inconnu` verts. Aucune nouvelle route : les droits sont ceux des routes existantes. **Non vérifié** : en ligne.

## Pour ETAT.md après la fusion

- Fait et en ligne : Élèves avec sélection, message à plusieurs élèves, ajout à un groupe en lot et affichage compact (décision 2026-12-08-effectif-actions-en-lot).
- En cours et à suivre : tranche 4, calendrier d’un groupe.
