# Ajustements après retour et règles d’autonomie du coach · 2026-12-08

- **Problème ou demande.** Tranche 8 du plan « côté coach pour 20 à 100 élèves » (validé le 8 décembre) : à 50 élèves, repérer qui a eu une séance trop dure ou a décroché, et préparer l’ajustement, prend une heure par semaine.
- **Décision.** Dans « Ma méthode », « Ce que CoachOS fait de lui-même », **éteint par défaut**, deux règles à bornes chiffrées : après un retour très dur (effort dès 7 à 10), alléger les séances des 1 à 7 jours suivants de 10 à 40 % (même intensité) ; après 2 à 4 séances manquées ou sans nouvelle dans la semaine, reprise en douceur pour la fin de la semaine. Deux niveaux : « Me le signaler » (une ligne dans « À décider », lien vers sa semaine) et « Me le préparer » (l’ajustement calculé, séance par séance, « Appliquer » ou « Ignorer »). Appliqué : nouvelles révisions, séances déjà publiées republiées (l’élève prévenu une fois), écrit au journal de l’IA et annulable 7 jours. Ignoré : ne revient pas.
- **Écart au plan.** Pas de migration : les règles vivent dans la méthode du coach (`coach_dna.profile.autonomy`, versionnée), les ajustements dans `ai_suggestions` (module `adaptation`, clé du déclencheur). Pas de niveau « agit seul » : publier sans geste du coach contredirait « toute publication reste explicite » ; à trancher par le fondateur.
- **Vérifié.** Typecheck ; tests domaine (3) et serveur (2 : éteint par défaut, préparé, conflit de révision, appliqué, republié, journal, annulé ; signalé, ignoré ; droits) ; contrat ; parcours `ajustements-regles` (Ma méthode à 1440 px, « À décider » à 390 px, règles remises à « Éteint »). **Non vérifié** : en ligne.

## Pour ETAT.md après la fusion

- Fait et en ligne : règles d’autonomie du coach (éteintes par défaut) et ajustements après un retour très dur ou une semaine manquée, appliqués d’un geste et annulables (décision 2026-12-08-ajustements-et-regles).
- Pour le fondateur : faut-il un niveau « agit seul » qui publie sans geste du coach ? Aujourd’hui, non.
- En cours et à suivre : tranche 9, packs métier par spécialité.
