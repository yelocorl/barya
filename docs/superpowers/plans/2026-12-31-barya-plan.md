# Barya Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **Barya**, an offline-first, anti-slop natural-language money, budget, and *utang* companion PWA + conversion-ready landing page in Vite + React + TypeScript + Tailwind CSS across 3 parallel builders with zero file overlap.

**Architecture:** All domain types (`src/types/ledger.ts`) and semantic design tokens (`src/styles/tokens.css`, `src/index.css`) are locked in Stage 1. Stage 2 splits into three completely isolated ownership lanes: `engine-dev` builds the deterministic local NLP parser, budget/runway math, Q&A engine, CSV/JSON backup, sample ledger generator, and `localStorage` store with full Vitest coverage; `brand-ui-dev` builds the Pipit SVG mascot, 1080×1920 Canvas Vibe Card studio, anti-slop landing page, responsive app shell, and Pro upgrade modal; `app-ui-dev` builds the interactive app screens (Quick-Log + Voice, Today, Wallets, Utang, Bills & Runway, Settings, Undo toast) and wires everything in `src/App.tsx`.

**Tech Stack:** Vite 6, React 19, TypeScript 5.8 (strict), Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React (`strokeWidth={1.75}`), Vitest 3, ESLint 9.

**Spec:** `docs/superpowers/specs/2026-12-31-barya-design.md`

---

## Global Constraints

- **Shell & Tooling (Windows PowerShell 5.1)**: ALWAYS invoke `npm.cmd` and `npx.cmd` (never `npm` or `npx`). Use `;` and check `$LASTEXITCODE` (never `&&`).
- **Locked Contracts**: Do NOT modify `src/types/ledger.ts`, `src/styles/tokens.css`, or `src/index.css` unless coordinated across lanes. Consume exact exported types and constants (`FREE_WALLET_LIMIT = 3`, `FREE_RUNWAY_DAYS = 30`, `PRO_RUNWAY_DAYS = 90`, `PRO_PRICE_PHP = 199`, `PRO_PRICE_USD = 3.99`).
- **Zero File Overlap**:
  - `engine-dev`: `src/engine/*`, `src/store/*`, `src/data/*`, `src/engine/__tests__/*`
  - `brand-ui-dev`: `src/components/mascot/*`, `src/components/share/*`, `src/components/landing/*`, `src/components/layout/*`
  - `app-ui-dev`: `src/components/app/*`, `src/App.tsx`
- **Anti-Slop Guardrails**: Zero purple/indigo/violet colors, zero gradients on UI surfaces or text, zero sparkle icons, zero emojis as UI icons, zero `icon-tile` boxes, zero `edge-stripe` left borders, zero `nested-cards`, zero `tracked-caps-label`, zero `template-punctuation` (`·` chains or `→` glued to labels), zero `accent-word` headings, zero `em-dash` (`—`) in short UI copy, zero `transition-all` or `hover:scale-*`, zero `font-black` (max weight `700`), zero invented stats/testimonials, zero `"Oops!"` errors, zero `"Welcome back!"` banners, zero `"No credit card required"` lines.
- **Accessibility Floor**: Real `<button>` and `<a href>` only (zero clickable `<div>`/`<span>`), `min-h-11` (`44px`) touch targets, explicit `<label>` or `aria-label` on all fields, `16px` minimum input font size, visible `:focus-visible` ring, WCAG AA contrast in both light (`#FAF7F2`) and dark (`#161412`), `font-money` (`tabular-nums`) on all currency amounts.
- **Lucide House Style**: Use action-named icons with `strokeWidth={1.75}` and `aria-hidden="true"` when paired with visible text. Never import `Sparkles`, `Zap`, `Rocket`, `Shield`, or `TrendingUp`.

## Review Focus

1. **Multi-number, missing-amount, and negative Taglish entries**: Input like `"3in1 coffee 45 gcash"` must extract `45` (ignoring `3in1`), `"Jollibee lunch"` must return `amount: null` with a helpful warning instead of `0`/`NaN`, and the store must refuse any transaction `<= 0`. (Pinned in Task 1 & Task 4)
2. **Same-day Safe-to-Spend exactness and month-end boundary**: Logging a `₱245` expense today must lower `safeToSpendToday` by exactly `₱245` (zero double-counting), and on the last day of a month (`daysLeftInMonth === 1`, including Feb 28/29), `safeToSpendToday` clamps cleanly at `0` without dividing by zero. (Pinned in Task 2)
3. **Utang settlement idempotency and deleted-utang balance integrity**: Calling `settleUtang` twice on the same record must return `{ ok: false }` without duplicating wallet movement, and `calculateWalletBalances` must preserve the inflow/outflow sign via `tx.settlementDirection` even if the `UtangRecord` is deleted later. (Pinned in Task 2 & Task 4)
4. **Corrupted `localStorage` and malformed JSON backup recovery**: Corrupted JSON, wrong schema version, or invalid negative amounts in `localStorage` or an imported backup file must never crash; storage recovers safely and `parseImportedLedgerJson` returns `{ ok: false, error }` with plain actionable wording. (Pinned in Task 4)
5. **Free-tier 3-wallet cap and Web Speech API unavailability**: Adding a 4th active wallet when `isPro === false` must return `{ ok: false, requiresPro: true }` (succeeding after archiving a wallet or enabling Pro), and browsers without `SpeechRecognition` / `webkitSpeechRecognition` must render the Quick-Log bar cleanly without throwing. (Pinned in Task 4 & Task 9)

