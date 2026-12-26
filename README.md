# LMUmoche

> **Avertissement**
>
> Ce projet est **largement vibecodé** (généré en grande partie avec des assistants IA) et est **en bêta — pour le moment très mauvais**.
> Attendez-vous à des bugs visuels, des contrastes imparfaits, des sélecteurs cassés sur les pages authentifiées et des choix CSS parfois maladroits. Utilisez-le à vos risques et périls, et n'hésitez pas à ouvrir une issue avec une capture anonymisée.

Refonte visuelle expérimentale des portails de Le Mans Université (`88` domaines `*.univ-lemans.fr`), packagée sous forme de thème **Stylus** (`lecture/LMU-Redesign.json` et `lecture/LMU-Redesign.user.css`).

- **Version actuelle :** V7 (design system *Surface-First*, clair/sombre automatique selon `prefers-color-scheme`, icônes vectorielles **Papicons (MIT)** embarquées localement, feuille `@media print`).
- **Confidentialité :** ce dépôt est public ; aucune donnée personnelle, capture privée, identifiant ou archive de conversation ne doit y être ajouté.

## Installation dans Stylus

1. Installe **Stylus** dans Firefox ou Zen Browser : https://addons.mozilla.org/firefox/addon/styl-us/
2. Télécharge `LMU-Redesign.json` depuis la page [**Releases**](https://github.com/FuriousGB/LMUmoche/releases) (ou utilise [lecture/LMU-Redesign.json](lecture/LMU-Redesign.json)).
3. Ouvre le gestionnaire **Stylus** (*Gérer*).
4. Glisse et dépose `LMU-Redesign.json` dans la fenêtre (ou clique sur *Importer* dans la colonne de gauche).
5. Active **LMU Redesign** et désactive les éventuelles anciennes versions.

Une variante UserCSS (`LMU-Redesign.user.css`) est également jointe dans les **Releases** et disponible dans [lecture/LMU-Redesign.user.css](lecture/LMU-Redesign.user.css).

## Organisation du dépôt

```text
LMUmoche/
├── README.md
├── lecture/
│   ├── LMU-Redesign.json                  # Thème Stylus V7 (22 sections, 88 domaines)
│   ├── LMU-Redesign.user.css              # Variante UserCSS
│   ├── 01-guide-utilisation.md            # Guide d'importation Stylus
│   ├── 02-fonctionnement-sites-univ.md    # Notes d'architecture des portails
│   ├── 03-outils-opensource-et-workflow.md
│   ├── lmu-dom-scraper/                   # Extension de capture anonymisée (optionnelle)
│   └── donnees/audit-portails-et-oss.json
└── travail/
    ├── userstyle/v7/                      # Sources CSS V7 (actives)
    ├── userstyle/v6/                      # Archives V6
    ├── userstyle/src/                     # Archives V5
    ├── userstyle/assets/papicons/         # Icônes SVG Papicons (licence MIT)
    └── scripts/                           # Linter AST, build et scripts QA Edge CDP
```

## Build et vérification locale

```bash
node travail/scripts/build-v7.mjs
python travail/scripts/qa-v7.py
```

Pour `qa-v7.py`, les artefacts temporaires et captures sont écrits dans `travail/qa-artifacts/` (ignoré par git), ou dans le dossier défini par `LMU_QA_SCRATCH`.

## Licences et crédits

- Icônes **Papicons** (`travail/userstyle/assets/papicons/`) : licence MIT (`LICENSE-PAPICONS.txt`).
- Projet **LMUmoche** : licence MIT.
