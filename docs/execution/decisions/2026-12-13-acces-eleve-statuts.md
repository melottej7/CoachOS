# Accès d’un élève : des statuts justes partout · 2026-12-13

- **Problème.** Audit UX externe (priorité 1) : une fiche créée sans adresse affichait « Invité·e », l’Accueil comptait une invitation en attente et proposait « Relancer l’invitation », et la publication disait « Noé les voit maintenant » alors qu’il n’a aucun accès.
- **Décision.** Trois états pour un élève pas encore connecté, lus sur sa dernière invitation : « Fiche seule » (aucun lien), « Invitation en attente » (lien valable), « Lien expiré » (expiré ou retiré). La relance n’existe que pour un lien créé, comptée depuis sa création ; la tuile « Invitations en attente » ne compte que les liens ; les fiches seules ont leur tuile discrète « À inviter ». Toute publication pour un élève pas encore connecté dit « Noé y aura accès en rejoignant ton espace », avec « Inviter Noé » après un programme donné. Section « Accès de Noé » sur le dossier ; « Lien prêt · à toi de le partager » quand CoachOS n’envoie pas d’e-mail.
- **Comment.** Lecture des invitations en commande, filtrée par `private.assigned` (la table n’est pas lisible sous RLS) ; `invite` ajouté à l’entrée de l’effectif. Aucune migration.
- **Vérifié.** Test serveur (fiche seule sans relance, lien créé puis relance à J+3), typecheck ; vu au navigateur, dossier à 390 px et Élèves à 1440 px côté coach. **Non vérifié** : message de publication au navigateur, construction et suite complète (sur GitHub). Côté élève : rien ne change.

## Pour ETAT.md après la fusion

- Fait et en ligne : statuts d’accès justes (« Fiche seule », « Invitation en attente », « Lien expiré »), plus de fausse relance ni de « il les voit » pour un élève pas encore connecté (audit UX, tranche 1).
- En cours et à suivre : audit UX, tranche 2 (Accueil coach, première décision visible sans défiler).
- Pour le fondateur : rien.
