# Menu du compte : ne plus le refermer au premier rendu · 2026-12-09

- **Problème ou demande.** Le parcours une-idee est rouge sur main depuis la PR 205 : le menu du compte, ouvert d’un clic avant l’hydratation, était refermé par l’effet « une navigation referme le menu » au premier rendu.
- **Décision.** L’effet ne referme le menu que si le chemin a vraiment changé.
- **Raison.** Un clic rapide (téléphone lent, page lourde) ne doit pas être perdu.
- **Vérifié.** Typecheck ; parcours une-idee rouge avant, vert après. **Non vérifié** : suite complète (sur GitHub).

## Pour ETAT.md après la fusion

- Fait et en ligne : menu du compte fiable même cliqué tôt ; haut de la bibliothèque resserré au téléphone (PR 207).
- En cours et à suivre : petits nettoyages (sur demande).
- Pour le fondateur : rien.