---

## Lane A: `engine-dev` (Deterministic Core, Store & Tests)

Owned paths: `src/engine/*`, `src/store/*`, `src/data/*`, `src/engine/__tests__/*`

### Task 1: Money Utilities & Taglish/English NLP Parser

**Files:**
- Create: `src/engine/money.ts`
- Create: `src/engine/nlpParser.ts`
- Test: `src/engine/__tests__/nlpParser.test.ts`

**Interfaces:**
- Consumes: `CurrencyCode`, `CategoryId`, `ParsedEntry`, `TransactionKind`, `UtangDirection`, `Wallet` from `@/types/ledger`
- Produces:
  - `src/engine/money.ts`:
    - `roundMoney(value: number): number`
    - `getCurrencySymbol(currency: CurrencyCode): string`
    - `formatMoney(amount: number, currency: CurrencyCode, options?: { signed?: boolean; compact?: boolean }): string`
    - `toLocalDateString(date: Date): string`
    - `parseLocalDate(dateStr: string): Date`
    - `addDays(dateStr: string, days: number): string`
    - `getMonthKey(date: Date | string): string`
    - `getDaysInMonth(year: number, monthIndexZeroBased: number): number`
  - `src/engine/nlpParser.ts`:
    - `parseNaturalInput(rawInput: string, wallets: Wallet[], referenceDate?: Date): ParsedEntry`

- [ ] **Step 1: Write failing tests in `src/engine/__tests__/nlpParser.test.ts`**

Cover:
- `"Jollibee lunch 245 gcash"` -> `kind: 'expense'`, `amount: 245`, `category: 'food'`, `walletId: 'w-gcash'`
- `"sweldo 28k bpi"` -> `kind: 'income'`, `amount: 28000`, `category: 'salary'`, `walletId: 'w-bpi'`
- `"utang ni Mark 500 dinner"` -> `kind: 'utang_lent'`, `utangDirection: 'owed_to_me'`, `counterparty: 'Mark'`, `amount: 500`
- `"utang ko kay Carlo 1.2k grab"` -> `kind: 'utang_borrowed'`, `utangDirection: 'i_owe'`, `counterparty: 'Carlo'`, `amount: 1200`
- `"paid Meralco 3450 maya"` -> `kind: 'expense'`, `category: 'bills'`, `amount: 3450`, `walletId: 'w-maya'`
- `"transfer 2000 bpi to gcash"` -> `kind: 'transfer'`, `amount: 2000`, `walletId: 'w-bpi'`, `toWalletId: 'w-gcash'`
- `"iced latte 165 kahapon cash"` -> date equals `referenceDate - 1 day`, `category: 'coffee'`
- Review Focus #1: `"3in1 coffee 45 gcash"` -> `amount: 45` (not `3`); `"Jollibee lunch"` -> `amount: null`, `confidence: 'low'`, non-empty `warnings`; `"-500 test"` -> `amount: null`

- [ ] **Step 2: Run test to verify failure**

Run: `npx.cmd vitest run src/engine/__tests__/nlpParser.test.ts`
Expected: FAIL (module not found)

- [ ] **Step 3: Implement `src/engine/money.ts` and `src/engine/nlpParser.ts`**

Implement exact cent-safe rounding (`Math.round((value + Number.EPSILON) * 100) / 100`), local calendar date utilities (never UTC shift), currency formatting (`₱` / `$`), and the deterministic Taglish + English NLP parser matching Section 6 of the spec. Strip alphanumeric product tokens (`/\b\d+[a-z]+\d*\b/i` except shorthand `k`/`m`/`php`/`p`) before extracting amounts so `"3in1 coffee 45"` parses `45`.

- [ ] **Step 4: Run tests to verify pass**

Run: `npx.cmd vitest run src/engine/__tests__/nlpParser.test.ts`
Expected: PASS

---

### Task 2: Deterministic Ledger Math, Safe-to-Spend, Runway, Vibe & Reminders

**Files:**
- Create: `src/engine/calculations.ts`
- Test: `src/engine/__tests__/calculations.test.ts`

**Interfaces:**
- Consumes: `LedgerState`, `WalletBalanceSummary`, `SafeToSpendBreakdown`, `CashflowRunway`, `HabitChip`, `PipitMood`, `VibeSummary`, `UtangRecord`, `ReminderLanguage`, `CurrencyCode`, `FREE_RUNWAY_DAYS`, `PRO_RUNWAY_DAYS` from `@/types/ledger`; helpers from `@/engine/money`
- Produces (`src/engine/calculations.ts`):
  - `calculateWalletBalances(state: LedgerState, referenceDate?: Date): WalletBalanceSummary[]`
  - `calculateSafeToSpend(state: LedgerState, referenceDate?: Date): SafeToSpendBreakdown`
  - `calculateCashflowRunway(state: LedgerState, referenceDate?: Date): CashflowRunway`
  - `deriveHabitChips(state: LedgerState, limit?: number): HabitChip[]`
  - `calculateLoggingStreak(transactions: Transaction[], referenceDate?: Date): number`
  - `derivePipitMood(breakdown: SafeToSpendBreakdown, streakDays: number, settledUtangToday: boolean, hourOfDay: number): PipitMood`
  - `deriveVibeSummary(state: LedgerState, referenceDate?: Date): VibeSummary`
  - `buildUtangReminderText(utang: UtangRecord, currency: CurrencyCode, language: ReminderLanguage): string`

