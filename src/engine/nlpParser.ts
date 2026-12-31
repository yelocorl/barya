import {
  CATEGORY_META,
  type CategoryId,
  type ParseConfidence,
  type ParsedEntry,
  type TransactionKind,
  type UtangDirection,
  type Wallet,
} from '@/types/ledger';
import {
  addDays,
  getDaysInMonth,
  roundMoney,
  toLocalDateString,
} from '@/engine/money';

interface WalletMatch {
  wallet: Wallet;
  alias: string;
  startIndex: number;
  endIndex: number;
}

interface AmountCandidate {
  value: number;
  tokenIndex: number;
  endTokenIndex: number;
  hasExplicitUnit: boolean;
  followedByCountNoun: boolean;
}

const COUNT_NOUNS = new Set([
  'pc',
  'pcs',
  'piece',
  'pieces',
  'cup',
  'cups',
  'coffee',
  'coffees',
  'bottle',
  'bottles',
  'pax',
  'people',
  'person',
  'persons',
  'meal',
  'meals',
  'dinner',
  'dinners',
  'lunch',
  'lunches',
  'ticket',
  'tickets',
  'day',
  'days',
  'week',
  'weeks',
  'month',
  'months',
  'year',
  'years',
  'kg',
  'kilo',
  'kilos',
  'pack',
  'packs',
  'box',
  'boxes',
]);

const TRANSFER_KEYWORD_RE = /\b(transfer|lipat|move|cash\s*in|cashin|top\s*up|topup)\b/i;

const INCOME_KEYWORDS: readonly string[] = [
  'sweldo',
  'sahod',
  'salary',
  'payday',
  'freelance',
  'client paid',
  'bayad sakin',
  'bayad sa akin',
  'bonus',
  'allowance',
  'refund',
  'cashback',
  'received',
  'commission',
  'raket',
  'sideline',
  '13th month',
  'dividend',
];

const FREELANCE_KEYWORDS: readonly string[] = [
  'freelance',
  'client paid',
  'raket',
  'sideline',
  'commission',
  'project',
];

const SALARY_KEYWORDS: readonly string[] = [
  'sweldo',
  'sahod',
  'salary',
  'payday',
  'bonus',
  '13th month',
];

