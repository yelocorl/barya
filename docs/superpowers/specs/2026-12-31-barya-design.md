# Barya Design Specification

**Date:** 2026-12-31
**Status:** Locked for Stage 2 Parallel Build
**Project Root:** `C:\Users\carme\.gemini\antigravity\scratch\barya`
**Source Playbook:** *How To Make Money By Vibe Coding w/ Bryl Lim* (`Small Talk! With Alec Cuenca`, 45:00)

---

## 1. Product Vision & Strategic Rules

**Barya** is an offline-first, natural-language personal money, budget, and *utang* (debt/IOU) companion built as an installable Progressive Web App (PWA) with an editorial marketing landing page.

Every architectural and UX decision traces directly to the playbook's core rules:

1. **Hybrid Agentic Automation**: Use natural-language parsing strictly at the messy unstructured input boundary (typed Taglish/English text and voice dictation). Run 100% of financial calculations, wallet balances, Safe-to-Spend math, Q&A lookups, and cashflow projections in deterministic local TypeScript in under 5 ms with zero API keys and zero hallucination risk.
2. **Kill "Dashboards Nobody Reads"**: Never lead the app with passive pie charts or three vanity stat tiles. Open straight to the single number a user actually wants (**Safe to Spend Today**) paired with an expandable plain-English math breakdown and a direct **Ask Barya** question bar.
3. **Post-Click, Human-in-the-Loop Entry**: Eliminate multi-screen form clicking (*pindot-pindot*). Let users type or speak one line (`"Jollibee lunch 245 gcash"`), review an inline editable **Preview Pill**, and confirm with Enter or one tap.
4. **Original Filipino Craft (Anti-Slop)**: Reject generic dark-purple AI gradients and sterile gray SaaS templates. Anchor the brand around warm handmade paper textures, terracotta clay ink, crisp tabular monospace figures, and **Pipit** (an original Philippine Maya bird perched on a traditional bamboo *alkansya* coin bank).
5. **Shameless, Honest One-Time Pricing**: Core ledger is free forever with zero signup. **Barya Pro** is a transparent **₱199** (`$3.99` USD) **One-Time Lifetime Unlock** with no recurring subscription fatigue.
6. **Least-Privilege Privacy**: All ledger data lives strictly on the user's device in `localStorage`. No accounts, no tracking pixels, no bank-credential scraping, and a **Privacy Shield** turned ON by default on shareable social cards.

---

## 2. Visual Identity & Design Tokens

All color, surface, border, typography, and radius tokens are defined once in `src/styles/tokens.css` and consumed via CSS custom properties so light and dark themes share exact semantic contracts.

### 2.1 Color Palette & WCAG AA Contrast Floor

Every text token achieves at least **4.5:1** contrast for normal text and **3:1** for large display figures and UI controls in both modes. Zero violet or indigo tones appear anywhere in the codebase.

| Semantic Token | Light Mode (`#FAF7F2` paper) | Dark Mode (`#161412` warm ink) | Role |
|---|---|---|---|
| `--bg-canvas` | `#FAF7F2` | `#161412` | Page background |
| `--bg-surface` | `#FFFFFF` | `#1F1C19` | Primary cards, sheets, dialogs |
| `--bg-subtle` | `#F2ECE1` | `#2A2520` | Inputs, habit chips, recessed rows |
| `--border-subtle` | `#E5DDD0` | `#36302A` | Structural dividers & quiet borders |
| `--border-strong` | `#CFC3B1` | `#4D443C` | Interactive control outlines |
| `--text-primary` | `#1C1917` (>14:1) | `#F5F0E8` (>14:1) | Headings, amounts, primary labels |
| `--text-secondary` | `#57534E` (7.1:1) | `#C4BAB0` (9.5:1) | Body paragraphs, descriptions |
| `--text-muted` | `#6E675F` (5.0:1) | `#A3988C` (5.5:1) | Dates, helper captions |
| `--btn-primary-bg` | `#C2410C` | `#F97316` | Primary CTA surface (Philippine clay) |
| `--btn-primary-text` | `#FAF7F2` (4.87:1) | `#161412` (7.0:1) | High-contrast label on primary CTA |
| `--accent-clay-text` | `#9A3412` (7.4:1) | `#FDBA74` (9.4:1) | Terracotta emphasis text & links |
| `--accent-jade-text` | `#115E59` (7.3:1) | `#5EEAD4` (10.1:1) | Income, healthy pace, settled utang |
| `--accent-brass-text` | `#92400E` (6.7:1) | `#FCD34D` (11.2:1) | Cautious pace, bills due soon, coins |
| `--accent-danger-text` | `#991B1B` (7.5:1) | `#FCA5A5` (8.5:1) | Over budget, delete confirmation |
| `--focus-ring` | `#C2410C` | `#FB923C` | Global 2px `:focus-visible` outline |

