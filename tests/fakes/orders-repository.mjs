import { randomUUID } from "node:crypto";

const ordersByKey = new Map();
const ordersById = new Map();

export function __resetOrders() {
  ordersByKey.clear();
  ordersById.clear();
}

export function __getOrders() {
  return [...ordersById.values()].map((order) => ({ ...order }));
}

export async function createOrder(input, idempotencyKey) {
  const existing = ordersByKey.get(idempotencyKey);

  if (existing) {
    return { order: { ...existing.summary }, created: false };
  }

  const orderId = randomUUID();
  const orderNumber = `CUK-TEST-${orderId.slice(0, 10).toUpperCase()}`;
  const summary = {
    orderId,
    orderNumber,
    totalMinor: input.order.subtotalMinor,
    currency: "EGP",
  };
  const record = {
    summary,
    idempotencyKey,
    input,
  };

  ordersByKey.set(idempotencyKey, record);
  ordersById.set(orderId, record);

  return { order: { ...summary }, created: true };
}
