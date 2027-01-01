import { bindings, defineConfig } from 'cf/config';
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'barya-license-worker',
    entrypoint,
    compatibilityDate: '2026-12-17',
    compatibilityFlags: ['nodejs_compat'],
    observability: {
      enabled: true,
      redactQueryString: true,
      logs: {
        enabled: true,
        headSamplingRate: 1,
      },
      traces: {
        enabled: true,
        headSamplingRate: 0.05,
      },
      issues: {
        enabled: true,
      },
    },
    env: {
      // Exact comma-separated CORS allowlist (update to your production domain before deploying)
      ALLOWED_ORIGINS: bindings.text(
        'https://barya.pages.dev,http://127.0.0.1:4173,http://localhost:5173',
      ),
      // Public Ed25519 verify key (32 raw bytes base64url — safe to publish)
      LICENSE_PUBLIC_KEY_B64: bindings.text(''),
      // Optional sender email for Resend license receipts (e.g. "Barya <licenses@yourdomain.com>")
      EMAIL_FROM: bindings.text(''),
      // Edge rate limiting: 60 requests per 60 seconds per client IP + route
      LICENSE_RATE_LIMITER: bindings.rateLimit({
        namespace: '1001',
        simple: {
          limit: 60,
          period: 60,
        },
      }),
      // Worker secrets — NEVER hardcode or commit; upload via `npx wrangler secret put <NAME> --name barya-license-worker`
      LICENSE_SIGNING_PRIVATE_KEY_B64: bindings.secret(),
      ADMIN_API_TOKEN: bindings.secret(),
      PAYMONGO_WEBHOOK_SECRET: bindings.secret(),
      STRIPE_WEBHOOK_SECRET: bindings.secret(),
      LEMONSQUEEZY_WEBHOOK_SECRET: bindings.secret(),
      RESEND_API_KEY: bindings.secret(),
    },
  },
});