### 2.2 Typography Scale

- **Display (`--font-display`)**: `'Fraunces', Georgia, 'Times New Roman', serif` — optical serif used for the wordmark, landing hero headline, and primary section headings. Weights `500`, `600`, `700`.
- **Body & UI (`--font-sans`)**: `'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif` — crisp humanist sans for controls, copy, and Taglish phrases. Weights `400`, `500`, `600`, `700`.
- **Money & Math (`--font-mono`)**: `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` with `font-variant-numeric: tabular-nums` on every peso/dollar amount, balance, and breakdown step. Weights `400`, `500`, `600`.
- **Font Loading & CLS Guard**: Google Fonts loaded with `display=swap` and `preconnect` hints in `index.html`; local serif/sans/mono fallbacks prevent FOIT and render cleanly offline.
- **Weight Ceiling**: Maximum font weight is `700` (bold). Never use `800` or `900` (`font-black`).
- **Input Floor**: All `<input>`, `<select>`, and `<textarea>` controls render at `16px` (`1rem`) minimum to prevent iOS Safari focus zoom.

### 2.3 Spacing & Radius System

- **Radius Scale (strict 3 steps)**: `--radius-sm: 0.5rem` (8px), `--radius-md: 0.75rem` (12px), `--radius-lg: 1.25rem` (20px), plus `rounded-full` strictly for circular icon buttons and pill chips.
- **Spacing Scale**: Standard Tailwind 4px grid (`gap-2`, `p-4`, `py-6`, `mt-8`). Arbitrary off-grid values like `mt-[13px]` are forbidden.
- **Layout Ceilings**:
  - Zero horizontal overflow at `375px` mobile width.
  - At `1920px` desktop width, landing content caps at `max-w-5xl` (`1024px`) and app workspace caps at `max-w-6xl` (`1152px`), centered with generous gutters.
  - Above the fold at `1280 × 800`, the landing hero headline, supporting sentence, live interactive try-it bar, and primary "Open App Free" CTA must all be immediately visible.

### 2.4 Anti-Slop & Copy Guardrails

Every component and copy string must adhere to these non-negotiable rules:

