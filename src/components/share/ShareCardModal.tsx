import { useEffect, useId, useRef, useState } from 'react';
import { Check, Download, Eye, EyeOff, Lock, X } from 'lucide-react';
import {
  PRO_SHARE_CARD_THEMES,
  type ShareCardModalProps,
  type ShareCardTheme,
} from '@/types/ledger';
import { renderVibeCardToCanvas } from './renderVibeCard';

interface ThemeOption {
  id: ShareCardTheme;
  label: string;
  paperHex: string;
  accentHex: string;
  isProTheme: boolean;
}

const THEME_OPTIONS: readonly ThemeOption[] = [
  {
    id: 'terracotta_paper',
    label: 'Terracotta Paper',
    paperHex: '#FAF7F2',
    accentHex: '#C2410C',
    isProTheme: false,
  },
  {
    id: 'warm_ink',
    label: 'Warm Ink',
    paperHex: '#161412',
    accentHex: '#F97316',
    isProTheme: false,
  },
  {
    id: 'bamboo_jade',
    label: 'Bamboo Jade',
    paperHex: '#F2F7F4',
    accentHex: '#0F766E',
    isProTheme: true,
  },
  {
    id: 'brass_ledger',
    label: 'Brass Ledger',
    paperHex: '#FBF6EA',
    accentHex: '#B45309',
    isProTheme: true,
  },
];

export function ShareCardModal({
  open,
  onClose,
  summary,
  currency,
  isPro,
  privacyShieldDefault,
  userName,
  onRequestUpgrade,
}: ShareCardModalProps) {
  const titleId = useId();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const [selectedTheme, setSelectedTheme] = useState<ShareCardTheme>('terracotta_paper');
  const [privacyShield, setPrivacyShield] = useState<boolean>(privacyShieldDefault);
  const [downloadStatus, setDownloadStatus] = useState<string>('');

  const activeTheme: ShareCardTheme =
    !isPro && PRO_SHARE_CARD_THEMES.includes(selectedTheme)
      ? 'terracotta_paper'
      : selectedTheme;

  // Reset Privacy Shield to user default when opening modal
  useEffect(() => {
    if (open) {
      setPrivacyShield(privacyShieldDefault);
      setDownloadStatus('');
    }
  }, [open, privacyShieldDefault]);

  // Escape key, body scroll lock, and focus restoration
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

  // Draw live 1080x1920 preview onto canvas
  useEffect(() => {
    if (!open) {
      return undefined;
    }

    let cancelled = false;
    const draw = () => {
      if (cancelled || !canvasRef.current) {
        return;
      }
      renderVibeCardToCanvas(canvasRef.current, {
        summary,
        currency,
        theme: activeTheme,
        privacyShield,
        userName,
      });
    };

    draw();

    if (typeof document !== 'undefined' && 'fonts' in document) {
      void document.fonts.ready.then(() => {
        draw();
      });
    }

    return () => {
      cancelled = true;
    };
  }, [open, summary, currency, activeTheme, privacyShield, userName]);

  if (!open) {
    return null;
  }

  const handleSelectTheme = (option: ThemeOption) => {
    if (option.isProTheme && !isPro) {
      onRequestUpgrade('Unlock Bamboo Jade and Brass Ledger story themes with Barya Pro.');
      return;
    }
    setSelectedTheme(option.id);
    setDownloadStatus('');
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    renderVibeCardToCanvas(canvas, {
      summary,
      currency,
      theme: activeTheme,
      privacyShield,
      userName,
    });

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'barya-vibe-card.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setDownloadStatus('Saved barya-vibe-card.png (1080 by 1920).');
  };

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
        aria-label="Close share card dialog"
        onClick={onClose}
        className="fixed inset-0 border-0 p-0"
        style={{ backgroundColor: 'var(--bg-overlay)' }}
      />

      <div
        className="relative z-10 flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-[var(--radius-lg)] border"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-sheet)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-4 border-b px-5 py-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-display text-xl font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              Share Money Vibe Card
            </h2>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Vertical 9:16 PNG generated locally on your device.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close share card studio"
            className="barya-btn-secondary inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center"
          >
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 gap-6 overflow-y-auto p-5 md:grid-cols-[16rem_minmax(0,1fr)] md:items-start">
          {/* Live scaled 9:16 canvas preview */}
          <div className="mx-auto w-full max-w-64">
            <div
              className="aspect-[9/16] w-full overflow-hidden rounded-[var(--radius-md)] border"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-subtle)',
              }}
            >
              <canvas
                ref={canvasRef}
                width={1080}
                height={1920}
                aria-label="Preview of your Barya 9:16 monthly money vibe card"
                className="block h-full w-full"
              />
            </div>
          </div>

          {/* Controls */}
          <div className="flex min-w-0 flex-col gap-5">
            {/* Privacy Shield Toggle */}
            <div
              className="border-b pb-5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p
                    className="text-base font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Privacy Shield
                  </p>
                  <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                    Hides exact peso and balance totals on the downloaded image.
                  </p>
                </div>
                <button
                  type="button"
                  aria-pressed={privacyShield}
                  onClick={() => {
                    setPrivacyShield((prev) => !prev);
                    setDownloadStatus('');
                  }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border px-4 text-sm font-semibold transition-colors"
                  style={
                    privacyShield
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
                  {privacyShield ? (
                    <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Eye size={18} strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{privacyShield ? 'Privacy Shield: On' : 'Privacy Shield: Off'}</span>
                </button>
              </div>
            </div>

            {/* Theme Selector */}
            <div
              className="border-b pb-5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <p
                className="mb-3 text-base font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                Paper theme
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {THEME_OPTIONS.map((option) => {
                  const isSelected = activeTheme === option.id;
                  const isLocked = option.isProTheme && !isPro;

                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectTheme(option)}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-[var(--radius-md)] border px-3 py-2 text-left transition-colors hover:bg-[var(--bg-subtle)] focus-visible:bg-[var(--bg-subtle)]"
                      style={{
                        backgroundColor: isSelected
                          ? 'var(--accent-clay-soft)'
                          : 'var(--bg-surface)',
                        borderColor: isSelected
                          ? 'var(--accent-clay)'
                          : 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="inline-flex h-6 w-8 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          <span
                            className="h-full w-1/2"
                            style={{ backgroundColor: option.paperHex }}
                          />
                          <span
                            className="h-full w-1/2"
                            style={{ backgroundColor: option.accentHex }}
                          />
                        </span>
                        <span className="truncate text-sm font-medium">{option.label}</span>
                      </span>

                      {isLocked ? (
                        <span
                          className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold"
                          style={{ color: 'var(--accent-brass-text)' }}
                        >
                          <Lock size={14} strokeWidth={1.75} aria-hidden="true" />
                          <span>Pro</span>
                        </span>
                      ) : isSelected ? (
                        <Check
                          size={16}
                          strokeWidth={1.75}
                          aria-hidden="true"
                          style={{ color: 'var(--accent-clay-text)' }}
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Download action */}
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={handleDownloadPng}
                className="barya-btn-primary inline-flex w-full items-center justify-center gap-2 px-5 text-base"
              >
                <Download size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>Download Story PNG</span>
              </button>
              <p
                role="status"
                aria-live="polite"
                className="min-h-5 text-sm"
                style={{ color: 'var(--accent-jade-text)' }}
              >
                {downloadStatus}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
