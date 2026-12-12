# Ajustements : confirmation gardée, nouveau retour très dur repéré · 2026-12-08

- **Problème.** Les parcours de bout en bout échouaient par moments sur `ajustements-regles`. Deux causes : après « Appliquer », l’actualisation retirait la ligne et sa confirmation « Ajusté : … » avec elle ; et un retour très dur déjà traité (appliqué ou ignoré) pouvait masquer un nouveau retour très dur de la même fenêtre.
- **Décision.** La liste garde la confirmation des lignes traitées jusqu’au prochain chargement. Les retours déjà traités sont écartés avant de choisir le plus dur.
- **Vérifié.** Test serveur ajouté (échoue sans le correctif) ; parcours `ajustements-regles` joué 3 fois de suite sur la même base, vert.

## Pour ETAT.md après la fusion

- Rien à reporter : correctif de la décision 2026-12-08-ajustements-et-regles.
