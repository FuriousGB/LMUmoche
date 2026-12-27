<div align="center">

# LMUmoche

**Refonte visuelle cohérente des portails de Le Mans Université pour Stylus**

[![Release](https://img.shields.io/github/v/release/FuriousGB/LMUmoche?include_prereleases&style=flat-square&label=release&color=C83D14)](https://github.com/FuriousGB/LMUmoche/releases)
[![Version](https://img.shields.io/badge/version-8.0.0-243052?style=flat-square)](https://github.com/FuriousGB/LMUmoche)
[![Domaines](https://img.shields.io/badge/domaines-88%20%2A.univ--lemans.fr-282F63?style=flat-square)](#-portails-couverts)
[![Stylus](https://img.shields.io/badge/compatible-Stylus-008080?style=flat-square)](https://addons.mozilla.org/firefox/addon/styl-us/)
[![Licence](https://img.shields.io/badge/licence-CC%20BY--NC--SA%204.0-blue?style=flat-square)](LICENSE)

[**Télécharger LMU-Redesign.json**](https://raw.githubusercontent.com/FuriousGB/LMUmoche/main/lecture/LMU-Redesign.json) · [**Variante UserCSS**](https://raw.githubusercontent.com/FuriousGB/LMUmoche/main/lecture/LMU-Redesign.user.css) · [**Signaler un bug**](https://github.com/FuriousGB/LMUmoche/issues/new/choose)

</div>

> [!NOTE]
> Le thème harmonise les portails recensés, mais ne remplace pas leurs interfaces et ne peut pas garantir un rendu identique sur chaque page, compte ou contenu tiers. Signale les défauts visuels avec une capture anonymisée.

---

## Installation rapide (Stylus)

1. Installe [**Stylus**](https://addons.mozilla.org/firefox/addon/styl-us/) sur Firefox ou Zen Browser.
2. Télécharge **`LMU-Redesign.json`** depuis la page [**Releases**](https://github.com/FuriousGB/LMUmoche/releases).
3. Ouvre **Stylus** → *Gérer*, glisse-dépose le fichier dans la fenêtre et active **LMU Redesign**.

> [!TIP]
> Le thème suit automatiquement le mode clair/sombre de ton système (`prefers-color-scheme`), embarque les icônes **Papicons (MIT)** en local et inclut une feuille `@media print` propre. Les formulaires, la navigation et les interactions restent ceux des portails d'origine.

---

## Portails couverts

`22` sections dédoublonnées couvrant `88` domaines `*.univ-lemans.fr` :

| Portail | Techno / Famille | Aperçu des changements | Validation |
| :--- | :--- | :--- | :--- |
| **CAS** (`cas`) | Apereo CAS / MDC | Colonne formulaire centrée, bordures Material corrigées | Page live |
| **ENT & Sites UFR/BU** (`www`, `ent`, `mon-ent-etudiant`, `laum`...) | Ametys | Grille CSS Grid (`1280px`), cartes neutres sans coloriage aléatoire | Public live / connecté maquette |
| **UMTICE** (`umtice`, `ead`, `coursumtice`) | Moodle `lemansboost` | Tableau de bord `/my/`, cartes `16:9` alignées, notes en `tabular-nums` | Login live / `/my/` maquette |
| **ADE Planning** (`planning`, `edt`, `ade`) | GXT 2 | Section unique, 9-slice nettoyé, `.event` préservés géométriquement | Maquette |
| **Webmail** (`webmail`) | Roundcube Elastic | 3 panneaux nets, corps de mail `#FFFFFF` préservé en mode sombre | Maquette |
| **Scolarité** (`mondossierweb`, `ecandidat`, `pstage`, `rdv-med`) | Vaadin 7 | Dégradés Valo retirés, `tabular-nums`, libellés lisibles `< 800px` | Public live / MDW maquette |
| **Cloud perso** (`umbox`, `filesender`) | Nextcloud | Mapping variables natives `--color-*`, boutons à 4 niveaux | Maquette |
| **Forges & Support** (`e-gitlab`, `guru`, `wiki`, `eportfolio`, `umotion`...) | GitLab / GLPI / Mahara / Pod | Thématisation sobre alignée sur la palette Surface-First | Public live |

---

## Détails techniques

<details>
<summary><strong>Organisation du dépôt</strong></summary>

```text
LMUmoche/
├── README.md
├── LICENSE
├── lecture/
│   ├── LMU-Redesign.json                  # Thème Stylus V8 (22 sections, 88 domaines)
│   ├── LMU-Redesign.user.css              # Variante UserCSS
│   ├── 01-guide-utilisation.md            # Guide d'importation Stylus
│   ├── 02-fonctionnement-sites-univ.md    # Notes d'architecture des portails
│   ├── 03-outils-opensource-et-workflow.md
│   ├── lmu-dom-scraper/                   # Extension de capture anonymisée (optionnelle)
│   └── donnees/audit-portails-et-oss.json
└── travail/
    ├── userstyle/v7/                      # Sources CSS actives du thème V8
    ├── userstyle/v6/                      # Archives V6
    ├── userstyle/src/                     # Archives V5
    ├── userstyle/assets/papicons/         # Icônes SVG Papicons (licence MIT)
    └── scripts/                           # Linter AST, build et QA Edge CDP
```

</details>

<details>
<summary><strong>Build et vérification locale</strong></summary>

```bash
# Lint AST + contrastes WCAG + génération JSON/UserCSS
node travail/scripts/build-v7.mjs

# Audit automatisé Edge headless (1440 / 1024 / 390, clair & sombre)
python travail/scripts/qa-v7.py
```

Les sorties de QA (`travail/qa-artifacts/`) sont ignorées par Git (surcharge possible via `LMU_QA_SCRATCH`).

</details>

---

## Contribuer & Confidentialité

Ce dépôt est **public** : ne postez **aucune donnée personnelle** (nom, numéro étudiant, mail, capture non anonymisée ou archive de session) dans les issues ou pull requests. Utilisez le modèle [**Signaler un bug**](https://github.com/FuriousGB/LMUmoche/issues/new/choose).

- Icônes **Papicons** : licence MIT (`travail/userstyle/assets/papicons/LICENSE-PAPICONS.txt`).
- Code & styles **LMUmoche** : licence [CC BY-NC-SA 4.0](LICENSE) (attribution, pas d'usage commercial ni revente, partage à l'identique).
