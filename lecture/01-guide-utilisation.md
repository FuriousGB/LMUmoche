# Guide d'utilisation (Zen Browser / Firefox + Stylus) - V8

La refonte **LMU Redesign V8** unifie les surfaces, la typographie, les contrastes, les menus et les actions autour d'une palette campus sobre (marine, neutres et orange d'accent). Elle s'adapte au mode clair ou sombre de votre appareil, conserve les formulaires et comportements des sites d'origine et embarque localement les icônes **Papicons** (licence MIT).

## 1. Installer ou mettre à jour LMU Redesign (glisser-déposer)

1. Ouvre le gestionnaire **Stylus** : clique sur l'icône **Stylus** dans la barre d'outils de Zen Browser (ou Firefox) puis sur **Gérer**.
2. Désactive ou supprime les anciennes entrées **LMU Redesign V2 à V7** pour éviter tout conflit.
3. **Glisse et dépose** le fichier [LMU-Redesign.json](LMU-Redesign.json) directement sur la page du gestionnaire Stylus (tu peux aussi cliquer sur **Importer** dans le panneau de gauche et le sélectionner).
4. Le style s'appelle désormais simplement **LMU Redesign** : toute future mise à jour importée avec ce même nom remplacera l'entrée existante. *(Une variante [LMU-Redesign.user.css](LMU-Redesign.user.css) est également fournie.)*

## 2. Portée et maintenance

- **Portails recensés :** authentification CAS, ENT public et étudiant, UMTICE / EAD / CoursUMTICE, Webmail Roundcube, MonDossierWeb, eCandidat, PStage, RDV médecine/santé, Agenda ADE Planning, espaces Cloud personnels (UMBox / Nextcloud, FileSender), UMWiki, Forges GitLab, ePortfolio Mahara, GURU / Support GLPI, Inscriptions / Réinscriptions, Signature électronique, UMotion, Visio, Bibliothèques, SUAPS, UFR et laboratoires (`88` domaines `*.univ-lemans.fr`). Les domaines externes à `univ-lemans.fr` et les contenus tiers intégrés ne sont pas inclus.
- **Commandes locales :**
  - `node travail/scripts/build-v7.mjs` : exécute le linter CSS strict et régénère `lecture/LMU-Redesign.json` et `lecture/LMU-Redesign.user.css`.
  - `python travail/scripts/qa-v7.py` : vérifie sous Edge CDP les pages publiques en direct et des maquettes authentifiées, en clair/sombre et sur plusieurs tailles d'écran. Cette vérification nécessite un environnement Windows avec Edge.

## 3. Capturer une page connectée (optionnel)

Si tu observes un défaut visuel sur une page nécessitant une session étudiante :

1. Ouvre `about:debugging#/runtime/this-firefox` dans Zen Browser.
2. Charge `lecture/lmu-dom-scraper/manifest.json` en module temporaire si tu souhaites exporter une capture anonymisée vers `travail/captures/` (aucun champ privé, mot de passe, jeton ou contenu de mail n'est collecté).
