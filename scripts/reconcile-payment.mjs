#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

import mysql from "mysql2/promise";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REJECTION_STATUSES = new Set([408, 429]);

export class ReconciliationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ReconciliationError";
  }
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readPositiveIdentifier(value, label) {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    return String(value);
  }

  if (
    typeof value === "string" &&
    /^[1-9]\d*$/.test(value.trim()) &&
    value.trim().length <= 100
  ) {
    return value.trim();
  }

  throw new ReconciliationError(`Invalid ${label}`);
}

function readPositiveInteger(value, label) {
  const identifier = readPositiveIdentifier(value, label);
  const numeric = Number(identifier);

  if (!Number.isSafeInteger(numeric) || numeric < 1) {
    throw new ReconciliationError(`Invalid ${label}`);
  }

  return numeric;
}

export function isDefiniteRejectionStatus(status) {
  return (
    Number.isInteger(status) &&
    status >= 400 &&
    status < 500 &&
    !REJECTION_STATUSES.has(status)
  );
}

export function validateRejectionEvidence({
  payment,
  order,
  httpStatus,
}) {
  if (!isDefiniteRejectionStatus(httpStatus)) {
    throw new ReconciliationError(
      "Rejection evidence must be an HTTP 4xx status other than 408/429"
    );
  }

  if (!payment || !order || payment.order_id !== order.id) {
    throw new ReconciliationError("Payment and order context is invalid");
  }

  if (!["initiated", "pending"].includes(payment.status)) {
    throw new ReconciliationError("Payment attempt is not active");
  }

  if (order.status !== "pending_payment") {
    throw new ReconciliationError("Order is not awaiting payment");
  }

  const forbiddenFields = [
    "provider_intention_id",
    "provider_order_id",
    "provider_client_secret",
    "provider_transaction_id",
  ];

  for (const field of forbiddenFields) {
    if (payment[field] !== null && payment[field] !== undefined) {
      throw new ReconciliationError(
        `Payment already has ${field}; authoritative inquiry is required`
      );
    }
  }

  return {
    decision: "failed",
    failureCode: `PAYMOB_REJECTED_${httpStatus}`,
    failureMessage: `Payment provider rejected the intention request (HTTP ${httpStatus})`,
  };
}

export function validateInquiryDecision({
  inquiry,
  payment,
  order,
  configuredIntegrationIds,
}) {
  if (!isRecord(inquiry)) {
    throw new ReconciliationError("Inquiry response is not an object");
  }

  const orderRecord = inquiry.order;

  if (!isRecord(orderRecord)) {
    throw new ReconciliationError("Inquiry response is missing order data");
  }

  const transactionId = readPositiveIdentifier(
    inquiry.id,
    "transaction id"
  );
  const providerOrderId = readPositiveIdentifier(
    orderRecord.id,
    "provider order id"
  );
  const merchantReference = orderRecord.merchant_order_id;

  if (
    typeof merchantReference !== "string" ||
    merchantReference.trim() !== payment.merchant_reference
  ) {
    throw new ReconciliationError("Merchant reference does not match");
  }

  if (
    payment.provider_order_id !== null &&
    String(payment.provider_order_id) !== providerOrderId
  ) {
    throw new ReconciliationError("Provider order id does not match");
  }

  if (
    typeof inquiry.amount_cents !== "number" ||
    !Number.isSafeInteger(inquiry.amount_cents) ||
    inquiry.amount_cents < 1 ||
    inquiry.amount_cents !== Number(payment.amount_minor) ||
    inquiry.amount_cents !== Number(order.total_minor)
  ) {
    throw new ReconciliationError("Amount does not match");
  }

  if (
    inquiry.currency !== "EGP" ||
    payment.currency !== "EGP" ||
    order.currency !== "EGP"
  ) {
    throw new ReconciliationError("Currency does not match");
  }

  const integrationId = readPositiveInteger(
    inquiry.integration_id,
    "integration id"
  );

  if (
    payment.integration_id !== null &&
    Number(payment.integration_id) !== integrationId
  ) {
    throw new ReconciliationError("Integration id does not match");
  }

  if (
    payment.integration_id === null &&
    (!Array.isArray(configuredIntegrationIds) ||
      !configuredIntegrationIds.includes(integrationId))
  ) {
    throw new ReconciliationError(
      "Integration id is not in PAYMOB_INTEGRATION_IDS"
    );
  }

  if (
    typeof inquiry.pending !== "boolean" ||
    typeof inquiry.success !== "boolean"
  ) {
    throw new ReconciliationError("Inquiry status flags are invalid");
  }

  if (inquiry.pending) {
    return { decision: "pending", transactionId };
  }

  if (inquiry.is_refunded === true || inquiry.is_voided === true) {
    return { decision: "review", transactionId };
  }

  if (inquiry.success) {
    return {
      decision: "succeeded",
      transactionId,
      providerOrderId,
      integrationId,
    };
  }

  return {
    decision: "failed",
    transactionId,
    failureCode: "RECONCILED_NO_SUCCESS",
    failureMessage: "Verified via Paymob transaction inquiry",
  };
}

