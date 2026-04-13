/**
 * TradePulse — Settings Page Script
 */

document.addEventListener('DOMContentLoaded', async () => {
  // Load saved settings
  await loadSettings();

  // Toggle password visibility
  document.querySelectorAll('.btn-toggle-vis').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      if (input) {
        input.type = input.type === 'password' ? 'text' : 'password';
        btn.textContent = input.type === 'password' ? '👁' : '🔒';
      }
    });
  });

  // Weight slider updates
  const sliders = ['rsi', 'macd', 'vwap', 'ema', 'sma', 'vol'];
  sliders.forEach(id => {
    const slider = document.getElementById(`weight-${id}`);
    const label = document.getElementById(`weight-${id}-val`);
    if (slider && label) {
      slider.addEventListener('input', () => {
        label.textContent = `${slider.value}%`;
      });
    }
  });

  // Reset weights
  document.getElementById('btn-reset-weights').addEventListener('click', () => {
    const defaults = { rsi: 18, macd: 22, vwap: 15, ema: 18, sma: 15, vol: 12 };
    Object.entries(defaults).forEach(([key, val]) => {
      const slider = document.getElementById(`weight-${key}`);
      const label = document.getElementById(`weight-${key}-val`);
      if (slider) slider.value = val;
      if (label) label.textContent = `${val}%`;
    });
  });

  // Save
  document.getElementById('btn-save').addEventListener('click', saveSettings);

  // License activation
  document.getElementById('btn-activate').addEventListener('click', async () => {
    const key = document.getElementById('license-key').value.trim();
    if (!key) return;

    const btn = document.getElementById('btn-activate');
    btn.textContent = '⏳ Activating...';
    btn.disabled = true;

    try {
      const response = await chrome.runtime.sendMessage({ type: 'ACTIVATE_LICENSE', key });
      if (response?.success) {
        updateLicenseUI({ license: { tier: 'pro', key }, usage: { tier: 'pro' } });
        btn.textContent = '✅ Activated!';
      } else {
        btn.textContent = `❌ ${response?.error || 'Activation failed'}`;
      }
    } catch (e) {
      btn.textContent = '❌ Error activating';
    }

    setTimeout(() => {
      btn.textContent = '🔓 Activate License';
      btn.disabled = false;
    }, 3000);
  });

  // Load license state
  try {
    const licenseData = await chrome.runtime.sendMessage({ type: 'GET_LICENSE' });
    if (licenseData) updateLicenseUI(licenseData);
  } catch (e) {
    // Extension context may not be ready
  }
});

async function loadSettings() {
  const result = await chrome.storage.sync.get([
    'twelveDataKey',
    'finnhubKey',
    'defaultInterval',
    'refreshRate',
    'showNotifications',
    'autoDetect',
    'panelVisible',
    'weights',
    'alertRsiOversold',
    'alertRsiOverbought',
    'alertStrongSignal',
    'alertSignalChange',
    'rsiOversoldVal',
    'rsiOverboughtVal',
    'signalThresholdVal'
  ]);

  // API Keys
  if (result.twelveDataKey) {
    document.getElementById('twelve-data-key').value = result.twelveDataKey;
  }
  if (result.finnhubKey) {
    document.getElementById('finnhub-key').value = result.finnhubKey;
  }

  // Update key status badge
  updateKeysStatus(!!result.twelveDataKey);

  // Preferences
  if (result.defaultInterval) {
    document.getElementById('default-interval').value = result.defaultInterval;
  }
  if (result.refreshRate !== undefined) {
    document.getElementById('refresh-rate').value = result.refreshRate;
  }
  if (result.showNotifications !== undefined) {
    document.getElementById('show-notifications').checked = result.showNotifications;
  }
  if (result.autoDetect !== undefined) {
    document.getElementById('auto-detect').checked = result.autoDetect;
  }
  if (result.panelVisible !== undefined) {
    document.getElementById('panel-visible').checked = result.panelVisible;
  }

  // Alert thresholds
  if (result.alertRsiOversold !== undefined) {
    document.getElementById('alert-rsi-oversold').checked = result.alertRsiOversold;
  }
  if (result.alertRsiOverbought !== undefined) {
    document.getElementById('alert-rsi-overbought').checked = result.alertRsiOverbought;
  }
  if (result.alertStrongSignal !== undefined) {
    document.getElementById('alert-strong-signal').checked = result.alertStrongSignal;
  }
  if (result.alertSignalChange !== undefined) {
    document.getElementById('alert-signal-change').checked = result.alertSignalChange;
  }
  if (result.rsiOversoldVal) {
    document.getElementById('rsi-oversold-val').value = result.rsiOversoldVal;
  }
  if (result.rsiOverboughtVal) {
    document.getElementById('rsi-overbought-val').value = result.rsiOverboughtVal;
  }
  if (result.signalThresholdVal) {
    document.getElementById('signal-threshold-val').value = result.signalThresholdVal;
  }

  // Weights
  if (result.weights) {
    const map = { rsi: 'rsi', macd: 'macd', vwap: 'vwap', emaCross: 'ema', smaTrend: 'sma', volume: 'vol' };
    Object.entries(result.weights).forEach(([key, val]) => {
      const id = map[key];
      if (id) {
        const slider = document.getElementById(`weight-${id}`);
        const label = document.getElementById(`weight-${id}-val`);
        const pct = Math.round(val * 100);
        if (slider) slider.value = pct;
        if (label) label.textContent = `${pct}%`;
      }
    });
  }
}

