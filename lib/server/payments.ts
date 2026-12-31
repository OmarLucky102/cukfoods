import "server-only";

import { randomUUID } from "node:crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";

import type { PaymentMethod } from "@/lib/payment-method";
import { getDbPool } from "@/lib/server/db";
import {
  getActivePaymentProvider,
  type PaymentProvider,
} from "@/lib/server/payment-provider";
import {
  canTransitionPayment,
  isActivePaymentStatus,
  isPaymentResultStatus,
  type OrderStatus,
  type PaymentPhase,
  type PaymentResultStatus,
  type PaymentStatus,
} from "@/lib/server/payment-state";

const MAX_ATTEMPT_NO = 65_535;
const MAX_PROVIDER_TRANSACTION_ID_LENGTH = 100;
const MAX_PROVIDER_INTENTION_ID_LENGTH = 100;
const MAX_PROVIDER_ORDER_ID_LENGTH = 100;
const MAX_MERCHANT_REFERENCE_LENGTH = 100;
const MAX_PROVIDER_EVENT_KEY_LENGTH = 191;
const MAX_EVENT_TYPE_LENGTH = 64;
const MAX_FAILURE_CODE_LENGTH = 64;
const MAX_FAILURE_MESSAGE_LENGTH = 255;
const MAX_METHOD_LENGTH = 32;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type PaymentEventProcessingStatus =
  | "received"
  | "processed"
  | "ignored"
  | "failed"
  | "review_required";

type PaymentRow = RowDataPacket & {
  id: string;
  order_id: string;
  attempt_no: number;
  provider: PaymentProvider;
  status: PaymentStatus;
  merchant_reference: string;
  provider_intention_id: string | null;
  provider_order_id: string | null;
  provider_client_secret: string | null;
  provider_transaction_id: string | null;
  integration_id: number | null;
  method: string | null;
  amount_minor: number;
  currency: "EGP";
  failure_code: string | null;
  failure_message: string | null;
  processed_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

type OrderLockRow = RowDataPacket & {
  id: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  total_minor: number;
  currency: "EGP";
  is_expired: number;
};

type OrderIdRow = RowDataPacket & { order_id: string };

type ExistingIdRow = RowDataPacket & { id: string };

export type PaymentErrorCode =
  | "INVALID_PAYMENT_INPUT"
  | "ORDER_NOT_FOUND"
  | "ORDER_NOT_PAYABLE"
  | "ORDER_EXPIRED"
  | "PAYMENT_NOT_FOUND"
  | "PAYMENT_NOT_ACTIVE"
  | "PAYMENT_STATE_CONFLICT"
  | "PAYMENT_PROVIDER_ID_CONFLICT"
  | "ATTEMPT_LIMIT_REACHED";

export class PaymentRepositoryError extends Error {
  readonly code: PaymentErrorCode;

  constructor(code: PaymentErrorCode, message: string) {
    super(message);
    this.name = "PaymentRepositoryError";
    this.code = code;
  }
}

export type PaymentAttempt = {
  paymentId: string;
  orderId: string;
  attemptNo: number;
  provider: PaymentProvider;
  status: PaymentStatus;
  merchantReference: string;
  providerIntentionId: string | null;
  providerOrderId: string | null;
  providerClientSecret: string | null;
  integrationId: number | null;
  method: string | null;
  amountMinor: number;
  currency: "EGP";
  updatedAt: Date;
};

export type PaymentResultOutcome =
  | "applied"
  | "duplicate"
  | "ignored"
  | "review_required";

export type ApplyPaymentResult = {
  outcome: PaymentResultOutcome;
  paymentId: string;
  paymentStatus: PaymentStatus | null;
  orderStatus: OrderStatus | null;
  reason: string | null;
};

export type OrderPaymentView = {
  orderNumber: string;
  orderStatus: OrderStatus;
  totalMinor: number;
  currency: "EGP";
  paymentMethod: PaymentMethod;
  paymentPhase: PaymentPhase;
};

function isDuplicateKeyError(error: unknown, keyName?: string): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const candidate = error as {
    code?: unknown;
    errno?: unknown;
    message?: unknown;
    sqlMessage?: unknown;
  };

  if (candidate.code !== "ER_DUP_ENTRY" && candidate.errno !== 1062) {
    return false;
  }

  if (keyName === undefined) {
    return true;
  }

  return `${candidate.message ?? ""} ${candidate.sqlMessage ?? ""}`.includes(
    keyName
  );
}

async function rollbackQuietly(connection: PoolConnection): Promise<void> {
  try {
    await connection.rollback();
  } catch {
    // Preserve the original error when rollback itself fails.
  }
}

function requireUuid(value: unknown, label: string): string {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw new PaymentRepositoryError(
      "INVALID_PAYMENT_INPUT",
      `${label} is invalid`
    );
  }

  return value;
}

function requireText(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== "string") {
    throw new PaymentRepositoryError(
      "INVALID_PAYMENT_INPUT",
      `${label} is required`
    );
  }

  const trimmed = value.trim();

  if (trimmed.length === 0 || trimmed.length > maxLength) {
    throw new PaymentRepositoryError(
      "INVALID_PAYMENT_INPUT",
      `${label} is invalid`
    );
  }

  return trimmed;
}

function optionalText(
  value: unknown,
  label: string,
  maxLength: number
): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  return requireText(value, label, maxLength);
}

function toPaymentAttempt(row: PaymentRow): PaymentAttempt {
  return {
    paymentId: row.id,
    orderId: row.order_id,
    attemptNo: Number(row.attempt_no),
    provider: row.provider,
    status: row.status,
    merchantReference: row.merchant_reference,
    providerIntentionId: row.provider_intention_id,
    providerOrderId: row.provider_order_id,
    providerClientSecret: row.provider_client_secret,
    integrationId:
      row.integration_id === null ? null : Number(row.integration_id),
    method: row.method,
    amountMinor: Number(row.amount_minor),
    currency: row.currency,
    updatedAt: row.updated_at,
  };
}

