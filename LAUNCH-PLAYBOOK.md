# Barya 48-Hour Launch & Monetization Playbook

A practical, ready-to-execute guide to deploy **Barya**, connect a real `₱199` / `$3.99` one-time checkout link, and ship in public the morning you wake up.

> **Benchmark Transparency Note:** The pricing strategy, build-in-public cadence, and revenue benchmarks referenced in this playbook come from **Bryl Lim** and **Alec Cuenca** on *Small Talk! With Alec Cuenca* (*"How To Make Money By Vibe Coding w/ Bryl Lim"*, Dec 2026):
> - **Bryl Lim's *Tarsi* benchmark**: Built over a weekend, priced at **₱199 one-time**, shared via IG Stories → **500+ paid downloads (>₱120,000 in 2 days)** and **#1 on the Philippine App Store**.
> - **Alec Cuenca's high-ticket benchmark**: Packaged a workflow setup kit + course in 2 days at **₱5,000** → **200 buyers (₱1,000,000)**.
>
> Those numbers are **external case studies and benchmarks**, not Barya's own traction. Barya starts at zero users on Day 1 — follow this playbook to get your first real paying customers fast and honestly.

---

## Pre-Flight Check (2 Minutes)

Run a clean check before deploying to confirm tests, lint, and production output (`dist/`) are green:

**Windows PowerShell** (use `npm.cmd` so PowerShell ExecutionPolicy does not block `npm.ps1`):
```powershell
npm.cmd test; if ($LASTEXITCODE -eq 0) { npm.cmd run lint }; if ($LASTEXITCODE -eq 0) { npm.cmd run build }
```

**macOS / Linux:**
```bash
npm test && npm run lint && npm run build
```

You should see a clean `dist/` folder containing the static site. Because Barya runs 100% locally in the browser and uses hash routes (`#/`, `#/app/today`, `#/app/wallets`, `#/app/utang`, `#/app/bills`, `#/app/settings`), **no backend server, no database, and no URL rewrite rules** are needed.

---

## Step 1 (5 Minutes): Free Production Deployment

Pick **one** of these free static hosts. All three give you free HTTPS, custom domain support, and automatic rebuilds on `git push`.

| Option | Best For | Build Command | Output Directory | Env Var to Set |
|---|---|---|---|---|
| **Cloudflare Pages** *(Recommended)* | Unlimited free bandwidth + easy Cloudflare Worker webhook later | `npm run build` | `dist` | `VITE_CHECKOUT_URL` |
| **Vercel** | Fastest GitHub import + instant preview URLs | `npm run build` | `dist` | `VITE_CHECKOUT_URL` |
| **Netlify** | Quick Git deploy or drag-and-drop `dist/` upload | `npm run build` | `dist` | `VITE_CHECKOUT_URL` |

### Option A: Cloudflare Pages (Recommended)

1. Push this repository to a GitHub or GitLab repo (or deploy directly from `dist/` via Wrangler/Direct Upload).
2. In the Cloudflare Dashboard, open **Workers & Pages → Create → Pages → Connect to Git**.
3. Select the `barya` repository and configure:
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Open **Environment variables (Production & Preview)** and add `VITE_CHECKOUT_URL` once you complete Step 2 below.
5. Click **Save and Deploy**. Your live URL (`https://<project>.pages.dev`) goes online in ~60 seconds.

### Option B: Vercel

