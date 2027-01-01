import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AppRoute,
  AppTab,
  ParsedEntry,
  ResolvedTheme,
  ThemeMode,
} from '@/types/ledger';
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

  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? parseHashRoute(window.location.hash) : { view: 'landing' },
  );
  const [systemDark, setSystemDark] = useState<boolean>(getSystemPrefersDark);
  const [shareOpen, setShareOpen] = useState(false);
  const [upgradeModal, setUpgradeModal] = useState<{ open: boolean; reason?: string }>({
    open: false,
  });

  const checkoutUrl = sanitizeCheckoutUrl(
    import.meta.env.VITE_CHECKOUT_URL as string | undefined,
  );
  const allowLocalProPreview =
    !checkoutUrl ||
    String(import.meta.env.VITE_ALLOW_LOCAL_PRO_PREVIEW ?? '').trim().toLowerCase() ===
      'true';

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

  const walletSummaries = useMemo(() => calculateWalletBalances(state), [state]);
  const safeToSpend = useMemo(() => calculateSafeToSpend(state), [state]);
  const runway = useMemo(() => calculateCashflowRunway(state), [state]);
  const habitChips = useMemo(() => deriveHabitChips(state, 5), [state]);
  const vibeSummary = useMemo(() => deriveVibeSummary(state), [state]);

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
          currency={state.settings.currency}
          onCurrencyChange={handleCurrencyChange}
          theme={resolvedTheme}
          onToggleTheme={handleToggleTheme}
          isPro={state.settings.isPro}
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
          currency={state.settings.currency}
          onCurrencyChange={handleCurrencyChange}
          isPro={state.settings.isPro}
          onOpenUpgrade={handleOpenUpgrade}
          onOpenShareCard={() => setShareOpen(true)}
          openUtangCount={openUtangCount}
          unpaidBillsCount={unpaidBillsCount}
        >
          {route.tab === 'today' && (
            <TodayView
              state={state}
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
              state={state}
              walletSummaries={walletSummaries}
              onAddWallet={store.addWallet}
              onArchiveWallet={store.archiveWallet}
              onTransfer={store.transferBetweenWallets}
              onUpdateTransaction={store.updateTransaction}
              onDeleteTransaction={store.deleteTransaction}
              onRequestUpgrade={handleOpenUpgrade}
            />
          )}

          {route.tab === 'utang' && (
            <UtangView
              state={state}
              onAddUtang={store.addUtang}
              onSettleUtang={store.settleUtang}
              onDeleteUtang={store.deleteUtang}
            />
          )}

          {route.tab === 'bills' && (
            <BillsView
              state={state}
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
              state={state}
              allowLocalProPreview={allowLocalProPreview}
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
        currency={state.settings.currency}
        isPro={state.settings.isPro}
        privacyShieldDefault={state.settings.privacyShieldDefault}
        userName={state.settings.userName}
        onRequestUpgrade={(reason) => {
          setShareOpen(false);
          handleOpenUpgrade(reason);
        }}
      />

      <ProUpgradeModal
        open={upgradeModal.open}
        onClose={() => setUpgradeModal({ open: false })}
        currency={state.settings.currency}
        isPro={state.settings.isPro}
        onToggleProPreview={store.setProUnlocked}
        checkoutUrl={checkoutUrl}
        triggerReason={upgradeModal.reason}
      />

      <UndoToast
        snapshot={store.undoSnapshot}
        onUndo={store.undoLastAction}
        onDismiss={store.dismissUndo}
      />
    </>
  );
}
