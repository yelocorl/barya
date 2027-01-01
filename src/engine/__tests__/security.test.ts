import { describe, expect, it } from 'vitest';
import headersRaw from '../../../public/_headers?raw';
import redirectsRaw from '../../../public/_redirects?raw';
import vercelRaw from '../../../vercel.json?raw';
import netlifyRaw from '../../../netlify.toml?raw';
import viteConfigRaw from '../../../vite.config.ts?raw';
import gitignoreRaw from '../../../.gitignore?raw';
import {
  isValidMoneyAmount,
  MAX_BACKUP_FILE_BYTES,
  MAX_MONEY_AMOUNT,
  MAX_SHORT_TEXT_LENGTH,
  MAX_WALLETS,
  parseJsonSafely,
  sanitizeBoundedText,
  sanitizeCheckoutUrl,
  sanitizeCsvFormulaCell,
  validateBackupFile,
} from '@/engine/security';
import {
  exportTransactionsToCsv,
  parseImportedLedgerJson,
} from '@/engine/backup';
import { createFreshLedger } from '@/data/sampleLedger';
import { applyAddTransaction, applyAddWallet } from '@/store/useLedgerStore';
import {
  AppErrorBoundary,
  GENERIC_PRODUCTION_ERROR_BODY,
  GENERIC_PRODUCTION_ERROR_TITLE,
} from '@/components/layout/AppErrorBoundary';

const REF_DATE = new Date(2026, 4, 15, 11, 0, 0);

describe('Check #4 & #7: sanitizeCheckoutUrl enforces HTTPS-only URLs and blocks XSS protocols', () => {
  it('accepts valid HTTPS checkout provider links', () => {
    expect(sanitizeCheckoutUrl('https://pm.link/barya/barya-pro-199')).toBe(
      'https://pm.link/barya/barya-pro-199',
    );
    expect(
      sanitizeCheckoutUrl('  https://buy.stripe.com/test_1234567890  '),
    ).toBe('https://buy.stripe.com/test_1234567890');
    expect(
      sanitizeCheckoutUrl('https://barya.lemonsqueezy.com/buy/abc-123?embed=0'),
    ).toBe('https://barya.lemonsqueezy.com/buy/abc-123?embed=0');
  });

  it('rejects javascript:, data:, vbscript:, http:, protocol-relative, credentialed, and malformed URLs', () => {
    const blocked = [
      undefined,
      '',
      '   ',
      'javascript:alert(1)',
      'JavaScript:alert(document.cookie)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'http://pm.link/barya/pro',
      '//evil.example.com/pay',
      'https://user:pass@evil.example.com/pay',
      'https://localhost/pay',
      'https://pm.link/bad\nheader',
      `https://pm.link/${'a'.repeat(2100)}`,
    ];

    for (const candidate of blocked) {
      expect(sanitizeCheckoutUrl(candidate)).toBeUndefined();
    }
  });
});

describe('Check #18: validateBackupFile enforces .json allowlist and 5 MB upload ceiling', () => {
  it('accepts valid Barya .json backup files up to 5 MB', () => {
    expect(
      validateBackupFile({
        name: 'barya-backup-2026-05-15.json',
        size: 1024,
        type: 'application/json',
      }),
    ).toEqual({ ok: true });

    expect(
      validateBackupFile({
        name: 'barya-backup.JSON',
        size: MAX_BACKUP_FILE_BYTES,
        type: '',
      }),
    ).toEqual({ ok: true });

    expect(
      validateBackupFile({
        name: 'backup.json',
        size: 4096,
        type: 'text/plain;charset=utf-8',
      }),
    ).toEqual({ ok: true });
  });

  it('rejects executables like invoice.php, double-extension spoofing, HTML/SVG, disallowed MIME, empty, and >5 MB files', () => {
    const rejectedFiles = [
      { name: 'invoice.php', size: 512, type: 'application/x-httpd-php' },
      { name: 'backup.json.php', size: 512, type: 'application/json' },
      { name: 'invoice.php.json', size: 512, type: 'application/json' },
      { name: 'trojan.exe', size: 2048, type: 'application/x-msdownload' },
      { name: 'payload.html', size: 512, type: 'text/html' },
      { name: 'xss.svg', size: 512, type: 'image/svg+xml' },
      { name: 'script.js', size: 512, type: 'application/javascript' },
      { name: 'disguised.json', size: 512, type: 'text/html' },
      { name: 'binary.json', size: 512, type: 'application/octet-stream' },
      { name: 'null\0byte.json', size: 512, type: 'application/json' },
      { name: 'empty.json', size: 0, type: 'application/json' },
      {
        name: 'too-big.json',
        size: MAX_BACKUP_FILE_BYTES + 1,
        type: 'application/json',
      },
    ];

    for (const file of rejectedFiles) {
      const res = validateBackupFile(file);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).not.toMatch(/oops|—/i);
      }
    }
  });
});

