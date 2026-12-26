import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintV6Files } from './lint-v6.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const V6_DIR = path.join(ROOT_DIR, 'travail', 'userstyle', 'v6');
const PAPICONS_DIR = path.join(ROOT_DIR, 'travail', 'userstyle', 'assets', 'papicons');
const V5_DOMAINS_FILE = path.join(V6_DIR, 'domains-v5.txt');

const OUT_USERCSS = path.join(ROOT_DIR, 'lecture', 'LMU-Redesign.user.css');
const OUT_STYLUS_JSON = path.join(ROOT_DIR, 'lecture', 'LMU-Redesign.json');
const OLD_USERCSS = path.join(ROOT_DIR, 'lecture', 'lmu-redesign.user.css');
const OLD_STYLUS_JSON = path.join(ROOT_DIR, 'lecture', 'lmu-redesign-stylus.json');

function indentBlock(cssText) {
  return cssText
    .trim()
    .split('\n')
    .map((line) => (line.trim() ? `  ${line}` : ''))
    .join('\n');
}

function dedentBlock(cssText) {
  const lines = cssText.replace(/^\n+|\n+$/g, '').split('\n');
  const indents = lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length);
  const minIndent = indents.length > 0 ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(minIndent)).join('\n').trim();
}

function wrapMozDoc(domains, cssText) {
  const header = domains.map((d) => `domain("${d}")`).join(', ');
  return `@-moz-document ${header} {\n${indentBlock(cssText)}\n}`;
}

