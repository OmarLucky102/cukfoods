import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, mock, test } from "node:test";

import {
  KashierConfigurationError,
  getKashierConfig,
  getKashierWebhookConfig,
} from "@/lib/server/kashier-config";
import {
  KashierProviderError,
  buildKashierCheckoutUrl,
  buildKashierReturnUrl,
  buildKashierServerWebhookUrl,
  createKashierPaymentSession,
  createKashierWebhookSignaturePayload,
  extractSanitizedProviderErrorDetail,
  formatKashierAmount,
  isDefiniteKashierRejectionStatus,
  parseKashierAmountToMinor,
  verifyKashierWebhookSignature,
} from "@/lib/server/kashier";
import {
  PaymentProviderConfigurationError,
  getActivePaymentProvider,
} from "@/lib/server/payment-provider";
import {
  isKashierCheckoutUrl,
  isPaymobCheckoutUrl,
  isPaymentCheckoutUrl,
} from "@/lib/payment-client";

const originalFetch = globalThis.fetch;
const ORIGINAL_ENV = { ...process.env };
const ENV_KEYS = [
  "PAYMENT_PROVIDER",
  "KASHIER_MERCHANT_ID",
  "KASHIER_PAYMENT_API_KEY",
  "KASHIER_SECRET_KEY",
  "KASHIER_MODE",
  "APP_BASE_URL",
];

const config = {
  merchantId: "MID-TEST-123",
  paymentApiKey: "payment-api-key",
  secretKey: "ksk_test_secret-key",
  mode: "test",
  apiBaseUrl: "https://test-api.kashier.io",
  appBaseUrl: "https://app.example.test",
  checkoutBaseUrl: "https://payments.kashier.io",
};

const sessionId = "3f2b8a52-6c1e-4d7a-9b0f-1a2b3c4d5e6f";
const clientSecret = "kcs_test_session-secret";
const sessionUrl = `https://payments.kashier.io/sessions/${sessionId}#${clientSecret}`;

const sessionInput = {
  amountMinor: 24500,
  currency: "EGP",
  merchantReference: "CUKPAY-test-reference",
  locale: "en",
  orderId: "7457b142-f248-472d-b5a3-2e453e00e5b2",
  customer: {
    name: "Test Customer",
    phone: "+201012345678",
    email: "customer@example.test",
  },
  items: [
    {
      name: "Chicken Pane",
      amountMinor: 24500,
      quantity: 1,
    },
  ],
};

function restoreEnv() {
  for (const key of ENV_KEYS) {
    if (ORIGINAL_ENV[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = ORIGINAL_ENV[key];
    }
  }
}

beforeEach(() => {
  restoreEnv();
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  mock.restoreAll();
  restoreEnv();
});

function mockFetchOnce(status, body, contentType = "application/json") {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const payload =
      typeof body === "string"
        ? body
        : body === undefined
          ? ""
          : JSON.stringify(body);

    return new Response(payload, {
      status,
      headers: { "content-type": contentType },
    });
  };

  return calls;
}

function createdSessionBody(overrides = {}) {
  return {
    status: "CREATED",
    merchantId: config.merchantId,
    sessionId,
    clientSecret,
    sessionUrl,
    ...overrides,
  };
}

test("formats and parses Kashier EGP decimal amounts without losing piastres", () => {
  assert.equal(formatKashierAmount(1), "0.01");
  assert.equal(formatKashierAmount(24500), "245.00");
  assert.equal(formatKashierAmount(73505), "735.05");

  assert.equal(parseKashierAmountToMinor("245.00"), 24500);
  assert.equal(parseKashierAmountToMinor("245"), 24500);
  assert.equal(parseKashierAmountToMinor("245.5"), 24550);
  assert.equal(parseKashierAmountToMinor(245), 24500);
  assert.equal(parseKashierAmountToMinor(11179.51), 1117951);

  for (const invalid of ["", " ", "1.234", "-1", "abc", null, undefined, {}, NaN]) {
    assert.equal(parseKashierAmountToMinor(invalid), null, String(invalid));
  }
});

