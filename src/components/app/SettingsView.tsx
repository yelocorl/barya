import { useId, useRef, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Moon,
  RotateCcw,
  Sun,
  Upload,
} from 'lucide-react';
import {
  PRO_PRICE_PHP,
  PRO_PRICE_USD,
  type ActionResult,
  type AppSettings,
  type CurrencyCode,
  type LedgerState,
  type ThemeMode,
  type VerifiedProLicense,
} from '@/types/ledger';
import {
  exportLedgerToJson,
  exportTransactionsToCsv,
  parseImportedLedgerJson,
} from '@/engine/backup';
import { toLocalDateString } from '@/engine/money';
import { MAX_MONEY_AMOUNT, validateBackupFile } from '@/engine/security';
import { maskLicenseKey } from '@/engine/license';

export interface SettingsViewProps {
  state: LedgerState;
  allowLocalProPreview?: boolean;
  licenseEnforcementActive?: boolean;
  verifiedLicense?: VerifiedProLicense | null;
  playBillingMode?: boolean;
  onRestorePlayPurchase?: () => Promise<{ ok: boolean; error?: string }>;
  onActivateLicenseKey?: (rawKey: string) => Promise<{ ok: boolean; error?: string }>;
  onRemoveLicenseKey?: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSetProUnlocked: (unlocked: boolean) => void;
  onLoadSampleMonth: () => void;
  onStartFresh: () => void;
  onImportLedger: (imported: LedgerState) => ActionResult;
  onOpenUpgrade: (reason?: string) => void;
}

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function parsePaydayDaysInput(raw: string): number[] {
  const parsed = raw
    .split(',')
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((day) => Number.isFinite(day) && day >= 1 && day <= 31);
  return Array.from(new Set(parsed)).sort((a, b) => a - b);
}

