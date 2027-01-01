import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import type { ResolvedTheme } from '@/types/ledger';

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isNativeAndroidApp(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

/**
 * Returns true when running inside the Google Play Android build (or when explicitly
 * built with VITE_DISTRIBUTION_CHANNEL=play). Used to enforce Google Play Billing policy.
 */
export function isPlayStoreDistribution(
  channelEnv: string | undefined = import.meta.env.VITE_DISTRIBUTION_CHANNEL as
    | string
    | undefined,
): boolean {
  if (isNativeAndroidApp()) {
    return true;
  }
  return String(channelEnv ?? '').trim().toLowerCase() === 'play';
}

export async function syncNativeStatusBar(theme: ResolvedTheme): Promise<void> {
  if (!isNativePlatform()) {
    return;
  }
  try {
    await StatusBar.setStyle({
      style: theme === 'dark' ? Style.Dark : Style.Light,
    });
    await StatusBar.setBackgroundColor({
      color: theme === 'dark' ? '#161412' : '#FAF7F2',
    });
  } catch {
    // Ignore on platforms or Android versions where status bar styling is managed by the OS
  }
}

export async function hideNativeSplash(): Promise<void> {
  if (!isNativePlatform()) {
    return;
  }
  try {
    await SplashScreen.hide();
  } catch {
    // Ignore if splash screen already auto-hid
  }
}
