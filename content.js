/**
 * TradePulse — Content Script
 * Injected into TradingView pages.
 * Detects the current ticker symbol and renders the signal panel.
 */

(function () {
  'use strict';

  // Prevent double injection
  if (window.__tradepulse_loaded) return;
  window.__tradepulse_loaded = true;

  const U = window.TradePulseUtils;
  let currentSymbol = null;
  let currentAnalysis = null;
  let panelElement = null;
  let isCollapsed = false;
  let selectedInterval = '5min';

  // ─── Ticker Detection ──────────────────────────────────────

  function detectTicker() {
    // Method 1: URL-based detection (/symbols/NASDAQ-AAPL/ or /symbols/AAPL/)
    const urlMatch = window.location.pathname.match(/\/symbols?\/([A-Z0-9.:\-]+)/i);
    if (urlMatch) return cleanSymbol(urlMatch[1]);

    // Method 2: TradingView header element
    const headerSelectors = [
      '.chart-controls-bar .apply-common-tooltip', // Main chart symbol
      '[data-name="legend-source-title"]',          // Legend title
      '.tv-symbol-header__second-line',             // Symbol header
      '#header-toolbar-symbol-search input',        // Search input
      '.layout__area--center .title-BQlVsNgs',     // Chart title area
    ];

    for (const selector of headerSelectors) {
      const el = document.querySelector(selector);
      if (el) {
        const text = (el.value || el.textContent || '').trim();
        const tickerMatch = text.match(/^([A-Z]{1,5}(?:\.[A-Z]{1,2})?)$/);
        if (tickerMatch) return cleanSymbol(tickerMatch[1]);
      }
    }

    // Method 3: Page title parsing ("AAPL — Apple Inc" or "AAPL 260.48 0%")
    const titleMatch = document.title.match(/^([A-Z]{1,5})(?:\s*[—–-]|\s+\d)/);
    if (titleMatch) return cleanSymbol(titleMatch[1]);

    return null;
  }

  function cleanSymbol(sym) {
    // Strip exchange prefix: NASDAQ:AAPL, NASDAQ-AAPL, NYSE-SPY → ticker only
    return sym.replace(/^[A-Z]+[:\-]/, '').toUpperCase();
  }

  // ─── Panel Rendering ────────────────────────────────────────

  function createPanel() {
    if (panelElement) panelElement.remove();

    panelElement = document.createElement('div');
    panelElement.id = 'tradepulse-panel';
    panelElement.className = 'tp-panel';
    panelElement.innerHTML = getPanelHTML();
    document.body.appendChild(panelElement);

    // Attach event listeners
    setupPanelEvents();
  }

  function getPanelHTML() {
    return `
      <div class="tp-panel-header">
        <div class="tp-logo-area">
          <div class="tp-logo-icon">⚡</div>
          <span class="tp-logo-text">TradePulse</span>
        </div>
        <div class="tp-header-controls">
          <button class="tp-btn-icon tp-btn-refresh" title="Refresh">↻</button>
          <button class="tp-btn-icon tp-btn-settings" title="Settings">⚙</button>
          <button class="tp-btn-icon tp-btn-collapse" title="Collapse">◀</button>
        </div>
      </div>

      <div class="tp-panel-body">
        <!-- Ticker Info -->
        <div class="tp-section tp-ticker-section">
          <div class="tp-ticker-name" id="tp-ticker">—</div>
          <div class="tp-ticker-price" id="tp-price">—</div>
          <div class="tp-ticker-change" id="tp-change">—</div>
        </div>

        <!-- Signal Badge -->
        <div class="tp-section tp-signal-section">
          <div class="tp-signal-badge" id="tp-signal-badge">
            <div class="tp-signal-label" id="tp-signal-label">LOADING</div>
            <div class="tp-signal-confidence" id="tp-signal-confidence">—% confidence</div>
          </div>
          <div class="tp-signal-meter">
            <div class="tp-meter-track">
              <div class="tp-meter-fill" id="tp-meter-fill"></div>
              <div class="tp-meter-needle" id="tp-meter-needle"></div>
            </div>
            <div class="tp-meter-labels">
              <span>Strong Sell</span>
              <span>Neutral</span>
              <span>Strong Buy</span>
            </div>
          </div>
        </div>

        <!-- Interval Selector -->
        <div class="tp-section tp-interval-section">
          <div class="tp-interval-selector">
            <button class="tp-interval-btn" data-interval="1min">1m</button>
            <button class="tp-interval-btn active" data-interval="5min">5m</button>
            <button class="tp-interval-btn" data-interval="15min">15m</button>
            <button class="tp-interval-btn" data-interval="1h">1H</button>
            <button class="tp-interval-btn" data-interval="4h">4H</button>
            <button class="tp-interval-btn" data-interval="1day">1D</button>
          </div>
        </div>

        <!-- Indicator Breakdown -->
        <div class="tp-section tp-indicators-section">
          <div class="tp-section-title">Indicator Breakdown</div>
          <div class="tp-indicators-list" id="tp-indicators-list">
            <div class="tp-loading-skeleton">Loading indicators...</div>
          </div>
        </div>

        <!-- Trend Strength -->
        <div class="tp-section tp-trend-section">
          <div class="tp-section-title">Trend Strength</div>
          <div class="tp-trend-gauge" id="tp-trend-gauge">
            <div class="tp-gauge-bar">
              <div class="tp-gauge-fill" id="tp-gauge-fill"></div>
            </div>
            <div class="tp-gauge-label" id="tp-gauge-label">—</div>
          </div>
        </div>

        <!-- Key Levels -->
        <div class="tp-section tp-levels-section">
          <div class="tp-section-title">Key Levels</div>
          <div class="tp-levels-grid" id="tp-levels-grid">
            <div class="tp-loading-skeleton">Calculating levels...</div>
          </div>
        </div>

        <!-- Quick Stats -->
        <div class="tp-section tp-stats-section">
          <div class="tp-section-title">Quick Stats</div>
          <div class="tp-stats-grid" id="tp-stats-grid">
            <div class="tp-stat"><span class="tp-stat-label">Open</span><span class="tp-stat-value" id="tp-open">—</span></div>
            <div class="tp-stat"><span class="tp-stat-label">High</span><span class="tp-stat-value" id="tp-high">—</span></div>
            <div class="tp-stat"><span class="tp-stat-label">Low</span><span class="tp-stat-value" id="tp-low">—</span></div>
            <div class="tp-stat"><span class="tp-stat-label">Prev Close</span><span class="tp-stat-value" id="tp-prev-close">—</span></div>
            <div class="tp-stat"><span class="tp-stat-label">Volume</span><span class="tp-stat-value" id="tp-volume">—</span></div>
            <div class="tp-stat"><span class="tp-stat-label">Avg Volume</span><span class="tp-stat-value" id="tp-avg-volume">—</span></div>
          </div>
        </div>

        <!-- Signal Accuracy -->
        <div class="tp-section tp-accuracy-section">
          <div class="tp-section-title">Signal Accuracy</div>
          <div class="tp-accuracy-grid" id="tp-accuracy-grid">
            <div class="tp-accuracy-rate" id="tp-accuracy-rate">—</div>
            <div class="tp-accuracy-details">
              <span class="tp-acc-stat tp-acc-wins" id="tp-acc-wins">0W</span>
              <span class="tp-acc-stat tp-acc-losses" id="tp-acc-losses">0L</span>
              <span class="tp-acc-stat tp-acc-total" id="tp-acc-total">0 signals</span>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="tp-panel-footer">
          <div class="tp-upgrade-prompt" id="tp-upgrade-prompt" style="display:none">
            <span class="tp-usage-count" id="tp-usage-count"></span>
            <a href="https://buy.stripe.com/28EdR8aE3gVy85T32ifnO05" target="_blank" class="tp-upgrade-link">⚡ Upgrade</a>
          </div>
          <span class="tp-update-time" id="tp-update-time">Last updated: —</span>
        </div>
      </div>

      <!-- Collapsed indicator tab -->
      <div class="tp-collapsed-tab" id="tp-collapsed-tab">
        <div class="tp-collapsed-icon">⚡</div>
        <div class="tp-collapsed-signal" id="tp-collapsed-signal">—</div>
      </div>
    `;
  }

  function setupPanelEvents() {
    // Collapse/expand
    const collapseBtn = panelElement.querySelector('.tp-btn-collapse');
    const collapsedTab = panelElement.querySelector('#tp-collapsed-tab');

    collapseBtn.addEventListener('click', () => {
      isCollapsed = true;
      panelElement.classList.add('tp-collapsed');
    });

    collapsedTab.addEventListener('click', () => {
      isCollapsed = false;
      panelElement.classList.remove('tp-collapsed');
    });

    // Refresh
    panelElement.querySelector('.tp-btn-refresh').addEventListener('click', () => {
      fetchAnalysis(true);
    });

    // Settings
    panelElement.querySelector('.tp-btn-settings').addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'OPEN_SETTINGS' });
      window.open(chrome.runtime.getURL('settings/settings.html'), '_blank');
    });

    // Interval selector
    panelElement.querySelectorAll('.tp-interval-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        panelElement.querySelectorAll('.tp-interval-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedInterval = btn.dataset.interval;
        fetchAnalysis(true);
      });
    });

    // Draggable panel
    makeDraggable(panelElement);
  }

  function makeDraggable(panel) {
    const header = panel.querySelector('.tp-panel-header');
    let isDragging = false;
    let startX, startY, startRight, startTop;

    header.addEventListener('mousedown', (e) => {
      if (e.target.closest('.tp-btn-icon')) return;
      isDragging = true;
      const rect = panel.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      startRight = window.innerWidth - rect.right;
      startTop = rect.top;
      header.style.cursor = 'grabbing';
      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      panel.style.right = Math.max(0, startRight - dx) + 'px';
      panel.style.top = Math.max(0, startTop + dy) + 'px';
    });

    document.addEventListener('mouseup', () => {
      isDragging = false;
      header.style.cursor = 'grab';
    });
  }

  // ─── Update Panel with Analysis ─────────────────────────────

  function updatePanel(analysis) {
    if (!panelElement || !analysis) return;
    currentAnalysis = analysis;

    // Ticker info
    setText('tp-ticker', `${analysis.symbol} — ${analysis.name || ''}`);
    setText('tp-price', U.formatPrice(analysis.price));

    const changeEl = panelElement.querySelector('#tp-change');
    if (changeEl && analysis.percentChange != null) {
      const isUp = analysis.percentChange >= 0;
      changeEl.textContent = `${isUp ? '+' : ''}${analysis.percentChange.toFixed(2)}%`;
      changeEl.className = `tp-ticker-change ${isUp ? 'tp-up' : 'tp-down'}`;
    }

    // Signal badge
    const sig = analysis.signals;
    const badgeEl = panelElement.querySelector('#tp-signal-badge');
    if (badgeEl && sig) {
      badgeEl.className = `tp-signal-badge tp-signal-${sig.label.toLowerCase().replace(/\s/g, '-')}`;
      setText('tp-signal-label', sig.label);
      setText('tp-signal-confidence', `${sig.confidence}% confidence`);

      // Signal meter
      const needlePos = ((sig.score + 10) / 20) * 100; // -10 to +10 → 0 to 100%
      const needle = panelElement.querySelector('#tp-meter-needle');
      if (needle) needle.style.left = `${Math.max(2, Math.min(98, needlePos))}%`;

      // Collapsed signal
      const collapsedSig = panelElement.querySelector('#tp-collapsed-signal');
      if (collapsedSig) {
        collapsedSig.textContent = sig.label;
        collapsedSig.className = `tp-collapsed-signal tp-signal-${sig.label.toLowerCase().replace(/\s/g, '-')}`;
      }
    }

    // Indicator breakdown
    if (sig && sig.breakdown) {
      const listEl = panelElement.querySelector('#tp-indicators-list');
      if (listEl) {
        listEl.innerHTML = sig.breakdown.map(ind => {
          const icon = ind.score >= 1 ? '▲' : ind.score > -1 ? '◆' : '▼';
          const cls = ind.score >= 1 ? 'bullish' : ind.score > -1 ? 'neutral' : 'bearish';
          return `
            <div class="tp-indicator-row">
              <div class="tp-indicator-left">
                <span class="tp-indicator-icon ${cls}">${icon}</span>
                <span class="tp-indicator-name">${ind.name}</span>
              </div>
              <div class="tp-indicator-right">
                <span class="tp-indicator-detail">${ind.detail}</span>
                <span class="tp-indicator-score ${cls}">${ind.score > 0 ? '+' : ''}${ind.score.toFixed(1)}</span>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // Trend strength
    if (analysis.trendStrength) {
      const ts = analysis.trendStrength;
      const gaugeFill = panelElement.querySelector('#tp-gauge-fill');
      const gaugeLabel = panelElement.querySelector('#tp-gauge-label');
      if (gaugeFill) {
        gaugeFill.style.width = `${ts.strength}%`;
        gaugeFill.className = `tp-gauge-fill tp-trend-${ts.direction}`;
      }
      if (gaugeLabel) {
        gaugeLabel.textContent = `${ts.direction.charAt(0).toUpperCase() + ts.direction.slice(1)} · ${ts.strength}%`;
        gaugeLabel.className = `tp-gauge-label tp-trend-${ts.direction}`;
      }
    }

    // Key levels
    if (analysis.keyLevels) {
      const levelsGrid = panelElement.querySelector('#tp-levels-grid');
      if (levelsGrid) {
        const { support, resistance } = analysis.keyLevels;
        let html = '<div class="tp-levels-column">';
        html += '<div class="tp-levels-title tp-resistance-title">Resistance</div>';
        if (resistance.length) {
          resistance.forEach(r => {
            html += `<div class="tp-level-item tp-resistance">${U.formatPrice(r.price)}</div>`;
          });
        } else {
          html += '<div class="tp-level-item tp-empty">No levels found</div>';
        }
        html += '</div><div class="tp-levels-column">';
        html += '<div class="tp-levels-title tp-support-title">Support</div>';
        if (support.length) {
          support.forEach(s => {
            html += `<div class="tp-level-item tp-support">${U.formatPrice(s.price)}</div>`;
          });
        } else {
          html += '<div class="tp-level-item tp-empty">No levels found</div>';
        }
        html += '</div>';
        levelsGrid.innerHTML = html;
      }
    }

    // Quick stats
    setText('tp-open', U.formatPrice(analysis.open));
    setText('tp-high', U.formatPrice(analysis.high));
    setText('tp-low', U.formatPrice(analysis.low));
    setText('tp-prev-close', U.formatPrice(analysis.prevClose));
    setText('tp-volume', U.formatVolume(analysis.volume));
    setText('tp-avg-volume', U.formatVolume(analysis.avgVolume));

    // Last update time
    setText('tp-update-time', `Updated: ${new Date().toLocaleTimeString()}`);

    // Pulse animation on update
    badgeEl?.classList.remove('tp-pulse');
    void badgeEl?.offsetWidth; // Force reflow
    badgeEl?.classList.add('tp-pulse');

    // Fetch accuracy stats (async, non-blocking)
    fetchAccuracy(analysis.symbol);
    fetchLicenseStatus();
  }

  async function fetchAccuracy(symbol) {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_ACCURACY', symbol });
      if (response?.accuracy) {
        const acc = response.accuracy;
        setText('tp-accuracy-rate', acc.winRate != null ? `${acc.winRate}%` : 'No data yet');
        setText('tp-acc-wins', `${acc.wins}W`);
        setText('tp-acc-losses', `${acc.losses}L`);
        setText('tp-acc-total', `${acc.totalSignals} signals`);
      }
    } catch (e) {
      // Non-critical — silently fail
    }
  }

  async function fetchLicenseStatus() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_LICENSE' });
      if (!response) return;

      const prompt = panelElement?.querySelector('#tp-upgrade-prompt');
      const countEl = panelElement?.querySelector('#tp-usage-count');

      if (response.license?.tier === 'pro') {
        if (prompt) prompt.style.display = 'none';
      } else if (response.usage) {
        if (prompt) prompt.style.display = 'flex';
        if (countEl) countEl.textContent = `${response.usage.remaining}/${response.usage.limit} left`;
      }
    } catch (e) {
      // Non-critical
    }
  }

  function setText(id, text) {
    const el = panelElement?.querySelector(`#${id}`);
    if (el) el.textContent = text;
  }

  // ─── Data Fetching ──────────────────────────────────────────

  async function fetchAnalysis(force = false) {
    if (!currentSymbol) return;

    const refreshBtn = panelElement?.querySelector('.tp-btn-refresh');
    if (refreshBtn) refreshBtn.classList.add('tp-spinning');

    try {
      const response = await chrome.runtime.sendMessage({
        type: force ? 'REFRESH' : 'GET_ANALYSIS',
        symbol: currentSymbol,
        interval: selectedInterval
      });

      if (response?.analysis) {
        updatePanel(response.analysis);
      } else if (response?.error) {
        showError(response.error);
      }
    } catch (err) {
      showError('Connection error. Is the extension enabled?');
    } finally {
      if (refreshBtn) refreshBtn.classList.remove('tp-spinning');
    }
  }

  function showError(message) {
    const label = panelElement?.querySelector('#tp-signal-label');
    if (label) {
      label.textContent = 'ERROR';
      label.style.fontSize = '14px';
    }
    const conf = panelElement?.querySelector('#tp-signal-confidence');
    if (conf) conf.textContent = message;
  }

  // ─── Message Listener (from background) ─────────────────────

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'ANALYSIS_UPDATE' && msg.analysis) {
      updatePanel(msg.analysis);
    }
  });

  // ─── Symbol Observer ────────────────────────────────────────

  function startSymbolWatch() {
    // Check for symbol changes periodically
    setInterval(() => {
      const detected = detectTicker();
      if (detected && detected !== currentSymbol) {
        console.log(`[TradePulse] Symbol changed: ${currentSymbol} → ${detected}`);
        currentSymbol = detected;
        fetchAnalysis(true);
      }
    }, 3000);

    // Also observe DOM mutations for symbol changes
    const observer = new MutationObserver(U.debounce(() => {
      const detected = detectTicker();
      if (detected && detected !== currentSymbol) {
        currentSymbol = detected;
        fetchAnalysis(true);
      }
    }, 1000));

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  // ─── Initialize ─────────────────────────────────────────────

  async function init() {
    console.log('[TradePulse] Initializing on TradingView...');

    // Check API keys first
    const state = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
    if (!state?.hasKeys) {
      console.log('[TradePulse] No API keys configured');
    }

    // Create the panel
    createPanel();

    // Detect initial symbol
    currentSymbol = detectTicker();
    if (currentSymbol) {
      console.log(`[TradePulse] Detected ticker: ${currentSymbol}`);
      fetchAnalysis(true);
    }

    // Start watching for symbol changes
    startSymbolWatch();
  }

  // Wait for page to fully load
  if (document.readyState === 'complete') {
    setTimeout(init, 1500);
  } else {
    window.addEventListener('load', () => setTimeout(init, 1500));
  }

})();