async function saveSettings() {
  const saveBtn = document.getElementById('btn-save');
  const status = document.getElementById('save-status');

  saveBtn.disabled = true;
  saveBtn.innerHTML = '<span class="btn-icon">⏳</span> Saving...';

  try {
    const twelveDataKey = document.getElementById('twelve-data-key').value.trim();
    const finnhubKey = document.getElementById('finnhub-key').value.trim();

    // Validate Twelve Data key if provided
    if (twelveDataKey) {
      const testUrl = `https://api.twelvedata.com/quote?symbol=AAPL&apikey=${twelveDataKey}`;
      try {
        const res = await fetch(testUrl);
        const data = await res.json();
        if (data.code === 401 || data.status === 'error') {
          throw new Error('Invalid API key');
        }
      } catch (err) {
        if (err.message === 'Invalid API key') {
          status.textContent = '❌ Invalid Twelve Data API key. Please check and try again.';
          status.className = 'save-status error';
          saveBtn.disabled = false;
          saveBtn.innerHTML = '<span class="btn-icon">💾</span> Save Settings';
          return;
        }
        // Network error — save anyway
      }
    }

    // Build weights object
    const weights = {
      rsi: parseInt(document.getElementById('weight-rsi').value) / 100,
      macd: parseInt(document.getElementById('weight-macd').value) / 100,
      vwap: parseInt(document.getElementById('weight-vwap').value) / 100,
      emaCross: parseInt(document.getElementById('weight-ema').value) / 100,
      smaTrend: parseInt(document.getElementById('weight-sma').value) / 100,
      volume: parseInt(document.getElementById('weight-vol').value) / 100
    };

    await chrome.storage.sync.set({
      twelveDataKey,
      finnhubKey,
      defaultInterval: document.getElementById('default-interval').value,
      refreshRate: document.getElementById('refresh-rate').value,
      showNotifications: document.getElementById('show-notifications').checked,
      autoDetect: document.getElementById('auto-detect').checked,
      panelVisible: document.getElementById('panel-visible').checked,
      weights,
      alertRsiOversold: document.getElementById('alert-rsi-oversold').checked,
      alertRsiOverbought: document.getElementById('alert-rsi-overbought').checked,
      alertStrongSignal: document.getElementById('alert-strong-signal').checked,
      alertSignalChange: document.getElementById('alert-signal-change').checked,
      rsiOversoldVal: parseInt(document.getElementById('rsi-oversold-val').value) || 30,
      rsiOverboughtVal: parseInt(document.getElementById('rsi-overbought-val').value) || 70,
      signalThresholdVal: parseInt(document.getElementById('signal-threshold-val').value) || 6
    });

    updateKeysStatus(!!twelveDataKey);

    status.textContent = '✅ Settings saved successfully!';
    status.className = 'save-status success';

    setTimeout(() => {
      status.textContent = '';
      status.className = 'save-status';
    }, 3000);

  } catch (err) {
    status.textContent = `❌ Error: ${err.message}`;
    status.className = 'save-status error';
  } finally {
    saveBtn.disabled = false;
    saveBtn.innerHTML = '<span class="btn-icon">💾</span> Save Settings';
  }
}

function updateKeysStatus(configured) {
  const badge = document.getElementById('keys-status');
  if (configured) {
    badge.textContent = 'Configured ✓';
    badge.className = 'card-badge configured';
  } else {
    badge.textContent = 'Not configured';
    badge.className = 'card-badge';
  }
}

function updateLicenseUI(data) {
  const tierBadge = document.getElementById('tier-badge');
  const usageFill = document.getElementById('usage-fill');
  const usageLabel = document.getElementById('usage-label');
  const activateBtn = document.getElementById('btn-activate');
  const upgradeBtn = document.getElementById('btn-upgrade');

  if (data.license?.tier === 'pro') {
    tierBadge.textContent = 'Pro ⚡';
    tierBadge.className = 'card-badge pro';
    usageFill.style.width = '100%';
    usageFill.style.background = 'linear-gradient(90deg, #00e676, #69f0ae)';
    usageLabel.textContent = '∞ Unlimited refreshes';
    activateBtn.style.display = 'none';
    upgradeBtn.style.display = 'none';
  } else {
    tierBadge.textContent = 'Free Tier';
    tierBadge.className = 'card-badge';
    const usage = data.usage || { used: 0, limit: 20 };
    const pct = Math.min(100, (usage.used / usage.limit) * 100);
    usageFill.style.width = `${pct}%`;
    if (pct >= 80) usageFill.style.background = 'linear-gradient(90deg, #ff5252, #ffb74d)';
    usageLabel.textContent = `${usage.used} / ${usage.limit} refreshes today`;
  }
}
