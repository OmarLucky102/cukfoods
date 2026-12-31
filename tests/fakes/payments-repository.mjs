import { randomUUID } from "node:crypto";

export class PaymentRepositoryError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "PaymentRepositoryError";
    this.code = code;
  }
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACTIVE_STATUSES = new Set(["initiated", "pending"]);

const state = {
  orders: new Map(),
  payments: new Map(),
  events: [],
  eventKeys: new Set(),
};

function now() {
  return new Date();
}

function clonePayment(payment) {
  return {
    paymentId: payment.id,
    orderId: payment.orderId,
    attemptNo: payment.attemptNo,
    provider: payment.provider ?? "paymob",
    status: payment.status,
    merchantReference: payment.merchantReference,
    providerIntentionId: payment.providerIntentionId,
    providerOrderId: payment.providerOrderId,
    providerClientSecret: payment.providerClientSecret,
    integrationId: payment.integrationId,
    method: payment.method,
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    updatedAt: payment.updatedAt,
  };
}

function requireUuid(value, label) {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw new PaymentRepositoryError(
      "INVALID_PAYMENT_INPUT",
      `${label} is invalid`
    );
  }

  return value;
}

function getOrderForPayment(payment) {
  return state.orders.get(payment.orderId) ?? null;
}

function toWebhookPayment(payment) {
  const order = getOrderForPayment(payment);

  if (!order) {
    return null;
  }

  return {
    paymentId: payment.id,
    orderId: payment.orderId,
    provider: payment.provider ?? "paymob",
    status: payment.status,
    merchantReference: payment.merchantReference,
    providerIntentionId: payment.providerIntentionId,
    providerOrderId: payment.providerOrderId,
    providerTransactionId: payment.providerTransactionId,
    integrationId: payment.integrationId,
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    orderStatus: order.status,
    orderTotalMinor: order.totalMinor,
    orderCurrency: "EGP",
  };
}

export function __resetPayments() {
  state.orders.clear();
  state.payments.clear();
  state.events = [];
  state.eventKeys.clear();
}

export function __seedOrder({
  orderId = randomUUID(),
  status = "pending_payment",
  paymentMethod = "online",
  totalMinor = 24500,
  expiresAt = null,
  locale = "en",
  customerName = "Test Customer",
  phoneE164 = "+201012345678",
  email = "test@example.com",
  governorate = "Cairo",
  city = "Nasr City",
  addressLine1 = "1 Test Street",
  items = [
    {
      productName: "Chicken Pane",
      unitPriceMinor: totalMinor,
      quantity: 1,
      lineTotalMinor: totalMinor,
    },
  ],
} = {}) {
  const order = {
    id: orderId,
    orderNumber: `CUK-TEST-${orderId.slice(0, 8).toUpperCase()}`,
    locale,
    customerName,
    phoneE164,
    email,
    governorate,
    city,
    addressLine1,
    addressLine2: null,
    building: null,
    floor: null,
    apartment: null,
    items,
    status,
    paymentMethod,
    totalMinor,
    currency: "EGP",
    expiresAt,
    paidAt: status === "paid" ? now() : null,
  };

  state.orders.set(orderId, order);
  return order;
}

export function __seedPayment({
  paymentId = randomUUID(),
  orderId,
  attemptNo = 1,
  provider = "paymob",
  status = "pending",
  merchantReference = `CUKPAY-${randomUUID().replaceAll("-", "")}`,
  providerIntentionId = null,
  providerOrderId = null,
  providerClientSecret = null,
  providerTransactionId = null,
  integrationId = null,
  method = null,
  failureCode = null,
  failureMessage = null,
  amountMinor = null,
  updatedAt = now(),
} = {}) {
  const order = state.orders.get(orderId);

  if (!order) {
    throw new Error("Seed an order before seeding a payment");
  }

  const payment = {
    id: paymentId,
    orderId,
    attemptNo,
    provider,
    status,
    merchantReference,
    providerIntentionId,
    providerOrderId,
    providerClientSecret,
    providerTransactionId,
    integrationId,
    method,
    amountMinor: amountMinor ?? order.totalMinor,
    currency: "EGP",
    failureCode,
    failureMessage,
    processedAt: null,
    createdAt: updatedAt,
    updatedAt,
  };

  state.payments.set(paymentId, payment);
  return payment;
}

