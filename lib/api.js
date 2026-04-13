/**
 * TradePulse — API Abstraction Layer
 * Handles Twelve Data and Finnhub API requests with rate limiting and caching.
 */

const TradePulseAPI = {
  TWELVE_DATA_BASE: 'https://api.twelvedata.com',
  FINNHUB_BASE: 'https://finnhub.io/api/v1',

  cache: new Map(),
  CACHE_TTL: 60000, // 1 minute cache

  /**
   * Get API keys from chrome.storage
   */
  async getKeys() {
    const result = await chrome.storage.sync.get(['twelveDataKey', 'finnhubKey']);
    return {
      twelveData: result.twelveDataKey || '',
      finnhub: result.finnhubKey || ''
    };
  },

  /**
   * Cached fetch wrapper
   */
  async cachedFetch(url, cacheKey) {
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {
      return cached.data;
    }

    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      
      if (data.status === 'error' || data.code) {
        throw new Error(data.message || 'API Error');
      }

      this.cache.set(cacheKey, { data, timestamp: Date.now() });
      return data;
    } catch (err) {
      console.error(`[TradePulse API] ${cacheKey}:`, err.message);
      return null;
    }
  },

  /**
   * Fetch real-time quote from Twelve Data
   */
  async getQuote(symbol) {
    const keys = await this.getKeys();
    if (!keys.twelveData) return null;

    const url = `${this.TWELVE_DATA_BASE}/quote?symbol=${symbol}&apikey=${keys.twelveData}`;
    return this.cachedFetch(url, `quote:${symbol}`);
  },

  /**
   * Fetch RSI indicator
   */
  async getRSI(symbol, interval = '5min', period = 14) {
    const keys = await this.getKeys();
    if (!keys.twelveData) return null;

    const url = `${this.TWELVE_DATA_BASE}/rsi?symbol=${symbol}&interval=${interval}&time_period=${period}&apikey=${keys.twelveData}`;
    const data = await this.cachedFetch(url, `rsi:${symbol}:${interval}`);
    if (data && data.values && data.values.length > 0) {
      return parseFloat(data.values[0].rsi);
    }
    return null;
  },

  /**
   * Fetch MACD indicator
   */
  async getMACD(symbol, interval = '5min') {
    const keys = await this.getKeys();
    if (!keys.twelveData) return null;

    const url = `${this.TWELVE_DATA_BASE}/macd?symbol=${symbol}&interval=${interval}&fast_period=12&slow_period=26&signal_period=9&apikey=${keys.twelveData}`;
    const data = await this.cachedFetch(url, `macd:${symbol}:${interval}`);
    if (data && data.values && data.values.length > 0) {
      return {
        macd: parseFloat(data.values[0].macd),
        signal: parseFloat(data.values[0].macd_signal),
        histogram: parseFloat(data.values[0].macd_hist)
      };
    }
    return null;
  },

  /**
   * Fetch EMA values
   */
  async getEMA(symbol, interval = '5min', period = 9) {
    const keys = await this.getKeys();
    if (!keys.twelveData) return null;

    const url = `${this.TWELVE_DATA_BASE}/ema?symbol=${symbol}&interval=${interval}&time_period=${period}&apikey=${keys.twelveData}`;
    const data = await this.cachedFetch(url, `ema${period}:${symbol}:${interval}`);
    if (data && data.values && data.values.length > 0) {
      return parseFloat(data.values[0].ema);
    }
    return null;
  },

  /**
   * Fetch SMA values
   */
  async getSMA(symbol, interval = '1day', period = 50) {
    const keys = await this.getKeys();
    if (!keys.twelveData) return null;

    const url = `${this.TWELVE_DATA_BASE}/sma?symbol=${symbol}&interval=${interval}&time_period=${period}&apikey=${keys.twelveData}`;
    const data = await this.cachedFetch(url, `sma${period}:${symbol}:${interval}`);
    if (data && data.values && data.values.length > 0) {
      return parseFloat(data.values[0].sma);
    }
    return null;
  },

  /**
   * Fetch VWAP
   */
  async getVWAP(symbol, interval = '5min') {
    const keys = await this.getKeys();
    if (!keys.twelveData) return null;

    const url = `${this.TWELVE_DATA_BASE}/vwap?symbol=${symbol}&interval=${interval}&apikey=${keys.twelveData}`;
    const data = await this.cachedFetch(url, `vwap:${symbol}:${interval}`);
    if (data && data.values && data.values.length > 0) {
      return parseFloat(data.values[0].vwap);
    }
    return null;
  },

  /**
   * Fetch time series for support/resistance calculation
   */
  async getTimeSeries(symbol, interval = '1day', outputSize = 60) {
    const keys = await this.getKeys();
    if (!keys.twelveData) return null;

    const url = `${this.TWELVE_DATA_BASE}/time_series?symbol=${symbol}&interval=${interval}&outputsize=${outputSize}&apikey=${keys.twelveData}`;
    const data = await this.cachedFetch(url, `ts:${symbol}:${interval}`);
    if (data && data.values) {
      return data.values.map(v => ({
        datetime: v.datetime,
        open: parseFloat(v.open),
        high: parseFloat(v.high),
        low: parseFloat(v.low),
        close: parseFloat(v.close),
        volume: parseInt(v.volume)
      }));
    }
    return null;
  },

  /**
   * Normalize symbol for Twelve Data API.
   * TradingView: BTCUSD → Twelve Data: BTC/USD
   */
  normalizeSymbol(symbol) {
    const fiatSuffixes = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'USDT'];
    for (const fiat of fiatSuffixes) {
      if (symbol.length > fiat.length && symbol.endsWith(fiat)) {
        return symbol.slice(0, -fiat.length) + '/' + fiat;
      }
    }
    return symbol;
  },

  /**
   * Fetch all indicator data for a symbol (max 8 calls to stay within free tier limit)
   */
  async fetchAllIndicators(symbol, interval = '5min') {
    const keys = await this.getKeys();
    if (!keys.twelveData) return null;

    const apiSymbol = this.normalizeSymbol(symbol);

    const [quote, rsi, macd, ema9, ema21, sma50, sma200, vwap] = await Promise.all([
      this._getQuote(apiSymbol, keys),
      this._getRSI(apiSymbol, interval, 14, keys),
      this._getMACD(apiSymbol, interval, keys),
      this._getEMA(apiSymbol, interval, 9, keys),
      this._getEMA(apiSymbol, interval, 21, keys),
      this._getSMA(apiSymbol, '1day', 50, keys),
      this._getSMA(apiSymbol, '1day', 200, keys),
      this._getVWAP(apiSymbol, interval, keys)
    ]);

    const price = quote ? parseFloat(quote.close) : null;
    const prevClose = quote ? parseFloat(quote.previous_close) : null;
    const priceChange = price && prevClose ? ((price - prevClose) / prevClose * 100) : 0;
    const volume = quote ? parseInt(quote.volume) : null;
    const avgVolume = quote ? parseInt(quote.average_volume) : null;

    return {
      symbol,
      interval,
      price,
      open: quote ? parseFloat(quote.open) : null,
      high: quote ? parseFloat(quote.high) : null,
      low: quote ? parseFloat(quote.low) : null,
      prevClose,
      priceChange,
      percentChange: quote ? parseFloat(quote.percent_change) : null,
      volume,
      avgVolume,
      rsi,
      macd,
      vwap,
      ema9,
      ema21,
      sma50,
      sma200,
      timeSeries: null, // Deferred — fetched separately to stay within rate limits
      exchange: quote ? quote.exchange : null,
      name: quote ? quote.name : symbol,
      timestamp: new Date().toISOString()
    };
  },

  // ─── Internal methods (keys passed in to avoid redundant storage reads) ───

  async _getQuote(symbol, keys) {
    const url = `${this.TWELVE_DATA_BASE}/quote?symbol=${symbol}&apikey=${keys.twelveData}`;
    return this.cachedFetch(url, `quote:${symbol}`);
  },

  async _getRSI(symbol, interval, period, keys) {
    const url = `${this.TWELVE_DATA_BASE}/rsi?symbol=${symbol}&interval=${interval}&time_period=${period}&apikey=${keys.twelveData}`;
    const data = await this.cachedFetch(url, `rsi:${symbol}:${interval}`);
    return data?.values?.[0] ? parseFloat(data.values[0].rsi) : null;
  },

  async _getMACD(symbol, interval, keys) {
    const url = `${this.TWELVE_DATA_BASE}/macd?symbol=${symbol}&interval=${interval}&fast_period=12&slow_period=26&signal_period=9&apikey=${keys.twelveData}`;
    const data = await this.cachedFetch(url, `macd:${symbol}:${interval}`);
    return data?.values?.[0] ? {
      macd: parseFloat(data.values[0].macd),
      signal: parseFloat(data.values[0].macd_signal),
      histogram: parseFloat(data.values[0].macd_hist)
    } : null;
  },

  async _getEMA(symbol, interval, period, keys) {
    const url = `${this.TWELVE_DATA_BASE}/ema?symbol=${symbol}&interval=${interval}&time_period=${period}&apikey=${keys.twelveData}`;
    const data = await this.cachedFetch(url, `ema${period}:${symbol}:${interval}`);
    return data?.values?.[0] ? parseFloat(data.values[0].ema) : null;
  },

  async _getSMA(symbol, interval, period, keys) {
    const url = `${this.TWELVE_DATA_BASE}/sma?symbol=${symbol}&interval=${interval}&time_period=${period}&apikey=${keys.twelveData}`;
    const data = await this.cachedFetch(url, `sma${period}:${symbol}:${interval}`);
    return data?.values?.[0] ? parseFloat(data.values[0].sma) : null;
  },

  async _getVWAP(symbol, interval, keys) {
    const url = `${this.TWELVE_DATA_BASE}/vwap?symbol=${symbol}&interval=${interval}&apikey=${keys.twelveData}`;
    const data = await this.cachedFetch(url, `vwap:${symbol}:${interval}`);
    return data?.values?.[0] ? parseFloat(data.values[0].vwap) : null;
  },

  /**
   * Fetch Finnhub quote (backup)
   */
  async getFinnhubQuote(symbol) {
    const keys = await this.getKeys();
    if (!keys.finnhub) return null;

    const url = `${this.FINNHUB_BASE}/quote?symbol=${symbol}&token=${keys.finnhub}`;
    return this.cachedFetch(url, `fh:quote:${symbol}`);
  },

  /**
   * Clear cache
   */
  clearCache() {
    this.cache.clear();
  }
};
