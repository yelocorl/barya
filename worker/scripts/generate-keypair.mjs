#!/usr/bin/env node
/**
 * Generates an Ed25519 signing keypair for Barya Pro licenses using built-in Web Crypto.
 *
 * - PUBLIC key (32 bytes, base64url) -> safe to publish in frontend `VITE_LICENSE_PUBLIC_KEY_B64`
 *   and Worker `LICENSE_PUBLIC_KEY_B64`.
 * - PRIVATE key (PKCS#8, base64url) -> SECRET! Store ONLY in Cloudflare Worker secrets
 *   (`LICENSE_SIGNING_PRIVATE_KEY_B64`). Never commit it to Git or put it in any `VITE_*` var.
 */

function toBase64Url(bytes) {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

const keyPair = await crypto.subtle.generateKey(
  { name: 'Ed25519' },
  true,
  ['sign', 'verify'],
);

const rawPublicKey = new Uint8Array(
  await crypto.subtle.exportKey('raw', keyPair.publicKey),
);
const pkcs8PrivateKey = new Uint8Array(
  await crypto.subtle.exportKey('pkcs8', keyPair.privateKey),
);

const publicKeyB64Url = toBase64Url(rawPublicKey);
const privateKeyB64Url = toBase64Url(pkcs8PrivateKey);

console.log('');
console.log('=== Barya Pro Ed25519 License Keypair ===');
console.log('');
console.log('1) PUBLIC KEY (safe for browser bundle + Worker vars):');
console.log(`   VITE_LICENSE_PUBLIC_KEY_B64=${publicKeyB64Url}`);
console.log(`   LICENSE_PUBLIC_KEY_B64=${publicKeyB64Url}`);
console.log('');
console.log('2) PRIVATE SIGNING KEY (KEEP SECRET — Cloudflare Worker secret ONLY):');
console.log(`   LICENSE_SIGNING_PRIVATE_KEY_B64=${privateKeyB64Url}`);
console.log('');
console.log('SECURITY REMINDER:');
console.log(' - Never commit LICENSE_SIGNING_PRIVATE_KEY_B64 to Git.');
console.log(' - Never put it in any VITE_* environment variable.');
console.log(' - Upload it as a Worker secret before deploying.');
console.log('');
