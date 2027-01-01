import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Check, KeyRound, Lock, X } from 'lucide-react';
import { FREE_WALLET_LIMIT, type ProUpgradeModalProps } from '@/types/ledger';
import { sanitizeCheckoutUrl } from '@/engine/security';
import { maskLicenseKey } from '@/engine/license';
import { formatProPrice } from './formatCurrency';

const PRO_UNLOCKS = [
  `Unlimited active wallets beyond the ${FREE_WALLET_LIMIT} free wallets`,
  'CSV spreadsheet export plus full JSON backup and restore',
  '90-day cashflow runway forecast across paydays, bills, and utang',
  'Bamboo Jade and Brass Ledger 9:16 story card themes',
] as const;

export function ProUpgradeModal({
  open,
  onClose,
  currency,
  isPro,
  onToggleProPreview,
  allowLocalProPreview = true,
  checkoutUrl,
  triggerReason,
  proLicenseKey,
  licenseEnforcementActive = false,
  verifiedLicense = null,
  onActivateLicenseKey,
  onRemoveLicenseKey,
  playBillingMode = false,
  playLocalizedPrice,
  onPurchaseWithPlay,
  onRestorePlayPurchase,
}: ProUpgradeModalProps) {
  const titleId = useId();
  const keyInputId = useId();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const [draftKey, setDraftKey] = useState('');
  const [verifyingKey, setVerifyingKey] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [keySuccess, setKeySuccess] = useState<string | null>(null);
  const [playBusy, setPlayBusy] = useState(false);
  const [playError, setPlayError] = useState<string | null>(null);
  const [playStatus, setPlayStatus] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setKeyError(null);
      setKeySuccess(null);
      setPlayError(null);
      setPlayStatus(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus();
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const priceLabel = playLocalizedPrice || formatProPrice(currency);
  const safeCheckoutUrl = playBillingMode ? undefined : sanitizeCheckoutUrl(checkoutUrl);

  async function handlePlayPurchaseClick() {
    if (!onPurchaseWithPlay) return;
    setPlayError(null);
    setPlayStatus(null);
    setPlayBusy(true);
    try {
      const res = await onPurchaseWithPlay();
      if (res.ok) {
        setPlayStatus('Barya Pro unlocked via Google Play.');
      } else if (!res.cancelled) {
        setPlayError(res.error ?? 'Could not complete Google Play purchase.');
      }
    } finally {
      setPlayBusy(false);
    }
  }

  async function handlePlayRestoreClick() {
    if (!onRestorePlayPurchase) return;
    setPlayError(null);
    setPlayStatus(null);
    setPlayBusy(true);
    try {
      const res = await onRestorePlayPurchase();
      if (res.ok) {
        setPlayStatus('Restored your Barya Pro purchase from Google Play.');
      } else {
        setPlayError(res.error ?? 'No previous Google Play purchase was found.');
      }
    } finally {
      setPlayBusy(false);
    }
  }

  async function handleLicenseSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onActivateLicenseKey) return;
    setKeyError(null);
    setKeySuccess(null);
    setVerifyingKey(true);
    try {
      const result = await onActivateLicenseKey(draftKey);
      if (!result.ok) {
        setKeyError(result.error ?? 'Could not verify this license key.');
      } else {
        setDraftKey('');
        setKeySuccess('Signed Barya Pro license verified and activated on this device.');
      }
    } finally {
      setVerifyingKey(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close Barya Pro dialog"
        onClick={onClose}
        className="fixed inset-0 border-0 p-0"
        style={{ backgroundColor: 'var(--bg-overlay)' }}
      />

      <div
        className="relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-[var(--radius-lg)] border"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-sheet)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-start justify-between gap-4 border-b px-5 py-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-display text-2xl font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              Barya Pro
            </h2>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              One-time lifetime unlock. Keep every core feature free forever.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close Barya Pro modal"
            className="barya-btn-secondary inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center"
          >
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col gap-5 overflow-y-auto p-5">
          {triggerReason ? (
            <p
              className="rounded-[var(--radius-md)] border px-4 py-3 text-sm"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {triggerReason}
            </p>
          ) : null}

          {/* Honest price block */}
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <span
                className="font-money text-4xl font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                {priceLabel}
              </span>
              <span className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                one-time payment
              </span>
            </div>
            {isPro ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--accent-jade-soft)',
                  color: 'var(--accent-jade-text)',
                }}
              >
                <Check size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Pro Active on this device</span>
              </span>
            ) : null}
          </div>

          {/* Real Pro unlocks list */}
          <div>
            <p className="mb-3 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Included with Barya Pro:
            </p>
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {PRO_UNLOCKS.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-sm leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Check
                    size={18}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    className="mt-0.5 shrink-0"
                    style={{ color: 'var(--accent-jade-text)' }}
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Checkout CTA: Native Google Play Billing on Android, HTTPS link on Web */}
          {playBillingMode ? (
            <div className="space-y-2.5">
              {!isPro ? (
                <button
                  type="button"
                  disabled={playBusy}
                  onClick={() => void handlePlayPurchaseClick()}
                  className="barya-btn-primary inline-flex w-full items-center justify-center gap-2 px-5 text-base"
                >
                  <Lock size={17} strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {playBusy
                      ? 'Opening Google Play...'
                      : `Unlock Barya Pro (${priceLabel})`}
                  </span>
                </button>
              ) : null}

              <button
                type="button"
                disabled={playBusy}
                onClick={() => void handlePlayRestoreClick()}
                className="barya-btn-secondary inline-flex w-full items-center justify-center px-4 text-sm"
              >
                Restore Google Play Purchase
              </button>

              {playError ? (
                <p
                  role="alert"
                  className="rounded-[var(--radius-sm)] bg-[var(--accent-danger-soft)] px-3 py-2 text-xs text-[var(--accent-danger-text)]"
                >
                  {playError}
                </p>
              ) : null}
              {playStatus ? (
                <p
                  role="status"
                  className="rounded-[var(--radius-sm)] bg-[var(--accent-jade-soft)] px-3 py-2 text-xs text-[var(--accent-jade-text)]"
                >
                  {playStatus}
                </p>
              ) : null}
            </div>
          ) : safeCheckoutUrl ? (
            <a
              href={safeCheckoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="barya-btn-primary inline-flex w-full items-center justify-center gap-2 px-5 text-base no-underline"
            >
              <Lock size={17} strokeWidth={1.75} aria-hidden="true" />
              <span>Unlock Barya Pro ({priceLabel})</span>
            </a>
          ) : (
            <p
              className="text-sm leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              Online checkout will open once payment is connected by the app owner. You can try
              every Pro feature locally below right now.
            </p>
          )}

          {/* Signed Ed25519 License Key Activation */}
          {onActivateLicenseKey ? (
            <div
              className="space-y-3 border-t pt-4"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <KeyRound size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span>Activate Barya Pro License Key</span>
                </p>
                {licenseEnforcementActive ? (
                  <span
                    className="rounded-full px-2.5 py-0.5 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    Ed25519 offline check
                  </span>
                ) : null}
              </div>

              {verifiedLicense && proLicenseKey ? (
                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border p-3"
                  style={{
                    backgroundColor: 'var(--accent-jade-soft)',
                    borderColor: 'var(--accent-jade)',
                  }}
                >
                  <div className="min-w-0 text-xs" style={{ color: 'var(--accent-jade-text)' }}>
                    <p className="font-semibold">Verified signed license active</p>
                    <p className="font-money mt-0.5 truncate">
                      {maskLicenseKey(proLicenseKey)} ({verifiedLicense.orderId})
                    </p>
                  </div>
                  {onRemoveLicenseKey ? (
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveLicenseKey();
                        setKeySuccess(null);
                      }}
                      className="barya-btn-secondary px-3 text-xs"
                    >
                      Remove key
                    </button>
                  ) : null}
                </div>
              ) : (
                <form onSubmit={(e) => void handleLicenseSubmit(e)} className="space-y-2.5">
                  <label htmlFor={keyInputId} className="sr-only">
                    Barya Pro signed license key
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id={keyInputId}
                      type="text"
                      maxLength={1024}
                      value={draftKey}
                      onChange={(e) => {
                        setDraftKey(e.target.value);
                        if (keyError) setKeyError(null);
                      }}
                      placeholder="BARYA-PRO-1...."
                      autoComplete="off"
                      spellCheck={false}
                      className="font-money min-h-11 flex-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--text-primary)]"
                    />
                    <button
                      type="submit"
                      disabled={verifyingKey || !draftKey.trim()}
                      className="barya-btn-secondary shrink-0 px-4 text-sm"
                    >
                      {verifyingKey ? 'Verifying...' : 'Verify and Activate'}
                    </button>
                  </div>
                  {keyError ? (
                    <p
                      role="alert"
                      className="rounded-[var(--radius-sm)] bg-[var(--accent-danger-soft)] px-3 py-2 text-xs text-[var(--accent-danger-text)]"
                    >
                      {keyError}
                    </p>
                  ) : null}
                  {keySuccess ? (
                    <p
                      role="status"
                      className="rounded-[var(--radius-sm)] bg-[var(--accent-jade-soft)] px-3 py-2 text-xs text-[var(--accent-jade-text)]"
                    >
                      {keySuccess}
                    </p>
                  ) : null}
                </form>
              )}
            </div>
          ) : null}

          {/* Local Pro preview toggle for transparent testing */}
          {allowLocalProPreview ? (
            <div
              className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Preview Pro Unlock (Local)
                </p>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Test Free and Pro tiers directly on this device.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isPro}
                onClick={() => onToggleProPreview(!isPro)}
                className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border px-4 text-sm font-semibold transition-colors"
                style={
                  isPro
                    ? {
                        backgroundColor: 'var(--accent-jade-soft)',
                        borderColor: 'var(--accent-jade)',
                        color: 'var(--accent-jade-text)',
                      }
                    : {
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }
                }
              >
                <span>{isPro ? 'Pro preview: On' : 'Pro preview: Off'}</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
