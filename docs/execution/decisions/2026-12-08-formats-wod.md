# Formats chronométrés : AMRAP, EMOM, For time, Tabata · 2026-12-08

- **Problème ou demande.** Le fondateur veut des packs « faits par un spécialiste » et des programmes faciles à suivre ; en remise en forme, Hyrox et CrossFit, une séance se donne en formats chronométrés.
- **Décision.** Un bloc répété peut porter un format : AMRAP (minutes), EMOM ou E2MOM (toutes les N minutes, N tours), For time (tours, limite facultative). Tabata = 8 × (20" + repos 10"), deux mouvements ou plus s’alternent. Notation : `AMRAP 12'(…)`, `EMOM 10'(…)`, `E2MOM 20'(…)`, `For time cap 15' 3×(…)`, `Tabata(…)`. Constructeur : menu « WOD » et format choisi sur la répétition ; la dictée IA les connaît (dictation-v6).
- **Élève.** « Suivre » montre un seul écran par WOD : mouvements toujours visibles, 10 s de mise en place, compte à rebours (AMRAP), bip chaque minute (EMOM), chrono et « Terminé » (For time), compteur « Tour fini ». À la fin, le score (tours + répétitions, temps, ou répétitions à la limite, « adapté ») est repris dans le retour (`feedbacks.wod_score`) et lu par le coach.
- **Raison.** Le score est la mesure de progrès propre à ces spécialités ; le journal des séries n’a pas de sens pour un WOD, il en est retiré.
- **Vérifié.** Typecheck ; tests domaine (78 fichiers) et serveur ciblés (retour, contrat, dictée) ; parcours `formats-wod` : coach à 1440 et 390 px, élève à 1440 (séance) et 390 (chrono, score, retour), coach lit le score. **Non vérifié** : en ligne. Dépend de la migration de la décision 2026-12-08-specialites-fitness.

## Pour ETAT.md après la fusion

- Fait et en ligne : formats AMRAP, EMOM, For time, Tabata ; chrono de l’élève et score dans le retour (décision 2026-12-08-formats-wod).
- En cours et à suivre : catalogue d’exercices hybrides ; séances et programmes par pack.
