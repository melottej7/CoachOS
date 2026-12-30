# Écrans de tous les jours, plus courts et plus visuels · 2026-12-30

- **Demande.** Le fondateur : « l’application fait encore très amateur », « trop de détail et de phrases inutiles (surtout côté coach) » ; optimiser l’existant, sans réécriture ni nouvelle fonction.
- **Décision.** Aujourd’hui (élève) : la séance d’abord, avec ses chiffres et sa bande de zones ; progression dessous, installation en une ligne. Accueil : « Qui a besoin de toi », une ligne par élève, la plus grave en haut, un seul geste ; le détail au toucher. Calendrier : durée, bande de zones et un seul état par carte ; tous les outils dans « Outils ». Messages : un texte commencé attend dans l’onglet (`useKeptText`), jamais envoyé seul. Page d’un retour : phrases et cases vides retirées, « Reporter » en menu. Créer son programme : quatre façons de même taille, l’import en premier (le fondateur ne le trouvait pas, écrit en petit sous la bibliothèque).
- **Regroupé ou retiré.** « À décider » et « Tous les suivis » fusionnés (un élève y figurait jusqu’à quatre fois) ; tuiles « Tâches » automatiques et « Relances », déjà dans la liste ; tâches à échéance par jour dans l’agenda de l’Accueil ; compteur du filtre « À traiter » (trois chiffres différents) ; légende et mode d’emploi du calendrier déplacés dans Outils › « Gestes et repères » ; « Publiée » dit aux lecteurs d’écran seulement, c’est le cas normal.
- **Mesuré** (`scripts/mesure`, 15 élèves fictifs, 390 px, avant → après). Accueil : 627 → 193 mots, 129 → 29 commandes, 7,5 → 1,9 écrans. Calendrier : 147 → 88 mots, 2,4 → 1,8 écrans. Le même retour : 147 → 97 mots. Créer son programme : 175 → 81 mots, import visible sans défiler. Aujourd’hui à 1440 px : plus rien ne saute au chargement (CLS 0,017 → 0). Temps de chargement déjà bons avant (moins de 0,7 s) : pas de gain de vitesse revendiqué.
- **Vérifié.** 1 099 tests, typecheck, construction, une quarantaine de parcours touchés, les deux rôles vus à 390 et 1440 px. **Non vérifié.** Vrais téléphones, vraies données, vitesse en ligne après publication.
- **Réexamen.** Si le coach cherche un suivi qu’il voyait avant sans toucher, le remonter dans la ligne plutôt que rouvrir une carte.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Écrans de tous les jours allégés** : Aujourd’hui, Accueil, Calendrier, Messages, page d’un retour et « Créer son programme » ; outils de mesure dans `scripts/mesure` (décision 2026-12-30-ecrans-de-tous-les-jours).
- En cours et à suivre : prochain parcours, le dossier d’un élève puis la page Élèves (mêmes mesures avant et après).
- Pour le fondateur : essayer l’Accueil et le Calendrier sur son téléphone, et dire ce qui manque.
