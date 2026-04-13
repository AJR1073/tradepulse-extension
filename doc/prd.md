# TradePulse — Product Requirements Document (PRD)

> **Version:** 2.0 · **Date:** 2026-04-12 · **Status:** Draft

---

## 1. Vision

TradePulse is a Manifest V3 Chrome extension that gives traders a decision-grade "heads-up display" overlaid directly on TradingView charts. It calculates a weighted confluence score from 6 technical indicators—via the Twelve Data and Finnhub APIs—and presents an actionable **Strong Buy / Buy / Neutral / Sell / Strong Sell** signal with confidence percentage, trend strength, and support/resistance levels.

The extension is designed as the first product in a broader suite of **monetizable trading Chrome extensions** (documented in `doc/extensions`), including a prediction-market arbitrage tool ("Alpha Oracle").

---

## 2. Competitor Analysis — Arbs.xyz

Key takeaways from reviewing arbs.xyz (the leading prediction-market arbitrage finder):

| Feature | Arbs.xyz | TradePulse (Ours) |
|---------|----------|-------------------|
| **Core Value** | Cross-market arbitrage detection (Polymarket ↔ Kalshi ↔ Opinion) | Technical indicator confluence for equities/crypto on TradingView |
| **Pricing** | Subscription gated ("Get Access" CTA) | Free w/ API key; premium tier planned |
| **UX** | Standalone web dashboard | Browser extension overlay — zero context-switching |
| **Data Sources** | Polymarket, Kalshi, Opinion APIs | Twelve Data, Finnhub |
| **Social Proof** | Verified P&L testimonials ($4.8K–$16K), 42 arbs/hour | N/A (v1 launch) |
| **Risk Tools** | Fee-adjusted spread calculation, resolution time tracking | Trend strength gauge, support/resistance |

**Lessons to adopt:**
- **Verified results UI** — show historical signal accuracy once we have data
- **Live data replay** — animated chart replay of past signals for marketing
- **Spread-style cards** — clean, dark, card-based UI for signal breakdown (already implemented in our glassmorphism panel)
- **Resolution time** — add "time to target" estimates to our signals

---

## 3. Target Users

| Persona | Behavior | Willingness to Pay |
|---------|----------|-------------------|
| **Retail Day Traders** | Trade 5–20x/day on TradingView, use RSI/MACD manually | $15–30/mo for automated confluence |
| **Swing Traders** | Check multi-timeframe charts 2–3x/day | $10–20/mo for trend + S/R alerts |
| **Crypto Traders** | High volatility, need fast signals | $20–40/mo for speed-critical signals |
| **Prediction Market Traders** (future) | Exploit cross-platform pricing gaps | $50–100/mo for arbitrage detection |

---

## 4. Core Features (v1.0 — Current)

### 4.1 Signal Confluence Engine
- **6 Indicators:** RSI(14), MACD(12,26,9), VWAP, EMA(9/21 crossover), SMA(50/200 trend), Volume vs. 20-period average
- **Weighted Scoring:** Each indicator scores -2 to +2, weights sum to 1.0, normalized to -10 to +10
- **Output:** Signal label, confidence %, individual indicator breakdown

### 4.2 TradingView Overlay
- **Ticker Detection:** URL path, page title, and DOM element scraping
- **Draggable Panel:** Dark glassmorphism sidebar injected into TradingView
- **Components:** Signal badge, confidence meter, indicator cards, trend gauge, S/R levels

### 4.3 Multi-Timeframe Support
- Selectable: 1min, 5min, 15min, 1H, 4H, 1D
- Timeframe selector in panel header

### 4.4 Background Orchestration
- Service worker handles all API calls (avoids CORS in content script)
- 1-minute cache TTL to respect Twelve Data rate limits (800 req/day)
- Chrome Alarms API for 60-second auto-refresh

### 4.5 Settings Page
- API key input & validation
- Indicator weight configuration
- Refresh rate, notification preferences
- Dark-themed glassmorphism UI

### 4.6 Popup
- Quick signal summary when clicking the extension icon
- Current ticker, signal, confidence, and link to full panel

---

## 5. Technical Architecture

