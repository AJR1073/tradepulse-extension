/**
 * TradePulse — Signal Confluence Engine
 * 
 * Calculates buy/sell signals from 6 technical indicators:
 * 1. RSI (14-period) — Overbought/Oversold
 * 2. MACD (12, 26, 9) — Momentum crossover
 * 3. VWAP — Price relative to volume-weighted average
 * 4. EMA Crossover (9/21) — Short-term trend
 * 5. SMA Trend (50/200) — Long-term trend (Golden/Death cross)
 * 6. Volume Analysis — Relative volume strength
 * 
 * Each indicator scores from -2 to +2.
 * Weighted sum produces final signal: Strong Buy → Strong Sell
 */

const TradePulseSignals = {

  // Indicator weights (must sum to ~1.0 for normalized scoring)
  WEIGHTS: {
    rsi: 0.18,
    macd: 0.22,
    vwap: 0.15,
    emaCross: 0.18,
    smaTrend: 0.15,
    volume: 0.12
  },

  /**
   * Calculate RSI signal score
   * @param {number} rsi - RSI value (0-100)
   * @returns {object} { score: -2 to +2, detail: string }
   */
  scoreRSI(rsi) {
    if (rsi === null || rsi === undefined) return { score: 0, detail: 'No data', raw: null };

    let score, detail;
    if (rsi <= 20) {
      score = 2;
      detail = `Deeply oversold (${rsi.toFixed(1)})`;
    } else if (rsi <= 30) {
      score = 1.5;
      detail = `Oversold (${rsi.toFixed(1)})`;
    } else if (rsi <= 40) {
      score = 0.5;
      detail = `Approaching oversold (${rsi.toFixed(1)})`;
    } else if (rsi <= 60) {
      score = 0;
      detail = `Neutral zone (${rsi.toFixed(1)})`;
    } else if (rsi <= 70) {
      score = -0.5;
      detail = `Approaching overbought (${rsi.toFixed(1)})`;
    } else if (rsi <= 80) {
      score = -1.5;
      detail = `Overbought (${rsi.toFixed(1)})`;
    } else {
      score = -2;
      detail = `Deeply overbought (${rsi.toFixed(1)})`;
    }

    return { score, detail, raw: rsi };
  },

  /**
   * Calculate MACD signal score
   * @param {object} macd - { macd, signal, histogram }
   * @returns {object} { score: -2 to +2, detail: string }
   */
  scoreMACD(macd) {
    if (!macd || macd.macd === undefined) return { score: 0, detail: 'No data', raw: null };

    const { macd: macdLine, signal: signalLine, histogram } = macd;
    let score = 0;
    const details = [];

    // MACD above signal = bullish, below = bearish
    if (macdLine > signalLine) {
      score += 1;
      details.push('MACD above signal');
    } else {
      score -= 1;
      details.push('MACD below signal');
    }

    // Histogram direction (momentum)
    if (histogram > 0 && histogram > 0) {
      score += 0.5;
      details.push('Positive momentum');
    } else if (histogram < 0) {
      score -= 0.5;
      details.push('Negative momentum');
    }

    // MACD above/below zero line
    if (macdLine > 0) {
      score += 0.5;
      details.push('Above zero');
    } else {
      score -= 0.5;
      details.push('Below zero');
    }

    score = Math.max(-2, Math.min(2, score));
    return { score, detail: details.join(' · '), raw: macd };
  },

  /**
   * Calculate VWAP signal score
   * @param {number} price - Current price
   * @param {number} vwap - Current VWAP
   * @returns {object}
   */
  scoreVWAP(price, vwap) {
    if (!price || !vwap) return { score: 0, detail: 'No data', raw: null };

    const deviation = ((price - vwap) / vwap) * 100;
    let score, detail;

    if (deviation > 2) {
      score = -1.5;
      detail = `${deviation.toFixed(2)}% above VWAP — extended`;
    } else if (deviation > 0.5) {
      score = 0.5;
      detail = `${deviation.toFixed(2)}% above VWAP — bullish`;
    } else if (deviation > -0.5) {
      score = 0;
      detail = `At VWAP — neutral`;
    } else if (deviation > -2) {
      score = 0.5;
      detail = `${Math.abs(deviation).toFixed(2)}% below VWAP — potential bounce`;
    } else {
      score = -1.5;
      detail = `${Math.abs(deviation).toFixed(2)}% below VWAP — weakness`;
    }

    return { score, detail, raw: { price, vwap, deviation } };
  },

  /**
   * Calculate EMA Crossover signal (9/21)
   * @param {number} ema9 - 9-period EMA
   * @param {number} ema21 - 21-period EMA
   * @param {number} price - Current price
   * @returns {object}
   */
  scoreEMACross(ema9, ema21, price) {
    if (!ema9 || !ema21 || !price) return { score: 0, detail: 'No data', raw: null };

    let score = 0;
    const details = [];
    const spread = ((ema9 - ema21) / ema21) * 100;

    // EMA9 above/below EMA21
    if (ema9 > ema21) {
      score += 1;
      details.push(`EMA9 > EMA21 (${spread.toFixed(2)}%)`);
    } else {
      score -= 1;
      details.push(`EMA9 < EMA21 (${spread.toFixed(2)}%)`);
    }

    // Price relative to EMAs
    if (price > ema9 && price > ema21) {
      score += 1;
      details.push('Price above both EMAs');
    } else if (price < ema9 && price < ema21) {
      score -= 1;
      details.push('Price below both EMAs');
    } else {
      details.push('Price between EMAs');
    }

    score = Math.max(-2, Math.min(2, score));
    return { score, detail: details.join(' · '), raw: { ema9, ema21, spread } };
  },

  /**
   * Calculate SMA Trend signal (50/200 — Golden/Death Cross)
   * @param {number} sma50 - 50-period SMA
   * @param {number} sma200 - 200-period SMA
   * @param {number} price - Current price
   * @returns {object}
   */
  scoreSMATrend(sma50, sma200, price) {
    if (!sma50 || !sma200 || !price) return { score: 0, detail: 'No data', raw: null };

    let score = 0;
    const details = [];

    // Golden cross vs death cross
    if (sma50 > sma200) {
      score += 1;
      details.push('Golden Cross (SMA50 > SMA200)');
    } else {
      score -= 1;
      details.push('Death Cross (SMA50 < SMA200)');
    }

    // Price relative to SMAs
    if (price > sma50) {
      score += 0.5;
      details.push('Above SMA50');
    } else {
      score -= 0.5;
      details.push('Below SMA50');
    }

    if (price > sma200) {
      score += 0.5;
      details.push('Above SMA200');
    } else {
      score -= 0.5;
      details.push('Below SMA200');
    }

    score = Math.max(-2, Math.min(2, score));
    return { score, detail: details.join(' · '), raw: { sma50, sma200 } };
  },

  /**
   * Calculate Volume analysis score
   * @param {number} currentVol - Current volume
   * @param {number} avgVol - Average volume (20-day)
   * @param {number} priceChange - Price change percentage
   * @returns {object}
   */
  scoreVolume(currentVol, avgVol, priceChange) {
    if (!currentVol || !avgVol) return { score: 0, detail: 'No data', raw: null };

    const relativeVol = currentVol / avgVol;
    let score = 0;
    const details = [];

    if (relativeVol > 2) {
      // Extremely high volume
      score = priceChange >= 0 ? 2 : -2;
      details.push(`Extreme volume (${relativeVol.toFixed(1)}x avg)`);
    } else if (relativeVol > 1.5) {
      score = priceChange >= 0 ? 1.5 : -1.5;
      details.push(`High volume (${relativeVol.toFixed(1)}x avg)`);
    } else if (relativeVol > 0.8) {
      score = priceChange >= 0 ? 0.5 : -0.5;
      details.push(`Normal volume (${relativeVol.toFixed(1)}x avg)`);
    } else {
      score = 0;
      details.push(`Low volume (${relativeVol.toFixed(1)}x avg) — weak move`);
    }

    details.push(priceChange >= 0 ? 'Price up' : 'Price down');
    return { score, detail: details.join(' · '), raw: { currentVol, avgVol, relativeVol } };
  },

  /**
   * Calculate overall confluence signal
   * @param {object} data - Market data with all indicator values
   * @returns {object} Full signal analysis
   */
  calculateConfluence(data) {
    const indicators = {
      rsi: this.scoreRSI(data.rsi),
      macd: this.scoreMACD(data.macd),
      vwap: this.scoreVWAP(data.price, data.vwap),
      emaCross: this.scoreEMACross(data.ema9, data.ema21, data.price),
      smaTrend: this.scoreSMATrend(data.sma50, data.sma200, data.price),
      volume: this.scoreVolume(data.volume, data.avgVolume, data.priceChange)
    };

    // Calculate weighted score
    let totalScore = 0;
    let totalWeight = 0;
    const breakdown = [];

    Object.entries(indicators).forEach(([key, indicator]) => {
      const weight = this.WEIGHTS[key];
      const weightedScore = indicator.score * weight;
      totalScore += weightedScore;
      totalWeight += weight;

      breakdown.push({
        name: this.getIndicatorName(key),
        key,
        score: indicator.score,
        weightedScore,
        weight,
        detail: indicator.detail,
        raw: indicator.raw
      });
    });

    // Normalize to -10 to +10 scale
    const normalizedScore = (totalScore / totalWeight) * 5;

    // Count bullish/bearish/neutral
    const bullishCount = breakdown.filter(b => b.score > 0.5).length;
    const bearishCount = breakdown.filter(b => b.score < -0.5).length;
    const neutralCount = breakdown.filter(b => Math.abs(b.score) <= 0.5).length;

    return {
      score: normalizedScore,
      label: TradePulseUtils.getSignalLabel(normalizedScore),
      color: TradePulseUtils.getSignalColor(normalizedScore),
      confidence: TradePulseUtils.getConfidence(normalizedScore),
      cssClass: TradePulseUtils.getSignalClass(normalizedScore),
      breakdown,
      summary: {
        bullish: bullishCount,
        bearish: bearishCount,
        neutral: neutralCount
      },
      timestamp: new Date().toISOString()
    };
  },

  /**
   * Get human-readable indicator name
   */
  getIndicatorName(key) {
    const names = {
      rsi: 'RSI (14)',
      macd: 'MACD (12,26,9)',
      vwap: 'VWAP',
      emaCross: 'EMA Cross (9/21)',
      smaTrend: 'SMA Trend (50/200)',
      volume: 'Volume'
    };
    return names[key] || key;
  },

  /**
   * Identify support and resistance levels from price data
   * @param {Array} prices - Array of {high, low, close, volume} candles
   * @returns {object} { support: [], resistance: [] }
   */
  findKeyLevels(prices) {
    if (!prices || prices.length < 20) return { support: [], resistance: [] };

    const pivotRange = 5;
    const support = [];
    const resistance = [];

    for (let i = pivotRange; i < prices.length - pivotRange; i++) {
      const current = prices[i];
      let isSwingHigh = true;
      let isSwingLow = true;

      for (let j = 1; j <= pivotRange; j++) {
        if (prices[i - j].high >= current.high || prices[i + j].high >= current.high) {
          isSwingHigh = false;
        }
        if (prices[i - j].low <= current.low || prices[i + j].low <= current.low) {
          isSwingLow = false;
        }
      }

      if (isSwingHigh) {
        resistance.push({
          price: current.high,
          strength: this._calculateLevelStrength(current.high, prices, 'resistance'),
          index: i
        });
      }
      if (isSwingLow) {
        support.push({
          price: current.low,
          strength: this._calculateLevelStrength(current.low, prices, 'support'),
          index: i
        });
      }
    }

    // Deduplicate nearby levels (within 0.5%)
    const dedup = (levels) => {
      const sorted = levels.sort((a, b) => b.strength - a.strength);
      const result = [];
      for (const level of sorted) {
        const isDuplicate = result.some(r => Math.abs(r.price - level.price) / level.price < 0.005);
        if (!isDuplicate) result.push(level);
      }
      return result.slice(0, 5); // Top 5 levels
    };

    return {
      support: dedup(support),
      resistance: dedup(resistance)
    };
  },

  /**
   * Calculate strength of a price level
   */
  _calculateLevelStrength(price, candles, type) {
    let touches = 0;
    const threshold = price * 0.003; // 0.3% tolerance

    candles.forEach(candle => {
      const testPrice = type === 'support' ? candle.low : candle.high;
      if (Math.abs(testPrice - price) <= threshold) touches++;
    });

    return touches;
  },

  /**
   * Calculate trend strength (0-100)
   */
  calculateTrendStrength(data) {
    if (!data) return { strength: 0, direction: 'neutral' };

    let strength = 50; // Start neutral
    let bullPoints = 0;
    let bearPoints = 0;

    // EMA alignment
    if (data.ema9 > data.ema21) bullPoints += 15;
    else bearPoints += 15;

    // SMA alignment
    if (data.sma50 > data.sma200) bullPoints += 20;
    else bearPoints += 20;

    // Price position
    if (data.price > data.ema9) bullPoints += 10;
    else bearPoints += 10;

    if (data.price > data.sma50) bullPoints += 10;
    else bearPoints += 10;

    // RSI direction
    if (data.rsi > 50) bullPoints += 10;
    else bearPoints += 10;

    // MACD
    if (data.macd && data.macd.histogram > 0) bullPoints += 15;
    else bearPoints += 15;

    // Volume confirmation
    if (data.volume > data.avgVolume) {
      if (data.priceChange >= 0) bullPoints += 10;
      else bearPoints += 10;
    }

    const direction = bullPoints > bearPoints ? 'bullish' : bullPoints < bearPoints ? 'bearish' : 'neutral';
    strength = direction === 'bullish' ? 50 + (bullPoints / 90 * 50) : 50 - (bearPoints / 90 * 50);

    return {
      strength: Math.round(Math.max(0, Math.min(100, strength))),
      direction,
      bullPoints,
      bearPoints
    };
  }
};

if (typeof window !== 'undefined') {
  window.TradePulseSignals = TradePulseSignals;
}
