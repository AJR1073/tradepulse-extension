# ⚡ TradePulse — Smart Trading Signals for TradingView

A powerful Chrome extension that overlays real-time buy/sell signals, technical indicator confluence, and trend analysis directly on TradingView charts. Built with a premium glassmorphism UI and Stripe-powered Pro tier.

![TradePulse](icons/icon128.png)

## 🎯 Features

### Signal Confluence Engine
- **6 Technical Indicators** scored and weighted for a unified signal
  - RSI (14-period) — Overbought/Oversold detection
  - MACD (12, 26, 9) — Momentum crossover analysis
  - VWAP — Price relative to volume-weighted average
  - EMA Crossover (9/21) — Short-term trend
  - SMA Trend (50/200) — Golden/Death cross detection
  - Volume Analysis — Relative volume strength

### Signal Strength Rating
- **Strong Buy** → **Buy** → **Neutral** → **Sell** → **Strong Sell**
- Confidence percentage based on indicator agreement
- Visual signal meter with animated needle

### Multi-Timeframe Analysis
- Switch between 1m, 5m, 15m, 1H, 4H, and 1D timeframes
- Independent signal calculation per timeframe

### Key Levels Detection
- Automatic support and resistance identification
- Swing high/low detection with strength scoring
- De-duplicated level clustering

### Trend Strength Meter
- Visual gauge showing current trend direction and strength
- Bullish/Bearish/Neutral classification

### Signal Accuracy Tracking
- Stores last 50 signals per ticker in local storage
- Tracks win/loss outcomes (30m, 1h, 4h lookback)
- Displays win rate percentage in the panel
- Auto-evaluates pending signals on 1-minute alarm

### Notification Alerts
- **RSI Oversold/Overbought** — Configurable thresholds (default 30/70)
- **Strong Signal** — Fires when score exceeds threshold (default ±6)
- **Signal Direction Change** — Alerts on BUY↔SELL flips
- All thresholds configurable in Settings with inline controls

### Pro Tier ($15/mo)
- Unlimited signal refreshes (free: 20/day)
- All timeframes unlocked
- Full notification alerts
- Signal accuracy tracking
- Priority support
- [Upgrade to Pro →](https://buy.stripe.com/28EdR8aE3gVy85T32ifnO05)

### Premium UI
- Dark glassmorphism design matching TradingView's aesthetic
- Draggable panel with collapse/expand
- Animated signal updates
- Responsive popup with quick signal summary

## 🚀 Installation

1. Clone this repository:
   ```bash
   git clone https://github.com/AJR1073/tradepulse-extension.git
   ```
2. Open Chrome → `chrome://extensions/`
3. Enable **Developer mode** (toggle in top right)
4. Click **Load unpacked** → select the project folder
5. Click the ⚡ icon → **Settings** to configure API keys

## 🔑 API Keys Required

### Twelve Data (Required)
- **Free tier**: 800 requests/day, 8 per minute
- Get your key: [twelvedata.com/apikey](https://twelvedata.com/apikey)

### Finnhub (Optional)
- **Free tier**: 60 requests/minute
- Get your key: [finnhub.io/register](https://finnhub.io/register)

## 📁 Project Structure

```
tradinghelper_Extension/
├── .env                     # API key template (not committed)
├── .gitignore               # Git ignore rules
├── manifest.json            # Chrome Extension Manifest V3
├── background.js            # Service worker — API orchestration + alerts
├── content.js               # TradingView injection — ticker detection + panel
├── popup/
│   ├── popup.html           # Quick signal popup
│   ├── popup.js
│   └── popup.css
├── settings/
│   ├── settings.html        # API keys + preferences + Pro license
│   ├── settings.js
│   └── settings.css
├── panel/
│   └── panel.css            # Injected dashboard styles
├── lib/
│   ├── api.js               # Twelve Data + Finnhub API layer
│   ├── history.js           # Signal history + accuracy tracking
│   ├── license.js           # Pro tier license + paywall gating
│   ├── signals.js           # Confluence scoring engine
│   └── utils.js             # Formatting + DOM helpers
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── doc/
    ├── prd.md               # Product requirements document
    └── extensions            # Multi-extension roadmap notes
```

## ⚙️ How Signal Scoring Works

Each indicator produces a score from **-2** (strongly bearish) to **+2** (strongly bullish):

| Indicator | Weight | Bullish Signal | Bearish Signal |
|-----------|--------|----------------|----------------|
| RSI (14) | 18% | RSI ≤ 30 (oversold) | RSI ≥ 70 (overbought) |
| MACD | 22% | MACD above signal + positive histogram | MACD below signal |
| VWAP | 15% | Price above VWAP | Price extended below |
| EMA Cross | 18% | EMA9 > EMA21 + price above | EMA9 < EMA21 |
| SMA Trend | 15% | Golden cross (50 > 200) | Death cross |
| Volume | 12% | High volume + price up | High volume + price down |

Weighted scores are summed and normalized to a **-10 to +10** scale:
- **≥ 6**: Strong Buy
- **≥ 2**: Buy
- **-2 to 2**: Neutral
- **≤ -2**: Sell
- **≤ -6**: Strong Sell

## 💰 Monetization

| Feature | Free | Pro ($15/mo) |
|---------|------|-------------|
| Signal refreshes | 20/day | Unlimited |
| Timeframes | 5m, 1D | All (1m–1D) |
| Notifications | ❌ | ✅ |
| Accuracy tracking | ❌ | ✅ |
| Support | Community | Priority |

## 🛡️ Privacy

- API keys stored locally in Chrome's sync storage
- Signal history stored locally in Chrome's local storage
- No data sent to third-party servers except market data APIs
- No user tracking or analytics

## 📄 License

MIT License — free to use, modify, and distribute.
