import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";

import { NextRequest } from "next/server";

import { POST as createPayment } from "@/app/api/orders/[orderId]/payments/route";
import { createOrderAccessToken } from "@/lib/server/order-access";

process.env.ORDER_ACCESS_TOKEN_SECRET =
  "test-order-access-secret-0123456789abcdef0123456789abcdef";
process.env.APP_BASE_URL = "https://app.example.test";
process.env.PAYMOB_SECRET_KEY = "test-secret-key";
process.env.PAYMOB_PUBLIC_KEY = "test-public-key";
process.env.PAYMOB_HMAC_SECRET = "test-hmac-secret";
process.env.PAYMOB_INTEGRATION_IDS = "6125322,6125746";

const originalFetch = globalThis.fetch;
let repository;

beforeEach(async () => {
  repository = await import("./fakes/payments-repository.mjs");
  repository.__resetPayments();
  mock.method(console, "error", () => {});
  mock.method(console, "warn", () => {});
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  mock.restoreAll();
});

function paymentRequest(orderId, cookieToken) {
  const token = cookieToken ?? createOrderAccessToken(orderId);
  const request = new NextRequest(
    `https://app.example.test/api/orders/${orderId}/payments`,
    {
      method: "POST",
      headers: {
        cookie: `cuk_order_access=${token}`,
      },
    }
  );

  return createPayment(request, {
    params: Promise.resolve({ orderId }),
  });
}

function intentionResponse(overrides = {}) {
  return new Response(
    JSON.stringify({
      id: "pi_test_123456",
      intention_order_id: 686713650,
      client_secret: "cs_test_secret",
      payment_methods: [{ integration_id: 6125322 }],
      ...overrides,
    }),
    {
      status: 200,
      headers: { "content-type": "application/json" },
    }
  );
}

test("HTTP 406 closes the attempt as failed and stores sanitized provider detail", async () => {
  const order = repository.__seedOrder({ totalMinor: 73500 });
  let fetchCalls = 0;

  globalThis.fetch = async () => {
    fetchCalls += 1;
    return new Response(
      JSON.stringify({
        detail:
          "invalid payment_methods for test@example.com token=super-secret-value-abcdefghijklmnopqrstuvwxyz",
      }),
      {
        status: 406,
        headers: { "content-type": "application/json" },
      }
    );
  };

  const response = await paymentRequest(order.id);
  assert.equal(response.status, 502);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), {
    error: "PAYMENT_PROVIDER_REJECTED",
    message: "Payment provider rejected the payment request",
  });
  assert.equal(fetchCalls, 1);

  const payments = repository.__getPaymentsForOrder(order.id);
  assert.equal(payments.length, 1);
  assert.equal(payments[0].status, "failed");
  assert.equal(payments[0].failureCode, "PAYMOB_REJECTED_406");
  assert.match(payments[0].failureMessage, /invalid payment_methods/);
  assert.equal(payments[0].failureMessage.includes("test@example.com"), false);
  assert.equal(payments[0].failureMessage.includes("super-secret-value"), false);
  assert.equal(payments[0].providerIntentionId, null);
  assert.equal(payments[0].providerOrderId, null);
  assert.equal(repository.__getOrder(order.id).status, "pending_payment");
});

test("definite 4xx rejections (404 and others) are terminal and retryable", async () => {
  for (const status of [400, 401, 403, 404, 409, 422]) {
    repository.__resetPayments();
    const order = repository.__seedOrder({
      totalMinor: 24500,
    });

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ detail: `Rejected ${status}` }), {
        status,
        headers: { "content-type": "application/json" },
      });

    const response = await paymentRequest(order.id);
    assert.equal(response.status, 502, `status ${status}`);
    const payments = repository.__getPaymentsForOrder(order.id);
    assert.equal(payments.length, 1);
    assert.equal(payments[0].status, "failed", `status ${status}`);
    assert.equal(payments[0].failureCode, `PAYMOB_REJECTED_${status}`);
  }
});

