import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const NODE_MODULES = path.join(ROOT_DIR, 'travail', '.tools', 'node_modules');
const RADIX_DIR = path.join(NODE_MODULES, '@radix-ui', 'colors');
const SRC_DIR = path.join(ROOT_DIR, 'travail', 'userstyle', 'src');
const PAPICONS_DIR = path.join(ROOT_DIR, 'travail', 'userstyle', 'assets', 'papicons');
const OUT_USERCSS = path.join(ROOT_DIR, 'lecture', 'lmu-redesign.user.css');
const OUT_STYLUS_JSON = path.join(ROOT_DIR, 'lecture', 'lmu-redesign-stylus.json');

const RADIX_SCALES = ['slate', 'blue', 'red', 'green', 'amber'];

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
  return `/* Papicons (MIT — PapillonApp/Papicons) embarquées */\n:root {\n${decls.join('\n')}\n}`;
}

function readRadixHexOnly(filePath, selectorToReplace, wrapDark) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const firstBlock = raw.split('@supports')[0].trim();
  const normalized = firstBlock.replaceAll(selectorToReplace, ':root');
  if (!wrapDark) return normalized;
  const indented = normalized
    .split('\n')
    .map((line) => (line.trim() ? `  ${line}` : ''))
    .join('\n');
  return `@media (prefers-color-scheme: dark) {\n${indented}\n}`;
}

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
      throw new Error(`Bloc @-moz-document non fermé près de : ${headerStr.trim()}`);
    }

    const innerCode = dedentBlock(cssText.slice(openBrace + 1, endBrace));
    sections.push({ domains, code: innerCode });
    pos = endBrace + 1;
  }

  return sections;
}

function readSrc(fileName) {
  return fs.readFileSync(path.join(SRC_DIR, fileName), 'utf8').trim();
}

function main() {
  const radixPkg = JSON.parse(fs.readFileSync(path.join(RADIX_DIR, 'package.json'), 'utf8'));

  const radixChunks = [];
  for (const scale of RADIX_SCALES) {
    radixChunks.push(readRadixHexOnly(path.join(RADIX_DIR, `${scale}.css`), ':root, .light, .light-theme', false));
  }
  for (const scale of RADIX_SCALES) {
    radixChunks.push(readRadixHexOnly(path.join(RADIX_DIR, `${scale}-dark.css`), '.dark, .dark-theme', true));
  }

  const papiconsVarsCss = buildPapiconsVarsCss();

  const baseCss = [
    radixChunks.join('\n\n'),
    readSrc('00-tokens.css'),
    papiconsVarsCss,
    readSrc('00-universal.css'),
    readSrc('00-papicons.css'),
    readSrc('00-motion.css')
  ].filter(Boolean).join('\n\n');

  const casCss = readSrc('01-cas.css');
  const entPublicCss = readSrc('02-ent-public.css');
  const entDashboardCss = readSrc('02-ent-dashboard.css');
  const moodleCss = readSrc('03-moodle.css');
  const webmailCss = readSrc('04-webmail.css');
  const vaadinCss = readSrc('05-vaadin-apps.css');
  const othersCss = readSrc('06-autres-services.css');
  const adeCss = readSrc('07-ade-planning.css');
  const cloudCss = readSrc('08-cloud-nextcloud.css');
  const extendedCss = readSrc('09-portails-etendus.css');

  const header = [
    '/* ==UserStyle==',
    '@name           LMU Redesign V5 — Material 3 Expressive & Papicons (Le Mans Université)',
    '@namespace      https://univ-lemans.fr/',
    '@version        5.0.0',
    '@description    Refonte V5 Material 3 Expressive + icônes Papicons MIT : clair/sombre auto, shape morphing GPU, Cloud perso (UMBox/Nextcloud), Wiki, Forges GitLab, ePortfolio, GURU, ADE, Webmail, ENT.',
    '@author         LMU Redesign',
    '@license        MIT',
    '@preprocessor   default',
    '==/UserStyle== */',
    '',
    `/* Généré par travail/scripts/build-usercss.mjs (${radixPkg.name}@${radixPkg.version}) */`,
    ''
  ].join('\n');

  const userCssSections = [
    header,
    wrapMozDoc(['univ-lemans.fr'], baseCss),
    '',
    wrapMozDoc(['cas.univ-lemans.fr'], casCss),
    '',
    wrapMozDoc(['ent.univ-lemans.fr'], entPublicCss),
    '',
    wrapMozDoc(['mon-ent-etudiant.univ-lemans.fr', 'intranet.univ-lemans.fr'], entDashboardCss),
    '',
    wrapMozDoc(['umtice.univ-lemans.fr', 'ead.univ-lemans.fr', 'coursumtice.univ-lemans.fr'], moodleCss),
    '',
    wrapMozDoc(['webmail.univ-lemans.fr'], webmailCss),
    '',
    vaadinCss,
    '',
    othersCss,
    '',
    adeCss,
    '',
    cloudCss,
    '',
    extendedCss,
    ''
  ];

  fs.mkdirSync(path.dirname(OUT_USERCSS), { recursive: true });
  fs.writeFileSync(OUT_USERCSS, userCssSections.join('\n'), 'utf8');

  const stylusSections = [
    { domains: ['univ-lemans.fr'], code: baseCss },
    { domains: ['cas.univ-lemans.fr'], code: casCss },
    { domains: ['ent.univ-lemans.fr'], code: entPublicCss },
    { domains: ['mon-ent-etudiant.univ-lemans.fr', 'intranet.univ-lemans.fr'], code: entDashboardCss },
    { domains: ['umtice.univ-lemans.fr', 'ead.univ-lemans.fr', 'coursumtice.univ-lemans.fr'], code: moodleCss },
    { domains: ['webmail.univ-lemans.fr'], code: webmailCss },
    ...parseMozDocBlocks(vaadinCss),
    ...parseMozDocBlocks(othersCss),
    ...parseMozDocBlocks(adeCss),
    ...parseMozDocBlocks(cloudCss),
    ...parseMozDocBlocks(extendedCss)
  ];

  const stylusPayload = [
    {
      enabled: true,
      name: 'LMU Redesign V5 (Material 3 Expressive & Papicons — Le Mans Université)',
      sections: stylusSections
    }
  ];

  fs.writeFileSync(OUT_STYLUS_JSON, `${JSON.stringify(stylusPayload, null, 2)}\n`, 'utf8');

  console.log(`[OK] Généré : ${OUT_USERCSS} (${fs.statSync(OUT_USERCSS).size} octets)`);
  console.log(
    `[OK] Généré : ${OUT_STYLUS_JSON} (${stylusSections.length} sections, ${fs.statSync(OUT_STYLUS_JSON).size} octets)`
  );
}

main();
