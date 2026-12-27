import { NextResponse, type NextRequest } from "next/server";

import {
  getPaymobHmacSecret,
  getPaymobIntegrationIds,
} from "@/lib/server/paymob-config";
import {
  PaymobConfigurationError,
  verifyPaymobTransactionHmac,
} from "@/lib/server/paymob";
import type { PaymentResultStatus } from "@/lib/server/payment-state";
import {
  PaymentRepositoryError,
  applyVerifiedPaymentResult,
  getPaymentByMerchantReference,
  getPaymentByProviderOrderId,
} from "@/lib/server/payments";

const MAX_BODY_LENGTH = 1_000_000;
const MAX_IDENTIFIER_LENGTH = 100;
const MAX_MERCHANT_REFERENCE_LENGTH = 100;
const FAILURE_CODE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

class CallbackValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CallbackValidationError";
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

function readPositiveIdentifier(
  value: unknown,
  label: string,
  maxLength: number
): string {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    return String(value);
  }

  if (
    typeof value === "string" &&
    /^[1-9]\d*$/.test(value) &&
    value.length <= maxLength
  ) {
    return value;
  }

  throw new CallbackValidationError(`Invalid ${label}`);
}

function readMerchantReference(value: unknown): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (typeof value !== "string") {
    throw new CallbackValidationError("Invalid merchant reference");
  }

  const trimmed = value.trim();

  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_MERCHANT_REFERENCE_LENGTH
  ) {
    throw new CallbackValidationError("Invalid merchant reference");
  }

  return trimmed;
}

function readFailureCode(transaction: Record<string, unknown>): string {
  const data = isRecord(transaction.data) ? transaction.data : null;
  const candidates = [
    data?.txn_response_code,
    transaction.txn_response_code,
    data?.acq_response_code,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && FAILURE_CODE_PATTERN.test(candidate)) {
      return candidate;
    }
  }

  return "PAYMOB_DECLINED";
}

type ParsedTransactionCallback = {
  transactionId: string;
  providerOrderId: string;
  merchantReference: string;
  amountMinor: number;
  currency: "EGP";
  integrationId: number;
  success: boolean;
  pending: boolean;
  isRefunded: boolean;
  isVoided: boolean;
  failureCode: string;
};

function parseTransactionCallback(
  transaction: Record<string, unknown>
): ParsedTransactionCallback {
  const order = transaction.order;

  if (!isRecord(order)) {
    throw new CallbackValidationError("Missing order object");
  }

  const transactionId = readPositiveIdentifier(
    transaction.id,
    "transaction id",
    MAX_IDENTIFIER_LENGTH
  );
  const providerOrderId = readPositiveIdentifier(
    order.id,
    "order id",
    MAX_IDENTIFIER_LENGTH
  );
  const orderReference = readMerchantReference(order.merchant_order_id);
  const topLevelReference = readMerchantReference(
    transaction.merchant_order_id
  );

  if (
    orderReference !== null &&
    topLevelReference !== null &&
    orderReference !== topLevelReference
  ) {
    throw new CallbackValidationError("Conflicting merchant references");
  }

  const merchantReference = orderReference ?? topLevelReference;

  if (merchantReference === null) {
    throw new CallbackValidationError("Missing merchant reference");
  }

  const amountMinor = transaction.amount_cents;

  if (
    typeof amountMinor !== "number" ||
    !Number.isSafeInteger(amountMinor) ||
    amountMinor < 1
  ) {
    throw new CallbackValidationError("Invalid amount");
  }

  if (transaction.currency !== "EGP") {
    throw new CallbackValidationError("Invalid currency");
  }

  const integrationIdText = readPositiveIdentifier(
    transaction.integration_id,
    "integration id",
    MAX_IDENTIFIER_LENGTH
  );
  const integrationId = Number(integrationIdText);

  if (!Number.isSafeInteger(integrationId) || integrationId < 1) {
    throw new CallbackValidationError("Invalid integration id");
  }

  if (
    typeof transaction.success !== "boolean" ||
    typeof transaction.pending !== "boolean"
  ) {
    throw new CallbackValidationError("Invalid transaction status");
  }

  const isRefunded = transaction.is_refunded === true;
  const isVoided = transaction.is_voided === true;

  return {
    transactionId,
    providerOrderId,
    merchantReference,
    amountMinor,
    currency: "EGP",
    integrationId,
    success: transaction.success,
    pending: transaction.pending,
    isRefunded,
    isVoided,
    failureCode: readFailureCode(transaction),
  };
}

function resultFromCallback(
  callback: ParsedTransactionCallback
): PaymentResultStatus {
  return callback.success ? "succeeded" : "failed";
}

function eventKeySuffix(
  callback: ParsedTransactionCallback,
  result: PaymentResultStatus
): string {
  if (callback.isRefunded && callback.isVoided) {
    return "refunded_voided";
  }

  if (callback.isRefunded) {
    return "refunded";
  }

  if (callback.isVoided) {
    return "voided";
  }

  return result;
}

