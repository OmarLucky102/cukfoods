import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";

import { NextRequest } from "next/server";

import { POST as createPayment } from "@/app/api/orders/[orderId]/payments/route";
import { createOrderAccessToken } from "@/lib/server/order-access";

process.env.ORDER_ACCESS_TOKEN_SECRET =
  "test-order-access-secret-0123456789abcdef0123456789abcdef";

const BASELINE_KASHIER_ENV = {
  APP_BASE_URL: "https://app.example.test",
  PAYMENT_PROVIDER: "kashier",
  KASHIER_MERCHANT_ID: "MID-TEST-123",
  KASHIER_PAYMENT_API_KEY: "payment-api-key",
  KASHIER_SECRET_KEY: "ksk_test_secret-key",
  KASHIER_MODE: "test",
};

const originalFetch = globalThis.fetch;
let repository;

function applyKashierEnv(overrides = {}) {
  for (const key of [
    "APP_BASE_URL",
    "PAYMENT_PROVIDER",
    "KASHIER_MERCHANT_ID",
    "KASHIER_PAYMENT_API_KEY",
    "KASHIER_SECRET_KEY",
    "KASHIER_MODE",
  ]) {
    if (Object.hasOwn(overrides, key)) {
      const value = overrides[key];
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    } else {
      process.env[key] = BASELINE_KASHIER_ENV[key];
    }
  }
}

beforeEach(async () => {
  applyKashierEnv();
  repository = await import("./fakes/payments-repository.mjs");
  repository.__resetPayments();
  mock.method(console, "error", () => {});
  mock.method(console, "warn", () => {});
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  mock.restoreAll();
});

let sessionCounter = 0;

function nextKashierSession(overrides = {}) {
  sessionCounter += 1;
  const sessionId = `3f2b8a52-6c1e-4d7a-9b0f-1a2b3c4d5e${String(
    sessionCounter % 100
  ).padStart(2, "0")}`;
  const clientSecret = `kcs_test_session-secret-${sessionCounter}`;
  const sessionUrl = `https://payments.kashier.io/sessions/${sessionId}#${clientSecret}`;

  return {
    status: "CREATED",
    merchantId: BASELINE_KASHIER_ENV.KASHIER_MERCHANT_ID,
    sessionId,
    clientSecret,
    sessionUrl,
    ...overrides,
  };
}

function kashierSessionResponse(overrides = {}) {
  return new Response(JSON.stringify(nextKashierSession(overrides)), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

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

test("creates a Kashier session with stored amount, unique order reference, Card/Wallet config, and returns sessionUrl", async () => {
  const order = repository.__seedOrder({
    totalMinor: 24500,
    email: "customer@example.test",
    items: [
      {
        productName: "Chicken Pane",
        unitPriceMinor: 12250,
        quantity: 2,
        lineTotalMinor: 24500,
      },
    ],
  });
  const calls = [];

  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return kashierSessionResponse();
  };

  const response = await paymentRequest(order.id);

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  assert.equal(body.orderId, order.id);
  assert.equal(body.paymentPhase, "pending");
  assert.match(
    body.redirectUrl,
    /^https:\/\/payments\.kashier\.io\/sessions\/[0-9a-f-]+#kcs_test_/
  );

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://test-api.kashier.io/v3/payment/sessions");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(
    calls[0].init.headers.Authorization,
    BASELINE_KASHIER_ENV.KASHIER_SECRET_KEY
  );
  assert.equal(
    calls[0].init.headers["api-key"],
    BASELINE_KASHIER_ENV.KASHIER_PAYMENT_API_KEY
  );
  assert.equal(calls[0].init.headers["Content-Type"], "application/json");

  const payments = repository.__getPaymentsForOrder(order.id);
  assert.equal(payments.length, 1);
  const payment = payments[0];
  const sent = JSON.parse(calls[0].init.body);

  assert.equal(sent.amount, "245.00");
  assert.equal(sent.currency, "EGP");
  assert.equal(sent.order, payment.merchantReference);
  assert.equal(sent.merchantId, BASELINE_KASHIER_ENV.KASHIER_MERCHANT_ID);
  assert.equal(sent.display, "en");
  assert.equal(sent.type, "one-time");
  assert.equal(sent.allowedMethods, "card,wallet");
  assert.equal(sent.defaultMethod, "card");
  assert.equal(sent.maxFailureAttempts, 3);
  assert.equal(
    sent.merchantRedirect,
    `https://app.example.test/en/checkout/return/${order.id}`
  );
  assert.equal(
    sent.serverWebhook,
    "https://app.example.test/api/webhooks/kashier"
  );
  assert.deepEqual(sent.customer, {
    email: "customer@example.test",
    reference: order.id,
  });
  assert.equal(JSON.stringify(sent).includes("ksk_test_"), false);
  assert.equal(
    JSON.stringify(sent).includes(BASELINE_KASHIER_ENV.KASHIER_PAYMENT_API_KEY),
    false
  );
  assert.equal(JSON.stringify(body).includes("kcs_test_"), true);

  assert.equal(payment.provider, "kashier");
  assert.equal(payment.status, "pending");
  assert.equal(payment.providerIntentionId, sent.amount ? body.redirectUrl.split("/").at(-1).split("#")[0] : null);
  assert.equal(payment.providerClientSecret, body.redirectUrl.split("#")[1]);
  assert.equal(payment.providerOrderId, null);
  assert.equal(payment.method, "hosted_checkout");
  assert.equal(payment.amountMinor, 24500);
  assert.equal(payment.currency, "EGP");
  assert.equal(repository.__getOrder(order.id).status, "pending_payment");
});

