# Installer sur Samsung passe par Chrome · 2026-12-30

- **Problème.** Un élève sur Samsung Internet voit « Appli non sécurisée bloquée » (Google Play Protect) en installant CoachOS. Notre guide l’y menait, bouton « Installer CoachOS » compris.
- **Cause probable.** Samsung Internet fabrique lui-même le paquet de l’icône, pour une version d’Android trop ancienne aux yeux de Play Protect (signalé par d’autres : SamsungInternet/support n° 123). Rien à corriger dans notre manifeste d’après ces retours.
- **Décision.** Dans Samsung Internet, le guide propose « Ouvrir dans Chrome », puis les étapes de Chrome ; plus d’installation directe, et l’annonce « installée » de ce navigateur est ignorée. Le message de Play Protect y est expliqué. Aide mise à jour (coach et élève).
- **Écarté.** Conseiller « Installer quand même » ou de couper Play Protect.
- **Vérifié.** Tests, typecheck, construction, parcours `installation.spec.ts` à 390 px avec l’identité de Samsung Internet. **Non vérifié** : sur un vrai Samsung.

## Pour ETAT.md après la fusion

- Fait et en ligne : sur Samsung, le guide d’installation passe par Chrome (décision 2026-12-30-installation-samsung).
- En cours et à suivre : rien.
- Pour le fondateur : E, confirmer l’installation par Chrome sur le Samsung de son père.