export function SettingsView({
  state,
  allowLocalProPreview = true,
  licenseEnforcementActive = false,
  verifiedLicense = null,
  playBillingMode = false,
  onRestorePlayPurchase,
  onActivateLicenseKey,
  onRemoveLicenseKey,
  onUpdateSettings,
  onSetProUnlocked,
  onLoadSampleMonth,
  onStartFresh,
  onImportLedger,
  onOpenUpgrade,
}: SettingsViewProps) {
  const formId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { settings } = state;

  const [monthlyBudget, setMonthlyBudget] = useState(String(settings.monthlyBudget));
  const [paydayDaysText, setPaydayDaysText] = useState(settings.paydayDays.join(', '));
  const [expectedPaydayIncome, setExpectedPaydayIncome] = useState(
    String(settings.expectedPaydayIncome),
  );
  const [userName, setUserName] = useState(settings.userName ?? '');
  const [budgetSavedMsg, setBudgetSavedMsg] = useState<string | null>(null);
  const [budgetError, setBudgetError] = useState<string | null>(null);

  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  const [licenseDraft, setLicenseDraft] = useState('');
  const [licenseBusy, setLicenseBusy] = useState(false);
  const [licenseMessage, setLicenseMessage] = useState<string | null>(null);
  const [licenseError, setLicenseError] = useState<string | null>(null);

  const [confirmResetMode, setConfirmResetMode] = useState<'sample' | 'fresh' | null>(null);

  const proPriceLabel =
    settings.currency === 'USD'
      ? `$${PRO_PRICE_USD.toFixed(2)}`
      : `₱${PRO_PRICE_PHP}`;

  function handleSaveBudgetSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBudgetError(null);
    setBudgetSavedMsg(null);

    const parsedBudget = Number.parseFloat(monthlyBudget);
    if (!Number.isFinite(parsedBudget) || parsedBudget < 0 || parsedBudget > MAX_MONEY_AMOUNT) {
      setBudgetError('Enter a monthly budget between 0 and 1,000,000,000.');
      return;
    }

    const parsedIncome = Number.parseFloat(expectedPaydayIncome || '0');
    if (!Number.isFinite(parsedIncome) || parsedIncome < 0 || parsedIncome > MAX_MONEY_AMOUNT) {
      setBudgetError('Enter an expected payday income between 0 and 1,000,000,000.');
      return;
    }

    const parsedDays = parsePaydayDaysInput(paydayDaysText);

    onUpdateSettings({
      monthlyBudget: parsedBudget,
      paydayDays: parsedDays,
      expectedPaydayIncome: parsedIncome,
      userName: userName.trim() || undefined,
    });
    setPaydayDaysText(parsedDays.join(', '));
    setBudgetSavedMsg('Budget and payday settings saved.');
  }

  function handleExportCsv() {
    setBackupError(null);
    setBackupMessage(null);
    if (!settings.isPro) {
      onOpenUpgrade('Export CSV spreadsheets with Barya Pro.');
      return;
    }
    const csv = exportTransactionsToCsv(state);
    const today = toLocalDateString(new Date());
    downloadTextFile(`barya-transactions-${today}.csv`, csv, 'text/csv;charset=utf-8');
    setBackupMessage(`Downloaded barya-transactions-${today}.csv.`);
  }

  function handleExportJson() {
    setBackupError(null);
    setBackupMessage(null);
    if (!settings.isPro) {
      onOpenUpgrade('Export full JSON backups with Barya Pro.');
      return;
    }
    const json = exportLedgerToJson(state);
    const today = toLocalDateString(new Date());
    downloadTextFile(
      `barya-backup-${today}.json`,
      json,
      'application/json;charset=utf-8',
    );
    setBackupMessage(`Downloaded barya-backup-${today}.json.`);
  }

  function handleTriggerImport() {
    setBackupError(null);
    setBackupMessage(null);
    if (!settings.isPro) {
      onOpenUpgrade('Restore JSON backups with Barya Pro.');
      return;
    }
    fileInputRef.current?.click();
  }

  async function handleImportFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    const fileCheck = validateBackupFile(file);
    if (!fileCheck.ok) {
      setBackupError(fileCheck.error);
      setBackupMessage(null);
      return;
    }

    try {
      const rawText = await file.text();
      const parsed = parseImportedLedgerJson(rawText);
      if (!parsed.ok) {
        setBackupError(parsed.error);
        setBackupMessage(null);
        return;
      }

      const applied = onImportLedger(parsed.state);
      if (!applied.ok) {
        setBackupError(applied.error ?? 'Could not restore this backup file.');
        setBackupMessage(null);
        return;
      }

      setMonthlyBudget(String(parsed.state.settings.monthlyBudget));
      setPaydayDaysText(parsed.state.settings.paydayDays.join(', '));
      setExpectedPaydayIncome(String(parsed.state.settings.expectedPaydayIncome));
      setUserName(parsed.state.settings.userName ?? '');
      setBackupError(null);
      setBackupMessage(`Restored ledger backup from ${file.name}.`);
    } catch {
      setBackupError('Could not read the selected file. Pick a valid Barya JSON backup.');
      setBackupMessage(null);
    }
  }

  async function handleSubmitLicenseKey(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onActivateLicenseKey) return;
    setLicenseError(null);
    setLicenseMessage(null);
    setLicenseBusy(true);
    try {
      const result = await onActivateLicenseKey(licenseDraft);
      if (!result.ok) {
        setLicenseError(result.error ?? 'Could not verify this license key.');
      } else {
        setLicenseDraft('');
        setLicenseMessage('Signed Barya Pro license verified and activated on this device.');
      }
    } finally {
      setLicenseBusy(false);
    }
  }

  function handleConfirmDataReset() {
    if (confirmResetMode === 'sample') {
      onLoadSampleMonth();
      setBackupMessage('Loaded the sample Philippine month ledger.');
    } else if (confirmResetMode === 'fresh') {
      onStartFresh();
      setBackupMessage('Started a clean personal ledger.');
    }
    setConfirmResetMode(null);
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="settings-heading" className="border-b border-[var(--border-subtle)] pb-5">
        <h1
          id="settings-heading"
          className="font-display text-2xl font-semibold text-[var(--text-primary)]"
        >
          Settings and Data
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Everything you log stays in your browser on this device. No account or cloud sync is required.
        </p>
      </section>

      {/* Budget & Payday Schedule */}
      <section aria-labelledby="budget-settings-heading" className="barya-card p-5 sm:p-6">
        <h2
          id="budget-settings-heading"
          className="font-display mb-4 text-lg font-semibold text-[var(--text-primary)]"
        >
          Budget and Payday Schedule
        </h2>

        <form onSubmit={handleSaveBudgetSettings} className="space-y-4">
          {budgetError && (
            <p
              role="alert"
              className="rounded-[var(--radius-sm)] bg-[var(--accent-danger-soft)] px-3 py-2 text-sm text-[var(--accent-danger-text)]"
            >
              {budgetError}
            </p>
          )}
          {budgetSavedMsg && (
            <p
              role="status"
              className="rounded-[var(--radius-sm)] bg-[var(--accent-jade-soft)] px-3 py-2 text-sm text-[var(--accent-jade-text)]"
            >
              {budgetSavedMsg}
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${formId}-budget`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Monthly budget ({settings.currency})
              </label>
              <input
                id={`${formId}-budget`}
                type="number"
                inputMode="decimal"
                step="100"
                min="0"
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
                className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-paydays`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Payday days of month (comma separated)
              </label>
              <input
                id={`${formId}-paydays`}
                type="text"
                value={paydayDaysText}
                onChange={(e) => setPaydayDaysText(e.target.value)}
                placeholder="15, 30"
                className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-payday-income`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Expected income per payday ({settings.currency})
              </label>
              <input
                id={`${formId}-payday-income`}
                type="number"
                inputMode="decimal"
                step="100"
                min="0"
                value={expectedPaydayIncome}
                onChange={(e) => setExpectedPaydayIncome(e.target.value)}
                className="font-money min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-nickname`}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Nickname for Share Vibe Card (optional)
              </label>
              <input
                id={`${formId}-nickname`}
                type="text"
                maxLength={60}
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="e.g. Carlo"
                className="min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-base text-[var(--text-primary)]"
              />
            </div>
          </div>

          <button
            type="submit"
            className="barya-btn-primary inline-flex items-center gap-2 px-4 text-sm"
          >
            <Check className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Save budget settings</span>
          </button>
        </form>
      </section>

      {/* Appearance, Currency & Privacy */}
      <section aria-labelledby="preferences-heading" className="barya-card p-5 sm:p-6">
        <h2
          id="preferences-heading"
          className="font-display mb-4 text-lg font-semibold text-[var(--text-primary)]"
        >
          Display, Currency, and Privacy
        </h2>

        <div className="divide-y divide-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">Theme</p>
              <p className="text-xs text-[var(--text-muted)]">
                Warm paper light mode, warm ink dark mode, or match your device.
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-1">
              {(['light', 'dark', 'system'] as readonly ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: mode })}
                  aria-pressed={settings.theme === mode}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-sm)] px-3 text-xs font-semibold capitalize transition-colors ${
                    settings.theme === mode
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-card)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {mode === 'light' && <Sun className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />}
                  {mode === 'dark' && <Moon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />}
                  <span>{mode}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">Currency display</p>
              <p className="text-xs text-[var(--text-muted)]">
                Changes the currency symbol without altering stored numbers.
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-1">
              {(
                [
                  { code: 'PHP', label: 'PHP (₱)' },
                  { code: 'USD', label: 'USD ($)' },
                ] as readonly { code: CurrencyCode; label: string }[]
              ).map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => onUpdateSettings({ currency: item.code })}
                  aria-pressed={settings.currency === item.code}
                  className={`min-h-11 rounded-[var(--radius-sm)] px-3.5 text-xs font-semibold transition-colors ${
                    settings.currency === item.code
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-card)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 py-3.5 last:pb-0">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Share Card Privacy Shield by default
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Hides exact amounts on generated 9:16 story cards unless you turn it off.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.privacyShieldDefault}
              onClick={() =>
                onUpdateSettings({
                  privacyShieldDefault: !settings.privacyShieldDefault,
                })
              }
              className={`inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border px-3.5 text-sm font-medium transition-colors ${
                settings.privacyShieldDefault
                  ? 'border-[var(--accent-jade)] bg-[var(--accent-jade-soft)] text-[var(--accent-jade-text)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
              }`}
            >
              {settings.privacyShieldDefault ? (
                <>
                  <EyeOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Privacy Shield: On</span>
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Privacy Shield: Off</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Barya Pro & Backup */}
      <section aria-labelledby="pro-backup-heading" className="barya-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="pro-backup-heading"
                className="font-display text-lg font-semibold text-[var(--text-primary)]"
              >
                Barya Pro and Backups
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  settings.isPro
                    ? 'bg-[var(--accent-jade-soft)] text-[var(--accent-jade-text)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {settings.isPro ? 'Pro Active' : 'Free Core'}
              </span>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              One-time lifetime unlock at {proPriceLabel} with no recurring subscription. Includes unlimited wallets, CSV and JSON backup, 90-day runway, and two extra story card themes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenUpgrade()}
              className="barya-btn-secondary px-4 text-sm"
            >
              View Pro details
            </button>
            {playBillingMode && !settings.isPro && onRestorePlayPurchase && (
              <button
                type="button"
                onClick={() => {
                  setLicenseError(null);
                  setLicenseMessage(null);
                  void onRestorePlayPurchase().then((res) => {
                    if (res.ok) {
                      setLicenseMessage('Restored your Barya Pro purchase from Google Play.');
                    } else {
                      setLicenseError(
                        res.error ?? 'No previous Google Play purchase was found.',
                      );
                    }
                  });
                }}
                className="barya-btn-secondary px-4 text-sm"
              >
                Restore Google Play Purchase
              </button>
            )}
            {allowLocalProPreview && (
              <button
                type="button"
                role="switch"
                aria-checked={settings.isPro}
                onClick={() => onSetProUnlocked(!settings.isPro)}
                className={`inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border px-3.5 text-sm font-medium transition-colors ${
                  settings.isPro
                    ? 'border-[var(--accent-jade)] bg-[var(--accent-jade-soft)] text-[var(--accent-jade-text)]'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <span>
                  {settings.isPro
                    ? 'Preview Pro Unlock (Local): On'
                    : 'Preview Pro Unlock (Local): Off'}
                </span>
              </button>
            )}
          </div>
        </div>

        {onActivateLicenseKey && (
          <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <KeyRound className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Signed License Key</span>
              </p>
              {licenseEnforcementActive && (
                <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
                  Tamper-proof Ed25519 enforcement active
                </span>
              )}
            </div>

            {verifiedLicense && settings.proLicenseKey ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--accent-jade)] bg-[var(--accent-jade-soft)] p-3">
                <div className="min-w-0 text-xs text-[var(--accent-jade-text)]">
                  <p className="font-semibold">
                    Verified signed license ({verifiedLicense.provider} · {verifiedLicense.orderId})
                  </p>
                  <p className="font-money mt-0.5 truncate">
                    {maskLicenseKey(settings.proLicenseKey)}
                  </p>
                </div>
                {onRemoveLicenseKey && (
                  <button
                    type="button"
                    onClick={() => {
                      onRemoveLicenseKey();
                      setLicenseMessage('Removed license key from this device.');
                      setLicenseError(null);
                    }}
                    className="barya-btn-secondary px-3 text-xs"
                  >
                    Remove key
                  </button>
                )}
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSubmitLicenseKey(e)}
                className="space-y-2.5"
              >
                <label
                  htmlFor={`${formId}-license-key`}
                  className="block text-xs text-[var(--text-secondary)]"
                >
                  Paste the BARYA-PRO-1 key from your receipt to unlock Pro offline.
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id={`${formId}-license-key`}
                    type="text"
                    maxLength={1024}
                    value={licenseDraft}
                    onChange={(e) => {
                      setLicenseDraft(e.target.value);
                      if (licenseError) setLicenseError(null);
                    }}
                    placeholder="BARYA-PRO-1...."
                    autoComplete="off"
                    spellCheck={false}
                    className="font-money min-h-11 flex-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--text-primary)]"
                  />
                  <button
                    type="submit"
                    disabled={licenseBusy || !licenseDraft.trim()}
                    className="barya-btn-secondary shrink-0 px-4 text-sm"
                  >
                    {licenseBusy ? 'Verifying...' : 'Verify and Activate'}
                  </button>
                </div>
              </form>
            )}

            {licenseError && (
              <p
                role="alert"
                className="mt-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-danger-soft)] px-3 py-2 text-sm text-[var(--accent-danger-text)]"
              >
                {licenseError}
              </p>
            )}
            {licenseMessage && (
              <p
                role="status"
                className="mt-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-jade-soft)] px-3 py-2 text-sm text-[var(--accent-jade-text)]"
              >
                {licenseMessage}
              </p>
            )}
          </div>
        )}

        <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
          {backupError && (
            <p
              role="alert"
              className="mb-3 rounded-[var(--radius-sm)] bg-[var(--accent-danger-soft)] px-3 py-2 text-sm text-[var(--accent-danger-text)]"
            >
              {backupError}
            </p>
          )}
          {backupMessage && (
            <p
              role="status"
              className="mb-3 rounded-[var(--radius-sm)] bg-[var(--accent-jade-soft)] px-3 py-2 text-sm text-[var(--accent-jade-text)]"
            >
              {backupMessage}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportCsv}
              className="barya-btn-secondary inline-flex items-center gap-2 px-4 text-sm"
            >
              {!settings.isPro && (
                <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
              )}
              <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="barya-btn-secondary inline-flex items-center gap-2 px-4 text-sm"
            >
              {!settings.isPro && (
                <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
              )}
              <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Export JSON Backup</span>
            </button>

            <button
              type="button"
              onClick={handleTriggerImport}
              className="barya-btn-secondary inline-flex items-center gap-2 px-4 text-sm"
            >
              {!settings.isPro && (
                <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
              )}
              <Upload className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Restore JSON Backup</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleImportFileChange(e)}
              aria-label="Choose Barya JSON backup file"
              className="sr-only"
            />
          </div>
        </div>
      </section>

      {/* Ledger Data Controls */}
      <section aria-labelledby="data-controls-heading" className="barya-card p-5 sm:p-6">
        <div className="space-y-1">
          <h2
            id="data-controls-heading"
            className="font-display text-lg font-semibold text-[var(--text-primary)]"
          >
            Ledger Data Mode
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Currently viewing:{' '}
            <strong className="font-semibold text-[var(--text-primary)]">
              {state.dataMode === 'sample' ? 'Sample Philippine Month' : 'Personal Ledger'}
            </strong>
            . Both actions support immediate Undo.
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmResetMode('sample')}
            className="barya-btn-secondary inline-flex items-center gap-2 px-4 text-sm"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Load Sample Month</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmResetMode('fresh')}
            className="barya-btn-secondary inline-flex items-center gap-2 px-4 text-sm text-[var(--accent-danger-text)]"
          >
            <span>Start Fresh</span>
          </button>
        </div>

        {confirmResetMode && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] p-4">
            <p className="text-sm text-[var(--text-primary)]">
              {confirmResetMode === 'sample'
                ? 'Replace the current ledger with a realistic sample Philippine month?'
                : 'Clear current entries and start fresh with zero balances?'}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetMode(null)}
                className="barya-btn-secondary px-3.5 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDataReset}
                className="barya-btn-primary px-4 text-sm"
              >
                {confirmResetMode === 'sample'
                  ? 'Confirm load sample'
                  : 'Confirm start fresh'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
