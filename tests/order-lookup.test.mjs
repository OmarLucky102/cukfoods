import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { POST as lookupRoute } from "@/app/api/orders/lookup/route";

import {
  __resetLookupOrders,
  __seedLookupOrder,
} from "./fakes/order-lookup-repository.mjs";

const ORDER_NUMBER = "CUK-20261231-0123ABCDEF";
const order = { orderNumber: ORDER_NUMBER, totalMinor: 24500, items: [] };

beforeEach(() => {
  __resetLookupOrders();
  __seedLookupOrder("+201012345678", order);
});

function lookup(body) {
  return lookupRoute(
    new Request("https://app.example.test/api/orders/lookup", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  );
}

test("a phone number alone never returns orders", async () => {
  const response = await lookup({ phone: "01012345678" });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "INVALID_ORDER_NUMBER" });
});

test("the matching order number and phone return the order uncached", async () => {
  const response = await lookup({
    orderNumber: ` ${ORDER_NUMBER.toLowerCase()} `,
    phone: "010 1234 5678",
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { order });
});

test("a wrong phone and an unknown order are indistinguishable", async () => {
  const wrongPhone = await lookup({
    orderNumber: ORDER_NUMBER,
    phone: "01112345678",
  });
  const unknownOrder = await lookup({
    orderNumber: "CUK-20261231-FFFFFFFFFF",
    phone: "01012345678",
  });

  assert.equal(wrongPhone.status, 404);
  assert.equal(unknownOrder.status, 404);
  assert.deepEqual(await wrongPhone.json(), await unknownOrder.json());
});

test("malformed input is rejected", async () => {
  assert.equal((await lookup("not json")).status, 400);
  assert.equal(
    (await lookup({ orderNumber: ORDER_NUMBER, phone: "123" })).status,
    400
  );
  assert.equal(
    (await lookup({ orderNumber: { $ne: null }, phone: "01012345678" })).status,
    400
  );
});
