(() => {
  'use strict';

  const api = globalThis.browser ?? globalThis.chrome;
  const BATCH_KEY = 'lmuScrapeBatch';

  const hostLabel = document.getElementById('hostLabel');
  const statusBox = document.getElementById('statusBox');
  const summaryCard = document.getElementById('summaryCard');
  const stackValue = document.getElementById('stackValue');
  const metricCss = document.getElementById('metricCss');
  const metricTables = document.getElementById('metricTables');
  const metricSmallTargets = document.getElementById('metricSmallTargets');
  const metricOverflow = document.getElementById('metricOverflow');
  const hideLabelsToggle = document.getElementById('hideLabelsToggle');
  const rescanBtn = document.getElementById('rescanBtn');
  const copyPageBtn = document.getElementById('copyPageBtn');
  const downloadPageBtn = document.getElementById('downloadPageBtn');
  const addBatchBtn = document.getElementById('addBatchBtn');
  const batchCount = document.getElementById('batchCount');
  const batchList = document.getElementById('batchList');
  const clearBatchBtn = document.getElementById('clearBatchBtn');
  const exportBatchBtn = document.getElementById('exportBatchBtn');

  let currentCapture = null;

  function showStatus(message, type) {
    statusBox.textContent = message;
    statusBox.className = `status ${type === 'error' ? 'status-error' : 'status-ok'}`;
    statusBox.hidden = false;
  }

  function clearStatus() {
    statusBox.hidden = true;
    statusBox.textContent = '';
  }

  function sanitizeFilenamePart(value) {
    return (value || 'page').replace(/[^a-zA-Z0-9.-]/g, '_');
  }

  async function getActiveTab() {
    const tabs = await api.tabs.query({ active: true, currentWindow: true });
    return tabs[0] || null;
  }

  async function scanCurrentTab() {
    clearStatus();
    const tab = await getActiveTab();
    if (!tab || !tab.id) {
      showStatus("Impossible d'identifier l'onglet actif.", 'error');
      return;
    }

    const rawUrl = tab.url || '';
    if (!/^https?:\/\//i.test(rawUrl)) {
      hostLabel.textContent = 'Onglet interne du navigateur';
      summaryCard.hidden = true;
      showStatus('Page protégée par Firefox : ouvre une page web classique pour la scanner.', 'error');
      return;
    }

    try {
      await api.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['src/content/scraper.js']
      });

      const results = await api.scripting.executeScript({
        target: { tabId: tab.id },
        func: (opts) => globalThis.__lmuScrapePage(opts),
        args: [{ hideMenuLabels: hideLabelsToggle.checked }]
      });

      const payload = results?.[0]?.result;
      if (!payload) {
        showStatus('Aucun résultat renvoyé par le script de capture.', 'error');
        return;
      }

      currentCapture = payload;
      renderCapture(payload);
    } catch (err) {
      summaryCard.hidden = true;
      showStatus(`Échec du scan : ${err?.message || String(err)}`, 'error');
    }
  }

  function renderCapture(data) {
    summaryCard.hidden = false;
    hostLabel.textContent = data.meta.url;
    stackValue.textContent =
      data.meta.stackHints.length > 0 ? data.meta.stackHints.join(' + ') : 'HTML / CSS standard';
    metricCss.textContent = String(data.stylesheets.externalCount);
    metricTables.textContent = String(data.layoutAudit.tableCount);
    metricSmallTargets.textContent = String(data.layoutAudit.smallTouchTargetsCount);
    metricOverflow.textContent = `${data.layoutAudit.horizontalOverflow.overflowPx} px`;
  }

  async function loadBatch() {
    const stored = await api.storage.local.get(BATCH_KEY);
    return Array.isArray(stored?.[BATCH_KEY]) ? stored[BATCH_KEY] : [];
  }

  async function saveBatch(pages) {
    await api.storage.local.set({ [BATCH_KEY]: pages });
    renderBatch(pages);
  }

  function renderBatch(pages) {
    batchCount.textContent = String(pages.length);
    clearBatchBtn.disabled = pages.length === 0;
    exportBatchBtn.disabled = pages.length === 0;

    batchList.textContent = '';
    for (const item of pages) {
      const li = document.createElement('li');
      const shortPath = item.meta.url.replace(/^https?:\/\//, '');
      li.textContent = shortPath;
      li.title = shortPath;
      batchList.appendChild(li);
    }
  }

  async function downloadJson(data, filename) {
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const objectUrl = URL.createObjectURL(blob);

    try {
      await api.downloads.download({
        url: objectUrl,
        filename,
        saveAs: false
      });
      showStatus(`Fichier enregistré : ${filename}`, 'ok');
    } catch {
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      link.click();
      showStatus(`Téléchargement déclenché : ${filename}`, 'ok');
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    }
  }

  rescanBtn.addEventListener('click', () => {
    scanCurrentTab();
  });

  hideLabelsToggle.addEventListener('change', () => {
    scanCurrentTab();
  });

  copyPageBtn.addEventListener('click', async () => {
    if (!currentCapture) return;
    await navigator.clipboard.writeText(JSON.stringify(currentCapture, null, 2));
    const original = copyPageBtn.textContent;
    copyPageBtn.textContent = 'Copié !';
    window.setTimeout(() => {
      copyPageBtn.textContent = original;
    }, 1500);
  });

  downloadPageBtn.addEventListener('click', async () => {
    if (!currentCapture) return;
    const host = sanitizeFilenamePart(currentCapture.meta.hostname);
    const stamp = new Date().toISOString().slice(0, 10);
    await downloadJson(currentCapture, `lmu-scrape-${host}-${stamp}.json`);
  });

  addBatchBtn.addEventListener('click', async () => {
    if (!currentCapture) return;
    const pages = await loadBatch();
    const filtered = pages.filter((p) => p.meta.url !== currentCapture.meta.url);
    filtered.push(currentCapture);
    await saveBatch(filtered);
    showStatus(`Page ajoutée au lot (${filtered.length} page(s)).`, 'ok');
  });

  clearBatchBtn.addEventListener('click', async () => {
    await saveBatch([]);
    showStatus('Lot vidé.', 'ok');
  });

  exportBatchBtn.addEventListener('click', async () => {
    const pages = await loadBatch();
    if (pages.length === 0) return;
    const stamp = new Date().toISOString().slice(0, 10);
    await downloadJson(
      {
        exportedAt: new Date().toISOString(),
        pagesCount: pages.length,
        pages
      },
      `lmu-scrape-lot-${pages.length}pages-${stamp}.json`
    );
  });

  (async () => {
    const pages = await loadBatch();
    renderBatch(pages);
    await scanCurrentTab();
  })();
})();