function parseMozDocBlocks(cssText) {
  const sections = [];
  const marker = '@-moz-document';
  let pos = 0;

  while (true) {
    const start = cssText.indexOf(marker, pos);
    if (start === -1) break;

    const openBrace = cssText.indexOf('{', start);
    if (openBrace === -1) break;

    const headerStr = cssText.slice(start + marker.length, openBrace);
    const domains = Array.from(headerStr.matchAll(/domain\(\s*"([^"]+)"\s*\)/g), (m) => m[1]);

    let depth = 0;
    let endBrace = -1;
    for (let i = openBrace; i < cssText.length; i += 1) {
      if (cssText[i] === '{') depth += 1;
      else if (cssText[i] === '}') {
        depth -= 1;
        if (depth === 0) {
          endBrace = i;
          break;
        }
      }
    }
    if (endBrace === -1) {
      throw new Error(`Bloc @-moz-document non ferme pres de : ${headerStr.trim()}`);
    }

    const innerCode = dedentBlock(cssText.slice(openBrace + 1, endBrace));
    sections.push({ domains, code: innerCode });
    pos = endBrace + 1;
  }

  return sections;
}

function encodeSvgDataUri(svgRaw) {
  const cleaned = svgRaw
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/>\s+</g, '><')
    .replace(/\s+(?:width|height)="[^"]*"/gi, '')
    .replace(/"/g, "'")
    .trim();
  const encoded = cleaned
    .replace(/%/g, '%25')
    .replace(/#/g, '%23')
    .replace(/</g, '%3C')
    .replace(/>/g, '%3E');
  return `url("data:image/svg+xml,${encoded}")`;
}

function buildPapiconsVarsCss() {
  if (!fs.existsSync(PAPICONS_DIR)) return '';
  const files = fs.readdirSync(PAPICONS_DIR).filter((f) => f.endsWith('.svg')).sort();
  if (files.length === 0) return '';
  const decls = files.map((file) => {
    const stem = path.basename(file, '.svg');
    const svg = fs.readFileSync(path.join(PAPICONS_DIR, file), 'utf8');
    return `  --papicon-${stem}: ${encodeSvgDataUri(svg)};`;
  });
  return `/* Papicons (MIT — PapillonApp/Papicons) embarquees */\n:root {\n${decls.join('\n')}\n}`;
}

function readV6(fileName) {
  return fs.readFileSync(path.join(V6_DIR, fileName), 'utf8').trim();
}

function main() {
  const lintErrors = lintV6Files(V6_DIR);
  if (lintErrors.length > 0) {
    for (const err of lintErrors) console.error(err);
    console.error(`[FAIL] Build interrompu : ${lintErrors.length} erreur(s) lint-v6.`);
    process.exit(1);
  }
  console.log('[OK] lint-v6 : 0 erreur');

  const papiconsVarsCss = buildPapiconsVarsCss();
  const baseCss = [
    readV6('00-tokens.css'),
    papiconsVarsCss,
    readV6('00-base.css'),
    readV6('00-icons.css'),
    readV6('00-motion.css')
  ].filter(Boolean).join('\n\n');

  const siteFiles = fs.readdirSync(V6_DIR)
    .filter((f) => /^\d{2}-.*\.css$/.test(f) && !f.startsWith('00-'))
    .sort();

  const header = [
    '/* ==UserStyle==',
    '@name           LMU Redesign',
    '@namespace      https://univ-lemans.fr/',
    '@version        6.0.0',
    '@description    Refonte V6 paint-only aux couleurs de Le Mans Universite (orange #D4451B, bleu marine #282F63), clair/sombre auto, icônes Papicons MIT, mise en page d origine preservee.',
    '@author         LMU Redesign',
    '@license        MIT',
    '@preprocessor   default',
    '==/UserStyle== */',
    '',
    '/* Genere par travail/scripts/build-v6.mjs */',
    ''
  ].join('\n');

  const userCssSections = [
    header,
    wrapMozDoc(['univ-lemans.fr'], baseCss),
    ''
  ];

  const stylusSections = [
    { domains: ['univ-lemans.fr'], code: baseCss }
  ];

  for (const fileName of siteFiles) {
    const css = readV6(fileName);
    userCssSections.push(css, '');
    stylusSections.push(...parseMozDocBlocks(css));
  }

  const allDomains = new Set(stylusSections.flatMap((s) => s.domains));
  if (fs.existsSync(V5_DOMAINS_FILE)) {
    const v5Domains = fs.readFileSync(V5_DOMAINS_FILE, 'utf8')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const missing = v5Domains.filter((d) => !allDomains.has(d));
    if (missing.length > 0) {
      throw new Error(`Domaines V5 manquants dans V6 : ${missing.join(', ')}`);
    }
  }

  const lectureFiles = fs.existsSync(path.dirname(OUT_STYLUS_JSON))
    ? fs.readdirSync(path.dirname(OUT_STYLUS_JSON))
    : [];
  if (lectureFiles.includes(path.basename(OLD_STYLUS_JSON))) fs.unlinkSync(OLD_STYLUS_JSON);
  if (lectureFiles.includes(path.basename(OLD_USERCSS))) fs.unlinkSync(OLD_USERCSS);

  fs.mkdirSync(path.dirname(OUT_USERCSS), { recursive: true });
  fs.writeFileSync(OUT_USERCSS, userCssSections.join('\n'), 'utf8');

  const stylusPayload = [
    {
      enabled: true,
      name: 'LMU Redesign',
      sections: stylusSections
    }
  ];
  fs.writeFileSync(OUT_STYLUS_JSON, `${JSON.stringify(stylusPayload, null, 2)}\n`, 'utf8');

  // Verify generated JSON parses cleanly
  const parsed = JSON.parse(fs.readFileSync(OUT_STYLUS_JSON, 'utf8'));
  const jsonBytes = fs.statSync(OUT_STYLUS_JSON).size;
  const cssBytes = fs.statSync(OUT_USERCSS).size;

  console.log(`[OK] Genere : ${OUT_USERCSS} (${cssBytes} octets)`);
  console.log(`[OK] Genere : ${OUT_STYLUS_JSON} (${parsed[0].sections.length} sections, ${allDomains.size} domaines, ${jsonBytes} octets)`);
}

main();