test("builds return, webhook, and hosted checkout URLs with strict validation", () => {
  assert.equal(
    buildKashierReturnUrl("https://app.example.test", "ar", "order-1"),
    "https://app.example.test/ar/checkout/return/order-1"
  );
  assert.equal(
    buildKashierServerWebhookUrl("https://app.example.test"),
    "https://app.example.test/api/webhooks/kashier"
  );
  assert.equal(buildKashierCheckoutUrl(sessionId, clientSecret), sessionUrl);
  assert.equal(buildKashierCheckoutUrl("../bad", clientSecret), null);
  assert.equal(buildKashierCheckoutUrl(sessionId, "not-a-secret"), null);

  assert.equal(isKashierCheckoutUrl(sessionUrl), true);
  assert.equal(isPaymentCheckoutUrl(sessionUrl), true);
  assert.equal(isPaymobCheckoutUrl(sessionUrl), false);

  const invalidUrls = [
    sessionUrl.replace("https:", "http:"),
    sessionUrl.replace("payments.kashier.io", "payments.kashier.io.evil.test"),
    sessionUrl.replace("payments.kashier.io", "evil.test"),
    `${sessionUrl}?next=https://evil.test`,
    `https://payments.kashier.io/sessions/${sessionId}`,
    `https://payments.kashier.io/sessions/${sessionId}#bad`,
    `https://payments.kashier.io/other/${sessionId}#${clientSecret}`,
  ];

  for (const url of invalidUrls) {
    assert.equal(isKashierCheckoutUrl(url), false, url);
    assert.equal(isPaymentCheckoutUrl(url), false, url);
  }

  assert.equal(
    isPaymentCheckoutUrl(
      "https://eg.checkout.paymob.com/?publicKey=pk_test&clientSecret=cs_test"
    ),
    true
  );
});

test("selects the active payment provider explicitly or by Kashier configuration", () => {
  assert.equal(getActivePaymentProvider({}), "paymob");
  assert.equal(getActivePaymentProvider({ PAYMENT_PROVIDER: "paymob" }), "paymob");
  assert.equal(
    getActivePaymentProvider({ PAYMENT_PROVIDER: "PAYMOB" }),
    "paymob"
  );
  assert.equal(
    getActivePaymentProvider({ PAYMENT_PROVIDER: "kashier" }),
    "kashier"
  );
  assert.equal(
    getActivePaymentProvider({ KASHIER_MERCHANT_ID: "MID-ONLY" }),
    "kashier"
  );
  assert.equal(
    getActivePaymentProvider({ KASHIER_MODE: "test", PAYMENT_PROVIDER: "paymob" }),
    "paymob"
  );
  assert.throws(
    () => getActivePaymentProvider({ PAYMENT_PROVIDER: "unknown" }),
    PaymentProviderConfigurationError
  );
});

test("validates Kashier configuration strictly and prevents test/live key mixing", () => {
  assert.throws(() => getKashierConfig(), KashierConfigurationError);
  assert.throws(() => getKashierWebhookConfig(), KashierConfigurationError);

  process.env.KASHIER_MERCHANT_ID = "MID-TEST-123";
  process.env.KASHIER_PAYMENT_API_KEY = "payment-api-key";
  process.env.KASHIER_SECRET_KEY = "ksk_test_secret-key";
  process.env.KASHIER_MODE = "test";
  process.env.APP_BASE_URL = "https://app.example.test";

  const loaded = getKashierConfig();
  assert.equal(loaded.apiBaseUrl, "https://test-api.kashier.io");
  assert.equal(loaded.checkoutBaseUrl, "https://payments.kashier.io");
  assert.equal(loaded.appBaseUrl, "https://app.example.test");

  assert.equal(getKashierWebhookConfig().merchantId, "MID-TEST-123");

  process.env.KASHIER_MODE = "live";
  assert.throws(() => getKashierConfig(), KashierConfigurationError);
  process.env.KASHIER_SECRET_KEY = "ksk_live_secret-key";
  process.env.KASHIER_PAYMENT_API_KEY = "ksk_test_payment-key";
  assert.throws(() => getKashierWebhookConfig(), KashierConfigurationError);

  process.env.KASHIER_PAYMENT_API_KEY = "payment-api-key";
  process.env.KASHIER_MODE = "invalid";
  assert.throws(() => getKashierConfig(), KashierConfigurationError);

  process.env.KASHIER_MODE = "test";
  process.env.KASHIER_SECRET_KEY = "ksk_test_secret-key";
  process.env.APP_BASE_URL = "https://app.example.test/path";
  assert.throws(() => getKashierConfig(), KashierConfigurationError);
  process.env.APP_BASE_URL = "https://user:pass@app.example.test";
  assert.throws(() => getKashierConfig(), KashierConfigurationError);
  process.env.APP_BASE_URL = "https://app.example.test?x=1";
  assert.throws(() => getKashierConfig(), KashierConfigurationError);
});