test("resumes an active Kashier session without creating a duplicate session", async () => {
  const order = repository.__seedOrder({ totalMinor: 49000 });
  let fetchCalls = 0;

  globalThis.fetch = async () => {
    fetchCalls += 1;
    return kashierSessionResponse();
  };

  const first = await paymentRequest(order.id);
  assert.equal(first.status, 200);
  const firstBody = await first.json();

  const second = await paymentRequest(order.id);
  assert.equal(second.status, 200);
  const secondBody = await second.json();

  assert.equal(secondBody.redirectUrl, firstBody.redirectUrl);
  assert.equal(fetchCalls, 1);
  assert.equal(repository.__getPaymentsForOrder(order.id).length, 1);
});

test("definite Kashier rejection fails the attempt with sanitized detail and a retry creates a new attempt", async () => {
  const order = repository.__seedOrder({ totalMinor: 73500 });
  const calls = [];
  let responseIndex = 0;

  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    responseIndex += 1;

    if (responseIndex === 1) {
      return new Response(
        JSON.stringify({
          message: {
            en: "Rejected for customer@example.test token=super-secret-token-1234567890",
          },
        }),
        {
          status: 422,
          headers: { "content-type": "application/json" },
        }
      );
    }

    return kashierSessionResponse();
  };

  const first = await paymentRequest(order.id);
  assert.equal(first.status, 502);
  assert.equal(first.headers.get("cache-control"), "no-store");
  assert.deepEqual(await first.json(), {
    error: "PAYMENT_PROVIDER_REJECTED",
    message: "Payment provider rejected the payment request",
  });

  const afterRejection = repository.__getPaymentsForOrder(order.id);
  assert.equal(afterRejection.length, 1);
  assert.equal(afterRejection[0].provider, "kashier");
  assert.equal(afterRejection[0].status, "failed");
  assert.equal(afterRejection[0].failureCode, "KASHIER_REJECTED_422");
  assert.match(afterRejection[0].failureMessage, /Rejected for/);
  assert.equal(
    afterRejection[0].failureMessage.includes("customer@example.test"),
    false
  );
  assert.equal(
    afterRejection[0].failureMessage.includes("super-secret-token"),
    false
  );
  assert.equal(afterRejection[0].providerIntentionId, null);
  assert.equal(afterRejection[0].providerClientSecret, null);
  assert.equal(repository.__getOrder(order.id).status, "pending_payment");

  const second = await paymentRequest(order.id);
  assert.equal(second.status, 200);
  const secondBody = await second.json();
  assert.equal(secondBody.orderId, order.id);
  assert.equal(secondBody.paymentPhase, "pending");

  assert.equal(calls.length, 2);
  assert.equal(calls[1].body.amount, "735.00");
  assert.equal(calls[1].body.currency, "EGP");

  const payments = repository.__getPaymentsForOrder(order.id);
  assert.equal(payments.length, 2);
  assert.equal(payments[0].status, "failed");
  assert.equal(payments[0].attemptNo, 1);
  assert.equal(payments[1].status, "pending");
  assert.equal(payments[1].attemptNo, 2);
  assert.notEqual(
    payments[1].providerIntentionId,
    payments[0].providerIntentionId
  );
  assert.equal(payments[1].providerOrderId, null);
  assert.equal(repository.__getOrder(order.id).status, "pending_payment");
});

