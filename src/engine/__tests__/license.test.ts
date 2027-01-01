import { beforeAll, describe, expect, it } from 'vitest';
import {
  evaluateProAccess,
  maskLicenseKey,
  PRO_LICENSE_PREFIX,
  sanitizeLicenseApiUrl,
  sanitizePublicKeyB64,
  verifyProLicenseKey,
} from '@/engine/license';
import { exportLedgerToJson, parseImportedLedgerJson } from '@/engine/backup';
import { createFreshLedger } from '@/data/sampleLedger';
import { isPlayStoreDistribution } from '@/engine/nativePlatform';
import { DEFAULT_PLAY_PRO_PRODUCT_ID, getPlayProProductId } from '@/engine/playBilling';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function signTestLicense(
  payloadObj: Record<string, unknown>,
  privateKey: CryptoKey,
): Promise<string> {
  const payloadB64 = toBase64Url(
    new TextEncoder().encode(JSON.stringify(payloadObj)),
  );
  const signingInput = `${PRO_LICENSE_PREFIX}.${payloadB64}`;
  const sigBuf = await crypto.subtle.sign(
    'Ed25519',
    privateKey,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${toBase64Url(new Uint8Array(sigBuf))}`;
}

let testKeyPair: CryptoKeyPair;
let pubKeyB64 = '';
let rogueKeyPair: CryptoKeyPair;

beforeAll(async () => {
  testKeyPair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  pubKeyB64 = toBase64Url(
    new Uint8Array(await crypto.subtle.exportKey('raw', testKeyPair.publicKey)),
  );

  rogueKeyPair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
});

describe('Check #19: Offline Ed25519 Pro License Verification & Tamper Resistance', () => {
  it('verifies a genuine Ed25519-signed Pro license offline and rejects tampered or rogue-signed keys', async () => {
    const validPayload = {
      v: 1,
      prod: 'barya',
      tier: 'pro',
      lid: '11111111-2222-3333-4444-555555555555',
      provider: 'paymongo',
      orderId: 'link_paid_199',
      amountMinor: 19900,
      currency: 'PHP',
      iat: '2027-01-01T10:00:00.000Z',
    };

    const validToken = await signTestLicense(validPayload, testKeyPair.privateKey);
    const verified = await verifyProLicenseKey(validToken, pubKeyB64);
    expect(verified.ok).toBe(true);
    if (verified.ok) {
      expect(verified.license.orderId).toBe('link_paid_199');
      expect(verified.license.amountMinor).toBe(19900);
      expect(verified.license.currency).toBe('PHP');
    }

    // Key signed by an attacker's own Ed25519 private key is REJECTED
    const rogueToken = await signTestLicense(validPayload, rogueKeyPair.privateKey);
    expect((await verifyProLicenseKey(rogueToken, pubKeyB64)).ok).toBe(false);

    // Payload altered after signing is REJECTED
    const [prefix, payloadB64, sigB64] = validToken.split('.');
    const alteredPayloadB64 = toBase64Url(
      new TextEncoder().encode(
        JSON.stringify({ ...validPayload, orderId: 'tampered_order' }),
      ),
    );
    expect(
      (await verifyProLicenseKey(`${prefix}.${alteredPayloadB64}.${sigB64}`, pubKeyB64))
        .ok,
    ).toBe(false);

    // Underpaid payload even if somehow signed (e.g. PHP 50 = 5000 centavos) is REJECTED
    const underpaidToken = await signTestLicense(
      { ...validPayload, amountMinor: 5000 },
      testKeyPair.privateKey,
    );
    expect((await verifyProLicenseKey(underpaidToken, pubKeyB64)).ok).toBe(false);

    // Wrong product payload is REJECTED
    const wrongProdToken = await signTestLicense(
      { ...validPayload, prod: 'other-app' },
      testKeyPair.privateKey,
    );
    expect((await verifyProLicenseKey(wrongProdToken, pubKeyB64)).ok).toBe(false);

    // Signature flip is REJECTED
    const flippedSig = (sigB64[0] === 'A' ? 'B' : 'A') + sigB64.slice(1);
    expect(
      (await verifyProLicenseKey(`${prefix}.${payloadB64}.${flippedSig}`, pubKeyB64)).ok,
    ).toBe(false);
  });

  it('prevents localStorage isPro tampering when Ed25519 public key enforcement is active', async () => {
    // Attacker flips localStorage settings.isPro = true with NO signed key
    const spoofedNoKey = await evaluateProAccess({
      storedIsPro: true,
      storedLicenseKey: undefined,
      publicKeyB64: pubKeyB64,
    });
    expect(spoofedNoKey).toEqual({
      isPro: false,
      enforcementActive: true,
      verifiedLicense: null,
    });

    // Attacker flips localStorage settings.isPro = true with a FAKE key
    const spoofedFakeKey = await evaluateProAccess({
      storedIsPro: true,
      storedLicenseKey: 'BARYA-PRO-1.fakePayload.fakeSignature',
      publicKeyB64: pubKeyB64,
    });
    expect(spoofedFakeKey).toEqual({
      isPro: false,
      enforcementActive: true,
      verifiedLicense: null,
    });

    // Legitimate buyer with signed key unlocks Pro even if storedIsPro was false
    const validToken = await signTestLicense(
      {
        v: 1,
        prod: 'barya',
        tier: 'pro',
        lid: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        provider: 'stripe',
        orderId: 'cs_live_399',
        amountMinor: 399,
        currency: 'USD',
        iat: '2027-01-01T10:00:00.000Z',
      },
      testKeyPair.privateKey,
    );
    const genuine = await evaluateProAccess({
      storedIsPro: false,
      storedLicenseKey: validToken,
      publicKeyB64: pubKeyB64,
    });
    expect(genuine.isPro).toBe(true);
    expect(genuine.enforcementActive).toBe(true);
    expect(genuine.verifiedLicense?.orderId).toBe('cs_live_399');

    // Without publicKeyB64 configured (local dev preview mode), storedIsPro works as preview
    const previewMode = await evaluateProAccess({
      storedIsPro: true,
      storedLicenseKey: undefined,
      publicKeyB64: undefined,
    });
    expect(previewMode).toEqual({
      isPro: true,
      enforcementActive: false,
      verifiedLicense: null,
    });
  });

  it('validates public key length, HTTPS-only worker URL, masking, and JSON backup preservation', async () => {
    expect(sanitizePublicKeyB64(pubKeyB64)).toBe(pubKeyB64);
    expect(sanitizePublicKeyB64('not-32-bytes')).toBeUndefined();
    expect(sanitizePublicKeyB64('')).toBeUndefined();

    expect(sanitizeLicenseApiUrl('https://barya-license.workers.dev/')).toBe(
      'https://barya-license.workers.dev',
    );
    expect(sanitizeLicenseApiUrl('http://barya-license.workers.dev')).toBeUndefined();
    expect(sanitizeLicenseApiUrl('javascript:alert(1)')).toBeUndefined();

    const validToken = await signTestLicense(
      {
        v: 1,
        prod: 'barya',
        tier: 'pro',
        lid: '12345678-1234-1234-1234-1234567890ab',
        provider: 'manual',
        orderId: 'founder-01',
        amountMinor: 0,
        currency: 'PHP',
        iat: '2027-01-01T10:00:00.000Z',
      },
      testKeyPair.privateKey,
    );
    expect(maskLicenseKey(validToken)).toMatch(/^BARYA-PRO-1\..+\.\.\..{6}$/);

    // Backup round-trip preserves proLicenseKey cleanly
    const fresh = createFreshLedger(new Date(2026, 4, 15, 11, 0, 0));
    fresh.settings.proLicenseKey = validToken;
    fresh.settings.isPro = true;
    const rawJson = exportLedgerToJson(fresh);
    const restored = parseImportedLedgerJson(rawJson);
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.state.settings.proLicenseKey).toBe(validToken);
    }
  });

  it('detects Google Play distribution channel and validates Play SKU format cleanly', () => {
    expect(isPlayStoreDistribution('play')).toBe(true);
    expect(isPlayStoreDistribution('PLAY')).toBe(true);
    expect(isPlayStoreDistribution(undefined)).toBe(false);
    expect(isPlayStoreDistribution('web')).toBe(false);

    expect(getPlayProProductId(undefined)).toBe(DEFAULT_PLAY_PRO_PRODUCT_ID);
    expect(getPlayProProductId('barya_pro_v2')).toBe('barya_pro_v2');
    expect(getPlayProProductId('INVALID SKU!!')).toBe(DEFAULT_PLAY_PRO_PRODUCT_ID);
  });
});
