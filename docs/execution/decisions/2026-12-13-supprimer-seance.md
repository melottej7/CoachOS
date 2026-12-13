# Supprimer une séance depuis le calendrier · 2026-12-13

- **Demande.** Jérôme : le menu ⋯ d’une séance du calendrier coach n’offrait que « Déplacer au… » et « Copier » ; il doit pouvoir supprimer.
- **Décision.** ⋯ › « Supprimer » (rouge) sur toute séance que l’élève n’a pas renseignée. Brouillon jamais publié : supprimé d’un geste. Séance publiée : « Supprimer… » demande confirmation (« Camille la voit déjà »), puis l’annulation est publiée dans le même geste : l’élève reçoit une notification et voit « Annulée » barrée à cette date. Côté coach, la séance disparaît du calendrier. « Annuler » (10 s, ⌘Z) la rétablit et la republie si besoin. Séance déjà renseignée : pas de « Supprimer » (serveur : 409), son retour reste dans l’historique.
- **Comment.** Même route `discard` étendue (révision d’annulation, rien n’est effacé), `restore` étendue ; réponse `published` ajoutée au contrat OpenAPI. Aucune migration.
- **Vérifié.** Tests serveur (brouillon, publiée avec notification, renseignée refusée, droits autre coach et élève), typecheck, parcours calendrier-gestes (ordi et doigt) ; vu au navigateur à 1440 et 390 px, côté coach et élève. **Non vérifié** : construction et suite complète (sur GitHub).

## Pour ETAT.md après la fusion

- Fait et en ligne : ⋯ › « Supprimer » dans le calendrier coach ; publiée, l’élève est prévenu et voit « Annulée » ; annulable 10 s.
- En cours et à suivre : rien.
- Pour le fondateur : rien.