test("creates a session with official headers, required fields, Card/Wallet methods, and exact sessionUrl", async () => {
  const calls = mockFetchOnce(200, createdSessionBody());

  const result = await createKashierPaymentSession(sessionInput, config);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://test-api.kashier.io/v3/payment/sessions");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.Authorization, config.secretKey);
  assert.equal(calls[0].init.headers["api-key"], config.paymentApiKey);
  assert.equal(calls[0].init.headers["Content-Type"], "application/json");
  assert.equal(calls[0].init.headers["api-key"].includes("kcs_"), false);

  const sent = JSON.parse(calls[0].init.body);
  assert.equal(sent.amount, "245.00");
  assert.equal(sent.currency, "EGP");
  assert.equal(sent.order, "CUKPAY-test-reference");
  assert.equal(Object.hasOwn(sent, "merchantOrderId"), false);
  assert.equal(sent.merchantId, "MID-TEST-123");
  assert.equal(sent.display, "en");
  assert.equal(sent.type, "one-time");
  assert.equal(sent.allowedMethods, "card,wallet");
  assert.equal(sent.defaultMethod, "card");
  assert.equal(sent.maxFailureAttempts, 3);
  assert.equal(
    sent.merchantRedirect,
    "https://app.example.test/en/checkout/return/7457b142-f248-472d-b5a3-2e453e00e5b2"
  );
  assert.equal(
    sent.serverWebhook,
    "https://app.example.test/api/webhooks/kashier"
  );
  assert.deepEqual(sent.customer, {
    email: "customer@example.test",
    reference: "7457b142-f248-472d-b5a3-2e453e00e5b2",
  });
  assert.equal(typeof sent.expireAt, "string");
  assert.ok(Date.parse(sent.expireAt) > Date.now());
  assert.equal(JSON.stringify(sent).includes(config.secretKey), false);
  assert.equal(JSON.stringify(sent).includes(config.paymentApiKey), false);

  assert.equal(result.session.sessionId, sessionId);
  assert.equal(result.session.clientSecret, clientSecret);
  assert.equal(result.session.sessionUrl, sessionUrl);
});

test("rejects malformed or mode-mismatched session responses as ambiguous", async () => {
  const invalidBodies = [
    {},
    createdSessionBody({ status: "FAILED" }),
    createdSessionBody({ merchantId: "MID-OTHER" }),
    createdSessionBody({ sessionId: "../bad" }),
    createdSessionBody({ clientSecret: "not-a-secret" }),
    createdSessionBody({ clientSecret: "kcs_live_session-secret" }),
    createdSessionBody({
      sessionUrl: `https://evil.test/sessions/${sessionId}#${clientSecret}`,
    }),
    createdSessionBody({ sessionUrl: `https://payments.kashier.io/sessions/${sessionId}` }),
    "not-json",
  ];

  for (const body of invalidBodies) {
    globalThis.fetch = async () =>
      new Response(typeof body === "string" ? body : JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      });

    await assert.rejects(
      () => createKashierPaymentSession(sessionInput, config),
      (error) => {
        assert.ok(error instanceof KashierProviderError);
        assert.equal(error.kind, "ambiguous");
        assert.equal(error.statusCode, 200);
        return true;
      },
      String(body)
    );
  }
});

