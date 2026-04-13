/**
 * TradePulse — Popup Script
 */

document.addEventListener('DOMContentLoaded', async () => {
  // Check API keys
  const state = await chrome.runtime.sendMessage({ type: 'GET_STATE' });

  if (!state?.hasKeys) {
    document.getElementById('popup-no-keys').style.display = 'flex';
  }

  if (state?.analysis) {
    renderAnalysis(state.analysis);
  } else if (state?.symbol) {
    document.getElementById('popup-ticker').textContent = state.symbol;
  }

  // Settings button
  document.getElementById('btn-settings').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  document.getElementById('btn-open-settings')?.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // Refresh button
  document.getElementById('btn-refresh').addEventListener('click', async () => {
    const btn = document.getElementById('btn-refresh');
    btn.textContent = '↻ Loading...';
    btn.disabled = true;

    try {
      const response = await chrome.runtime.sendMessage({ type: 'REFRESH' });
      if (response?.analysis) {
        renderAnalysis(response.analysis);
      }
    } catch (err) {
      console.error('Refresh failed:', err);
    } finally {
      btn.textContent = '↻ Refresh';
      btn.disabled = false;
    }
  });
});

function renderAnalysis(analysis) {
  if (!analysis) return;

  // Ticker info
  document.getElementById('popup-ticker').textContent =
    `${analysis.symbol}${analysis.name ? ` — ${analysis.name}` : ''}`;

  // Price
  document.getElementById('popup-price').textContent =
    analysis.price ? formatPrice(analysis.price) : '—';

  // Change
  const changeEl = document.getElementById('popup-change');
  if (analysis.percentChange != null) {
    const isUp = analysis.percentChange >= 0;
    changeEl.textContent = `${isUp ? '+' : ''}${analysis.percentChange.toFixed(2)}%`;
    changeEl.className = `popup-change ${isUp ? 'up' : 'down'}`;
  }

  // Signal badge
  const sig = analysis.signals;
  if (sig) {
    const badge = document.getElementById('popup-badge');
    const cls = sig.label.toLowerCase().replace(/\s/g, '-');
    badge.className = `popup-signal-badge ${cls}`;
    document.getElementById('popup-signal-label').textContent = sig.label;
    document.getElementById('popup-signal-conf').textContent = `${sig.confidence}% confidence`;

    // Indicator rows
    if (sig.breakdown) {
      const indicators = ['rsi', 'macd', 'vwap', 'emaCross', 'smaTrend', 'volume'];
      const ids = ['rsi', 'macd', 'vwap', 'ema', 'sma', 'vol'];

      sig.breakdown.forEach((ind, i) => {
        const iconEl = document.getElementById(`ind-${ids[i]}-icon`);
        const valEl = document.getElementById(`ind-${ids[i]}-val`);

        if (iconEl) {
          const icon = ind.score >= 1 ? '▲' : ind.score > -1 ? '◆' : '▼';
          const cls = ind.score >= 1 ? 'bullish' : ind.score > -1 ? 'neutral' : 'bearish';
          iconEl.textContent = icon;
          iconEl.className = `popup-ind-icon ${cls}`;
        }

        if (valEl) {
          valEl.textContent = ind.detail.split(' · ')[0] || '—';
        }
      });
    }
  }

  // Update time
  document.getElementById('popup-updated').textContent =
    `Updated: ${new Date().toLocaleTimeString()}`;
}

function formatPrice(price) {
  const p = Number(price);
  if (p >= 1) return p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return p.toFixed(4);
}
