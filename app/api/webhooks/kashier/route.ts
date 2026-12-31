import { NextResponse, type NextRequest } from "next/server";

import {
  KashierConfigurationError,
  getKashierWebhookConfig,
} from "@/lib/server/kashier-config";
import {
  parseKashierAmountToMinor,
  verifyKashierWebhookSignature,
} from "@/lib/server/kashier";
import { kashierLookupTransactionId } from "@/lib/server/kashier-reconcile";
import type { PaymentResultStatus } from "@/lib/server/payment-state";
import {
  PaymentRepositoryError,
  applyVerifiedPaymentResult,
  getPaymentByMerchantReference,
} from "@/lib/server/payments";

const MAX_BODY_LENGTH = 1_000_000;
const MAX_IDENTIFIER_LENGTH = 100;
const MAX_EVENT_LENGTH = 40;
const SAFE_IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._~:-]{0,99}$/;
const SAFE_SHORT_VALUE_PATTERN = /^[A-Za-z0-9._~:-]{1,64}$/;
const PAYMENT_EVENTS = new Set(["pay", "capture", "reject"]);
const REVERSAL_EVENTS = new Map([
  ["refund", "PAYMENT_REFUNDED"],
  ["partial_refund", "PAYMENT_PARTIALLY_REFUNDED"],
  ["void", "PAYMENT_VOIDED"],
  ["reversal", "PAYMENT_REVERSED"],
]);

class CallbackValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CallbackValidationError";
  }
}

class CallbackMismatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CallbackMismatchError";
  }
}

function json(body: unknown, status: number): NextResponse {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readIdentifier(
  value: unknown,
  label: string,
  maxLength = MAX_IDENTIFIER_LENGTH
): string {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    const text = String(value);

    if (text.length <= maxLength) {
      return text;
    }
  }

  if (typeof value !== "string") {
    throw new CallbackValidationError(`Invalid ${label}`);
  }

  const trimmed = value.trim();

  if (
    trimmed.length === 0 ||
    trimmed.length > maxLength ||
    !SAFE_IDENTIFIER_PATTERN.test(trimmed)
  ) {
    throw new CallbackValidationError(`Invalid ${label}`);
  }

  return trimmed;
}

function readOptionalShortString(value: unknown): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const text = String(value);

    if (text.length > 0 && text.length <= 64) {
      return text;
    }

    return null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();

  if (
    trimmed.length === 0 ||
    trimmed.length > 64 ||
    !SAFE_SHORT_VALUE_PATTERN.test(trimmed)
  ) {
    return null;
  }

  return trimmed;
}

function validateMerchantId(data: Record<string, unknown>, merchantId: string) {
  const candidates: unknown[] = [];

  if (data.merchantId !== undefined && data.merchantId !== null) {
    candidates.push(data.merchantId);
  }

  if (isRecord(data.merchantDetails)) {
    if (
      data.merchantDetails.merchantId !== undefined &&
      data.merchantDetails.merchantId !== null
    ) {
      candidates.push(data.merchantDetails.merchantId);
    }
  }

  if (isRecord(data.metaData)) {
    if (
      data.metaData.merchantId !== undefined &&
      data.metaData.merchantId !== null
    ) {
      candidates.push(data.metaData.merchantId);
    }
  }

  for (const candidate of candidates) {
    if (typeof candidate !== "string" || candidate.trim() !== merchantId) {
      throw new CallbackMismatchError("Merchant id mismatch");
    }
  }
}

type ParsedKashierCallback = {
  event: string;
  merchantOrderId: string;
  kashierOrderId: string;
  transactionId: string;
  orderReference: string | null;
  status: "SUCCESS" | "FAILURE" | "PENDING";
  amountMinor: number;
  currency: "EGP";
  method: string | null;
  responseCode: string | null;
  sessionId: string | null;
};