test("classifies definite 4xx rejections and keeps timeouts, throttling, 5xx, and network errors ambiguous", async () => {
  for (const status of [400, 401, 403, 404, 409, 422]) {
    assert.equal(isDefiniteKashierRejectionStatus(status), true);
  }
  for (const status of [408, 429, 500, 502, 503]) {
    assert.equal(isDefiniteKashierRejectionStatus(status), false);
  }

  for (const status of [400, 401, 404, 422]) {
    mockFetchOnce(status, {
      message: {
        en: "Rejected for customer@example.test token=super-secret-token-1234567890",
      },
    });

    await assert.rejects(
      () => createKashierPaymentSession(sessionInput, config),
      (error) => {
        assert.ok(error instanceof KashierProviderError);
        assert.equal(error.kind, "rejected");
        assert.equal(error.statusCode, status);
        assert.match(error.providerDetail ?? "", /Rejected for/);
        assert.equal(error.providerDetail.includes("customer@example.test"), false);
        assert.equal(error.providerDetail.includes("super-secret"), false);
        return true;
      }
    );
  }

  for (const status of [408, 429, 500, 502, 503]) {
    mockFetchOnce(status, { message: "Temporary provider issue" });

    await assert.rejects(
      () => createKashierPaymentSession(sessionInput, config),
      (error) => {
        assert.ok(error instanceof KashierProviderError);
        assert.equal(error.kind, "ambiguous");
        assert.equal(error.statusCode, status);
        return true;
      }
    );
  }

  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };

  await assert.rejects(
    () => createKashierPaymentSession(sessionInput, config),
    (error) => {
      assert.ok(error instanceof KashierProviderError);
      assert.equal(error.kind, "ambiguous");
      assert.equal(error.statusCode, null);
      return true;
    }
  );
});

test("extracts only sanitized provider error details", () => {
  const detail = extractSanitizedProviderErrorDetail({
    message: {
      en: "Invalid expireAt for test@example.test phone +201012345678 password=verysecretvalue",
    },
  });

  assert.ok(detail);
  assert.match(detail, /Invalid expireAt/);
  assert.equal(detail.includes("test@example.test"), false);
  assert.equal(detail.includes("+201012345678"), false);
  assert.equal(detail.includes("verysecretvalue"), false);

  assert.equal(
    extractSanitizedProviderErrorDetail({
      unexpected: "should not be logged",
      nested: { secret: "nope" },
    }),
    null
  );
});

test("builds the documented Kashier webhook signature payload and verifies timing-safe signatures", () => {
  const data = {
    amount: 1,
    channel: "online | e-commerce",
    currency: "EGP",
    kashierOrderId: "9ad06b17-755b-4e21-9774-aff3e2726ac9",
    merchantOrderId: "1653481557813",
    method: "card",
    orderReference: "TEST-ORD-38855",
    status: "SUCCESS",
    transactionId: "TX-249893963",
    transactionResponseCode: "00",
    signatureKeys: [
      "transactionId",
      "amount",
      "channel",
      "currency",
      "kashierOrderId",
      "merchantOrderId",
      "method",
      "orderReference",
      "status",
      "transactionResponseCode",
    ],
  };

  assert.equal(
    createKashierWebhookSignaturePayload(data),
    "amount=1&channel=online%20%7C%20e-commerce&currency=EGP&kashierOrderId=9ad06b17-755b-4e21-9774-aff3e2726ac9&merchantOrderId=1653481557813&method=card&orderReference=TEST-ORD-38855&status=SUCCESS&transactionId=TX-249893963&transactionResponseCode=00"
  );

  const expected =
    "9610477b2255b2a8ef84fd89adfaa5f1305ff9c20324205851890f1ea03109f4";
  const actual = createHmac("sha256", "11111")
    .update(createKashierWebhookSignaturePayload(data), "utf8")
    .digest("hex");
  assert.equal(actual, expected);

  assert.equal(verifyKashierWebhookSignature(data, actual, "11111"), true);
  assert.equal(
    verifyKashierWebhookSignature(data, actual.toUpperCase(), "11111"),
    true
  );
  assert.equal(verifyKashierWebhookSignature(data, "0".repeat(64), "11111"), false);
  assert.equal(verifyKashierWebhookSignature(data, "not-hex", "11111"), false);
  assert.equal(verifyKashierWebhookSignature(data, null, "11111"), false);
  assert.equal(verifyKashierWebhookSignature(data, actual, "wrong-key"), false);
  assert.equal(
    verifyKashierWebhookSignature({ ...data, amount: 2 }, actual, "11111"),
    false
  );
  assert.equal(
    verifyKashierWebhookSignature(
      { ...data, signatureKeys: ["amount", "missingKey"] },
      actual,
      "11111"
    ),
    false
  );
});
