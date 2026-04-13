/**
 * TradePulse — Background Service Worker
 * Orchestrates API calls, caching, and message passing between
 * the content script (TradingView page) and the popup.
 */

importScripts('lib/api.js', 'lib/history.js', 'lib/license.js');

// ─── State ──────────────────────────────────────────────────
let currentSymbol = null;
let lastAnalysis = null;
let refreshInterval = null;
const REFRESH_INTERVAL_MS = 60000; // 1 minute

// ─── Message Handler ────────────────────────────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handler = messageHandlers[message.type];
  if (handler) {
    handler(message, sender, sendResponse);
    return true; // async response
  }
});

const messageHandlers = {
  /**
   * Content script detected a ticker symbol
   */
  TICKER_DETECTED: async (msg, sender, sendResponse) => {
    const symbol = msg.symbol?.toUpperCase();
    if (!symbol) return sendResponse({ error: 'No symbol' });

    console.log(`[TradePulse] Ticker detected: ${symbol}`);
    currentSymbol = symbol;

    try {
      const analysis = await runAnalysis(symbol, msg.interval);
      sendResponse({ success: true, analysis });
    } catch (err) {
      console.error('[TradePulse] Analysis failed:', err);
      sendResponse({ error: err.message });
    }
  },

  /**
   * Request fresh analysis (from popup or content script)
   */
  GET_ANALYSIS: async (msg, sender, sendResponse) => {
    const symbol = msg.symbol || currentSymbol;
    if (!symbol) return sendResponse({ error: 'No symbol detected' });

    try {
      const analysis = await runAnalysis(symbol, msg.interval);
      sendResponse({ success: true, analysis });
    } catch (err) {
      sendResponse({ error: err.message });
    }
  },

  /**
   * Get current state
   */
  GET_STATE: async (msg, sender, sendResponse) => {
    sendResponse({
      symbol: currentSymbol,
      analysis: lastAnalysis,
      hasKeys: await checkApiKeys()
    });
  },

  /**
   * Clear cache and refresh
   */
  REFRESH: async (msg, sender, sendResponse) => {
    TradePulseAPI.clearCache();
    const symbol = msg.symbol || currentSymbol;
    if (symbol) {
      currentSymbol = symbol;
      try {
        const analysis = await runAnalysis(symbol, msg.interval);
        sendResponse({ success: true, analysis });
      } catch (err) {
        console.error('[TradePulse] Refresh failed:', err);
        sendResponse({ error: err.message });
      }
    } else {
      sendResponse({ success: true });
    }
  },

  /**
   * Check if API keys are configured
   */
  CHECK_KEYS: async (msg, sender, sendResponse) => {
    const hasKeys = await checkApiKeys();
    sendResponse({ hasKeys });
  },

  /**
   * Get signal history for current ticker
   */
  GET_HISTORY: async (msg, sender, sendResponse) => {
    const symbol = msg.symbol || currentSymbol;
    if (!symbol) return sendResponse({ history: [] });
    const history = await TradePulseHistory.getTickerHistory(symbol);
    sendResponse({ history });
  },

  /**
   * Get accuracy stats for current ticker
   */
  GET_ACCURACY: async (msg, sender, sendResponse) => {
    const symbol = msg.symbol || currentSymbol;
    if (!symbol) return sendResponse({ accuracy: null });
    const accuracy = await TradePulseHistory.getAccuracy(symbol);
    sendResponse({ accuracy });
  },

  /**
   * Activate a Pro license key
   */
  ACTIVATE_LICENSE: async (msg, sender, sendResponse) => {
    const result = await TradePulseLicense.activate(msg.key);
    sendResponse(result);
  },

  /**
   * Get current license info
   */
  GET_LICENSE: async (msg, sender, sendResponse) => {
    const license = await TradePulseLicense.getLicense();
    const usage = await TradePulseLicense.getUsageStats();
    sendResponse({ license, usage });
  }
};

// ─── Analysis Engine ────────────────────────────────────────