1. **No AI-slop visuals**: Zero purple/indigo/pink gradients, gradient text, glow shadows, blurred decorative hero blobs, glassmorphism everywhere, nested cards inside cards, tinted icon tiles (`icon-tile`), thick colored left accent stripes (`edge-stripe`), decorative status dots, decorative `"01"/"02"/"03"` numbering, or static `"New"` / `"Beta"` badges.
2. **No template punctuation or typography tells**: Zero tracked-caps eyebrow labels (`uppercase tracking-wider`), zero middle-dot meta chains (`Food · GCash · Today`), zero glued arrows on buttons/links (`Open App →`), zero accent-colored single words inside headings, zero sparkle icons, and zero emojis used in place of UI icons.
3. **House Icon Style**: Use `lucide-react` action-specific icons (`Wallet`, `Coins`, `Mic`, `MicOff`, `Receipt`, `HandCoins`, `CalendarClock`, `Download`, `Upload`, `Check`, `Undo2`, `Search`, `ArrowLeftRight`, `Share2`, `Lock`, `Copy`, `Sun`, `Moon`, `Trash2`, `Pencil`, `Plus`, `X`, `ChevronDown`, `ChevronUp`, `Eye`, `EyeOff`) with explicit `strokeWidth={1.75}` and `aria-hidden="true"` when paired with text. Avoid `Sparkles`, `Zap`, `Rocket`, `Shield`, `TrendingUp`.
4. **Honest, Plain Copy**:
   - Zero em dashes (`—`) in short UI labels, buttons, or notifications; use commas, colons, or periods.
   - Zero invented social proof ("Trusted by 10,000+ users", fabricated testimonials, stock avatars, fake logo walls).
   - Zero marketing buzzwords ("seamless", "effortless", "supercharge", "unlock your potential"), zero staccato one-word slogans ("Track. Save. Grow."), zero `"Welcome back!"` hero banners, zero `"Oops! Something went wrong"` errors, zero `"No credit card required"` boilerplate reassurance notes, and zero vague `"Submit"` buttons (always verb + object, e.g. `"Save entry"`, `"Mark bill paid"`).
5. **Motion & Accessibility Floor**:
   - Never use `transition-all`, `hover:scale-*` on cards, pulsing badges, layout-property transitions (`width`/`height`/`top`/`left`), or count-up-from-zero animations.
   - All content is visible at rest (no `opacity: 0` waiting for JS scroll observers).
   - Global `@media (prefers-reduced-motion: reduce)` reset is active in `src/index.css`.
   - Every action uses `<button type="button">` (or `type="submit"` in forms); navigation uses `<a href>` with real hash URLs. Zero clickable `<div>` or `<span>` handlers.
   - Minimum `44px × 44px` (`min-h-11 min-w-11`) hit area on all interactive buttons, tabs, and icon actions.
   - Visible `<label>` or explicit `aria-label` on every form field (never placeholder-only).
   - Viewport never disables zoom (no `user-scalable=no` or `maximum-scale=1`).

---

## 3. Original Mascot Specification: Pipit

**Pipit** is Barya's original Philippine Maya bird (*Lonchura atricapilla*) perched atop a slotted traditional bamboo *alkansya* coin bank. It is 100% original artwork (never a tarsier or borrowed IP) rendered as crisp inline SVG in `src/components/mascot/PipitMascot.tsx`.

### 3.1 Anatomy & Visual Craft
- **Bamboo Alkansya**: Horizontal warm bamboo cylinder with subtle node rings, dark carved coin slot on top, resting cleanly on a soft neutral ground shadow.
- **Pipit**: Rounded chestnut-terracotta wing and body (`#9A3412` / `#C2410C`), charcoal-ink head hood (`#292524`), warm cream belly, golden-brass triangular beak (`#D97706`), expressive eyes that change per mood, and an optional floating brass *barya* coin.

### 3.2 Five State-Driven Moods (Deterministic Priority Order)

Evaluated in `derivePipitMood(breakdown, streakDays, settledUtangToday, hourOfDay)`:

1. **`cautious`** (Priority 1): Triggered when `breakdown.status === 'over'` OR `breakdown.budgetUtilizationPct >= 80` OR `breakdown.remainingToday < 0`. Pipit tilts head with watchful raised brows, guarding the coin slot gently.
2. **`cheering`** (Priority 2): Triggered when at least one *utang* was settled today (`settledUtangToday === true`). Pipit lifts both wings with a happy chirp beak and a small jade bamboo leaf accent.
3. **`celebrating`** (Priority 3): Triggered when `streakDays >= 3` and `breakdown.status === 'healthy'`. Pipit raises one wing toward a brass coin dropping into the *alkansya*.
4. **`cozy`** (Priority 4): Triggered during evening/night hours (`hourOfDay >= 21 || hourOfDay < 5`). Pipit tucks feathers down with calm closed-arc resting eyes perched snugly on the bamboo bank.
5. **`calm`** (Default): Everyday steady pace. Bright friendly eyes, balanced perch, steady posture.