function parseCallback(
  eventValue: unknown,
  data: Record<string, unknown>
): ParsedKashierCallback {
  if (typeof eventValue !== "string") {
    throw new CallbackValidationError("Missing event");
  }

  const event = eventValue.trim().toLowerCase();

  if (
    event.length === 0 ||
    event.length > MAX_EVENT_LENGTH ||
    !/^[a-z_]+$/.test(event)
  ) {
    throw new CallbackValidationError("Invalid event");
  }

  if (
    !PAYMENT_EVENTS.has(event) &&
    !REVERSAL_EVENTS.has(event) &&
    event !== "authorize"
  ) {
    throw new CallbackValidationError("Unsupported event");
  }

  const merchantOrderId = readIdentifier(
    data.merchantOrderId,
    "merchant order id"
  );
  const kashierOrderId = readIdentifier(data.kashierOrderId, "order id");
  const transactionId = readIdentifier(data.transactionId, "transaction id");

  let orderReference: string | null = null;

  if (
    data.orderReference !== undefined &&
    data.orderReference !== null &&
    data.orderReference !== ""
  ) {
    orderReference = readIdentifier(data.orderReference, "order reference");
  }

  let sessionId: string | null = null;

  if (
    data.sessionId !== undefined &&
    data.sessionId !== null &&
    data.sessionId !== ""
  ) {
    sessionId = readIdentifier(data.sessionId, "session id");
  }

  const rawStatus =
    typeof data.status === "string" ? data.status.trim().toUpperCase() : "";

  if (
    rawStatus !== "SUCCESS" &&
    rawStatus !== "FAILURE" &&
    rawStatus !== "PENDING"
  ) {
    throw new CallbackValidationError("Invalid transaction status");
  }

  const amountMinor = parseKashierAmountToMinor(data.amount);

  if (amountMinor === null || amountMinor < 1) {
    throw new CallbackValidationError("Invalid amount");
  }

  if (data.currency !== "EGP") {
    throw new CallbackValidationError("Invalid currency");
  }

  const method =
    typeof data.method === "string" &&
      /^[A-Za-z0-9_-]{1,32}$/.test(data.method)
      ? data.method
      : null;
  const responseCode = readOptionalShortString(data.transactionResponseCode);

  return {
    event,
    merchantOrderId,
    kashierOrderId,
    transactionId,
    orderReference,
    status: rawStatus,
    amountMinor,
    currency: "EGP",
    method,
    responseCode,
    sessionId,
  };
}

function ignoreReasonForEvent(event: string, status: string): string | null {
  if (event === "refund") {
    return status === "SUCCESS" ? null : "KASHIER_REFUND_NOT_SUCCESSFUL";
  }

  const reversalReason = REVERSAL_EVENTS.get(event);

  if (reversalReason) {
    return reversalReason;
  }

  if (event === "authorize") {
    return status === "SUCCESS"
      ? "KASHIER_AUTHORIZATION_ONLY"
      : "KASHIER_AUTHORIZATION_NOT_COMPLETED";
  }

  return null;
}

function failureCodeForCallback(callback: ParsedKashierCallback): string {
  if (
    callback.responseCode !== null &&
    /^[A-Za-z0-9_-]{1,32}$/.test(callback.responseCode)
  ) {
    return `KASHIER_${callback.responseCode}`;
  }

  return "KASHIER_DECLINED";
}

function sanitizedEventPayload(callback: ParsedKashierCallback) {
  return {
    provider: "kashier",
    event: callback.event,
    transaction: {
      id: callback.transactionId,
      merchantOrderId: callback.merchantOrderId,
      kashierOrderId: callback.kashierOrderId,
      orderReference: callback.orderReference,
      status: callback.status,
      amountMinor: callback.amountMinor,
      currency: callback.currency,
      method: callback.method,
      responseCode: callback.responseCode,
    },
  };
}

