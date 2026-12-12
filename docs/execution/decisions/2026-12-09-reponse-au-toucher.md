# Réponse au toucher · 2026-12-09

- **Problème ou demande.** Le fondateur trouve l’appli lente : au toucher d’un onglet ou d’un lien, rien ne bougeait jusqu’à l’arrivée complète de la page.
- **Décision.** L’onglet touché s’allume tout de suite (élève, barre basse et barre latérale du coach) ; un trait fin à la couleur du coach avance en haut de l’écran pour tout lien interne, à partir de 100 ms, jusqu’à l’arrivée de la page ; l’ancienne page reste lisible en attendant.
- **Écarté.** Des écrans gris (`loading.tsx`) : React garde ces écrans au moins 300 ms, la page arrivait plus tard (145 → 389 ms mesurés en local).
- **Vérifié.** En local, avec 3 ms simulées par échange avec la base : onglet allumé en 40 à 80 ms, page en 140 à 260 ms, élève à 390 px, coach à 390 et 1440 px ; typecheck, construction. **Non vérifié :** sur le site en ligne et sur un vrai téléphone.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Réponse au toucher** : onglet allumé tout de suite, trait de chargement en haut pour tout lien interne (décision 2026-12-09-reponse-au-toucher).
- En cours et à suivre : rien de plus pour cette tranche.
- Pour le fondateur : rien.