test("retry after a definite rejection creates a new attempt and does not reuse the failed one", async () => {
  const order = repository.__seedOrder({ totalMinor: 73500 });
  const calls = [];
  let responseIndex = 0;

  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    responseIndex += 1;

    if (responseIndex === 1) {
      return new Response(JSON.stringify({ detail: "Payment method rejected" }), {
        status: 406,
        headers: { "content-type": "application/json" },
      });
    }

    return intentionResponse({
      id: "pi_test_retry",
      intention_order_id: 686713999,
      client_secret: "cs_test_retry",
      payment_methods: [{ integration_id: 6125322 }],
    });
  };

  const first = await paymentRequest(order.id);
  assert.equal(first.status, 502);

  const second = await paymentRequest(order.id);
  assert.equal(second.status, 200);
  assert.deepEqual(await second.json(), {
    orderId: order.id,
    paymentPhase: "pending",
    redirectUrl:
      "https://eg.checkout.paymob.com/?publicKey=test-public-key&clientSecret=cs_test_retry",
  });

  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].body.payment_methods, [6125322, 6125746]);
  assert.equal(calls[1].body.amount, 73500);
  assert.equal(calls[1].body.currency, "EGP");

  const payments = repository.__getPaymentsForOrder(order.id);
  assert.equal(payments.length, 2);
  assert.equal(payments[0].status, "failed");
  assert.equal(payments[0].attemptNo, 1);
  assert.equal(payments[1].status, "pending");
  assert.equal(payments[1].attemptNo, 2);
  assert.equal(payments[1].providerIntentionId, "pi_test_retry");
  assert.equal(payments[1].providerOrderId, "686713999");
  assert.equal(payments[1].integrationId, 6125322);
  assert.equal(payments[1].method, "unified_checkout");
  assert.equal(repository.__getOrder(order.id).status, "pending_payment");
});

test("ambiguous provider outcomes keep the attempt pending without provider IDs", async () => {
  const ambiguousCases = [
    { label: "HTTP 408", run: async () => new Response("{}", { status: 408 }) },
    { label: "HTTP 429", run: async () => new Response("{}", { status: 429 }) },
    {
      label: "HTTP 500",
      run: async () =>
        new Response(JSON.stringify({ message: "Server error" }), {
          status: 500,
          headers: { "content-type": "application/json" },
        }),
    },
    {
      label: "HTTP 503",
      run: async () => new Response("{}", { status: 503 }),
    },
    {
      label: "network failure",
      run: async () => {
        throw new TypeError("fetch failed");
      },
    },
    {
      label: "invalid 200 response",
      run: async () => new Response("not-json", { status: 200 }),
    },
  ];

  for (const testCase of ambiguousCases) {
    repository.__resetPayments();
    const order = repository.__seedOrder({ totalMinor: 26500 });
    let fetchCalls = 0;

    globalThis.fetch = async () => {
      fetchCalls += 1;
      return testCase.run();
    };

    const response = await paymentRequest(order.id);
    assert.equal(response.status, 503, testCase.label);
    assert.deepEqual(await response.json(), {
      error: "PAYMENT_PROVIDER_UNCERTAIN",
      message:
        "Payment initiation could not be confirmed. Check the payment status before trying again.",
    });
    assert.equal(fetchCalls, 1, testCase.label);

    const payments = repository.__getPaymentsForOrder(order.id);
    assert.equal(payments.length, 1, testCase.label);
    assert.equal(payments[0].status, "pending", testCase.label);
    assert.equal(payments[0].providerIntentionId, null, testCase.label);
    assert.equal(payments[0].providerOrderId, null, testCase.label);
    assert.equal(payments[0].providerClientSecret, null, testCase.label);
    assert.equal(repository.__getOrder(order.id).status, "pending_payment");
  }
});

