/**
 * TradePulse — Signal History Manager
 * Stores and tracks signal outcomes for accuracy measurement.
 * Uses chrome.storage.local (no sync — too much data).
 */

const TradePulseHistory = {
  MAX_SIGNALS_PER_TICKER: 50,
  STORAGE_KEY: 'signalHistory',

  /**
   * Save a signal snapshot for later accuracy comparison
   */
  async saveSignal(analysis) {
    if (!analysis?.symbol || !analysis?.signals) return;

    const entry = {
      id: `${analysis.symbol}-${Date.now()}`,
      symbol: analysis.symbol,
      timestamp: Date.now(),
      price: analysis.price,
      signal: analysis.signals.label,
      score: analysis.signals.score,
      confidence: analysis.signals.confidence,
      interval: analysis.interval,
      // Outcome tracked later
      outcome: null,
      priceAfter30m: null,
      priceAfter1h: null,
      priceAfter4h: null
    };

    const history = await this.getHistory();
    const tickerHistory = history[analysis.symbol] || [];

    // Add new entry, cap at MAX
    tickerHistory.unshift(entry);
    if (tickerHistory.length > this.MAX_SIGNALS_PER_TICKER) {
      tickerHistory.length = this.MAX_SIGNALS_PER_TICKER;
    }

    history[analysis.symbol] = tickerHistory;
    await chrome.storage.local.set({ [this.STORAGE_KEY]: history });

    return entry;
  },

  /**
   * Update signal outcome with future price data
   */
  async updateOutcome(signalId, symbol, futurePrice, timeframe) {
    const history = await this.getHistory();
    const tickerHistory = history[symbol];
    if (!tickerHistory) return;

    const entry = tickerHistory.find(e => e.id === signalId);
    if (!entry) return;

    // Store future price for timeframe
    if (timeframe === '30m') entry.priceAfter30m = futurePrice;
    else if (timeframe === '1h') entry.priceAfter1h = futurePrice;
    else if (timeframe === '4h') entry.priceAfter4h = futurePrice;

    // Calculate outcome based on signal direction vs. price movement
    const targetPrice = entry.priceAfter1h || entry.priceAfter30m || futurePrice;
    if (targetPrice && entry.price) {
      const priceDelta = targetPrice - entry.price;
      const isBullish = entry.score > 0;
      const isBearish = entry.score < 0;

      if (isBullish && priceDelta > 0) entry.outcome = 'win';
      else if (isBearish && priceDelta < 0) entry.outcome = 'win';
      else if (Math.abs(priceDelta / entry.price) < 0.001) entry.outcome = 'neutral';
      else entry.outcome = 'loss';
    }

    history[symbol] = tickerHistory;
    await chrome.storage.local.set({ [this.STORAGE_KEY]: history });
  },

  /**
   * Get all signal history
   */
  async getHistory() {
    const result = await chrome.storage.local.get(this.STORAGE_KEY);
    return result[this.STORAGE_KEY] || {};
  },

  /**
   * Get history for a specific ticker
   */
  async getTickerHistory(symbol) {
    const history = await this.getHistory();
    return history[symbol] || [];
  },

  /**
   * Get accuracy stats for a ticker
   */
  async getAccuracy(symbol) {
    const signals = await this.getTickerHistory(symbol);
    const resolved = signals.filter(s => s.outcome);

    const wins = resolved.filter(s => s.outcome === 'win').length;
    const losses = resolved.filter(s => s.outcome === 'loss').length;
    const neutrals = resolved.filter(s => s.outcome === 'neutral').length;
    const total = resolved.length;
    const pending = signals.length - total;

    return {
      wins,
      losses,
      neutrals,
      total,
      pending,
      winRate: total > 0 ? Math.round((wins / total) * 100) : null,
      totalSignals: signals.length
    };
  },

  /**
   * Get signals that need outcome checking (older than 30 min, no outcome yet)
   */
  async getPendingOutcomes() {
    const history = await this.getHistory();
    const pending = [];
    const now = Date.now();
    const THIRTY_MIN = 30 * 60 * 1000;

    for (const [symbol, signals] of Object.entries(history)) {
      for (const sig of signals) {
        if (!sig.outcome && (now - sig.timestamp) > THIRTY_MIN) {
          pending.push(sig);
        }
      }
    }

    return pending;
  },

  /**
   * Clear history for a ticker or all
   */
  async clearHistory(symbol) {
    if (symbol) {
      const history = await this.getHistory();
      delete history[symbol];
      await chrome.storage.local.set({ [this.STORAGE_KEY]: history });
    } else {
      await chrome.storage.local.remove(this.STORAGE_KEY);
    }
  }
};