async function lockOrder(
  connection: PoolConnection,
  orderId: string
): Promise<OrderLockRow> {
  const [rows] = await connection.execute<OrderLockRow[]>(
    `SELECT
       id,
       status,
       payment_method,
       total_minor,
       currency,
       (expires_at IS NOT NULL AND expires_at <= UTC_TIMESTAMP(3)) AS is_expired
     FROM orders
     WHERE id = ?
     FOR UPDATE`,
    [orderId]
  );

  const order = rows[0];

  if (!order) {
    throw new PaymentRepositoryError("ORDER_NOT_FOUND", "Order not found");
  }

  return order;
}

async function lockPayment(
  connection: PoolConnection,
  paymentId: string,
  orderId: string
): Promise<PaymentRow> {
  const [rows] = await connection.execute<PaymentRow[]>(
    `SELECT
       id,
       order_id,
       attempt_no,
       provider,
       status,
       merchant_reference,
       provider_intention_id,
       provider_order_id,
       provider_client_secret,
       provider_transaction_id,
       integration_id,
       method,
       amount_minor,
       currency,
       failure_code,
       failure_message,
       processed_at,
       created_at,
       updated_at
     FROM payments
     WHERE id = ? AND order_id = ?
     FOR UPDATE`,
    [paymentId, orderId]
  );

  const payment = rows[0];

  if (!payment) {
    throw new PaymentRepositoryError(
      "PAYMENT_STATE_CONFLICT",
      "Payment does not belong to the expected order"
    );
  }

  return payment;
}

/**
 * Allocates one active attempt or returns the existing active attempt.
 * Terminal attempts never block a new attempt. The order row lock serializes
 * allocation for the same order.
 */
export async function allocatePaymentAttempt(
  orderIdInput: string,
  providerInput?: PaymentProvider
): Promise<{ attempt: PaymentAttempt; created: boolean }> {
  const orderId = requireUuid(orderIdInput, "Order id");
  const provider = providerInput ?? getActivePaymentProvider();

  if (provider !== "paymob" && provider !== "kashier") {
    throw new PaymentRepositoryError(
      "INVALID_PAYMENT_INPUT",
      "Payment provider is invalid"
    );
  }
  const pool = getDbPool();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const order = await lockOrder(connection, orderId);

    if (order.is_expired) {
      throw new PaymentRepositoryError("ORDER_EXPIRED", "Order has expired");
    }

    // A cash order is collected by the driver, so paying it online as well
    // would charge the customer twice.
    if (
      order.status !== "pending_payment" ||
      order.payment_method !== "online"
    ) {
      throw new PaymentRepositoryError(
        "ORDER_NOT_PAYABLE",
        "Order is not awaiting online payment"
      );
    }

    const [succeededRows] = await connection.execute<ExistingIdRow[]>(
      `SELECT id
       FROM payments
       WHERE order_id = ? AND status = 'succeeded'
       LIMIT 1
       FOR UPDATE`,
      [orderId]
    );

    if (succeededRows.length > 0) {
      throw new PaymentRepositoryError(
        "PAYMENT_STATE_CONFLICT",
        "Order already has a successful payment"
      );
    }

    const [activeRows] = await connection.execute<PaymentRow[]>(
      `SELECT
         id,
         order_id,
         attempt_no,
         provider,
         status,
         merchant_reference,
         provider_intention_id,
         provider_order_id,
         provider_client_secret,
         provider_transaction_id,
         integration_id,
         method,
         amount_minor,
         currency,
         failure_code,
         failure_message,
         processed_at,
         created_at,
         updated_at
       FROM payments
       WHERE order_id = ? AND status IN ('initiated', 'pending')
       ORDER BY attempt_no DESC
       FOR UPDATE`,
      [orderId]
    );

    if (activeRows.length > 1) {
      throw new PaymentRepositoryError(
        "PAYMENT_STATE_CONFLICT",
        "Order has more than one active payment attempt"
      );
    }

    if (activeRows[0]) {
      await connection.commit();

      return {
        attempt: toPaymentAttempt(activeRows[0]),
        created: false,
      };
    }

    const [maxRows] = await connection.execute<
      (RowDataPacket & { max_attempt: number })[]
    >(
      `SELECT COALESCE(MAX(attempt_no), 0) AS max_attempt
       FROM payments
       WHERE order_id = ?`,
      [orderId]
    );
    const nextAttemptNo = Number(maxRows[0]?.max_attempt ?? 0) + 1;

    if (nextAttemptNo > MAX_ATTEMPT_NO) {
      throw new PaymentRepositoryError(
        "ATTEMPT_LIMIT_REACHED",
        "No more payment attempts can be created for this order"
      );
    }

    const paymentId = randomUUID();
    const merchantReference = `CUKPAY-${randomUUID().replaceAll("-", "")}`;

    await connection.execute(
      `INSERT INTO payments (
         id,
         order_id,
         attempt_no,
         provider,
         status,
         merchant_reference,
         amount_minor,
         currency
       ) VALUES (?, ?, ?, ?, 'initiated', ?, ?, 'EGP')`,
      [
        paymentId,
        orderId,
        nextAttemptNo,
        provider,
        merchantReference,
        order.total_minor,
      ]
    );

    await connection.commit();

    return {
      attempt: {
        paymentId,
        orderId,
        attemptNo: nextAttemptNo,
        provider,
        status: "initiated",
        merchantReference,
        providerIntentionId: null,
        providerOrderId: null,
        providerClientSecret: null,
        integrationId: null,
        method: null,
        amountMinor: Number(order.total_minor),
        currency: "EGP",
        updatedAt: new Date(),
      },
      created: true,
    };
  } catch (error) {
    await rollbackQuietly(connection);
    throw error;
  } finally {
    connection.release();
  }
}

