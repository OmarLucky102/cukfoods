import { NextResponse } from "next/server";

import { findOrderForCustomer } from "@/lib/server/order-lookup";
import {
  OrderValidationError,
  normalizeEgyptianPhone,
} from "@/lib/server/order-validation";

// Matches generateOrderNumber() in lib/server/orders.ts. The random suffix is
// what proves ownership, because phone numbers are guessable.
const ORDER_NUMBER_PATTERN = /^CUK-\d{8}-[0-9A-F]{10}$/;

function noStoreJson(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);

  const orderNumber =
    typeof body?.orderNumber === "string"
      ? body.orderNumber.trim().toUpperCase()
      : "";

  if (!ORDER_NUMBER_PATTERN.test(orderNumber)) {
    return noStoreJson({ error: "INVALID_ORDER_NUMBER" }, 400);
  }

  let phoneE164: string;

  try {
    phoneE164 = normalizeEgyptianPhone(body?.phone);
  } catch (error) {
    if (error instanceof OrderValidationError) {
      return noStoreJson({ error: "INVALID_PHONE" }, 400);
    }

    throw error;
  }

  try {
    const order = await findOrderForCustomer(orderNumber, phoneE164);

    // One response for "no such order" and "not this phone's order", so the
    // endpoint cannot be used to confirm either value.
    if (!order) {
      return noStoreJson({ error: "ORDER_NOT_FOUND" }, 404);
    }

    return noStoreJson({ order }, 200);
  } catch (error) {
    console.error("[orders/lookup] Failed to look up order:", error);
    return noStoreJson({ error: "ORDER_LOOKUP_UNAVAILABLE" }, 500);
  }
}
