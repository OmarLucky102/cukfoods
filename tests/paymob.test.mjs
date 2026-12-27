import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import {
  PaymobProviderError,
  buildPaymobCheckoutUrlForConfig,
  createPaymobIntention,
  extractSanitizedProviderErrorDetail,
  isDefiniteProviderRejectionStatus,
} from "@/lib/server/paymob";

const config = {
  secretKey: "sk_test_secret",
  publicKey: "pk_test_public",
  integrationIds: [6125322, 6125746],
  appBaseUrl: "https://app.example.test",
};

const intentionInput = {
  amountMinor: 24500,
  currency: "EGP",
  merchantReference: "CUKPAY-test-reference",
  paymentMethodIntegrationIds: [6125322, 6125746],
  locale: "en",
  orderId: "7457b142-f248-472d-b5a3-2e453e00e5b2",
  customer: {
    name: "Test Customer",
    phone: "+201012345678",
    email: "customer@example.test",
  },
  address: {
    governorate: "Cairo",
    city: "Nasr City",
    addressLine1: "1 Test Street",
    addressLine2: null,
    building: "1",
    floor: "2",
    apartment: "3",
  },
  items: [
    {
      name: "Chicken Pane",
      amountMinor: 24500,
      quantity: 1,
    },
  ],
};

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockFetchOnce(status, body, contentType = "application/json") {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const payload =
      typeof body === "string" ? body : body === undefined ? "" : JSON.stringify(body);

    return new Response(payload, {
      status,
      headers: { "content-type": contentType },
    });
  };

  return calls;
}

function validIntentionBody(overrides = {}) {
  return {
    id: "pi_test_123456",
    intention_order_id: 686713650,
    client_secret: "cs_test_secret",
    payment_methods: [
      { integration_id: 6125322 },
      { integration_id: 6125746 },
    ],
    ...overrides,
  };
}

test("classifies definite 4xx rejections while keeping timeout, throttling, and 5xx ambiguous", () => {
  for (const status of [400, 401, 403, 404, 406, 409, 410, 422, 451]) {
    assert.equal(isDefiniteProviderRejectionStatus(status), true, `status ${status}`);
  }

  for (const status of [408, 429, 500, 502, 503, 504]) {
    assert.equal(isDefiniteProviderRejectionStatus(status), false, `status ${status}`);
  }
});

test("returns a rejected provider error for HTTP 406 and other definite 4xx responses", async () => {
  for (const status of [400, 404, 406, 422]) {
    mockFetchOnce(status, { detail: "Provider rejected request" });

    await assert.rejects(
      () => createPaymobIntention(intentionInput, config),
      (error) => {
        assert.ok(error instanceof PaymobProviderError);
        assert.equal(error.kind, "rejected");
        assert.equal(error.statusCode, status);
        assert.match(error.providerDetail ?? "", /Provider rejected request/);
        return true;
      }
    );
  }
});

test("keeps 408, 429, and 5xx responses ambiguous", async () => {
  for (const status of [408, 429, 500, 502, 503]) {
    mockFetchOnce(status, { message: "Temporary provider issue" });

    await assert.rejects(
      () => createPaymobIntention(intentionInput, config),
      (error) => {
        assert.ok(error instanceof PaymobProviderError);
        assert.equal(error.kind, "ambiguous");
        assert.equal(error.statusCode, status);
        return true;
      }
    );
  }
});

test("keeps network failures and timeout-like fetch failures ambiguous", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };

  await assert.rejects(
    () => createPaymobIntention(intentionInput, config),
    (error) => {
      assert.ok(error instanceof PaymobProviderError);
      assert.equal(error.kind, "ambiguous");
      assert.equal(error.statusCode, null);
      return true;
    }
  );
});

test("rejects malformed successful responses as ambiguous", async () => {
  mockFetchOnce(200, "not json", "text/plain");

  await assert.rejects(
    () => createPaymobIntention(intentionInput, config),
    (error) => {
      assert.ok(error instanceof PaymobProviderError);
      assert.equal(error.kind, "ambiguous");
      assert.equal(error.statusCode, 200);
      return true;
    }
  );

  mockFetchOnce(200, { id: "pi_test", client_secret: "cs" });

  await assert.rejects(
    () => createPaymobIntention(intentionInput, config),
    (error) => {
      assert.ok(error instanceof PaymobProviderError);
      assert.equal(error.kind, "ambiguous");
      assert.equal(error.statusCode, 200);
      return true;
    }
  );
});