const CATEGORY_RULES: ReadonlyArray<{ category: CategoryId; keywords: readonly string[] }> = [
  {
    category: 'food',
    keywords: ['grabfood', 'foodpanda', 'mang inasal'],
  },
  {
    category: 'coffee',
    keywords: [
      'milk tea',
      'pickup coffee',
      'iced coffee',
      'cold brew',
      'coffee',
      'kape',
      'latte',
      'espresso',
      'americano',
      'cappuccino',
      'matcha',
      'milktea',
      'boba',
      'starbucks',
      'sbux',
      'zus',
      'dunkin',
      'kopi',
      '3in1',
      '3-in-1',
      'frappe',
      'brewed',
    ],
  },
  {
    category: 'health',
    keywords: [
      'mercury drug',
      'mercury',
      'watsons',
      'southstar',
      'generika',
      'pharmacy',
      'botika',
      'medicine',
      'gamot',
      'vitamins',
      'doctor',
      'clinic',
      'hospital',
      'dentist',
      'checkup',
      'medical',
      'gym',
    ],
  },
  {
    category: 'bills',
    keywords: [
      'water bill',
      'manila water',
      'assoc dues',
      'meralco',
      'electric',
      'electricity',
      'kuryente',
      'maynilad',
      'tubig',
      'pldt',
      'converge',
      'globe',
      'smart',
      'internet',
      'wifi',
      'fiber',
      'postpaid',
      'load',
      'rent',
      'upa',
      'condo',
      'dues',
      'bill',
      'bills',
      'netflix',
      'spotify',
      'youtube',
      'icloud',
      'subscription',
      'insurance',
      'sss',
      'philhealth',
      'pagibig',
    ],
  },
  {
    category: 'groceries',
    keywords: [
      'sm hypermarket',
      'uncle john',
      'grocery',
      'groceries',
      'palengke',
      'supermarket',
      'savemore',
      'puregold',
      'robinsons',
      'landers',
      'snr',
      's&r',
      'alfamart',
      '7eleven',
      '7-eleven',
      'ministop',
      'market',
      'gulay',
      'bigas',
      'detergent',
      'toiletries',
      'pantry',
    ],
  },
  {
    category: 'transport',
    keywords: [
      'move it',
      'grabcar',
      'grab',
      'angkas',
      'joyride',
      'moveit',
      'jeepney',
      'jeep',
      'bus',
      'mrt',
      'lrt',
      'pnr',
      'tricycle',
      'trike',
      'taxi',
      'pamasahe',
      'commute',
      'gasoline',
      'gas',
      'petron',
      'shell',
      'caltex',
      'fuel',
      'toll',
      'autosweep',
      'easytrip',
      'parking',
      'fare',
    ],
  },
  {
    category: 'food',
    keywords: [
      'jollibee',
      'mcdonald',
      'mcdo',
      'kfc',
      'chowking',
      'greenwich',
      'popeyes',
      'wendys',
      'burger',
      'pizza',
      'lunch',
      'dinner',
      'breakfast',
      'merienda',
      'almusal',
      'tanghalian',
      'hapunan',
      'tapsilog',
      'silog',
      'sisig',
      'ramen',
      'samgyup',
      'carinderia',
      'karinderya',
      'ulam',
      'rice',
      'snacks',
      'snack',
      'meal',
      'bakery',
      'pandesal',
      'donut',
      'cake',
      'restaurant',
      'resto',
      'buffet',
      'shawarma',
      'food',
      'adobo',
      'sinigang',
    ],
  },
  {
    category: 'shopping',
    keywords: [
      'tiktok shop',
      'ace hardware',
      'mr diy',
      'shopee',
      'lazada',
      'uniqlo',
      'zalora',
      'mall',
      'clothes',
      'damit',
      'shoes',
      'sapatos',
      'bag',
      'gadget',
      'charger',
      'cable',
      'supplies',
      'notebook',
      'book',
      'hardware',
      'miniso',
      'ikea',
      'gift',
      'regalo',
      'shopping',
    ],
  },
  {
    category: 'leisure',
    keywords: [
      'movie',
      'cinema',
      'sine',
      'concert',
      'karaoke',
      'videoke',
      'bowling',
      'bar',
      'inuman',
      'beer',
      'drinks',
      'beach',
      'resort',
      'hotel',
      'staycation',
      'travel',
      'flight',
      'cebupac',
      'game',
      'steam',
      'hobby',
      'hangout',
      'gala',
    ],
  },
];

const COUNTERPARTY_STOPWORDS = new Set([
  'me',
  'ko',
  'ako',
  'my',
  'from',
  'to',
  'kay',
  'ni',
  'sa',
  'for',
  'with',
  'cash',
  'gcash',
  'maya',
  'bpi',
  'bank',
]);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsKeyword(lowerText: string, keyword: string): boolean {
  const escaped = escapeRegExp(keyword.toLowerCase());
  const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
  return re.test(lowerText);
}

function capitalizeWord(word: string): string {
  if (!word) return '';
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function isValidIsoDate(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12) return false;
  const maxDay = getDaysInMonth(year, month - 1);
  return day >= 1 && day <= maxDay;
}

function extractDate(raw: string, referenceDate: Date): { date: string; cleaned: string } {
  const todayStr = toLocalDateString(referenceDate);

  const isoMatch = /\b(\d{4}-\d{2}-\d{2})\b/.exec(raw);
  if (isoMatch && isValidIsoDate(isoMatch[1])) {
    return {
      date: isoMatch[1],
      cleaned: raw.replace(isoMatch[0], ' '),
    };
  }

  if (/\b(yesterday|kahapon)\b/i.test(raw)) {
    return {
      date: addDays(todayStr, -1),
      cleaned: raw.replace(/\b(yesterday|kahapon)\b/gi, ' '),
    };
  }

  if (/\b(today|ngayon)\b/i.test(raw)) {
    return {
      date: todayStr,
      cleaned: raw.replace(/\b(today|ngayon)\b/gi, ' '),
    };
  }

  return { date: todayStr, cleaned: raw };
}

