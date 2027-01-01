# Barya Pro License Worker (Cloudflare Workers + Ed25519)

Server-side payment webhook verifier, price enforcer, and cryptographic **Ed25519** license signer for **Barya Pro** (`₱199` PHP / `$3.99` USD one-time).

## Why This Makes Check #19 Tamper-Proof

1. **Zero client-trusted prices:** Webhooks from **PayMongo**, **Stripe**, and **LemonSqueezy** are verified with HMAC-SHA256 + constant-time `timingSafeEqual` and checked against authoritative server-side prices (`19900` centavos PHP / `399` cents USD). Underpaid or forged webhooks are rejected (`401` / `422`).
2. **Private key stays strictly on the server:** `LICENSE_SIGNING_PRIVATE_KEY_B64` is stored as a Cloudflare Worker secret and never enters Git or browser JavaScript.
3. **100% offline verification in Barya:** Barya bundles only the 32-byte Ed25519 **public** key (`VITE_LICENSE_PUBLIC_KEY_B64`). Even if someone edits `localStorage` to flip `isPro: true` or alters one character of a license key, cryptographic verification fails and Pro stays locked.
4. **Built-in edge defenses:** HTTPS-only enforcement, 60 req/min per-IP Cloudflare Rate Limiting (`429`), strict `ALLOWED_ORIGINS` CORS allowlist, 64 KB / 4 KB bounded body streaming, locked `/api/admin/issue` owner route, structured JSON audit logs, and generic 500 error handling with zero stack traces.

---

## 3-Step Production Setup

### Step 1: Generate Your Ed25519 Keypair (Local, Once)

```powershell
cd worker
npm.cmd install
npm.cmd run keygen
```

Save the printed values safely:
- **Public key (`VITE_LICENSE_PUBLIC_KEY_B64` / `LICENSE_PUBLIC_KEY_B64`)** — safe to put in `worker/cloudflare.config.ts` and your frontend `.env.local` / hosting env vars.
- **Private key (`LICENSE_SIGNING_PRIVATE_KEY_B64`)** — **SECRET!** Never commit to Git or put in `VITE_*`.

### Step 2: Configure Allowed Origins & Upload Worker Secrets

1. Update `ALLOWED_ORIGINS`, `LICENSE_PUBLIC_KEY_B64`, and optional `EMAIL_FROM` in [`cloudflare.config.ts`](./cloudflare.config.ts).
2. Authenticate with Cloudflare CLI (`npx.cmd cf auth login`) and deploy your Worker:
   ```powershell
   npm.cmd run deploy
   ```
3. Upload your secrets directly to Cloudflare (never put them in `cloudflare.config.ts`):
   ```powershell
   npx.cmd wrangler secret put LICENSE_SIGNING_PRIVATE_KEY_B64 --name barya-license-worker
   npx.cmd wrangler secret put ADMIN_API_TOKEN --name barya-license-worker
   # Set the webhook secret(s) for whichever payment provider(s) you use:
   npx.cmd wrangler secret put PAYMONGO_WEBHOOK_SECRET --name barya-license-worker
   npx.cmd wrangler secret put STRIPE_WEBHOOK_SECRET --name barya-license-worker
   npx.cmd wrangler secret put LEMONSQUEEZY_WEBHOOK_SECRET --name barya-license-worker
   # Optional: automatic receipt email delivery via Resend
   npx.cmd wrangler secret put RESEND_API_KEY --name barya-license-worker
   ```

### Step 3: Wire Webhook + Frontend Public Key

1. Point your payment provider webhook to your deployed Worker:
   - PayMongo (`link.payment.paid`, `payment.paid`) → `https://<your-worker>/webhooks/paymongo`
   - Stripe (`checkout.session.completed`) → `https://<your-worker>/webhooks/stripe`
   - LemonSqueezy (`order_created`) → `https://<your-worker>/webhooks/lemonsqueezy`
2. Set `VITE_CHECKOUT_URL` and `VITE_LICENSE_PUBLIC_KEY_B64` in your frontend host (Cloudflare Pages / Vercel / Netlify) and trigger a fresh frontend build.

---

## Endpoints

| Route | Auth | Purpose |
|---|---|---|
| `GET /health` | Public | Worker health & Ed25519 config check |
| `POST /api/verify` | CORS + Rate Limited (60/min) | Optional server-side verification of a `BARYA-PRO-1...` key |
| `POST /api/admin/issue` | `Authorization: Bearer <ADMIN_API_TOKEN>` | Owner-only manual key issuance (supports `comp: true` for gifts/replacements) |
| `POST /webhooks/paymongo` | `Paymongo-Signature` HMAC-SHA256 | Verifies paid `>= ₱199` / `>= $3.99` checkout & issues signed key |
| `POST /webhooks/stripe` | `Stripe-Signature` HMAC-SHA256 | Verifies paid Stripe Checkout session & issues signed key |
| `POST /webhooks/lemonsqueezy` | `X-Signature` HMAC-SHA256 | Verifies paid LemonSqueezy order & issues signed key |
