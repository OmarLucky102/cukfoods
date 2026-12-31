import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { beforeEach, test } from "node:test";

import { NextRequest } from "next/server";

import { POST as createOrderRoute } from "@/app/api/orders/route";
import { GET as getOrderRoute } from "@/app/api/orders/[orderId]/route";
import { GET as getPaymentStatusRoute } from "@/app/api/orders/[orderId]/payment-status/route";
import {
  ORDER_ACCESS_COOKIE_NAME,
  ORDER_ACCESS_TTL_SECONDS,
  addOrderAccessTokenToCookie,
  createOrderAccessToken,
  verifyOrderAccessCookie,
  verifyOrderAccessToken,
} from "@/lib/server/order-access";
import {
  parseTrustedPaymentStatus,
  readReturnOrderId,
} from "@/lib/payment-client";

process.env.ORDER_ACCESS_TOKEN_SECRET =
  "test-order-access-secret-0123456789abcdef0123456789abcdef";
process.env.APP_BASE_URL = "https://app.example.test";
process.env.PAYMOB_SECRET_KEY = "test-secret-key";
process.env.PAYMOB_PUBLIC_KEY = "test-public-key";
process.env.PAYMOB_HMAC_SECRET = "test-hmac-secret";
process.env.PAYMOB_INTEGRATION_IDS = "6125322,6125746";

let ordersRepository;
let paymentsRepository;

beforeEach(async () => {
  ordersRepository = await import("./fakes/orders-repository.mjs");
  paymentsRepository = await import("./fakes/payments-repository.mjs");
  ordersRepository.__resetOrders();
  paymentsRepository.__resetPayments();
});

function orderPayload() {
  return {
    customer: {
      name: "Test Customer",
      phone: "01012345678",
      email: "test@example.com",
    },
    address: {
      governorate: "Cairo",
      city: "Nasr City",
      addressLine1: "1 Test Street",
    },
    locale: "en",
    paymentMethod: "online",
    items: [{ id: "chicken-pane", quantity: 1 }],
  };
}

