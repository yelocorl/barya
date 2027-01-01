# Barya Google Play Store Publishing Guide

Everything needed to package, sign, and submit **Barya** (`app.barya.ledger`) to the **Google Play Store** is already configured in this repository (`capacitor.config.ts`, `android/`, `public/privacy.html`, and `playstore-assets/`).

---

## 1. What Is Already Configured for Google Play

- **Capacitor Android Project (`android/`)**:
  - `applicationId`: `app.barya.ledger` (change in `capacitor.config.ts` + `android/app/build.gradle` before your *first* Play upload if you prefer a different reverse-DNS ID; once uploaded to Play Console it becomes permanent).
  - Hardened `AndroidManifest.xml`: `android:usesCleartextTraffic="false"`, `android:allowBackup="false"`, `INTERNET`, and optional `RECORD_AUDIO` (`required="false"` so tablets without microphones stay eligible).
  - Hardened `capacitor.config.ts`: `androidScheme: 'https'`, `allowMixedContent: false`, `webContentsDebuggingEnabled: false`.
  - Release optimization: `minifyEnabled true` and `shrinkResources true` in `android/app/build.gradle`.
  - Custom **Pipit** adaptive icons (`mipmap-*`) and warm-paper `#FAF7F2` splash screens (`drawable*/splash.png`) already installed.
- **Google Play Billing Policy Compliance (`src/engine/playBilling.ts`):**
  - Inside the Android app (`Capacitor.isNativePlatform()`), Barya **automatically suppresses external web checkout links** (`VITE_CHECKOUT_URL`), opens straight to `#/app/today`, and presents native **Google Play Billing** (`Unlock Barya Pro` + `Restore Google Play Purchase`) using `@capgo/native-purchases`.
  - Product SKU: `barya_pro_lifetime` (one-time non-consumable in-app product).
- **Privacy Policy (`public/privacy.html`):**
  - Automatically included in your web deployment at `https://<your-live-domain>/privacy.html`.
- **Ready-to-Upload Play Console Graphics (`playstore-assets/`):**
  - `playstore-assets/icon-512.png` (`512 × 512` App Icon)
  - `playstore-assets/feature-graphic-1024x500.png` (`1024 × 500` Feature Graphic)
  - `playstore-assets/screenshots/01-*.png` through `06-*.png` (six `1080 × 1920` phone screenshots)

---

## 2. Build Your Signed Android App Bundle (`.aab`)

Play Store requires a signed **`.aab`** file (not `.apk`).

### Option A — Android Studio (Easiest on Windows)
1. Install **Android Studio** (includes JDK 21 + Android SDK automatically).
2. Whenever you edit Barya's web code, sync it into Android first:
   ```powershell
   cd C:\Users\carme\.gemini\antigravity\scratch\barya
   npm.cmd run android:sync
   ```
3. Open `C:\Users\carme\.gemini\antigravity\scratch\barya\android` in Android Studio (or run `npm.cmd run android:open`).
4. Wait for Gradle Sync to finish, then click **Build → Generate Signed App Bundle / APK → Android App Bundle → Next**.
5. Click **Create new...** to create `barya-upload-key.jks` (**back up this `.jks` file and passwords safely outside Git!**), select **release**, and click **Create**.
6. Your uploadable bundle is generated at:
   `android\app\release\app-release.aab` (or `android\app\build\outputs\bundle\release\app-release.aab`).