async function runAnalysis(symbol, interval = '5min') {
  // Check daily limit for free users
  const refreshCheck = await TradePulseLicense.canUse('refresh');
  if (!refreshCheck.allowed) {
    throw new Error(refreshCheck.reason);
  }
  await TradePulseLicense.trackRefresh();

  // Fetch all indicator data
  const data = await TradePulseAPI.fetchAllIndicators(symbol, interval);

  if (!data || !data.price) {
    throw new Error('Failed to fetch market data. Check API keys.');
  }

  // Import signal calculation utilities
  // Note: In service worker context, we need to use the API module's data
  const signals = calculateSignals(data);
  const keyLevels = findKeyLevels(data.timeSeries);
  const trendStrength = calculateTrend(data);

  const analysis = {
    symbol,
    name: data.name,
    price: data.price,
    open: data.open,
    high: data.high,
    low: data.low,
    prevClose: data.prevClose,
    priceChange: data.priceChange,
    percentChange: data.percentChange,
    volume: data.volume,
    avgVolume: data.avgVolume,
    exchange: data.exchange,
    interval,
    signals,
    keyLevels,
    trendStrength,
    indicators: {
      rsi: data.rsi,
      macd: data.macd,
      vwap: data.vwap,
      ema9: data.ema9,
      ema21: data.ema21,
      sma50: data.sma50,
      sma200: data.sma200
    },
    timestamp: new Date().toISOString()
  };

  lastAnalysis = analysis;

  // Save to signal history
  await TradePulseHistory.saveSignal(analysis);

  // Check notification alerts
  await checkAlerts(analysis);

  // Broadcast to all TradingView tabs
  broadcastToTabs(analysis);

  return analysis;
}

// ─── Notification Alerts ───────────────────────────────────────

let lastSignalLabel = null;

async function checkAlerts(analysis) {
  const settings = await chrome.storage.sync.get([
    'showNotifications', 'alertRsiOversold', 'alertRsiOverbought',
    'alertStrongSignal', 'alertSignalChange',
    'rsiOversoldVal', 'rsiOverboughtVal', 'signalThresholdVal'
  ]);

  if (!settings.showNotifications) return;

  const rsi = analysis.indicators?.rsi;
  const score = analysis.signals?.score;
  const label = analysis.signals?.label;
  const sym = analysis.symbol;

  // RSI Oversold
  if (settings.alertRsiOversold !== false && rsi != null) {
    const threshold = settings.rsiOversoldVal || 30;
    if (rsi < threshold) {
      fireNotification(`${sym} RSI Oversold`, `RSI hit ${rsi.toFixed(1)} — below ${threshold}. Potential bounce opportunity.`);
    }
  }

  // RSI Overbought
  if (settings.alertRsiOverbought !== false && rsi != null) {
    const threshold = settings.rsiOverboughtVal || 70;
    if (rsi > threshold) {
      fireNotification(`${sym} RSI Overbought`, `RSI hit ${rsi.toFixed(1)} — above ${threshold}. Potential reversal risk.`);
    }
  }

  // Strong signal
  if (settings.alertStrongSignal !== false && score != null) {
    const threshold = settings.signalThresholdVal || 6;
    if (Math.abs(score) >= threshold) {
      const direction = score > 0 ? '🟢 Strong BUY' : '🔴 Strong SELL';
      fireNotification(`${sym} ${direction}`, `Signal score: ${score.toFixed(1)}/10 with ${analysis.signals.confidence}% confidence.`);
    }
  }

  // Signal direction change
  if (settings.alertSignalChange && label && lastSignalLabel) {
    const isBuyish = l => l.includes('BUY');
    const isSellish = l => l.includes('SELL');
    if ((isBuyish(lastSignalLabel) && isSellish(label)) || (isSellish(lastSignalLabel) && isBuyish(label))) {
      fireNotification(`${sym} Signal Flip`, `${lastSignalLabel} → ${label}. Direction has changed.`);
    }
  }
  lastSignalLabel = label;
}

function fireNotification(title, message) {
  chrome.notifications.create(`tp-${Date.now()}`, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: `⚡ TradePulse: ${title}`,
    message,
    priority: 1,
    requireInteraction: false
  });
}

// ─── Signal Calculations (Service Worker Context) ───────────