function stripOuterPunctuation(token: string): string {
  return token.replace(/^[([{"']+/, '').replace(/[)\]}"',.!?;:]+$/, '');
}

function parseNumericBody(numStr: string, suffix?: string): number | null {
  const normalized = numStr.replace(/,/g, '');
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) {
    return null;
  }
  const base = Number(normalized);
  if (!Number.isFinite(base)) {
    return null;
  }
  const mult = suffix?.toLowerCase();
  if (mult === 'k') {
    return roundMoney(base * 1000);
  }
  if (mult === 'm') {
    return roundMoney(base * 1_000_000);
  }
  return roundMoney(base);
}

function extractAmount(textWithoutDate: string): {
  amount: number | null;
  sawNegativeOrZero: boolean;
  tokensWithoutAmount: string;
} {
  const rawTokens = textWithoutDate.trim().split(/\s+/).filter(Boolean);
  const candidates: AmountCandidate[] = [];
  let sawNegativeOrZero = false;

  const singleTokenRe =
    /^(-)?(₱|php|p|\$)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(k|m|php|pesos|peso|usd)?$/i;
  const currencyOnlyRe = /^(₱|php|\$)$/i;
  const currencySuffixOnlyRe = /^(php|pesos|peso|usd)$/i;

  for (let i = 0; i < rawTokens.length; i += 1) {
    const cleaned = stripOuterPunctuation(rawTokens[i]);
    if (!cleaned) continue;

    // Skip explicit ratios/times/alphanumeric product codes (e.g. 3in1, 7eleven, 24/7, bdo2)
    if (cleaned.includes('/') || cleaned.includes(':')) {
      continue;
    }

    // Handle spaced currency prefix: "PHP 245" or "₱ 245" or "$ 12.50"
    if (currencyOnlyRe.test(cleaned) && i + 1 < rawTokens.length) {
      const nextClean = stripOuterPunctuation(rawTokens[i + 1]);
      const nextMatch = singleTokenRe.exec(nextClean);
      if (nextMatch && !nextMatch[2]) {
        const isNeg = Boolean(nextMatch[1]);
        const numPart = nextMatch[4] ? `${nextMatch[3]}.${nextMatch[4]}` : nextMatch[3];
        const parsed = parseNumericBody(numPart, nextMatch[5]);
        if (parsed !== null) {
          if (isNeg || parsed <= 0) {
            sawNegativeOrZero = true;
          } else {
            candidates.push({
              value: parsed,
              tokenIndex: i,
              endTokenIndex: i + 1,
              hasExplicitUnit: true,
              followedByCountNoun: false,
            });
          }
          i += 1;
          continue;
        }
      }
    }

    const match = singleTokenRe.exec(cleaned);
    if (!match) {
      continue;
    }

    const isNeg = Boolean(match[1]);
    const prefix = match[2];
    const intPart = match[3];
    const decPart = match[4];
    const suffix = match[5];

    const numPart = decPart ? `${intPart}.${decPart}` : intPart;
    const parsed = parseNumericBody(numPart, suffix);
    if (parsed === null) {
      continue;
    }

    if (isNeg || parsed <= 0) {
      sawNegativeOrZero = true;
      continue;
    }

    let endTokenIndex = i;
    let hasExplicitUnit = Boolean(prefix || suffix);

    if (i + 1 < rawTokens.length) {
      const nextWord = stripOuterPunctuation(rawTokens[i + 1]).toLowerCase();
      if (currencySuffixOnlyRe.test(nextWord)) {
        endTokenIndex = i + 1;
        hasExplicitUnit = true;
      }
    }

    const nextAfter =
      endTokenIndex + 1 < rawTokens.length
        ? stripOuterPunctuation(rawTokens[endTokenIndex + 1]).toLowerCase()
        : '';
    const followedByCountNoun = !hasExplicitUnit && COUNT_NOUNS.has(nextAfter);

    candidates.push({
      value: parsed,
      tokenIndex: i,
      endTokenIndex,
      hasExplicitUnit,
      followedByCountNoun,
    });
  }

  if (candidates.length === 0) {
    return {
      amount: null,
      sawNegativeOrZero,
      tokensWithoutAmount: rawTokens.join(' '),
    };
  }

  const explicit = candidates.filter((c) => c.hasExplicitUnit);
  let chosen: AmountCandidate;
  if (explicit.length > 0) {
    chosen = explicit[explicit.length - 1];
  } else {
    const nonCount = candidates.filter((c) => !c.followedByCountNoun);
    if (nonCount.length > 0) {
      chosen = nonCount[nonCount.length - 1];
    } else {
      chosen = candidates[candidates.length - 1];
    }
  }

  const remaining = rawTokens.filter(
    (_, idx) => idx < chosen.tokenIndex || idx > chosen.endTokenIndex,
  );

  return {
    amount: chosen.value,
    sawNegativeOrZero,
    tokensWithoutAmount: remaining.join(' '),
  };
}

function findWalletMatches(text: string, wallets: Wallet[]): WalletMatch[] {
  const activeWallets = wallets.filter((w) => !w.archived);
  const aliasPairs: Array<{ wallet: Wallet; alias: string }> = [];

  for (const wallet of activeWallets) {
    const allTerms = new Set<string>([wallet.name, ...wallet.aliases]);
    for (const term of allTerms) {
      const normalized = term.trim().toLowerCase();
      if (normalized.length > 0) {
        aliasPairs.push({ wallet, alias: normalized });
      }
    }
  }

  // Match longer aliases first so multi-word wallet names win over short prefixes
  aliasPairs.sort((a, b) => b.alias.length - a.alias.length);

  const lower = text.toLowerCase();
  const occupied: Array<[number, number]> = [];
  const matches: WalletMatch[] = [];

  for (const { wallet, alias } of aliasPairs) {
    const re = new RegExp(`(^|[^a-z0-9])(${escapeRegExp(alias)})(?=[^a-z0-9]|$)`, 'gi');
    let m: RegExpExecArray | null = re.exec(lower);
    while (m !== null) {
      const startIndex = m.index + m[1].length;
      const endIndex = startIndex + m[2].length;
      const overlaps = occupied.some(
        ([s, e]) => startIndex < e && endIndex > s,
      );
      if (!overlaps) {
        occupied.push([startIndex, endIndex]);
        matches.push({ wallet, alias, startIndex, endIndex });
      }
      m = re.exec(lower);
    }
  }

  matches.sort((a, b) => a.startIndex - b.startIndex);
  return matches;
}

function detectUtang(raw: string): {
  kind: 'utang_lent' | 'utang_borrowed';
  direction: UtangDirection;
  counterparty?: string;
  matchedPhrase: string;
} | null {
  const borrowedPatterns: RegExp[] = [
    /\butang\s+ko\s+kay\s+([a-z][a-z'-]*)/i,
    /\butang\s+kay\s+([a-z][a-z'-]*)/i,
    /\bhiram\s+(?:ako\s+)?kay\s+([a-z][a-z'-]*)/i,
    /\bnanghiram\s+(?:kay|sa)\s+([a-z][a-z'-]*)/i,
    /\bborrowed\b(?:[^a-z]+|\s+\S+\s+)?\bfrom\s+([a-z][a-z'-]*)/i,
    /\b(?:i\s+)?owe\s+([a-z][a-z'-]*)/i,
  ];

  for (const re of borrowedPatterns) {
    const m = re.exec(raw);
    if (m) {
      const candidate = m[1]?.toLowerCase();
      const counterparty =
        candidate && !COUNTERPARTY_STOPWORDS.has(candidate)
          ? capitalizeWord(candidate)
          : undefined;
      return {
        kind: 'utang_borrowed',
        direction: 'i_owe',
        counterparty,
        matchedPhrase: m[0],
      };
    }
  }

  const lentPatterns: RegExp[] = [
    /\butang\s+ni\s+([a-z][a-z'-]*)/i,
    /\bpahiram\s+(?:kay\s+|sa\s+)?([a-z][a-z'-]*)/i,
    /\b([a-z][a-z'-]*)\s+owes\s+me\b/i,
    /\bsplit\s+(?:with|kay)\s+([a-z][a-z'-]*)/i,
    /\babono(?:han)?\s+(?:si\s+|kay\s+|ni\s+|para\s+kay\s+)?([a-z][a-z'-]*)/i,
    /\blent\b(?:[^a-z]+|\s+\S+\s+)?\bto\s+([a-z][a-z'-]*)/i,
    /\blent\s+([a-z][a-z'-]*)/i,
  ];

  for (const re of lentPatterns) {
    const m = re.exec(raw);
    if (m) {
      const candidate = m[1]?.toLowerCase();
      const counterparty =
        candidate && !COUNTERPARTY_STOPWORDS.has(candidate)
          ? capitalizeWord(candidate)
          : undefined;
      return {
        kind: 'utang_lent',
        direction: 'owed_to_me',
        counterparty,
        matchedPhrase: m[0],
      };
    }
  }

  return null;
}

function detectExpenseCategory(lowerText: string): CategoryId {
  for (const rule of CATEGORY_RULES) {
    for (const kw of rule.keywords) {
      if (containsKeyword(lowerText, kw)) {
        return rule.category;
      }
    }
  }
  return 'other';
}

function detectIncomeCategory(lowerText: string): CategoryId {
  for (const kw of FREELANCE_KEYWORDS) {
    if (containsKeyword(lowerText, kw)) {
      return 'freelance';
    }
  }
  for (const kw of SALARY_KEYWORDS) {
    if (containsKeyword(lowerText, kw)) {
      return 'salary';
    }
  }
  return 'other';
}

function removeMatchedWords(text: string, terms: string[]): string {
  let result = text;
  for (const term of terms) {
    if (!term) continue;
    const re = new RegExp(`(^|[^a-z0-9])${escapeRegExp(term)}(?=[^a-z0-9]|$)`, 'gi');
    result = result.replace(re, '$1 ');
  }
  return result.replace(/\s+/g, ' ').trim();
}

function buildCleanDescription(
  textWithoutAmount: string,
  kind: TransactionKind,
  category: CategoryId,
  walletMatches: WalletMatch[],
  sourceWallet: Wallet | undefined,
  destWallet: Wallet | undefined,
  utangPhrase?: string,
  counterparty?: string,
): string {
  if (kind === 'transfer') {
    if (sourceWallet && destWallet) {
      return `Transfer ${sourceWallet.name} to ${destWallet.name}`;
    }
    return 'Wallet transfer';
  }

  let desc = textWithoutAmount;
  if (utangPhrase) {
    const escapedPhrase = escapeRegExp(utangPhrase);
    desc = desc.replace(new RegExp(escapedPhrase, 'i'), ' ');
  }

  // Strip matched wallet alias tokens from description
  const aliasesToRemove = walletMatches.map((m) => m.alias);
  desc = removeMatchedWords(desc, aliasesToRemove);

  // Strip leading prepositions / filler words left behind after removal
  desc = desc
    .replace(/^(paid|bayad|sa|via|using|from|to|on|at|for|with|ni|kay)\b\s*/i, '')
    .replace(/\b(via|using|from|to|sa|on|at|for)\s*$/i, '')
    .replace(/^[-:,.\s]+|[-:,.\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (desc.length === 0) {
    if ((kind === 'utang_lent' || kind === 'utang_borrowed') && counterparty) {
      return `Utang with ${counterparty}`;
    }
    return CATEGORY_META[category].shortLabel;
  }

  return capitalizeWord(desc);
}

export function parseNaturalInput(
  rawInput: string,
  wallets: Wallet[],
  referenceDate: Date = new Date(),
): ParsedEntry {
  const activeWallets = wallets.filter((w) => !w.archived);
  const defaultWallet = activeWallets[0] ?? wallets[0];
  const defaultWalletId = defaultWallet?.id ?? 'w-cash';
  const todayStr = toLocalDateString(referenceDate);

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      rawInput,
      kind: 'expense',
      amount: null,
      description: '',
      category: 'other',
      walletId: defaultWalletId,
      date: todayStr,
      confidence: 'low',
      warnings: ['Add an amount to save this entry, such as 245 or 1.5k.'],
      matchedWalletByDefault: true,
    };
  }

  const { date, cleaned: withoutDate } = extractDate(trimmed, referenceDate);
  const { amount, sawNegativeOrZero, tokensWithoutAmount } = extractAmount(withoutDate);

  const walletMatches = findWalletMatches(tokensWithoutAmount, wallets);
  const distinctWallets: Wallet[] = [];
  for (const wm of walletMatches) {
    if (!distinctWallets.some((w) => w.id === wm.wallet.id)) {
      distinctWallets.push(wm.wallet);
    }
  }

  const lower = tokensWithoutAmount.toLowerCase();
  const warnings: string[] = [];

  if (amount === null) {
    if (sawNegativeOrZero) {
      warnings.push(
        'Amount must be greater than zero. Enter a positive amount such as 245 or 1.5k.',
      );
    } else {
      warnings.push('Add an amount to save this entry, such as 245 or 1.5k.');
    }
  }

  let kind: TransactionKind = 'expense';
  let category: CategoryId = 'other';
  let walletId = distinctWallets[0]?.id ?? defaultWalletId;
  let toWalletId: string | undefined;
  let counterparty: string | undefined;
  let utangDirection: UtangDirection | undefined;
  let matchedWalletByDefault = distinctWallets.length === 0;
  let utangPhrase: string | undefined;

  // Priority 1: Transfer
  const isTransferIntent = TRANSFER_KEYWORD_RE.test(lower);
  if (isTransferIntent && distinctWallets.length >= 2) {
    kind = 'transfer';
    category = 'transfer';

    // Handle "to <dest> from <src>" inversion if present
    const lowerAll = tokensWithoutAmount.toLowerCase();
    const fromIdx = lowerAll.search(/\b(from|galing)\b/);
    const toIdx = lowerAll.search(/\b(to|papunta)\b/);
    if (fromIdx !== -1 && toIdx !== -1 && toIdx < fromIdx) {
      walletId = distinctWallets[1].id;
      toWalletId = distinctWallets[0].id;
    } else {
      walletId = distinctWallets[0].id;
      toWalletId = distinctWallets[1].id;
    }
    matchedWalletByDefault = false;
  } else if (isTransferIntent && distinctWallets.length < 2) {
    const utangFallback = detectUtang(tokensWithoutAmount);
    if (!utangFallback) {
      kind = 'transfer';
      category = 'transfer';
      const alternate = activeWallets.find((w) => w.id !== walletId);
      toWalletId = alternate?.id;
      if (!toWalletId) {
        warnings.push('Choose both source and destination wallets for this transfer.');
      }
    }
  }

  // Priority 2 & 3: Utang (borrowed or lent)
  if (kind !== 'transfer') {
    const utang = detectUtang(tokensWithoutAmount);
    if (utang) {
      kind = utang.kind;
      utangDirection = utang.direction;
      counterparty = utang.counterparty;
      category = 'utang';
      utangPhrase = utang.matchedPhrase;
      if (!counterparty) {
        warnings.push('Add the person name for this utang entry.');
      }
    } else {
      // Priority 4: Income
      const isIncome = INCOME_KEYWORDS.some((kw) => containsKeyword(lower, kw));
      if (isIncome) {
        kind = 'income';
        category = detectIncomeCategory(lower);
      } else {
        // Priority 5: Expense
        kind = 'expense';
        category = detectExpenseCategory(lower);
      }
    }
  }

  const sourceWallet = wallets.find((w) => w.id === walletId);
  const destWallet = toWalletId ? wallets.find((w) => w.id === toWalletId) : undefined;

  const description = buildCleanDescription(
    tokensWithoutAmount,
    kind,
    category,
    walletMatches,
    sourceWallet,
    destWallet,
    utangPhrase,
    counterparty,
  );

  let confidence: ParseConfidence = 'high';
  if (
    amount === null ||
    (kind === 'transfer' && !toWalletId) ||
    ((kind === 'utang_lent' || kind === 'utang_borrowed') && !counterparty)
  ) {
    confidence = 'low';
  } else if (matchedWalletByDefault || (kind === 'expense' && category === 'other')) {
    confidence = 'medium';
  }

  return {
    rawInput,
    kind,
    amount,
    description,
    category,
    walletId,
    toWalletId,
    counterparty,
    utangDirection,
    date,
    confidence,
    warnings,
    matchedWalletByDefault,
  };
}
