import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const V6_DIR = path.join(ROOT_DIR, 'travail', 'userstyle', 'v6');
const NODE_MODULES = path.join(ROOT_DIR, 'travail', '.tools', 'node_modules');

const require = createRequire(import.meta.url);
const csstree = require(path.join(NODE_MODULES, 'css-tree'));

const ALLOWED_PROPS = new Set([
  'color',
  'background',
  'background-color',
  'background-image',
  'border-color',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'border-block-color',
  'border-block-start-color',
  'border-block-end-color',
  'border-inline-color',
  'border-inline-start-color',
  'border-inline-end-color',
  'border-radius',
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-right-radius',
  'border-bottom-left-radius',
  'border-start-start-radius',
  'border-start-end-radius',
  'border-end-start-radius',
  'border-end-end-radius',
  'box-shadow',
  'outline',
  'outline-color',
  'outline-style',
  'outline-width',
  'outline-offset',
  'text-decoration',
  'text-decoration-color',
  'text-decoration-line',
  'text-underline-offset',
  'text-shadow',
  'filter',
  'opacity',
  'fill',
  'stroke',
  'caret-color',
  'accent-color',
  'color-scheme',
  'scrollbar-color',
  'cursor',
  'transition',
  'transition-property',
  'transition-duration',
  'transition-timing-function',
  'animation',
  'animation-name',
  'animation-duration',
  'animation-timing-function',
  'animation-delay',
  'animation-iteration-count',
  'animation-direction',
  'animation-fill-mode',
  'animation-play-state'
]);

const ICONS_ONLY_PROPS = new Set([
  '-webkit-text-fill-color',
  'mask',
  'mask-image',
  'mask-size',
  'mask-repeat',
  'mask-position',
  'mask-mode',
  '-webkit-mask',
  '-webkit-mask-image',
  '-webkit-mask-size',
  '-webkit-mask-repeat',
  '-webkit-mask-position'
]);

const TRANSITION_PROPS_ALLOWED = new Set([
  'background-color',
  'color',
  'border-color',
  'box-shadow',
  'opacity',
  'outline-color',
  'border-radius',
  'none'
]);

