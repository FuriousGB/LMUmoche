import json
import pathlib

phase("1. Découverte des portails Le Mans Université")
log("Lancement de l'agent de cartographie des sous-domaines *.univ-lemans.fr...")

DISCOVERY_SCHEMA = {
    "type": "object",
    "properties": {
        "portals": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "url": {"type": "string"},
                    "role": {"type": "string"},
                },
                "required": ["name", "url", "role"],
            },
        }
    },
    "required": ["portals"],
}

discovered = await agent(
    prompt=(
        "Cartographie TOUS les portails numériques officiels de Le Mans Université (*.univ-lemans.fr) "
        "utilisés par les étudiants et personnels : accueil ENT, ENT étudiant, intranet, webmail, CAS, "
        "UMTICE (Moodle), activation/gestion de compte, stockage UMBox, emploi du temps (EDT/ADE), "
        "candidatures/scolarité (eCandidat, MonDossierWeb), bibliothèque, assistance/documentation.\n"
        "Utilise `search_web` et une seule commande PowerShell/Python rapide sur les pages d'accueil publiques "
        "(https://ent.univ-lemans.fr/fr/index.html, https://www.univ-lemans.fr/fr/index.html, "
        "https://cas.univ-lemans.fr/cas/login, https://umtice.univ-lemans.fr/) pour extraire tous les liens "
        "`*.univ-lemans.fr` réellement référencés.\n"
        "Règles strictes : lecture publique uniquement, zéro contournement d'authentification, zéro bruteforce. "
        "Retourne entre 6 et 10 portails distincts les plus importants via `finish`."
    ),
    schema=DISCOVERY_SCHEMA,
    role="Cartographe des portails LMU",
    model="flash",
)

portals = discovered.get("portals", [])
log(f"{len(portals)} portails détectés : {[p['url'] for p in portals]}")

phase("2. Essaim parallèle : inspection des portails et recherche open source")

PORTAL_AUDIT_SCHEMA = {
    "type": "object",
    "properties": {
        "name": {"type": "string"},
        "url": {"type": "string"},
        "final_url": {"type": "string"},
        "status": {"type": "string"},
        "cas_protected": {"type": "boolean"},
        "stack_detected": {"type": "string"},
        "css_and_js_assets": {"type": "array", "items": {"type": "string"}},
        "dom_selectors": {"type": "array", "items": {"type": "string"}},
        "ui_pain_points": {"type": "array", "items": {"type": "string"}},
    },
    "required": [
        "name",
        "url",
        "final_url",
        "status",
        "cas_protected",
        "stack_detected",
        "css_and_js_assets",
        "dom_selectors",
        "ui_pain_points",
    ],
}

OPENSOURCE_SCHEMA = {
    "type": "object",
    "properties": {
        "topic": {"type": "string"},
        "projects": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "url": {"type": "string"},
                    "license": {"type": "string"},
                    "why_useful": {"type": "string"},
                    "workflow_integration": {"type": "string"},
                },
                "required": ["name", "url", "license", "why_useful", "workflow_integration"],
            },
        },
    },
    "required": ["topic", "projects"],
}


async def audit_portal(portal):
    return await agent(
        prompt=(
            f"Inspecte le portail public '{portal['name']}' à l'adresse {portal['url']} ({portal['role']}).\n"
            "Avec `run_command` (Python urllib sans contournement de login ni CAPTCHA, avec gestion propre des "
            "redirections et timeouts 8s) et `search_web` si l'URL redirige vers CAS :\n"
            "1. Relève le code HTTP, les en-têtes utiles (Server, Set-Cookie, Location), et si le service redirige vers CAS.\n"
            "2. Identifie la technologie exacte (ex. Apereo CAS, Ametys CMS, Roundcube, Moodle, Nextcloud, ADE, etc.).\n"
            "3. Liste les CSS/JS publics chargés, les sélecteurs DOM clés (id, role, form, table, header, nav, footer) "
            "et les points de friction visuels/techniques (logos blancs, tableaux legacy, styles inline, AJAX).\n"
            "Appelle TOUJOURS `finish` avec un JSON conforme même si l'hôte est inaccessible ou protégé par CAS."
        ),
        schema=PORTAL_AUDIT_SCHEMA,
        role=f"Inspecteur {portal['name']}",
        model="flash",
    )


research_tracks = [
    {
        "topic": "Extensions open source d'injection CSS et thèmes navigateur (Firefox MV3)",
        "query_hint": (
            "Cherche les meilleurs projets open source actifs (GitHub) d'injection CSS ou de refonte de sites web : "
            "Stylus, Dark Reader, Catppuccin Userstyles, Midnight Lizard, templates Firefox Manifest V3 CSS injector. "
            "Pour chacun, donne URL officielle/GitHub, licence, architecture technique (MV3, UserCSS, CSS tokens) "
            "et comment s'en inspirer."
        ),
    },
    {
        "topic": "Templates et systèmes de design modernes sobres (CSS pur / tokens / accessibilité)",
        "query_hint": (
            "Cherche des design systems et templates CSS open source sobres, modernes et accessibles (WCAG AA), "
            "sans lourdeur JS : Open Props, Pico CSS, Radix Colors, shadcn/ui design tokens, Basecoat, Tabler. "
            "Explique pourquoi ils sont adaptés à une extension CSS sans FOUC."
        ),
    },
    {
        "topic": "Workflows agentiques open source pour audit DOM, CSS et accessibilité",
        "query_hint": (
            "Cherche des outils et workflows agentiques open source pour inspecter des sites web, auditer l'accessibilité "
            "(axe-core, pa11y, Playwright MCP), valider du CSS (Stylelint) et orchestrer des refontes UI avec des agents "
            "(ex. Playwright + Axe + LLM audit pipelines, Firefox web-ext)."
        ),
    },
]


async def research_opensource(track):
    return await agent(
        prompt=(
            f"Sujet : {track['topic']}\n"
            f"Mission : {track['query_hint']}\n"
            "Utilise `search_web` pour vérifier les vrais noms, URLs GitHub/officielles et licences exactes. "
            "Sélectionne 3 à 5 projets pertinents et explique en termes simples comment les intégrer dans un workflow agentique.\n"
            "Appelle TOUJOURS `finish` avec un JSON valide."
        ),
        schema=OPENSOURCE_SCHEMA,
        role=f"Veille {track['topic'][:28]}",
        model="flash",
    )


log("Exécution simultanée du scraping des portails et de la veille open source...")
portal_audits, oss_results = await parallel(
    [0, 1],
    lambda branch: (
        parallel(portals, audit_portal)
        if branch == 0
        else parallel(research_tracks, research_opensource)
    ),
)

phase("3. Enregistrement du rapport consolidé")

out_dir = pathlib.Path(WORKSPACES[0]) / "lecture" / "donnees"
out_dir.mkdir(parents=True, exist_ok=True)
report_json = out_dir / "audit-portails-et-oss.json"
report_json.write_text(
    json.dumps(
        {
            "portals": portal_audits,
            "open_source": oss_results,
        },
        ensure_ascii=False,
        indent=2,
    ),
    encoding="utf-8",
)

log(f"Rapport brut sauvegardé dans {report_json}")
print(
    json.dumps(
        {
            "portals_count": len(portal_audits),
            "oss_tracks_count": len(oss_results),
            "report_path": str(report_json),
            "portals": portal_audits,
            "open_source": oss_results,
        },
        ensure_ascii=False,
        indent=2,
    )
)
