# LMU Redesign (V1)

Extension Firefox / Zen Browser (Manifest V3) destinée à moderniser visuellement les portails numériques de Le Mans Université tout en conservant intégralement leurs formulaires, flux d'authentification CAS et comportements natifs.

## Bibliothèques embarquées (zéro requête externe)

Les primitives visuelles sont générées localement par `travail/scripts/vendor-design-tokens.mjs` dans `src/vendor/design-primitives.css` (attributions dans `src/vendor/LICENSES.txt`) :

- `@radix-ui/colors` (`v3.0.0`, licence MIT) : échelles perceptuelles `slate`, `blue`, `red`, `green` et `amber` en modes clair et sombre.
- `open-props` (`v1.7.23`, licence MIT) : courbes d'animation (`--ease-*`), ombres multi-couches (`--shadow-*`) et rayons (`--radius-*`).

## Portails couverts et isolation

Chaque famille de sous-domaines reçoit exclusivement les primitives vendorisées, `tokens.css`, `global.css` et sa feuille dédiée injectée à `run_at: "document_start"` :

| Domaine | Service | Feuille dédiée | Script dynamique |
| :--- | :--- | :--- | :--- |
| `cas.univ-lemans.fr` | Authentification CAS (Apereo CAS 7) | `src/styles/pages/cas.css` | Aucun |
| `ent.univ-lemans.fr`, `mon-ent-etudiant.univ-lemans.fr`, `intranet.univ-lemans.fr` | ENT / Intranet (Ametys CMS) | `src/styles/pages/ent.css` | `observer.js` |
| `webmail.univ-lemans.fr` | Messagerie Roundcube (principal et iframes) | `src/styles/pages/webmail.css` | `observer.js` |
| `umtice.univ-lemans.fr` | Moodle UMTICE (`lemansboost`) | `src/styles/pages/moodle.css` | `observer.js` |
| `umbox.univ-lemans.fr` | Nextcloud 34 (UMBox) | `src/styles/pages/umbox.css` | Aucun |
| `csu.univ-lemans.fr`, `demande.univ-lemans.fr` | GLPI (`lmu11` / GURU) | `src/styles/pages/glpi.css` | `observer.js` |
| `ecandidat.univ-lemans.fr` | eCandidat (Vaadin 7.7 `valo-ul`) | `src/styles/pages/ecandidat.css` | `observer.js` |
| `activation.univ-lemans.fr` | Activation / mot de passe (Perl CGI) | `src/styles/pages/activation.css` | Aucun |
| `bibliotheques.univ-lemans.fr` | Bibliothèques universitaires (`BU_2025`) | `src/styles/pages/bu.css` | `observer.js` |

*(Note : pour une utilisation directe sans signature AMO dans Zen Browser, privilégie le UserStyle pur CSS [lecture/lmu-redesign.user.css](../../lecture/lmu-redesign.user.css) via Stylus.)*