const FORBIDDEN_CUSTOM_RE = /(width|size|spacing|padding|margin|height|gap|font|line|clickable|header-height|navigation-width)/i;
const FILTER_SELECTOR_RE = /(?:^|[\s>+~,(])(img|svg|picture)(?=[\s.:#[>+~,)]|$)|\.event/i;
const ADE_PANEL_RE = /\.x-(?:border-)?panel\b/i;
const ADE_COLOR_ONLY = new Set([
  'color',
  'background',
  'background-color',
  'border-color',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color'
]);

function splitTopLevelCommas(str) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      parts.push(str.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(str.slice(start).trim());
  return parts.filter(Boolean);
}

function hasTopLevelComma(str) {
  let depth = 0;
  for (let i = 0; i < str.length; i += 1) {
    if (str[i] === '(') depth += 1;
    else if (str[i] === ')') depth = Math.max(0, depth - 1);
    else if (str[i] === ',' && depth === 0) return true;
  }
  return false;
}

function checkSelectorHasUniversal(selText) {
  return splitTopLevelCommas(selText).some((part) => /^\*(?:::(?:before|after))?$/.test(part.trim()));
}

function splitTransitionPropsFromShorthand(val) {
  const items = splitTopLevelCommas(val.replace(/!important/gi, '').trim());
  const names = [];
  for (const item of items) {
    const first = item.split(/\s+/)[0];
    if (first && !/^\d/.test(first) && !first.startsWith('cubic-bezier') && !first.startsWith('var(')) {
      names.push(first.toLowerCase());
    }
  }
  return names;
}

export function lintV6Files(targetDir = V6_DIR) {
  const files = fs.readdirSync(targetDir).filter((f) => f.endsWith('.css')).sort();
  const errors = [];

  for (const fileName of files) {
    const filePath = path.join(targetDir, fileName);
    const cssText = fs.readFileSync(filePath, 'utf8');
    let ast;
    try {
      ast = csstree.parse(cssText, { positions: true });
    } catch (err) {
      errors.push(`${fileName}:0: [parse] ${err.message}`);
      continue;
    }

    csstree.walk(ast, {
      enter(node) {
        if (node.type === 'Atrule' && node.name.toLowerCase() === 'import') {
          const line = node.loc?.start?.line ?? 0;
          errors.push(`${fileName}:${line}:@import: @import forbidden`);
        }

        if (node.type !== 'Declaration') return;

        const prop = node.property.toLowerCase();
        const line = node.loc?.start?.line ?? 0;
        const val = csstree.generate(node.value);
        const sel = this.rule && this.rule.prelude ? csstree.generate(this.rule.prelude) : '(root)';
        const atName = this.atrule ? this.atrule.name.toLowerCase() : '';

        if (/url\(\s*['"]?https?:/i.test(val)) {
          errors.push(`${fileName}:${line}:${sel}:${prop} external http URL forbidden`);
          return;
        }

        if (atName.endsWith('keyframes')) {
          if (prop !== 'opacity') {
            errors.push(`${fileName}:${line}:${sel}:${prop} @keyframes may only animate opacity`);
          }
          return;
        }

        if (prop.startsWith('--')) {
          if (!/^--(md|lmu|papicon)-/.test(prop) && FORBIDDEN_CUSTOM_RE.test(prop)) {
            errors.push(`${fileName}:${line}:${sel}:${prop} forbidden foreign layout custom property`);
          }
          return;
        }

        const isIconsFile = fileName === '00-icons.css';
        const allowed = ALLOWED_PROPS.has(prop) || (isIconsFile && ICONS_ONLY_PROPS.has(prop));
        if (!allowed) {
          errors.push(`${fileName}:${line}:${sel}:${prop} property not in V6 whitelist`);
          return;
        }

        if (prop === 'box-shadow' && val !== 'none' && hasTopLevelComma(val)) {
          errors.push(`${fileName}:${line}:${sel}:${prop} multi-layer box-shadow forbidden`);
        }

        if (prop === 'text-shadow' && val.replace(/!important/i, '').trim() !== 'none') {
          errors.push(`${fileName}:${line}:${sel}:${prop} text-shadow must be none`);
        }

        if (prop === 'filter' && !FILTER_SELECTOR_RE.test(sel)) {
          errors.push(`${fileName}:${line}:${sel}:${prop} filter allowed only on img/svg/picture/.event*`);
        }

        if (prop === 'background-image') {
          const clean = val.replace(/!important/i, '').trim();
          const okBg =
            clean === 'none' ||
            /^(?:linear|radial|conic|repeating-linear|repeating-radial)-gradient\(/i.test(clean) ||
            /^url\(\s*['"]?data:/i.test(clean);
          if (!okBg) {
            errors.push(`${fileName}:${line}:${sel}:${prop} invalid background-image value (${clean})`);
          }
        }

        if (prop === 'transition-property') {
          for (const tp of splitTopLevelCommas(val.replace(/!important/i, ''))) {
            if (!TRANSITION_PROPS_ALLOWED.has(tp.toLowerCase())) {
              errors.push(`${fileName}:${line}:${sel}:${prop} disallowed transition-property "${tp}"`);
            }
          }
        }

        if (prop === 'transition') {
          for (const tp of splitTransitionPropsFromShorthand(val)) {
            if (!TRANSITION_PROPS_ALLOWED.has(tp)) {
              errors.push(`${fileName}:${line}:${sel}:${prop} disallowed transition target "${tp}"`);
            }
          }
        }

        if ((prop.startsWith('transition') || prop.startsWith('animation')) && checkSelectorHasUniversal(sel)) {
          errors.push(`${fileName}:${line}:${sel}:${prop} transition/animation on universal selector * forbidden`);
        }

        if (ADE_PANEL_RE.test(sel) && !ADE_COLOR_ONLY.has(prop)) {
          errors.push(`${fileName}:${line}:${sel}:${prop} .x-panel/.x-border-panel only allows color properties`);
        }
      }
    });
  }

  return errors;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const errs = lintV6Files();
  if (errs.length > 0) {
    for (const e of errs) console.error(e);
    console.error(`[FAIL] ${errs.length} V6 lint error(s)`);
    process.exit(1);
  }
  console.log('[OK] lint-v6: 0 errors across travail/userstyle/v6/*.css');
}
