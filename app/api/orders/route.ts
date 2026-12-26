import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import {
  OrderValidationError,
  validateCreateOrderRequest,
} from "@/lib/server/order-validation";
import { createOrder } from "@/lib/server/orders";

export async function POST(request: Request) {
  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: "INVALID_JSON",
        message: "Request body must be valid JSON",
      },
      { status: 400 }
    );
  }

  let validatedOrder;

  try {
    validatedOrder = validateCreateOrderRequest(
      payload,
      request.headers.get("idempotency-key")
    );
  } catch (error) {
    if (error instanceof OrderValidationError) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message: error.message,
        },
        { status: 400 }
      );
    }

    console.error("[orders] Unexpected validation error:", error);

    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message: "Unable to process order",
      },
      { status: 500 }
    );
  }

  const idempotencyKey = validatedOrder.idempotencyKey ?? randomUUID();

  try {
    const result = await createOrder(validatedOrder, idempotencyKey);

    return NextResponse.json(result.order, {
      status: result.created ? 201 : 200,
    });
  } catch (error) {
    console.error("[orders] Failed to create order:", error);

    return NextResponse.json(
      {
        error: "ORDER_CREATION_FAILED",
        message: "Unable to create order. Please try again.",
      },
      { status: 500 }
    );
  }
}
