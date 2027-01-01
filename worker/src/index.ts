import {
  hashBuyerEmail,
  isValidServerPrice,
  PRO_LICENSE_PRODUCT,
  PRO_LICENSE_TIER,
  PRO_LICENSE_VERSION,
  SERVER_PRO_PRICES_MINOR,
  signProLicense,
  timingSafeEqualStrings,
  verifyLemonSqueezyWebhookSignature,
  verifyPaymongoWebhookSignature,
  verifyProLicense,
  verifyStripeWebhookSignature,
  type LicenseCurrency,
  type LicenseProvider,
  type ProLicensePayload,
} from './crypto.ts';
import {
  parseLemonSqueezyWebhook,
  parsePaymongoWebhook,
  parseStripeWebhook,
  sendLicenseEmailViaResend,
  type WebhookParseOutcome,
} from './webhooks.ts';

const MAX_VERIFY_BODY_BYTES = 4 * 1024; // 4 KB ceiling for API JSON calls
const MAX_WEBHOOK_BODY_BYTES = 64 * 1024; // 64 KB ceiling for payment webhooks
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const SECURITY_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

function parseAllowedOrigins(raw: string | undefined): Set<string> {
  const out = new Set<string>();
  if (!raw) return out;
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        out.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origin entries
    }
  }
  return out;
}

function isLocalHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

function buildCorsHeaders(
  request: Request,
  allowedOrigins: Set<string>,
): { allowed: boolean; headers: Record<string, string> } {
  const origin = request.headers.get('Origin');
  if (!origin) {
    return { allowed: true, headers: {} };
  }
  if (!allowedOrigins.has(origin)) {
    return { allowed: false, headers: {} };
  }
  return {
    allowed: true,
    headers: {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
    },
  };
}

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

/**
 * Streams request body with a hard byte ceiling so unbounded payloads cannot exhaust Worker memory.
 */
async function readBoundedBody(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; text: string } | { ok: false; status: number; error: string }> {
  const contentLengthHeader = request.headers.get('Content-Length');
  if (contentLengthHeader) {
    const declaredLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      return { ok: false, status: 413, error: 'Request payload is too large.' };
    }
  }

  if (!request.body) {
    return { ok: true, text: '' };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          return { ok: false, status: 413, error: 'Request payload is too large.' };
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return { ok: true, text: new TextDecoder().decode(combined) };
}

function parseJsonStrict(raw: string): { ok: true; value: unknown } | { ok: false } {
  if (!raw.trim()) {
    return { ok: false };
  }
  let foundDangerousKey = false;
  try {
    const value: unknown = JSON.parse(raw, (key, val: unknown) => {
      if (DANGEROUS_KEYS.has(key)) {
        foundDangerousKey = true;
        return undefined;
      }
      return val;
    });
    if (foundDangerousKey) {
      return { ok: false };
    }
    return { ok: true, value };
  } catch {
    return { ok: false };
  }
}

function getClientIp(request: Request): string {
  return (
    request.headers.get('CF-Connecting-IP') ??
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ??
    'unknown'
  );
}

async function enforceRateLimit(
  request: Request,
  env: Env,
  routeKey: string,
): Promise<boolean> {
  if (!env.LICENSE_RATE_LIMITER) {
    return true;
  }
  const key = `${routeKey}:${getClientIp(request)}`;
  const { success } = await env.LICENSE_RATE_LIMITER.limit({ key });
  if (!success) {
    console.warn(
      JSON.stringify({
        event: 'rate_limit_exceeded',
        route: routeKey,
        clientIp: getClientIp(request),
      }),
    );
  }
  return success;
}