export type RecordPaymentIntentionInput = {
  paymentId: string;
  providerIntentionId: string;
  providerOrderId?: string | null;
  providerClientSecret?: string | null;
  integrationId?: number | null;
  method?: string | null;
};

/**
 * Records provider identifiers after a successful out-of-band intention
 * request. This function must not be called while a database transaction is
 * open and never performs network requests itself.
 */
export async function recordPaymentIntention(
  input: RecordPaymentIntentionInput
): Promise<PaymentAttempt> {
  const paymentId = requireUuid(input.paymentId, "Payment id");
  const providerIntentionId = requireText(
    input.providerIntentionId,
    "Provider intention id",
    MAX_PROVIDER_INTENTION_ID_LENGTH
  );
  const providerOrderId = optionalText(
    input.providerOrderId,
    "Provider order id",
    MAX_PROVIDER_ORDER_ID_LENGTH
  );
  const providerClientSecret = optionalText(
    input.providerClientSecret,
    "Provider client secret",
    255
  );
  const method = optionalText(input.method, "Payment method", MAX_METHOD_LENGTH);
  let integrationId: number | null = null;

  if (input.integrationId !== undefined && input.integrationId !== null) {
    if (
      typeof input.integrationId !== "number" ||
      !Number.isInteger(input.integrationId) ||
      input.integrationId < 1 ||
      !Number.isSafeInteger(input.integrationId)
    ) {
      throw new PaymentRepositoryError(
        "INVALID_PAYMENT_INPUT",
        "Integration id is invalid"
      );
    }

    integrationId = input.integrationId;
  }

  const pool = getDbPool();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [identityRows] = await connection.execute<OrderIdRow[]>(
      `SELECT order_id
       FROM payments
       WHERE id = ?
       LIMIT 1`,
      [paymentId]
    );
    const identity = identityRows[0];

    if (!identity) {
      throw new PaymentRepositoryError(
        "PAYMENT_NOT_FOUND",
        "Payment not found"
      );
    }

    await lockOrder(connection, identity.order_id);
    const payment = await lockPayment(connection, paymentId, identity.order_id);

    if (!isActivePaymentStatus(payment.status)) {
      throw new PaymentRepositoryError(
        "PAYMENT_NOT_ACTIVE",
        "Payment attempt is no longer active"
      );
    }

    if (
      payment.provider_intention_id !== null &&
      payment.provider_intention_id !== providerIntentionId
    ) {
      throw new PaymentRepositoryError(
        "PAYMENT_PROVIDER_ID_CONFLICT",
        "Payment already has a different provider intention id"
      );
    }

    if (
      payment.provider_order_id !== null &&
      providerOrderId !== null &&
      payment.provider_order_id !== providerOrderId
    ) {
      throw new PaymentRepositoryError(
        "PAYMENT_PROVIDER_ID_CONFLICT",
        "Payment already has a different provider order id"
      );
    }

    if (
      payment.provider_client_secret !== null &&
      providerClientSecret !== null &&
      payment.provider_client_secret !== providerClientSecret
    ) {
      throw new PaymentRepositoryError(
        "PAYMENT_PROVIDER_ID_CONFLICT",
        "Payment already has a different provider client secret"
      );
    }

    if (
      payment.integration_id !== null &&
      integrationId !== null &&
      Number(payment.integration_id) !== integrationId
    ) {
      throw new PaymentRepositoryError(
        "PAYMENT_PROVIDER_ID_CONFLICT",
        "Payment already has a different integration id"
      );
    }

    if (
      payment.method !== null &&
      method !== null &&
      payment.method !== method
    ) {
      throw new PaymentRepositoryError(
        "PAYMENT_PROVIDER_ID_CONFLICT",
        "Payment already has a different payment method"
      );
    }

    const [conflicts] = await connection.execute<ExistingIdRow[]>(
      `SELECT id
       FROM payments
       WHERE id <> ?
         AND (
           provider_intention_id = ?
           OR (? IS NOT NULL AND provider_order_id = ?)
           OR (? IS NOT NULL AND provider_client_secret = ?)
         )
       LIMIT 1
       FOR UPDATE`,
      [
        paymentId,
        providerIntentionId,
        providerOrderId,
        providerOrderId,
        providerClientSecret,
        providerClientSecret,
      ]
    );

    if (conflicts.length > 0) {
      throw new PaymentRepositoryError(
        "PAYMENT_PROVIDER_ID_CONFLICT",
        "Provider identifier is already assigned to another payment"
      );
    }

    const nextStatus: PaymentStatus =
      payment.status === "initiated" ? "pending" : payment.status;

    if (
      payment.status === "initiated" &&
      !canTransitionPayment("initiated", nextStatus)
    ) {
      throw new PaymentRepositoryError(
        "PAYMENT_STATE_CONFLICT",
        "Payment cannot move to pending"
      );
    }

    await connection.execute(
      `UPDATE payments
       SET
         status = ?,
         provider_intention_id = ?,
         provider_order_id = COALESCE(provider_order_id, ?),
         provider_client_secret = COALESCE(provider_client_secret, ?),
         integration_id = COALESCE(integration_id, ?),
         method = COALESCE(method, ?)
       WHERE id = ? AND status = ?`,
      [
        nextStatus,
        providerIntentionId,
        providerOrderId,
        providerClientSecret,
        integrationId,
        method,
        paymentId,
        payment.status,
      ]
    );

    const [updatedRows] = await connection.execute<PaymentRow[]>(
      `SELECT
         id,
         order_id,
         attempt_no,
         provider,
         status,
         merchant_reference,
         provider_intention_id,
         provider_order_id,
         provider_client_secret,
         provider_transaction_id,
         integration_id,
         method,
         amount_minor,
         currency,
         failure_code,
         failure_message,
         processed_at,
         created_at,
         updated_at
       FROM payments
       WHERE id = ?`,
      [paymentId]
    );

    await connection.commit();

    return toPaymentAttempt(updatedRows[0]);
  } catch (error) {
    await rollbackQuietly(connection);

    if (
      isDuplicateKeyError(error, "uq_payments_provider_intention_id") ||
      isDuplicateKeyError(error, "uq_payments_provider_order_id")
    ) {
      throw new PaymentRepositoryError(
        "PAYMENT_PROVIDER_ID_CONFLICT",
        "Provider identifier is already assigned to another payment"
      );
    }

    throw error;
  } finally {
    connection.release();
  }
}

