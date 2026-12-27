import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import {
  ORDER_ACCESS_COOKIE_NAME,
  ORDER_ACCESS_TTL_SECONDS,
  addOrderAccessTokenToCookie,
  createOrderAccessToken,
} from "@/lib/server/order-access";
import {
  OrderValidationError,
  validateCreateOrderRequest,
} from "@/lib/server/order-validation";
import { createOrder } from "@/lib/server/orders";

export async function POST(request: NextRequest) {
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
    const response = NextResponse.json(result.order, {
      status: result.created ? 201 : 200,
    });

    try {
      const accessToken = createOrderAccessToken(result.order.orderId);
      const existingCookie = request.cookies.get(
        ORDER_ACCESS_COOKIE_NAME
      )?.value;
      const cookieValue = addOrderAccessTokenToCookie(
        existingCookie,
        result.order.orderId,
        accessToken
      );

      response.cookies.set({
        name: ORDER_ACCESS_COOKIE_NAME,
        value: cookieValue,
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/api/orders",
        maxAge: ORDER_ACCESS_TTL_SECONDS,
      });
    } catch {
      // The order is already committed. Missing optional guest-access
      // configuration must not turn a successful creation into a failure.
      console.warn(
        "[orders] Order created but guest order-access cookie was not issued"
      );
    }

    return response;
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