export function __getOrder(orderId) {
  const order = state.orders.get(orderId);
  return order ? { ...order } : null;
}

export function __setOrderStatus(orderId, status) {
  const order = state.orders.get(orderId);

  if (!order) {
    throw new Error("Order not found");
  }

  order.status = status;

  if (status === "paid" && order.paidAt === null) {
    order.paidAt = now();
  }
}

export function __getPayment(paymentId) {
  const payment = state.payments.get(paymentId);
  return payment ? { ...payment } : null;
}

export function __getPaymentsForOrder(orderId) {
  return [...state.payments.values()]
    .filter((payment) => payment.orderId === orderId)
    .sort((a, b) => a.attemptNo - b.attemptNo)
    .map((payment) => ({ ...payment }));
}

export function __setPaymentUpdatedAt(paymentId, date) {
  const payment = state.payments.get(paymentId);

  if (!payment) {
    throw new Error("Payment not found");
  }

  payment.updatedAt = date;
}

export function __events() {
  return state.events.map((event) => ({ ...event }));
}

export async function allocatePaymentAttempt(orderIdInput, providerInput) {
  const orderId = requireUuid(orderIdInput, "Order id");
  const provider = providerInput ?? "paymob";

  if (provider !== "paymob" && provider !== "kashier") {
    throw new PaymentRepositoryError(
      "INVALID_PAYMENT_INPUT",
      "Payment provider is invalid"
    );
  }

  const order = state.orders.get(orderId);

  if (!order) {
    throw new PaymentRepositoryError("ORDER_NOT_FOUND", "Order not found");
  }

  if (order.expiresAt !== null && order.expiresAt <= now()) {
    throw new PaymentRepositoryError("ORDER_EXPIRED", "Order has expired");
  }

  if (order.status !== "pending_payment" || order.paymentMethod !== "online") {
    throw new PaymentRepositoryError(
      "ORDER_NOT_PAYABLE",
      "Order is not awaiting payment"
    );
  }

  const orderPayments = [...state.payments.values()].filter(
    (payment) => payment.orderId === orderId
  );

  if (orderPayments.some((payment) => payment.status === "succeeded")) {
    throw new PaymentRepositoryError(
      "PAYMENT_STATE_CONFLICT",
      "Order already has a successful payment"
    );
  }

  const activePayments = orderPayments.filter((payment) =>
    ACTIVE_STATUSES.has(payment.status)
  );

  if (activePayments.length > 1) {
    throw new PaymentRepositoryError(
      "PAYMENT_STATE_CONFLICT",
      "Order has more than one active payment attempt"
    );
  }

  if (activePayments.length === 1) {
    return {
      attempt: clonePayment(activePayments[0]),
      created: false,
    };
  }

  const nextAttemptNo =
    Math.max(0, ...orderPayments.map((payment) => payment.attemptNo)) + 1;
  const payment = {
    id: randomUUID(),
    orderId,
    attemptNo: nextAttemptNo,
    provider,
    status: "initiated",
    merchantReference: `CUKPAY-${randomUUID().replaceAll("-", "")}`,
    providerIntentionId: null,
    providerOrderId: null,
    providerClientSecret: null,
    providerTransactionId: null,
    integrationId: null,
    method: null,
    amountMinor: order.totalMinor,
    currency: "EGP",
    failureCode: null,
    failureMessage: null,
    processedAt: null,
    createdAt: now(),
    updatedAt: now(),
  };

  state.payments.set(payment.id, payment);

  return { attempt: clonePayment(payment), created: true };
}

