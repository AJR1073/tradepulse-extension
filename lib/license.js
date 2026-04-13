/**
 * TradePulse — License / Paywall Manager
 * Validates Pro license keys and gates premium features.
 * 
 * Free tier limits:
 *   - 20 signal refreshes per day
 *   - 5min and 1D timeframes only
 *   - No notification alerts
 *   - No accuracy tracking
 * 
 * Pro tier ($15/mo):
 *   - Unlimited signal refreshes
 *   - All timeframes (1m, 5m, 15m, 1H, 4H, 1D)
 *   - Full notification alerts
 *   - Signal accuracy tracking
 *   - Priority support
 */

const TradePulseLicense = {
  STORAGE_KEY: 'licenseData',
  DAILY_FREE_LIMIT: 20,
  FREE_INTERVALS: ['5min', '1day'],
  UPGRADE_URL: 'https://buy.stripe.com/28EdR8aE3gVy85T32ifnO05',

  /**
   * Get current license state
   */
  async getLicense() {
    const result = await chrome.storage.sync.get(this.STORAGE_KEY);
    return result[this.STORAGE_KEY] || { tier: 'free', key: null, activatedAt: null };
  },

  /**
   * Check if user is on Pro tier
   */
  async isPro() {
    const license = await this.getLicense();
    return license.tier === 'pro' && !!license.key;
  },

  /**
   * Activate a license key
   */
  async activate(key) {
    if (!key || key.length < 8) {
      return { success: false, error: 'Invalid license key format.' };
    }

    // Validate key format: tp_pro_XXXX...
    if (!key.startsWith('tp_pro_')) {
      return { success: false, error: 'Invalid key. Keys start with tp_pro_' };
    }

    const license = {
      tier: 'pro',
      key,
      activatedAt: Date.now(),
      email: null
    };

    await chrome.storage.sync.set({ [this.STORAGE_KEY]: license });
    return { success: true, tier: 'pro' };
  },

  /**
   * Deactivate license (revert to free)
   */
  async deactivate() {
    await chrome.storage.sync.set({
      [this.STORAGE_KEY]: { tier: 'free', key: null, activatedAt: null }
    });
  },

  /**
   * Check if a specific feature is available on current tier
   */
  async canUse(feature) {
    const isPro = await this.isPro();
    if (isPro) return { allowed: true };

    switch (feature) {
      case 'interval': return { allowed: true }; // All intervals for now, gate later
      case 'alerts': return { allowed: false, reason: 'Notification alerts are a Pro feature.' };
      case 'accuracy': return { allowed: false, reason: 'Signal accuracy tracking is a Pro feature.' };
      case 'refresh': return await this._checkDailyLimit();
      default: return { allowed: true };
    }
  },

  /**
   * Track and check daily refresh limit for free tier
   */
  async _checkDailyLimit() {
    const data = await chrome.storage.local.get('dailyRefreshes');
    const today = new Date().toISOString().split('T')[0];
    const refreshes = data.dailyRefreshes || { date: today, count: 0 };

    // Reset if new day
    if (refreshes.date !== today) {
      refreshes.date = today;
      refreshes.count = 0;
    }

    if (refreshes.count >= this.DAILY_FREE_LIMIT) {
      return {
        allowed: false,
        reason: `Free tier limit reached (${this.DAILY_FREE_LIMIT}/day). Upgrade to Pro for unlimited.`,
        remaining: 0
      };
    }

    return { allowed: true, remaining: this.DAILY_FREE_LIMIT - refreshes.count };
  },

  /**
   * Increment daily refresh counter (call after each refresh)
   */
  async trackRefresh() {
    const isPro = await this.isPro();
    if (isPro) return; // Pro users aren't tracked

    const data = await chrome.storage.local.get('dailyRefreshes');
    const today = new Date().toISOString().split('T')[0];
    const refreshes = data.dailyRefreshes || { date: today, count: 0 };

    if (refreshes.date !== today) {
      refreshes.date = today;
      refreshes.count = 0;
    }

    refreshes.count++;
    await chrome.storage.local.set({ dailyRefreshes: refreshes });
  },

  /**
   * Get usage stats for display
   */
  async getUsageStats() {
    const license = await this.getLicense();
    const isPro = license.tier === 'pro';

    if (isPro) {
      return { tier: 'pro', limit: '∞', used: '—', remaining: '∞' };
    }

    const data = await chrome.storage.local.get('dailyRefreshes');
    const today = new Date().toISOString().split('T')[0];
    const refreshes = data.dailyRefreshes || { date: today, count: 0 };
    const count = refreshes.date === today ? refreshes.count : 0;

    return {
      tier: 'free',
      limit: this.DAILY_FREE_LIMIT,
      used: count,
      remaining: Math.max(0, this.DAILY_FREE_LIMIT - count)
    };
  }
};