export async function claimPaymentAttemptForIntention(
  paymentIdInput: string
): Promise<{ attempt: PaymentAttempt; claimed: boolean }> {
  const paymentId = requireUuid(paymentIdInput, "Payment id");
  const pool = getDbPool();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [identityRows] = await connection.execute<OrderIdRow[]>(
      `SELECT order_id
       FROM payments
       WHERE id = ?
       LIMIT 1`,
      [paymentId]
    );
    const identity = identityRows[0];

    if (!identity) {
      throw new PaymentRepositoryError(
        "PAYMENT_NOT_FOUND",
        "Payment not found"
      );
    }

    const order = await lockOrder(connection, identity.order_id);
    const payment = await lockPayment(connection, paymentId, identity.order_id);

    if (order.is_expired) {
      throw new PaymentRepositoryError("ORDER_EXPIRED", "Order has expired");
    }

    if (order.status !== "pending_payment") {
      throw new PaymentRepositoryError(
        "ORDER_NOT_PAYABLE",
        "Order is not awaiting payment"
      );
    }

    if (!isActivePaymentStatus(payment.status)) {
      throw new PaymentRepositoryError(
        "PAYMENT_NOT_ACTIVE",
        "Payment attempt is no longer active"
      );
    }

    if (
      payment.provider_intention_id === null &&
      payment.status === "initiated"
    ) {
      const [result] = await connection.execute(
        `UPDATE payments
         SET status = 'pending'
         WHERE id = ? AND status = 'initiated' AND provider_intention_id IS NULL`,
        [paymentId]
      );

      if (
        "affectedRows" in result &&
        Number(result.affectedRows) !== 1
      ) {
        throw new PaymentRepositoryError(
          "PAYMENT_STATE_CONFLICT",
          "Payment changed while claiming it for initiation"
        );
      }

      const [claimedRows] = await connection.execute<PaymentRow[]>(
        `SELECT
           id,
           order_id,
           attempt_no,
           provider,
           status,
           merchant_reference,
           provider_intention_id,
           provider_order_id,
           provider_client_secret,
           provider_transaction_id,
           integration_id,
           method,
           amount_minor,
           currency,
           failure_code,
           failure_message,
           processed_at,
           created_at,
           updated_at
         FROM payments
         WHERE id = ?`,
        [paymentId]
      );

      await connection.commit();

      return {
        attempt: toPaymentAttempt(claimedRows[0]),
        claimed: true,
      };
    }

    await connection.commit();

    return {
      attempt: toPaymentAttempt(payment),
      claimed: false,
    };
  } catch (error) {
    await rollbackQuietly(connection);
    throw error;
  } finally {
    connection.release();
  }
}

export type FailPaymentAttemptInput = {
  paymentId: string;
  failureCode: string;
  failureMessage: string;
};

export async function failPaymentAttempt(
  input: FailPaymentAttemptInput
): Promise<PaymentAttempt> {
  const paymentId = requireUuid(input.paymentId, "Payment id");
  const failureCode = requireText(
    input.failureCode,
    "Failure code",
    MAX_FAILURE_CODE_LENGTH
  );
  const failureMessage = requireText(
    input.failureMessage,
    "Failure message",
    MAX_FAILURE_MESSAGE_LENGTH
  );
  const pool = getDbPool();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [identityRows] = await connection.execute<OrderIdRow[]>(
      `SELECT order_id
       FROM payments
       WHERE id = ?
       LIMIT 1`,
      [paymentId]
    );
    const identity = identityRows[0];

    if (!identity) {
      throw new PaymentRepositoryError(
        "PAYMENT_NOT_FOUND",
        "Payment not found"
      );
    }

    await lockOrder(connection, identity.order_id);
    const payment = await lockPayment(connection, paymentId, identity.order_id);

    if (!isActivePaymentStatus(payment.status)) {
      await connection.commit();
      return toPaymentAttempt(payment);
    }

    if (payment.provider_intention_id !== null) {
      throw new PaymentRepositoryError(
        "PAYMENT_PROVIDER_ID_CONFLICT",
        "Cannot fail a payment that already has a provider intention"
      );
    }

    if (!canTransitionPayment(payment.status, "failed")) {
      throw new PaymentRepositoryError(
        "PAYMENT_STATE_CONFLICT",
        "Payment cannot be marked as failed"
      );
    }

    const [updateResult] = await connection.execute(
      `UPDATE payments
       SET
         status = 'failed',
         failure_code = ?,
         failure_message = ?,
         processed_at = UTC_TIMESTAMP(3)
       WHERE id = ? AND status = ? AND provider_intention_id IS NULL`,
      [failureCode, failureMessage, paymentId, payment.status]
    );

    if (
      "affectedRows" in updateResult &&
      Number(updateResult.affectedRows) !== 1
    ) {
      throw new PaymentRepositoryError(
        "PAYMENT_STATE_CONFLICT",
        "Payment changed while recording a provider error"
      );
    }

    const [updatedRows] = await connection.execute<PaymentRow[]>(
      `SELECT
         id,
         order_id,
         attempt_no,
         provider,
         status,
         merchant_reference,
         provider_intention_id,
         provider_order_id,
         provider_client_secret,
         provider_transaction_id,
         integration_id,
         method,
         amount_minor,
         currency,
         failure_code,
         failure_message,
         processed_at,
         created_at,
         updated_at
       FROM payments
       WHERE id = ?`,
      [paymentId]
    );

    await connection.commit();
    return toPaymentAttempt(updatedRows[0]);
  } catch (error) {
    await rollbackQuietly(connection);
    throw error;
  } finally {
    connection.release();
  }
}

