import "server-only";

import type { RowDataPacket } from "mysql2/promise";

import type { PaymentMethod } from "@/lib/payment-method";
import { getDbPool } from "@/lib/server/db";

export type OrderLookupPaymentStatus =
  | "paid"
  | "pending"
  | "cash_on_delivery"
  | "failed"
  | "refunded";

export type OrderLookupResult = {
  orderNumber: string;
  createdAt: string;
  totalMinor: number;
  paymentStatus: OrderLookupPaymentStatus;
  fulfillmentStatus: string;
  items: { name: string; quantity: number; lineTotalMinor: number }[];
};

type OrderRow = RowDataPacket & {
  id: string;
  order_number: string;
  status: string;
  payment_method: PaymentMethod;
  fulfillment_status: string;
  total_minor: number;
  created_at: Date;
  payment_status: string | null;
};

type ItemRow = RowDataPacket & {
  product_name: string;
  quantity: number;
  line_total_minor: number;
};

function toPaymentStatus(
  orderStatus: string,
  paymentMethod: PaymentMethod,
  paymentStatus: string | null
): OrderLookupPaymentStatus {
  // The order status is authoritative.
  if (orderStatus === "paid") return "paid";
  if (orderStatus === "refunded") return "refunded";
  if (paymentMethod === "cash_on_delivery") return "cash_on_delivery";

  if (
    paymentStatus === "failed" ||
    paymentStatus === "expired" ||
    paymentStatus === "cancelled"
  ) {
    return "failed";
  }

  return "pending";
}

/**
 * Finds one order only when both the order number and the phone it was placed
 * with match. Callers must not reveal which of the two was wrong.
 */
export async function findOrderForCustomer(
  orderNumber: string,
  phoneE164: string
): Promise<OrderLookupResult | null> {
  const pool = getDbPool();

  const [orders] = await pool.execute<OrderRow[]>(
    `SELECT
       o.id,
       o.order_number,
       o.status,
       o.payment_method,
       o.fulfillment_status,
       o.total_minor,
       o.created_at,
       (
         SELECT p.status
         FROM payments p
         WHERE p.order_id = o.id
         ORDER BY p.attempt_no DESC
         LIMIT 1
       ) AS payment_status
     FROM orders o
     WHERE o.order_number = ? AND o.phone_e164 = ?
     LIMIT 1`,
    [orderNumber, phoneE164]
  );

  const order = orders[0];

  if (!order) {
    return null;
  }

  const [items] = await pool.execute<ItemRow[]>(
    `SELECT product_name, quantity, line_total_minor
     FROM order_items
     WHERE order_id = ?
     ORDER BY created_at ASC`,
    [order.id]
  );

  return {
    orderNumber: order.order_number,
    createdAt: order.created_at.toISOString(),
    totalMinor: Number(order.total_minor),
    paymentStatus: toPaymentStatus(
      order.status,
      order.payment_method,
      order.payment_status
    ),
    fulfillmentStatus: order.fulfillment_status,
    items: items.map((item) => ({
      name: item.product_name,
      quantity: item.quantity,
      lineTotalMinor: Number(item.line_total_minor),
    })),
  };
}
