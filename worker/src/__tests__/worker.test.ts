import { beforeAll, describe, expect, it } from 'vitest';
import worker from '../index.ts';
import {
  computeHmacSha256Hex,
  PRO_LICENSE_PREFIX,
  signProLicense,
  toBase64Url,
  verifyProLicense,
  type ProLicensePayload,
} from '../crypto.ts';

let pubKeyB64 = '';
let privKeyB64 = '';
let otherPubKeyB64 = '';

const ADMIN_TOKEN = 'fixture-owner-admin-token-987654';
const PAYMONGO_SECRET = 'fixture-paymongo-signing-value-123';
const STRIPE_SECRET = 'fixture-stripe-signing-value-456';
const LEMON_SECRET = 'fixture-lemonsqueezy-signing-value-789';

function createMockCtx(): { ctx: ExecutionContext; pending: Promise<unknown>[] } {
  const pending: Promise<unknown>[] = [];
  const ctx = {
    waitUntil(promise: Promise<unknown>) {
      pending.push(promise);
    },
    passThroughOnException() {
      // Unused by design
    },
    props: {},
  } as unknown as ExecutionContext;
  return { ctx, pending };
}

function createMockEnv(overrides: Partial<Record<string, unknown>> = {}): Env {
  return {
    ALLOWED_ORIGINS: 'https://barya.pages.dev,http://127.0.0.1:4173',
    LICENSE_PUBLIC_KEY_B64: pubKeyB64,
    EMAIL_FROM: '',
    LICENSE_RATE_LIMITER: {
      limit: async () => ({ success: true }),
    } as RateLimit,
    LICENSE_SIGNING_PRIVATE_KEY_B64: privKeyB64,
    ADMIN_API_TOKEN: ADMIN_TOKEN,
    PAYMONGO_WEBHOOK_SECRET: PAYMONGO_SECRET,
    STRIPE_WEBHOOK_SECRET: STRIPE_SECRET,
    LEMONSQUEEZY_WEBHOOK_SECRET: LEMON_SECRET,
    RESEND_API_KEY: '',
    ...overrides,
  } as unknown as Env;
}

beforeAll(async () => {
  const kp = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
    'sign',
    'verify',
  ]);
  pubKeyB64 = toBase64Url(
    new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)),
  );
  privKeyB64 = toBase64Url(
    new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey)),
  );

  const otherKp = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
    'sign',
    'verify',
  ]);
  otherPubKeyB64 = toBase64Url(
    new Uint8Array(await crypto.subtle.exportKey('raw', otherKp.publicKey)),
  );
});

describe('Ed25519 license cryptography', () => {
  it('signs a valid Pro payload and rejects payload tampering, signature tampering, or wrong key', async () => {
    const payload: ProLicensePayload = {
      v: 1,
      prod: 'barya',
      tier: 'pro',
      lid: crypto.randomUUID(),
      provider: 'paymongo',
      orderId: 'link_paid_001',
      amountMinor: 19900,
      currency: 'PHP',
      iat: new Date().toISOString(),
    };

    const token = await signProLicense(payload, privKeyB64);
    expect(token.startsWith(`${PRO_LICENSE_PREFIX}.`)).toBe(true);

    const valid = await verifyProLicense(token, pubKeyB64);
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.payload.orderId).toBe('link_paid_001');
      expect(valid.payload.amountMinor).toBe(19900);
    }

    // Wrong public key fails
    const wrongKey = await verifyProLicense(token, otherPubKeyB64);
    expect(wrongKey.ok).toBe(false);

    // Tampered payload fails
    const [prefix, payloadB64, sigB64] = token.split('.');
    const tamperedPayload = toBase64Url(
      new TextEncoder().encode(JSON.stringify({ ...payload, orderId: 'forged_999' })),
    );
    const tamperedToken = `${prefix}.${tamperedPayload}.${sigB64}`;
    expect((await verifyProLicense(tamperedToken, pubKeyB64)).ok).toBe(false);

    // Flipped character in signature fails
    const flippedSig =
      (sigB64[0] === 'A' ? 'B' : 'A') + sigB64.slice(1);
    expect(
      (await verifyProLicense(`${prefix}.${payloadB64}.${flippedSig}`, pubKeyB64)).ok,
    ).toBe(false);
  });
});

