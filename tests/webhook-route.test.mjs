import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, mock, test } from "node:test";

import { NextRequest } from "next/server";

import { POST as paymobWebhook } from "@/app/api/webhooks/paymob/route";
import { createPaymobTransactionHmacString } from "@/lib/server/paymob";

process.env.PAYMOB_HMAC_SECRET = "test-hmac-secret";
process.env.PAYMOB_INTEGRATION_IDS = "6125322,6125746";

const HMAC_SECRET = "test-hmac-secret";
let repository;
let consoleErrorMock;
let consoleWarnMock;

beforeEach(async () => {
  repository = await import("./fakes/payments-repository.mjs");
  repository.__resetPayments();
  consoleErrorMock = mock.method(console, "error", () => {});
  consoleWarnMock = mock.method(console, "warn", () => {});
});

afterEach(() => {
  consoleErrorMock.mock.restore();
  consoleWarnMock.mock.restore();
});

function transaction(overrides = {}) {
  return {
    id: 603234983,
    amount_cents: 24500,
    created_at: 1798320000,
    currency: "EGP",
    error_occured: false,
    has_parent_transaction: false,
    integration_id: 6125322,
    is_3d_secure: true,
    is_auth: false,
    is_capture: false,
    is_standalone_payment: true,
    is_refunded: false,
    is_voided: false,
    order: {
      id: 686713650,
      merchant_order_id: "CUKPAY-test-reference",
    },
    owner: 12345,
    pending: false,
    source_data: {
      pan: "411111",
      sub_type: "Visa",
      type: "card",
    },
    success: true,
    data: {
      txn_response_code: "APPROVED",
    },
    ...overrides,
  };
}

function sign(transactionObject) {
  return createHmac("sha512", HMAC_SECRET)
    .update(createPaymobTransactionHmacString(transactionObject), "utf8")
    .digest("hex");
}

function webhookRequest(transactionObject, hmac = sign(transactionObject)) {
  const url = new URL("https://app.example.test/api/webhooks/paymob");
  if (hmac !== null) {
    url.searchParams.set("hmac", hmac);
  }

  return new NextRequest(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ type: "TRANSACTION", obj: transactionObject }),
  });
}

function seedPendingPayment(order, overrides = {}) {
  return repository.__seedPayment({
    orderId: order.id,
    status: "pending",
    merchantReference: "CUKPAY-test-reference",
    providerIntentionId: "pi_test_zone",
    providerOrderId: "686713650",
    integrationId: 6125322,
    amountMinor: order.totalMinor,
    ...overrides,
  });
}

test("verified successful callback applies payment and order status in one event", async () => {
  const order = repository.__seedOrder({ totalMinor: 24500 });
  const payment = seedPendingPayment(order);

  const response = await paymobWebhook(webhookRequest(transaction()));

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { received: true, outcome: "applied" });

  const updatedPayment = repository.__getPayment(payment.id);
  assert.equal(updatedPayment.status, "succeeded");
  assert.equal(updatedPayment.providerTransactionId, "603234983");
  assert.equal(updatedPayment.failureCode, null);
  assert.equal(repository.__getOrder(order.id).status, "paid");

  const events = repository.__events();
  assert.equal(events.length, 1);
  assert.equal(events[0].providerEventKey, "paymob:transaction:603234983:succeeded");
  assert.equal(events[0].processingStatus, "processed");
  assert.equal(events[0].hmacValid, 1);
});

test("verified failed callback fails only the active attempt and leaves order payable", async () => {
  const order = repository.__seedOrder({ totalMinor: 24500 });
  const payment = seedPendingPayment(order);
  const failed = transaction({
    id: 603234999,
    success: false,
    pending: false,
    data: { txn_response_code: "DECLINED" },
  });

  const response = await paymobWebhook(webhookRequest(failed));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).outcome, "applied");

  const updatedPayment = repository.__getPayment(payment.id);
  assert.equal(updatedPayment.status, "failed");
  assert.equal(updatedPayment.failureCode, "DECLINED");
  assert.equal(updatedPayment.providerTransactionId, "603234999");
  assert.equal(repository.__getOrder(order.id).status, "pending_payment");

  const events = repository.__events();
  assert.equal(events.length, 1);
  assert.equal(events[0].processingStatus, "processed");
  assert.equal(events[0].result, "failed");
});