export function parseCliArgs(argv) {
  const args = {
    paymentId: null,
    inquiryFile: null,
    fetchInquiry: false,
    rejectedHttpStatus: null,
    apply: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (token === "--apply") {
      args.apply = true;
    } else if (token === "--fetch-inquiry") {
      args.fetchInquiry = true;
    } else if (token === "--payment-id") {
      args.paymentId = argv[++index] ?? null;
    } else if (token === "--inquiry-file") {
      args.inquiryFile = argv[++index] ?? null;
    } else if (token === "--rejected-http-status") {
      const value = argv[++index] ?? "";
      args.rejectedHttpStatus = /^\d{3}$/.test(value) ? Number(value) : NaN;
    } else {
      throw new ReconciliationError(`Unknown argument: ${token}`);
    }
  }

  if (!UUID_PATTERN.test(args.paymentId ?? "")) {
    throw new ReconciliationError("--payment-id must be a valid UUID");
  }

  const modes = [
    Boolean(args.inquiryFile),
    args.fetchInquiry,
    args.rejectedHttpStatus !== null,
  ].filter(Boolean).length;

  if (modes !== 1) {
    throw new ReconciliationError(
      "Choose exactly one of --inquiry-file, --fetch-inquiry, or --rejected-http-status"
    );
  }

  if (args.fetchInquiry && args.inquiryFile) {
    throw new ReconciliationError("Inquiry modes are mutually exclusive");
  }

  return args;
}

export async function fetchPaymobInquiry(merchantReference) {
  const apiKey = process.env.PAYMOB_API_KEY;

  if (typeof apiKey !== "string" || apiKey.trim().length === 0) {
    throw new ReconciliationError(
      "PAYMOB_API_KEY is required for --fetch-inquiry"
    );
  }

  const signal = AbortSignal.timeout(15_000);
  const authResponse = await fetch("https://accept.paymob.com/api/auth/tokens", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ api_key: apiKey }),
    signal,
  });

  if (!authResponse.ok) {
    throw new ReconciliationError(
      `Paymob authentication request failed (HTTP ${authResponse.status})`
    );
  }

  const authBody = await authResponse.json();
  const authToken = isRecord(authBody) ? authBody.token : null;

  if (typeof authToken !== "string" || authToken.trim().length === 0) {
    throw new ReconciliationError("Paymob authentication response was invalid");
  }

  const inquiryResponse = await fetch(
    "https://accept.paymob.com/api/ecommerce/orders/transaction_inquiry",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        auth_token: authToken,
        merchant_order_id: merchantReference,
      }),
      signal,
    }
  );

  if (!inquiryResponse.ok) {
    throw new ReconciliationError(
      `Paymob transaction inquiry failed (HTTP ${inquiryResponse.status})`
    );
  }

  const inquiry = await inquiryResponse.json();

  if (!isRecord(inquiry)) {
    throw new ReconciliationError("Paymob transaction inquiry was invalid");
  }

  return inquiry;
}

function parseConfiguredIntegrationIds() {
  const raw = process.env.PAYMOB_INTEGRATION_IDS ?? "";
  const ids = raw
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map((part) => (/^[1-9]\d*$/.test(part) ? Number(part) : NaN));

  if (ids.length === 0 || ids.some((id) => !Number.isSafeInteger(id))) {
    throw new ReconciliationError(
      "PAYMOB_INTEGRATION_IDS must contain positive integer IDs"
    );
  }

  return ids;
}