export type PaymentInitiationContext = {
  orderId: string;
  locale: "ar" | "en";
  customerName: string;
  phoneE164: string;
  email: string | null;
  governorate: string;
  city: string;
  addressLine1: string;
  addressLine2: string | null;
  building: string | null;
  floor: string | null;
  apartment: string | null;
  items: Array<{
    productName: string;
    unitPriceMinor: number;
    quantity: number;
    lineTotalMinor: number;
  }>;
};

export async function getPaymentInitiationContext(
  orderIdInput: string
): Promise<PaymentInitiationContext | null> {
  const orderId = requireUuid(orderIdInput, "Order id");
  const pool = getDbPool();
  const [orderRows] = await pool.execute<
    (RowDataPacket & {
      id: string;
      locale: "ar" | "en";
      customer_name: string;
      phone_e164: string;
      email: string | null;
      governorate: string;
      city: string;
      address_line1: string;
      address_line2: string | null;
      building: string | null;
      floor: string | null;
      apartment: string | null;
    })[]
  >(
    `SELECT
       id,
       locale,
       customer_name,
       phone_e164,
       email,
       governorate,
       city,
       address_line1,
       address_line2,
       building,
       floor,
       apartment
     FROM orders
     WHERE id = ?
     LIMIT 1`,
    [orderId]
  );
  const order = orderRows[0];

  if (!order) {
    return null;
  }

  const [itemRows] = await pool.execute<
    (RowDataPacket & {
      product_name: string;
      unit_price_minor: number;
      quantity: number;
      line_total_minor: number;
    })[]
  >(
    `SELECT product_name, unit_price_minor, quantity, line_total_minor
     FROM order_items
     WHERE order_id = ?
     ORDER BY created_at ASC, product_id ASC`,
    [orderId]
  );

  return {
    orderId: order.id,
    locale: order.locale,
    customerName: order.customer_name,
    phoneE164: order.phone_e164,
    email: order.email,
    governorate: order.governorate,
    city: order.city,
    addressLine1: order.address_line1,
    addressLine2: order.address_line2,
    building: order.building,
    floor: order.floor,
    apartment: order.apartment,
    items: itemRows.map((item) => ({
      productName: item.product_name,
      unitPriceMinor: Number(item.unit_price_minor),
      quantity: Number(item.quantity),
      lineTotalMinor: Number(item.line_total_minor),
    })),
  };
}

export type PaymobWebhookPayment = {
  paymentId: string;
  orderId: string;
  provider: PaymentProvider;
  status: PaymentStatus;
  merchantReference: string;
  providerIntentionId: string | null;
  providerOrderId: string | null;
  providerTransactionId: string | null;
  integrationId: number | null;
  amountMinor: number;
  currency: "EGP";
  orderStatus: OrderStatus;
  orderTotalMinor: number;
  orderCurrency: "EGP";
};

type PaymobWebhookPaymentRow = RowDataPacket & {
  id: string;
  order_id: string;
  provider: PaymentProvider;
  status: PaymentStatus;
  merchant_reference: string;
  provider_intention_id: string | null;
  provider_order_id: string | null;
  provider_transaction_id: string | null;
  integration_id: number | null;
  amount_minor: number;
  currency: "EGP";
  order_status: OrderStatus;
  order_total_minor: number;
  order_currency: "EGP";
};

const WEBHOOK_PAYMENT_SELECT = `SELECT
  p.id,
  p.order_id,
  p.provider,
  p.status,
  p.merchant_reference,
  p.provider_intention_id,
  p.provider_order_id,
  p.provider_transaction_id,
  p.integration_id,
  p.amount_minor,
  p.currency,
  o.status AS order_status,
  o.total_minor AS order_total_minor,
  o.currency AS order_currency
FROM payments p
INNER JOIN orders o ON o.id = p.order_id`;

function toPaymobWebhookPayment(
  row: PaymobWebhookPaymentRow | undefined
): PaymobWebhookPayment | null {
  if (!row) {
    return null;
  }

  return {
    paymentId: row.id,
    orderId: row.order_id,
    provider: row.provider,
    status: row.status,
    merchantReference: row.merchant_reference,
    providerIntentionId: row.provider_intention_id,
    providerOrderId: row.provider_order_id,
    providerTransactionId: row.provider_transaction_id,
    integrationId:
      row.integration_id === null ? null : Number(row.integration_id),
    amountMinor: Number(row.amount_minor),
    currency: row.currency,
    orderStatus: row.order_status,
    orderTotalMinor: Number(row.order_total_minor),
    orderCurrency: row.order_currency,
  };
}

export async function getPaymentByProviderOrderId(
  providerOrderIdInput: string
): Promise<PaymobWebhookPayment | null> {
  const providerOrderId = requireText(
    providerOrderIdInput,
    "Provider order id",
    MAX_PROVIDER_ORDER_ID_LENGTH
  );
  const pool = getDbPool();
  const [rows] = await pool.execute<PaymobWebhookPaymentRow[]>(
    `${WEBHOOK_PAYMENT_SELECT}
     WHERE p.provider_order_id = ?
     LIMIT 1`,
    [providerOrderId]
  );

  return toPaymobWebhookPayment(rows[0]);
}

