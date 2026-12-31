import { useEffect, useState } from 'react';
import { Undo2, X } from 'lucide-react';
import type { UndoSnapshot } from '@/types/ledger';

export interface UndoToastProps {
  snapshot: UndoSnapshot | null;
  onUndo: () => void;
  onDismiss: () => void;
}

const AUTO_DISMISS_MS = 7000;

export function UndoToast({ snapshot, onUndo, onDismiss }: UndoToastProps) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!snapshot || paused) {
      return;
    }

    const timer = window.setTimeout(() => {
      onDismiss();
    }, AUTO_DISMISS_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [snapshot, paused, onDismiss]);

  if (!snapshot) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="fixed bottom-20 left-4 right-4 z-50 flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-[var(--text-primary)] shadow-[var(--shadow-sheet)] lg:bottom-6 lg:left-auto lg:right-6 lg:w-full lg:max-w-md"
    >
      <p className="min-w-0 flex-1 text-sm font-medium text-[var(--text-primary)]">
        {snapshot.message}
      </p>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onUndo}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-sm)] px-3 text-sm font-semibold text-[var(--accent-clay-text)] transition-colors hover:bg-[var(--bg-subtle)]"
        >
          <Undo2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Undo</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
