# Tout le programme d’un élève sur une page · 2026-12-30

- **Demande.** Jérôme : avoir une vue d’ensemble du programme d’un élève et « explorer dedans en augmentant le niveau de détail ». Le calendrier ne montrait qu’une semaine à la fois ; la courbe de volume n’existait qu’au moment de créer un programme.
- **Décision.** Page « Programme de Julie » (`/athletes/{aid}/ensemble`, coach) : une colonne par semaine, empilée par intensité ; chaque colonne ouvre sa semaine. Trois crans : « Semaines » (volume, part de chaque intensité, écart avec la semaine d’avant, « Allégée » à partir de −20 %, course, à publier, faites), « Séances », « Tout le détail » (déroulé, consignes, « Ouvrir » et « Modifier »). Chaque semaine et chaque séance s’ouvre aussi seule.
- **Accès.** Bascule « Semaine | Programme » dans le calendrier (bouton « Programme » au téléphone) et « Voir tout son programme » dans le dossier.
- **Choix.** Lue depuis les séances du calendrier, quelle que soit leur origine (main, bibliothèque, import, IA). Quatre semaines passées, un an sur demande, 52 semaines à venir. Une séance sans déroulé compte dans le volume, « Sans déroulé », sans intensité inventée. Pas de noms de phases : seul le générateur les connaît. Lecture seule ; sans migration ni route d’API.
- **Vérifié.** Calcul et droits testés (autre coach, élèves, brouillons), parcours `programme-ensemble` à 1440 et 390 px, 1 093 tests, types, construction. **Non vérifié** : un vrai programme en ligne ; suite complète des parcours (sur GitHub).
- **Réexamen.** Montrer les phases, ou la même vue à l’élève, si Jérôme le demande.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Programme d’un élève en vue d’ensemble** : graphique par semaine et intensité, puis Semaines, Séances, Tout le détail ; depuis le calendrier (« Semaine | Programme ») et le dossier (décision 2026-12-30-programme-vue-ensemble).
- En cours et à suivre : deux retours de Jérôme du 29 décembre : modifier un message déjà envoyé ; notifications jamais reçues sur son appareil (attend : quel appareil, et ce qu’affiche l’écran après « Activer » ou « Tester »).
- Pour le fondateur : E, essayer « Programme » sur un vrai élève et dire ce qui manque.
