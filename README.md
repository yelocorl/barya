# Barya

Offline-first, natural-language personal money, budget, and *utang* (debt/IOU) companion built as an installable Progressive Web App (PWA) with an editorial landing page.

Type or speak one line in Taglish or English — `"Jollibee lunch 245 gcash"`, `"sweldo 28k bpi"`, `"utang ni Mark 500 dinner"`, or `"transfer 2000 bpi to gcash"` — verify the live preview pill, and see the single daily number that matters: **Safe to Spend Today**.

> **Ready to deploy and start selling?** Go straight to [`LAUNCH-PLAYBOOK.md`](./LAUNCH-PLAYBOOK.md) for the 5-minute free deployment steps, ₱199 / $3.99 checkout setup, and 48-hour ship-in-public launch sequence.

---

## What Barya Does

- **One-Line Taglish & English Quick-Log + Voice Input**: Parse expenses, income, wallet transfers, and *utang* locally in `<5 ms` (`src/engine/nlpParser.ts`) with Web Speech API voice dictation and an editable Human-in-the-Loop preview pill before saving.
- **Answer-First Home (`#/app/today`)**: Opens straight to **Safe to Spend Today** with an expandable plain-English math breakdown, learned 1-tap habit chips, and **Pipit** (an original Philippine Maya bird perched on a bamboo *alkansya* coin bank) reacting across 5 deterministic moods (`calm`, `celebrating`, `cautious`, `cheering`, `cozy`).
- **Ask Barya Deterministic Q&A**: Query your own ledger in Taglish or English (*"How much did I spend on coffee this month?"*, *"Who still owes me money?"*, *"Can I afford 3500?"*, *"Compare this week vs last week"*) for instant, zero-hallucination answers citing exact transactions.
- **Multi-Wallet Ledger (`#/app/wallets`)**: Track Cash, GCash, Maya, Bank, and Credit balances with wallet-to-wallet transfers, search/filter history, and undoable edits/deletes.
- **Utang & Split Ledger (`#/app/utang`)**: Track **Owed to Me** and **I Owe** balances, copy polite Taglish or English payment reminders in one tap, and settle balances atomically into any wallet.
- **Recurring Bills & Cashflow Runway (`#/app/bills`)**: Mark recurring monthly/biweekly/weekly bills paid in one tap and view a chronological balance projection across paydays, upcoming bills, and *utang* due dates (30 days Free, 90 days Pro).
- **9:16 Share Money Vibe Card**: Generates a downloadable `1080 × 1920` vertical PNG (`barya-vibe-card.png`) right on your device via Canvas, with **Privacy Shield ON by default** so exact peso amounts stay hidden when posting to IG Stories or TikTok.
- **Honest One-Time Pricing**: Free Core forever (unlimited logging, up to 3 active wallets, full *utang* ledger, 30-day runway, 2 Vibe Card themes). **Barya Pro** (`₱199` PHP / `$3.99` USD one-time lifetime unlock) adds unlimited wallets, CSV/JSON export & backup restore, 90-day cashflow runway, and 2 extra story card themes (`Bamboo Jade`, `Brass Ledger`).

---

## Architecture Highlights

1. **Hybrid Agentic Automation (Zero API Bills, Zero Hallucinations)**
   - Natural-language parsing runs strictly at the unstructured text/voice input boundary (`src/engine/nlpParser.ts`).
   - 100% of wallet balances, Safe-to-Spend math, Q&A lookups, streak/grade summaries, and 90-day runway projections execute in deterministic local TypeScript (`src/engine/calculations.ts`, `src/engine/qaEngine.ts`, `src/engine/money.ts`) with exact `roundMoney` cent precision.
2. **Zero-Double-Count Safe-to-Spend Math**
   - Uses local calendar dates (`YYYY-MM-DD` via `toLocalDateString`) so Manila `UTC+8` midnight boundaries never shift a transaction into the wrong day.
   - Separates monthly expenses into `spentBeforeToday` and `spentToday`, subtracts unpaid bills due this month, divides remaining allowance across remaining days inclusive of today, and subtracts `spentToday` once — logging a `₱245` expense today reduces Safe to Spend Today by **exactly `₱245`**.
3. **100% Local Privacy & Static-Host Ready**
   - All data persists strictly in browser `localStorage` under key `barya.ledger.v1` with schema-validated JSON import/export (`src/engine/backup.ts`).
   - Zero accounts, zero bank credential scraping, zero tracking pixels, and hash-based routing (`#/`, `#/app/today`, `#/app/wallets`, `#/app/utang`, `#/app/bills`, `#/app/settings`) so Cloudflare Pages, Vercel, and Netlify require zero rewrite rules.

---

## Tech Stack & Project Layout

