import type { VerifiedProLicense } from '@/types/ledger';
import { sanitizeCheckoutUrl } from '@/engine/security';

export const PRO_LICENSE_PREFIX = 'BARYA-PRO-1' as const;
export const PRO_LICENSE_VERSION = 1 as const;
export const PRO_LICENSE_PRODUCT = 'barya' as const;
export const PRO_LICENSE_TIER = 'pro' as const;

export const SERVER_PRO_PRICES_MINOR = {
  PHP: 19900, // PHP 199.00
  USD: 399, // USD 3.99
} as const;

const MAX_ACCEPTED_PRICE_MINOR = 100_000_000;
const MAX_LICENSE_KEY_LENGTH = 1024;

const VALID_PROVIDERS = new Set<VerifiedProLicense['provider']>([
  'paymongo',
  'stripe',
  'lemonsqueezy',
  'gumroad',
  'manual',
]);
const VALID_CURRENCIES = new Set<VerifiedProLicense['currency']>(['PHP', 'USD']);
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export type VerifyProLicenseResult =
  | { ok: true; license: VerifiedProLicense }
  | { ok: false; error: string };

export interface ProAccessEvaluation {
  isPro: boolean;
  enforcementActive: boolean;
  verifiedLicense: VerifiedProLicense | null;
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

/**
 * Validates that a configured Ed25519 raw public key decodes cleanly to 32 bytes.
 */
export function sanitizePublicKeyB64(raw: string | undefined): string | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }
  const bytes = fromBase64Url(trimmed);
  if (!bytes || bytes.byteLength !== 32) {
    return undefined;
  }
  return trimmed;
}

/**
 * Validates the optional online Worker base URL (HTTPS only; rejects non-HTTPS protocols).
 */
export function sanitizeLicenseApiUrl(raw: string | undefined): string | undefined {
  const safe = sanitizeCheckoutUrl(raw);
  if (!safe) {
    return undefined;
  }
  return safe.replace(/\/+$/, '');
}

function validateVerifiedPayload(raw: unknown): VerifiedProLicense | null {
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
    !VALID_PROVIDERS.has(rec.provider as VerifiedProLicense['provider'])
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
  if (
    typeof rec.currency !== 'string' ||
    !VALID_CURRENCIES.has(rec.currency as VerifiedProLicense['currency'])
  ) {
    return null;
  }
  if (typeof rec.amountMinor !== 'number' || !Number.isInteger(rec.amountMinor)) {
    return null;
  }

  const currency = rec.currency as VerifiedProLicense['currency'];
  const provider = rec.provider as VerifiedProLicense['provider'];
  const minPrice = SERVER_PRO_PRICES_MINOR[currency];
  const isManualComp = provider === 'manual' && rec.amountMinor === 0;
  if (
    !isManualComp &&
    (rec.amountMinor < minPrice || rec.amountMinor > MAX_ACCEPTED_PRICE_MINOR)
  ) {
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
    lid: rec.lid.trim(),
    tier: PRO_LICENSE_TIER,
    provider,
    orderId: rec.orderId.trim(),
    amountMinor: rec.amountMinor,
    currency,
    emailHash: typeof rec.emailHash === 'string' ? rec.emailHash : undefined,
    iat: rec.iat,
  };
}

/**
 * Cryptographically verifies a signed `BARYA-PRO-1.<payload>.<signature>` license key
 * 100% offline using Web Crypto Ed25519 against the published 32-byte raw public key.
 */