export async function getPaymentByMerchantReference(
  merchantReferenceInput: string
): Promise<PaymobWebhookPayment | null> {
  const merchantReference = requireText(
    merchantReferenceInput,
    "Merchant reference",
    MAX_MERCHANT_REFERENCE_LENGTH
  );
  const pool = getDbPool();
  const [rows] = await pool.execute<PaymobWebhookPaymentRow[]>(
    `${WEBHOOK_PAYMENT_SELECT}
     WHERE p.merchant_reference = ?
     LIMIT 1`,
    [merchantReference]
  );

  return toPaymobWebhookPayment(rows[0]);
}

/** The order's open Kashier attempt that already has a checkout session. */
export async function getActiveKashierPayment(
  orderIdInput: string
): Promise<PaymobWebhookPayment | null> {
  const orderId = requireUuid(orderIdInput, "Order id");
  const pool = getDbPool();
  const [rows] = await pool.execute<PaymobWebhookPaymentRow[]>(
    `${WEBHOOK_PAYMENT_SELECT}
     WHERE p.order_id = ?
       AND p.provider = 'kashier'
       AND p.status IN ('initiated', 'pending')
       AND p.provider_intention_id IS NOT NULL
     ORDER BY p.attempt_no DESC
     LIMIT 1`,
    [orderId]
  );

  return toPaymobWebhookPayment(rows[0]);
}

export type VerifiedPaymentResultInput = {
  paymentId: string;
  provider?: PaymentProvider;
  providerEventKey: string;
  eventType: string;
  result: PaymentResultStatus;
  providerTransactionId?: string | null;
  providerOrderId?: string | null;
  integrationId?: number | null;
  failureCode?: string | null;
  failureMessage?: string | null;
  ignoreReason?: string | null;
  payload: unknown;
};

/**
 * Applies a provider result after the caller has verified its authenticity.
 * Inserting the event and applying its effects happen in one transaction.
 * The caller must never invoke this for an unverified callback.
 */
