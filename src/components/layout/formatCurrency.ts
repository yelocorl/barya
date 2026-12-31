import { PRO_PRICE_PHP, PRO_PRICE_USD, type CurrencyCode } from '@/types/ledger';

export function roundAmount(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function getCurrencySymbol(currency: CurrencyCode): string {
  return currency === 'USD' ? '$' : '₱';
}

export function formatCurrency(
  amount: number,
  currency: CurrencyCode,
  options?: { signed?: boolean; decimals?: number },
): string {
  const rounded = roundAmount(amount);
  const absValue = Math.abs(rounded);
  const hasCents = Math.abs(absValue - Math.trunc(absValue)) > 0.0001;
  const fractionDigits = options?.decimals ?? (hasCents ? 2 : 0);

  const formattedNumber = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(absValue);

  const symbol = getCurrencySymbol(currency);
  if (rounded < 0) {
    return `-${symbol}${formattedNumber}`;
  }
  if (options?.signed && rounded > 0) {
    return `+${symbol}${formattedNumber}`;
  }
  return `${symbol}${formattedNumber}`;
}

export function formatProPrice(currency: CurrencyCode): string {
  if (currency === 'USD') {
    return formatCurrency(PRO_PRICE_USD, 'USD', { decimals: 2 });
  }
  return formatCurrency(PRO_PRICE_PHP, 'PHP', { decimals: 0 });
}
