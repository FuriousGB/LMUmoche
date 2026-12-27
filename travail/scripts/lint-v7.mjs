import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const require = createRequire(import.meta.url);
const csstree = require(path.join(ROOT_DIR, 'travail', '.tools', 'node_modules', 'css-tree'));

const FORBIDDEN_ADE_EVENT_PROPS = new Set(['top', 'left', 'width', 'height', 'position']);

function hexToRgb(h) {
  let clean = h.replace('#', '');
  if (clean.length === 3) clean = clean.split('').map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16));
}

function relLum([r, g, b]) {
  const f = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrastRatio(h1, h2) {
  let l1 = relLum(hexToRgb(h1));
  let l2 = relLum(hexToRgb(h2));
  if (l1 < l2) [l1, l2] = [l2, l1];
  return (l1 + 0.05) / (l2 + 0.05);
}

function checkTokenContrast(tokensCss) {
  const errors = [];
  const rootMatch = tokensCss.match(/:root\s*\{([\s\S]*?)\}/);
  const darkMatch = tokensCss.match(/prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([\s\S]*?)\}/);
  if (!rootMatch || !darkMatch) return ['[tokens] Blocs :root clair ou sombre introuvables'];

  const parseVars = (block) => Object.fromEntries(
    Array.from(block.matchAll(/(--[a-zA-Z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g), (m) => [m[1], m[2]])
  );
  const light = parseVars(rootMatch[1]);
  const dark = { ...light, ...parseVars(darkMatch[1]) };

  const textPairs = [
    ['--lmu-text', '--lmu-bg', 4.5],
    ['--lmu-text', '--lmu-surface', 4.5],
    ['--lmu-text-muted', '--lmu-bg', 4.5],
    ['--lmu-text-muted', '--lmu-surface', 4.5],
    ['--lmu-on-primary', '--lmu-primary', 4.5],
    ['--lmu-on-primary-soft', '--lmu-primary-soft', 4.5],
    ['--lmu-link', '--lmu-bg', 4.5],
    ['--lmu-link', '--lmu-surface', 4.5],
    ['--lmu-nav-fg', '--lmu-nav-bg', 4.5],
    ['--lmu-nav-muted', '--lmu-nav-bg', 4.5],
    ['--md-sys-color-on-warning-container', '--md-sys-color-warning-container', 4.5],
    ['--lmu-border-strong', '--lmu-surface', 3.0],
  ];

  for (const [mode, tok] of [['light', light], ['dark', dark]]) {
    for (const [fg, bg, minRatio] of textPairs) {
      if (!tok[fg] || !tok[bg]) continue;
      const ratio = contrastRatio(tok[fg], tok[bg]);
      if (ratio < minRatio) {
        errors.push(`[tokens:${mode}] Contraste ${fg} (${tok[fg]}) sur ${bg} (${tok[bg]}) = ${ratio.toFixed(2)} < ${minRatio}`);
      }
    }
  }
  return errors;
}

export function lintV7Files(v7Dir) {
  const errors = [];
  const files = fs.readdirSync(v7Dir).filter((f) => f.endsWith('.css')).sort();
  const seenDomains = new Map();

  for (const file of files) {
    const filePath = path.join(v7Dir, file);
    const content = fs.readFileSync(filePath, 'utf8');

    if (file === '00-tokens.css') {
      errors.push(...checkTokenContrast(content));
    }

    let ast;
    try {
      ast = csstree.parse(content, {
        filename: file,
        positions: true,
        onParseError(err) {
          errors.push(`${file}:${err.line}:${err.column}: Erreur syntaxe CSS: ${err.message}`);
        },
      });
    } catch (err) {
      errors.push(`${file}: Exception parse: ${err.message}`);
      continue;
    }

    if (/backdrop-filter\s*:/i.test(content)) errors.push(`${file}: backdrop-filter interdit`);
    if (/@import\b/i.test(content)) errors.push(`${file}: @import interdit`);
    if (/url\(["']?\s*https?:\/\//i.test(content)) errors.push(`${file}: URL http(s) externe interdite`);
    if (/\[style\*=["']background/i.test(content)) errors.push(`${file}: selecteur [style*="background"] interdit`);
    if (/:nth-child\(\s*3n/i.test(content)) errors.push(`${file}: coloration :nth-child(3n) interdite`);
    if (/box-shadow\s*:\s*inset\s+3px\s+0\s+0/i.test(content)) errors.push(`${file}: box-shadow inset 3px interdit (croissant sur pilule)`);

    // Verification domaines uniques hors socle global
    for (const m of content.matchAll(/@-moz-document\s+([^{]+)\{/g)) {
      const doms = Array.from(m[1].matchAll(/domain\(\s*"([^"]+)"\s*\)/g), (d) => d[1]);
      for (const dom of doms) {
        if (dom === 'univ-lemans.fr' && file !== '00-base.css') {
          errors.push(`${file}: domain("univ-lemans.fr") global interdit hors socle (doublon)`);
        } else if (seenDomains.has(dom) && seenDomains.get(dom) !== file) {
          errors.push(`${file}: doublon de domaine "${dom}" (deja dans ${seenDomains.get(dom)})`);
        } else {
          seenDomains.set(dom, file);
        }
      }
    }

    csstree.walk(ast, {
      visit: 'Rule',
      enter(node) {
        if (node.prelude && node.prelude.type === 'SelectorList') {
          const selText = csstree.generate(node.prelude);
          const inPrint = this.atrule && this.atrule.name === 'media' && /print/i.test(csstree.generate(this.atrule.prelude || {}));
          const inHover = this.atrule && this.atrule.name === 'media' && /hover\s*:\s*hover/i.test(csstree.generate(this.atrule.prelude || {}));

          csstree.walk(node.block, {
            visit: 'Declaration',
            enter(decl) {
              const prop = decl.property.toLowerCase();
              const val = csstree.generate(decl.value);
              const line = decl.loc ? decl.loc.start.line : '?';

              if (file === '60-ade.css' && /\.event/.test(selText) && FORBIDDEN_ADE_EVENT_PROPS.has(prop)) {
                errors.push(`${file}:${line}: Propriete interdite "${prop}" sur "${selText}"`);
              }
              if (inHover && prop === 'border-radius') {
                errors.push(`${file}:${line}: Morphing border-radius au survol interdit ("${selText}")`);
              }
              if (!inPrint && prop === 'display' && /^none$/i.test(val.trim())) {
                errors.push(`${file}:${line}: "display: none" interdit hors @media print ("${selText}")`);
              }
              if (file === '00-icons.css') {
                if (/\.fa-eye\b/.test(selText) && !selText.includes('eye-slash') && val.includes('--papicon-password')) {
                  errors.push(`${file}:${line}: .fa-eye ne doit pas utiliser --papicon-password`);
                }
                if (/\.(?:refresh|checkmail)\b/.test(selText) && val.includes('--papicon-sparkles')) {
                  errors.push(`${file}:${line}: .refresh/.checkmail ne doit pas utiliser --papicon-sparkles`);
                }
              }
            },
          });
        }
      },
    });
  }

  return errors;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  const v7Dir = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'userstyle', 'v7');
  const errs = lintV7Files(v7Dir);
  if (errs.length > 0) {
    errs.forEach((e) => console.error(e));
    process.exit(1);
  }
  console.log('[OK] lint-v7 : 0 erreur');
}