1. Go to [vercel.com/new](https://vercel.com/new) and import your `barya` repository.
2. Confirm settings:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Under **Environment Variables**, add `VITE_CHECKOUT_URL` (leave blank for a first test deploy, then add and redeploy after Step 2).
4. Click **Deploy**.

### Option C: Netlify

1. Go to [app.netlify.com](https://app.netlify.com) → **Add new site → Import an existing project** (or drag-and-drop your local `dist/` folder for an instant manual launch).
2. Configure:
   - **Build command**: `npm run build`
   - **Publish directory**: `dist`
3. Under **Site configuration → Environment variables**, add `VITE_CHECKOUT_URL`.
4. Trigger **Deploy site**.

### 2-Minute Phone Smoke Test (Do This Before Sharing Your Link)

Open your live URL on your own smartphone:
1. On `#/`, tap one sample chip (`Jollibee lunch 245 gcash`) and tap **Save and Open in App**.
2. Confirm **Safe to Spend Today** decreases by exactly `₱245` and **Pipit** updates cleanly.
3. Tap **Share Card**, verify **Privacy Shield: On** hides peso amounts, and tap **Download Story PNG** (`barya-vibe-card.png`).
4. Test PWA install: Safari **Share → Add to Home Screen** (iOS) or Chrome **Install app** (Android).
5. Open the **Barya Pro** modal and verify the checkout CTA opens your real payment link in a new tab.

---

## Step 2 (10 Minutes): Connect Real `₱199` / `$3.99` One-Time Checkout

Barya follows Bryl Lim's core monetization lesson: **eliminate subscription fatigue and break Filipino *hiya* (pricing shame)** by offering an honest, low-friction one-time payment (`₱199` in PHP, `$3.99` in USD) while keeping the daily core free forever.

### Provider Comparison

| Provider | Best Audience | Payment Methods | Typical Setup Time | Tax / Compliance | Built-In License Keys |
|---|---|---|---|---|---|
| **PayMongo Payment Links** | **Philippines-first (`₱199`)** | GCash, Maya, GrabPay, ShopeePay, BPI/UBP Online, PH Cards | 5–10 min (once verified) | Local PH payouts (standard gateway fees ~2.5%–3.5% + fixed fee; check live PayMongo rates) | No (use webhook or manual/Worker code) |
| **LemonSqueezy** | **Global + PH cards (`$3.99`)** | Visa/Mastercard, PayPal, Apple Pay, Google Pay | 10 min | **Merchant of Record** (handles global VAT/sales tax for you; ~5% + $0.50) | **Yes** (native key generation + API) |
| **Gumroad** | **Fastest zero-setup global (`$3.99`)** | Cards, PayPal, Apple Pay, Google Pay | 5 min | Merchant of Record (10% flat + payment fee) | **Yes** (native license keys + file delivery) |
| **Stripe Payment Links** | **Global (if you already have a Stripe account)** | Cards, Apple Pay, Google Pay, local methods | 5 min | You manage tax (or enable Stripe Tax) | Via webhook + Worker |

> **Recommendation:**
> - Selling primarily to **Filipino users on IG/TikTok/Facebook**? Start with **PayMongo Payment Links** at **`₱199`** because GCash and Maya convert dramatically better than international credit-card-only checkouts.
> - Selling primarily to **global Indie Hackers / X / Reddit** (or while waiting on PayMongo KYC)? Start with **LemonSqueezy** or **Gumroad** at **`$3.99`**.

### Exact Setup Steps

#### PayMongo Payment Links (`₱199` One-Time)
1. Log in to [dashboard.paymongo.com](https://dashboard.paymongo.com) → **Links → Create a Link**.
2. Set:
   - **Amount**: `199.00` PHP
   - **Description**: `Barya Pro — One-Time Lifetime Unlock`
   - **Remarks**: `Unlimited wallets, CSV/JSON backups, 90-day runway, and Pro story themes`
3. Enable **GCash**, **Maya**, **Online Banking**, and **Cards**.
4. Copy the generated `https://pm.link/...` URL.

#### LemonSqueezy (`$3.99` One-Time)
1. Log in to [app.lemonsqueezy.com](https://app.lemonsqueezy.com) → **Products → New Product**.
2. Set name to `Barya Pro — Lifetime Unlock`, pricing model **Single payment**, price **`$3.99`** (or enable Pay What You Want starting at `$3.99`).
3. Optional: toggle **Generate license keys** ON so every buyer automatically receives a unique key by email (ready for Phase B below).
4. Publish and copy the Checkout URL (`https://<store>.lemonsqueezy.com/buy/...`).

#### Gumroad (`$3.99` One-Time)
1. Go to [gumroad.com](https://gumroad.com) → **Products → New product → Digital product**.
2. Price at **`$3.99`** (one-time). Under **Content**, add a short thank-you note + link back to your live Barya URL (and optionally attach bonus JSON starter templates).
3. Publish and copy the product URL (`https://<handle>.gumroad.com/l/barya-pro`).

#### Stripe Payment Links (`$3.99` One-Time)
1. In [dashboard.stripe.com](https://dashboard.stripe.com) → **Payment Links → + New**.
2. Add a one-time product (`Barya Pro — Lifetime Unlock`, `$3.99 USD`).
3. Under **After payment**, redirect customers back to your live Barya app (`https://your-barya-url/#/app/settings`).
4. Copy the `https://buy.stripe.com/...` URL.

### Wire the Link into Barya (Important Vite Build-Time Rule!)

1. Add your copied URL to your hosting provider's environment variables as:
   ```dotenv
   VITE_CHECKOUT_URL=https://pm.link/your-handle/barya-pro
   ```
2. **Trigger a fresh production build/deploy.** Because `src/App.tsx` reads `import.meta.env.VITE_CHECKOUT_URL` at Vite build time, updating the environment variable alone does nothing until the host rebuilds `dist/`.
3. Verify on your live site: both `LandingPage` (`#pricing`) and `ProUpgradeModal` now render the terracotta **Unlock Barya Pro (`₱199` / `$3.99`)** button pointing directly to your checkout page.

### Honest Engineering Note: Day-1 Validation vs. Clean License-Key Upgrade Path

In this initial static build, Barya stores `settings.isPro` strictly in local browser storage (`barya.ledger.v1`) and includes an honest **Preview Pro Unlock (Local)** toggle in `Settings` and the `Barya Pro` modal.

- **Day 1 (First 10–25 Sales — Validate Demand First):** Don't spend a week building billing infrastructure before proving strangers will pay ₱199. Ship with your real Payment Link now, configure your provider's receipt/thank-you message to welcome Founding Supporters (include your direct email/handle for priority feature requests + instructions to turn on Pro in Settings and export their JSON backup), and focus 100% on talking to buyers.
- **Upgrade Path Once You Pass ~20 Paid Sales (30–60 Min Build):**
  1. **Option 1 — Zero-Database Signed Offline Unlock Keys (Cloudflare Worker + Web Crypto):**
     - Add a single Cloudflare Worker endpoint that listens for PayMongo (`link.payment.paid`) or Stripe (`checkout.session.completed`) webhooks.
     - Have the Worker sign `{ emailHash, tier: "pro", issuedAt }` with an **Ed25519 private key** (stored as a Cloudflare Worker secret) and email the resulting `BARYA-XXXX...` key to the buyer (e.g., via Resend).
     - In Barya's client code, bundle only the **Ed25519 public key**, verify pasted unlock codes offline with `crypto.subtle.verify`, flip `settings.isPro = true`, and hide the local preview toggle when `import.meta.env.PROD` is true.
     - Keeps Barya 100% offline-first with zero user accounts and zero database hosting cost!
  2. **Option 2 — LemonSqueezy Native License Verification:**
     - Turn on LemonSqueezy's built-in License Keys on your product.
     - Route activation requests from a tiny Cloudflare Worker (`POST /api/activate`) to LemonSqueezy's `/v1/licenses/activate` endpoint so buyers unlock across up to 3 personal devices with zero custom email code.

---

## Step 3: 48-Hour Ship-in-Public Launch Sequence

Directly operationalizing Bryl Lim's *Tarsi* launch playbook: **show the real tool solving a real daily annoyance, let the mascot and visual craft earn organic shares, and state your ₱199 one-time price without apologizing.**

### 48-Hour Execution Timeline

| Window | Action | Goal |
|---|---|---|
| **Hour 0–2** | Deploy live URL, connect `VITE_CHECKOUT_URL`, run the 2-minute phone smoke test, download your own `1080 × 1920` Vibe Card (`Privacy Shield: On`). | Live, working product + ready media assets |
| **Hour 2–6** | Post the **5-Frame IG Story Sequence** + publish the **30-Second TikTok / Reels Demo**. | First wave of organic clicks & DMs |
| **Hour 6–18** | Publish tailored posts in **App Builders PH**, **X / LinkedIn**, **Indie Hackers**, and **Reddit (`r/phinvest` or `r/adultingph`)**. | Targeted builder + personal finance traffic |
| **Hour 18–30** | Reply to every single comment/DM within 30 minutes. Collect every Taglish phrase or merchant name users tried that parsed imperfectly. | Direct user insights + trust |
| **Hour 30–42** | Ship **1 real polish commit** fixing top user feedback (e.g., 10 newly requested Taglish phrases/merchants), redeploy, and share a quick "Day 2 update" Story/post. | Proves the builder is alive & listening |
| **Hour 42–48** | Post a transparent 48-hour recap (honest numbers only — even if it's 3 buyers or 30!) and ask who wants a specific next feature. | Momentum for Week 1 |

---

### Ready-to-Use IG Story Sequence (5 Frames)

*Record directly on your phone using Barya's mobile view. Keep it raw and human — no overly polished corporate agency vibe.*

#### Frame 1 — The Relatable Pain (Text over short video of you opening a bloated spreadsheet / closing a clunky app)
- **Taglish:** *"Real talk: lahat ng budget app tinatamad akong gamitin after 3 days kasi pindot-pindot ng 6 fields para lang mag-log ng kape. So gumawa ako ng sarili ko — 1 line lang, offline pa."*
- **English:** *"Every budget app I tried died after 3 days because logging one coffee takes 6 taps and a login screen. So I built one where you just type one line — offline, no signup."*

#### Frame 2 — Live 8-Second Screen Recording (Hero `#/` or `#/app/today`)
- Screen-record yourself typing **`Jollibee lunch 245 gcash`**, tapping Save, watching **Safe to Spend Today** drop by exact `₱245`, then typing **`utang ni Mark 500 dinner`**.
- **On-screen caption (Taglish):** *"Type or voice in Taglish → alam agad magkano safe gastusin TODAY. Walang nakakahilong pie chart."*
- **On-screen caption (English):** *"Type or speak in Taglish or English → instant Safe to Spend Today math. No dashboards nobody reads."*

#### Frame 3 — The Built-In Viral Asset (Upload your downloaded `barya-vibe-card.png`!)
- Upload your actual **9:16 Barya Vibe Card** generated with **Privacy Shield: On** (featuring Pipit, your Budget Grade, Streak, and Spending Style with exact pesos hidden!).
- **Sticker / Overlay text (Taglish):** *"Favorite feature ko: 9:16 Money Vibe Card with Privacy Shield ON — pwede mo i-flex yung streak at budget grade mo nang hindi kita yung sweldo mo."*
- **Sticker / Overlay text (English):** *"My favorite part: 1-tap 9:16 Money Vibe Card with Privacy Shield ON — flex your streak and budget grade without exposing exact amounts."*

#### Frame 4 — Shameless, Honest Pricing + Link Sticker
- Screenshot of the clean `#pricing` section or Pipit card.
- **Taglish:** *"Free core forever — walang signup, nasa phone mo lang lahat ng data. May optional ₱199 ONE-TIME lifetime Pro (walang monthly subscription) if gusto mo unlimited wallets, CSV/JSON backup, 90-day payday runway, at extra Pipit themes. Try it here 👇"*
- **English:** *"Free core forever — zero signup, 100% local on your device. Optional ₱199 ($3.99) one-time lifetime Pro for unlimited wallets, CSV/JSON backup, 90-day runway, and extra Pipit themes. Try it free 👇"*
- **Add IG Link Sticker:** `Try Barya Free` → `https://your-live-barya-url`

#### Frame 5 — Engagement Poll Sticker (Triggers DMs & Story Replies)
- **Poll question:** *"Anong Taglish slang/merchant dapat next kong idagdag sa parser?"* *(English: "Which slang or local merchant should Barya learn next?")*
- **Options:** `Drop it in my DMs` / `Trying it right now`

---

### Ready-to-Use 30-Second TikTok / IG Reels Demo Script

*Shoot vertical `9:16` using phone screen recording + voiceover (or split-screen with you talking on top).*

| Time | Visual / Shot | Taglish Voiceover | English Voiceover |
|---|---|---|---|
| `0:00–0:04` | Close-up tapping frustrating multi-field form, cut straight to Barya `#/app/today` | *"Kaya ka tinatamad mag-track ng gastos: 6 na pindot para lang sa isang kape."* | *"Here is why you quit budget apps in 3 days: 6 taps just to log a coffee."* |
| `0:04–0:13` | Type `Jollibee lunch 245 gcash` → preview pill highlights Food + GCash → tap Save → Safe to Spend Today drops by exact ₱245 | *"Sa Barya, one line lang in Taglish or voice. Auto-parse offline, walang API, walang signup — tapos isang number lang: magkano safe gastusin today."* | *"In Barya, just type or speak one line. It parses offline in milliseconds — no signup — and updates one honest number: what is safe to spend today."* |
| `0:13–0:20` | Open Ask Barya (`"Who still owes me money?"`), then jump to Utang tab and tap **Copy Polite Reminder** | *"Pwede ka ring magtanong sa sarili mong ledger, plus may built-in utang tracker na may 1-tap polite Taglish reminder."* | *"Ask your own ledger plain questions, and track IOUs with 1-tap polite reminders and instant wallet settlement."* |
| `0:20–0:26` | Open **Share Card** modal, show Pipit + **Privacy Shield: On**, tap **Download Story PNG** | *"Tapos may 9:16 Vibe Card with Pipit and Privacy Shield para kita yung budget grade at streak, pero tago yung exact peso amounts."* | *"Even better: generate a 9:16 Money Vibe Card with Pipit and Privacy Shield on, so your streak shows while exact balances stay private."* |
| `0:26–0:30` | Landing hero + clean pricing shot | *"Free core forever sa browser mo, pwede i-Add to Home Screen. ₱199 one-time Pro lang if gusto mo ng backups at 90-day runway. Link in bio."* | *"Core app is free forever right in your browser. Optional $3.99 one-time Pro unlocks backups and 90-day runway. Link in bio."* |

---

### Ready-to-Use Community Launch Post Templates

#### 1. App Builders PH Facebook Group (Builder-to-Builder, Taglish)
> **Title / First Line:** Shipped my offline-first Taglish money & utang companion (**Barya**) — zero AI API cost, zero signup, ₱199 one-time Pro
>
> Hey builders! Sharing what I just shipped after watching Bryl Lim's talk on Hybrid Agentic Automation and killing "dashboards nobody reads."
>
> **What it is:** **Barya** (`https://your-live-barya-url`) — a local-first PWA where you type or speak one line like `"Jollibee lunch 245 gcash"` or `"utang ni Mark 500 dinner"` and immediately see **Safe to Spend Today** (with the full peso-by-peso math) instead of passive pie charts.
>
> **Technical choices you might find interesting:**
> - **Hybrid architecture:** Natural-language Taglish/English parsing runs 100% deterministically on-device (`<5 ms`), so operating cost is ₱0/month and all calculations are exact with zero LLM hallucination.
> - **Privacy by default:** Everything lives in `localStorage` (`no login`, `no bank scraping`), plus a 9:16 Canvas Vibe Card with **Privacy Shield ON** by default.
> - **Pricing:** Free Core forever (unlimited logging, 3 wallets, utang tracker, 30-day runway) + **₱199 one-time Pro** (unlimited wallets, CSV/JSON backup, 90-day payday runway, 2 extra story themes).
>
> Would love brutal feedback from fellow builders on two things:
> 1. Try typing your weirdest Taglish expense line on the landing page — what breaks?
> 2. Is the Safe-to-Spend math clear at a glance on mobile?

#### 2. Reddit `r/phinvest` or `r/adultingph` (Value-First, Transparent Disclosure)
> **Title:** I built a free, offline-first Taglish expense & *utang* tracker that skips signup and tells you what is "Safe to Spend Today"
>
> **Disclosure upfront:** I built this tool myself. The entire core daily tracker is free forever with no account required, and there is an optional ₱199 one-time Pro unlock for extra wallets, CSV/JSON backups, and a 90-day runway forecast.
>
> I kept dropping budget apps because logging takes too many taps and I didn't want to link my bank/GCash accounts to a third-party server. So I built **Barya** (`https://your-live-barya-url`) around three rules:
>
> 1. **1-line Taglish/English entry:** Type `"Jollibee lunch 245 gcash"`, `"sweldo 28k bpi"`, or `"utang ni Mark 500 dinner"`, check the preview pill, and hit Enter.
> 2. **One clear daily answer:** Instead of burying you in charts, it calculates **Safe to Spend Today** = `(Monthly Budget - Spent Before Today - Unpaid Bills This Month) / Days Left - Spent Today`, with every number inspectable.
> 3. **100% on-device privacy:** All data stays in your browser's `localStorage` (works offline on the jeep or airplane mode; installable via Add to Home Screen). Zero accounts, zero bank credentials, zero tracking pixels.
>
> You can test the live parser right on the homepage without signing up, or explore the pre-loaded sample Philippine month. Happy to answer questions or add Taglish keywords/merchants you actually use!

#### 3. X / LinkedIn / Indie Hackers (English Ship-in-Public)
> I just shipped **Barya** — an offline-first, 1-line natural-language money, budget, and IOU tracker.
>
> Three deliberately unfashionable bets I made while building it:
> 1. **No AI API bills:** Messy natural-language input (`"coffee 180 gcash"`, `"Mark owes me 500 dinner"`) is parsed locally in `<5 ms`. All balances, Q&A answers, and Safe-to-Spend math run in deterministic TypeScript. Marginal cost per user: `$0`.
> 2. **No dashboards nobody reads:** The app opens straight to **Safe to Spend Today** with expandable math and a local Q&A bar (`"Can I afford 3500?"`).
> 3. **No `$9/mo` subscription fatigue:** Free core forever (zero signup, 100% local storage). Optional **`$3.99` / `₱199` one-time lifetime Pro** for unlimited wallets, CSV/JSON backups, and a 90-day payday runway.
>
> Try typing a live line right on the landing page (no account needed): `https://your-live-barya-url`
>
> What everyday phrase broke the parser when you tried it?

---

## Step 4: Revenue Math, High-Ticket Upside & 7-Day Iteration Cadence

### Transparent Unit Economics (`₱199` / `$3.99` One-Time)

Because Barya runs statically on a free host with **zero LLM token costs and zero database fees**, your gross margin before payment processing fees is effectively **100%**.

| Milestone | Paid Sales | Gross Revenue (PHP @ `₱199`) | Gross Revenue (USD @ `$3.99`) | Est. Net After ~3.5% PH Gateway Fee* | What It Proves |
|---|---:|---:|---:|---:|---|
| **First Validation** | 10 | `₱1,990` | `$39.90` | `~₱1,920` | Strangers pay for your product; pricing shame broken |
| **Weekend Win** | 50 | `₱9,950` | `$199.50` | `~₱9,600` | Repeatable distribution message works |
| **Side-Income Proof** | 150 | `₱29,850` | `$598.50` | `~₱28,800` | Worth investing in signed license keys & native polish |
| **Tarsi 48h Benchmark** *(video reference)* | 604 | `₱120,196` | `$2,409.96` | `~₱115,990` | Matches the scale of Bryl Lim's `>₱120k` 2-day launch |

*\*Actual net varies by provider and payment method (e.g., PayMongo e-wallet/card fee vs. LemonSqueezy `5% + $0.50` vs. Gumroad `10%` + payment fee). Check your chosen provider's live pricing table.*

### Optional High-Ticket Upside (`₱999` – `₱5,000`), Inspired by Alec Cuenca

In the podcast, Alec Cuenca demonstrated the flip side of low-ticket volume: packaging a practical workflow setup kit + course in 2 days at **`₱5,000`** brought in **200 buyers (`₱1,000,000`)** — because serious buyers happily pay for **curation, ready-made templates, speed, and community**.

**Rule:** Do **not** build a high-ticket offer before getting at least **20–30 real `₱199` buyers** so you know the exact recurring headaches your users ask about. Once demand is proven, layer an optional high-ticket tier on top of the free app + `₱199` Pro core:

| Offer Tier | Price | What You Package | Sales Needed for `₱100,000` |
|---|---:|---|---:|
| **Barya Pro (Impulse Core)** | `₱199` | Lifetime app unlock (unlimited wallets, backups, 90-day runway, Pro themes) | 503 buyers |
| **Creator Finance Template / Setup Kit** | `₱999` – `₱1,499` | Barya Pro + pre-built JSON starter ledgers (PH 15/30 salary, USD freelancer BIR/tax reserve, couple shared budget) + CSV-to-Sheets annual tax tracker + 30-min setup walkthrough video | 101 buyers (`@ ₱999`) / 67 buyers (`@ ₱1,499`) |
| **Weekend Cashflow & Vibe-Coding Workshop** | `₱5,000` | Small-group 2-hour live setup & financial runway audit + custom workflow templates + private builder/accountability community | 20 buyers |

Even a **blended funnel** — say `150 × ₱199` (`₱29,850`) + `25 × ₱1,499` (`₱37,475`) + `10 × ₱5,000` (`₱50,000`) — reaches **`₱117,325`** from a modest, loyal early audience without needing viral luck.

---

### 7-Day Post-Launch Feedback & Iteration Cadence

| Day | Focus | Concrete Deliverable |
|---|---|---|
| **Day 1** | Launch & observe | Ship Step 1–3, reply to every comment/DM, keep a running list of missed Taglish keywords and mobile UI friction. |
| **Day 2** | Fix highest-friction bug | Patch top 5 real missed Taglish phrases/merchants in `src/engine/nlpParser.ts`, run `npm.cmd test` + `npm.cmd run build`, redeploy, and post a 1-frame "Shipped your requests" update. |
| **Day 3** | Talk to first buyers | Message your first 5–10 paying supporters directly: *(1) What made you buy? (2) What almost stopped you? (3) What is missing for daily use?* |
| **Day 4** | Distribution Round 2 | Record a second 30-second video answering the #1 question people asked in comments (e.g., *"How does Safe to Spend handle 15th/30th paydays and Meralco bills?"*). |
| **Day 5** | Infrastructure check | If you passed 20+ paid sales, implement the Cloudflare Worker + Ed25519 signed unlock key (or LemonSqueezy license activation) from Step 2. |
| **Day 6** | Honest social proof | Ask 3 happy real users for permission to quote their feedback (never invent testimonials!) and feature real Privacy-Shielded Vibe Cards reshared by users. |
| **Day 7** | Weekly review & next bet | Review real funnel numbers (`site visits → app opens → checkout clicks → paid sales`). Decide whether to double down on organic distribution, bundle the `₱1,499` Cashflow Setup Kit, or ship the #1 requested Pro feature. |
