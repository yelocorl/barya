import { describe, expect, it } from 'vitest';
import {
  CATEGORY_META,
  FREE_WALLET_LIMIT,
  LEDGER_SCHEMA_VERSION,
  PRO_PRICE_PHP,
  PRO_PRICE_USD,
} from '@/types/ledger';

describe('Barya scaffold contracts', () => {
  it('exports locked schema and pricing constants', () => {
    expect(LEDGER_SCHEMA_VERSION).toBe(1);
    expect(FREE_WALLET_LIMIT).toBe(3);
    expect(PRO_PRICE_PHP).toBe(199);
    expect(PRO_PRICE_USD).toBe(3.99);
    expect(Object.keys(CATEGORY_META)).toContain('food');
    expect(Object.keys(CATEGORY_META)).toContain('utang');
  });
});
