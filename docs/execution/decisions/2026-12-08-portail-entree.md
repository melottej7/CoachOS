# Portail d’entrée · 2026-12-08

- **Demande.** Le fondateur a essayé Nolio (audit des parcours) et « adore » son portail : les sports derrière, une carte au centre. Il veut des photos libres, « pas que de triathlon », fondues entre elles (musculation comprise).
- **Décision.** `EntryShell` (design/shell.tsx) pour `/login` et `/signup` : décor plein écran, marque, une seule carte, liens légaux en bas. Le décor fond cinq photos Unsplash (à sa demande : une femme au squat à gauche, la piscine au milieu ; puis course, vélo et barre), floutées et voilées ; une image large, une image haute pour le téléphone (`public/entree/`, sources dans `SOURCES.md`). Textes raccourcis : plus de phrase sous le titre, « Élève ? Ouvre le lien d’invitation de ton coach. »
- **Raison.** Premier écran vu par un coach inconnu ; l’ancien était une page de texte sombre. Images servies par CoachOS (aucun appel à un tiers), moins de 90 Ko chacune.
- **Vérifié.** Les deux pages au navigateur à 1440 et 390 px, clair et sombre ; typecheck et lint. **Non vérifié.** Aucun parcours de bout en bout ne voit `/login` (le serveur d’essai est en mode démonstration et renvoie vers `/demo`) ; « mot de passe oublié » garde l’ancien cadre.
- **Réexamen.** Remplacer les photos par celles du fondateur ou de ses élèves s’il en fournit.

## Pour ETAT.md après la fusion

- Fait et en ligne : **Portail d’entrée** : connexion et inscription sur un décor de sports fondus (course, vélo, natation, musculation), une seule carte (décision 2026-12-08-portail-entree).
- En cours et à suivre : rien.
- Pour le fondateur : rien.