- [ ] **Step 1: Write failing tests in `src/engine/__tests__/calculations.test.ts`**

Cover:
- Wallet running balances across income, expense, transfer, `utang_lent`, `utang_borrowed`, and `utang_settlement` (both `owed_to_me` inflow and `i_owe` outflow).
- Review Focus #3: `utang_settlement` preserves inflow/outflow sign via `tx.settlementDirection` even when `state.utangs` is empty.
- Review Focus #2: Logging a `₱245` expense on `referenceDate` reduces `safeToSpendToday` by EXACTLY `245` with zero double-counting; on month-end (`2026-02-28`, `daysLeftInMonth === 1`) over-budget clamps `safeToSpendToday` to `0` and sets `status: 'over'`.
- Cashflow runway projects 90 days of events (payday day `30` clamped to `28` in Feb), tagging events > 30 days with `isProHorizon: true`, and computes exact `lowestProjectedBalance` and `endingBalance`.
- Habit chips group recurring merchant/description entries by frequency and return top N clean prefill strings.
- `derivePipitMood` obeys priority order (`cautious` > `cheering` > `celebrating` > `cozy` > `calm`).
- `buildUtangReminderText` generates polite, non-pushy Taglish and English copy containing the person's name, formatted amount, and reason, with zero em dashes.

- [ ] **Step 2: Run test to verify failure**

Run: `npx.cmd vitest run src/engine/__tests__/calculations.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/engine/calculations.ts`**

Implement every exported function strictly following Section 5 & Section 3.2 of the spec with `roundMoney` on all totals.

- [ ] **Step 4: Run tests to verify pass**

Run: `npx.cmd vitest run src/engine/__tests__/calculations.test.ts`
Expected: PASS

---

### Task 3: Ask Barya Deterministic Q&A Engine

**Files:**
- Create: `src/engine/qaEngine.ts`
- Test: `src/engine/__tests__/qaEngine.test.ts`

**Interfaces:**
- Consumes: `LedgerState`, `QaAnswer`, `QaIntent`, `QaCitation`, `CATEGORY_META` from `@/types/ledger`; helpers from `@/engine/money` and `@/engine/calculations`
- Produces (`src/engine/qaEngine.ts`):
  - `SUGGESTED_QUESTIONS: readonly string[]`
  - `answerQuestion(question: string, state: LedgerState, referenceDate?: Date): QaAnswer`

- [ ] **Step 1: Write failing tests in `src/engine/__tests__/qaEngine.test.ts`**

Cover all 7 intents + fallback:
- `"How much did I spend on coffee this month?"` -> `intent: 'spend_category'`, exact coffee total and matching citations
- `"Magkano gastos ko sa Jollibee?"` -> `intent: 'spend_category'`, matches merchant substring `"Jollibee"`
- `"Can I afford a 3500 purchase?"` -> `intent: 'affordability'`, compares against remaining budget and liquid balance
- `"Who still owes me money?"` -> `intent: 'utang_summary'`, lists open `owed_to_me` records as citations
- `"Compare this week vs last week"` -> `intent: 'week_comparison'`, computes Monday-anchored weekly totals and delta
- `"How much is left in GCash?"` -> `intent: 'wallet_balances'`, cites GCash balance
- `"What are my biggest expenses this month?"` -> `intent: 'top_expenses'`, sorted descending top 5 expenses
- `"How much can I spend today?"` -> `intent: 'safe_today'`
- `"xyz random gibberish"` -> `intent: 'fallback'` with suggested follow-ups and zero `"Oops"` wording

- [ ] **Step 2: Run test to verify failure**

Run: `npx.cmd vitest run src/engine/__tests__/qaEngine.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/engine/qaEngine.ts`**

Implement deterministic intent classification, category/merchant extraction, timeframe filtering, and exact citation builders per Section 7 of the spec.

- [ ] **Step 4: Run tests to verify pass**

Run: `npx.cmd vitest run src/engine/__tests__/qaEngine.test.ts`
Expected: PASS

---

### Task 4: Backup (CSV/JSON), Sample/Fresh Ledger Data, and Local Store

**Files:**
- Create: `src/engine/backup.ts`
- Create: `src/data/sampleLedger.ts`
- Create: `src/store/useLedgerStore.ts`
- Test: `src/engine/__tests__/storeAndBackup.test.ts`