async function createDbConnection() {
  const required = [
    "DB_HOST",
    "DB_NAME",
    "DB_USER",
    "DB_PASSWORD",
  ];

  for (const name of required) {
    if (!process.env[name]) {
      throw new ReconciliationError(`${name} is required`);
    }
  }

  return mysql.createPool({
    connectionLimit: 1,
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 3306),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    charset: "utf8mb4",
  });
}

async function loadPaymentContext(pool, paymentId, lock) {
  const suffix = lock ? " FOR UPDATE" : "";
  const [rows] = await pool.execute(
    `SELECT
       p.id,
       p.order_id,
       p.status,
       p.merchant_reference,
       p.provider_intention_id,
       p.provider_order_id,
       p.provider_client_secret,
       p.provider_transaction_id,
       p.integration_id,
       p.amount_minor,
       p.currency,
       p.failure_code,
       p.failure_message,
       o.status AS order_status,
       o.total_minor AS order_total_minor,
       o.currency AS order_currency
     FROM payments p
     JOIN orders o ON o.id = p.order_id
     WHERE p.id = ?${suffix}`,
    [paymentId]
  );

  const row = rows[0];

  if (!row) {
    throw new ReconciliationError("Payment not found");
  }

  const payment = {
    id: row.id,
    order_id: row.order_id,
    status: row.status,
    merchant_reference: row.merchant_reference,
    provider_intention_id: row.provider_intention_id,
    provider_order_id: row.provider_order_id,
    provider_client_secret: row.provider_client_secret,
    provider_transaction_id: row.provider_transaction_id,
    integration_id:
      row.integration_id === null ? null : Number(row.integration_id),
    amount_minor: Number(row.amount_minor),
    currency: row.currency,
    failure_code: row.failure_code,
    failure_message: row.failure_message,
  };
  const order = {
    id: row.order_id,
    status: row.order_status,
    total_minor: Number(row.order_total_minor),
    currency: row.order_currency,
  };

  return { payment, order };
}

async function lockOrderAndPayment(connection, paymentId) {
  const [identityRows] = await connection.execute(
    "SELECT order_id FROM payments WHERE id = ? LIMIT 1",
    [paymentId]
  );

  if (!identityRows[0]) {
    throw new ReconciliationError("Payment not found");
  }

  await connection.execute(
    "SELECT id FROM orders WHERE id = ? FOR UPDATE",
    [identityRows[0].order_id]
  );
  await connection.execute(
    "SELECT id FROM payments WHERE id = ? FOR UPDATE",
    [paymentId]
  );

  return loadPaymentContext(connection, paymentId, false);
}

async function insertReconciliationEvent(
  connection,
  {
    paymentId,
    eventKey,
    transactionId,
    payload,
    processingStatus,
    errorMessage,
    hmacValid,
  }
) {
  await connection.execute(
    `INSERT INTO payment_events (
       payment_id,
       provider,
       provider_event_key,
       event_type,
       provider_transaction_id,
       payload,
       hmac_valid,
       processing_status,
       error_message,
       processed_at
     ) VALUES (?, 'paymob', ?, 'RECONCILIATION', ?, ?, ?, ?, ?, UTC_TIMESTAMP(3))
     ON DUPLICATE KEY UPDATE id = id`,
    [
      paymentId,
      eventKey,
      transactionId,
      JSON.stringify(payload),
      hmacValid,
      processingStatus,
      errorMessage,
    ]
  );
}