---

## 4. Routing & Navigation Architecture

Barya uses lightweight, real browser-history hash routing so **Browser Back/Forward**, **bookmarks**, and **Open in New Tab** work identically across dev, preview, and static hosting without server rewrite rules:

- `#/` (or empty hash) → **Landing Page** (`/`)
- `#/app` or `#/app/today` → **App: Today (Answer-First Home)**
- `#/app/wallets` → **App: Wallets & Ledger**
- `#/app/utang` → **App: Utang & Splits**
- `#/app/bills` → **App: Bills & Runway**
- `#/app/settings` → **App: Settings, Backup & Pro**

Navigation inside the app:
- **Desktop (`>= 1024px`)**: Clean left navigation rail (`240px`) with Barya wordmark + 5 primary destination links (`Today`, `Wallets`, `Utang`, `Bills`, `Settings`) + quick triggers for **Share Vibe Card**, **Barya Pro**, currency toggle (`PHP`/`USD`), and theme toggle (`Light`/`Dark`), plus link back to Landing page.
- **Mobile (`< 1024px`)**: Compact sticky top bar (wordmark, Share Card icon button, Theme toggle, Pro badge/link) + persistent fixed bottom tab bar with 5 thumb-reachable `min-h-11` tab links (`Today`, `Wallets`, `Utang`, `Bills`, `Settings`). Zero hamburger drawers hiding primary tabs!

---

## 5. Data Model & Deterministic Ledger Math

All locked TypeScript types live in `src/types/ledger.ts`.

### 5.1 Precision & Currency Rules
- All monetary arithmetic passes through `roundMoney(value) = Math.round((value + Number.EPSILON) * 100) / 100`.
- `settings.currency` (`'PHP'` default, `'USD'` optional) controls currency formatting (`₱` vs `$`) across the ledger without silently mutating user-entered numeric values.
- Pro pricing explicitly renders `₱199` when currency is `PHP` and `$3.99` when currency is `USD`.
- All dates stored as local calendar strings `YYYY-MM-DD` via `toLocalDateString(date)` (never UTC `toISOString().slice(0, 10)` which shifts dates across Manila UTC+8 midnight boundaries!).

### 5.2 Wallet Running Balances
For each wallet `w`:
- Start at `balance = w.openingBalance`.
- For each transaction `tx`:
  - `kind === 'income'` and `tx.walletId === w.id` → `+tx.amount`
  - `kind === 'expense'` and `tx.walletId === w.id` → `-tx.amount`
  - `kind === 'transfer'`:
    - if `tx.walletId === w.id` → `-tx.amount`
    - if `tx.toWalletId === w.id` → `+tx.amount`
  - `kind === 'utang_lent'` and `tx.walletId === w.id` → `-tx.amount`
  - `kind === 'utang_borrowed'` and `tx.walletId === w.id` → `+tx.amount`
  - `kind === 'utang_settlement'` and `tx.walletId === w.id`:
    - Determine `dir = tx.settlementDirection ?? utangs.find(u => u.id === tx.utangId)?.direction ?? 'owed_to_me'`.
    - If `dir === 'owed_to_me'` → `+tx.amount` (someone paid you back into this wallet).
    - If `dir === 'i_owe'` → `-tx.amount` (you paid your debt from this wallet).