export async function POST(request: NextRequest) {
  let rawBody: string;

  try {
    rawBody = await request.text();
  } catch {
    return json({ error: "INVALID_BODY" }, 400);
  }

  if (rawBody.length === 0) {
    return json({ error: "INVALID_BODY" }, 400);
  }

  if (rawBody.length > MAX_BODY_LENGTH) {
    return json({ error: "PAYLOAD_TOO_LARGE" }, 413);
  }

  let body: unknown;

  try {
    body = JSON.parse(rawBody);
  } catch {
    return json({ error: "INVALID_JSON" }, 400);
  }

  if (!isRecord(body) || !isRecord(body.data)) {
    return json({ error: "INVALID_CALLBACK" }, 400);
  }

  const data = body.data;
  let config;

  try {
    config = getKashierWebhookConfig();
  } catch (error) {
    if (error instanceof KashierConfigurationError) {
      console.error("[kashier-webhook] Missing Kashier webhook configuration");
      return json({ error: "WEBHOOK_NOT_CONFIGURED" }, 500);
    }

    console.error("[kashier-webhook] Unable to load webhook configuration");
    return json({ error: "WEBHOOK_FAILED" }, 500);
  }

  let signatureValid = false;

  try {
    const providedSignature = request.headers.get("x-kashier-signature");
    signatureValid = verifyKashierWebhookSignature(
      data,
      providedSignature,
      config.paymentApiKey
    );
  } catch {
    signatureValid = false;
  }

  if (!signatureValid) {
    return json({ error: "INVALID_SIGNATURE" }, 401);
  }

  let callback: ParsedKashierCallback;

  try {
    callback = parseCallback(body.event, data);
  } catch (error) {
    if (error instanceof CallbackValidationError) {
      return json({ error: "INVALID_CALLBACK" }, 400);
    }

    throw error;
  }

  try {
    validateMerchantId(data, config.merchantId);
  } catch (error) {
    if (error instanceof CallbackMismatchError) {
      return json({ error: "CALLBACK_MISMATCH" }, 400);
    }

    throw error;
  }

  if (callback.status === "PENDING") {
    return json({ received: true, ignored: true }, 200);
  }

  try {
    const payment = await getPaymentByMerchantReference(
      callback.merchantOrderId
    );

    if (!payment) {
      return json({ error: "UNKNOWN_PAYMENT" }, 404);
    }

    if (
      payment.provider !== "kashier" ||
      payment.merchantReference !== callback.merchantOrderId
    ) {
      return json({ error: "CALLBACK_MISMATCH" }, 400);
    }

    if (
      payment.providerOrderId !== null &&
      payment.providerOrderId !== callback.kashierOrderId
    ) {
      return json({ error: "CALLBACK_MISMATCH" }, 400);
    }

    if (
      callback.sessionId !== null &&
      payment.providerIntentionId !== null &&
      payment.providerIntentionId !== callback.sessionId
    ) {
      return json({ error: "CALLBACK_MISMATCH" }, 400);
    }

    if (
      payment.amountMinor !== callback.amountMinor ||
      payment.orderTotalMinor !== callback.amountMinor ||
      payment.currency !== "EGP" ||
      payment.orderCurrency !== "EGP" ||
      callback.currency !== "EGP"
    ) {
      return json({ error: "CALLBACK_MISMATCH" }, 400);
    }

    // The status page may have confirmed this same payment first. Without this
    // the webhook would look like a second charge and be flagged for review.
    const alreadyConfirmed =
      PAYMENT_EVENTS.has(callback.event) &&
      callback.status === "SUCCESS" &&
      payment.providerTransactionId ===
        kashierLookupTransactionId(callback.kashierOrderId);
    const ignoreReason = alreadyConfirmed
      ? "KASHIER_ALREADY_CONFIRMED_BY_LOOKUP"
      : ignoreReasonForEvent(callback.event, callback.status);

    const result: PaymentResultStatus =
      callback.event === "refund"
        ? callback.status === "SUCCESS"
          ? "refunded"
          : "failed"
        : ignoreReason === null && callback.status === "SUCCESS"
          ? "succeeded"
          : "failed";
    const applied = await applyVerifiedPaymentResult({
      paymentId: payment.paymentId,
      provider: "kashier",
      providerEventKey: `kashier:${callback.event}:transaction:${callback.transactionId}:${callback.status.toLowerCase()}`,
      eventType: `KASHIER_${callback.event.toUpperCase()}`,
      result,
      providerTransactionId: callback.transactionId,
      providerOrderId: callback.kashierOrderId,
      integrationId: null,
      failureCode:
        ignoreReason === null && result === "failed"
          ? failureCodeForCallback(callback)
          : null,
      failureMessage:
        ignoreReason === null && result === "failed"
          ? "Payment was not completed by the payment provider"
          : null,
      ignoreReason,
      payload: sanitizedEventPayload(callback),
    });

    return json(
      {
        received: true,
        outcome: applied.outcome,
      },
      200
    );
  } catch (error) {
    if (error instanceof PaymentRepositoryError) {
      console.error(
        "[kashier-webhook] Verified callback could not be applied:",
        error.code
      );
      return json({ error: "WEBHOOK_FAILED" }, 500);
    }

    console.error("[kashier-webhook] Verified callback processing failed");
    return json({ error: "WEBHOOK_FAILED" }, 500);
  }
}