async function applyFailureDecision(pool, paymentId, validation, eventKey, payload) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const { payment, order } = await lockOrderAndPayment(connection, paymentId);

    if (
      payment.status === "failed" &&
      payment.failure_code === validation.failureCode &&
      payment.provider_transaction_id === null
    ) {
      await connection.commit();
      return { outcome: "already_reconciled" };
    }

    if (!["initiated", "pending"].includes(payment.status)) {
      throw new ReconciliationError("Payment attempt is no longer active");
    }

    if (order.status !== "pending_payment") {
      throw new ReconciliationError("Order is not awaiting payment");
    }

    if (payment.provider_transaction_id !== null) {
      throw new ReconciliationError(
        "Payment already has a provider transaction id"
      );
    }

    if (validation.failureCode.startsWith("PAYMOB_REJECTED_")) {
      for (const field of [
        "provider_intention_id",
        "provider_order_id",
        "provider_client_secret",
      ]) {
        if (payment[field] !== null) {
          throw new ReconciliationError(
            `Payment already has ${field}; authoritative inquiry is required`
          );
        }
      }
    }

    const [result] = await connection.execute(
      `UPDATE payments
       SET
         status = 'failed',
         failure_code = ?,
         failure_message = ?,
         processed_at = UTC_TIMESTAMP(3)
       WHERE id = ? AND status = ? AND provider_transaction_id IS NULL`,
      [
        validation.failureCode,
        validation.failureMessage,
        paymentId,
        payment.status,
      ]
    );

    if (!("affectedRows" in result) || Number(result.affectedRows) !== 1) {
      throw new ReconciliationError(
        "Payment changed while applying reconciliation"
      );
    }

    await insertReconciliationEvent(connection, {
      paymentId,
      eventKey,
      transactionId: payload.transactionId ?? null,
      payload,
      processingStatus: "processed",
      errorMessage: null,
      hmacValid: 0,
    });

    await connection.commit();
    return { outcome: "failed_applied" };
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

