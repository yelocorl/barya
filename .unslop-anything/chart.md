# Chart

Stack: React 19.1, TypeScript 5.8, Vite 6.3, Tailwind CSS 4.1, Lucide React 0.511, Vitest 3.1
Platforms: web (desktop 1280/1920, tablet 768, mobile 375, 200% zoom, light and dark themes)
Visits: on

## Top tasks
1. Log an expense, income, transfer, or utang in one Taglish/English line (starts on `#/app/today` Quick-Log bar or `#/` Landing Try-It hero)
2. Check Safe to Spend Today and verify the exact peso math breakdown (`#/app/today`)
3. Settle or remind someone about utang and manage recurring bills and cashflow runway (`#/app/utang`, `#/app/bills`)

## Users and context
Everyday Filipino earners and young professionals tracking daily coffee, commute, meals, sweldo, bills, and utang one-handed on mobile during commutes or quickly at a desk, completely offline in the browser with no account or bank login.

## Brand
- Color: Warm tactile paper light (`#FAF7F2` canvas, `#FFFFFF` surface, `#1C1917` primary ink) and warm ink dark (`#161412` canvas, `#1F1C19` surface, `#F5F0E8` primary ink); Philippine terracotta clay primary (`#C2410C` light, `#F97316` dark), bamboo jade positive (`#0F766E` light, `#14B8A6` dark), warm brass caution (`#B45309` light, `#D97706` dark), muted danger (`#B91C1C` light, `#EF4444` dark).
- Type: Fraunces (editorial display headings), Plus Jakarta Sans (UI and body copy), JetBrains Mono with `tabular-nums` (currency amounts and ISO dates).
- Keep: Original Pipit the Philippine Maya bird perched on a bamboo alkansya coin bank (`PipitMascot.tsx` and 9:16 `renderVibeCard.ts`), warm paper/ink editorial ledger look, Taglish + English natural-language examples, and Privacy Shield enabled by default on shareable cards.
- Style: none

## Accepted
- Local Pro preview switch (`Preview Pro Unlock (Local)`): intentional offline-first feature preview switch allowing users to test Free vs. Pro tiers directly on device without an account or backend, approved in product spec, 2027-01-01.

## Off limits
- Hash routes (`#/`, `#/app/today`, `#/app/wallets`, `#/app/utang`, `#/app/bills`, `#/app/settings`), localStorage persistence key (`barya.ledger.v1`), deterministic NLP parser and safe-to-spend/wallet accounting invariants, Privacy Shield default ON, and all wired controls tracked in `.unslop-anything/wiring.json`.
