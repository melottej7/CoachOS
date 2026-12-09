# JavaScript allégé · 2026-12-09

- **Problème ou demande.** Le fondateur trouve l’appli lente. Chaque page chargeait tout le paquet `@coachos/domain` (catalogues de séances et d’exercices, zod complet), même chez l’élève : environ 400 Ko compressés.
- **Décision.** `"sideEffects": false` dans `packages/domain/package.json` : la construction ne garde, côté navigateur, que ce que chaque page utilise. Les modules du domaine n’ont rien à faire au chargement (constantes et fonctions seulement).
- **Vérifié.** En local, construction de production : Aujourd’hui élève de 401 à 258 Ko compressés (1 336 à 832 Ko bruts), Programme de 395 à 242, Accueil coach de 421 à 286, Messages de 404 à 248 ; pages coach et élève ouvertes à 390 et 1440 px sans erreur, constructeur de séance, bibliothèque, méthode, exercices ; tests du domaine. **Non vérifié :** sur un vrai téléphone.

## Pour ETAT.md après la fusion

- Fait et en ligne : **JavaScript allégé** : environ 36 % de moins à charger sur chaque page (décision 2026-12-09-javascript-allege).
- En cours et à suivre : rien.
- Pour le fondateur : rien.