export async function claimPaymentAttemptForIntention(paymentIdInput) {
  const paymentId = requireUuid(paymentIdInput, "Payment id");
  const payment = state.payments.get(paymentId);

  if (!payment) {
    throw new PaymentRepositoryError("PAYMENT_NOT_FOUND", "Payment not found");
  }

  const order = state.orders.get(payment.orderId);

  if (!order) {
    throw new PaymentRepositoryError("ORDER_NOT_FOUND", "Order not found");
  }

  if (order.expiresAt !== null && order.expiresAt <= now()) {
    throw new PaymentRepositoryError("ORDER_EXPIRED", "Order has expired");
  }

  if (order.status !== "pending_payment") {
    throw new PaymentRepositoryError(
      "ORDER_NOT_PAYABLE",
      "Order is not awaiting payment"
    );
  }

  if (!ACTIVE_STATUSES.has(payment.status)) {
    throw new PaymentRepositoryError(
      "PAYMENT_NOT_ACTIVE",
      "Payment attempt is no longer active"
    );
  }

  if (payment.providerIntentionId === null && payment.status === "initiated") {
    payment.status = "pending";
    payment.updatedAt = now();

    return { attempt: clonePayment(payment), claimed: true };
  }

  return { attempt: clonePayment(payment), claimed: false };
}

export async function failPaymentAttempt(input) {
  const paymentId = requireUuid(input.paymentId, "Payment id");
  const payment = state.payments.get(paymentId);

  if (!payment) {
    throw new PaymentRepositoryError("PAYMENT_NOT_FOUND", "Payment not found");
  }

  if (!ACTIVE_STATUSES.has(payment.status)) {
    return clonePayment(payment);
  }

  if (payment.providerIntentionId !== null) {
    throw new PaymentRepositoryError(
      "PAYMENT_PROVIDER_ID_CONFLICT",
      "Cannot fail a payment that already has a provider intention"
    );
  }

  payment.status = "failed";
  payment.failureCode = input.failureCode;
  payment.failureMessage = input.failureMessage;
  payment.processedAt = now();
  payment.updatedAt = now();

  return clonePayment(payment);
}

export async function recordPaymentIntention(input) {
  const paymentId = requireUuid(input.paymentId, "Payment id");
  const payment = state.payments.get(paymentId);

  if (!payment) {
    throw new PaymentRepositoryError("PAYMENT_NOT_FOUND", "Payment not found");
  }

  if (!ACTIVE_STATUSES.has(payment.status)) {
    throw new PaymentRepositoryError(
      "PAYMENT_NOT_ACTIVE",
      "Payment attempt is no longer active"
    );
  }

  if (
    payment.providerIntentionId !== null &&
    payment.providerIntentionId !== input.providerIntentionId
  ) {
    throw new PaymentRepositoryError(
      "PAYMENT_PROVIDER_ID_CONFLICT",
      "Payment already has a different provider intention id"
    );
  }

  for (const other of state.payments.values()) {
    if (other.id === paymentId) {
      continue;
    }

    if (other.providerIntentionId === input.providerIntentionId) {
      throw new PaymentRepositoryError(
        "PAYMENT_PROVIDER_ID_CONFLICT",
        "Provider identifier is already assigned to another payment"
      );
    }
  }

  payment.status = "pending";
  payment.providerIntentionId = input.providerIntentionId;
  payment.providerOrderId = payment.providerOrderId ?? input.providerOrderId;
  payment.providerClientSecret =
    payment.providerClientSecret ?? input.providerClientSecret;
  payment.integrationId = payment.integrationId ?? input.integrationId;
  payment.method = payment.method ?? input.method;
  payment.updatedAt = now();

  return clonePayment(payment);
}

export async function getPaymentInitiationContext(orderIdInput) {
  const orderId = requireUuid(orderIdInput, "Order id");
  const order = state.orders.get(orderId);

  if (!order) {
    return null;
  }

  return {
    orderId: order.id,
    locale: order.locale,
    customerName: order.customerName,
    phoneE164: order.phoneE164,
    email: order.email,
    governorate: order.governorate,
    city: order.city,
    addressLine1: order.addressLine1,
    addressLine2: order.addressLine2,
    building: order.building,
    floor: order.floor,
    apartment: order.apartment,
    items: order.items.map((item) => ({ ...item })),
  };
}