test("ambiguous Kashier outcomes keep the attempt pending and block duplicate sessions", async () => {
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
    { label: "HTTP 503", run: async () => new Response("{}", { status: 503 }) },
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
    {
      label: "mode-mismatched 200 response",
      run: async () =>
        kashierSessionResponse({
          clientSecret: "kcs_live_session-secret",
          sessionUrl:
            "https://payments.kashier.io/sessions/3f2b8a52-6c1e-4d7a-9b0f-1a2b3c4d5e6f#kcs_live_session-secret",
        }),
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
    assert.deepEqual(
      await response.json(),
      {
        error: "PAYMENT_PROVIDER_UNCERTAIN",
        message:
          "Payment initiation could not be confirmed. Check the payment status before trying again.",
      },
      testCase.label
    );
    assert.equal(fetchCalls, 1, testCase.label);

    const payments = repository.__getPaymentsForOrder(order.id);
    assert.equal(payments.length, 1, testCase.label);
    assert.equal(payments[0].provider, "kashier", testCase.label);
    assert.equal(payments[0].status, "pending", testCase.label);
    assert.equal(payments[0].providerIntentionId, null, testCase.label);
    assert.equal(payments[0].providerOrderId, null, testCase.label);
    assert.equal(payments[0].providerClientSecret, null, testCase.label);
    assert.equal(
      repository.__getOrder(order.id).status,
      "pending_payment",
      testCase.label
    );

    const immediateRetry = await paymentRequest(order.id);
    assert.equal(immediateRetry.status, 409, testCase.label);
    assert.equal(
      (await immediateRetry.json()).error,
      "PAYMENT_INITIATION_IN_PROGRESS",
      testCase.label
    );
    assert.equal(fetchCalls, 1, testCase.label);

    repository.__setPaymentUpdatedAt(
      payments[0].id,
      new Date(Date.now() - 60_000)
    );
    const staleRetry = await paymentRequest(order.id);
    assert.equal(staleRetry.status, 409, testCase.label);
    assert.equal(
      (await staleRetry.json()).error,
      "PAYMENT_RECONCILIATION_REQUIRED",
      testCase.label
    );
    assert.equal(fetchCalls, 1, testCase.label);
    assert.equal(
      repository.__getPaymentsForOrder(order.id).length,
      1,
      testCase.label
    );
  }
});

test("missing, mixed-mode, or invalid provider configuration returns 503 without provider calls or attempts", async () => {
  const cases = [
    {
      label: "missing secret key",
      env: { KASHIER_SECRET_KEY: undefined },
    },
    {
      label: "test key with live mode",
      env: { KASHIER_MODE: "live" },
    },
    {
      label: "invalid PAYMENT_PROVIDER",
      env: { PAYMENT_PROVIDER: "unknown" },
    },
  ];

  for (const testCase of cases) {
    applyKashierEnv(testCase.env);
    repository.__resetPayments();
    const order = repository.__seedOrder({ totalMinor: 24500 });
    let fetchCalls = 0;

    globalThis.fetch = async () => {
      fetchCalls += 1;
      return kashierSessionResponse();
    };

    const response = await paymentRequest(order.id);
    assert.equal(response.status, 503, testCase.label);
    assert.deepEqual(
      await response.json(),
      {
        error: "PAYMENTS_NOT_CONFIGURED",
        message: "Payments are not available right now",
      },
      testCase.label
    );
    assert.equal(fetchCalls, 0, testCase.label);
    assert.equal(repository.__getPaymentsForOrder(order.id).length, 0);
  }

  applyKashierEnv();
});