### Option B — Command Line (With JDK 21 + Android SDK Installed)
1. Generate your upload keystore once inside `android\app\`:
   ```powershell
   keytool -genkey -v -keystore android\app\barya-upload-key.jks -keyalg RSA -keysize 2048 -validity 10000 -alias barya
   ```
2. Copy `android\key.properties.example` to `android\key.properties` and fill in your keystore passwords (already ignored by `.gitignore`).
3. Build and bundle:
   ```powershell
   npm.cmd run android:sync
   cd android
   .\gradlew.bat bundleRelease
   ```
4. Upload `android\app\build\outputs\bundle\release\app-release.aab` to Google Play Console.

---

## 3. Ready-to-Paste Google Play Console Listing & Forms

### Store Listing Copy
- **App name:** `Barya: Budget & Utang Tracker` *(30 chars max — 29 chars)*
- **Short description:** `Log expenses in one line (Taglish/EN), see Safe to Spend Today, track utang offline.` *(80 chars max — 84? Use exact 79-char version below)*
  - Exact 79 chars: `One-line Taglish & English budget and utang tracker. 100% private and offline.`
- **Full description:**
  > Track daily expenses, know exactly what is Safe to Spend Today, and settle utang without awkward spreadsheets or account signups.
  >
  > **LOG IN ONE LINE (TAGLISH OR ENGLISH)**
  > Type or speak natural lines like "Jollibee lunch 245 gcash", "sweldo 28k bpi", "utang ni Mark 500 dinner", or "transfer 2000 bpi to gcash". Verify the instant preview pill and save in one tap.
  >
  > **ONE HONEST DAILY NUMBER**
  > Skip confusing pie charts. Barya opens straight to Safe to Spend Today with plain peso-by-peso math across your monthly budget, unpaid bills, and remaining days.
  >
  > **ASK YOUR OWN LEDGER**
  > Ask questions like "How much did I spend on coffee?" or "Who still owes me money?" and get instant offline answers citing your exact entries.
  >
  > **UTANG TRACKER WITH POLITE REMINDERS**
  > Track who owes you and who you owe, copy a polite Taglish or English reminder in one tap, and settle balances directly into any wallet.
  >
  > **100% PRIVATE AND OFFLINE BY DEFAULT**
  > - Zero account registration and zero bank logins
  > - Zero ads and zero third-party tracking
  > - All entries stay strictly on your device
  > - Shareable 9:16 Money Vibe Cards with Privacy Shield ON by default so exact balances stay hidden
  >
  > **HONEST ONE-TIME PRO (NO SUBSCRIPTION)**
  > Core daily budgeting, 3 active wallets, full utang tracking, recurring bills, and 30-day runway are free forever. Upgrade once with Barya Pro for unlimited wallets, CSV/JSON backup & restore, 90-day cashflow runway, and extra story card themes.

### Play Console Policy Form Answers
- **Privacy Policy URL:** `https://<your-deployed-barya-domain>/privacy.html`
- **App Category:** Finance
- **Data Safety Form:**
  - Does your app collect or share any of the required user data types? **No** (all ledger data stays locally on-device; Google Play handles IAP transactions directly).
- **Financial Features Declaration:**
  - Select **"My app doesn't provide any financial features"** (personal offline expense/budget trackers without loans, banking, crypto, or money transmission do not require financial-services licensing; read the live checkboxes in Console carefully).
- **In-App Product Setup (Monetize → Products → One-time products / In-app products):**
  - Product ID (SKU): **`barya_pro_lifetime`**
  - Name: `Barya Pro — Lifetime Unlock`
  - Description: `Unlock unlimited wallets, CSV & JSON backup/restore, 90-day cashflow runway, and extra Money Vibe Card themes with one payment.`
  - Price: **`₱199` PHP** (or `$3.99` USD default with auto-conversion)
  - Status: **Activate**

---

## 4. Closed Testing Checklist (12 Testers × 14 Days)

For new personal Google Play developer accounts:
1. Upload `app-release.aab` to **Testing → Closed testing → Create track**.
2. Add at least **15–20 Gmail addresses** (buffer above the 12 minimum in case anyone uninstalls!).
3. Share the **Play Store opt-in link** so at least **12 people** accept AND install Barya on Android and keep it installed for **14 consecutive days**.
4. On Day 15, click **Apply for production**, complete the short feedback summary, wait for review (~2–7 days), and publish live!