async function handleVerifyEndpoint(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  if (!(await enforceRateLimit(request, env, 'verify'))) {
    return jsonResponse(
      { valid: false, error: 'Too many requests. Please wait a minute and try again.' },
      429,
      { ...corsHeaders, 'Retry-After': '60' },
    );
  }

  if (!env.LICENSE_PUBLIC_KEY_B64?.trim()) {
    return jsonResponse(
      { valid: false, error: 'License verification service is not configured.' },
      503,
      corsHeaders,
    );
  }

  const body = await readBoundedBody(request, MAX_VERIFY_BODY_BYTES);
  if (!body.ok) {
    return jsonResponse({ valid: false, error: body.error }, body.status, corsHeaders);
  }

  const parsed = parseJsonStrict(body.text);
  if (!parsed.ok || typeof parsed.value !== 'object' || parsed.value === null) {
    return jsonResponse({ valid: false, error: 'Invalid JSON request body.' }, 400, corsHeaders);
  }

  const licenseKey = (parsed.value as Record<string, unknown>).licenseKey;
  if (typeof licenseKey !== 'string' || !licenseKey.trim()) {
    return jsonResponse({ valid: false, error: 'Missing licenseKey field.' }, 400, corsHeaders);
  }

  const verification = await verifyProLicense(licenseKey, env.LICENSE_PUBLIC_KEY_B64);
  if (!verification.ok) {
    console.log(
      JSON.stringify({
        event: 'license_verify_failed',
        reason: verification.error,
        clientIp: getClientIp(request),
      }),
    );
    return jsonResponse(
      { valid: false, error: verification.error },
      200,
      corsHeaders,
    );
  }

  return jsonResponse(
    {
      valid: true,
      license: {
        lid: verification.payload.lid,
        tier: verification.payload.tier,
        provider: verification.payload.provider,
        orderId: verification.payload.orderId,
        currency: verification.payload.currency,
        amountMinor: verification.payload.amountMinor,
        iat: verification.payload.iat,
      },
    },
    200,
    corsHeaders,
  );
}

async function handleAdminIssueEndpoint(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  if (!(await enforceRateLimit(request, env, 'admin_issue'))) {
    return jsonResponse(
      { ok: false, error: 'Too many requests.' },
      429,
      { ...corsHeaders, 'Retry-After': '60' },
    );
  }

  const expectedAdminToken = env.ADMIN_API_TOKEN?.trim();
  const privateKey = env.LICENSE_SIGNING_PRIVATE_KEY_B64?.trim();
  if (!expectedAdminToken || !privateKey) {
    return jsonResponse(
      { ok: false, error: 'License issuance service is not configured.' },
      503,
      corsHeaders,
    );
  }

  const authHeader = request.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    console.warn(
      JSON.stringify({
        event: 'admin_auth_missing',
        clientIp: getClientIp(request),
      }),
    );
    return jsonResponse({ ok: false, error: 'Unauthorized.' }, 401, corsHeaders);
  }

  const providedToken = authHeader.slice('Bearer '.length).trim();
  const isAuthorized = await timingSafeEqualStrings(providedToken, expectedAdminToken);
  if (!isAuthorized) {
    console.warn(
      JSON.stringify({
        event: 'admin_auth_failed',
        clientIp: getClientIp(request),
      }),
    );
    return jsonResponse({ ok: false, error: 'Forbidden.' }, 403, corsHeaders);
  }

  const body = await readBoundedBody(request, MAX_VERIFY_BODY_BYTES);
  if (!body.ok) {
    return jsonResponse({ ok: false, error: body.error }, body.status, corsHeaders);
  }

  const parsed = parseJsonStrict(body.text);
  if (!parsed.ok || typeof parsed.value !== 'object' || parsed.value === null) {
    return jsonResponse({ ok: false, error: 'Invalid JSON request body.' }, 400, corsHeaders);
  }

  const rec = parsed.value as Record<string, unknown>;
  const providerRaw = typeof rec.provider === 'string' ? rec.provider.trim() : 'manual';
  const allowedProviders = new Set<LicenseProvider>([
    'paymongo',
    'stripe',
    'lemonsqueezy',
    'gumroad',
    'manual',
  ]);
  if (!allowedProviders.has(providerRaw as LicenseProvider)) {
    return jsonResponse({ ok: false, error: 'Invalid payment provider.' }, 400, corsHeaders);
  }
  const provider = providerRaw as LicenseProvider;

  const orderId =
    typeof rec.orderId === 'string' && rec.orderId.trim().length > 0 && rec.orderId.trim().length <= 128
      ? rec.orderId.trim()
      : '';
  if (!orderId) {
    return jsonResponse({ ok: false, error: 'orderId is required.' }, 400, corsHeaders);
  }

  const currencyRaw = typeof rec.currency === 'string' ? rec.currency.trim().toUpperCase() : 'PHP';
  const comp = rec.comp === true && provider === 'manual';
  const defaultPrice =
    currencyRaw === 'USD' ? SERVER_PRO_PRICES_MINOR.USD : SERVER_PRO_PRICES_MINOR.PHP;
  const amountMinor =
    typeof rec.amountMinor === 'number' ? rec.amountMinor : comp ? 0 : defaultPrice;

  if (!isValidServerPrice(currencyRaw, amountMinor, comp)) {
    return jsonResponse(
      { ok: false, error: 'Currency or amountMinor failed server-side price validation.' },
      400,
      corsHeaders,
    );
  }

  const buyerEmail = typeof rec.buyerEmail === 'string' ? rec.buyerEmail.trim() : undefined;
  const emailHash = buyerEmail ? await hashBuyerEmail(buyerEmail) : undefined;

  const licensePayload: ProLicensePayload = {
    v: PRO_LICENSE_VERSION,
    prod: PRO_LICENSE_PRODUCT,
    tier: PRO_LICENSE_TIER,
    lid: crypto.randomUUID(),
    provider,
    orderId,
    amountMinor,
    currency: currencyRaw as LicenseCurrency,
    emailHash,
    iat: new Date().toISOString(),
  };

  const licenseKey = await signProLicense(licensePayload, privateKey);

  console.log(
    JSON.stringify({
      event: 'license_issued_admin',
      lid: licensePayload.lid,
      provider,
      orderId,
      currency: licensePayload.currency,
      amountMinor,
    }),
  );

  if (buyerEmail && rec.sendEmail === true && env.RESEND_API_KEY && env.EMAIL_FROM) {
    ctx.waitUntil(
      sendLicenseEmailViaResend({
        resendApiKey: env.RESEND_API_KEY,
        emailFrom: env.EMAIL_FROM,
        toEmail: buyerEmail,
        licenseKey,
        orderId,
      }),
    );
  }

  return jsonResponse(
    {
      ok: true,
      licenseKey,
      license: {
        lid: licensePayload.lid,
        tier: licensePayload.tier,
        provider: licensePayload.provider,
        orderId: licensePayload.orderId,
        currency: licensePayload.currency,
        amountMinor: licensePayload.amountMinor,
        iat: licensePayload.iat,
      },
    },
    201,
    corsHeaders,
  );
}