export async function applyVerifiedPaymentResult(
  input: VerifiedPaymentResultInput
): Promise<ApplyPaymentResult> {
  const paymentId = requireUuid(input.paymentId, "Payment id");
  const providerEventKey = requireText(
    input.providerEventKey,
    "Provider event key",
    MAX_PROVIDER_EVENT_KEY_LENGTH
  );
  const eventType = requireText(
    input.eventType,
    "Event type",
    MAX_EVENT_TYPE_LENGTH
  );

  if (!isPaymentResultStatus(input.result)) {
    throw new PaymentRepositoryError(
      "INVALID_PAYMENT_INPUT",
      "Payment result is invalid"
    );
  }

  const providerTransactionId = optionalText(
    input.providerTransactionId,
    "Provider transaction id",
    MAX_PROVIDER_TRANSACTION_ID_LENGTH
  );
  const providerOrderId = optionalText(
    input.providerOrderId,
    "Provider order id",
    MAX_PROVIDER_ORDER_ID_LENGTH
  );
  const ignoreReason = optionalText(
    input.ignoreReason,
    "Ignore reason",
    MAX_FAILURE_CODE_LENGTH
  );
  let integrationId: number | null = null;

  if (input.integrationId !== undefined && input.integrationId !== null) {
    if (
      typeof input.integrationId !== "number" ||
      !Number.isInteger(input.integrationId) ||
      input.integrationId < 1 ||
      !Number.isSafeInteger(input.integrationId)
    ) {
      throw new PaymentRepositoryError(
        "INVALID_PAYMENT_INPUT",
        "Integration id is invalid"
      );
    }

    integrationId = input.integrationId;
  }

  if (
    ignoreReason === null &&
    (input.result === "succeeded" || input.result === "refunded") &&
    providerTransactionId === null
  ) {
    throw new PaymentRepositoryError(
      "INVALID_PAYMENT_INPUT",
      "A successful payment result requires a provider transaction id"
    );
  }

  const failureCode = optionalText(
    input.failureCode,
    "Failure code",
    MAX_FAILURE_CODE_LENGTH
  );
  const failureMessage = optionalText(
    input.failureMessage,
    "Failure message",
    MAX_FAILURE_MESSAGE_LENGTH
  );

  let serializedPayload: string;

  try {
    const serialized = JSON.stringify(input.payload);

    if (typeof serialized !== "string") {
      throw new Error("Payload is not serializable");
    }

    serializedPayload = serialized;
  } catch {
    throw new PaymentRepositoryError(
      "INVALID_PAYMENT_INPUT",
      "Event payload must be valid JSON"
    );
  }

  const pool = getDbPool();
  const connection = await pool.getConnection();
  let eventId: number | null = null;

  try {
    await connection.beginTransaction();

    const [identityRows] = await connection.execute<OrderIdRow[]>(
      `SELECT order_id
       FROM payments
       WHERE id = ?
       LIMIT 1`,
      [paymentId]
    );
    const identity = identityRows[0];

    if (!identity) {
      throw new PaymentRepositoryError(
        "PAYMENT_NOT_FOUND",
        "Payment not found"
      );
    }

    // Lock the order and payment before inserting the event. InnoDB takes a
    // shared lock on parent rows for foreign keys, so inserting first and
    // locking later can deadlock when two callbacks arrive together.
    const order = await lockOrder(connection, identity.order_id);
    const payment = await lockPayment(connection, paymentId, identity.order_id);

    if (
      input.provider !== undefined &&
      input.provider !== payment.provider
    ) {
      throw new PaymentRepositoryError(
        "PAYMENT_PROVIDER_ID_CONFLICT",
        "Payment belongs to a different provider"
      );
    }

    if (
      payment.provider_order_id !== null &&
      providerOrderId !== null &&
      payment.provider_order_id !== providerOrderId
    ) {
      throw new PaymentRepositoryError(
        "PAYMENT_PROVIDER_ID_CONFLICT",
        "Payment already has a different provider order id"
      );
    }

    if (
      payment.integration_id !== null &&
      integrationId !== null &&
      Number(payment.integration_id) !== integrationId
    ) {
      throw new PaymentRepositoryError(
        "PAYMENT_PROVIDER_ID_CONFLICT",
        "Payment already has a different integration id"
      );
    }

    try {
      const [eventResult] = await connection.execute(
        `INSERT INTO payment_events (
           payment_id,
           provider,
           provider_event_key,
           event_type,
           provider_transaction_id,
           payload,
           hmac_valid,
           processing_status
         ) VALUES (?, ?, ?, ?, ?, ?, 1, 'received')`,
        [
          paymentId,
          payment.provider,
          providerEventKey,
          eventType,
          providerTransactionId,
          serializedPayload,
        ]
      );

      eventId = Number(
        (eventResult as { insertId?: number | string }).insertId ?? 0
      );

      if (!Number.isSafeInteger(eventId) || eventId < 1) {
        throw new Error("Unable to identify inserted payment event");
      }
    } catch (error) {
      if (
        isDuplicateKeyError(error, "uq_payment_events_provider_event_key")
      ) {
        await rollbackQuietly(connection);

        return {
          outcome: "duplicate",
          paymentId,
          paymentStatus: null,
          orderStatus: null,
          reason: "DUPLICATE_PROVIDER_EVENT",
        };
      }

      throw error;
    }

    let processingStatus: PaymentEventProcessingStatus = "processed";
    let reason: string | null = null;
    let finalPaymentStatus = payment.status;
    let finalOrderStatus = order.status;

    if (ignoreReason !== null) {
      processingStatus = "ignored";
      reason = ignoreReason;
    } else if (input.result === "succeeded") {
      const incomingTransactionId = providerTransactionId as string;

      if (payment.status === "succeeded") {
        if (payment.provider_transaction_id === incomingTransactionId) {
          processingStatus = "ignored";
          reason = "PAYMENT_ALREADY_SUCCEEDED";
        } else {
          processingStatus = "review_required";
          reason = "MULTIPLE_SUCCESSFUL_PAYMENTS";
        }
      } else if (payment.status === "refunded") {
        processingStatus = "review_required";
        reason = "PAYMENT_ALREADY_REFUNDED";
      }

      else {
        // A verified success is authoritative even when an earlier callback
        // already marked this attempt failed/expired/cancelled, for example
        // when the customer retried inside the same Paymob hosted checkout.
        // Never downgrade an already succeeded/refunded payment; unexpected
        // additional successful transactions are still flagged for review.
        const [transactionRows] = await connection.execute<ExistingIdRow[]>(
          `SELECT id
           FROM payments
           WHERE provider_transaction_id = ? AND id <> ?
           LIMIT 1
           FOR UPDATE`,
          [incomingTransactionId, paymentId]
        );

        if (transactionRows.length > 0) {
          processingStatus = "review_required";
          reason = "TRANSACTION_ALREADY_RECORDED";
        } else {
          const [otherSuccessRows] = await connection.execute<ExistingIdRow[]>(
            `SELECT id
             FROM payments
             WHERE order_id = ? AND status = 'succeeded' AND id <> ?
             LIMIT 1
             FOR UPDATE`,
            [order.id, paymentId]
          );
          const hasOtherSuccess = otherSuccessRows.length > 0;

          const [paymentUpdate] = await connection.execute(
            `UPDATE payments
             SET
               status = 'succeeded',
               provider_transaction_id = ?,
               provider_order_id = COALESCE(provider_order_id, ?),
               integration_id = COALESCE(integration_id, ?),
               failure_code = NULL,
               failure_message = NULL,
               processed_at = UTC_TIMESTAMP(3)
             WHERE id = ? AND status = ?`,
            [
              incomingTransactionId,
              providerOrderId,
              integrationId,
              paymentId,
              payment.status,
            ]
          );

          if (
            "affectedRows" in paymentUpdate &&
            Number(paymentUpdate.affectedRows) !== 1
          ) {
            throw new PaymentRepositoryError(
              "PAYMENT_STATE_CONFLICT",
              "Payment changed while applying a successful result"
            );
          }

          finalPaymentStatus = "succeeded";

          if (hasOtherSuccess) {
            processingStatus = "review_required";
            reason = "MULTIPLE_SUCCESSFUL_PAYMENTS";
          } else if (order.status !== "pending_payment") {
            processingStatus = "review_required";
            reason = "SUCCESS_FOR_NON_PAYABLE_ORDER";
          } else {
            const [orderUpdate] = await connection.execute(
              `UPDATE orders
               SET status = 'paid', paid_at = COALESCE(paid_at, UTC_TIMESTAMP(3))
               WHERE id = ? AND status = 'pending_payment'`,
              [order.id]
            );

            if (
              "affectedRows" in orderUpdate &&
              Number(orderUpdate.affectedRows) !== 1
            ) {
              throw new PaymentRepositoryError(
                "PAYMENT_STATE_CONFLICT",
                "Order changed while applying a successful result"
              );
            }

            finalOrderStatus = "paid";
          }
        }
      }
    }
    else if (input.result === "refunded") {
      if (payment.status !== "succeeded") {
        processingStatus = "review_required";
        reason = "REFUND_FOR_NON_SUCCEEDED_PAYMENT";
      } else if (order.status !== "paid") {
        processingStatus = "review_required";
        reason = "REFUND_FOR_NON_PAID_ORDER";
      } else if (!canTransitionPayment(payment.status, "refunded")) {
        processingStatus = "review_required";
        reason = "PAYMENT_TRANSITION_NOT_ALLOWED";
      } else {
        const [otherSuccessRows] = await connection.execute<ExistingIdRow[]>(
          `SELECT id
           FROM payments
           WHERE order_id = ? AND status = 'succeeded' AND id <> ?
           LIMIT 1
           FOR UPDATE`,
          [order.id, paymentId]
        );

        const [paymentUpdate] = await connection.execute(
          `UPDATE payments
           SET
             status = 'refunded',
             processed_at = UTC_TIMESTAMP(3)
           WHERE id = ? AND status = 'succeeded'`,
          [paymentId]
        );

        if (
          "affectedRows" in paymentUpdate &&
          Number(paymentUpdate.affectedRows) !== 1
        ) {
          throw new PaymentRepositoryError(
            "PAYMENT_STATE_CONFLICT",
            "Payment changed while applying a refund"
          );
        }

        finalPaymentStatus = "refunded";

        if (otherSuccessRows.length === 0) {
          const [orderUpdate] = await connection.execute(
            `UPDATE orders
             SET status = 'refunded'
             WHERE id = ? AND status = 'paid'`,
            [order.id]
          );

          if (
            "affectedRows" in orderUpdate &&
            Number(orderUpdate.affectedRows) !== 1
          ) {
            throw new PaymentRepositoryError(
              "PAYMENT_STATE_CONFLICT",
              "Order changed while applying a refund"
            );
          }

          finalOrderStatus = "refunded";
        }
      }
    } else {
      if (payment.status === "succeeded" || order.status === "paid") {
        processingStatus = "ignored";
        reason = "PAYMENT_ALREADY_SUCCEEDED";
      } else if (!isActivePaymentStatus(payment.status)) {
        processingStatus = "ignored";
        reason = "PAYMENT_ALREADY_TERMINAL";
      } else if (!canTransitionPayment(payment.status, input.result)) {
        processingStatus = "review_required";
        reason = "PAYMENT_TRANSITION_NOT_ALLOWED";
      } else {
        let transactionIdToStore = providerTransactionId;

        if (transactionIdToStore !== null) {
          const [transactionRows] = await connection.execute<ExistingIdRow[]>(
            `SELECT id
             FROM payments
             WHERE provider_transaction_id = ? AND id <> ?
             LIMIT 1
             FOR UPDATE`,
            [transactionIdToStore, paymentId]
          );

          if (transactionRows.length > 0) {
            transactionIdToStore = null;
          }
        }

        const [paymentUpdate] = await connection.execute(
          `UPDATE payments
           SET
             status = ?,
             provider_transaction_id = COALESCE(provider_transaction_id, ?),
             provider_order_id = COALESCE(provider_order_id, ?),
             integration_id = COALESCE(integration_id, ?),
             failure_code = ?,
             failure_message = ?,
             processed_at = UTC_TIMESTAMP(3)
           WHERE id = ? AND status = ?`,
          [
            input.result,
            transactionIdToStore,
            providerOrderId,
            integrationId,
            failureCode,
            failureMessage,
            paymentId,
            payment.status,
          ]
        );

        if (
          "affectedRows" in paymentUpdate &&
          Number(paymentUpdate.affectedRows) !== 1
        ) {
          throw new PaymentRepositoryError(
            "PAYMENT_STATE_CONFLICT",
            "Payment changed while applying a failed result"
          );
        }

        finalPaymentStatus = input.result;
      }
    }

    await connection.execute(
      `UPDATE payment_events
       SET
         processing_status = ?,
         error_message = ?,
         processed_at = UTC_TIMESTAMP(3)
       WHERE id = ?`,
      [processingStatus, reason, eventId]
    );

    await connection.commit();

    return {
      outcome:
        processingStatus === "processed"
          ? "applied"
          : processingStatus === "ignored"
            ? "ignored"
            : processingStatus === "review_required"
              ? "review_required"
              : "applied",
      paymentId,
      paymentStatus: finalPaymentStatus,
      orderStatus: finalOrderStatus,
      reason,
    };
  } catch (error) {
    await rollbackQuietly(connection);
    throw error;
  } finally {
    connection.release();
  }
}

