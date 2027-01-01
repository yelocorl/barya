import {
  NativePurchases,
  PURCHASE_TYPE,
  type Transaction,
} from '@capgo/native-purchases';
import { isNativeAndroidApp } from '@/engine/nativePlatform';

export const DEFAULT_PLAY_PRO_PRODUCT_ID = 'barya_pro_lifetime';

export function getPlayProProductId(
  envSku: string | undefined = import.meta.env.VITE_PLAY_PRO_SKU as
    | string
    | undefined,
): string {
  const clean = typeof envSku === 'string' ? envSku.trim() : '';
  return /^[a-z0-9._-]{3,80}$/.test(clean) ? clean : DEFAULT_PLAY_PRO_PRODUCT_ID;
}

export interface PlayBillingStatus {
  supported: boolean;
  owned: boolean;
  localizedPrice?: string;
  orderId?: string;
}

export type PlayPurchaseResult =
  | { ok: true; orderId?: string }
  | { ok: false; cancelled?: boolean; pending?: boolean; error: string };

function isPurchasedAndroidTransaction(
  tx: Transaction,
  productId: string,
): boolean {
  if (tx.productIdentifier !== productId) {
    return false;
  }
  // On Android, purchaseState === "1" indicates PURCHASED (0 is PENDING)
  return tx.purchaseState === '1';
}

function getErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code?: unknown }).code ?? '');
  }
  return '';
}

/**
 * Checks whether Google Play Billing is available, fetches the localized price
 * for Barya Pro, and checks whether this Google Play account already owns it.
 */
export async function queryPlayBillingStatus(
  productId: string = getPlayProProductId(),
): Promise<PlayBillingStatus> {
  if (!isNativeAndroidApp()) {
    return { supported: false, owned: false };
  }

  try {
    const { isBillingSupported } = await NativePurchases.isBillingSupported();
    if (!isBillingSupported) {
      return { supported: false, owned: false };
    }

    let localizedPrice: string | undefined;
    try {
      const { product } = await NativePurchases.getProduct({
        productIdentifier: productId,
        productType: PURCHASE_TYPE.INAPP,
      });
      if (product?.priceString) {
        localizedPrice = product.priceString;
      }
    } catch {
      // Product metadata may not be available in sideloaded dev builds before Play Console setup
    }

    let owned = false;
    let orderId: string | undefined;
    try {
      const { purchases } = await NativePurchases.getPurchases({
        productType: PURCHASE_TYPE.INAPP,
      });
      const match = purchases.find((tx) =>
        isPurchasedAndroidTransaction(tx, productId),
      );
      if (match) {
        owned = true;
        orderId = match.orderId;
      }
    } catch {
      // Keep owned = false if Play Billing query fails
    }

    return {
      supported: true,
      owned,
      localizedPrice,
      orderId,
    };
  } catch {
    return { supported: false, owned: false };
  }
}

/**
 * Launches the native Google Play one-time purchase sheet for Barya Pro.
 */
export async function purchasePlayPro(
  productId: string = getPlayProProductId(),
): Promise<PlayPurchaseResult> {
  if (!isNativeAndroidApp()) {
    return {
      ok: false,
      error: 'Google Play Billing is only available inside the Android app.',
    };
  }

  try {
    const transaction = await NativePurchases.purchaseProduct({
      productIdentifier: productId,
      productType: PURCHASE_TYPE.INAPP,
      isConsumable: false,
      autoAcknowledgePurchases: true,
    });

    if (transaction.purchaseState === '0') {
      return {
        ok: false,
        pending: true,
        error:
          'Your Google Play payment is pending confirmation. Barya Pro will unlock automatically once Google Play completes it.',
      };
    }

    if (isPurchasedAndroidTransaction(transaction, productId)) {
      return { ok: true, orderId: transaction.orderId };
    }

    return {
      ok: false,
      error: 'Google Play did not confirm a completed purchase.',
    };
  } catch (error) {
    const code = getErrorCode(error);
    if (code === 'USER_CANCELED') {
      return { ok: false, cancelled: true, error: 'Purchase was cancelled.' };
    }
    if (code === 'ITEM_ALREADY_OWNED') {
      return { ok: true };
    }
    if (code === 'PURCHASE_PENDING') {
      return {
        ok: false,
        pending: true,
        error:
          'Your Google Play payment is pending confirmation. Pro will unlock automatically once completed.',
      };
    }
    return {
      ok: false,
      error:
        'Could not complete Google Play purchase. Check your Google Play connection and try again.',
    };
  }
}

/**
 * Restores an existing one-time Barya Pro purchase owned by the signed-in Google Play account.
 */
export async function restorePlayProPurchase(
  productId: string = getPlayProProductId(),
): Promise<PlayPurchaseResult> {
  if (!isNativeAndroidApp()) {
    return {
      ok: false,
      error: 'Google Play restore is only available inside the Android app.',
    };
  }

  try {
    const { purchases } = await NativePurchases.getPurchases({
      productType: PURCHASE_TYPE.INAPP,
    });
    const match = purchases.find((tx) =>
      isPurchasedAndroidTransaction(tx, productId),
    );
    if (match) {
      return { ok: true, orderId: match.orderId };
    }
    return {
      ok: false,
      error: 'No Barya Pro purchase was found on this Google Play account.',
    };
  } catch {
    return {
      ok: false,
      error: 'Could not query Google Play purchases. Try again when online.',
    };
  }
}

/**
 * Subscribes to asynchronous Play Billing updates (e.g., pending cash/e-wallet payments completing).
 */
export async function subscribePlayPurchaseUpdates(
  onOwned: (orderId?: string) => void,
  productId: string = getPlayProProductId(),
): Promise<() => void> {
  if (!isNativeAndroidApp()) {
    return () => {};
  }
  try {
    const handle = await NativePurchases.addListener(
      'transactionUpdated',
      (tx: Transaction) => {
        if (isPurchasedAndroidTransaction(tx, productId)) {
          onOwned(tx.orderId);
        }
      },
    );
    return () => {
      void handle.remove();
    };
  } catch {
    return () => {};
  }
}