function reversalIgnoreReason(
  callback: ParsedTransactionCallback
): string | null {
  if (callback.isRefunded && callback.isVoided) {
    return "PAYMENT_REFUNDED_AND_VOIDED";
  }

  if (callback.isRefunded) {
    return "PAYMENT_REFUNDED";
  }

  if (callback.isVoided) {
    return "PAYMENT_VOIDED";
  }

  return null;
}

function sanitizedEventPayload(
  callback: ParsedTransactionCallback,
  result: PaymentResultStatus
) {
  return {
    provider: "paymob",
    type: "TRANSACTION",
    transaction: {
      id: callback.transactionId,
      orderId: callback.providerOrderId,
      merchantReference: callback.merchantReference,
      amountMinor: callback.amountMinor,
      currency: callback.currency,
      integrationId: callback.integrationId,
      success: callback.success,
      pending: callback.pending,
      isRefunded: callback.isRefunded,
      isVoided: callback.isVoided,
      result,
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

  if (!isRecord(body)) {
    return json({ error: "INVALID_CALLBACK" }, 400);
  }

  if (body.type !== "TRANSACTION") {
    return json({ received: true, ignored: true }, 200);
  }

  if (!isRecord(body.obj)) {
    return json({ error: "INVALID_CALLBACK" }, 400);
  }

  const transaction = body.obj;
  const providedHmac = new URL(request.url).searchParams.get("hmac");

  try {
    const hmacSecret = getPaymobHmacSecret();

    if (!verifyPaymobTransactionHmac(transaction, providedHmac, hmacSecret)) {
      return json({ error: "INVALID_SIGNATURE" }, 401);
    }
  } catch (error) {
    if (error instanceof PaymobConfigurationError) {
      console.error("[paymob-webhook] Missing Paymob webhook configuration");
      return json({ error: "WEBHOOK_NOT_CONFIGURED" }, 500);
    }

    console.error("[paymob-webhook] Unable to verify callback signature");
    return json({ error: "WEBHOOK_FAILED" }, 500);
  }

  let callback: ParsedTransactionCallback;

  try {
    callback = parseTransactionCallback(transaction);
  } catch (error) {
    if (error instanceof CallbackValidationError) {
      return json({ error: "INVALID_CALLBACK" }, 400);
    }

    throw error;
  }

  try {
    let payment = await getPaymentByProviderOrderId(callback.providerOrderId);

    if (!payment) {
      payment = await getPaymentByMerchantReference(callback.merchantReference);
    }

    if (!payment) {
      return json({ error: "UNKNOWN_PAYMENT" }, 404);
    }

    if (payment.provider !== "paymob") {
      return json({ error: "CALLBACK_MISMATCH" }, 400);
    }

    if (payment.merchantReference !== callback.merchantReference) {
      return json({ error: "CALLBACK_MISMATCH" }, 400);
    }

    if (
      payment.providerOrderId !== null &&
      payment.providerOrderId !== callback.providerOrderId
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

    if (payment.integrationId !== null) {
      if (payment.integrationId !== callback.integrationId) {
        return json({ error: "CALLBACK_MISMATCH" }, 400);
      }
    } else {
      let configuredIntegrationIds: number[];

      try {
        configuredIntegrationIds = getPaymobIntegrationIds();
      } catch (error) {
        if (error instanceof PaymobConfigurationError) {
          console.error(
            "[paymob-webhook] Missing Paymob integration configuration"
          );
          return json({ error: "WEBHOOK_NOT_CONFIGURED" }, 500);
        }

        throw error;
      }

      if (!configuredIntegrationIds.includes(callback.integrationId)) {
        return json({ error: "CALLBACK_MISMATCH" }, 400);
      }
    }

    if (callback.pending) {
      return json({ received: true, ignored: true }, 200);
    }

    const result = resultFromCallback(callback);
    const ignoreReason = reversalIgnoreReason(callback);
    const applied = await applyVerifiedPaymentResult({
      paymentId: payment.paymentId,
      provider: "paymob",
      providerEventKey: `paymob:transaction:${callback.transactionId}:${eventKeySuffix(
        callback,
        result
      )}`,
      eventType: "TRANSACTION_PROCESSED",
      result,
      providerTransactionId: callback.transactionId,
      providerOrderId: callback.providerOrderId,
      integrationId: callback.integrationId,
      failureCode:
        ignoreReason === null && result === "failed"
          ? callback.failureCode
          : null,
      failureMessage:
        ignoreReason === null && result === "failed"
          ? "Payment was not completed by the payment provider"
          : null,
      ignoreReason,
      payload: sanitizedEventPayload(callback, result),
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
        "[paymob-webhook] Verified callback could not be applied:",
        error.code
      );
      return json({ error: "WEBHOOK_FAILED" }, 500);
    }

    console.error("[paymob-webhook] Verified callback processing failed");
    return json({ error: "WEBHOOK_FAILED" }, 500);
  }
}