function createOrderRequest(body, { cookie, idempotencyKey } = {}) {
  const headers = { "content-type": "application/json" };
  if (cookie) {
    headers.cookie = `${ORDER_ACCESS_COOKIE_NAME}=${cookie}`;
  }
  if (idempotencyKey) {
    headers["idempotency-key"] = idempotencyKey;
  }

  return new NextRequest("https://app.example.test/api/orders", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function readCookieHeader(response) {
  const headers =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [response.headers.get("set-cookie")];
  return headers.find((header) =>
    header?.startsWith(`${ORDER_ACCESS_COOKIE_NAME}=`)
  );
}

function readCookieValue(response) {
  const header = readCookieHeader(response);
  assert.ok(header, "order response should set guest access cookie");
  const [pair] = header.split(";");
  return pair.slice(ORDER_ACCESS_COOKIE_NAME.length + 1);
}

function statusRequest(orderId, cookie, query = "") {
  const headers = {};
  if (cookie !== undefined) {
    headers.cookie =
      cookie === null
        ? ""
        : `${ORDER_ACCESS_COOKIE_NAME}=${cookie}`;
  }

  return new NextRequest(
    `https://app.example.test/api/orders/${orderId}/payment-status${query}`,
    { headers }
  );
}

test("order creation sets a bounded HttpOnly cookie scoped to the orders API", async () => {
  const response = await createOrderRoute(createOrderRequest(orderPayload()));
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.match(body.orderId, /^[0-9a-f-]{36}$/);

  const cookieHeader = readCookieHeader(response);
  assert.ok(cookieHeader);
  assert.match(cookieHeader, /Path=\/api\/orders/);
  assert.match(cookieHeader, new RegExp(`Max-Age=${ORDER_ACCESS_TTL_SECONDS}`));
  assert.match(cookieHeader, /HttpOnly/);
  assert.match(cookieHeader, /SameSite=lax/i);
});

test("multiple guest orders keep independent access in one cookie collection", async () => {
  const firstResponse = await createOrderRoute(createOrderRequest(orderPayload()));
  assert.equal(firstResponse.status, 201);
  const firstOrder = await firstResponse.json();
  const firstCookie = readCookieValue(firstResponse);

  paymentsRepository.__seedOrder({
    orderId: firstOrder.orderId,
    totalMinor: firstOrder.totalMinor,
  });

  const secondResponse = await createOrderRoute(
    createOrderRequest(orderPayload(), { cookie: firstCookie })
  );
  assert.equal(secondResponse.status, 201);
  const secondOrder = await secondResponse.json();
  const secondCookie = readCookieValue(secondResponse);
  assert.notEqual(firstOrder.orderId, secondOrder.orderId);
  assert.match(secondCookie, /^v2\./);

  paymentsRepository.__seedOrder({
    orderId: secondOrder.orderId,
    totalMinor: secondOrder.totalMinor,
  });

  const firstWithSecondCookie = await getPaymentStatusRoute(
    statusRequest(firstOrder.orderId, secondCookie),
    { params: Promise.resolve({ orderId: firstOrder.orderId }) }
  );
  assert.equal(firstWithSecondCookie.status, 200);
  assert.equal((await firstWithSecondCookie.json()).paymentPhase, "not_started");

  const secondWithSecondCookie = await getPaymentStatusRoute(
    statusRequest(secondOrder.orderId, secondCookie),
    { params: Promise.resolve({ orderId: secondOrder.orderId }) }
  );
  assert.equal(secondWithSecondCookie.status, 200);

  const secondWithFirstCookie = await getPaymentStatusRoute(
    statusRequest(secondOrder.orderId, firstCookie),
    { params: Promise.resolve({ orderId: secondOrder.orderId }) }
  );
  assert.equal(secondWithFirstCookie.status, 401);
  assert.equal((await secondWithFirstCookie.json()).error, "ORDER_ACCESS_DENIED");

  const orderRouteResponse = await getOrderRoute(
    statusRequest(firstOrder.orderId, secondCookie),
    { params: Promise.resolve({ orderId: firstOrder.orderId }) }
  );
  assert.equal(orderRouteResponse.status, 200);

  const noCookie = await getPaymentStatusRoute(
    statusRequest(firstOrder.orderId, null),
    { params: Promise.resolve({ orderId: firstOrder.orderId }) }
  );
  assert.equal(noCookie.status, 401);
});

test("legacy single-token cookies still authorize and upgrade without dropping access", async () => {
  const firstId = randomUUID();
  const secondId = randomUUID();
  const firstLegacyToken = createOrderAccessToken(firstId);
  const secondToken = createOrderAccessToken(secondId);

  assert.equal(verifyOrderAccessCookie(firstLegacyToken, firstId), true);
  assert.equal(verifyOrderAccessCookie(firstLegacyToken, secondId), false);
  assert.equal(verifyOrderAccessToken(firstLegacyToken, firstId), true);

  const upgraded = addOrderAccessTokenToCookie(
    firstLegacyToken,
    secondId,
    secondToken
  );
  assert.match(upgraded, /^v2\./);
  assert.equal(verifyOrderAccessCookie(upgraded, firstId), true);
  assert.equal(verifyOrderAccessCookie(upgraded, secondId), true);

  paymentsRepository.__seedOrder({ orderId: firstId, totalMinor: 24500 });
  const response = await getPaymentStatusRoute(
    statusRequest(firstId, firstLegacyToken),
    { params: Promise.resolve({ orderId: firstId }) }
  );
  assert.equal(response.status, 200);
});

test("expired or invalid signed tokens are rejected", () => {
  const orderId = randomUUID();
  const expiredToken = createOrderAccessToken(
    orderId,
    Date.now() - (ORDER_ACCESS_TTL_SECONDS + 60) * 1000
  );
  assert.equal(verifyOrderAccessToken(expiredToken, orderId), false);
  assert.equal(verifyOrderAccessCookie(expiredToken, orderId), false);
  assert.equal(verifyOrderAccessCookie(createOrderAccessToken(randomUUID()), orderId), false);
  assert.equal(verifyOrderAccessCookie("v2.not-valid", orderId), false);
});

test("cookie collection stays below browser size limits and keeps the newest orders", () => {
  const orderIds = Array.from({ length: 25 }, () => randomUUID());
  let cookie = "";

  for (const orderId of orderIds) {
    const token = createOrderAccessToken(orderId);
    cookie = addOrderAccessTokenToCookie(cookie || undefined, orderId, token);
  }

  assert.ok(cookie.length <= 4096, `cookie length ${cookie.length}`);
  const encoded = cookie.slice("v2.".length);
  const tokens = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  assert.equal(tokens.length, 15);
  assert.equal(verifyOrderAccessCookie(cookie, orderIds[24]), true);
  assert.equal(verifyOrderAccessCookie(cookie, orderIds[10]), true);
  assert.equal(verifyOrderAccessCookie(cookie, orderIds[9]), false);
  assert.equal(verifyOrderAccessCookie(cookie, orderIds[0]), false);
});

test("order creation is idempotent for a repeated key and a new checkout gets a new order", async () => {
  const firstResponse = await createOrderRoute(
    createOrderRequest(orderPayload(), { idempotencyKey: "checkout-key-1" })
  );
  const firstBody = await firstResponse.json();
  assert.equal(firstResponse.status, 201);

  const repeatedResponse = await createOrderRoute(
    createOrderRequest(orderPayload(), { idempotencyKey: "checkout-key-1" })
  );
  const repeatedBody = await repeatedResponse.json();
  assert.equal(repeatedResponse.status, 200);
  assert.equal(repeatedBody.orderId, firstBody.orderId);
  assert.equal(ordersRepository.__getOrders().length, 1);

  const nextResponse = await createOrderRoute(
    createOrderRequest(orderPayload(), { idempotencyKey: "checkout-key-2" })
  );
  const nextBody = await nextResponse.json();
  assert.equal(nextResponse.status, 201);
  assert.notEqual(nextBody.orderId, firstBody.orderId);
  assert.equal(ordersRepository.__getOrders().length, 2);
});

test("confirmation and return status refresh is read-only, stable, and ignores redirect query parameters", async () => {
  const order = paymentsRepository.__seedOrder({
    status: "paid",
    totalMinor: 24500,
  });
  const payment = paymentsRepository.__seedPayment({
    orderId: order.id,
    status: "succeeded",
    providerTransactionId: "603234983",
    providerOrderId: "686713650",
    providerIntentionId: "pi_test_paid",
    integrationId: 6125322,
    merchantReference: "CUKPAY-paid",
  });
  const cookie = createOrderAccessToken(order.id);

  const first = await getPaymentStatusRoute(
    statusRequest(
      order.id,
      cookie,
      "?success=false&hmac=attacker&orderId=00000000-0000-4000-8000-000000000000"
    ),
    { params: Promise.resolve({ orderId: order.id }) }
  );
  const second = await getPaymentStatusRoute(
    statusRequest(order.id, cookie, "?success=true"),
    { params: Promise.resolve({ orderId: order.id }) }
  );

  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(first.headers.get("cache-control"), "no-store");
  const firstBody = await first.json();
  const secondBody = await second.json();
  assert.deepEqual(firstBody, secondBody);
  assert.deepEqual(Object.keys(firstBody).sort(), [
    "currency",
    "orderNumber",
    "orderStatus",
    "paymentMethod",
    "paymentPhase",
    "totalMinor",
  ]);
  assert.equal(firstBody.orderStatus, "paid");
  assert.equal(firstBody.paymentPhase, "confirmed");
  assert.equal(firstBody.totalMinor, 24500);
  assert.equal(firstBody.currency, "EGP");

  assert.equal(paymentsRepository.__getPaymentsForOrder(order.id).length, 1);
  assert.equal(
    paymentsRepository.__getPayment(payment.id).providerTransactionId,
    "603234983"
  );
});

test("return locator reads only orderId and trusted status parsing ignores extra fields", () => {
  assert.equal(
    readReturnOrderId(
      new URLSearchParams(
        "orderId=7457b142-f248-472d-b5a3-2e453e00e5b2&success=true&hmac=abc&amount_cents=1"
      )
    ),
    "7457b142-f248-472d-b5a3-2e453e00e5b2"
  );
  assert.equal(readReturnOrderId(new URLSearchParams("success=true&hmac=abc")), "");

  const parsed = parseTrustedPaymentStatus({
    orderNumber: "CUK-TEST",
    orderStatus: "paid",
    totalMinor: 24500,
    currency: "EGP",
    paymentMethod: "online",
    paymentPhase: "confirmed",
    success: true,
    hmac: "ignored",
  });
  assert.deepEqual(parsed, {
    orderNumber: "CUK-TEST",
    orderStatus: "paid",
    totalMinor: 24500,
    currency: "EGP",
    paymentMethod: "online",
    paymentPhase: "confirmed",
  });
  assert.equal(
    parseTrustedPaymentStatus({
      orderNumber: "CUK-TEST",
      orderStatus: "paid",
      totalMinor: 24500,
      currency: "EGP",
      paymentMethod: "online",
      paymentPhase: "unverified",
    }),
    null
  );
});