**Interfaces:**
- Consumes: All types and constants from `@/types/ledger`; helpers from `@/engine/money`
- Produces:
  - `src/engine/backup.ts`:
    - `exportTransactionsToCsv(state: LedgerState): string`
    - `exportLedgerToJson(state: LedgerState): string`
    - `parseImportedLedgerJson(raw: string): ImportResult`
  - `src/data/sampleLedger.ts`:
    - `createSampleLedger(referenceDate?: Date): LedgerState`
    - `createFreshLedger(referenceDate?: Date, currency?: CurrencyCode): LedgerState`
  - `src/store/useLedgerStore.ts`:
    - `STORAGE_KEY = 'barya.ledger.v1'`
    - `loadInitialState(referenceDate?: Date): LedgerState`
    - `persistLedgerState(state: LedgerState): void`
    - `applyAddWallet(state: LedgerState, input: NewWalletInput): { nextState: LedgerState; result: ActionResult<Wallet> }`
    - `applySettleUtang(state: LedgerState, utangId: string, walletId: string, date: string): { nextState: LedgerState; result: ActionResult<Transaction> }`
    - `applyMarkBillPaid(state: LedgerState, billId: string, walletId?: string, date?: string): { nextState: LedgerState; result: ActionResult<Transaction> }`
    - `useLedgerStore(): LedgerStoreValue`

- [ ] **Step 1: Write failing tests in `src/engine/__tests__/storeAndBackup.test.ts`**

Cover:
- `createSampleLedger(refDate)` creates 3 starter wallets (Cash, GCash, BPI — fitting cleanly within `FREE_WALLET_LIMIT = 3` so Free users immediately experience the 4th-wallet Pro gate cleanly!), realistic Philippine transactions anchored to `refDate`'s month (coffee, Jollibee, Angkas, groceries, Meralco paid, sweldo), 3 open/settled utang records (Mark, Ana, Carlo), and 4 realistic recurring bills (Meralco, PLDT Fiber, Rent, Spotify).
- `createFreshLedger()` creates 3 zero-balance starter wallets (Cash, GCash, BPI) and empty transactions/utangs/bills.
- CSV export escapes commas/quotes cleanly and includes header row; JSON export round-trips via `parseImportedLedgerJson`.
- Review Focus #4: `parseImportedLedgerJson` rejects invalid JSON, wrong version, missing arrays, or negative transaction amounts with `{ ok: false, error }` (never throws, never says `"Oops"`); `loadInitialState` recovers gracefully if `localStorage` contains corrupted JSON.
- Review Focus #5: `applyAddWallet` returns `{ ok: false, requiresPro: true }` when 3 active wallets exist and `isPro === false`, succeeds when `isPro === true`, and succeeds if an existing wallet is archived first.
- Review Focus #3: `applySettleUtang` atomically marks utang `'settled'` and creates an `utang_settlement` transaction with `settlementDirection`; calling `applySettleUtang` a second time returns `{ ok: false }` with zero duplicate transaction.
- Review Focus #1: Adding a transaction with `amount <= 0` or `NaN` returns `{ ok: false }` without mutating state.
- `applyMarkBillPaid` atomically posts an expense transaction and sets `lastPaidMonth` / `lastPaidDate`.

- [ ] **Step 2: Run test to verify failure**

