# LMU DOM Scraper

Extension Firefox (Manifest V3) légère pour capturer en un clic la structure HTML, les feuilles CSS chargées, les variables `:root` et les défauts d'ergonomie (petits boutons, tableaux, débordement mobile) sur les pages authentifiées de ton choix, **sans collecter tes données personnelles**.

## Garanties de confidentialité

- **Zéro permission permanente sur les sites :** utilise uniquement `activeTab` au moment où tu cliques sur l'icône.
- **Aucune donnée sensible exportée :**
  - Les valeurs des champs (`input`, `textarea`, `select`) et les jetons d'URL (`?ticket=...`, `?sesskey=...`) sont supprimés.
  - Le corps des e-mails (`#messagebody`, `.message-part`), les listes de messages (`#messagelist tbody`) et les menus utilisateur (`.usermenu`, `.username`) sont ignorés.
  - Les adresses e-mail et suites de chiffres ($\ge 4$ chiffres) dans les libellés sont automatiquement masquées (`[email]`, `[num]`).
  - L'option **"Masquer aussi les libellés de menus"** retire tout texte résiduel si tu veux un export 100 % structurel.

## Installation dans Firefox

1. Ouvre `about:debugging#/runtime/this-firefox`.
2. Clique sur **Charger un module complémentaire temporaire...**.
3. Sélectionne `lecture/lmu-dom-scraper/manifest.json`.

## Utilisation rapide

1. Connecte-toi normalement sur les pages qui t'intéressent (`mon-ent-etudiant.univ-lemans.fr`, `webmail.univ-lemans.fr`, `umtice.univ-lemans.fr`, `umbox.univ-lemans.fr`, etc.).
2. Sur chaque page, clique sur l'icône **LMU DOM Scraper**.
3. Le scan démarre immédiatement :
   - Pour une seule page : clique sur **Copier JSON** ou **Télécharger (.json)**.
   - Pour plusieurs pages : clique sur **+ Ajouter cette page au lot** à chaque page, puis sur **Télécharger le lot complet (.json)** à la fin.
4. Envoie ou dépose le fichier `.json` généré dans `travail/captures/` pour adapter précisément les styles CSS de **LMU Redesign**.