function calculateSignals(data) {
  // RSI Score
  const rsiScore = scoreRSI(data.rsi);
  const macdScore = scoreMACD(data.macd);
  const vwapScore = scoreVWAP(data.price, data.vwap);
  const emaScore = scoreEMACross(data.ema9, data.ema21, data.price);
  const smaScore = scoreSMATrend(data.sma50, data.sma200, data.price);
  const volScore = scoreVolume(data.volume, data.avgVolume, data.priceChange);

  const weights = { rsi: 0.18, macd: 0.22, vwap: 0.15, emaCross: 0.18, smaTrend: 0.15, volume: 0.12 };

  const indicators = { rsi: rsiScore, macd: macdScore, vwap: vwapScore, emaCross: emaScore, smaTrend: smaScore, volume: volScore };

  let totalScore = 0;
  let totalWeight = 0;
  const breakdown = [];

  const names = { rsi: 'RSI (14)', macd: 'MACD (12,26,9)', vwap: 'VWAP', emaCross: 'EMA Cross (9/21)', smaTrend: 'SMA Trend (50/200)', volume: 'Volume' };

  Object.entries(indicators).forEach(([key, ind]) => {
    const w = weights[key];
    totalScore += ind.score * w;
    totalWeight += w;
    breakdown.push({ name: names[key], key, score: ind.score, weightedScore: ind.score * w, weight: w, detail: ind.detail });
  });

  const normalizedScore = (totalScore / totalWeight) * 5;

  return {
    score: normalizedScore,
    label: getSignalLabel(normalizedScore),
    confidence: Math.min(100, Math.round(Math.abs(normalizedScore) * 10)),
    breakdown,
    summary: {
      bullish: breakdown.filter(b => b.score > 0.5).length,
      bearish: breakdown.filter(b => b.score < -0.5).length,
      neutral: breakdown.filter(b => Math.abs(b.score) <= 0.5).length
    }
  };
}

function scoreRSI(rsi) {
  if (rsi == null) return { score: 0, detail: 'No data' };
  if (rsi <= 20) return { score: 2, detail: `Deeply oversold (${rsi.toFixed(1)})` };
  if (rsi <= 30) return { score: 1.5, detail: `Oversold (${rsi.toFixed(1)})` };
  if (rsi <= 40) return { score: 0.5, detail: `Nearing oversold (${rsi.toFixed(1)})` };
  if (rsi <= 60) return { score: 0, detail: `Neutral (${rsi.toFixed(1)})` };
  if (rsi <= 70) return { score: -0.5, detail: `Nearing overbought (${rsi.toFixed(1)})` };
  if (rsi <= 80) return { score: -1.5, detail: `Overbought (${rsi.toFixed(1)})` };
  return { score: -2, detail: `Deeply overbought (${rsi.toFixed(1)})` };
}

function scoreMACD(macd) {
  if (!macd) return { score: 0, detail: 'No data' };
  let s = 0;
  const d = [];
  if (macd.macd > macd.signal) { s += 1; d.push('Above signal'); } else { s -= 1; d.push('Below signal'); }
  if (macd.histogram > 0) { s += 0.5; d.push('+momentum'); } else { s -= 0.5; d.push('-momentum'); }
  if (macd.macd > 0) { s += 0.5; d.push('Above zero'); } else { s -= 0.5; d.push('Below zero'); }
  return { score: Math.max(-2, Math.min(2, s)), detail: d.join(' · ') };
}

function scoreVWAP(price, vwap) {
  if (!price || !vwap) return { score: 0, detail: 'No data' };
  const dev = ((price - vwap) / vwap) * 100;
  if (dev > 2) return { score: -1.5, detail: `${dev.toFixed(2)}% above — extended` };
  if (dev > 0.5) return { score: 0.5, detail: `${dev.toFixed(2)}% above — bullish` };
  if (dev > -0.5) return { score: 0, detail: `At VWAP — neutral` };
  if (dev > -2) return { score: 0.5, detail: `${Math.abs(dev).toFixed(2)}% below — bounce zone` };
  return { score: -1.5, detail: `${Math.abs(dev).toFixed(2)}% below — weakness` };
}

function scoreEMACross(ema9, ema21, price) {
  if (!ema9 || !ema21 || !price) return { score: 0, detail: 'No data' };
  let s = 0; const d = [];
  if (ema9 > ema21) { s += 1; d.push('EMA9 > EMA21'); } else { s -= 1; d.push('EMA9 < EMA21'); }
  if (price > ema9 && price > ema21) { s += 1; d.push('Price above both'); } else if (price < ema9 && price < ema21) { s -= 1; d.push('Price below both'); }
  return { score: Math.max(-2, Math.min(2, s)), detail: d.join(' · ') };
}

function scoreSMATrend(sma50, sma200, price) {
  if (!sma50 || !sma200 || !price) return { score: 0, detail: 'No data' };
  let s = 0; const d = [];
  if (sma50 > sma200) { s += 1; d.push('Golden Cross'); } else { s -= 1; d.push('Death Cross'); }
  if (price > sma50) { s += 0.5; d.push('Above SMA50'); } else { s -= 0.5; d.push('Below SMA50'); }
  if (price > sma200) { s += 0.5; d.push('Above SMA200'); } else { s -= 0.5; d.push('Below SMA200'); }
  return { score: Math.max(-2, Math.min(2, s)), detail: d.join(' · ') };
}