describe('Check #6 & #7: parseJsonSafely and parseImportedLedgerJson block prototype pollution, huge payloads, and invalid bounds', () => {
  it('blocks __proto__, constructor, and prototype pollution keys without mutating Object.prototype', () => {
    const payloads = [
      '{"__proto__":{"polluted":"yes"},"version":1}',
      '{"constructor":{"prototype":{"polluted":"yes"}},"version":1}',
      '{"settings":{"prototype":{"polluted":"yes"}}}',
    ];

    for (const payload of payloads) {
      const res = parseJsonSafely(payload);
      expect(res.ok).toBe(false);
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    }
  });

  it('rejects raw backup strings larger than 5 MB', () => {
    const oversized = `"${'x'.repeat(MAX_BACKUP_FILE_BYTES + 10)}"`;
    const res = parseImportedLedgerJson(oversized);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain('5 MB');
    }
  });

  it('rejects wallets exceeding MAX_WALLETS or amounts exceeding MAX_MONEY_AMOUNT', () => {
    const fresh = createFreshLedger(REF_DATE);
    const tooManyWallets = {
      ...fresh,
      wallets: Array.from({ length: MAX_WALLETS + 1 }, (_, idx) => ({
        ...fresh.wallets[0],
        id: `w-${idx}`,
        name: `Wallet ${idx}`,
      })),
    };
    expect(parseImportedLedgerJson(JSON.stringify(tooManyWallets)).ok).toBe(false);

    const hugeTx = applyAddTransaction(fresh, {
      kind: 'expense',
      amount: MAX_MONEY_AMOUNT + 1,
      description: 'Overflow attempt',
      category: 'food',
      walletId: 'w-cash',
      date: '2026-05-15',
    });
    expect(hugeTx.result.ok).toBe(false);

    const badWallet = applyAddWallet(
      { ...fresh, settings: { ...fresh.settings, isPro: true } },
      {
        name: 'Overflow Wallet',
        kind: 'bank',
        openingBalance: Number.POSITIVE_INFINITY,
      },
    );
    expect(badWallet.result.ok).toBe(false);

    expect(isValidMoneyAmount(-3)).toBe(false);
    expect(isValidMoneyAmount(0)).toBe(false);
    expect(isValidMoneyAmount(Number.NaN)).toBe(false);
    expect(isValidMoneyAmount(250)).toBe(true);
  });

  it('strips control characters and caps overly long descriptions', () => {
    const dirty = `  Hello\x00\x07World ${'x'.repeat(300)}  `;
    const cleaned = sanitizeBoundedText(dirty);
    expect(cleaned.length).toBe(MAX_SHORT_TEXT_LENGTH);
    expect(cleaned.startsWith('HelloWorld ')).toBe(true);
    expect(cleaned).not.toContain('\x00');
  });
});

describe('Check #7: sanitizeCsvFormulaCell neutralizes CSV formula injection', () => {
  it('prefixes dangerous spreadsheet formula starters with a single quote while preserving numbers', () => {
    expect(sanitizeCsvFormulaCell("=CMD|'/C calc'!A0")).toBe("'=CMD|'/C calc'!A0");
    expect(sanitizeCsvFormulaCell('+1+1')).toBe("'+1+1");
    expect(sanitizeCsvFormulaCell('-2+3')).toBe("'-2+3");
    expect(sanitizeCsvFormulaCell('@SUM(A1:A10)')).toBe("'@SUM(A1:A10)");
    expect(sanitizeCsvFormulaCell('\t=HYPERLINK("http://evil")')).toBe(
      '"\'\t=HYPERLINK(""http://evil"")"',
    );
    expect(sanitizeCsvFormulaCell(245.5)).toBe('245.5');
    expect(sanitizeCsvFormulaCell('2026-05-15')).toBe('2026-05-15');
  });

  it('neutralizes formula injection inside exported ledger CSV rows', () => {
    const fresh = createFreshLedger(REF_DATE);
    const added = applyAddTransaction(fresh, {
      kind: 'expense',
      amount: 100,
      description: '=HYPERLINK("https://evil.test","Click")',
      category: 'food',
      walletId: 'w-cash',
      date: '2026-05-15',
    });
    expect(added.result.ok).toBe(true);

    const csv = exportTransactionsToCsv(added.nextState);
    expect(csv).toContain('"\'=HYPERLINK(""https://evil.test"",""Click"")"');
    expect(csv).not.toContain(',"=HYPERLINK');
  });
});