describe('Cloudflare Worker endpoints and security controls', () => {
  it('enforces HTTPS (Check #4), strict CORS (Check #13), security headers (Check #14), and rate limits (Check #12)', async () => {
    const env = createMockEnv();
    const { ctx } = createMockCtx();

    // Non-HTTPS on production domain rejected with 403
    const httpRes = await worker.fetch(
      new Request('http://license.barya.app/health'),
      env,
      ctx,
    );
    expect(httpRes.status).toBe(403);

    // Disallowed origin rejected with 403
    const badCorsRes = await worker.fetch(
      new Request('https://license.barya.app/api/verify', {
        method: 'POST',
        headers: {
          Origin: 'https://evil-attacker.example',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ licenseKey: 'BARYA-PRO-1.x.y' }),
      }),
      env,
      ctx,
    );
    expect(badCorsRes.status).toBe(403);

    // Allowed origin receives exact CORS header + strict security headers
    const healthRes = await worker.fetch(
      new Request('https://license.barya.app/health', {
        headers: { Origin: 'https://barya.pages.dev' },
      }),
      env,
      ctx,
    );
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://barya.pages.dev',
    );
    expect(healthRes.headers.get('Strict-Transport-Security')).toContain('max-age=');
    expect(healthRes.headers.get('X-Frame-Options')).toBe('DENY');
    expect(healthRes.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(healthRes.headers.get('Cache-Control')).toBe('no-store');

    // Rate limiter exceeded returns 429 + Retry-After
    const throttledEnv = createMockEnv({
      LICENSE_RATE_LIMITER: {
        limit: async () => ({ success: false }),
      },
    });
    const rateRes = await worker.fetch(
      new Request('https://license.barya.app/api/verify', {
        method: 'POST',
        headers: {
          Origin: 'https://barya.pages.dev',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ licenseKey: 'BARYA-PRO-1.x.y' }),
      }),
      throttledEnv,
      ctx,
    );
    expect(rateRes.status).toBe(429);
    expect(rateRes.headers.get('Retry-After')).toBe('60');
  });

  it('locks /api/admin/issue (Check #9), issues real signed keys, and verifies them via /api/verify', async () => {
    const env = createMockEnv();
    const { ctx } = createMockCtx();

    // Missing Bearer token -> 401
    const unauthRes = await worker.fetch(
      new Request('https://license.barya.app/api/admin/issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: 'manual-1', currency: 'PHP', amountMinor: 19900 }),
      }),
      env,
      ctx,
    );
    expect(unauthRes.status).toBe(401);

    // Wrong Bearer token -> 403
    const wrongRes = await worker.fetch(
      new Request('https://license.barya.app/api/admin/issue', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer wrong-token-attempt',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ orderId: 'manual-1', currency: 'PHP', amountMinor: 19900 }),
      }),
      env,
      ctx,
    );
    expect(wrongRes.status).toBe(403);

    // Valid token but tampered underpayment without comp -> 400
    const underpaidRes = await worker.fetch(
      new Request('https://license.barya.app/api/admin/issue', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ADMIN_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          provider: 'paymongo',
          orderId: 'pm-underpaid',
          currency: 'PHP',
          amountMinor: 500,
        }),
      }),
      env,
      ctx,
    );
    expect(underpaidRes.status).toBe(400);

    // Valid owner token -> 201 + signed Ed25519 key
    const issueRes = await worker.fetch(
      new Request('https://license.barya.app/api/admin/issue', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ADMIN_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          provider: 'paymongo',
          orderId: 'pm-order-199',
          currency: 'PHP',
          amountMinor: 19900,
          buyerEmail: 'buyer@example.com',
        }),
      }),
      env,
      ctx,
    );
    expect(issueRes.status).toBe(201);
    const issued = (await issueRes.json()) as { ok: boolean; licenseKey: string };
    expect(issued.ok).toBe(true);
    expect(issued.licenseKey.startsWith(`${PRO_LICENSE_PREFIX}.`)).toBe(true);

    // Verify issued key via POST /api/verify
    const verifyRes = await worker.fetch(
      new Request('https://license.barya.app/api/verify', {
        method: 'POST',
        headers: {
          Origin: 'https://barya.pages.dev',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ licenseKey: issued.licenseKey }),
      }),
      env,
      ctx,
    );
    expect(verifyRes.status).toBe(200);
    const verifiedBody = (await verifyRes.json()) as {
      valid: boolean;
      license?: { orderId: string; amountMinor: number };
    };
    expect(verifiedBody.valid).toBe(true);
    expect(verifiedBody.license?.orderId).toBe('pm-order-199');
    expect(verifiedBody.license?.amountMinor).toBe(19900);
  });

  it('verifies PayMongo webhook signature and rejects forged, replayed, or underpaid payments (Check #19)', async () => {
    const env = createMockEnv();
    const { ctx } = createMockCtx();
    const nowTs = Math.floor(Date.now() / 1000);

    const makePaymongoEvent = (amount: number) =>
      JSON.stringify({
        data: {
          id: 'evt_pm_1',
          attributes: {
            type: 'link.payment.paid',
            data: {
              id: 'link_paid_199',
              attributes: {
                status: 'paid',
                currency: 'PHP',
                amount,
                billing: { email: 'juan@example.ph' },
              },
            },
          },
        },
      });

    // 1. Valid paid ₱199.00 webhook -> 200 issued
    const validBody = makePaymongoEvent(19900);
    const validSig = await computeHmacSha256Hex(
      PAYMONGO_SECRET,
      `${nowTs}.${validBody}`,
    );
    const okRes = await worker.fetch(
      new Request('https://license.barya.app/webhooks/paymongo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Paymongo-Signature': `t=${nowTs},te=,li=${validSig}`,
        },
        body: validBody,
      }),
      env,
      ctx,
    );
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as {
      ok: boolean;
      issued: boolean;
      orderId: string;
      licenseKey?: string;
    };
    expect(okJson.ok).toBe(true);
    expect(okJson.issued).toBe(true);
    expect(okJson.orderId).toBe('link_paid_199');
    // Must not echo raw signed key in webhook HTTP response
    expect(okJson.licenseKey).toBeUndefined();

    // 2. Tampered underpayment (₱1.00 = 100 centavos) with valid HMAC -> 422 rejected
    const cheapBody = makePaymongoEvent(100);
    const cheapSig = await computeHmacSha256Hex(
      PAYMONGO_SECRET,
      `${nowTs}.${cheapBody}`,
    );
    const cheapRes = await worker.fetch(
      new Request('https://license.barya.app/webhooks/paymongo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Paymongo-Signature': `t=${nowTs},te=,li=${cheapSig}`,
        },
        body: cheapBody,
      }),
      env,
      ctx,
    );
    expect(cheapRes.status).toBe(422);

    // 3. Forged signature -> 401 rejected
    const forgedRes = await worker.fetch(
      new Request('https://license.barya.app/webhooks/paymongo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Paymongo-Signature': `t=${nowTs},te=,li=${'a'.repeat(64)}`,
        },
        body: validBody,
      }),
      env,
      ctx,
    );
    expect(forgedRes.status).toBe(401);

    // 4. Stale replay timestamp (> 5 min old) -> 401 rejected
    const staleTs = nowTs - 600;
    const staleSig = await computeHmacSha256Hex(
      PAYMONGO_SECRET,
      `${staleTs}.${validBody}`,
    );
    const staleRes = await worker.fetch(
      new Request('https://license.barya.app/webhooks/paymongo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Paymongo-Signature': `t=${staleTs},te=,li=${staleSig}`,
        },
        body: validBody,
      }),
      env,
      ctx,
    );
    expect(staleRes.status).toBe(401);
  });

  it('verifies Stripe and LemonSqueezy webhooks and rejects underpayments', async () => {
    const env = createMockEnv();
    const { ctx } = createMockCtx();
    const nowTs = Math.floor(Date.now() / 1000);

    // Stripe valid $3.99
    const stripeBody = JSON.stringify({
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_live_399',
          payment_status: 'paid',
          currency: 'usd',
          amount_total: 399,
          customer_email: 'global@example.com',
        },
      },
    });
    const stripeSig = await computeHmacSha256Hex(
      STRIPE_SECRET,
      `${nowTs}.${stripeBody}`,
    );
    const stripeOk = await worker.fetch(
      new Request('https://license.barya.app/webhooks/stripe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Stripe-Signature': `t=${nowTs},v1=${stripeSig}`,
        },
        body: stripeBody,
      }),
      env,
      ctx,
    );
    expect(stripeOk.status).toBe(200);

    // LemonSqueezy valid $3.99
    const lemonBody = JSON.stringify({
      meta: { event_name: 'order_created' },
      data: {
        id: 'ls_ord_399',
        attributes: {
          status: 'paid',
          currency: 'USD',
          total: 399,
          user_email: 'buyer@example.com',
        },
      },
    });
    const lemonSig = await computeHmacSha256Hex(LEMON_SECRET, lemonBody);
    const lemonOk = await worker.fetch(
      new Request('https://license.barya.app/webhooks/lemonsqueezy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Signature': lemonSig,
        },
        body: lemonBody,
      }),
      env,
      ctx,
    );
    expect(lemonOk.status).toBe(200);

    // LemonSqueezy underpaid $0.99 -> 422
    const lemonCheapBody = JSON.stringify({
      meta: { event_name: 'order_created' },
      data: {
        id: 'ls_ord_99',
        attributes: {
          status: 'paid',
          currency: 'USD',
          total: 99,
          user_email: 'buyer@example.com',
        },
      },
    });
    const lemonCheapSig = await computeHmacSha256Hex(LEMON_SECRET, lemonCheapBody);
    const lemonCheap = await worker.fetch(
      new Request('https://license.barya.app/webhooks/lemonsqueezy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Signature': lemonCheapSig,
        },
        body: lemonCheapBody,
      }),
      env,
      ctx,
    );
    expect(lemonCheap.status).toBe(422);
  });

  it('rejects oversized bodies (413), prototype pollution (400), and returns generic 500 without stack traces (Check #20)', async () => {
    const env = createMockEnv();
    const { ctx } = createMockCtx();

    // Oversized body > 4 KB on /api/verify -> 413
    const hugeBody = JSON.stringify({ licenseKey: 'x'.repeat(5000) });
    const hugeRes = await worker.fetch(
      new Request('https://license.barya.app/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: hugeBody,
      }),
      env,
      ctx,
    );
    expect(hugeRes.status).toBe(413);

    // Prototype pollution JSON -> 400
    const protoRes = await worker.fetch(
      new Request('https://license.barya.app/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"__proto__":{"polluted":true},"licenseKey":"BARYA-PRO-1.a.b"}',
      }),
      env,
      ctx,
    );
    expect(protoRes.status).toBe(400);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    // Unexpected thrown error -> generic 500 with zero stack trace
    const throwingEnv = createMockEnv({
      LICENSE_RATE_LIMITER: {
        limit: async () => {
          throw new Error('SECRET_INTERNAL_DB_PATH /var/private/key.pem');
        },
      },
    });
    const errRes = await worker.fetch(
      new Request('https://license.barya.app/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: 'BARYA-PRO-1.a.b' }),
      }),
      throwingEnv,
      ctx,
    );
    expect(errRes.status).toBe(500);
    const errText = await errRes.text();
    expect(errText).toContain('Internal server error');
    expect(errText).not.toContain('SECRET_INTERNAL_DB_PATH');
    expect(errText).not.toContain('stack');
  });
});
