export const PRO_LICENSE_PREFIX = 'BARYA-PRO-1' as const;
export const PRO_LICENSE_VERSION = 1 as const;
export const PRO_LICENSE_PRODUCT = 'barya' as const;
export const PRO_LICENSE_TIER = 'pro' as const;

/**
 * Authoritative server-side Pro prices in minor currency units (centavos / cents).
 * Client-submitted prices are never trusted.
 */
export const SERVER_PRO_PRICES_MINOR = {
  PHP: 19900, // PHP 199.00
  USD: 399, // USD 3.99
} as const;

export const MAX_ACCEPTED_PRICE_MINOR = 100_000_000;
export const WEBHOOK_REPLAY_TOLERANCE_SECONDS = 300; // 5 minutes

export type LicenseCurrency = keyof typeof SERVER_PRO_PRICES_MINOR;
export type LicenseProvider =
  | 'paymongo'
  | 'stripe'
  | 'lemonsqueezy'
  | 'gumroad'
  | 'manual';

export interface ProLicensePayload {
  v: 1;
  prod: 'barya';
  tier: 'pro';
  lid: string;
  provider: LicenseProvider;
  orderId: string;
  amountMinor: number;
  currency: LicenseCurrency;
  emailHash?: string;
  iat: string;
}

export type VerifyLicenseResult =
  | { ok: true; payload: ProLicensePayload }
  | { ok: false; error: string };

const VALID_PROVIDERS = new Set<LicenseProvider>([
  'paymongo',
  'stripe',
  'lemonsqueezy',
  'gumroad',
  'manual',
]);
const VALID_CURRENCIES = new Set<LicenseCurrency>(['PHP', 'USD']);
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function fromBase64Url(input: string): Uint8Array | null {
  if (typeof input !== 'string' || !input || !/^[A-Za-z0-9_-]+$/.test(input)) {
    return null;
  }
  const padded = input
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(input.length / 4) * 4, '=');
  try {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashBuyerEmail(email: string): Promise<string | undefined> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) {
    return undefined;
  }
  return sha256Hex(normalized);
}

/**
 * Constant-time string comparison.
 * Always hashes both inputs to fixed 32-byte SHA-256 digests so length differences
 * never leak via short-circuit timing.
 */
