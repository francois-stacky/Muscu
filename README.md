# Muscu

Carnet de musculation pour téléphone : une appli web installable, sans serveur. Les programmes et l'historique vivent dans le Google Sheet de chaque utilisateur, que Claude peut lire et mettre à jour.

## Fichiers

- `index.html`, `style.css`, `app.js` : écrans, chrono, courbe
- `donnees.js` : état local, écrit à chaque saisie
- `forme.js` : indicateur de forme générale
- `synchro.js` : connexion Google et échanges avec le Sheet
- `programmes.js` : programmes de départ, colonnes et mode d'emploi du Sheet
- `sw.js` : fonctionnement hors ligne. **Changer `VERSION` à chaque publication.**
- `config.js` : identifiant client OAuth (public)

## Connexion Google

L'appli demande la portée `drive.file` : elle ne voit que le classeur « Muscu » qu'elle crée elle-même. L'accès dure une heure et se renouvelle quand on démarre ou termine une séance. Entre-temps, tout reste sur le téléphone.

Côté [Google Cloud](https://console.cloud.google.com/), une seule fois pour tous les utilisateurs :

1. Créer un projet, activer **Google Sheets API** et **Google Drive API**.
2. Configurer l'écran de consentement (Externe), puis publier l'appli en production.
3. Créer un identifiant **ID client OAuth**, type **Application Web**, avec l'adresse du site comme origine JavaScript autorisée (sans chemin, par exemple `https://utilisateur.github.io`).
4. Copier l'identifiant dans `config.js`.

## Tests

`node tests/forme.test.js` : calcul de la forme.

`node tests/synchro.test.js` (Playwright) : synchronisation contre un faux Google, hors ligne, second téléphone.

Police : Barlow Condensed, licence OFL (`fonts/LICENSE`).
