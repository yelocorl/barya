import {
  isValidServerPrice,
  type LicenseCurrency,
  type LicenseProvider,
} from './crypto.ts';

export interface VerifiedPurchaseEvent {
  provider: LicenseProvider;
  orderId: string;
  currency: LicenseCurrency;
  amountMinor: number;
  buyerEmail?: string;
}

export type WebhookParseOutcome =
  | { status: 'issue'; purchase: VerifiedPurchaseEvent }
  | { status: 'ignore'; reason: string }
  | { status: 'reject'; reason: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getString(rec: Record<string, unknown>, key: string): string | undefined {
  const val = rec[key];
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
}

function getNumber(rec: Record<string, unknown>, key: string): number | undefined {
  const val = rec[key];
  return typeof val === 'number' && Number.isFinite(val) ? val : undefined;
}

/**
 * Parses PayMongo `link.payment.paid` and `payment.paid` webhook payloads
 * and enforces the server-side minimum price.
 */
export function parsePaymongoWebhook(payload: unknown): WebhookParseOutcome {
  if (!isRecord(payload) || !isRecord(payload.data) || !isRecord(payload.data.attributes)) {
    return { status: 'reject', reason: 'Malformed PayMongo event structure.' };
  }

  const eventAttrs = payload.data.attributes;
  const eventType = getString(eventAttrs, 'type');
  if (eventType !== 'link.payment.paid' && eventType !== 'payment.paid') {
    return { status: 'ignore', reason: `Ignored event type: ${eventType ?? 'unknown'}` };
  }

  const resource = eventAttrs.data;
  if (!isRecord(resource) || !isRecord(resource.attributes)) {
    return { status: 'reject', reason: 'Missing PayMongo payment resource attributes.' };
  }

  const resourceAttrs = resource.attributes;
  const status = getString(resourceAttrs, 'status')?.toLowerCase();
  if (status !== 'paid') {
    return { status: 'reject', reason: 'PayMongo payment is not in paid status.' };
  }

  const orderId =
    getString(resource, 'id') ??
    getString(resourceAttrs, 'reference_number') ??
    getString(payload.data, 'id');
  if (!orderId) {
    return { status: 'reject', reason: 'Missing PayMongo payment identifier.' };
  }

  const currencyRaw = getString(resourceAttrs, 'currency')?.toUpperCase();
  const amountMinor = getNumber(resourceAttrs, 'amount');
  if (!isValidServerPrice(currencyRaw, amountMinor)) {
    return {
      status: 'reject',
      reason: 'Payment amount or currency did not meet server-side Barya Pro price.',
    };
  }

  let buyerEmail: string | undefined;
  if (isRecord(resourceAttrs.billing)) {
    buyerEmail = getString(resourceAttrs.billing, 'email');
  }

  return {
    status: 'issue',
    purchase: {
      provider: 'paymongo',
      orderId,
      currency: currencyRaw,
      amountMinor: amountMinor as number,
      buyerEmail,
    },
  };
}

/**
 * Parses Stripe `checkout.session.completed` webhook payloads
 * and enforces the server-side minimum price.
 */
export function parseStripeWebhook(payload: unknown): WebhookParseOutcome {
  if (!isRecord(payload)) {
    return { status: 'reject', reason: 'Malformed Stripe event structure.' };
  }
  const eventType = getString(payload, 'type');
  if (eventType !== 'checkout.session.completed') {
    return { status: 'ignore', reason: `Ignored event type: ${eventType ?? 'unknown'}` };
  }

  if (!isRecord(payload.data) || !isRecord(payload.data.object)) {
    return { status: 'reject', reason: 'Missing Stripe session object.' };
  }

  const session = payload.data.object;
  const paymentStatus = getString(session, 'payment_status')?.toLowerCase();
  if (paymentStatus !== 'paid') {
    return { status: 'reject', reason: 'Stripe session is not paid.' };
  }

  const orderId = getString(session, 'id');
  if (!orderId) {
    return { status: 'reject', reason: 'Missing Stripe session ID.' };
  }

  const currencyRaw = getString(session, 'currency')?.toUpperCase();
  const amountMinor = getNumber(session, 'amount_total');
  if (!isValidServerPrice(currencyRaw, amountMinor)) {
    return {
      status: 'reject',
      reason: 'Stripe amount or currency did not meet server-side Barya Pro price.',
    };
  }

  let buyerEmail = getString(session, 'customer_email');
  if (!buyerEmail && isRecord(session.customer_details)) {
    buyerEmail = getString(session.customer_details, 'email');
  }

  return {
    status: 'issue',
    purchase: {
      provider: 'stripe',
      orderId,
      currency: currencyRaw,
      amountMinor: amountMinor as number,
      buyerEmail,
    },
  };
}

/**
 * Parses LemonSqueezy `order_created` webhook payloads
 * and enforces the server-side minimum price.
 */
export function parseLemonSqueezyWebhook(payload: unknown): WebhookParseOutcome {
  if (!isRecord(payload) || !isRecord(payload.meta) || !isRecord(payload.data)) {
    return { status: 'reject', reason: 'Malformed LemonSqueezy event structure.' };
  }

  const eventName = getString(payload.meta, 'event_name');
  if (eventName !== 'order_created') {
    return { status: 'ignore', reason: `Ignored event: ${eventName ?? 'unknown'}` };
  }

  if (!isRecord(payload.data.attributes)) {
    return { status: 'reject', reason: 'Missing LemonSqueezy order attributes.' };
  }

  const attrs = payload.data.attributes;
  const status = getString(attrs, 'status')?.toLowerCase();
  if (status !== 'paid') {
    return { status: 'reject', reason: 'LemonSqueezy order is not paid.' };
  }

  const orderId = getString(payload.data, 'id') ?? getString(attrs, 'identifier');
  if (!orderId) {
    return { status: 'reject', reason: 'Missing LemonSqueezy order ID.' };
  }

  const currencyRaw = getString(attrs, 'currency')?.toUpperCase();
  const amountMinor = getNumber(attrs, 'total');
  if (!isValidServerPrice(currencyRaw, amountMinor)) {
    return {
      status: 'reject',
      reason: 'LemonSqueezy order total did not meet server-side Barya Pro price.',
    };
  }

  const buyerEmail = getString(attrs, 'user_email');

  return {
    status: 'issue',
    purchase: {
      provider: 'lemonsqueezy',
      orderId,
      currency: currencyRaw,
      amountMinor: amountMinor as number,
      buyerEmail,
    },
  };
}

/**
 * Optional email delivery via Resend REST API (runs inside ctx.waitUntil).
 * Never logs raw API keys or license keys.
 */
export async function sendLicenseEmailViaResend(options: {
  resendApiKey: string;
  emailFrom: string;
  toEmail: string;
  licenseKey: string;
  orderId: string;
}): Promise<void> {
  const { resendApiKey, emailFrom, toEmail, licenseKey, orderId } = options;
  if (!resendApiKey.trim() || !emailFrom.trim() || !toEmail.trim()) {
    return;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: emailFrom,
      to: [toEmail],
      subject: 'Your Barya Pro Lifetime License Key',
      text: [
        'Salamat for supporting Barya!',
        '',
        'Here is your signed lifetime Barya Pro license key (works 100% offline):',
        '',
        licenseKey,
        '',
        'How to activate:',
        '1. Open Barya and go to Settings -> Barya Pro (or click the Barya Pro badge).',
        '2. Paste your license key and tap "Verify and Activate".',
        '3. Keep this email safe so you can reactivate on another browser or device anytime.',
        '',
        `Order reference: ${orderId}`,
      ].join('\n'),
    }),
  });

  if (!response.ok) {
    console.error(
      JSON.stringify({
        event: 'license_email_failed',
        orderId,
        status: response.status,
      }),
    );
    return;
  }

  console.log(
    JSON.stringify({
      event: 'license_email_sent',
      orderId,
    }),
  );
}