export async function timingSafeEqualStrings(
  provided: string,
  expected: string,
): Promise<boolean> {
  const encoder = new TextEncoder();
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provided)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ]);

  const subtleWithTimingSafe = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (a: BufferSource, b: BufferSource) => boolean;
  };
  if (typeof subtleWithTimingSafe.timingSafeEqual === 'function') {
    return subtleWithTimingSafe.timingSafeEqual(providedHash, expectedHash);
  }

  const a = new Uint8Array(providedHash);
  const b = new Uint8Array(expectedHash);
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function computeHmacSha256Hex(
  secret: string,
  message: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Server-side price enforcement (Check #19).
 * Rejects underpaid, negative, zero, non-integer, or absurdly large amounts.
 */
export function isValidServerPrice(
  currency: unknown,
  amountMinor: unknown,
  allowComp = false,
): currency is LicenseCurrency {
  if (typeof currency !== 'string' || !VALID_CURRENCIES.has(currency as LicenseCurrency)) {
    return false;
  }
  if (typeof amountMinor !== 'number' || !Number.isInteger(amountMinor)) {
    return false;
  }
  if (allowComp && amountMinor === 0) {
    return true;
  }
  const requiredMin = SERVER_PRO_PRICES_MINOR[currency as LicenseCurrency];
  return amountMinor >= requiredMin && amountMinor <= MAX_ACCEPTED_PRICE_MINOR;
}

export function validateLicensePayload(raw: unknown): ProLicensePayload | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  const rec = raw as Record<string, unknown>;
  if (rec.v !== PRO_LICENSE_VERSION) return null;
  if (rec.prod !== PRO_LICENSE_PRODUCT) return null;
  if (rec.tier !== PRO_LICENSE_TIER) return null;
  if (typeof rec.lid !== 'string' || rec.lid.trim().length < 8 || rec.lid.length > 80) {
    return null;
  }
  if (
    typeof rec.provider !== 'string' ||
    !VALID_PROVIDERS.has(rec.provider as LicenseProvider)
  ) {
    return null;
  }
  if (
    typeof rec.orderId !== 'string' ||
    rec.orderId.trim().length < 1 ||
    rec.orderId.length > 128
  ) {
    return null;
  }
  const allowComp = rec.provider === 'manual';
  if (!isValidServerPrice(rec.currency, rec.amountMinor, allowComp)) {
    return null;
  }
  if (
    rec.emailHash !== undefined &&
    (typeof rec.emailHash !== 'string' || !/^[a-f0-9]{64}$/.test(rec.emailHash))
  ) {
    return null;
  }
  if (typeof rec.iat !== 'string' || Number.isNaN(Date.parse(rec.iat))) {
    return null;
  }

  return {
    v: PRO_LICENSE_VERSION,
    prod: PRO_LICENSE_PRODUCT,
    tier: PRO_LICENSE_TIER,
    lid: rec.lid.trim(),
    provider: rec.provider as LicenseProvider,
    orderId: rec.orderId.trim(),
    amountMinor: rec.amountMinor as number,
    currency: rec.currency,
    emailHash: typeof rec.emailHash === 'string' ? rec.emailHash : undefined,
    iat: rec.iat,
  };
}

/**
 * Signs a canonical Pro license payload with the Worker's Ed25519 PKCS#8 private key.
 */
export async function signProLicense(
  payload: ProLicensePayload,
  privateKeyPkcs8B64Url: string,
): Promise<string> {
  const valid = validateLicensePayload(payload);
  if (!valid) {
    throw new Error('Invalid license payload cannot be signed.');
  }

  const pkcs8Bytes = fromBase64Url(privateKeyPkcs8B64Url.trim());
  if (!pkcs8Bytes || pkcs8Bytes.byteLength < 32) {
    throw new Error('Signing private key is malformed.');
  }

  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    pkcs8Bytes as unknown as BufferSource,
    { name: 'Ed25519' },
    false,
    ['sign'],
  );

  const payloadBytes = new TextEncoder().encode(JSON.stringify(valid));
  const payloadB64 = toBase64Url(payloadBytes);
  const signingInput = `${PRO_LICENSE_PREFIX}.${payloadB64}`;

  const signatureBuffer = await crypto.subtle.sign(
    'Ed25519',
    privateKey,
    new TextEncoder().encode(signingInput),
  );
  const sigB64 = toBase64Url(new Uint8Array(signatureBuffer));

  return `${signingInput}.${sigB64}`;
}

/**
 * Cryptographically verifies an Ed25519 Barya Pro license key using the 32-byte raw public key.
 */
export async function verifyProLicense(
  token: string,
  publicKeyRawB64Url: string,
): Promise<VerifyLicenseResult> {
  if (typeof token !== 'string') {
    return { ok: false, error: 'Enter a valid Barya Pro license key.' };
  }
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > 1024) {
    return { ok: false, error: 'License key format is invalid.' };
  }

  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== PRO_LICENSE_PREFIX) {
    return { ok: false, error: 'License key format is unrecognized.' };
  }

  const [, payloadB64, sigB64] = parts;
  const payloadBytes = fromBase64Url(payloadB64);
  const sigBytes = fromBase64Url(sigB64);
  const pubKeyBytes = fromBase64Url(publicKeyRawB64Url.trim());

  if (!payloadBytes || !sigBytes || sigBytes.byteLength !== 64) {
    return { ok: false, error: 'License key signature is invalid.' };
  }
  if (!pubKeyBytes || pubKeyBytes.byteLength !== 32) {
    return { ok: false, error: 'License verification key is not configured.' };
  }

  let cryptoKey: CryptoKey;
  try {
    cryptoKey = await crypto.subtle.importKey(
      'raw',
      pubKeyBytes as unknown as BufferSource,
      { name: 'Ed25519' },
      false,
      ['verify'],
    );
  } catch {
    return { ok: false, error: 'License verification key is invalid.' };
  }

  const signingInput = new TextEncoder().encode(`${PRO_LICENSE_PREFIX}.${payloadB64}`);
  const isSignatureValid = await crypto.subtle.verify(
    'Ed25519',
    cryptoKey,
    sigBytes as unknown as BufferSource,
    signingInput,
  );

  if (!isSignatureValid) {
    return { ok: false, error: 'License key signature could not be verified.' };
  }

  let foundDangerousKey = false;
  let parsed: unknown;
  try {
    const decodedJson = new TextDecoder().decode(payloadBytes);
    parsed = JSON.parse(decodedJson, (key, value: unknown) => {
      if (DANGEROUS_KEYS.has(key)) {
        foundDangerousKey = true;
        return undefined;
      }
      return value;
    });
  } catch {
    return { ok: false, error: 'License payload is corrupted.' };
  }

  if (foundDangerousKey) {
    return { ok: false, error: 'License payload contains disallowed keys.' };
  }

  const payload = validateLicensePayload(parsed);
  if (!payload) {
    return { ok: false, error: 'License payload failed validation.' };
  }

  return { ok: true, payload };
}

