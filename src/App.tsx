import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AppRoute,
  AppTab,
  LedgerState,
  NewWalletInput,
  ParsedEntry,
  ResolvedTheme,
  ThemeMode,
  VerifiedProLicense,
} from '@/types/ledger';
import { FREE_WALLET_LIMIT } from '@/types/ledger';
import { useLedgerStore } from '@/store/useLedgerStore';
import { parseNaturalInput } from '@/engine/nlpParser';
import {
  calculateCashflowRunway,
  calculateSafeToSpend,
  calculateWalletBalances,
  deriveHabitChips,
  deriveVibeSummary,
} from '@/engine/calculations';
import { getMonthKey } from '@/engine/money';
import { sanitizeCheckoutUrl } from '@/engine/security';
import {
  evaluateProAccess,
  sanitizeLicenseApiUrl,
  sanitizePublicKeyB64,
  verifyProLicenseKey,
  verifyProLicenseOnline,
} from '@/engine/license';
import {
  hideNativeSplash,
  isNativeAndroidApp,
  isPlayStoreDistribution,
  syncNativeStatusBar,
} from '@/engine/nativePlatform';
import {
  purchasePlayPro,
  queryPlayBillingStatus,
  restorePlayProPurchase,
  subscribePlayPurchaseUpdates,
} from '@/engine/playBilling';
import { LandingPage } from '@/components/landing/LandingPage';
import { AppShell } from '@/components/layout/AppShell';
import { ProUpgradeModal } from '@/components/layout/ProUpgradeModal';
import { ShareCardModal } from '@/components/share/ShareCardModal';
import { TodayView } from '@/components/app/TodayView';
import { WalletsView } from '@/components/app/WalletsView';
import { UtangView } from '@/components/app/UtangView';
import { BillsView } from '@/components/app/BillsView';
import { SettingsView } from '@/components/app/SettingsView';
import { UndoToast } from '@/components/app/UndoToast';

const VALID_TABS: readonly AppTab[] = [
  'today',
  'wallets',
  'utang',
  'bills',
  'settings',
];

