# Guide d'utilisation (Zen Browser / Firefox + Stylus) - V6

La refonte **LMU Redesign V6** reprend fidèlement la direction artistique de Le Mans Université (orange `#D4451B`, bleu marine `#282F63`, touches bleu clair `#B9DEE2` et jaune `#FBD600`, polices natives conservées), s'adapte automatiquement au mode clair ou sombre de votre appareil et remplace les glyphes par les icônes **Papicons** (licence MIT), sans jamais déplacer ni redimensionner les boutons ni la mise en page d'origine.

## 1. Installer ou mettre à jour LMU Redesign (glisser-déposer)

1. Ouvre le gestionnaire **Stylus** : clique sur l'icône **Stylus** dans la barre d'outils de Zen Browser (ou Firefox) puis sur **Gérer**.
2. Supprime les anciennes entrées encore nommées **LMU Redesign V2/V3/V4/V5** pour éviter tout conflit.
3. **Glisse et dépose** le fichier [LMU-Redesign.json](LMU-Redesign.json) directement sur la page du gestionnaire Stylus (tu peux aussi cliquer sur **Importer** dans le panneau de gauche et le sélectionner).
4. Le style s'appelle désormais simplement **LMU Redesign** : toute future mise à jour importée avec ce même nom remplacera l'entrée existante. *(Une variante [LMU-Redesign.user.css](LMU-Redesign.user.css) est également fournie.)*

## 2. Portée et maintenance

- **Couverture complète :** authentification CAS, ENT public et étudiant, UMTICE / EAD / CoursUMTICE, Webmail Roundcube, MonDossierWeb, eCandidat, PStage, RDV médecine/santé, Agenda ADE Planning, espaces Cloud personnels (UMBox / Nextcloud, FileSender), UMWiki, Forges GitLab, ePortfolio Mahara, GURU / Support GLPI, Inscriptions / Réinscriptions, Signature électronique, UMotion, Visio, Bibliothèques, UFR et laboratoires (`88` domaines `*.univ-lemans.fr`).
- **Commandes locales :**
  - `node travail/scripts/build-v6.mjs` : exécute le linter strict sans modification de layout (`lint-v6.mjs`) et régénère `lecture/LMU-Redesign.json` et `lecture/LMU-Redesign.user.css`.
  - `python travail/scripts/qa-v6.py` : vérifie sous Edge CDP (`1440px` et `390px`, clair et sombre) l'absence de décalage géométrique et les contrastes rendus. Les pages publiques sont testées directement sur le DOM en direct ; les pages authentifiées (ENT connecté, Webmail, ADE, Cloud Nextcloud, MonDossierWeb) ont été validées sur des maquettes représentatives.

## 3. Capturer une page connectée (optionnel)

Si tu observes un défaut visuel sur une page nécessitant une session étudiante :

1. Ouvre `about:debugging#/runtime/this-firefox` dans Zen Browser.
2. Charge `lecture/lmu-dom-scraper/manifest.json` en module temporaire si tu souhaites exporter une capture anonymisée vers `travail/captures/` (aucun champ privé, mot de passe, jeton ou contenu de mail n'est collecté).