test("ambiguous attempts do not create duplicate intentions on repeated requests", async () => {
  const order = repository.__seedOrder({ totalMinor: 26500 });
  let fetchCalls = 0;

  globalThis.fetch = async () => {
    fetchCalls += 1;
    return new Response(JSON.stringify({ message: "Temporary failure" }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  };

  const first = await paymentRequest(order.id);
  assert.equal(first.status, 503);
  assert.equal(fetchCalls, 1);

  const immediateRetry = await paymentRequest(order.id);
  assert.equal(immediateRetry.status, 409);
  assert.equal((await immediateRetry.json()).error, "PAYMENT_INITIATION_IN_PROGRESS");
  assert.equal(fetchCalls, 1);
  assert.equal(repository.__getPaymentsForOrder(order.id).length, 1);

  const payment = repository.__getPaymentsForOrder(order.id)[0];
  repository.__setPaymentUpdatedAt(
    payment.id,
    new Date(Date.now() - 60_000)
  );

  const staleRetry = await paymentRequest(order.id);
  assert.equal(staleRetry.status, 409);
  assert.equal((await staleRetry.json()).error, "PAYMENT_RECONCILIATION_REQUIRED");
  assert.equal(fetchCalls, 1);
  assert.equal(repository.__getPaymentsForOrder(order.id).length, 1);
});

test("accepted multiple payment methods are parsed and recorded without inventing an integration", async () => {
  const order = repository.__seedOrder({ totalMinor: 49000 });

  globalThis.fetch = async () =>
    intentionResponse({
      id: "pi_test_multi",
      intention_order_id: 686714000,
      client_secret: "cs_test_multi",
      payment_methods: [
        { integration_id: 6125322 },
        { integration: "6125746" },
      ],
    });

  const response = await paymentRequest(order.id);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).paymentPhase, "pending");

  const payments = repository.__getPaymentsForOrder(order.id);
  assert.equal(payments.length, 1);
  assert.equal(payments[0].status, "pending");
  assert.equal(payments[0].integrationId, null);
  assert.equal(payments[0].providerIntentionId, "pi_test_multi");
  assert.equal(payments[0].providerOrderId, "686714000");
});

test("an existing active intention is resumed instead of creating a duplicate", async () => {
  const order = repository.__seedOrder({ totalMinor: 49000 });
  let fetchCalls = 0;

  globalThis.fetch = async () => {
    fetchCalls += 1;
    return intentionResponse({
      id: "pi_test_resume",
      intention_order_id: 686714001,
      client_secret: "cs_test_resume",
    });
  };

  const first = await paymentRequest(order.id);
  assert.equal(first.status, 200);
  assert.equal((await first.json()).redirectUrl.includes("cs_test_resume"), true);

  const second = await paymentRequest(order.id);
  assert.equal(second.status, 200);
  const secondBody = await second.json();
  assert.equal(secondBody.redirectUrl.includes("cs_test_resume"), true);
  assert.equal(fetchCalls, 1);
  assert.equal(repository.__getPaymentsForOrder(order.id).length, 1);
});

test("payment initiation requires the signed guest cookie for that order", async () => {
  const order = repository.__seedOrder({ totalMinor: 24500 });
  const otherOrder = repository.__seedOrder({ totalMinor: 24500 });
  let fetchCalls = 0;

  globalThis.fetch = async () => {
    fetchCalls += 1;
    return intentionResponse();
  };

  const wrongCookie = await paymentRequest(order.id, createOrderAccessToken(otherOrder.id));
  assert.equal(wrongCookie.status, 401);
  assert.equal((await wrongCookie.json()).error, "ORDER_ACCESS_DENIED");

  const missingCookie = new NextRequest(
    `https://app.example.test/api/orders/${order.id}/payments`,
    { method: "POST" }
  );
  const missingResponse = await createPayment(missingCookie, {
    params: Promise.resolve({ orderId: order.id }),
  });
  assert.equal(missingResponse.status, 401);
  assert.equal(fetchCalls, 0);
  assert.equal(repository.__getPaymentsForOrder(order.id).length, 0);
});