### 5.3 Safe to Spend Today (Exact, Zero Double-Counting Formula)
Given `state` and `todayDate` (default `new Date()`):
- `todayStr = toLocalDateString(todayDate)`
- `monthKey = getMonthKey(todayDate)` (`YYYY-MM`)
- `daysLeftInMonth = Math.max(1, getDaysInMonth(todayDate) - todayDate.getDate() + 1)` (inclusive of today)
- `spentBeforeToday`: sum of `expense` transactions in `monthKey` where `tx.date < todayStr`
- `spentToday`: sum of `expense` transactions where `tx.date === todayStr`
- `spentThisMonth = roundMoney(spentBeforeToday + spentToday)`
- `unpaidBillsRemaining`: sum of active `RecurringBill` amounts due in `monthKey` not yet marked paid (`bill.lastPaidMonth !== monthKey` for monthly; remaining due occurrences in `monthKey` after `lastPaidDate` for weekly/biweekly)
- `remainingBeforeToday = roundMoney(settings.monthlyBudget - spentBeforeToday - unpaidBillsRemaining)`
- `dailyAllowanceToday = remainingBeforeToday <= 0 ? 0 : roundMoney(remainingBeforeToday / daysLeftInMonth)`
- `remainingToday = roundMoney(dailyAllowanceToday - spentToday)`
- `safeToSpendToday = Math.max(0, remainingToday)`
- `remainingBudget = roundMoney(settings.monthlyBudget - spentThisMonth - unpaidBillsRemaining)`
- `budgetUtilizationPct = settings.monthlyBudget > 0 ? Math.round(((spentThisMonth + unpaidBillsRemaining) / settings.monthlyBudget) * 100) : 0`
- `status`:
  - `'over'` if `remainingBudget < 0` or `remainingToday < 0`
  - `'cautious'` if `budgetUtilizationPct >= 80`
  - `'healthy'` otherwise

Logging a `₱245` expense today reduces `safeToSpendToday` by **exactly `₱245`**.

