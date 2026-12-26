import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintV7Files } from './lint-v7.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const V7_DIR = path.join(ROOT_DIR, 'travail', 'userstyle', 'v7');
const PAPICONS_DIR = path.join(ROOT_DIR, 'travail', 'userstyle', 'assets', 'papicons');
const V5_DOMAINS_FILE = path.join(V7_DIR, 'domains-v5.txt');

const OUT_USERCSS = path.join(ROOT_DIR, 'lecture', 'LMU-Redesign.user.css');
const OUT_STYLUS_JSON = path.join(ROOT_DIR, 'lecture', 'LMU-Redesign.json');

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

function readV7(fileName) {
  return fs.readFileSync(path.join(V7_DIR, fileName), 'utf8').trim();
}

function main() {
  const lintErrors = lintV7Files(V7_DIR);
  if (lintErrors.length > 0) {
    for (const err of lintErrors) console.error(err);
    console.error(`[FAIL] Build interrompu : ${lintErrors.length} erreur(s) lint-v7.`);
    process.exit(1);
  }
  console.log('[OK] lint-v7 : 0 erreur');

  const papiconsVarsCss = buildPapiconsVarsCss();
  const baseCss = [
    readV7('00-tokens.css'),
    readV7('00-base.css'),
    papiconsVarsCss,
    readV7('00-icons.css'),
    readV7('00-motion.css'),
  ]
    .filter(Boolean)
    .join('\n\n');

  const moduleFiles = [
    '10-cas.css',
    '20-ametys.css',
    '30-moodle.css',
    '40-webmail.css',
    '50-vaadin.css',
    '60-ade.css',
    '70-cloud.css',
    '80-portails.css',
  ];

  const sections = [{ domains: ['univ-lemans.fr'], code: baseCss }];
  const wrappedBlocks = [wrapMozDoc(['univ-lemans.fr'], baseCss)];

  for (const modFile of moduleFiles) {
    const raw = readV7(modFile);
    const parsed = parseMozDocBlocks(raw);
    for (const sec of parsed) {
      sections.push(sec);
      wrappedBlocks.push(wrapMozDoc(sec.domains, sec.code));
    }
  }

  const coveredDomains = new Set();
  for (const sec of sections) {
    for (const d of sec.domains) coveredDomains.add(d);
  }

  if (fs.existsSync(V5_DOMAINS_FILE)) {
    const v5Domains = fs
      .readFileSync(V5_DOMAINS_FILE, 'utf8')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const missing = v5Domains.filter((d) => !coveredDomains.has(d));
    if (missing.length > 0) {
      console.error(`[FAIL] Domaines V5 manquants dans V7 : ${missing.join(', ')}`);
      process.exit(1);
    }
  }

  const usercssHeader = [
    '/* ==UserStyle==',
    '@name         LMU Redesign',
    '@namespace    https://ent.univ-lemans.fr/',
    '@version      7.0.0',
    '@description  Design system Surface-First pour Le Mans Universite (88 domaines, clair/sombre auto, 0 perte fonctionnelle)',
    '@author       LMU Redesign',
    '@license      CC-BY-NC-SA-4.0',
    '==/UserStyle== */',
  ].join('\n');

  const usercssFull = `${usercssHeader}\n\n${wrappedBlocks.join('\n\n')}\n`;
  fs.mkdirSync(path.dirname(OUT_USERCSS), { recursive: true });
  fs.writeFileSync(OUT_USERCSS, usercssFull, 'utf8');

  const stylusPayload = [
    {
      enabled: true,
      name: 'LMU Redesign',
      sections,
    },
  ];
  const jsonText = JSON.stringify(stylusPayload, null, 2);
  fs.writeFileSync(OUT_STYLUS_JSON, jsonText, 'utf8');

  const importantCount = (jsonText.match(/!important/g) || []).length;
  console.log(`[OK] Genere : ${OUT_USERCSS} (${Buffer.byteLength(usercssFull)} octets)`);
  console.log(
    `[OK] Genere : ${OUT_STYLUS_JSON} (${sections.length} sections, ${coveredDomains.size} domaines, ${Buffer.byteLength(jsonText)} octets, ${importantCount} !important)`
  );
}

main();
