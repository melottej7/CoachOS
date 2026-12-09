# Programmes CoachOS : dix fois plus · 2026-12-09

- **Problème ou demande.** Le fondateur : « Il pourrait y avoir 10 fois plus de programmes CoachOS. » Il y en avait 19, sans trail, natation ni duathlon.
- **Décision.** 246 programmes : les 19 écrits à la main, plus 227 construits par règles (`coachos-programs-plans.ts`) à partir des séances CoachOS existantes, par objectif, niveau, séances par semaine (2 à 7) et durée (6 à 24 semaines). Course 76, trail 18, vélo 20, natation 12, triathlon 23, duathlon 8, musculation 41, remise en forme 18, Hyrox 13, CrossFit 17. Règles d’entraîneur : base, développement, spécifique, affûtage ; semaine plus légère toutes les quatre semaines, jamais juste avant l’affûtage ; test au départ (VMA, FTP, CSS, WOD de référence) sauf débutant, second test pour les programmes sans course ; simulation au dernier gros bloc (triathlon, duathlon, Hyrox) ; séances qui tournent et montent sans doublon de qualité dans la semaine. Bibliothèque : filtres Sport, Objectif, Niveau, Séances par semaine, douze programmes à la fois. Séances complètes construites seulement à la copie (le plan suffit à l’écran).
- **Raison.** Un coach cherche « un 10 km pour un intermédiaire libre trois jours, course dans 12 semaines » : les variantes sont de vrais besoins, pas du remplissage. Aucune migration : les identifiants des 19 programmes sont inchangés.
- **Vérifié.** 569 tests du domaine (dont catalogue, courses, semaines légères), typecheck, lint ; parcours `programmes-coachos` et `course-a-pied` verts en local ; filtres au téléphone (390 px) et à l’ordinateur (1440 px), un programme de natation construit donné, publié et lu par l’élève à 390 et 1440 px. **Non vérifié :** la construction complète et la suite entière (sur GitHub).

## Pour ETAT.md après la fusion

- Fait et en ligne : **Programmes CoachOS ×10** : 246 programmes dans les dix sports, construits par règles d’entraîneur, filtres Objectif, Niveau et Séances par semaine (décision 2026-12-09-programmes-coachos-x10).
- En cours et à suivre : rien.
- Pour le fondateur : rien.
