# Projets open source et workflow agentique

Synthèse des outils open source vérifiés pendant la veille parallèle (fichiers sources détaillés dans [audit-portails-et-oss.json](donnees/audit-portails-et-oss.json)).

## 1. Projets d'injection CSS et thèmes navigateur

- **Stylus** (`https://github.com/openstyles/stylus`, licence GPL-3.0) : extension de référence pour injecter des feuilles CSS par domaine selon le format UserCSS (`@var`). Utile pour prototyper vite des correctifs ciblés.
- **Dark Reader** (`https://github.com/darkreader/darkreader`, licence MIT) : exemple complet de build Firefox MV3 avec injection CSS précoce à `document_start`.
- **Catppuccin Userstyles** (`https://github.com/catppuccin/userstyles`, licence MIT) : bonne référence d'architecture à $26$ variables sémantiques réutilisables entre plusieurs thèmes clair/sombre.
- **Midnight Lizard** (`https://github.com/Midnight-Lizard/Midnight-Lizard`, licence MIT) : moteur de recalcul colorimétrique utile comme référence pour les réglages de contraste.
- **WXT** (`https://github.com/wxt-dev/wxt`, licence MIT) : framework moderne pour développer et compiler des extensions Firefox MV3 avec rechargement automatique.

## 2. Design systems sobres en CSS pur (sans flash visuel)

- **Basecoat** (`https://github.com/hunvreus/basecoat`, licence MIT) : transpose l'esthétique sobre de `shadcn/ui` en pur HTML/CSS sans React ni JavaScript.
- **shadcn/ui (tokens CSS)** (`https://github.com/shadcn-ui/ui`, licence MIT) : convention simple par paires fond/texte (`--background` / `--foreground`) pratique pour garantir les contrastes.
- **Open Props** (`https://github.com/argyleink/open-props`, licence MIT) : variables CSS natives pour espacements, polices et ombres, avec sélecteurs `:where()` à faible spécificité.
- **Radix Colors** (`https://github.com/radix-ui/colors`, licence MIT) : palettes à $12$ niveaux conçues pour garantir la lisibilité entre le texte et le fond.
- **Pico CSS** (`https://github.com/picocss/pico`, licence MIT, version stable finale `v2.1.1`) : met en forme les balises HTML natives (`table`, `form`, `button`) sans classes supplémentaires.

## 3. Outils pour automatiser l'audit dans un workflow agentique

Le script [lmu_swarm_workflow.py](../travail/workflows/lmu_swarm_workflow.py) automatise déjà la découverte et l'inspection parallèle des portails publics. Pour compléter la boucle sur tes pages authentifiées :

1. **Capturer :** utiliser `lmu-dom-scraper` sur tes sessions connectées (ou **Playwright MCP**, `https://github.com/microsoft/playwright-mcp`, Apache-2.0, si le navigateur est piloté localement).
2. **Contrôler l'accessibilité :** vérifier automatiquement les contrastes ($\ge 4.5:1$) et les attributs ARIA avec **axe-core** (`https://github.com/dequelabs/axe-core`, MPL-2.0) ou **Pa11y** (`https://github.com/pa11y/pa11y`, LGPL-3.0-only).
3. **Vérifier le CSS et l'extension :** valider les règles CSS avec **Stylelint** (`https://github.com/stylelint/stylelint`, MIT) puis contrôler le paquet Firefox avec **web-ext** (`https://github.com/mozilla/web-ext`, MPL-2.0 : `web-ext lint` et `web-ext run`).
