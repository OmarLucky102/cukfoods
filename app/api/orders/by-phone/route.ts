
import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getDbPool } from "@/lib/server/db";


type OrderRow = RowDataPacket & {
  id: string;
  order_number: string;
  status: string;
  fulfillment_status: string;
  total_minor: number;
  currency: string;
  created_at: string | Date;
  payment_status: string | null;
  payment_method: string | null;
};

type ItemRow = RowDataPacket & {
  order_id: string;
  product_name: string;
  quantity: number;
  unit_price_minor: number;
};

function normalizeEgyptianPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;

  let phone = value.replace(/[\s\-().]/g, "");

  // Accept Egyptian local and international formats.
  if (phone.startsWith("00")) {
    phone = `+${phone.slice(2)}`;
  }

  if (phone.startsWith("01") && phone.length === 11) {
    phone = `+20${phone.slice(1)}`;
  } else if (phone.startsWith("201") && phone.length === 12) {
    phone = `+${phone}`;
  } else if (
    phone.startsWith("+201") &&
    phone.length === 13
  ) {
    // Already in E.164 format.
  } else {
    return null;
  }

  // Egyptian mobile prefixes: 010, 011, 012, 015.
  if (!/^\+201[0125]\d{8}$/.test(phone)) {
    return null;
  }

  return phone;
}

function getPaymentStatus(
  orderStatus: string,
  paymentStatus: string | null
): "paid" | "pending" | "failed" | "refunded" {
  // The order status is authoritative.
  if (orderStatus === "paid") return "paid";
  if (orderStatus === "refunded") return "refunded";

  if (
    paymentStatus === "failed" ||
    paymentStatus === "expired" ||
    paymentStatus === "cancelled"
  ) {
    return "failed";
  }

  return "pending";
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const phoneE164 = normalizeEgyptianPhone(body?.phone);

    if (!phoneE164) {
      return NextResponse.json(
        { error: "Invalid Egyptian mobile number." },
        { status: 400 }
      );
    }

    const pool = getDbPool();

    const [orderRows] = await pool.execute<OrderRow[]>(
      `
        SELECT
          o.id,
          o.order_number,
          o.status,
          o.fulfillment_status,
          o.total_minor,
          o.currency,
          o.created_at,
          p.status AS payment_status,
          p.method AS payment_method
        FROM orders o
        LEFT JOIN payments p
          ON p.id = (
            SELECT p2.id
            FROM payments p2
            WHERE p2.order_id = o.id
            ORDER BY p2.attempt_no DESC
            LIMIT 1
          )
        WHERE o.phone_e164 = ?
        ORDER BY o.created_at DESC
        LIMIT 50
      `,
      [phoneE164]
    );

    if (orderRows.length === 0) {
      return NextResponse.json({ orders: [] });
    }

    const orderIds = orderRows.map((order) => order.id);
    const placeholders = orderIds.map(() => "?").join(", ");

    const [itemRows] = await pool.execute<ItemRow[]>(
      `
        SELECT
          order_id,
          product_name,
          quantity,
          unit_price_minor
        FROM order_items
        WHERE order_id IN (${placeholders})
        ORDER BY created_at ASC
      `,
      orderIds
    );

    const itemsByOrder = new Map<string, ItemRow[]>();

    for (const item of itemRows) {
      const items = itemsByOrder.get(item.order_id) ?? [];
      items.push(item);
      itemsByOrder.set(item.order_id, items);
    }

    const orders = orderRows.map((order) => {
      const items = itemsByOrder.get(order.id) ?? [];

      return {
        id: order.id,
        orderNumber: order.order_number,
        createdAt:
          order.created_at instanceof Date
            ? order.created_at.toISOString()
            : order.created_at,
        total: order.total_minor / 100,
        currency: order.currency,
        paymentStatus: getPaymentStatus(
          order.status,
          order.payment_status
        ),
        paymentMethod: order.payment_method,
        orderStatus: order.fulfillment_status,
        items: items.map((item) => ({
          name: item.product_name,
          quantity: item.quantity,
          price: item.unit_price_minor / 100,
        })),
      };
    });

    return NextResponse.json({ orders });
  } catch (error) {
    console.error("[orders/by-phone] Failed to retrieve orders:", error);

    return NextResponse.json(
      { error: "Unable to retrieve orders." },
      { status: 500 }
    );
  }
}

