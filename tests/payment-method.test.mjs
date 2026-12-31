import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { NextRequest } from "next/server";

import { GET as getStatus } from "@/app/api/orders/[orderId]/payment-status/route";
import { POST as startPayment } from "@/app/api/orders/[orderId]/payments/route";
import { POST as createOrder } from "@/app/api/orders/route";
import { createOrderAccessToken } from "@/lib/server/order-access";

process.env.ORDER_ACCESS_TOKEN_SECRET =
  "test-order-access-secret-0123456789abcdef0123456789abcdef";

let orders;
let payments;

beforeEach(async () => {
  Object.assign(process.env, {
    APP_BASE_URL: "https://app.example.test",
    PAYMENT_PROVIDER: "kashier",
    KASHIER_MERCHANT_ID: "MID-TEST-123",
    KASHIER_PAYMENT_API_KEY: "payment-api-key",
    KASHIER_SECRET_KEY: "ksk_test_secret-key",
    KASHIER_MODE: "test",
  });
  orders = await import("./fakes/orders-repository.mjs");
  payments = await import("./fakes/payments-repository.mjs");
  orders.__resetOrders();
  payments.__resetPayments();
});

function place(paymentMethod) {
  return createOrder(
    new NextRequest("https://app.example.test/api/orders", {
      method: "POST",
      body: JSON.stringify({
        customer: { name: "Test Customer", phone: "01012345678" },
        address: {
          governorate: "Cairo",
          city: "Nasr City",
          addressLine1: "1 Test Street",
        },
        locale: "en",
        paymentMethod,
        items: [{ id: "chicken-pane", quantity: 1 }],
      }),
    })
  );
}

test("stores the payment method the customer chose", async () => {
  for (const method of ["cash_on_delivery", "online"]) {
    orders.__resetOrders();
    assert.equal((await place(method)).status, 201);
    assert.equal(orders.__getOrders()[0].input.paymentMethod, method);
  }
});

test("rejects a missing or unknown payment method", async () => {
  for (const method of [undefined, null, "", "free", "CASH_ON_DELIVERY"]) {
    assert.equal((await place(method)).status, 400);
  }
  assert.equal(orders.__getOrders().length, 0);
});

test("a cash order reports its method and cannot start an online payment", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("the provider must not be called");
  });
  const order = payments.__seedOrder({ paymentMethod: "cash_on_delivery" });
  const request = (path, method) =>
    new NextRequest(`https://app.example.test/api/orders/${order.id}/${path}`, {
      method,
      headers: {
        cookie: `cuk_order_access=${createOrderAccessToken(order.id)}`,
      },
    });
  const context = { params: Promise.resolve({ orderId: order.id }) };

  const status = await getStatus(request("payment-status", "GET"), context);
  assert.equal((await status.json()).paymentMethod, "cash_on_delivery");

  const started = await startPayment(request("payments", "POST"), context);
  assert.equal(started.status, 409);
  assert.equal((await started.json()).error, "ORDER_NOT_PAYABLE");
  assert.equal(payments.__getPaymentsForOrder(order.id).length, 0);
  assert.equal(fetchMock.mock.callCount(), 0);
});
