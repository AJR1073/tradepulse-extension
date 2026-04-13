/**
 * TradePulse — Utility Functions
 */

const TradePulseUtils = {
  /**
   * Format a number with commas and decimal places
   */
  formatNumber(num, decimals = 2) {
    if (num === null || num === undefined || isNaN(num)) return '—';
    return Number(num).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  },

  /**
   * Format price based on magnitude
   */
  formatPrice(price) {
    if (price === null || price === undefined || isNaN(price)) return '—';
    const p = Number(price);
    if (p >= 1000) return this.formatNumber(p, 2);
    if (p >= 1) return this.formatNumber(p, 2);
    if (p >= 0.01) return this.formatNumber(p, 4);
    return this.formatNumber(p, 6);
  },

  /**
   * Format volume (e.g., 1.2M, 450K)
   */
  formatVolume(vol) {
    if (!vol || isNaN(vol)) return '—';
    const v = Number(vol);
    if (v >= 1e9) return (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return (v / 1e6).toFixed(2) + 'M';
    if (v >= 1e3) return (v / 1e3).toFixed(1) + 'K';
    return v.toString();
  },

  /**
   * Format percentage
   */
  formatPercent(pct, decimals = 1) {
    if (pct === null || pct === undefined || isNaN(pct)) return '—';
    const sign = pct >= 0 ? '+' : '';
    return `${sign}${Number(pct).toFixed(decimals)}%`;
  },

  /**
   * Get signal color based on score (-10 to +10)
   */
  getSignalColor(score) {
    if (score >= 6) return '#00e676';      // Strong Buy — bright green
    if (score >= 2) return '#69f0ae';      // Buy — light green
    if (score > -2) return '#ffb74d';      // Neutral — amber
    if (score > -6) return '#ff5252';      // Sell — red
    return '#d50000';                       // Strong Sell — deep red
  },

  /**
   * Get signal label from score
   */
  getSignalLabel(score) {
    if (score >= 6) return 'STRONG BUY';
    if (score >= 2) return 'BUY';
    if (score > -2) return 'NEUTRAL';
    if (score > -6) return 'SELL';
    return 'STRONG SELL';
  },

  /**
   * Get signal confidence percentage from score
   */
  getConfidence(score) {
    return Math.min(100, Math.round(Math.abs(score) * 10));
  },

  /**
   * Get CSS class for signal type
   */
  getSignalClass(score) {
    if (score >= 6) return 'tp-strong-buy';
    if (score >= 2) return 'tp-buy';
    if (score > -2) return 'tp-neutral';
    if (score > -6) return 'tp-sell';
    return 'tp-strong-sell';
  },

  /**
   * Get indicator status icon
   */
  getIndicatorIcon(value) {
    if (value >= 1) return '▲';
    if (value > -1) return '◆';
    return '▼';
  },

  /**
   * Get indicator status class
   */
  getIndicatorClass(value) {
    if (value >= 1) return 'bullish';
    if (value > -1) return 'neutral';
    return 'bearish';
  },

  /**
   * Debounce function calls
   */
  debounce(fn, delay) {
    let timer;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  },

  /**
   * Simple throttle
   */
  throttle(fn, limit) {
    let waiting = false;
    return function (...args) {
      if (!waiting) {
        fn.apply(this, args);
        waiting = true;
        setTimeout(() => { waiting = false; }, limit);
      }
    };
  },

  /**
   * Relative time string
   */
  timeAgo(timestamp) {
    const seconds = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000);
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  },

  /**
   * Create DOM element with attributes
   */
  createElement(tag, attrs = {}, children = []) {
    const el = document.createElement(tag);
    Object.entries(attrs).forEach(([key, val]) => {
      if (key === 'className') el.className = val;
      else if (key === 'textContent') el.textContent = val;
      else if (key === 'innerHTML') el.innerHTML = val;
      else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), val);
      else el.setAttribute(key, val);
    });
    children.forEach(child => {
      if (typeof child === 'string') el.appendChild(document.createTextNode(child));
      else if (child) el.appendChild(child);
    });
    return el;
  }
};

// Make available globally for content scripts
if (typeof window !== 'undefined') {
  window.TradePulseUtils = TradePulseUtils;
}