### 5.4 Cashflow Runway (30-Day Free / 90-Day Pro)
- `startingLiquidBalance`: sum of balances of active non-credit wallets (`kind !== 'credit'`).
- Horizon: `90` days computed; events strictly beyond day 30 carry `isProHorizon: true`. Free users see the full 30-day chronological timeline and an honest Pro upgrade prompt to reveal days 31 to 90.
- Chronological events collected day-by-day from tomorrow through `+horizonDays`:
  - **Paydays**: for each day matching `settings.paydayDays` (clamped to month's last day, e.g., day 30 on February fires on Feb 28/29!), add `+settings.expectedPaydayIncome`.
  - **Recurring Bills**: active bills occurring on that calendar day (monthly on clamped `dueDay`; biweekly every 14 days; weekly every 7 days), skipping the current month's occurrence if already paid (`lastPaidMonth === monthKey`), subtract `-bill.amount`.
  - **Open Utang Due Dates**: open `UtangRecord` entries with a `dueDate` inside the window (`+amount` if `owed_to_me`, `-amount` if `i_owe`).
- Track running `projectedBalance`, `lowestProjectedBalance`, `lowestBalanceDate`, and `endingBalance`.

---

## 6. Natural-Language Parser Grammar (`src/engine/nlpParser.ts`)

Runs 100% locally in <5 ms on Taglish + English input.

### 6.1 Amount Parsing Rules
- Recognizes: `₱245`, `PHP 245`, `P245`, `$12.50`, `28k`, `1.5K`, `2,450.50`, `245 pesos`, `245php`, plain integers/decimals.
- Rejects embedded alphanumeric product tokens (`3in1`, `7eleven`, `24/7`, `bdo2`) and ISO date strings (`2026-12-31`) when scanning for the monetary amount.
- Rejects `<= 0` or `NaN` amounts, returning `amount: null`, `confidence: 'low'`, and a clear warning (`"Add an amount to save this entry, such as 245 or 1.5k."`).

### 6.2 Kind Detection Priority
1. **Transfer**: `transfer`, `lipat`, `move` paired with two distinct wallet names (`"transfer 2000 bpi to gcash"`, `"lipat 1500 cash to maya"`).
2. **Utang Lent (`owed_to_me`)**: `"utang ni <Name>"`, `"lent <Name>"`, `"pahiram kay <Name>"`, `"pahiram <Name>"`, `"<Name> owes me"`, `"split with <Name>"`.
3. **Utang Borrowed (`i_owe`)**: `"utang ko kay <Name>"`, `"utang kay <Name>"`, `"borrowed <amt> from <Name>"`, `"borrowed from <Name>"`, `"i owe <Name>"`, `"hiram kay <Name>"`.
4. **Income**: `sweldo`, `sahod`, `salary`, `payday`, `freelance`, `client paid`, `bayad sakin`, `bonus`, `allowance`, `refund`, `cashback`, `received`, `commission`, `raket`.
5. **Expense** (default).

### 6.3 Date, Wallet & Category Resolution
- **Date**: `yesterday` / `kahapon` → `today - 1 day`; `today` / `ngayon` → `today`; explicit `YYYY-MM-DD` → preserved.
- **Wallet**: matches active wallets by lowercase `name` or any entry in `wallet.aliases` (word-boundary match). Falls back to first active wallet with `matchedWalletByDefault: true`.
- **Category**: deterministic keyword dictionary across all 13 `CategoryId` values covering Filipino everyday brands and Taglish terms (`jollibee`, `mcdo`, `silog`, `kape`, `zus`, `palengke`, `angkas`, `jeep`, `pamasahe`, `meralco`, `pldt`, `maynilad`, `upa`, `mercury drug`, `shopee`, `lazada`, `sweldo`, `raket`).

---

## 7. Ask Barya Deterministic Q&A Engine (`src/engine/qaEngine.ts`)

Answers user questions instantaneously over the local `LedgerState`, citing exact matching transactions, wallets, or utang records:

| Intent | Example Taglish / English Prompts | Deterministic Output |
|---|---|---|
| `safe_today` | "How much can I spend today?", "Magkano pwede gastusin ngayon?" | Exact `safeToSpendToday`, daily allowance, spent today |
| `affordability` | "Can I afford a 3500 purchase?", "Kaya ba ng budget ang 2500?" | Compares target amount against both `remainingBudget` and liquid wallet balance; clear Yes / Caution / Over answer |
| `utang_summary` | "Who still owes me money?", "Sino may utang sakin?", "Magkano utang ko?" | Totals for `owed_to_me` and `i_owe` + open people citations |
| `week_comparison` | "Compare this week vs last week", "Mas magastos ba ako this week?" | Monday-start 7-day expense comparison with exact peso & % delta |
| `wallet_balances` | "How much is left in GCash?", "Magkano laman ng wallets ko?" | Specific matched wallet or all active wallets + total liquid balance |
| `top_expenses` | "What are my biggest expenses this month?", "Saan napunta pera ko?" | Top 5 expenses this month + top category share |
| `spend_category` | "How much did I spend on coffee this month?", "Magkano gastos sa food?" | Filtered sum + count + matching transaction citations (supports category OR merchant keyword like `jollibee`!) |
| `fallback` | Unrecognized query | Friendly prompt with 4 clickable example questions |

---

## 8. Feature Surfaces & User Flows

### 8.1 Landing Page (`#/`)
- Clean editorial top bar: Barya wordmark + Pipit icon, currency toggle (`PHP`/`USD`), theme toggle, `"Open App Free"` link.
- **Hero (fits cleanly above the fold at `1280 × 800`)**:
  - Concise two-line headline (no accent-word trick, no gradient text): *"Log money in one line. Know what is safe today."*
  - Plain one-sentence subhead explaining offline Taglish/English tracking.
  - **Live Interactive Try-It Bar**: Pre-loaded example chips (`"Jollibee lunch 245 gcash"`, `"sweldo 28k bpi"`, `"utang ni Mark 500 dinner"`) + live text input that parses in real time via `parseEntry` and renders the parsed preview pill immediately, plus `"Save and Open in App"` action that commits the entry straight into the ledger and navigates to `#/app/today`!
  - Pipit mascot perched beside the hero workspace.
- **Why Barya Kills Bloated Dashboards**: 3 concise plain-type comparison points (no icon tiles, no `"01/02/03"` numbering) contrasting form-heavy apps with Barya's Safe-to-Spend answer, Ask Barya Q&A, and Utang ledger.
- **Privacy Pledge**: Honest, verifiable statement: 100% local `localStorage`, zero signup, zero trackers, exportable JSON/CSV anytime.
- **Transparent Pricing (`Free Forever` vs `Barya Pro — ₱199 / $3.99 One-Time`)**: Honest two-column comparison without fake "Most Popular" glow cards or repeated checklists, with `VITE_CHECKOUT_URL` hook and local Pro Preview toggle.

### 8.2 Core App (`#/app/*`)
1. **Today (`#/app/today`)**:
   - **Quick-Log Bar**: Taglish/English input + Web Speech API voice button (gracefully hidden/disabled when unsupported) + live editable **Human-in-the-Loop Preview Pill** + learned 1-tap habit chips.
   - **Hero Safe-to-Spend Card**: Prominent tabular amount, Pipit mascot reacting to live state, clear status pill, and `<details>` / expandable **Show Math Breakdown** showing every exact subtraction and remaining day count.
   - **Ask Barya Bar**: Deterministic Q&A input + 4 quick question chips + answer panel citing exact transactions.
   - **Recent Activity Feed**: Clean chronological ledger rows with inline edit & delete actions (triggers accessible Undo toast).
2. **Wallets (`#/app/wallets`)**:
   - Active wallet balance cards (Cash, GCash, Maya, Bank, Credit), liquid total, quick **Transfer Between Wallets** form, **Add Wallet** form (enforcing `FREE_WALLET_LIMIT = 3` with clean Pro modal trigger on 4th wallet), and full searchable/filterable transaction history.
3. **Utang (`#/app/utang`)**:
   - `"Owed to Me"` and `"I Owe"` tabs with exact open totals, **Add Utang** form, one-tap **Mark Paid** with wallet selector (atomically settles utang + posts `utang_settlement` transaction), and one-tap **Copy Polite Reminder** with Taglish & English presets.
4. **Bills & Runway (`#/app/bills`)**:
   - Active recurring bills with due-day status and one-tap **Mark Bill Paid** (atomically logs expense + marks `lastPaidMonth`), **Add Bill** form, and chronological **Cashflow Runway** timeline (30 days Free, 90 days Pro) highlighting payday inflows, bill outflows, and lowest projected balance.
5. **Settings & Data (`#/app/settings`)**:
   - Monthly budget, payday days (`[15, 30]`), expected payday income, nickname for Share Card, currency (`PHP`/`USD`), theme (`Light`/`Dark`/`System`), **Barya Pro** unlock status + local preview toggle, Pro **Export CSV** / **Export JSON** / **Restore JSON Backup**, and **Load Sample Month** / **Start Fresh** buttons.
6. **Viral 9:16 Vibe Card Modal (`ShareCardModal`)**:
   - Live scaled canvas preview (`1080 × 1920` output), **Privacy Shield ON by default**, 4 themes (2 Free + 2 Pro), and 1-tap **Download Story PNG**.

---

## 9. Monetization & Launch Readiness

- **Free Tier**: Unlimited natural-language & voice logging, Safe-to-Spend engine, Ask Barya Q&A, up to 3 active wallets, full Utang ledger + reminders, recurring bills + 30-day runway, 2 Share Card themes.
- **Barya Pro (`₱199` / `$3.99` One-Time Lifetime)**: Unlimited wallets (>3), CSV & JSON backup/restore, 90-day Cashflow Runway, 2 extra Share Card themes (`bamboo_jade`, `brass_ledger`).
- **Checkout Hook**: Reads `import.meta.env.VITE_CHECKOUT_URL`. When set, the primary upgrade button links directly to checkout (PayMongo, LemonSqueezy, Gumroad, or Stripe). When unset, shows transparent configuration note + explicit **"Preview Pro Unlock (Local)"** switch so users and reviewers can test both tiers cleanly.
