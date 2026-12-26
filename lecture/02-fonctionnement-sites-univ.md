# Fonctionnement des sites de Le Mans Université

Le portail numérique de l'université regroupe plusieurs applications web indépendantes reliées par un service de connexion unique (**CAS**). C'est la raison pour laquelle chaque service change d'ergonomie, de polices et de comportement.

## Vue d'ensemble des portails inspectés

Les données brutes de cet inventaire proviennent de l'audit multi-agents enregistré dans [audit-portails-et-oss.json](donnees/audit-portails-et-oss.json), complété par la vérification des en-têtes du Webmail.

| Service | Adresse | Logiciel utilisé | Points bloquants relevés |
| :--- | :--- | :--- | :--- |
| Connexion centrale | `cas.univ-lemans.fr` | Apereo CAS 7 (Material + Bootstrap 5.3.8) | Double chargement de `cas7.css`, scripts webjars en erreur `403`/`404`, bordure rouge au survol des champs |
| Accueil ENT | `ent.univ-lemans.fr` | Ametys CMS (`ent2019`) + Bootstrap 5.3.2 | Logos blancs (`Logo_LMU_Blanc.svg`) sur fond sombre obligatoire, liens internes en `http://`, scripts lourds (jQuery UI, Flickity) |
| ENT Étudiant et Intranet | `mon-ent-etudiant.univ-lemans.fr` / `intranet.univ-lemans.fr` | Ametys CMS + passerelle CAS | Jusqu'à $8$ redirections `http`/`https` avant d'atteindre la page de login, lenteurs sur `/_authenticate` |
| Webmail | `webmail.univ-lemans.fr` | Roundcube (cookie `lmu-rc_sessid`) derrière CAS | Tableaux HTML anciens pour l'affichage des dossiers et messages, lecture des mails isolée dans une `iframe` |
| Plateforme de cours | `umtice.univ-lemans.fr` | Moodle (`lemansboost`) | Mélange de vieux scripts Moodle (YUI 3.18) et RequireJS, logos blancs dans la carte de connexion |
| Stockage de fichiers | `umbox.univ-lemans.fr` | Nextcloud 34.0.6 + SAML 2.0 vers CAS | Connexion dépendante de JavaScript, timeouts observés en IPv6 |
| Assistance (CSU / GURU) | `csu.univ-lemans.fr` -> `demande.univ-lemans.fr` | GLPI (thème `lmu11`, Tabler, Vue.js) | Plus de $30$ fichiers JS chargés, règles CSS avec beaucoup de `!important`, tableaux legacy |
| Candidatures | `ecandidat.univ-lemans.fr` | ESUP eCandidat 2.4.9 (Vaadin 7.7) | Page vide générée entièrement en JavaScript, feuille CSS de $317\text{ ko}$, libellés masqués sous $800\text{ px}$ |
| Bibliothèques (BU) | `bibliotheques.univ-lemans.fr` | Ametys CMS (`BU_2025`) + EBSCO + Koha | Redirection `https` vers `http`, absence de titre `<h1>`, $15$ scripts bloquants |
| Gestion de compte | `activation.univ-lemans.fr` | Script Perl CGI (`activation.pl`) | Double redirection avec passage `http://`, HTML ancien mélangé à Bootstrap 5 |

## Contraintes clés pour la refonte CSS

1. **Ne jamais casser les formulaires d'origine :** le CSS ne doit jamais remplacer les `<form>`, `<input>`, jetons cachés ou boutons de soumission (notamment `#fm1` sur CAS).
2. **Protéger les logos blancs :** plusieurs bandeaux utilisent des SVG blancs (`Logo_LMU_Blanc.svg`, `logo-univ-umtice-blanc`, `logo_LEMANS_UNIVERSITE_Blanc_2025.svg`). Un fond clair sur ces zones rend les logos invisibles.
3. **Préserver la lecture des e-mails :** dans Roundcube, la zone `#messagebody` (dans l'iframe de lecture) doit conserver un fond papier clair (`#ffffff`) avec texte foncé pour ne pas casser les courriels HTML mis en forme par leurs expéditeurs.
4. **Limiter le JavaScript :** injecter tout le CSS via `manifest.json` avec `"run_at": "document_start"` élimine le flash de style d'origine, et n'utiliser `MutationObserver` que sur les pages chargées par AJAX (ENT, Webmail, tableau de bord Moodle).