describe('Check #20: AppErrorBoundary renders generic production fallback with zero stack traces', () => {
  it('derives error state without storing stack traces and renders generic copy', () => {
    const nextState = AppErrorBoundary.getDerivedStateFromError();
    expect(nextState).toEqual({ hasError: true });

    const boundary = new AppErrorBoundary({ children: null });
    boundary.state = { hasError: true };
    const rendered = JSON.stringify(boundary.render());

    expect(rendered).toContain(GENERIC_PRODUCTION_ERROR_TITLE);
    expect(rendered).toContain(GENERIC_PRODUCTION_ERROR_BODY);
    expect(rendered).not.toMatch(/stack|TypeError|ReferenceError|src\/|at Object\./i);
  });
});

describe('Check #14 & #23: Production security headers and exposed-file blocking configs exist and are valid', () => {
  it('defines strict CSP, HSTS, X-Frame-Options, and nosniff across hosting configs', () => {
    expect(headersRaw).toContain('Content-Security-Policy:');
    expect(headersRaw).toContain("script-src 'self'");
    expect(headersRaw).toContain("frame-ancestors 'none'");
    expect(headersRaw).toContain('Strict-Transport-Security:');
    expect(headersRaw).toContain('X-Frame-Options: DENY');
    expect(headersRaw).toContain('X-Content-Type-Options: nosniff');

    const vercelJson = JSON.parse(vercelRaw) as {
      headers: Array<{ headers: Array<{ key: string; value: string }> }>;
      rewrites: Array<{ source: string; destination: string }>;
    };
    const vercelHeaderKeys = vercelJson.headers[0].headers.map((h) => h.key);
    expect(vercelHeaderKeys).toContain('Content-Security-Policy');
    expect(vercelHeaderKeys).toContain('Strict-Transport-Security');
    expect(vercelHeaderKeys).toContain('X-Frame-Options');
    expect(vercelHeaderKeys).toContain('X-Content-Type-Options');

    const vercelSources = vercelJson.rewrites.map((r) => r.source);
    expect(vercelSources).toContain('/.env');
    expect(vercelSources).toContain('/.git/:path*');
    expect(vercelSources).toContain('/:path*.sql');
    expect(vercelSources).toContain('/:path*.map');

    expect(redirectsRaw).toContain('/.env /404.html 404');
    expect(redirectsRaw).toContain('/.git/* /404.html 404');
    expect(redirectsRaw).toContain('/*.sql /404.html 404');
    expect(redirectsRaw).toContain('/*.map /404.html 404');

    expect(netlifyRaw).toContain('Content-Security-Policy');
    expect(netlifyRaw).toContain('Strict-Transport-Security');
    expect(netlifyRaw).toContain('from = "/.env"');
    expect(netlifyRaw).toContain('from = "/.git/*"');
    expect(netlifyRaw).toContain('from = "/*.sql"');
    expect(netlifyRaw).toContain('from = "/*.map"');
  });

  it('explicitly disables sourcemaps in vite.config.ts and ignores .env/.sql/.pem/.key in .gitignore', () => {
    expect(viteConfigRaw).toContain('sourcemap: false');
    expect(viteConfigRaw).toContain('Content-Security-Policy');

    expect(gitignoreRaw).toContain('.env');
    expect(gitignoreRaw).toContain('!.env.example');
    expect(gitignoreRaw).toContain('*.sql');
    expect(gitignoreRaw).toContain('*.pem');
    expect(gitignoreRaw).toContain('*.key');
  });
});