test("duplicate callback is idempotent and does not create a second event", async () => {
  const order = repository.__seedOrder({ totalMinor: 24500 });
  const payment = seedPendingPayment(order);
  const tx = transaction();

  const first = await paymobWebhook(webhookRequest(tx));
  const second = await paymobWebhook(webhookRequest(tx));

  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal((await second.json()).outcome, "duplicate");
  assert.equal(repository.__events().length, 1);
  assert.equal(repository.__getPayment(payment.id).status, "succeeded");
  assert.equal(repository.__getOrder(order.id).status, "paid");
});

test("out-of-order failure then success is applied, and later failures never downgrade success", async () => {
  const order = repository.__seedOrder({ totalMinor: 24500 });
  const payment = seedPendingPayment(order);
  const failed = transaction({
    id: 603235001,
    success: false,
    data: { txn_response_code: "DECLINED" },
  });
  const succeeded = transaction({
    id: 603235002,
    success: true,
    data: { txn_response_code: "APPROVED" },
  });

  const failureResponse = await paymobWebhook(webhookRequest(failed));
  assert.equal(failureResponse.status, 200);
  assert.equal(repository.__getPayment(payment.id).status, "failed");

  const successResponse = await paymobWebhook(webhookRequest(succeeded));
  assert.equal(successResponse.status, 200);
  assert.equal((await successResponse.json()).outcome, "applied");
  assert.equal(repository.__getPayment(payment.id).status, "succeeded");
  assert.equal(repository.__getPayment(payment.id).providerTransactionId, "603235002");
  assert.equal(repository.__getOrder(order.id).status, "paid");

  const lateFailure = transaction({
    id: 603235003,
    success: false,
    data: { txn_response_code: "DECLINED" },
  });
  const lateResponse = await paymobWebhook(webhookRequest(lateFailure));
  assert.equal(lateResponse.status, 200);
  assert.equal((await lateResponse.json()).outcome, "ignored");
  assert.equal(repository.__getPayment(payment.id).status, "succeeded");
  assert.equal(repository.__getOrder(order.id).status, "paid");

  const events = repository.__events();
  assert.equal(events.length, 3);
  assert.equal(events[2].processingStatus, "ignored");
  assert.equal(events[2].errorMessage, "PAYMENT_ALREADY_SUCCEEDED");
});

test("out-of-order success then failure keeps the payment succeeded and order paid", async () => {
  const order = repository.__seedOrder({ totalMinor: 24500 });
  const payment = seedPendingPayment(order);
  const succeeded = transaction({ id: 603235010 });
  const failed = transaction({
    id: 603235011,
    success: false,
    data: { txn_response_code: "DECLINED" },
  });

  await paymobWebhook(webhookRequest(succeeded));
  const response = await paymobWebhook(webhookRequest(failed));

  assert.equal(response.status, 200);
  assert.equal((await response.json()).outcome, "ignored");
  assert.equal(repository.__getPayment(payment.id).status, "succeeded");
  assert.equal(repository.__getOrder(order.id).status, "paid");
  assert.equal(repository.__events()[1].processingStatus, "ignored");
});

test("invalid or missing HMAC is rejected before parsing or consuming an event key", async () => {
  const order = repository.__seedOrder({ totalMinor: 24500 });
  const payment = seedPendingPayment(order);
  const tx = transaction();

  const tampered = transaction({ amount_cents: 100 });
  const tamperedResponse = await paymobWebhook(
    webhookRequest(tampered, sign(tx))
  );
  assert.equal(tamperedResponse.status, 401);
  assert.deepEqual(await tamperedResponse.json(), { error: "INVALID_SIGNATURE" });

  const malformedResponse = await paymobWebhook(webhookRequest(tx, "not-hex"));
  assert.equal(malformedResponse.status, 401);

  const missingResponse = await paymobWebhook(webhookRequest(tx, null));
  assert.equal(missingResponse.status, 401);

  assert.equal(repository.__events().length, 0);
  assert.equal(repository.__getPayment(payment.id).status, "pending");
  assert.equal(repository.__getOrder(order.id).status, "pending_payment");

  const validResponse = await paymobWebhook(webhookRequest(tx));
  assert.equal(validResponse.status, 200);
  assert.equal(repository.__events().length, 1);
});