function scoreVolume(vol, avgVol, priceChange) {
  if (!vol || !avgVol) return { score: 0, detail: 'No data' };
  const rv = vol / avgVol;
  let s;
  if (rv > 2) s = priceChange >= 0 ? 2 : -2;
  else if (rv > 1.5) s = priceChange >= 0 ? 1.5 : -1.5;
  else if (rv > 0.8) s = priceChange >= 0 ? 0.5 : -0.5;
  else s = 0;
  return { score: s, detail: `${rv.toFixed(1)}x avg volume` };
}

function getSignalLabel(score) {
  if (score >= 6) return 'STRONG BUY';
  if (score >= 2) return 'BUY';
  if (score > -2) return 'NEUTRAL';
  if (score > -6) return 'SELL';
  return 'STRONG SELL';
}

function findKeyLevels(timeSeries) {
  if (!timeSeries || timeSeries.length < 20) return { support: [], resistance: [] };
  const support = [], resistance = [];
  const range = 5;

  for (let i = range; i < timeSeries.length - range; i++) {
    let isHigh = true, isLow = true;
    for (let j = 1; j <= range; j++) {
      if (timeSeries[i - j].high >= timeSeries[i].high || timeSeries[i + j].high >= timeSeries[i].high) isHigh = false;
      if (timeSeries[i - j].low <= timeSeries[i].low || timeSeries[i + j].low <= timeSeries[i].low) isLow = false;
    }
    if (isHigh) resistance.push({ price: timeSeries[i].high, index: i });
    if (isLow) support.push({ price: timeSeries[i].low, index: i });
  }

  const dedup = (levels) => {
    const result = [];
    for (const lvl of levels) {
      if (!result.some(r => Math.abs(r.price - lvl.price) / lvl.price < 0.005)) result.push(lvl);
    }
    return result.slice(0, 4);
  };

  return { support: dedup(support), resistance: dedup(resistance) };
}

function calculateTrend(data) {
  let bull = 0, bear = 0;
  if (data.ema9 > data.ema21) bull += 15; else bear += 15;
  if (data.sma50 > data.sma200) bull += 20; else bear += 20;
  if (data.price > data.ema9) bull += 10; else bear += 10;
  if (data.price > data.sma50) bull += 10; else bear += 10;
  if (data.rsi > 50) bull += 10; else bear += 10;
  if (data.macd && data.macd.histogram > 0) bull += 15; else bear += 15;
  if (data.volume > data.avgVolume && data.priceChange >= 0) bull += 10; else bear += 10;

  const direction = bull > bear ? 'bullish' : bull < bear ? 'bearish' : 'neutral';
  const strength = direction === 'bullish' ? 50 + (bull / 90 * 50) : 50 - (bear / 90 * 50);
  return { strength: Math.round(Math.max(0, Math.min(100, strength))), direction };
}

async function broadcastToTabs(analysis) {
  const tabs = await chrome.tabs.query({ url: 'https://www.tradingview.com/*' });
  tabs.forEach(tab => {
    chrome.tabs.sendMessage(tab.id, { type: 'ANALYSIS_UPDATE', analysis }).catch(() => {});
  });
}

async function checkApiKeys() {
  const keys = await TradePulseAPI.getKeys();
  return !!(keys.twelveData);
}

// ─── Alarm for periodic refresh ─────────────────────────────
chrome.alarms.create('tradepulse-refresh', { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'tradepulse-refresh' && currentSymbol) {
    try {
      await runAnalysis(currentSymbol);
      // Check pending signal outcomes
      await checkPendingOutcomes();
    } catch (e) {
      console.error('[TradePulse] Auto-refresh failed:', e);
    }
  }
});

/**
 * Check signals that are old enough to evaluate outcome
 */
async function checkPendingOutcomes() {
  const pending = await TradePulseHistory.getPendingOutcomes();
  for (const sig of pending.slice(0, 3)) { // Max 3 per cycle to conserve API credits
    try {
      const data = await TradePulseAPI.fetchAllIndicators(sig.symbol, '5min');
      if (data?.price) {
        const age = Date.now() - sig.timestamp;
        const timeframe = age > 4 * 60 * 60 * 1000 ? '4h' : age > 60 * 60 * 1000 ? '1h' : '30m';
        await TradePulseHistory.updateOutcome(sig.id, sig.symbol, data.price, timeframe);
      }
    } catch (e) {
      // Skip — don't burn credits on failed outcome checks
    }
  }
}

// ─── Install event ──────────────────────────────────────────
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.tabs.create({ url: 'settings/settings.html' });
  }
});

console.log('[TradePulse] Background service worker initialized');