export async function verifyProLicenseKey(
  token: string | undefined,
  publicKeyB64: string | undefined,
): Promise<VerifyProLicenseResult> {
  if (typeof token !== 'string' || !token.trim()) {
    return { ok: false, error: 'Paste your Barya Pro license key to activate.' };
  }

  const trimmed = token.trim();
  if (trimmed.length > MAX_LICENSE_KEY_LENGTH) {
    return { ok: false, error: 'License key format is invalid.' };
  }

  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== PRO_LICENSE_PREFIX) {
    return {
      ok: false,
      error: 'License key must start with BARYA-PRO-1 and contain three dot-separated parts.',
    };
  }

  const safePubKey = sanitizePublicKeyB64(publicKeyB64);
  if (!safePubKey) {
    return {
      ok: false,
      error: 'License verification key is not configured for this build.',
    };
  }

  const [, payloadB64, sigB64] = parts;
  const payloadBytes = fromBase64Url(payloadB64);
  const sigBytes = fromBase64Url(sigB64);
  const pubKeyBytes = fromBase64Url(safePubKey);

  if (!payloadBytes || !sigBytes || sigBytes.byteLength !== 64 || !pubKeyBytes) {
    return { ok: false, error: 'License key signature is invalid.' };
  }

  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    return {
      ok: false,
      error: 'This browser does not support Web Crypto Ed25519 verification.',
    };
  }

  let cryptoKey: CryptoKey;
  try {
    cryptoKey = await globalThis.crypto.subtle.importKey(
      'raw',
      pubKeyBytes as unknown as BufferSource,
      { name: 'Ed25519' },
      false,
      ['verify'],
    );
  } catch {
    return {
      ok: false,
      error: 'Could not load license verification key in this browser.',
    };
  }

  const signingInput = new TextEncoder().encode(`${PRO_LICENSE_PREFIX}.${payloadB64}`);
  let isValidSignature = false;
  try {
    isValidSignature = await globalThis.crypto.subtle.verify(
      'Ed25519',
      cryptoKey,
      sigBytes as unknown as BufferSource,
      signingInput,
    );
  } catch {
    return { ok: false, error: 'License key signature verification failed.' };
  }

  if (!isValidSignature) {
    return {
      ok: false,
      error: 'Invalid or tampered license key. Check the key from your receipt and try again.',
    };
  }

  let foundDangerousKey = false;
  let parsed: unknown;
  try {
    const jsonText = new TextDecoder().decode(payloadBytes);
    parsed = JSON.parse(jsonText, (key, value: unknown) => {
      if (DANGEROUS_KEYS.has(key)) {
        foundDangerousKey = true;
        return undefined;
      }
      return value;
    });
  } catch {
    return { ok: false, error: 'License key payload could not be decoded.' };
  }

  if (foundDangerousKey) {
    return { ok: false, error: 'License key payload contains disallowed properties.' };
  }

  const verified = validateVerifiedPayload(parsed);
  if (!verified) {
    return { ok: false, error: 'License key does not match a valid Barya Pro entitlement.' };
  }

  return { ok: true, license: verified };
}

/**
 * Optional online verification fallback against the Cloudflare Worker `/api/verify`.
 */
export async function verifyProLicenseOnline(
  token: string,
  workerBaseUrl: string,
): Promise<VerifyProLicenseResult> {
  const safeBase = sanitizeLicenseApiUrl(workerBaseUrl);
  if (!safeBase) {
    return { ok: false, error: 'Online license verification URL is invalid.' };
  }

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(`${safeBase}/api/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ licenseKey: token.trim() }),
      signal: controller.signal,
    });
    const data = (await response.json()) as {
      valid?: boolean;
      error?: string;
      license?: Record<string, unknown>;
    };
    if (!response.ok || !data.valid || !data.license) {
      return {
        ok: false,
        error: data.error || 'License key could not be verified online.',
      };
    }

    const validated = validateVerifiedPayload({
      v: PRO_LICENSE_VERSION,
      prod: PRO_LICENSE_PRODUCT,
      ...data.license,
    });
    if (!validated) {
      return { ok: false, error: 'Server returned an unrecognized license payload.' };
    }
    return { ok: true, license: validated };
  } catch {
    return {
      ok: false,
      error: 'Could not reach the license verification server. Try again when online.',
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * Tamper-proof entitlement evaluator.
 * When `publicKeyB64` is configured, `storedIsPro` from localStorage is IGNORED;
 * Pro unlocks ONLY when `storedLicenseKey` passes cryptographic Ed25519 verification.
 */
export async function evaluateProAccess(params: {
  storedIsPro: boolean;
  storedLicenseKey?: string;
  publicKeyB64?: string;
}): Promise<ProAccessEvaluation> {
  const safePubKey = sanitizePublicKeyB64(params.publicKeyB64);
  if (!safePubKey) {
    return {
      isPro: Boolean(params.storedIsPro),
      enforcementActive: false,
      verifiedLicense: null,
    };
  }

  if (!params.storedLicenseKey) {
    return {
      isPro: false,
      enforcementActive: true,
      verifiedLicense: null,
    };
  }

  const verified = await verifyProLicenseKey(params.storedLicenseKey, safePubKey);
  if (!verified.ok) {
    return {
      isPro: false,
      enforcementActive: true,
      verifiedLicense: null,
    };
  }

  return {
    isPro: true,
    enforcementActive: true,
    verifiedLicense: verified.license,
  };
}

/**
 * Masks a signed license key for safe display in UI.
 */
export function maskLicenseKey(token: string | undefined): string {
  if (!token) return '';
  const trimmed = token.trim();
  if (trimmed.length <= 24) return trimmed;
  return `${trimmed.slice(0, 18)}...${trimmed.slice(-6)}`;
}