export async function getOrderPaymentView(
  orderIdInput: string
): Promise<OrderPaymentView | null> {
  const orderId = requireUuid(orderIdInput, "Order id");
  const pool = getDbPool();
  const [orderRows] = await pool.execute<
    (RowDataPacket & {
      order_number: string;
      status: OrderStatus;
      payment_method: PaymentMethod;
      total_minor: number;
      currency: "EGP";
    })[]
  >(
    `SELECT order_number, status, payment_method, total_minor, currency
     FROM orders
     WHERE id = ?
     LIMIT 1`,
    [orderId]
  );
  const order = orderRows[0];

  if (!order) {
    return null;
  }

  const [paymentRows] = await pool.execute<
    (RowDataPacket & { status: PaymentStatus })[]
  >(
    `SELECT status
     FROM payments
     WHERE order_id = ?
     ORDER BY attempt_no DESC`,
    [orderId]
  );

  let paymentPhase: PaymentPhase;

  if (order.status === "paid") {
    paymentPhase = "confirmed";
  } else if (paymentRows.some((row) => isActivePaymentStatus(row.status))) {
    paymentPhase = "pending";
  } else if (paymentRows.some((row) => row.status === "succeeded")) {
    paymentPhase = "pending";
  } else if (
    paymentRows.some(
      (row) =>
        row.status === "failed" ||
        row.status === "expired" ||
        row.status === "cancelled"
    )
  ) {
    paymentPhase = "failed";
  } else {
    paymentPhase = "not_started";
  }

  return {
    orderNumber: order.order_number,
    orderStatus: order.status,
    totalMinor: Number(order.total_minor),
    currency: order.currency,
    paymentMethod: order.payment_method,
    paymentPhase,
  };
}
