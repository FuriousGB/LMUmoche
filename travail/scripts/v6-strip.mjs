import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const V5_DIR = path.join(ROOT_DIR, 'travail', 'userstyle', 'src');
const DRAFTS_DIR = path.join(ROOT_DIR, 'travail', 'userstyle', 'v6', 'drafts');
const NODE_MODULES = path.join(ROOT_DIR, 'travail', '.tools', 'node_modules');

const require = createRequire(import.meta.url);
const csstree = require(path.join(NODE_MODULES, 'css-tree'));

const ALLOWED = new Set([
  'color', 'background', 'background-color', 'background-image',
  'border-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'border-radius', 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
  'box-shadow', 'outline', 'outline-color', 'outline-style', 'outline-width', 'outline-offset',
  'text-decoration', 'text-decoration-color', 'text-decoration-line', 'text-underline-offset', 'text-shadow',
  'filter', 'opacity', 'fill', 'stroke', 'caret-color', 'accent-color', 'color-scheme', 'scrollbar-color', 'cursor'
]);

const BORDER_SHORTHANDS = new Set(['border', 'border-top', 'border-right', 'border-bottom', 'border-left']);
const FORBIDDEN_CUSTOM_RE = /(width|size|spacing|padding|margin|height|gap|font|line|clickable|header-height|navigation-width)/i;
const FILTER_SELECTOR_RE = /(?:^|[\s>+~,(])(img|svg|picture)(?=[\s.:#[>+~,)]|$)|\.event/i;
const ADE_PANEL_RE = /\.x-(?:border-)?panel\b/i;
const ADE_COLOR_ONLY = new Set(['color', 'background', 'background-color', 'border-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color']);

function hasTopLevelComma(str) {
  let depth = 0;
  for (let i = 0; i < str.length; i += 1) {
    if (str[i] === '(') depth += 1;
    else if (str[i] === ')') depth = Math.max(0, depth - 1);
    else if (str[i] === ',' && depth === 0) return true;
  }
  return false;
}

function extractColorFromBorderValue(valStr) {
  const m = valStr.match(/(var\([^)]+\)|rgba?\([^)]+\)|hsla?\([^)]+\)|#[0-9a-fA-F]{3,8}|\btransparent\b|\bcurrentColor\b)/i);
  return m ? m[1] : null;
}

function cleanBlock(block, parentRuleSel, isIcons = false) {
  const out = [];
  for (const child of block.children) {
    if (child.type === 'Atrule') {
      const name = child.name.toLowerCase();
      if (name === 'import' || name.endsWith('keyframes')) continue;
      if (child.block) {
        cleanBlock(child.block, null, isIcons);
        if (!child.block.children.isEmpty) out.push(child);
      }
      continue;
    }
    if (child.type === 'Rule') {
      const sel = child.prelude ? csstree.generate(child.prelude) : '';
      if (/::before/i.test(sel) && !isIcons) {
        // Check if it only styled color or icon glyph; drop layout before-rules
      }
      cleanBlock(child.block, sel, isIcons);
      if (!child.block.children.isEmpty) out.push(child);
      continue;
    }
    if (child.type === 'Declaration') {
      const prop = child.property.toLowerCase();
      const val = csstree.generate(child.value);
      const sel = parentRuleSel || '';
      const imp = child.important;

      if (prop.startsWith('--')) {
        if (!/^--(md|lmu|papicon)-/.test(prop) && FORBIDDEN_CUSTOM_RE.test(prop)) continue;
        out.push(child);
        continue;
      }

      if (BORDER_SHORTHANDS.has(prop)) {
        const col = extractColorFromBorderValue(val);
        if (col && !ADE_PANEL_RE.test(sel)) {
          const newProp = prop === 'border' ? 'border-color' : `${prop}-color`;
          out.push(csstree.parse(`${newProp}: ${col}${imp ? ' !important' : ''}`, { context: 'declaration' }));
        }
        continue;
      }

      if (!ALLOWED.has(prop)) continue;
      if (ADE_PANEL_RE.test(sel) && !ADE_COLOR_ONLY.has(prop)) continue;
      if (prop === 'box-shadow' && val !== 'none' && hasTopLevelComma(val)) continue;
      if (prop === 'text-shadow' && val.replace(/!important/i, '').trim() !== 'none') continue;
      if (prop === 'filter' && !FILTER_SELECTOR_RE.test(sel)) continue;
      if (prop === 'background-image') {
        const clean = val.replace(/!important/i, '').trim();
        if (clean !== 'none' && !clean.startsWith('linear-gradient') && !clean.startsWith('url("data:') && !clean.startsWith("url('data:")) continue;
      }

      out.push(child);
    }
  }
  block.children.fromArray(out);
}

fs.mkdirSync(DRAFTS_DIR, { recursive: true });
for (const f of fs.readdirSync(V5_DIR).filter((x) => x.endsWith('.css')).sort()) {
  if (['00-tokens.css', '00-motion.css', '00-papicons.css'].includes(f)) continue;
  const ast = csstree.parse(fs.readFileSync(path.join(V5_DIR, f), 'utf8'));
  cleanBlock(ast, null, false);
  fs.writeFileSync(path.join(DRAFTS_DIR, f), csstree.generate(ast) + '\n', 'utf8');
}
console.log('[OK] Wrote stripped drafts into', DRAFTS_DIR);
