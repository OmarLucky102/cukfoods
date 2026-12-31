import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, mock, test } from "node:test";

import { NextRequest } from "next/server";

import { GET as getStatus } from "@/app/api/orders/[orderId]/payment-status/route";
import { POST as kashierWebhook } from "@/app/api/webhooks/kashier/route";
import { createOrderAccessToken } from "@/lib/server/order-access";

process.env.ORDER_ACCESS_TOKEN_SECRET =
  "test-order-access-secret-0123456789abcdef0123456789abcdef";

const ENV = {
  APP_BASE_URL: "https://app.example.test",
  PAYMENT_PROVIDER: "kashier",
  KASHIER_MERCHANT_ID: "MID-TEST-123",
  KASHIER_PAYMENT_API_KEY: "payment-api-key",
  KASHIER_SECRET_KEY: "ksk_test_secret-key",
  KASHIER_MODE: "test",
};
const SESSION_ID = "3f2b8a52-6c1e-4d7a-9b0f-1a2b3c4d5e01";
const KASHIER_ORDER_ID = "00000000-0000-4000-8000-000000000002";
const REFERENCE = "CUKPAY-test-reference";

const originalFetch = globalThis.fetch;
let repository;

beforeEach(async () => {
  Object.assign(process.env, ENV);
  repository = await import("./fakes/payments-repository.mjs");
  repository.__resetPayments();
  mock.method(console, "error", () => {});
  mock.method(console, "warn", () => {});
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  mock.restoreAll();
});

function seed(payment = {}) {
  const orderId = crypto.randomUUID();
  const paymentId = crypto.randomUUID();
  repository.__seedOrder({ orderId });
  repository.__seedPayment({
    paymentId,
    orderId,
    provider: "kashier",
    merchantReference: REFERENCE,
    providerIntentionId: SESSION_ID,
    amountMinor: 24500,
    ...payment,
  });
  return { orderId, paymentId };
}

function mockKashier({ session = {}, orders = [], status = 200 } = {}) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const body = String(url).includes("/sessions/")
      ? {
          message: "success",
          data: {
            sessionId: SESSION_ID,
            merchantId: ENV.KASHIER_MERCHANT_ID,
            merchantOrderId: REFERENCE,
            amount: "245.00",
            currency: "EGP",
            status: "PENDING",
            ...session,
          },
        }
      : { status: "SUCCESS", data: orders };
    return new Response(JSON.stringify(body), { status });
  };
  return calls;
}

function kashierOrder(status, overrides = {}) {
  return {
    merchantOrderId: REFERENCE,
    orderId: KASHIER_ORDER_ID,
    status,
    ...overrides,
  };
}

async function readPhase(orderId) {
  const response = await getStatus(
    new NextRequest(
      `https://app.example.test/api/orders/${orderId}/payment-status`,
      { headers: { cookie: `cuk_order_access=${createOrderAccessToken(orderId)}` } }
    ),
    { params: Promise.resolve({ orderId }) }
  );
  assert.equal(response.status, 200);
  return (await response.json()).paymentPhase;
}

test("confirms a captured payment without a webhook", async () => {
  const { orderId, paymentId } = seed();
  const calls = mockKashier({
    session: { status: "PAID" },
    orders: [kashierOrder("CAPTURED")],
  });

  assert.equal(await readPhase(orderId), "confirmed");
  assert.deepEqual(
    calls.map((call) => call.url),
    [
      `https://test-api.kashier.io/v3/payment/sessions/${SESSION_ID}/payment`,
      `https://test-api.kashier.io/v3/payment/orders?search=${REFERENCE}`,
    ]
  );
  assert.equal(calls[1].init.headers.Authorization, ENV.KASHIER_SECRET_KEY);
  assert.equal(repository.__getOrder(orderId).status, "paid");
  assert.equal(repository.__getPayment(paymentId).status, "succeeded");

  // Nothing is left to look up once the order is paid.
  assert.equal(await readPhase(orderId), "confirmed");
  assert.equal(calls.length, 2);
});

test("a webhook after the lookup is not flagged as a second charge", async () => {
  const { orderId } = seed();
  mockKashier({ orders: [kashierOrder("CAPTURED")] });
  await readPhase(orderId);

  const data = {
    merchantOrderId: REFERENCE,
    kashierOrderId: KASHIER_ORDER_ID,
    transactionId: "TX-1",
    status: "SUCCESS",
    amount: 245,
    currency: "EGP",
    signatureKeys: ["amount", "currency", "status"],
  };
  const signature = createHmac("sha256", ENV.KASHIER_PAYMENT_API_KEY)
    .update("amount=245&currency=EGP&status=SUCCESS")
    .digest("hex");
  const response = await kashierWebhook(
    new NextRequest("https://app.example.test/api/webhooks/kashier", {
      method: "POST",
      headers: { "x-kashier-signature": signature },
      body: JSON.stringify({ event: "pay", data }),
    })
  );

  assert.equal(response.status, 200);
  assert.equal((await response.json()).outcome, "ignored");
  assert.equal(repository.__getOrder(orderId).status, "paid");
});

test("never confirms when the money or identity does not match", async () => {
  for (const session of [
    { amount: "1.00" },
    { currency: "USD" },
    { merchantId: "MID-OTHER" },
    { merchantOrderId: "CUKPAY-other" },
    { sessionId: "other-session" },
  ]) {
    repository.__resetPayments();
    const { orderId } = seed();
    mockKashier({ session, orders: [kashierOrder("CAPTURED")] });
    assert.equal(await readPhase(orderId), "pending", JSON.stringify(session));
  }

  // Kashier's search is partial, so a longer reference is another order.
  repository.__resetPayments();
  const { orderId } = seed();
  mockKashier({
    orders: [kashierOrder("CAPTURED", { merchantOrderId: `${REFERENCE}-2` })],
  });
  assert.equal(await readPhase(orderId), "pending");
});

test("keeps the attempt open while the customer can still pay", async () => {
  for (const [sessionStatus, orders] of [
    ["PENDING", []],
    ["PENDING", [kashierOrder("FAILED")]],
    ["PENDING", [kashierOrder("AUTHORIZED")]],
    ["EXPIRED", [kashierOrder("INITIATED")]],
  ]) {
    repository.__resetPayments();
    const { orderId } = seed();
    mockKashier({ session: { status: sessionStatus }, orders });
    assert.equal(await readPhase(orderId), "pending");
  }
});

test("closes the attempt when the session ended without a payment", async () => {
  for (const [sessionStatus, orders, expected] of [
    ["FAILED", [kashierOrder("FAILED")], "failed"],
    ["EXPIRED", [], "expired"],
  ]) {
    repository.__resetPayments();
    const { orderId, paymentId } = seed();
    mockKashier({ session: { status: sessionStatus }, orders });
    assert.equal(await readPhase(orderId), "failed");
    assert.equal(repository.__getPayment(paymentId).status, expected);
  }
});

test("a Kashier outage leaves the status page working and is not hammered", async () => {
  const { orderId } = seed();
  const calls = mockKashier({ status: 500 });
  assert.equal(await readPhase(orderId), "pending");
  assert.equal(await readPhase(orderId), "pending");
  assert.equal(calls.length, 1);
});

test("Paymob payments are never looked up at Kashier", async () => {
  const { orderId } = seed({ provider: "paymob" });
  const calls = mockKashier({ orders: [kashierOrder("CAPTURED")] });
  assert.equal(await readPhase(orderId), "pending");
  assert.equal(calls.length, 0);
});