function parseTimestampedHeader(header: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const segment of header.split(',')) {
    const eqIndex = segment.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = segment.slice(0, eqIndex).trim();
    const val = segment.slice(eqIndex + 1).trim();
    if (!key || !val) continue;
    const existing = map.get(key) ?? [];
    existing.push(val);
    map.set(key, existing);
  }
  return map;
}

function isWithinReplayWindow(tsRaw: string, nowSeconds: number): boolean {
  if (!/^\d{9,12}$/.test(tsRaw)) {
    return false;
  }
  const ts = Number.parseInt(tsRaw, 10);
  if (!Number.isFinite(ts)) {
    return false;
  }
  return Math.abs(nowSeconds - ts) <= WEBHOOK_REPLAY_TOLERANCE_SECONDS;
}

/**
 * Verifies PayMongo `Paymongo-Signature: t=<unix>,te=<hex>,li=<hex>`.
 */
export async function verifyPaymongoWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!signatureHeader || !webhookSecret.trim()) {
    return false;
  }
  const fields = parseTimestampedHeader(signatureHeader);
  const ts = fields.get('t')?.[0];
  if (!ts || !isWithinReplayWindow(ts, nowSeconds)) {
    return false;
  }

  const candidates = [...(fields.get('li') ?? []), ...(fields.get('te') ?? [])].filter(
    (hex) => /^[a-f0-9]{64}$/i.test(hex),
  );
  if (candidates.length === 0) {
    return false;
  }

  const expectedHex = await computeHmacSha256Hex(webhookSecret, `${ts}.${rawBody}`);
  for (const candidate of candidates) {
    if (await timingSafeEqualStrings(candidate.toLowerCase(), expectedHex)) {
      return true;
    }
  }
  return false;
}

/**
 * Verifies Stripe `Stripe-Signature: t=<unix>,v1=<hex>`.
 */
export async function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!signatureHeader || !webhookSecret.trim()) {
    return false;
  }
  const fields = parseTimestampedHeader(signatureHeader);
  const ts = fields.get('t')?.[0];
  if (!ts || !isWithinReplayWindow(ts, nowSeconds)) {
    return false;
  }

  const v1Sigs = (fields.get('v1') ?? []).filter((hex) => /^[a-f0-9]{64}$/i.test(hex));
  if (v1Sigs.length === 0) {
    return false;
  }

  const expectedHex = await computeHmacSha256Hex(webhookSecret, `${ts}.${rawBody}`);
  for (const sig of v1Sigs) {
    if (await timingSafeEqualStrings(sig.toLowerCase(), expectedHex)) {
      return true;
    }
  }
  return false;
}

/**
 * Verifies LemonSqueezy `X-Signature: <hex>` HMAC-SHA256 over raw request body.
 */
export async function verifyLemonSqueezyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
): Promise<boolean> {
  if (!signatureHeader || !webhookSecret.trim()) {
    return false;
  }
  const candidate = signatureHeader.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(candidate)) {
    return false;
  }
  const expectedHex = await computeHmacSha256Hex(webhookSecret, rawBody);
  return timingSafeEqualStrings(candidate, expectedHex);
}
