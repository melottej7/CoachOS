# Visite de l’élève : chaque page, pour qu’il soit autonome · 2026-12-08

- **Constat.** Demande du fondateur : après la visite, l’élève doit se débrouiller seul. Elle ouvrait une séance puis ne faisait que nommer les onglets ; rien sur la montre, le déplacement d’une séance, l’ajout d’une séance faite, ni sur l’endroit où lire ses zones.
- **Décision.** La visite élève passe de 10 à 17 étapes et entre dans chaque page : séance (déroulé et zones, « Pour ma montre », retour), puis l’élève touche Programme (semaines, déplacer une séance, ajouter une séance faite), Progression (volume, « Mes zones »), Échanges (écrire, vocal), et finit sur le Profil. Nouveaux repères `data-tour` (`watch`, `schedule-*`, `progress-*`, `message-composer`, `messages-list`), `tour` sur `LinkListItem`. Côté coach, l’étape Élèves cite les zones et le tableau d’allures.
- **Raison.** Montrer le geste là où il se fait ; les étapes sans objet (pas de montre, semaine vide) sautent seules.
- **Vérifié.** Visite déroulée au navigateur à 390 et 1440 px, chaque étape avec son projecteur ; `tours.test.ts` ; typecheck. **Non vérifié.** Parcours de bout en bout (contrôles de la PR) ; la voix ; la page « Mes zones » elle-même n’est pas ouverte par le guide.
- **Réexamen.** Même traitement pour la visite du coach si le fondateur le demande.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Visite de l’élève** complète, page par page (décision 2026-12-08-visite-eleve-complete).
- En cours et à suivre : rien.
- Pour le fondateur : rien.
