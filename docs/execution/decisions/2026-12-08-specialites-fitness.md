# Remise en forme, Hyrox et CrossFit · 2026-12-08

- **Problème ou demande.** Le fondateur veut ouvrir CoachOS à d’autres spécialités : remise en forme, Hyrox et CrossFit (pas le yoga ni les sports collectifs ; aviron, swimrun, ski de fond et obstacles écartés, « trop vaste »), avec des packs « faits par un spécialiste ».
- **Décision.** Trois sports (`fitness`, `hyrox`, `crossfit`) dont les séances s’écrivent par exercices, comme la musculation (`isStrength`, la course d’un Hyrox est un exercice cardio). Troisième pack « Fitness et entraînement hybride » (brief, bornes d’autonomie : effort 9, 2 jours, 20 %). Objectifs : Hyrox Open, Pro, Doubles, Relais ; CrossFit Open, compétition locale. Hyrox et CrossFit acceptés comme courses du calendrier. Strava : « Crossfit » → CrossFit, « HIIT » → remise en forme.
- **Migration groupée** `20261208400000_specialites_fitness.sql` (additive, pour les tranches 13 à 17) : sports, épreuves visées, matériel des exercices (box, wall ball, traîneau, rameur, SkiErg, vélo à air, corde, anneaux, sandbag), `feedbacks.wod_score`. Le code ne fusionne qu’après `npx supabase db push --remote`.
- **Vérifié.** Typecheck ; tests domaine (modules, packs, Strava, sports) et serveur ciblés (profils, bilan, exercices, contrat, droits) ; parcours `specialites-fitness` à 1440 et 390 px. **Non vérifié** : en ligne.

## Pour ETAT.md après la fusion

- Fait et en ligne : remise en forme, Hyrox et CrossFit (séances par exercices, pack « Fitness et entraînement hybride », objectifs Hyrox et CrossFit) (décision 2026-12-08-specialites-fitness).
- En cours et à suivre : formats AMRAP, EMOM, For time, Tabata et score ; catalogue d’exercices hybrides ; séances et programmes par pack.