export async function getPaymentByProviderOrderId(providerOrderId) {
  for (const payment of state.payments.values()) {
    if (payment.providerOrderId === providerOrderId) {
      return toWebhookPayment(payment);
    }
  }

  return null;
}

export async function getPaymentByMerchantReference(merchantReference) {
  for (const payment of state.payments.values()) {
    if (payment.merchantReference === merchantReference) {
      return toWebhookPayment(payment);
    }
  }

  return null;
}

export async function getActiveKashierPayment(orderId) {
  const [payment] = [...state.payments.values()]
    .filter(
      (candidate) =>
        candidate.orderId === orderId &&
        candidate.provider === "kashier" &&
        ACTIVE_STATUSES.has(candidate.status) &&
        candidate.providerIntentionId !== null
    )
    .sort((a, b) => b.attemptNo - a.attemptNo);

  return payment ? toWebhookPayment(payment) : null;
}

export async function applyVerifiedPaymentResult(input) {
  const paymentId = requireUuid(input.paymentId, "Payment id");
  const payment = state.payments.get(paymentId);
  const order = payment ? getOrderForPayment(payment) : null;

  if (!payment || !order) {
    throw new PaymentRepositoryError("PAYMENT_NOT_FOUND", "Payment not found");
  }

  if (
    input.provider !== undefined &&
    input.provider !== (payment.provider ?? "paymob")
  ) {
    throw new PaymentRepositoryError(
      "PAYMENT_PROVIDER_ID_CONFLICT",
      "Payment belongs to a different provider"
    );
  }

  if (
    payment.providerOrderId !== null &&
    input.providerOrderId !== undefined &&
    input.providerOrderId !== null &&
    payment.providerOrderId !== input.providerOrderId
  ) {
    throw new PaymentRepositoryError(
      "PAYMENT_PROVIDER_ID_CONFLICT",
      "Payment already has a different provider order id"
    );
  }

  if (
    payment.integrationId !== null &&
    input.integrationId !== undefined &&
    input.integrationId !== null &&
    payment.integrationId !== input.integrationId
  ) {
    throw new PaymentRepositoryError(
      "PAYMENT_PROVIDER_ID_CONFLICT",
      "Payment already has a different integration id"
    );
  }

  if (state.eventKeys.has(input.providerEventKey)) {
    return {
      outcome: "duplicate",
      paymentId,
      paymentStatus: null,
      orderStatus: null,
      reason: "DUPLICATE_PROVIDER_EVENT",
    };
  }

  const event = {
    id: state.events.length + 1,
    paymentId,
    provider: payment.provider ?? "paymob",
    providerEventKey: input.providerEventKey,
    eventType: input.eventType,
    result: input.result,
    providerTransactionId: input.providerTransactionId ?? null,
    payload: input.payload,
    hmacValid: 1,
    processingStatus: "received",
    errorMessage: null,
    receivedAt: now(),
    processedAt: null,
  };

  state.events.push(event);
  state.eventKeys.add(input.providerEventKey);

  let processingStatus = "processed";
  let reason = null;

  if (input.ignoreReason !== undefined && input.ignoreReason !== null) {
    processingStatus = "ignored";
    reason = input.ignoreReason;
  } else if (input.result === "succeeded") {
    const incomingTransactionId = input.providerTransactionId;

    if (incomingTransactionId === null || incomingTransactionId === undefined) {
      throw new PaymentRepositoryError(
        "INVALID_PAYMENT_INPUT",
        "A successful payment result requires a provider transaction id"
      );
    }

    if (payment.status === "succeeded") {
      if (payment.providerTransactionId === incomingTransactionId) {
        processingStatus = "ignored";
        reason = "PAYMENT_ALREADY_SUCCEEDED";
      } else {
        processingStatus = "review_required";
        reason = "MULTIPLE_SUCCESSFUL_PAYMENTS";
      }
    } else if (payment.status === "refunded") {
      processingStatus = "review_required";
      reason = "PAYMENT_ALREADY_REFUNDED";
    } else {
      const duplicateTransaction = [...state.payments.values()].some(
        (other) =>
          other.id !== paymentId &&
          other.providerTransactionId === incomingTransactionId
      );

      if (duplicateTransaction) {
        processingStatus = "review_required";
        reason = "TRANSACTION_ALREADY_RECORDED";
      } else {
        const hasOtherSuccess = [...state.payments.values()].some(
          (other) =>
            other.id !== paymentId &&
            other.orderId === order.id &&
            other.status === "succeeded"
        );

        payment.status = "succeeded";
        payment.providerTransactionId = incomingTransactionId;
        payment.providerOrderId =
          payment.providerOrderId ?? input.providerOrderId ?? null;
        payment.integrationId =
          payment.integrationId ?? input.integrationId ?? null;
        payment.failureCode = null;
        payment.failureMessage = null;
        payment.processedAt = now();
        payment.updatedAt = now();

        if (hasOtherSuccess) {
          processingStatus = "review_required";
          reason = "MULTIPLE_SUCCESSFUL_PAYMENTS";
        } else if (order.status !== "pending_payment") {
          processingStatus = "review_required";
          reason = "SUCCESS_FOR_NON_PAYABLE_ORDER";
        } else {
          order.status = "paid";
          order.paidAt = order.paidAt ?? now();
        }
      }
    }
  } else if (payment.status === "succeeded" || order.status === "paid") {
    processingStatus = "ignored";
    reason = "PAYMENT_ALREADY_SUCCEEDED";
  } else if (!ACTIVE_STATUSES.has(payment.status)) {
    processingStatus = "ignored";
    reason = "PAYMENT_ALREADY_TERMINAL";
  } else {
    payment.status = input.result;
    payment.providerTransactionId =
      payment.providerTransactionId ??
      input.providerTransactionId ??
      null;
    payment.providerOrderId =
      payment.providerOrderId ?? input.providerOrderId ?? null;
    payment.integrationId =
      payment.integrationId ?? input.integrationId ?? null;
    payment.failureCode = input.failureCode ?? null;
    payment.failureMessage = input.failureMessage ?? null;
    payment.processedAt = now();
    payment.updatedAt = now();
  }

  event.processingStatus = processingStatus;
  event.errorMessage = reason;
  event.processedAt = now();

  return {
    outcome:
      processingStatus === "processed"
        ? "applied"
        : processingStatus === "ignored"
          ? "ignored"
          : "review_required",
    paymentId,
    paymentStatus: payment.status,
    orderStatus: order.status,
    reason,
  };
}

export async function getOrderPaymentView(orderIdInput) {
  const orderId = requireUuid(orderIdInput, "Order id");
  const order = state.orders.get(orderId);

  if (!order) {
    return null;
  }

  const payments = [...state.payments.values()]
    .filter((payment) => payment.orderId === orderId)
    .sort((a, b) => b.attemptNo - a.attemptNo);
  let paymentPhase;

  if (order.status === "paid") {
    paymentPhase = "confirmed";
  } else if (payments.some((payment) => ACTIVE_STATUSES.has(payment.status))) {
    paymentPhase = "pending";
  } else if (payments.some((payment) => payment.status === "succeeded")) {
    paymentPhase = "pending";
  } else if (
    payments.some((payment) =>
      ["failed", "expired", "cancelled"].includes(payment.status)
    )
  ) {
    paymentPhase = "failed";
  } else {
    paymentPhase = "not_started";
  }

  return {
    orderNumber: order.orderNumber,
    orderStatus: order.status,
    totalMinor: order.totalMinor,
    currency: order.currency,
    paymentMethod: order.paymentMethod,
    paymentPhase,
  };
}