test("verified callbacks with mismatched amount, currency, reference, provider order, or integration are rejected", async () => {
  const cases = [
    {
      label: "amount",
      mutate: () => transaction({ amount_cents: 100 }),
      expectedError: "CALLBACK_MISMATCH",
    },
    {
      label: "currency",
      mutate: () => transaction({ currency: "USD" }),
      expectedError: "INVALID_CALLBACK",
    },
    {
      label: "merchant reference",
      mutate: () =>
        transaction({
          order: {
            id: 686713650,
            merchant_order_id: "CUKPAY-other-reference",
          },
        }),
      expectedError: "CALLBACK_MISMATCH",
    },
    {
      label: "provider order",
      mutate: () =>
        transaction({
          order: {
            id: 686799999,
            merchant_order_id: "CUKPAY-test-reference",
          },
        }),
      expectedError: "CALLBACK_MISMATCH",
    },
    {
      label: "integration",
      mutate: () => transaction({ integration_id: 999999 }),
      expectedError: "CALLBACK_MISMATCH",
    },
  ];

  for (const testCase of cases) {
    repository.__resetPayments();
    const order = repository.__seedOrder({ totalMinor: 24500 });
    const payment = seedPendingPayment(order);
    const tx = testCase.mutate();

    const response = await paymobWebhook(webhookRequest(tx));
    assert.equal(response.status, 400, testCase.label);
    assert.equal((await response.json()).error, testCase.expectedError, testCase.label);
    assert.equal(repository.__events().length, 0, testCase.label);
    assert.equal(repository.__getPayment(payment.id).status, "pending", testCase.label);
    assert.equal(repository.__getOrder(order.id).status, "pending_payment", testCase.label);
  }
});

test("verified integration fallback accepts a configured integration when payment integration is not stored yet", async () => {
  const order = repository.__seedOrder({ totalMinor: 24500 });
  const payment = seedPendingPayment(order, { integrationId: null });

  const response = await paymobWebhook(webhookRequest(transaction()));

  assert.equal(response.status, 200);
  assert.equal(repository.__getPayment(payment.id).status, "succeeded");
  assert.equal(repository.__getPayment(payment.id).integrationId, 6125322);
});

test("unknown payment and pending callbacks do not mutate payment or order tables", async () => {
  const order = repository.__seedOrder({ totalMinor: 24500 });
  const payment = seedPendingPayment(order);
  const pendingTx = transaction({ id: 603235100, pending: true, success: false });

  const pendingResponse = await paymobWebhook(webhookRequest(pendingTx));
  assert.equal(pendingResponse.status, 200);
  assert.deepEqual(await pendingResponse.json(), { received: true, ignored: true });
  assert.equal(repository.__events().length, 0);
  assert.equal(repository.__getPayment(payment.id).status, "pending");

  const unknownTx = transaction({
    id: 603235101,
    order: { id: 686799999, merchant_order_id: "CUKPAY-unknown" },
  });
  const unknownResponse = await paymobWebhook(webhookRequest(unknownTx));
  assert.equal(unknownResponse.status, 404);
  assert.deepEqual(await unknownResponse.json(), { error: "UNKNOWN_PAYMENT" });
  assert.equal(repository.__events().length, 0);
});

test("refund and void callbacks are recorded as ignored without downgrading a success", async () => {
  const order = repository.__seedOrder({ totalMinor: 24500 });
  const payment = seedPendingPayment(order);
  const refunded = transaction({
    id: 603235200,
    is_refunded: true,
  });

  const response = await paymobWebhook(webhookRequest(refunded));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).outcome, "ignored");

  const events = repository.__events();
  assert.equal(events.length, 1);
  assert.equal(events[0].providerEventKey, "paymob:transaction:603235200:refunded");
  assert.equal(events[0].processingStatus, "ignored");
  assert.equal(events[0].errorMessage, "PAYMENT_REFUNDED");
  assert.equal(repository.__getPayment(payment.id).status, "pending");
  assert.equal(repository.__getOrder(order.id).status, "pending_payment");
});