test("sends numeric payment_methods and preserves the Paymob checkout redirect parameters", async () => {
  const calls = mockFetchOnce(200, validIntentionBody());

  const result = await createPaymobIntention(intentionInput, config);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://accept.paymob.com/v1/intention/");
  const sent = JSON.parse(calls[0].init.body);
  assert.deepEqual(sent.payment_methods, [6125322, 6125746]);
  assert.equal(sent.amount, 24500);
  assert.equal(sent.currency, "EGP");
  assert.equal(sent.special_reference, "CUKPAY-test-reference");
  assert.equal(sent.redirection_url, "https://app.example.test/en/checkout/return/7457b142-f248-472d-b5a3-2e453e00e5b2");
  assert.equal(sent.notification_url, "https://app.example.test/api/webhooks/paymob");
  assert.equal(result.intention.intentionId, "pi_test_123456");
  assert.equal(result.intention.providerOrderId, "686713650");
  assert.equal(result.intention.clientSecret, "cs_test_secret");
  assert.equal(result.intention.integrationId, null);
  assert.deepEqual(result.intention.integrationIds, [6125322, 6125746]);
  assert.equal(
    buildPaymobCheckoutUrlForConfig(result.intention.clientSecret, config),
    "https://eg.checkout.paymob.com/?publicKey=pk_test_public&clientSecret=cs_test_secret"
  );
});

test("parses every accepted payment method, including string IDs and payment_keys fallback", async () => {
  mockFetchOnce(
    200,
    validIntentionBody({
      payment_methods: [
        { integration_id: 6125322 },
        { integration: "6125746" },
        { integration_id: 6125322 },
        "6125322",
      ],
    })
  );
  const multiple = await createPaymobIntention(intentionInput, config);
  assert.deepEqual(multiple.intention.integrationIds, [6125322, 6125746]);
  assert.equal(multiple.intention.integrationId, null);

  mockFetchOnce(
    200,
    validIntentionBody({
      payment_methods: [{ integration_id: "6125322" }],
    })
  );
  const single = await createPaymobIntention(intentionInput, config);
  assert.deepEqual(single.intention.integrationIds, [6125322]);
  assert.equal(single.intention.integrationId, 6125322);

  mockFetchOnce(
    200,
    validIntentionBody({
      payment_methods: undefined,
      payment_keys: [
        { integration: 6125322 },
        { integration: 6125746 },
      ],
    })
  );
  const fallback = await createPaymobIntention(intentionInput, config);
  assert.deepEqual(fallback.intention.integrationIds, [6125322, 6125746]);
  assert.equal(fallback.intention.integrationId, null);
});

test("uses payment_keys order id fallback when intention_order_id is absent", async () => {
  mockFetchOnce(
    200,
    validIntentionBody({
      intention_order_id: undefined,
      payment_methods: undefined,
      payment_keys: [{ order_id: 686700001, integration: 6125322 }],
    })
  );

  const result = await createPaymobIntention(intentionInput, config);
  assert.equal(result.intention.providerOrderId, "686700001");
  assert.equal(result.intention.integrationId, 6125322);
});

test("extracts only allowlisted, sanitized provider error details", async () => {
  const detail = extractSanitizedProviderErrorDetail({
    detail:
      "Invalid payment_methods for test@example.com phone +201012345678 token=super-secret-value-abcdefghijklmnopqrstuvwxyz",
  });

  assert.ok(detail);
  assert.equal(detail.includes("test@example.com"), false);
  assert.equal(detail.includes("+201012345678"), false);
  assert.equal(detail.includes("super-secret-value"), false);
  assert.match(detail, /\[redacted-email\]/);
  assert.match(detail, /\[redacted-number\]/);
  assert.match(detail, /token=\[redacted\]/);

  const fields = extractSanitizedProviderErrorDetail({
    payment_methods: ["bad"],
    billing_data: { phone_number: "bad", email: "bad" },
  });
  assert.equal(fields, "invalid fields: billing_data.phone_number, billing_data.email, payment_methods");

  const unsafe = extractSanitizedProviderErrorDetail({
    unexpected: "should not be logged",
    nested: { secret: "nope" },
  });
  assert.equal(unsafe, null);
});
