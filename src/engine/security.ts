export const MAX_BACKUP_FILE_BYTES = 5 * 1024 * 1024; // 5 MB upload ceiling
export const MAX_MONEY_AMOUNT = 1_000_000_000; // 1B cap prevents float/display overflow
export const MAX_SHORT_TEXT_LENGTH = 160;
export const MAX_RAW_INPUT_LENGTH = 300;
export const MAX_WALLETS = 100;
export const MAX_TRANSACTIONS = 50_000;
export const MAX_UTANGS = 10_000;
export const MAX_BILLS = 500;
export const MAX_ALIASES_PER_WALLET = 20;

const MAX_CHECKOUT_URL_LENGTH = 2048;

const DANGEROUS_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const ALLOWED_BACKUP_MIME_TYPES = new Set([
  '',
  'application/json',
  'text/json',
  'text/plain',
]);

// Reject disguised double-extensions like invoice.php.json or payload.exe.json
const BLOCKED_EMBEDDED_EXTENSION_RE =
  /\.(php|phtml|phar|exe|dll|bat|cmd|com|scr|ps1|sh|bash|js|mjs|cjs|ts|html|htm|xhtml|svg|jsp|asp|aspx|cgi|pl|py|rb)\./i;

// Strip ASCII control characters except standard space (0x20)
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\x00-\x1F\x7F]/g;

// OWASP CSV Formula Injection triggers
const CSV_FORMULA_PREFIX_RE = /^[\t\r]*[=+\-@]|^[\t\r]/;

export interface BackupFileCandidate {
  name: string;
  size: number;
  type?: string;
}

export type ValidationCheck =
  | { ok: true }
  | { ok: false; error: string };

export type SafeJsonParseResult =
  | { ok: true; value: unknown }
  | { ok: false; error: string };

/**
 * Accepts only valid HTTPS URLs without embedded credentials.
 * Blocks javascript:, data:, vbscript:, http:, protocol-relative, and malformed URLs.
 */
export function sanitizeCheckoutUrl(raw: string | undefined): string | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_CHECKOUT_URL_LENGTH) {
    return undefined;
  }
  if (CONTROL_CHARS_RE.test(trimmed) || /\s/.test(trimmed)) {
    return undefined;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return undefined;
  }

  if (parsed.protocol !== 'https:') {
    return undefined;
  }
  if (parsed.username || parsed.password) {
    return undefined;
  }
  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    return undefined;
  }

  return parsed.toString();
}

/**
 * Enforces strict backup file allowlist (.json only, safe MIME, non-empty, max 5 MB).
 * Rejects executables, scripts, HTML/SVG files, and double-extension payloads.
 */
export function validateBackupFile(file: BackupFileCandidate): ValidationCheck {
  const fileName = typeof file.name === 'string' ? file.name.trim() : '';
  if (!fileName || fileName.includes('\0') || CONTROL_CHARS_RE.test(fileName)) {
    return {
      ok: false,
      error: 'The selected filename is invalid. Choose a standard Barya .json backup file.',
    };
  }

  const lowerName = fileName.toLowerCase();
  if (!lowerName.endsWith('.json') || BLOCKED_EMBEDDED_EXTENSION_RE.test(lowerName)) {
    return {
      ok: false,
      error: 'Only .json backup files are allowed. Executables and other file types are blocked.',
    };
  }

  const normalizedMime = (file.type ?? '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_BACKUP_MIME_TYPES.has(normalizedMime)) {
    return {
      ok: false,
      error: 'Unsupported file type. Upload a plain JSON backup exported from Barya.',
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      error: 'The selected backup file is empty. Choose a valid Barya JSON backup.',
    };
  }

  if (file.size > MAX_BACKUP_FILE_BYTES) {
    return {
      ok: false,
      error: 'Backup file exceeds the 5 MB upload limit.',
    };
  }

  return { ok: true };
}

/**
 * Parses JSON with a 5 MB byte ceiling and prototype-pollution key rejection.
 */
export function parseJsonSafely(raw: string): SafeJsonParseResult {
  if (typeof raw !== 'string' || !raw.trim()) {
    return {
      ok: false,
      error: 'The selected backup file is empty. Choose a valid Barya JSON backup.',
    };
  }

  const byteLength = new TextEncoder().encode(raw).length;
  if (byteLength > MAX_BACKUP_FILE_BYTES) {
    return {
      ok: false,
      error: 'Backup file exceeds the 5 MB upload limit.',
    };
  }

  let foundDangerousKey = false;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw, (key, value: unknown) => {
      if (DANGEROUS_OBJECT_KEYS.has(key)) {
        foundDangerousKey = true;
        return undefined;
      }
      return value;
    });
  } catch {
    return {
      ok: false,
      error:
        'This file is not valid JSON. Export a fresh Barya JSON backup and try again.',
    };
  }

  if (foundDangerousKey) {
    return {
      ok: false,
      error: 'Backup file contains disallowed property keys and was rejected.',
    };
  }

  return { ok: true, value: parsed };
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) on text cells
 * while preserving numeric amounts, then applies standard RFC 4180 CSV escaping.
 */
export function sanitizeCsvFormulaCell(value: string | number | undefined): string {
  if (value === undefined) {
    return '';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }

  let str = String(value);
  if (CSV_FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Strips control characters, trims whitespace, and caps string length.
 */
export function sanitizeBoundedText(
  value: string,
  maxLength: number = MAX_SHORT_TEXT_LENGTH,
): string {
  return value.replace(CONTROL_CHARS_RE, '').trim().slice(0, maxLength);
}

/**
 * Validates positive (or optionally zero) finite money amounts within safe display bounds.
 */
export function isValidMoneyAmount(value: number, allowZero = false): boolean {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return false;
  }
  if (allowZero ? value < 0 : value <= 0) {
    return false;
  }
  return value <= MAX_MONEY_AMOUNT;
}

/**
 * Validates wallet opening balances (allows negative balances for credit wallets within safe bounds).
 */
export function isValidOpeningBalance(value: number): boolean {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Math.abs(value) <= MAX_MONEY_AMOUNT
  );
}