async function handleWebhookEndpoint(
  provider: 'paymongo' | 'stripe' | 'lemonsqueezy',
  request: Request,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  if (!(await enforceRateLimit(request, env, `webhook_${provider}`))) {
    return jsonResponse({ ok: false, error: 'Too many requests.' }, 429, {
      'Retry-After': '60',
    });
  }

  const privateKey = env.LICENSE_SIGNING_PRIVATE_KEY_B64?.trim();
  const webhookSecret =
    provider === 'paymongo'
      ? env.PAYMONGO_WEBHOOK_SECRET?.trim()
      : provider === 'stripe'
        ? env.STRIPE_WEBHOOK_SECRET?.trim()
        : env.LEMONSQUEEZY_WEBHOOK_SECRET?.trim();

  if (!privateKey || !webhookSecret) {
    console.error(
      JSON.stringify({
        event: 'webhook_not_configured',
        provider,
      }),
    );
    return jsonResponse({ ok: false, error: 'Webhook handler is not configured.' }, 503);
  }

  const body = await readBoundedBody(request, MAX_WEBHOOK_BODY_BYTES);
  if (!body.ok) {
    return jsonResponse({ ok: false, error: body.error }, body.status);
  }

  const isSignatureValid =
    provider === 'paymongo'
      ? await verifyPaymongoWebhookSignature(
          body.text,
          request.headers.get('Paymongo-Signature'),
          webhookSecret,
        )
      : provider === 'stripe'
        ? await verifyStripeWebhookSignature(
            body.text,
            request.headers.get('Stripe-Signature'),
            webhookSecret,
          )
        : await verifyLemonSqueezyWebhookSignature(
            body.text,
            request.headers.get('X-Signature'),
            webhookSecret,
          );

  if (!isSignatureValid) {
    console.warn(
      JSON.stringify({
        event: 'webhook_signature_invalid',
        provider,
        clientIp: getClientIp(request),
      }),
    );
    return jsonResponse({ ok: false, error: 'Invalid webhook signature.' }, 401);
  }

  const parsed = parseJsonStrict(body.text);
  if (!parsed.ok) {
    return jsonResponse({ ok: false, error: 'Malformed webhook JSON.' }, 400);
  }

  const outcome: WebhookParseOutcome =
    provider === 'paymongo'
      ? parsePaymongoWebhook(parsed.value)
      : provider === 'stripe'
        ? parseStripeWebhook(parsed.value)
        : parseLemonSqueezyWebhook(parsed.value);

  if (outcome.status === 'ignore') {
    return jsonResponse({ ok: true, status: 'ignored' }, 200);
  }

  if (outcome.status === 'reject') {
    console.warn(
      JSON.stringify({
        event: 'webhook_payment_rejected',
        provider,
        reason: outcome.reason,
      }),
    );
    return jsonResponse({ ok: false, error: outcome.reason }, 422);
  }

  const { purchase } = outcome;
  const emailHash = purchase.buyerEmail
    ? await hashBuyerEmail(purchase.buyerEmail)
    : undefined;

  const licensePayload: ProLicensePayload = {
    v: PRO_LICENSE_VERSION,
    prod: PRO_LICENSE_PRODUCT,
    tier: PRO_LICENSE_TIER,
    lid: crypto.randomUUID(),
    provider: purchase.provider,
    orderId: purchase.orderId,
    amountMinor: purchase.amountMinor,
    currency: purchase.currency,
    emailHash,
    iat: new Date().toISOString(),
  };

  const licenseKey = await signProLicense(licensePayload, privateKey);

  console.log(
    JSON.stringify({
      event: 'license_issued_webhook',
      lid: licensePayload.lid,
      provider: purchase.provider,
      orderId: purchase.orderId,
      currency: purchase.currency,
      amountMinor: purchase.amountMinor,
      emailQueued: Boolean(purchase.buyerEmail && env.RESEND_API_KEY && env.EMAIL_FROM),
    }),
  );

  if (purchase.buyerEmail && env.RESEND_API_KEY && env.EMAIL_FROM) {
    ctx.waitUntil(
      sendLicenseEmailViaResend({
        resendApiKey: env.RESEND_API_KEY,
        emailFrom: env.EMAIL_FROM,
        toEmail: purchase.buyerEmail,
        licenseKey,
        orderId: purchase.orderId,
      }),
    );
  }

  // Return receipt metadata without echoing raw secrets or license keys in webhook responses
  return jsonResponse(
    {
      ok: true,
      issued: true,
      lid: licensePayload.lid,
      orderId: purchase.orderId,
    },
    200,
  );
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      const url = new URL(request.url);

      // Check #4: Enforce HTTPS on non-local hosts
      if (url.protocol !== 'https:' && !isLocalHostname(url.hostname)) {
        return jsonResponse({ ok: false, error: 'HTTPS is required.' }, 403);
      }

      const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);
      const cors = buildCorsHeaders(request, allowedOrigins);

      if (request.method === 'OPTIONS') {
        if (!cors.allowed) {
          return jsonResponse({ ok: false, error: 'Origin not allowed.' }, 403);
        }
        return new Response(null, {
          status: 204,
          headers: {
            ...SECURITY_HEADERS,
            ...cors.headers,
          },
        });
      }

      // Check #13: Reject cross-origin browser requests from disallowed domains
      if (!cors.allowed && url.pathname.startsWith('/api/')) {
        console.warn(
          JSON.stringify({
            event: 'cors_origin_blocked',
            origin: request.headers.get('Origin'),
            path: url.pathname,
          }),
        );
        return jsonResponse({ ok: false, error: 'Origin not allowed.' }, 403);
      }

      if (url.pathname === '/health' && request.method === 'GET') {
        return jsonResponse(
          {
            ok: true,
            service: 'barya-license-worker',
            algorithm: 'Ed25519',
            publicKeyConfigured: Boolean(env.LICENSE_PUBLIC_KEY_B64?.trim()),
          },
          200,
          cors.headers,
        );
      }

      if (url.pathname === '/api/verify' && request.method === 'POST') {
        return await handleVerifyEndpoint(request, env, cors.headers);
      }

      if (url.pathname === '/api/admin/issue' && request.method === 'POST') {
        return await handleAdminIssueEndpoint(request, env, ctx, cors.headers);
      }

      if (url.pathname === '/webhooks/paymongo' && request.method === 'POST') {
        return await handleWebhookEndpoint('paymongo', request, env, ctx);
      }

      if (url.pathname === '/webhooks/stripe' && request.method === 'POST') {
        return await handleWebhookEndpoint('stripe', request, env, ctx);
      }

      if (url.pathname === '/webhooks/lemonsqueezy' && request.method === 'POST') {
        return await handleWebhookEndpoint('lemonsqueezy', request, env, ctx);
      }

      return jsonResponse({ ok: false, error: 'Not found.' }, 404, cors.headers);
    } catch (error) {
      console.error(
        JSON.stringify({
          event: 'unhandled_worker_error',
          message: error instanceof Error ? error.message : 'Unknown error',
        }),
      );
      return jsonResponse({ ok: false, error: 'Internal server error.' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