```
┌─────────────────────────────────────────────────┐
│                  Chrome Extension                │
│                                                  │
│  ┌──────────┐  ┌──────────┐  ┌──────────────┐  │
│  │ Popup    │  │ Settings │  │ Content Script│  │
│  │ popup.js │  │settings.js│  │ content.js   │  │
│  └────┬─────┘  └────┬─────┘  └───────┬──────┘  │
│       │              │                │          │
│       └──────────────┼────────────────┘          │
│                      │                           │
│              chrome.runtime.sendMessage           │
│                      │                           │
│               ┌──────▼──────┐                    │
│               │ background.js│                    │
│               │ (Service Wkr)│                    │
│               └──────┬──────┘                    │
│                      │                           │
│         ┌────────────┼────────────┐              │
│         │            │            │              │
│    ┌────▼────┐  ┌────▼────┐  ┌───▼───┐         │
│    │lib/api.js│  │lib/     │  │lib/   │         │
│    │(API)     │  │signals.js│  │utils.js│        │
│    └────┬─────┘  └─────────┘  └───────┘         │
│         │                                        │
└─────────┼────────────────────────────────────────┘
          │
    ┌─────▼──────┐    ┌───────────┐
    │ Twelve Data │    │  Finnhub  │
    │    API      │    │   API     │
    └────────────┘    └───────────┘
```

### File Manifest (19 files)
| File | LOC | Purpose |
|------|-----|---------|
| `manifest.json` | 48 | Extension config |
| `background.js` | ~250 | Service worker |
| `content.js` | ~350 | DOM injection + ticker detect |
| `lib/api.js` | ~200 | API client + caching |
| `lib/signals.js` | ~350 | Confluence engine |
| `lib/utils.js` | ~150 | Helpers |
| `panel/panel.css` | ~400 | Overlay styles |
| `popup/*` | ~375 | Popup UI |
| `settings/*` | ~650 | Settings UI |
| `.env` | 15 | Key template |

---

## 6. API Rate Limits & Caching Strategy

| API | Free Tier Limit | Our Strategy |
|-----|-----------------|--------------|
| **Twelve Data** | 800 req/day, 8 req/min | 1-min cache TTL, batch indicator requests, max 6 unique calls per refresh |
| **Finnhub** | 60 req/min | Optional secondary source, cached separately |

---

## 7. Security & Performance Constraints

- API keys stored in `chrome.storage.sync` (encrypted by Chrome)
- No keys in source code or `.env` at runtime
- Content script uses message passing (never calls APIs directly)
- Minimal permissions: `storage`, `alarms`, `notifications`
- Host permissions scoped to exact domains only

---

## 8. Future Roadmap

### v1.1 — Signal History & Alerts
- Store last 50 signals per ticker in local storage
- Configurable notification thresholds ("Alert when RSI < 30")
- Signal accuracy tracking over time

### v1.2 — Multi-Broker Support
- Extend beyond TradingView to Thinkorswim, Webull web
- Abstract ticker detection per platform

### v2.0 — Alpha Oracle (Prediction Market Arbitrage)
- Separate extension or module for Polymarket / Kalshi / PredictIt
- Semantic contract matching via LLM backend
- Cross-market spread calculation with fee adjustment
- Kelly Criterion bet sizing
- Resolution rules auditor
- Premium subscription tier ($50–100/mo)

---

## 9. Success Criteria (Karpathy Principle #4)

| Criterion | Verification |
|-----------|-------------|
| Extension loads without errors in Chrome | `chrome://extensions/` shows no errors |
| Ticker detected on 5+ TradingView chart URLs | Manual test with AAPL, TSLA, BTC, ETH, SPY |
| Signal panel renders correctly | Visual check — panel visible, draggable |
| API calls cached (no duplicate requests within 60s) | Console log shows "cache hit" on refresh |
| Settings save/load correctly | Save keys → reload → keys persist |
| Confluence score matches manual calculation | Compare RSI/MACD/VWAP values with TradingView built-in indicators |

---

## 10. Karpathy Principles Applied

This project follows the [Andrej Karpathy coding guidelines](https://github.com/forrestchang/andrej-karpathy-skills) installed at `.agents/skills/karpathy-guidelines/SKILL.md`:

1. **Think Before Coding** — All architectural decisions documented in this PRD before implementation
2. **Simplicity First** — 19 files, no build tools, no frameworks, vanilla JS
3. **Surgical Changes** — Each file has a single responsibility
4. **Goal-Driven Execution** — Success criteria table above with concrete verification steps
