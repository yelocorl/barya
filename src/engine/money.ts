import type { CurrencyCode } from '@/types/ledger';

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const absRounded = Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100;
  if (absRounded === 0) {
    return 0;
  }
  return value < 0 ? -absRounded : absRounded;
}

export function getCurrencySymbol(currency: CurrencyCode): string {
  return currency === 'USD' ? '$' : '₱';
}

function trimDecimalZero(formatted: string): string {
  return formatted.endsWith('.0') ? formatted.slice(0, -2) : formatted;
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode,
  options?: { signed?: boolean; compact?: boolean },
): string {
  const safe = roundMoney(amount);
  const symbol = getCurrencySymbol(currency);
  const abs = Math.abs(safe);

  let sign = '';
  if (options?.signed) {
    if (safe > 0) sign = '+';
    else if (safe < 0) sign = '-';
  } else if (safe < 0) {
    sign = '-';
  }

  if (options?.compact) {
    if (abs >= 1_000_000) {
      const compactVal = trimDecimalZero((abs / 1_000_000).toFixed(1));
      return `${sign}${symbol}${compactVal}M`;
    }
    if (abs >= 1_000) {
      const compactVal = trimDecimalZero((abs / 1_000).toFixed(1));
      return `${sign}${symbol}${compactVal}k`;
    }
  }

  const hasCents = Math.round(abs * 100) % 100 !== 0;
  const formattedNumber = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(abs);

  return `${sign}${symbol}${formattedNumber}`;
}

export function toLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    return new Date(year, month - 1, day, 12, 0, 0, 0);
  }
  const fallback = new Date(dateStr);
  if (!Number.isNaN(fallback.getTime())) {
    return new Date(
      fallback.getFullYear(),
      fallback.getMonth(),
      fallback.getDate(),
      12,
      0,
      0,
      0,
    );
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
}

export function addDays(dateStr: string, days: number): string {
  const date = parseLocalDate(dateStr);
  date.setDate(date.getDate() + days);
  return toLocalDateString(date);
}

export function getMonthKey(date: Date | string): string {
  if (typeof date === 'string') {
    const match = /^(\d{4}-\d{2})/.exec(date.trim());
    if (match) {
      return match[1];
    }
    return getMonthKey(parseLocalDate(date));
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getDaysInMonth(year: number, monthIndexZeroBased: number): number {
  return new Date(year, monthIndexZeroBased + 1, 0).getDate();
}