- **Frontend**: React 19, TypeScript 5.8, Vite 6, Tailwind CSS 4, `lucide-react`
- **Testing**: Vitest 3 (`src/engine/__tests__/`)
- **PWA**: Web App Manifest (`public/manifest.webmanifest`) + vector icon (`public/favicon.svg`)

```text
barya/
├── public/
│   ├── favicon.svg
│   └── manifest.webmanifest
├── src/
│   ├── App.tsx                         # Hash router, theme/currency state, VITE_CHECKOUT_URL wiring
│   ├── types/ledger.ts                 # Shared domain types, limits, and pricing constants
│   ├── engine/
│   │   ├── money.ts                    # roundMoney & local YYYY-MM-DD calendar helpers
│   │   ├── nlpParser.ts                # Local Taglish + English natural-language parser
│   │   ├── calculations.ts             # Wallet balances, Safe-to-Spend, 90-day runway, Pipit mood
│   │   ├── qaEngine.ts                 # Deterministic Ask Barya Q&A engine
│   │   ├── backup.ts                   # CSV export & validated JSON backup/restore
│   │   └── __tests__/                  # Unit & integration test suite
│   ├── store/useLedgerStore.ts         # Local persistence (`barya.ledger.v1`) + Undo stack
│   ├── data/sampleLedger.ts            # Realistic sample PH month & fresh ledger factories
│   ├── styles/tokens.css               # Light paper & dark warm-ink WCAG AA design tokens
│   └── components/
│       ├── landing/LandingPage.tsx     # Editorial landing page with live Try-It parser
│       ├── layout/                     # AppShell, ProUpgradeModal, currency formatters
│       ├── mascot/PipitMascot.tsx      # Original 5-mood Pipit SVG artwork
│       ├── share/                      # 1080x1920 9:16 Vibe Card Canvas renderer & modal
│       └── app/                        # QuickLogBar, Today, Wallets, Utang, Bills, Settings, UndoToast
├── docs/superpowers/specs/2026-12-31-barya-design.md
├── .env.example
├── LAUNCH-PLAYBOOK.md
└── package.json
```

---

## Development Commands

### Windows PowerShell

> **Windows PowerShell note:** Default PowerShell ExecutionPolicy often blocks `npm.ps1` and `npx.ps1`. Invoke `npm.cmd` directly instead.

```powershell
# Install dependencies
npm.cmd install

# Start local dev server (http://localhost:5173)
npm.cmd run dev

# Run unit & ledger math tests (single run)
npm.cmd test

# Run tests in watch mode
npm.cmd run test:watch

# Lint TypeScript and React code
npm.cmd run lint

# Type-check and build production static bundle to dist/
npm.cmd run build

# Preview the built dist/ bundle locally
npm.cmd run preview
```

### macOS / Linux

```bash
npm install
npm run dev
npm test
npm run test:watch
npm run lint
npm run build
npm run preview
```

---

## Configuring Checkout (`VITE_CHECKOUT_URL`)

Barya runs with zero API keys or backend services. To connect a live one-time `₱199` / `$3.99` checkout link:

1. Copy `.env.example` to `.env.local` (recommended over `.env` because `.gitignore` already ignores `*.local`):
   ```powershell
   Copy-Item .env.example .env.local
   ```
   *(macOS/Linux: `cp .env.example .env.local`)*
2. Set `VITE_CHECKOUT_URL` to your PayMongo, LemonSqueezy, Gumroad, or Stripe one-time payment link:
   ```dotenv
   VITE_CHECKOUT_URL=https://pm.link/your-handle/barya-pro
   ```
3. Restart `npm.cmd run dev` (or trigger a fresh `npm run build` on your static host — Vite inlines `VITE_*` variables at build time).

When `VITE_CHECKOUT_URL` is left empty, the Pro Upgrade modal and Landing pricing section transparently explain how to wire checkout and provide a **Preview Pro Unlock (Local)** switch so you can evaluate both Free and Pro features directly on your device.

---

## Launch & Monetization Guide

See [`LAUNCH-PLAYBOOK.md`](./LAUNCH-PLAYBOOK.md) for the complete, step-by-step guide covering:

1. **5-minute free production deployment** (Cloudflare Pages, Vercel, or Netlify).
2. **10-minute real `₱199` / `$3.99` checkout setup** (PayMongo, LemonSqueezy, Gumroad, or Stripe + clean upgrade path to signed license keys / Cloudflare Worker webhooks).
3. **48-hour ship-in-public launch sequence** with ready-to-post Taglish & English IG Story scripts, a 30-second TikTok/Reels demo script, and community launch posts.
4. **Revenue math, optional high-ticket upside, and a 7-day iteration cadence.**
