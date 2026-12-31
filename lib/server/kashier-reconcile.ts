import "server-only";

import {
  KashierConfigurationError,
  getKashierConfig,
  type KashierConfig,
} from "@/lib/server/kashier-config";
import {
  KashierProviderError,
  getKashierSessionPayment,
  parseKashierAmountToMinor,
  searchKashierOrders,
} from "@/lib/server/kashier";
import type { PaymentResultStatus } from "@/lib/server/payment-state";
import {
  applyVerifiedPaymentResult,
  getActiveKashierPayment,
  type PaymobWebhookPayment as StoredPayment,
} from "@/lib/server/payments";

const LOOKUP_INTERVAL_MS = 5_000;
const MAX_TRACKED_ORDERS = 500;
const ORDER_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._~:-]{0,79}$/;

/** Order statuses that mean no money was taken. INITIATED stays undecided. */
const UNPAID_ORDER_STATUSES = new Set([
  "FAILED",
  "CANCELLED",
  "EXPIRED",
  "REJECTED",
]);

/** A declined card can be retried inside the same session, so only a session
 *  that has itself ended closes the attempt. */
const ENDED_SESSIONS = new Map<string, PaymentResultStatus>([
  ["FAILED", "failed"],
  ["REJECTED", "failed"],
  ["EXPIRED", "expired"],
  ["ABANDONED", "cancelled"],
]);

const lastLookupAt = new Map<string, number>();

type LookupResult = {
  result: PaymentResultStatus;
  kashierOrderId: string | null;
  sessionStatus: string;
  orderStatus: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readStatus(value: unknown): string {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

/**
 * Kashier's order lookup does not document a transaction id, so a payment
 * confirmed by lookup is stored under the Kashier order id instead.
 */
export function kashierLookupTransactionId(kashierOrderId: string): string {
  return `kashier-order:${kashierOrderId}`;
}

function isLookupDue(orderId: string, now: number): boolean {
  const previous = lastLookupAt.get(orderId);

  if (previous !== undefined && now - previous < LOOKUP_INTERVAL_MS) {
    return false;
  }

  if (lastLookupAt.size >= MAX_TRACKED_ORDERS) {
    lastLookupAt.clear();
  }

  lastLookupAt.set(orderId, now);
  return true;
}

/** Returns the session status, or null unless every stored detail matches. */
function readMatchingSessionStatus(
  body: unknown,
  payment: StoredPayment,
  config: KashierConfig
): string | null {
  const data = isRecord(body) ? body.data : null;

  if (
    !isRecord(data) ||
    data.sessionId !== payment.providerIntentionId ||
    data.merchantId !== config.merchantId ||
    data.merchantOrderId !== payment.merchantReference ||
    data.currency !== payment.currency ||
    payment.currency !== payment.orderCurrency ||
    payment.amountMinor !== payment.orderTotalMinor ||
    parseKashierAmountToMinor(data.amount) !== payment.amountMinor
  ) {
    return null;
  }

  return readStatus(data.status);
}

function findOrder(
  body: unknown,
  merchantReference: string
): Record<string, unknown> | null {
  if (!isRecord(body) || !Array.isArray(body.data)) {
    throw new KashierProviderError(
      "ambiguous",
      200,
      "Provider returned an invalid order lookup response"
    );
  }

  // Kashier's search is a partial match, so only an exact reference counts.
  const matches = body.data.filter(
    (entry): entry is Record<string, unknown> =>
      isRecord(entry) && entry.merchantOrderId === merchantReference
  );

  return (
    matches.find((entry) => readStatus(entry.status) === "CAPTURED") ??
    matches.find(
      (entry) => !UNPAID_ORDER_STATUSES.has(readStatus(entry.status))
    ) ??
    matches[0] ??
    null
  );
}

async function lookUpResult(
  payment: StoredPayment,
  config: KashierConfig
): Promise<LookupResult | null> {
  if (payment.providerIntentionId === null) {
    return null;
  }

  const sessionStatus = readMatchingSessionStatus(
    await getKashierSessionPayment(payment.providerIntentionId, config),
    payment,
    config
  );

  if (sessionStatus === null) {
    console.warn("[kashier-lookup] Session does not match the stored payment");
    return null;
  }

  const order = findOrder(
    await searchKashierOrders(payment.merchantReference, config),
    payment.merchantReference
  );
  const orderStatus = order ? readStatus(order.status) : null;
  const kashierOrderId =
    typeof order?.orderId === "string" && ORDER_ID_PATTERN.test(order.orderId)
      ? order.orderId
      : null;

  if (orderStatus === "CAPTURED") {
    return kashierOrderId === null
      ? null
      : { result: "succeeded", kashierOrderId, sessionStatus, orderStatus };
  }

  const ended = ENDED_SESSIONS.get(sessionStatus);

  if (
    ended === undefined ||
    (orderStatus !== null && !UNPAID_ORDER_STATUSES.has(orderStatus))
  ) {
    return null;
  }

  return { result: ended, kashierOrderId, sessionStatus, orderStatus };
}

/**
 * Asks Kashier about an order's open payment attempt and records the answer.
 * The webhook stays the primary signal; this covers a late or missed one, and
 * localhost, which Kashier cannot reach. It never throws, so a provider
 * outage cannot break the status page.
 */
export async function reconcileKashierPayment(orderId: string): Promise<void> {
  try {
    const payment = await getActiveKashierPayment(orderId);

    if (!payment || !isLookupDue(orderId, Date.now())) {
      return;
    }

    const lookup = await lookUpResult(payment, getKashierConfig());

    if (!lookup) {
      return;
    }

    // The webhook may have arrived while Kashier was answering.
    const current = await getActiveKashierPayment(orderId);

    if (current?.paymentId !== payment.paymentId) {
      return;
    }

    const succeeded = lookup.result === "succeeded";

    await applyVerifiedPaymentResult({
      paymentId: payment.paymentId,
      provider: "kashier",
      providerEventKey: `kashier:lookup:${payment.providerIntentionId}:${lookup.result}`,
      eventType: "KASHIER_LOOKUP",
      result: lookup.result,
      providerTransactionId:
        succeeded && lookup.kashierOrderId !== null
          ? kashierLookupTransactionId(lookup.kashierOrderId)
          : null,
      failureCode: succeeded ? null : `KASHIER_SESSION_${lookup.sessionStatus}`,
      failureMessage: succeeded
        ? null
        : "Payment was not completed by the payment provider",
      payload: {
        provider: "kashier",
        source: "lookup",
        sessionId: payment.providerIntentionId,
        sessionStatus: lookup.sessionStatus,
        merchantOrderId: payment.merchantReference,
        kashierOrderId: lookup.kashierOrderId,
        orderStatus: lookup.orderStatus,
        amountMinor: payment.amountMinor,
        currency: payment.currency,
      },
    });
  } catch (error) {
    const reason =
      error instanceof KashierConfigurationError
        ? "configuration is incomplete"
        : error instanceof KashierProviderError
          ? `provider error (status ${error.statusCode ?? "none"})`
          : "result could not be stored";

    console.warn(`[kashier-lookup] Skipped: ${reason}`);
  }
}