async function applySuccessDecision(
  pool,
  paymentId,
  validation,
  configuredIntegrationIds
) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const { payment, order } = await lockOrderAndPayment(connection, paymentId);
    const eventKey = `paymob:reconcile:transaction:${validation.transactionId}:succeeded`;
    const payload = {
      provider: "paymob",
      type: "TRANSACTION_INQUIRY",
      transaction: {
        id: validation.transactionId,
        orderId: validation.providerOrderId,
        merchantReference: payment.merchant_reference,
        amountMinor: payment.amount_minor,
        currency: payment.currency,
        integrationId: validation.integrationId,
        result: "succeeded",
      },
    };

    if (payment.status === "succeeded") {
      if (payment.provider_transaction_id === validation.transactionId) {
        await connection.commit();
        return { outcome: "already_reconciled" };
      }

      await insertReconciliationEvent(connection, {
        paymentId,
        eventKey,
        transactionId: validation.transactionId,
        payload,
        processingStatus: "review_required",
        errorMessage: "MULTIPLE_SUCCESSFUL_PAYMENTS",
        hmacValid: 0,
      });
      await connection.commit();
      return { outcome: "review_required" };
    }

    if (
      payment.provider_transaction_id !== null &&
      payment.provider_transaction_id !== validation.transactionId
    ) {
      throw new ReconciliationError(
        "Payment already has a different provider transaction id"
      );
    }

    const [transactionRows] = await connection.execute(
      `SELECT id
       FROM payments
       WHERE provider_transaction_id = ? AND id <> ?
       LIMIT 1 FOR UPDATE`,
      [validation.transactionId, paymentId]
    );
    const [otherSuccessRows] = await connection.execute(
      `SELECT id
       FROM payments
       WHERE order_id = ? AND status = 'succeeded' AND id <> ?
       LIMIT 1 FOR UPDATE`,
      [order.id, paymentId]
    );

    if (
      transactionRows.length > 0 ||
      otherSuccessRows.length > 0 ||
      order.status !== "pending_payment" ||
      payment.status === "refunded"
    ) {
      await insertReconciliationEvent(connection, {
        paymentId,
        eventKey,
        transactionId: validation.transactionId,
        payload,
        processingStatus: "review_required",
        errorMessage:
          transactionRows.length > 0
            ? "TRANSACTION_ALREADY_RECORDED"
            : otherSuccessRows.length > 0 || order.status !== "pending_payment"
              ? "SUCCESS_FOR_NON_PAYABLE_ORDER"
              : "PAYMENT_ALREADY_REFUNDED",
        hmacValid: 0,
      });
      await connection.commit();
      return { outcome: "review_required" };
    }

    if (!configuredIntegrationIds.includes(validation.integrationId)) {
      throw new ReconciliationError(
        "Integration id is not in PAYMOB_INTEGRATION_IDS"
      );
    }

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
        validation.transactionId,
        validation.providerOrderId,
        validation.integrationId,
        paymentId,
        payment.status,
      ]
    );

    if (
      !("affectedRows" in paymentUpdate) ||
      Number(paymentUpdate.affectedRows) !== 1
    ) {
      throw new ReconciliationError(
        "Payment changed while recording a successful result"
      );
    }

    const [orderUpdate] = await connection.execute(
      `UPDATE orders
       SET status = 'paid', paid_at = COALESCE(paid_at, UTC_TIMESTAMP(3))
       WHERE id = ? AND status = 'pending_payment'`,
      [order.id]
    );

    if (
      !("affectedRows" in orderUpdate) ||
      Number(orderUpdate.affectedRows) !== 1
    ) {
      throw new ReconciliationError(
        "Order changed while recording a successful result"
      );
    }

    await insertReconciliationEvent(connection, {
      paymentId,
      eventKey,
      transactionId: validation.transactionId,
      payload,
      processingStatus: "processed",
      errorMessage: null,
      hmacValid: 0,
    });

    await connection.commit();
    return { outcome: "succeeded_applied" };
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const pool = await createDbConnection();

  try {
    const { payment, order } = await loadPaymentContext(
      pool,
      args.paymentId,
      false
    );

    if (args.rejectedHttpStatus !== null) {
      const validation = validateRejectionEvidence({
        payment,
        order,
        httpStatus: args.rejectedHttpStatus,
      });
      const eventKey = `paymob:rejected:attempt:${payment.id}:http_${args.rejectedHttpStatus}`;
      const payload = {
        provider: "paymob",
        type: "REJECTION_EVIDENCE",
        httpStatus: args.rejectedHttpStatus,
        source: "server-log",
        failureCode: validation.failureCode,
      };

      if (!args.apply) {
        console.log(
          `DRY_RUN payment=${payment.id} decision=failed failureCode=${validation.failureCode}`
        );
        return;
      }

      const result = await applyFailureDecision(
        pool,
        payment.id,
        validation,
        eventKey,
        payload
      );
      console.log(
        `APPLIED payment=${payment.id} decision=failed outcome=${result.outcome}`
      );
      return;
    }

    const configuredIntegrationIds = parseConfiguredIntegrationIds();
    const inquiry = args.inquiryFile
      ? JSON.parse(await readFile(args.inquiryFile, "utf8"))
      : await fetchPaymobInquiry(payment.merchant_reference);
    const validation = validateInquiryDecision({
      inquiry,
      payment,
      order,
      configuredIntegrationIds,
    });

    if (validation.decision === "pending") {
      console.log(
        `NO_CHANGE payment=${payment.id} decision=pending transaction=${validation.transactionId}`
      );
      return;
    }

    if (validation.decision === "review") {
      console.log(
        `NO_CHANGE payment=${payment.id} decision=review_required transaction=${validation.transactionId}`
      );
      return;
    }

    if (validation.decision === "succeeded") {
      if (!args.apply) {
        console.log(
          `DRY_RUN payment=${payment.id} decision=succeeded transaction=${validation.transactionId}`
        );
        return;
      }

      const result = await applySuccessDecision(
        pool,
        payment.id,
        validation,
        configuredIntegrationIds
      );
      console.log(
        `APPLIED payment=${payment.id} decision=succeeded outcome=${result.outcome}`
      );
      return;
    }

    const eventKey = `paymob:reconcile:transaction:${validation.transactionId}:failed`;
    const payload = {
      provider: "paymob",
      type: "TRANSACTION_INQUIRY",
      transaction: {
        id: validation.transactionId,
        merchantReference: payment.merchant_reference,
        amountMinor: payment.amount_minor,
        currency: payment.currency,
        result: "failed",
      },
    };

    if (!args.apply) {
      console.log(
        `DRY_RUN payment=${payment.id} decision=failed transaction=${validation.transactionId}`
      );
      return;
    }

    const result = await applyFailureDecision(
      pool,
      payment.id,
      validation,
      eventKey,
      payload
    );
    console.log(
      `APPLIED payment=${payment.id} decision=failed outcome=${result.outcome}`
    );
  } finally {
    await pool.end();
  }
}

const isEntryPoint =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint) {
  main().catch((error) => {
    const message =
      error instanceof ReconciliationError
        ? error.message
        : error instanceof SyntaxError
          ? "Inquiry file is not valid JSON"
          : "Reconciliation failed";

    console.error(`[reconcile-payment] ${message}`);
    process.exitCode = 1;
  });
}