Run: `npx.cmd vitest run src/engine/__tests__/storeAndBackup.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `src/engine/backup.ts`, `src/data/sampleLedger.ts`, and `src/store/useLedgerStore.ts`**

Keep pure reducer/transition functions (`applyAddWallet`, `applySettleUtang`, `applyMarkBillPaid`, etc.) exported alongside `useLedgerStore` so unit tests run directly in Node Vitest without needing DOM mocks. Guard all `localStorage` reads/writes in `try/catch` for private-browsing/SSR safety. Every destructive or settlement action records an `UndoSnapshot` so `undoLastAction()` restores `previousState` cleanly.

- [ ] **Step 4: Run full Vitest suite and lint/build check**

Run: `npm.cmd test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm.cmd run lint`
Expected: All tests PASS, lint exits 0.

---

## Lane B: `brand-ui-dev` (Mascot, Share Card Studio, Landing Page & Shell)

Owned paths: `src/components/mascot/*`, `src/components/share/*`, `src/components/landing/*`, `src/components/layout/*`

### Task 5: Original SVG Mascot — Pipit (`PipitMascot.tsx`)

**Files:**
- Create: `src/components/mascot/PipitMascot.tsx`

**Interfaces:**
- Consumes: `PipitMascotProps`, `PipitMood` from `@/types/ledger`
- Produces: `export function PipitMascot(props: PipitMascotProps): JSX.Element`

- [ ] **Step 1: Build `PipitMascot.tsx`**

Craft an original, warm editorial SVG illustration of **Pipit** (Philippine Maya bird: chestnut wing/body, dark head hood, golden beak, expressive eyes) perched on a slotted bamboo *alkansya* coin bank.
- Support `size`: `'sm'` (`56px`), `'md'` (`88px`), `'lg'` (`128px`).
- Support all 5 `PipitMood` states (`'calm'`, `'celebrating'`, `'cautious'`, `'cheering'`, `'cozy'`) with distinct wing posture, eye expressions, beak/cheek details, and optional brass coin (`showCoin`).
- Include accessible `<svg role="img" aria-label={...}>` and optional plain caption below without exclamation-mark spam.
- Respect `prefers-reduced-motion` (static SVG, no looping decorative bounce/pulse).

---

### Task 6: 1080×1920 Viral Share Card Renderer & Modal (`ShareCardModal`)

**Files:**
- Create: `src/components/share/renderVibeCard.ts`
- Create: `src/components/share/ShareCardModal.tsx`

**Interfaces:**
- Consumes: `ShareCardModalProps`, `ShareCardTheme`, `PRO_SHARE_CARD_THEMES`, `VibeSummary`, `CurrencyCode`, `CATEGORY_META` from `@/types/ledger`
- Produces:
  - `src/components/share/renderVibeCard.ts`:
    - `export interface VibeCardRenderOptions { summary: VibeSummary; currency: CurrencyCode; theme: ShareCardTheme; privacyShield: boolean; userName?: string }`
    - `export function renderVibeCardToCanvas(canvas: HTMLCanvasElement, options: VibeCardRenderOptions): void`
  - `src/components/share/ShareCardModal.tsx`:
    - `export function ShareCardModal(props: ShareCardModalProps): JSX.Element | null`

- [ ] **Step 1: Implement `src/components/share/renderVibeCard.ts`**

Draw a crisp `1080 × 1920` (9:16 IG Story / TikTok vertical) editorial ledger poster directly onto HTML5 Canvas:
- 4 distinct flat/paper-ruled themes (zero purple/neon gradients):
  - `terracotta_paper`: warm cream paper (`#FAF7F2`), terracotta clay header rule (`#C2410C`), charcoal ink (`#1C1917`), subtle horizontal notebook ledger lines.
  - `warm_ink`: deep charcoal ink (`#161412`), warm cream type (`#F5F0E8`), brass & terracotta rules.
  - `bamboo_jade` (Pro): pale bamboo (`#F2F7F4`), deep Philippine jade (`#0F766E`), warm dark ink.
  - `brass_ledger` (Pro): parchment (`#FBF6EA`), burnished brass (`#B45309`), espresso ink.
- Draw vector Pipit perched on bamboo *alkansya* matching `summary.mood` directly with Canvas 2D primitives.
- Show: Budget Health Grade (`summary.healthGrade`), Logging Streak (`summary.streakDays` days), Spending Personality (`summary.spendingPersonality`), Top Category & % share.
- **Privacy Shield** (`privacyShield === true`, default ON): masks exact monetary figures (`"Protected by Privacy Shield"`) while showing grade, streak, personality, and percentage share. When toggled OFF, renders exact formatted `monthlySpent` and `safeToSpendToday`.
- Clean `barya` wordmark footer (`"Tracked offline on Barya"`).

- [ ] **Step 2: Implement `src/components/share/ShareCardModal.tsx`**

Accessible modal dialog (`role="dialog" aria-modal="true"`, Escape closes, backdrop click closes, explicit close button `min-h-11 min-w-11`):
- Live preview `<canvas>` displaying the `1080 × 1920` card scaled cleanly into a crisp 9:16 frame (`aspect-[9/16]`).
- Privacy Shield toggle button (ON by default, clear `"Privacy Shield: On"` / `"Off"` state with `EyeOff`/`Eye` icon, `strokeWidth={1.75}`).
- 4 theme selector buttons; selecting `bamboo_jade` or `brass_ledger` when `!isPro` triggers `onRequestUpgrade('Unlock bamboo and brass story themes with Barya Pro.')`.
- Primary `"Download Story PNG"` button exporting `barya-vibe-card.png`.

---

### Task 7: Responsive App Shell & Honest Pro Upgrade Modal

**Files:**
- Create: `src/components/layout/AppShell.tsx`
- Create: `src/components/layout/ProUpgradeModal.tsx`

**Interfaces:**
- Consumes: `AppShellProps`, `ProUpgradeModalProps`, `AppTab`, `PRO_PRICE_PHP`, `PRO_PRICE_USD`, `FREE_WALLET_LIMIT` from `@/types/ledger`
- Produces:
  - `export function AppShell(props: AppShellProps): JSX.Element`
  - `export function ProUpgradeModal(props: ProUpgradeModalProps): JSX.Element | null`

- [ ] **Step 1: Implement `src/components/layout/AppShell.tsx`**

- Skip-to-content link (`#main-content`).
- Desktop (`lg:grid lg:grid-cols-[240px_minmax(0,1fr)]`): left navigation rail with Barya wordmark (`<a href="#/">`), 5 semantic `<a href="#/app/<tab>">` links (`Today`, `Wallets`, `Utang`, `Bills`, `Settings`) displaying plain numeric count pills for `openUtangCount` and `unpaidBillsCount` (only when `> 0`), plus action buttons for **Share Vibe Card**, **Barya Pro** (or `"Pro Active"` badge when `isPro`), currency switcher (`PHP`/`USD`), and Light/Dark theme toggle.
- Mobile (`< lg`): sticky top header (wordmark link, Share button, Theme button, Pro button) + fixed bottom tab navigation bar with all 5 destinations (`min-h-11` targets, `pb-[env(safe-area-inset-bottom)]`), zero hamburger menu.
- Never use `icon-tile` squares or `tracked-caps-label` headers; keep icons inline in text color with `strokeWidth={1.75}`.

- [ ] **Step 2: Implement `src/components/layout/ProUpgradeModal.tsx`**

- Honest one-time lifetime offer: `₱199` (in PHP mode) or `$3.99` (in USD mode), paid once, kept forever.
- Lists only the 4 real Pro unlocks (Unlimited wallets beyond 3, CSV & JSON backup and restore, 90-day cashflow runway forecast, Bamboo Jade and Brass Ledger story card themes) — never repeats free features to pad the list.
- If `triggerReason` is provided, displays it calmly at the top.
- Launch hook: if `checkoutUrl` (from `VITE_CHECKOUT_URL`) is non-empty, renders `<a href={checkoutUrl} target="_blank" rel="noopener noreferrer">` primary CTA `"Unlock Barya Pro"`. Otherwise states plainly that live checkout connects via `VITE_CHECKOUT_URL`.
- Always includes a clearly labeled local testing control: `"Preview Pro Unlock (Local)"` switch calling `onToggleProPreview(!isPro)` so users/reviewers can verify both Free and Pro states immediately.

---

### Task 8: Anti-Slop Editorial Landing Page (`LandingPage.tsx`)

**Files:**
- Create: `src/components/landing/LandingPage.tsx`

**Interfaces:**
- Consumes: `LandingPageProps`, `ParsedEntry`, `CATEGORY_META`, `FREE_WALLET_LIMIT`, `PRO_PRICE_PHP`, `PRO_PRICE_USD` from `@/types/ledger`; `PipitMascot` from `@/components/mascot/PipitMascot`
- Produces: `export function LandingPage(props: LandingPageProps): JSX.Element`

- [ ] **Step 1: Implement `src/components/landing/LandingPage.tsx`**

Follow `unslop-anything` site rules strictly:
- **Top nav**: Barya wordmark + small Pipit mark, currency toggle (`PHP`/`USD`), Light/Dark toggle, `<a href="#/app/today">` `"Open App Free"`.
- **Hero (fits above the fold at `1280 × 800`)**:
  - Two-line Fraunces headline (uniform color, zero accent-word tricks, zero gradient text): `"Log money in one line. Know what is safe today."`
  - One-sentence plain subtitle: `"Type or speak Taglish and English expenses, check what is left for today, and settle utang offline on your device."`
  - **Live Interactive Try-It Bar**: Real `<form>` with `<label>` + `<input>` pre-seeded or clickable sample chips (`"Jollibee lunch 245 gcash"`, `"sweldo 28k bpi"`, `"utang ni Mark 500 dinner"`). Runs `parseEntry(value)` live on every keystroke and renders a real **Parsed Preview Strip** (Type, Amount, Category, Wallet, Date) + `"Save and Open in App"` button calling `onCommitHeroEntry(parsed)` and `"Open App Free"` secondary link calling `onOpenApp('today')`.
  - Right column displays `PipitMascot` perched on its bamboo *alkansya* with a clean live sample Safe-to-Spend preview card tied directly to the user's live typed entry!
- **Why Barya Kills Bloated Dashboards**: 3 honest editorial columns separated by warm hairlines (NO icon tiles, NO `"01/02/03"` numbering, NO nested cards): (1) Safe to Spend Today instead of charts nobody reads, (2) Deterministic local Q&A over your real transactions, (3) Built-in *utang* ledger with one-tap settlement and polite reminders.
- **On-Device Privacy Pledge**: Clear factual statement (stored locally in your browser, no account creation, no analytics or bank logins, export CSV/JSON anytime).
- **Simple One-Time Pricing**: Clean side-by-side `Free Core` (`₱0`) and `Barya Pro` (`₱199` / `$3.99` one-time lifetime) with distinct feature lists (no glowing `"Most Popular"` badge, no `"No credit card required"` line), `checkoutUrl` hook, and local Pro Preview toggle.
- **Minimal Footer**: Barya wordmark + `"Open App"` link. Zero email-capture newsletter bloat, zero invented testimonials, zero fake user counts.

---

## Lane C: `app-ui-dev` (Core App Workflows & Routing Integration)

Owned paths: `src/components/app/*`, `src/App.tsx`

### Task 9: Quick-Log Bar with Voice & Human-in-the-Loop Preview Pill

**Files:**
- Create: `src/components/app/QuickLogBar.tsx`
- Create: `src/components/app/UndoToast.tsx`

**Interfaces:**
- Consumes: `ParsedEntry`, `Wallet`, `HabitChip`, `CurrencyCode`, `CategoryId`, `TransactionKind`, `CATEGORY_META`, `UndoSnapshot` from `@/types/ledger`; `parseNaturalInput` from `@/engine/nlpParser`; `formatMoney` from `@/engine/money`
- Produces:
  - `src/components/app/QuickLogBar.tsx`:
    - `export interface QuickLogBarProps { wallets: Wallet[]; currency: CurrencyCode; habitChips: HabitChip[]; onCommit: (entry: ParsedEntry) => { ok: boolean; error?: string }; initialText?: string }`
    - `export function QuickLogBar(props: QuickLogBarProps): JSX.Element`
  - `src/components/app/UndoToast.tsx`:
    - `export interface UndoToastProps { snapshot: UndoSnapshot | null; onUndo: () => void; onDismiss: () => void }`
    - `export function UndoToast(props: UndoToastProps): JSX.Element | null`

- [ ] **Step 1: Implement `src/components/app/QuickLogBar.tsx`**

- Single-line natural-language `<input>` with explicit `<label>` (`"Log an expense, income, transfer, or utang"`), placeholder `"Try: Jollibee lunch 245 gcash or sweldo 28k bpi"`.
- **Web Speech API Voice Button** (Review Focus #5): feature-detect `window.SpeechRecognition || window.webkitSpeechRecognition`. When supported, toggles live voice dictation (`lang = 'en-PH'`), populates the input live, and displays clear listening status (`aria-live="polite"`). When unsupported, renders a disabled button with clear tooltip/label `"Voice input unavailable in this browser"` and never throws.
- **Human-in-the-Loop Preview Pill**: Whenever the input is non-empty, runs `parseNaturalInput(text, wallets)` and renders an inline editable strip where the user can adjust `kind`, `amount`, `category`, `walletId` (and `toWalletId` for transfers or `counterparty` for utang), plus clear inline warnings if amount is missing, before clicking `"Save entry"` or pressing `Enter`.
- **Learned 1-Tap Habit Chips**: Renders up to 5 `habitChips` as `<button type="button">` chips below the bar; tapping a chip populates the bar and opens the preview pill for instant 1-tap confirmation (preserving Human-in-the-Loop accountability!).

- [ ] **Step 2: Implement `src/components/app/UndoToast.tsx`**

- Fixed bottom-right (above mobile bottom nav on small screens) polite status bar (`role="status" aria-live="polite"`), showing `snapshot.message`, `"Undo"` `<button>`, and `"Dismiss"` close `<button>` (`min-h-11`). Auto-dismisses cleanly after 7 seconds unless interacted with.

---

### Task 10: Answer-First Home (`TodayView.tsx`)

**Files:**
- Create: `src/components/app/TodayView.tsx`

**Interfaces:**
- Consumes: `LedgerState`, `SafeToSpendBreakdown`, `VibeSummary`, `HabitChip`, `ParsedEntry`, `NewTransactionInput`, `CATEGORY_META` from `@/types/ledger`; `answerQuestion`, `SUGGESTED_QUESTIONS` from `@/engine/qaEngine`; `formatMoney` from `@/engine/money`; `PipitMascot` from `@/components/mascot/PipitMascot`; `QuickLogBar` from `@/components/app/QuickLogBar`
- Produces:
  - `export interface TodayViewProps { state: LedgerState; breakdown: SafeToSpendBreakdown; vibe: VibeSummary; habitChips: HabitChip[]; onCommitEntry: (entry: ParsedEntry) => { ok: boolean; error?: string }; onUpdateTransaction: (id: string, patch: Partial<NewTransactionInput>) => { ok: boolean; error?: string }; onDeleteTransaction: (id: string) => { ok: boolean; error?: string }; onOpenShareCard: () => void; onNavigateTab: (tab: AppTab) => void }`
  - `export function TodayView(props: TodayViewProps): JSX.Element`

- [ ] **Step 1: Implement `src/components/app/TodayView.tsx`**

Zero `"Welcome back!"` banner and zero vanity stat grids:
1. **Quick-Log Bar** right at the top for 1-line capture.
2. **Hero "Safe to Spend Today" Card**:
   - Crisp display amount (`font-money text-4xl sm:text-5xl font-semibold`), remaining-days context (`"Across N days left this month"`), status pill (`"On pace"`, `"Watch pace"`, or `"Over daily pace"`), and live `PipitMascot` reacting to `vibe.mood` + `vibe.moodCaption`.
   - Expandable native `<details>` (`"Show math breakdown"`) rendering every step in `breakdown.mathSteps` in aligned tabular monospace so users verify every peso.
   - Direct `"Share Vibe Card"` button.
3. **Ask Barya Deterministic Q&A Section**:
   - `<form>` with `<label>` + text input + `"Ask"` submit button, plus clickable `SUGGESTED_QUESTIONS` chips.
   - Displays `QaAnswer.headline`, `detail`, optional metric badge, and exact `citations` list (date, label, formatted amount, wallet/meta) with zero hallucination.
4. **Recent Activity Feed**:
   - Clean list of the latest 12 transactions (chronological newest first) with inline edit form (toggleable per row for amount, description, category, wallet, date) and delete button (triggers Undo toast). Empty state offers plain encouragement to type a first line above.

---

### Task 11: Wallets, Utang, Bills & Runway, and Settings Views

**Files:**
- Create: `src/components/app/WalletsView.tsx`
- Create: `src/components/app/UtangView.tsx`
- Create: `src/components/app/BillsView.tsx`
- Create: `src/components/app/SettingsView.tsx`

**Interfaces:**
- Consumes: Domain types & constants from `@/types/ledger`; `formatMoney`, `toLocalDateString` from `@/engine/money`; `buildUtangReminderText` from `@/engine/calculations`; `exportTransactionsToCsv`, `exportLedgerToJson`, `parseImportedLedgerJson` from `@/engine/backup`
- Produces:
  - `export function WalletsView(props: WalletsViewProps): JSX.Element`
  - `export function UtangView(props: UtangViewProps): JSX.Element`
  - `export function BillsView(props: BillsViewProps): JSX.Element`
  - `export function SettingsView(props: SettingsViewProps): JSX.Element`

- [ ] **Step 1: Implement `src/components/app/WalletsView.tsx`**

- Liquid net balance summary + active wallet cards showing live `balance`, monthly inflow/outflow, wallet kind label, and archive button (when >1 active wallet).
- **Add Wallet** form: name, kind (`cash`, `ewallet`, `bank`, `credit`), opening balance, optional comma-separated aliases. Shows `"X of 3 free wallets used"` when `!isPro`; submitting a 4th wallet triggers `onRequestUpgrade('Track unlimited wallets with Barya Pro.')`.
- **Quick Transfer** form: from wallet, to wallet, amount, optional note -> calls `onTransfer`.
- **Search & Filter Ledger**: search by description/counterparty, filter by wallet and category, with edit/delete per transaction row.

- [ ] **Step 2: Implement `src/components/app/UtangView.tsx`**

- Accessible tab switcher (`"Owed to Me"` and `"I Owe"`) showing open totals and settled history toggle.
- **Add Utang** form: person name, direction, amount, reason, date, optional due date, optional wallet movement checkbox + wallet picker.
- Each open utang row provides:
  - One-tap **"Mark Paid"** revealing inline wallet selector + confirm button (calls `onSettleUtang(id, walletId)` atomically).
  - One-tap **"Copy Polite Reminder"** with `Taglish` / `English` language selector using `buildUtangReminderText`, copying via `navigator.clipboard.writeText` with accessible `"Copied"` confirmation (and safe textarea fallback if clipboard permission is blocked).
  - Delete button (triggers Undo toast).

- [ ] **Step 3: Implement `src/components/app/BillsView.tsx`**

- **Recurring Bills** list: shows bill name, due day, frequency, wallet, amount, paid status for current month, one-tap **"Mark Bill Paid"** button, pause/resume toggle, and delete button.
- **Add Bill** form: name, amount, due day (1–31), frequency, category, wallet.
- **Chronological Cashflow Runway**:
  - Summary strip: Starting liquid balance, lowest projected balance (and date), ending balance.
  - Chronological vertical timeline of payday inflows and bill/utang outflows over the next 30 days (Free) or 90 days (Pro).
  - When `!isPro`, displays an honest unlock card below day 30 showing how many days 31–90 events exist and a `"Unlock 90-Day Runway"` button calling `onRequestUpgrade`.

- [ ] **Step 4: Implement `src/components/app/SettingsView.tsx`**

- **Budget & Payday Settings**: monthly budget, payday schedule (e.g., `15, 30`), expected payday income, optional Share Card nickname.
- **Appearance & Currency**: Theme (`Light` / `Dark` / `System`), Currency (`PHP ₱` / `USD $`), Privacy Shield default for Share Cards.
- **Barya Pro Status**: Honest display of Free vs Lifetime Pro, link to Pro modal, and explicit local Pro Preview toggle.
- **Backup & Restore (Pro Feature)**: `"Export CSV"` and `"Export JSON Backup"` download buttons + `"Restore JSON Backup"` `<input type="file" accept=".json">` validated via `parseImportedLedgerJson` with clear error or success feedback; when `!isPro`, triggers `onRequestUpgrade('Export CSV and JSON backups with Barya Pro.')`.
- **Data Controls**: `"Load Sample Month"` and `"Start Fresh"` buttons (each with explicit inline confirmation or Undo toast safety).

---

### Task 12: Routing, Theme Sync, and Full App Wiring (`src/App.tsx`)

**Files:**
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `useLedgerStore` from `@/store/useLedgerStore`; `parseNaturalInput` from `@/engine/nlpParser`; `calculateWalletBalances`, `calculateSafeToSpend`, `calculateCashflowRunway`, `deriveHabitChips`, `deriveVibeSummary` from `@/engine/calculations`; all `brand-ui-dev` components (`LandingPage`, `AppShell`, `ShareCardModal`, `ProUpgradeModal`); all `app-ui-dev` components (`TodayView`, `WalletsView`, `UtangView`, `BillsView`, `SettingsView`, `UndoToast`)
- Produces: Complete production `App` component.

- [ ] **Step 1: Implement `src/App.tsx`**

- Implement clean hash-based router synced with `window.addEventListener('hashchange', ...)`:
  - `""` / `"#"` / `"#/"` -> `{ view: 'landing' }`
  - `"#/app"` / `"#/app/today"` -> `{ view: 'app', tab: 'today' }`
  - `"#/app/wallets"`, `"#/app/utang"`, `"#/app/bills"`, `"#/app/settings"` -> corresponding tab.
  - Navigating updates `window.location.hash` cleanly so browser Back/Forward always restores the exact previous view or tab!
- Resolve `theme` (`'light' | 'dark' | 'system'`) against `window.matchMedia('(prefers-color-scheme: dark)')` and apply `document.documentElement.setAttribute('data-theme', resolvedTheme)` + update `<meta name="theme-color">` (`#C2410C` light / `#161412` dark).
- Memoize deterministic derived calculations (`walletSummaries`, `safeToSpend`, `runway`, `habitChips`, `vibeSummary`) via `useMemo`.
- Read `checkoutUrl = import.meta.env.VITE_CHECKOUT_URL as string | undefined`.
- Connect `LandingPage`'s `onCommitHeroEntry` directly to `store.addFromParsed(entry)` and navigate to `#/app/today`.
- Wire `ShareCardModal`, `ProUpgradeModal`, and `UndoToast` globally.

- [ ] **Step 2: Run full verification gate**

Run: `npm.cmd run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm.cmd run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm.cmd test`
Expected: TypeScript build, Vite bundle, ESLint, and all Vitest tests exit 0 cleanly.
