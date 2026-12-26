(() => {
  'use strict';

  const SAFE_ATTRS = [
    'id',
    'role',
    'type',
    'name',
    'aria-label',
    'aria-current',
    'aria-selected',
    'aria-expanded',
    'bgcolor',
    'width',
    'height',
    'colspan',
    'rowspan',
    'data-region',
    'data-ametys-zone',
    'data-ametys-zone-level',
    'data-glpi-theme',
    'data-glpi-theme-dark',
    'data-bs-toggle',
    'data-bs-target'
  ];

  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'PATH', 'DEFS', 'CLIPPATH', 'SYMBOL']);
  const LABEL_TAGS = new Set(['H1', 'H2', 'H3', 'H4', 'BUTTON', 'A', 'TH', 'LABEL', 'SUMMARY']);
  const SENSITIVE_CONTAINER_SELECTOR = [
    '#messagebody',
    '.message-part',
    '.message-htmlpart',
    '#messagelist tbody',
    'table.records-table tbody',
    'table.messagelist tbody',
    'input',
    'textarea',
    'select',
    '[contenteditable]',
    '.logininfo',
    '.user-info',
    '.usermenu',
    '.username',
    '#user-menu-toggle',
    '[data-region="usermenu"]',
    '#cas-user-account'
  ].join(', ');

  function sanitizeUrl(rawUrl, keepQueryKeys = true) {
    if (!rawUrl) return '';
    try {
      const parsed = new URL(rawUrl, window.location.href);
      const keys = keepQueryKeys ? Array.from(parsed.searchParams.keys()) : [];
      const suffix = keys.length > 0 ? `?keys=${keys.join(',')}` : '';
      return `${parsed.origin}${parsed.pathname}${suffix}`;
    } catch {
      return '';
    }
  }

  function sanitizeAssetPath(rawUrl) {
    if (!rawUrl) return '';
    if (rawUrl.startsWith('data:')) return '[data-uri]';
    try {
      const parsed = new URL(rawUrl, window.location.href);
      return `${parsed.origin}${parsed.pathname}`;
    } catch {
      return rawUrl.split('?')[0];
    }
  }

  function redactText(text) {
    return text
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\S+@\S+\.\S+/g, '[email]')
      .replace(/\b\d{4,}\b/g, '[num]');
  }

  function describeElement(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return '';
    let desc = el.tagName.toLowerCase();
    if (el.id) desc += `#${el.id}`;
    if (typeof el.className === 'string' && el.className.trim()) {
      const classes = el.className.trim().split(/\s+/).slice(0, 4);
      if (classes.length) desc += `.${classes.join('.')}`;
    }
    return desc;
  }

  function detectStackHints(doc) {
    const hints = [];
    const html = doc.documentElement;
    const body = doc.body;
    const generator = doc.querySelector('meta[name="generator"]')?.getAttribute('content') || '';

    if (/ametys/i.test(generator) || doc.querySelector('[data-ametys-zone]')) hints.push('Ametys CMS');
    if (doc.querySelector('#fm1[action*="login"], .mdc-text-field, [href*="cas7.css"]')) hints.push('Apereo CAS');
    if (doc.querySelector('#messagelist, #mailboxlist, #taskmenu, #rcmfd')) hints.push('Roundcube');
    if (doc.querySelector('#page-wrapper, #region-main, [data-region="myoverview"], [href*="lemansboost"]')) hints.push('Moodle');
    if (doc.querySelector('#body-login, #initial-state-container, [href*="/apps/theming/"]')) hints.push('Nextcloud');
    if (html?.hasAttribute('data-glpi-theme') || doc.querySelector('.glpi-logo')) hints.push('GLPI');
    if (doc.querySelector('.v-app, [id^="ROOT-"]')) hints.push('Vaadin');
    if (doc.querySelector('[class*="col-"], .navbar, .btn-primary')) hints.push('Bootstrap');
    if (doc.querySelector('.mdc-button, .mdc-text-field')) hints.push('Material Components');
    if (body?.classList?.contains('iframe') || doc.getElementById?.('messagebody')) hints.push('Frame Lecture Mail');

    return hints;
  }

  function extractRootCssVars(doc) {
    const vars = {};
    let count = 0;

    for (const sheet of doc.styleSheets) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      if (!rules) continue;

      for (const rule of rules) {
        if (rule.type !== CSSRule.STYLE_RULE) continue;
        if (!/:root|\bhtml\b|\bbody\b/.test(rule.selectorText || '')) continue;

        for (let i = 0; i < rule.style.length; i += 1) {
          const prop = rule.style[i];
          if (!prop.startsWith('--')) continue;
          if (!/(bg|color|surface|text|accent|primary|secondary|border|radius|font|cas|glpi|bs-|pico)/i.test(prop)) {
            continue;
          }
          vars[prop] = rule.style.getPropertyValue(prop).trim();
          count += 1;
          if (count >= 120) return vars;
        }
      }
    }
    return vars;
  }

  function collectStylesheets(doc) {
    const links = Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).map((link) => ({
      href: sanitizeAssetPath(link.getAttribute('href') || ''),
      media: link.getAttribute('media') || 'all',
      disabled: Boolean(link.disabled)
    }));

    const inlineStyleBlocks = doc.querySelectorAll('style').length;
    const inlineAttrNodes = doc.querySelectorAll('[style]');
    const inlinePropCounts = {};

    for (const node of inlineAttrNodes) {
      for (let i = 0; i < node.style.length; i += 1) {
        const prop = node.style[i];
        inlinePropCounts[prop] = (inlinePropCounts[prop] || 0) + 1;
      }
    }

    const topInlineProps = Object.entries(inlinePropCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([prop, occurrences]) => ({ prop, occurrences }));

    return {
      externalCount: links.length,
      externalLinks: links,
      inlineStyleTagCount: inlineStyleBlocks,
      inlineStyleAttrCount: inlineAttrNodes.length,
      topInlineProps,
      rootCssVariables: extractRootCssVars(doc)
    };
  }

  function collectComputedSamples(doc, win) {
    const selectors = [
      'html',
      'body',
      'header',
      'nav',
      'main',
      'aside',
      'footer',
      '#loginForm',
      '#fm1',
      '#layout',
      '#layout-sidebar',
      '#layout-list',
      '#messagelistcontainer',
      '#region-main',
      '.card',
      '.btn-primary',
      'a.ctaPrimary',
      'input[type="text"], input[type="password"]',
      'button[type="submit"]'
    ];

    const samples = {};
    for (const sel of selectors) {
      const el = doc.querySelector(sel);
      if (!el) continue;
      const cs = win.getComputedStyle(el);
      samples[sel] = {
        matched: describeElement(el),
        display: cs.display,
        position: cs.position,
        backgroundColor: cs.backgroundColor,
        color: cs.color,
        fontFamily: cs.fontFamily,
        fontSize: cs.fontSize,
        minHeight: cs.minHeight,
        height: cs.height,
        borderRadius: cs.borderRadius
      };
    }
    return samples;
  }

  function collectLayoutAudit(doc, win) {
    const viewportWidth = win.innerWidth;
    const scrollWidth = doc.documentElement.scrollWidth;
    const overflowing = [];

    if (scrollWidth > viewportWidth) {
      const candidates = doc.querySelectorAll('main, section, div, table, nav, header, footer, form');
      for (const el of candidates) {
        const rect = el.getBoundingClientRect();
        if (rect.right > viewportWidth + 2 && rect.width > 0) {
          overflowing.push({
            element: describeElement(el),
            width: Math.round(rect.width),
            overflowPx: Math.round(rect.right - viewportWidth)
          });
          if (overflowing.length >= 10) break;
        }
      }
    }

    const smallTargets = [];
    const interactive = doc.querySelectorAll(
      'a, button, input:not([type="hidden"]), select, [role="button"], [role="tab"]'
    );
    for (const el of interactive) {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (rect.height < 40 || rect.width < 40) {
        smallTargets.push({
          element: describeElement(el),
          width: Math.round(rect.width),
          height: Math.round(rect.height)
        });
        if (smallTargets.length >= 20) break;
      }
    }

    const tables = Array.from(doc.querySelectorAll('table'));
    const tableSummaries = tables.slice(0, 12).map((table) => ({
      element: describeElement(table),
      rows: table.rows.length,
      cols: table.rows[0]?.cells?.length || 0,
      hasThead: Boolean(table.tHead),
      hasBgcolor: table.hasAttribute('bgcolor') || Boolean(table.querySelector('[bgcolor]')),
      hasWidthAttr: table.hasAttribute('width')
    }));

    const media = Array.from(doc.querySelectorAll('img, svg')).slice(0, 25).map((node) => {
      const rect = node.getBoundingClientRect();
      const src = node.tagName === 'IMG' ? sanitizeAssetPath(node.getAttribute('src') || '') : '';
      const cls = typeof node.className === 'string' ? node.className : '';
      return {
        element: describeElement(node),
        assetPath: src,
        hasAlt: node.tagName === 'IMG' ? node.hasAttribute('alt') && node.getAttribute('alt') !== '' : true,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        whiteAssetHint: /blanc|white/i.test(`${src} ${cls}`)
      };
    });

    return {
      horizontalOverflow: {
        hasOverflow: scrollWidth > viewportWidth,
        overflowPx: Math.max(0, scrollWidth - viewportWidth),
        elements: overflowing
      },
      smallTouchTargetsCount: smallTargets.length,
      smallTouchTargetsSample: smallTargets,
      tableCount: tables.length,
      tablesSample: tableSummaries,
      imagesAndLogos: media
    };
  }

  function buildSkeleton(root, options) {
    const MAX_DEPTH = 9;
    const MAX_NODES = 550;
    let nodeCount = 0;

    function getSignature(el) {
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
      return `${el.tagName}${cls ? `.${cls}` : ''}`;
    }

    function walk(el, depth) {
      if (!el || el.nodeType !== Node.ELEMENT_NODE) return null;
      if (SKIP_TAGS.has(el.tagName)) return null;
      if (nodeCount >= MAX_NODES) return { truncated: true };

      nodeCount += 1;
      const entry = { tag: el.tagName.toLowerCase() };

      if (typeof el.className === 'string' && el.className.trim()) {
        entry.classes = el.className.trim().split(/\s+/).slice(0, 8);
      }

      const attrs = {};
      for (const attr of SAFE_ATTRS) {
        if (!el.hasAttribute(attr)) continue;
        if (attr === 'aria-label') {
          if (options.hideMenuLabels || el.closest(SENSITIVE_CONTAINER_SELECTOR)) {
            attrs[attr] = '[masqué]';
          } else {
            const label = redactText(el.getAttribute(attr) || '');
            attrs[attr] = label.length <= 60 ? label : '[masqué]';
          }
        } else {
          attrs[attr] = el.getAttribute(attr);
        }
      }
      if (Object.keys(attrs).length > 0) entry.attrs = attrs;

      if (el.hasAttribute('style') && el.style.length > 0) {
        entry.inlineStyleProps = Array.from(el.style).slice(0, 8);
      }

      if (el.hidden || el.style?.display === 'none') {
        entry.hidden = true;
      }

      // Extraction prudente des labels d'interface sans contenu privé
      const isSensitive = Boolean(el.closest(SENSITIVE_CONTAINER_SELECTOR));
      if (!isSensitive) {
        let directText = '';
        for (const child of el.childNodes) {
          if (child.nodeType === Node.TEXT_NODE) {
            directText += child.textContent;
          }
        }
        const cleaned = redactText(directText);
        if (cleaned) {
          const isUiLabel =
            LABEL_TAGS.has(el.tagName) ||
            el.matches('[role="tab"], [role="menuitem"], [role="button"]');
          if (!options.hideMenuLabels && isUiLabel && cleaned.length <= 45) {
            entry.label = cleaned;
          } else {
            entry.textLength = cleaned.length;
          }
        }
      }

      if (depth >= MAX_DEPTH || el.matches('#messagebody, .message-part, .message-htmlpart')) {
        if (el.children.length > 0) {
          entry.childCount = el.children.length;
        }
        return entry;
      }

      const children = [];
      const seenSignatures = new Map();

      for (const child of el.children) {
        if (SKIP_TAGS.has(child.tagName)) continue;
        const sig = getSignature(child);
        const seen = seenSignatures.get(sig) || 0;
        if (seen >= 2) {
          seenSignatures.set(sig, seen + 1);
          continue;
        }
        seenSignatures.set(sig, seen + 1);
        const walked = walk(child, depth + 1);
        if (walked) children.push(walked);
      }

      for (const [sig, count] of seenSignatures.entries()) {
        if (count > 2) {
          children.push({ collapsedSiblings: count - 2, signature: sig });
        }
      }

      if (children.length > 0) entry.children = children;
      return entry;
    }

    return walk(root, 0);
  }

  function inspectIframes(doc, options) {
    const frames = Array.from(doc.querySelectorAll('iframe')).slice(0, 8);
    return frames.map((frame) => {
      const rect = frame.getBoundingClientRect();
      const summary = {
        element: describeElement(frame),
        srcPath: sanitizeAssetPath(frame.getAttribute('src') || ''),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        sameOrigin: false
      };

      try {
        const fDoc = frame.contentDocument;
        const fWin = frame.contentWindow;
        if (fDoc && fDoc.body) {
          summary.sameOrigin = true;
          summary.stackHints = detectStackHints(fDoc);
          summary.computedSamples = collectComputedSamples(fDoc, fWin);
          summary.domSkeleton = buildSkeleton(fDoc.body, options);
        }
      } catch {
        summary.sameOrigin = false;
      }
      return summary;
    });
  }

  globalThis.__lmuScrapePage = function lmuScrapePage(rawOptions = {}) {
    const options = {
      hideMenuLabels: Boolean(rawOptions.hideMenuLabels)
    };

    const doc = document;
    const isDarkPref = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;

    return {
      schemaVersion: 1,
      privacyMode: options.hideMenuLabels ? 'strict-no-text' : 'ui-labels-only-redacted',
      meta: {
        capturedAt: new Date().toISOString(),
        hostname: window.location.hostname,
        url: sanitizeUrl(window.location.href, true),
        viewport: {
          width: window.innerWidth,
          height: window.innerHeight,
          devicePixelRatio: window.devicePixelRatio || 1,
          prefersColorScheme: isDarkPref ? 'dark' : 'light'
        },
        stackHints: detectStackHints(doc)
      },
      stylesheets: collectStylesheets(doc),
      layoutAudit: collectLayoutAudit(doc, window),
      computedSamples: collectComputedSamples(doc, window),
      iframes: inspectIframes(doc, options),
      domSkeleton: doc.body ? buildSkeleton(doc.body, options) : null
    };
  };
})();
