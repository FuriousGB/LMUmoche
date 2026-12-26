(() => {
  'use strict';

  const DEFAULT_TIMEOUT_MS = 8000;
  const SKIP_SELECTOR = 'a, button, input, select, textarea, label, img, svg, .alert, .badge, .logo, [role="button"], [role="link"], [role="alert"], [role="status"]';

  function sanitizeInlineStyles(container, options = {}) {
    if (!container) return;

    const styledNodes = container.querySelectorAll('[style*="background"], [style*="color"], [bgcolor], font[color]');
    for (const node of styledNodes) {
      if (node.matches(SKIP_SELECTOR)) continue;
      if (node.closest('#messagebody, .message-part, .message-htmlpart, .alert, .logo')) continue;

      if (node.hasAttribute('bgcolor')) {
        node.removeAttribute('bgcolor');
      }

      if (node.tagName === 'FONT' && node.hasAttribute('color')) {
        node.removeAttribute('color');
        node.setAttribute('data-lmu-clean-inline', 'true');
        continue;
      }

      if (options.cleanIcons && node.tagName === 'I' && node.style.color) {
        node.setAttribute('data-lmu-clean-inline', 'true');
        continue;
      }

      if (node.style.backgroundColor || node.style.color) {
        node.setAttribute('data-lmu-clean-inline', 'true');
      }
    }
  }

  function observeUntilSettled({ rootSelector, targetSelector, onMatch, timeoutMs = DEFAULT_TIMEOUT_MS }) {
    const root = document.querySelector(rootSelector);
    if (!root) return;

    if (root.querySelector(targetSelector)) {
      onMatch(root);
      return;
    }

    let timeoutId = 0;

    const observer = new MutationObserver(() => {
      if (!root.querySelector(targetSelector)) return;
      observer.disconnect();
      window.clearTimeout(timeoutId);
      onMatch(root);
    });

    // Limite la durée d'observation pour éviter toute consommation batterie persistante
    timeoutId = window.setTimeout(() => {
      observer.disconnect();
    }, timeoutMs);

    observer.observe(root, { childList: true, subtree: true });
  }

  const PORTAL_HANDLERS = {
    'ent.univ-lemans.fr': () => {
      observeUntilSettled({
        rootSelector: 'main[role="main"]',
        targetSelector: '.ametys-cms-content, [data-ametys-zone]',
        onMatch: (root) => sanitizeInlineStyles(root)
      });
    },
    'mon-ent-etudiant.univ-lemans.fr': () => {
      observeUntilSettled({
        rootSelector: 'main[role="main"]',
        targetSelector: '.ametys-cms-service, [role="region"], [data-ametys-zone]',
        onMatch: (root) => sanitizeInlineStyles(root)
      });
    },
    'intranet.univ-lemans.fr': () => {
      observeUntilSettled({
        rootSelector: 'main[role="main"]',
        targetSelector: '.ametys-cms-service, [role="region"], [data-ametys-zone]',
        onMatch: (root) => sanitizeInlineStyles(root)
      });
    },
    'webmail.univ-lemans.fr': () => {
      if (document.body.classList.contains('iframe') || document.getElementById('messagebody')) {
        return;
      }
      const listRoot = document.querySelector('#messagelistcontainer, #layout-list');
      if (!listRoot) {
        sanitizeInlineStyles(document.querySelector('#mainscreen, #layout'));
        return;
      }
      observeUntilSettled({
        rootSelector: '#messagelistcontainer, #layout-list',
        targetSelector: 'table.records-table tbody tr, table.messagelist tbody tr',
        onMatch: (root) => {
          sanitizeInlineStyles(root);
          root.setAttribute('data-lmu-ready', 'true');
        }
      });
    },
    'umtice.univ-lemans.fr': () => {
      observeUntilSettled({
        rootSelector: '[data-region="myoverview"]',
        targetSelector: '[data-region="courses-view"] .dashboard-card, .coursebox',
        onMatch: (root) => {
          sanitizeInlineStyles(root);
          root.setAttribute('data-lmu-hydrated', 'true');
        }
      });
    },
    'bibliotheques.univ-lemans.fr': () => {
      observeUntilSettled({
        rootSelector: 'main[role="main"]',
        targetSelector: '.ametys-cms-content, #ametys-cms-zone-default',
        onMatch: (root) => sanitizeInlineStyles(root, { cleanIcons: true })
      });
    },
    'demande.univ-lemans.fr': () => {
      observeUntilSettled({
        rootSelector: 'main#page',
        targetSelector: '.card, .tab_cadre_fixe, #fuzzysearch-sc, .alert',
        onMatch: (root) => sanitizeInlineStyles(root)
      });
    },
    'ecandidat.univ-lemans.fr': () => {
      observeUntilSettled({
        rootSelector: '#ROOT-2521314',
        targetSelector: '.valo-content',
        onMatch: (root) => {
          sanitizeInlineStyles(root.querySelector('.valo-content') || root);
        }
      });
    }
  };

  if (!document.body) return;
  const handler = PORTAL_HANDLERS[window.location.hostname];
  if (handler) handler();
})();
