import "server-only";

import { randomBytes, randomUUID } from "node:crypto";
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";

import { getDictionary } from "@/lib/i18n";
import { getDbPool } from "@/lib/server/db";
import type { ValidatedCreateOrder } from "@/lib/server/order-validation";

export type OrderSummary = {
  orderId: string;
  orderNumber: string;
  totalMinor: number;
  currency: "EGP";
};

export type CreateOrderResult = {
  order: OrderSummary;
  created: boolean;
};

type ExistingOrderRow = RowDataPacket & {
  id: string;
  order_number: string;
  total_minor: number;
  currency: "EGP";
};

function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = randomBytes(5).toString("hex").toUpperCase();

  return `CUK-${datePart}-${suffix}`;
}

function isDuplicateKeyError(error: unknown, keyName: string): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const candidate = error as {
    code?: unknown;
    errno?: unknown;
    message?: unknown;
    sqlMessage?: unknown;
  };

  if (candidate.code !== "ER_DUP_ENTRY" && candidate.errno !== 1062) {
    return false;
  }

  const details = `${candidate.message ?? ""} ${candidate.sqlMessage ?? ""}`;

  return details.includes(keyName);
}

async function findOrderByIdempotencyKey(
  executor: Pool | PoolConnection,
  idempotencyKey: string
): Promise<OrderSummary | null> {
  const [rows] = await executor.execute<ExistingOrderRow[]>(
    `SELECT id, order_number, total_minor, currency
     FROM orders
     WHERE idempotency_key = ?
     LIMIT 1`,
    [idempotencyKey]
  );

  const row = rows[0];

  if (!row) {
    return null;
  }

  return {
    orderId: row.id,
    orderNumber: row.order_number,
    totalMinor: Number(row.total_minor),
    currency: "EGP",
  };
}

async function rollbackQuietly(connection: PoolConnection): Promise<void> {
  try {
    await connection.rollback();
  } catch {
    // Preserve the original error when rollback itself fails.
  }
}

export async function createOrder(
  input: ValidatedCreateOrder,
  idempotencyKey: string
): Promise<CreateOrderResult> {
  const pool = getDbPool();
  const existingOrder = await findOrderByIdempotencyKey(pool, idempotencyKey);

  if (existingOrder) {
    return { order: existingOrder, created: false };
  }

  const orderId = randomUUID();
  const orderNumber = generateOrderNumber();
  const productNames = getDictionary(input.locale).products;
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    try {
      await connection.execute(
        `INSERT INTO orders (
          id,
          order_number,
          idempotency_key,
          status,
          payment_method,
          customer_name,
          phone_e164,
          email,
          locale,
          country_code,
          governorate,
          city,
          address_line1,
          address_line2,
          building,
          floor,
          apartment,
          landmark,
          delivery_notes,
          subtotal_minor,
          delivery_fee_minor,
          discount_minor,
          total_minor,
          currency
        ) VALUES (
          ?, ?, ?, 'pending_payment', ?, ?, ?, ?, ?, 'EG', ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, 0, 0, ?, 'EGP'
        )`,
        [
          orderId,
          orderNumber,
          idempotencyKey,
          input.paymentMethod,
          input.customer.name,
          input.customer.phoneE164,
          input.customer.email,
          input.locale,
          input.address.governorate,
          input.address.city,
          input.address.addressLine1,
          input.address.addressLine2,
          input.address.building,
          input.address.floor,
          input.address.apartment,
          input.address.landmark,
          input.address.deliveryNotes,
          input.order.subtotalMinor,
          input.order.subtotalMinor,
        ]
      );
    } catch (error) {
      if (isDuplicateKeyError(error, "uq_orders_idempotency_key")) {
        await rollbackQuietly(connection);
        const racedOrder = await findOrderByIdempotencyKey(pool, idempotencyKey);

        if (racedOrder) {
          return { order: racedOrder, created: false };
        }
      }

      throw error;
    }

    for (const item of input.order.items) {
      await connection.execute(
        `INSERT INTO order_items (
          id,
          order_id,
          product_id,
          product_name,
          unit_price_minor,
          quantity,
          line_total_minor,
          currency
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'EGP')`,
        [
          randomUUID(),
          orderId,
          item.id,
          productNames[item.id].name,
          item.unitPriceMinor,
          item.quantity,
          item.lineTotalMinor,
        ]
      );
    }

    await connection.commit();

    return {
      order: {
        orderId,
        orderNumber,
        totalMinor: input.order.subtotalMinor,
        currency: input.order.currency,
      },
      created: true,
    };
  } catch (error) {
    await rollbackQuietly(connection);
    throw error;
  } finally {
    connection.release();
  }
}