function parseHashRoute(rawHash: string): AppRoute {
  const normalized = rawHash.replace(/^#/, '').replace(/\/+$/, '');
  if (!normalized || normalized === '/') {
    return { view: 'landing' };
  }
  if (normalized === '/app') {
    return { view: 'app', tab: 'today' };
  }
  if (normalized.startsWith('/app/')) {
    const candidate = normalized.slice('/app/'.length) as AppTab;
    if (VALID_TABS.includes(candidate)) {
      return { view: 'app', tab: candidate };
    }
    return { view: 'app', tab: 'today' };
  }
  return { view: 'landing' };
}

function routeToHash(route: AppRoute): string {
  if (route.view === 'landing') {
    return '#/';
  }
  return `#/app/${route.tab}`;
}

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function resolveTheme(mode: ThemeMode, systemDark: boolean): ResolvedTheme {
  if (mode === 'system') {
    return systemDark ? 'dark' : 'light';
  }
  return mode;
}

export default function App() {
  const store = useLedgerStore();
  const { state } = store;

  const [route, setRoute] = useState<AppRoute>(() => {
    if (typeof window === 'undefined') {
      return { view: 'landing' };
    }
    const parsed = parseHashRoute(window.location.hash);
    // Open native Android app straight into Safe to Spend Today instead of web landing
    if (isNativeAndroidApp() && parsed.view === 'landing') {
      return { view: 'app', tab: 'today' };
    }
    return parsed;
  });
  const [systemDark, setSystemDark] = useState<boolean>(getSystemPrefersDark);
  const [shareOpen, setShareOpen] = useState(false);
  const [upgradeModal, setUpgradeModal] = useState<{ open: boolean; reason?: string }>({
    open: false,
  });

  const playDistribution = isPlayStoreDistribution();
  // Never expose external checkout links inside Google Play builds (Play Payments Policy)
  const checkoutUrl = playDistribution
    ? undefined
    : sanitizeCheckoutUrl(import.meta.env.VITE_CHECKOUT_URL as string | undefined);
  const licensePublicKey = sanitizePublicKeyB64(
    import.meta.env.VITE_LICENSE_PUBLIC_KEY_B64 as string | undefined,
  );
  const licenseApiUrl = sanitizeLicenseApiUrl(
    import.meta.env.VITE_LICENSE_API_URL as string | undefined,
  );
  const licenseEnforcementActive = Boolean(licensePublicKey);

  const allowLocalProPreview =
    (!checkoutUrl && !licenseEnforcementActive && !playDistribution) ||
    String(import.meta.env.VITE_ALLOW_LOCAL_PRO_PREVIEW ?? '').trim().toLowerCase() ===
      'true';

  // Fail closed when Ed25519 or Google Play Billing enforcement is active
  const [verifiedLicense, setVerifiedLicense] = useState<VerifiedProLicense | null>(null);
  const [enforcedProActive, setEnforcedProActive] = useState<boolean>(false);
  const [playOwnedPro, setPlayOwnedPro] = useState<boolean>(false);
  const [playLocalizedPrice, setPlayLocalizedPrice] = useState<string | undefined>(
    undefined,
  );

  const { setProUnlocked, setProLicenseKey } = store;

  useEffect(() => {
    void hideNativeSplash();
  }, []);

  useEffect(() => {
    if (!playDistribution) {
      return undefined;
    }
    let cancelled = false;
    void queryPlayBillingStatus().then((status) => {
      if (cancelled) return;
      if (status.localizedPrice) {
        setPlayLocalizedPrice(status.localizedPrice);
      }
      if (status.owned) {
        setPlayOwnedPro(true);
      }
    });

    let cleanup: (() => void) | undefined;
    void subscribePlayPurchaseUpdates(() => {
      if (!cancelled) {
        setPlayOwnedPro(true);
      }
    }).then((unsubscribe) => {
      if (cancelled) {
        unsubscribe();
      } else {
        cleanup = unsubscribe;
      }
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [playDistribution]);

  const handlePurchaseWithPlay = useCallback(async () => {
    const result = await purchasePlayPro();
    if (result.ok) {
      setPlayOwnedPro(true);
    }
    return result;
  }, []);

  const handleRestorePlayPurchase = useCallback(async () => {
    const result = await restorePlayProPurchase();
    if (result.ok) {
      setPlayOwnedPro(true);
    }
    return result;
  }, []);

  useEffect(() => {
    let cancelled = false;
    void evaluateProAccess({
      storedIsPro: state.settings.isPro,
      storedLicenseKey: state.settings.proLicenseKey,
      publicKeyB64: licensePublicKey,
    }).then((result) => {
      if (cancelled) return;
      setEnforcedProActive(result.isPro);
      setVerifiedLicense(result.verifiedLicense);
      // Automatically neutralize spoofed localStorage `isPro: true` when enforcement is active
      if (result.enforcementActive && !result.isPro && state.settings.isPro) {
        setProUnlocked(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    state.settings.isPro,
    state.settings.proLicenseKey,
    licensePublicKey,
    setProUnlocked,
  ]);

  const effectiveIsPro = playDistribution
    ? playOwnedPro || (licenseEnforcementActive && enforcedProActive)
    : licenseEnforcementActive
      ? enforcedProActive
      : state.settings.isPro;

  const effectiveState = useMemo<LedgerState>(
    () =>
      state.settings.isPro === effectiveIsPro
        ? state
        : {
            ...state,
            settings: {
              ...state.settings,
              isPro: effectiveIsPro,
            },
          },
    [state, effectiveIsPro],
  );

  const handleActivateLicenseKey = useCallback(
    async (rawKey: string): Promise<{ ok: boolean; error?: string }> => {
      const trimmed = rawKey.trim();
      if (!trimmed) {
        return { ok: false, error: 'Paste your Barya Pro license key to activate.' };
      }

      if (licensePublicKey) {
        const offline = await verifyProLicenseKey(trimmed, licensePublicKey);
        if (!offline.ok) {
          return { ok: false, error: offline.error };
        }
        setProLicenseKey(trimmed);
        setVerifiedLicense(offline.license);
        setEnforcedProActive(true);
        return { ok: true };
      }

      if (licenseApiUrl) {
        const online = await verifyProLicenseOnline(trimmed, licenseApiUrl);
        if (!online.ok) {
          return { ok: false, error: online.error };
        }
        setProLicenseKey(trimmed);
        setVerifiedLicense(online.license);
        setEnforcedProActive(true);
        return { ok: true };
      }

      return {
        ok: false,
        error:
          'License verification key is not configured on this build yet. Add VITE_LICENSE_PUBLIC_KEY_B64 from worker/scripts/generate-keypair.mjs.',
      };
    },
    [licensePublicKey, licenseApiUrl, setProLicenseKey],
  );

  const handleRemoveLicenseKey = useCallback(() => {
    setProLicenseKey(undefined);
    setVerifiedLicense(null);
    setEnforcedProActive(false);
  }, [setProLicenseKey]);

  const handleAddWalletGuarded = useCallback(
    (input: NewWalletInput) => {
      const activeCount = effectiveState.wallets.filter((w) => !w.archived).length;
      if (!effectiveIsPro && activeCount >= FREE_WALLET_LIMIT) {
        return {
          ok: false,
          requiresPro: true,
          error: `Free accounts support up to ${FREE_WALLET_LIMIT} active wallets. Unlock Barya Pro for unlimited wallets.`,
        };
      }
      return store.addWallet(input);
    },
    [effectiveState.wallets, effectiveIsPro, store],
  );

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemDark(event.matches);
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  const resolvedTheme = resolveTheme(state.settings.theme, systemDark);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolvedTheme === 'dark' ? '#161412' : '#C2410C');
    }
    void syncNativeStatusBar(resolvedTheme);
  }, [resolvedTheme]);

  const navigateTo = useCallback((next: AppRoute) => {
    const targetHash = routeToHash(next);
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    } else {
      setRoute(next);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleOpenApp = useCallback(
    (initialTab: AppTab = 'today') => {
      navigateTo({ view: 'app', tab: initialTab });
    },
    [navigateTo],
  );

  const handleGoLanding = useCallback(() => {
    navigateTo({ view: 'landing' });
  }, [navigateTo]);

  const handleToggleTheme = useCallback(() => {
    store.updateSettings({
      theme: resolvedTheme === 'dark' ? 'light' : 'dark',
    });
  }, [store, resolvedTheme]);

  const handleCurrencyChange = useCallback(
    (currency: 'PHP' | 'USD') => {
      store.updateSettings({ currency });
    },
    [store],
  );

  const handleOpenUpgrade = useCallback((reason?: string) => {
    setUpgradeModal({ open: true, reason });
  }, []);

  const activeWallets = useMemo(
    () => state.wallets.filter((w) => !w.archived),
    [state.wallets],
  );

  const parseHeroEntry = useCallback(
    (input: string): ParsedEntry => parseNaturalInput(input, activeWallets),
    [activeWallets],
  );

  const handleCommitHeroEntry = useCallback(
    (entry: ParsedEntry) => {
      store.addFromParsed(entry);
      navigateTo({ view: 'app', tab: 'today' });
    },
    [store, navigateTo],
  );

  const walletSummaries = useMemo(
    () => calculateWalletBalances(effectiveState),
    [effectiveState],
  );
  const safeToSpend = useMemo(
    () => calculateSafeToSpend(effectiveState),
    [effectiveState],
  );
  const runway = useMemo(
    () => calculateCashflowRunway(effectiveState),
    [effectiveState],
  );
  const habitChips = useMemo(
    () => deriveHabitChips(effectiveState, 5),
    [effectiveState],
  );
  const vibeSummary = useMemo(
    () => deriveVibeSummary(effectiveState),
    [effectiveState],
  );

  const openUtangCount = useMemo(
    () => state.utangs.filter((u) => u.status === 'open').length,
    [state.utangs],
  );

  const unpaidBillsCount = useMemo(() => {
    const currentMonth = getMonthKey(new Date());
    return state.bills.filter((b) => b.active && b.lastPaidMonth !== currentMonth).length;
  }, [state.bills]);

  return (
    <>
      {route.view === 'landing' ? (
        <LandingPage
          onOpenApp={handleOpenApp}
          onCommitHeroEntry={handleCommitHeroEntry}
          currency={effectiveState.settings.currency}
          onCurrencyChange={handleCurrencyChange}
          theme={resolvedTheme}
          onToggleTheme={handleToggleTheme}
          isPro={effectiveIsPro}
          onToggleProPreview={store.setProUnlocked}
          allowLocalProPreview={allowLocalProPreview}
          checkoutUrl={checkoutUrl}
          sampleWallets={activeWallets}
          parseEntry={parseHeroEntry}
        />
      ) : (
        <AppShell
          activeTab={route.tab}
          onSelectTab={(tab) => navigateTo({ view: 'app', tab })}
          onGoLanding={handleGoLanding}
          theme={resolvedTheme}
          onToggleTheme={handleToggleTheme}
          currency={effectiveState.settings.currency}
          onCurrencyChange={handleCurrencyChange}
          isPro={effectiveIsPro}
          onOpenUpgrade={handleOpenUpgrade}
          onOpenShareCard={() => setShareOpen(true)}
          openUtangCount={openUtangCount}
          unpaidBillsCount={unpaidBillsCount}
        >
          {route.tab === 'today' && (
            <TodayView
              state={effectiveState}
              breakdown={safeToSpend}
              vibe={vibeSummary}
              habitChips={habitChips}
              onCommitEntry={store.addFromParsed}
              onUpdateTransaction={store.updateTransaction}
              onDeleteTransaction={store.deleteTransaction}
              onOpenShareCard={() => setShareOpen(true)}
              onNavigateTab={(tab) => navigateTo({ view: 'app', tab })}
            />
          )}

          {route.tab === 'wallets' && (
            <WalletsView
              state={effectiveState}
              walletSummaries={walletSummaries}
              onAddWallet={handleAddWalletGuarded}
              onArchiveWallet={store.archiveWallet}
              onTransfer={store.transferBetweenWallets}
              onUpdateTransaction={store.updateTransaction}
              onDeleteTransaction={store.deleteTransaction}
              onRequestUpgrade={handleOpenUpgrade}
            />
          )}

          {route.tab === 'utang' && (
            <UtangView
              state={effectiveState}
              onAddUtang={store.addUtang}
              onSettleUtang={store.settleUtang}
              onDeleteUtang={store.deleteUtang}
            />
          )}

          {route.tab === 'bills' && (
            <BillsView
              state={effectiveState}
              runway={runway}
              onAddBill={store.addBill}
              onMarkBillPaid={store.markBillPaid}
              onToggleBillActive={store.toggleBillActive}
              onDeleteBill={store.deleteBill}
              onRequestUpgrade={handleOpenUpgrade}
            />
          )}

          {route.tab === 'settings' && (
            <SettingsView
              state={effectiveState}
              allowLocalProPreview={allowLocalProPreview}
              licenseEnforcementActive={licenseEnforcementActive}
              verifiedLicense={verifiedLicense}
              playBillingMode={playDistribution}
              onRestorePlayPurchase={handleRestorePlayPurchase}
              onActivateLicenseKey={handleActivateLicenseKey}
              onRemoveLicenseKey={handleRemoveLicenseKey}
              onUpdateSettings={store.updateSettings}
              onSetProUnlocked={store.setProUnlocked}
              onLoadSampleMonth={store.loadSampleMonth}
              onStartFresh={store.startFresh}
              onImportLedger={store.importLedger}
              onOpenUpgrade={handleOpenUpgrade}
            />
          )}
        </AppShell>
      )}

      <ShareCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        summary={vibeSummary}
        currency={effectiveState.settings.currency}
        isPro={effectiveIsPro}
        privacyShieldDefault={effectiveState.settings.privacyShieldDefault}
        userName={effectiveState.settings.userName}
        onRequestUpgrade={(reason) => {
          setShareOpen(false);
          handleOpenUpgrade(reason);
        }}
      />

      <ProUpgradeModal
        open={upgradeModal.open}
        onClose={() => setUpgradeModal({ open: false })}
        currency={effectiveState.settings.currency}
        isPro={effectiveIsPro}
        onToggleProPreview={store.setProUnlocked}
        allowLocalProPreview={allowLocalProPreview}
        checkoutUrl={checkoutUrl}
        triggerReason={upgradeModal.reason}
        proLicenseKey={effectiveState.settings.proLicenseKey}
        licenseEnforcementActive={licenseEnforcementActive}
        verifiedLicense={verifiedLicense}
        onActivateLicenseKey={handleActivateLicenseKey}
        onRemoveLicenseKey={handleRemoveLicenseKey}
        playBillingMode={playDistribution}
        playLocalizedPrice={playLocalizedPrice}
        onPurchaseWithPlay={handlePurchaseWithPlay}
        onRestorePlayPurchase={handleRestorePlayPurchase}
      />

      <UndoToast
        snapshot={store.undoSnapshot}
        onUndo={store.undoLastAction}
        onDismiss={store.dismissUndo}
      />
    </>
  );
}
