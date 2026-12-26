import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const NODE_MODULES = path.join(ROOT_DIR, 'travail', '.tools', 'node_modules');
const RADIX_DIR = path.join(NODE_MODULES, '@radix-ui', 'colors');
const OPEN_PROPS_DIR = path.join(NODE_MODULES, 'open-props');
const VENDOR_DIR = path.join(ROOT_DIR, 'travail', 'lmu-redesign', 'src', 'vendor');

const RADIX_SCALES = ['slate', 'blue', 'red', 'green', 'amber'];
const OPEN_PROPS_FILES = ['easings.min.css', 'shadows.min.css', 'borders.min.css'];

function readPkgMeta(pkgName) {
  const pkgPath = path.join(NODE_MODULES, pkgName, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  return { name: pkg.name, version: pkg.version, license: pkg.license || 'MIT' };
}

function normalizeRadixLight(cssText) {
  return cssText.replaceAll(':root, .light, .light-theme', ':root').trim();
}

function normalizeRadixDark(cssText) {
  const replaced = cssText.replaceAll('.dark, .dark-theme', ':root').trim();
  const indented = replaced
    .split('\n')
    .map((line) => (line.trim() ? `  ${line}` : ''))
    .join('\n');
  return `@media (prefers-color-scheme: dark) {\n${indented}\n}`;
}

function main() {
  const radixMeta = readPkgMeta('@radix-ui/colors');
  const openPropsMeta = readPkgMeta('open-props');

  const chunks = [
    `/* Généré automatiquement par travail/scripts/vendor-design-tokens.mjs`,
    ` * Sources : ${radixMeta.name}@${radixMeta.version} (${radixMeta.license}), ${openPropsMeta.name}@${openPropsMeta.version} (${openPropsMeta.license})`,
    ` */`,
    ''
  ];

  chunks.push('/* === Open Props : courbes, ombres et rayons === */');
  for (const file of OPEN_PROPS_FILES) {
    const content = fs.readFileSync(path.join(OPEN_PROPS_DIR, file), 'utf8').trim();
    chunks.push(`/* ${file} */`);
    chunks.push(content);
    chunks.push('');
  }

  chunks.push('/* === Radix Colors : mode clair === */');
  for (const scale of RADIX_SCALES) {
    const content = fs.readFileSync(path.join(RADIX_DIR, `${scale}.css`), 'utf8');
    chunks.push(normalizeRadixLight(content));
    chunks.push('');
  }

  chunks.push('/* === Radix Colors : mode sombre === */');
  for (const scale of RADIX_SCALES) {
    const content = fs.readFileSync(path.join(RADIX_DIR, `${scale}-dark.css`), 'utf8');
    chunks.push(normalizeRadixDark(content));
    chunks.push('');
  }

  fs.mkdirSync(VENDOR_DIR, { recursive: true });
  const outCss = path.join(VENDOR_DIR, 'design-primitives.css');
  fs.writeFileSync(outCss, `${chunks.join('\n').trim()}\n`, 'utf8');

  const licenses = [
    'Third-Party Open Source Attributions',
    '====================================',
    '',
    `1. ${radixMeta.name} v${radixMeta.version} (${radixMeta.license})`,
    '   https://github.com/radix-ui/colors',
    '',
    `2. ${openPropsMeta.name} v${openPropsMeta.version} (${openPropsMeta.license})`,
    '   https://github.com/argyleink/open-props',
    ''
  ].join('\n');
  const outLicenses = path.join(VENDOR_DIR, 'LICENSES.txt');
  fs.writeFileSync(outLicenses, licenses, 'utf8');

  console.log(`[OK] Généré : ${outCss}`);
  console.log(`[OK] Généré : ${outLicenses}`);
}

main();
