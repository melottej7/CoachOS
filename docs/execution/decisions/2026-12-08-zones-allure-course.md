# Zones d’allure course recalées et arrondies à 5 s · 2026-12-08

- **Problème ou demande.** Le fondateur, coach : avec une VMA de 12,2 km/h, la Z1 partait de 8:57 /km (55 % de VMA), zones trop larges et trop lentes ; allures à arrondir à 5 s ; sur téléphone, le tableau des cibles coupait le texte.
- **Décision.** `ZONE_TARGET_PCT` (% VMA) devient Z1 65,5-73, Z2 73-79, Z3 79-85, Z4 85-92, Z5 92-98, Z6 98-105, Z7 105-113, calé pour retrouver exactement ses allures à VMA 12,2 : 7:30-6:45, 6:45-6:15, 6:15-5:45, 5:45-5:20, 5:20-5:00, 5:00-4:40, 4:40-4:20. Allures de zone arrondies à 5 s (`roundPace5`). Sous 560 px, une fiche par zone remplace le tableau.
- **Raison.** Repères d’allure en % de VMA (Billat ; tables VMA de la FFA) : marathon ≈ 80 % (Z3), semi ≈ 85 % et 10 km ≈ 90 % (Z4), 5 km ≈ 93-95 % (Z5), VMA 100 % (Z6). Le footing reste au-dessus de 65 % : plus lent, ce n’est plus de la course réaliste. Cohérent avec l’exemple : 5 km en 27:00 (5:24 /km) tombe en Z5. Vélo (FTP) et natation (CSS) inchangés ; dictée, profil de séance, fichier montre et tests de zones lisent la même table.
- **Vérifié / non vérifié.** Vérifié : tests du domaine (dont les sept allures à 12,2), typecheck, parcours `zones-allure` à 1440 et 390 px (aucun texte coupé), droits (coach d’un autre espace refusé). Construction : par la PR. Non vérifié : avec les élèves réels en ligne.
- **Réexamen.** Si des coachs trouvent Z1-Z2 trop rapides pour les débutants à faible VMA.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Zones d’allure course** recalées sur les allures du fondateur, arrondies à 5 s, fiches par zone sur téléphone (décision 2026-12-08-zones-allure-course).
- En cours et à suivre : rien.
- Pour le fondateur : rien.
