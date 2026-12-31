import { NextResponse, type NextRequest } from "next/server";

import { reconcileKashierPayment } from "@/lib/server/kashier-reconcile";
import {
  ORDER_ACCESS_COOKIE_NAME,
  verifyOrderAccessCookie,
} from "@/lib/server/order-access";
import { getOrderPaymentView } from "@/lib/server/payments";

function noStoreJson(body: unknown, status: number): NextResponse {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export async function GET(
  request: NextRequest,
  context: RouteContext<"/api/orders/[orderId]/payment-status">
) {
  const { orderId } = await context.params;
  const accessCookie = request.cookies.get(ORDER_ACCESS_COOKIE_NAME)?.value;

  try {
    if (!verifyOrderAccessCookie(accessCookie, orderId)) {
      return noStoreJson(
        {
          error: "ORDER_ACCESS_DENIED",
          message: "Order access could not be verified",
        },
        401
      );
    }

    await reconcileKashierPayment(orderId);

    const view = await getOrderPaymentView(orderId);

    if (!view) {
      return noStoreJson(
        {
          error: "ORDER_NOT_FOUND",
          message: "Order not found",
        },
        404
      );
    }

    return noStoreJson(view, 200);
  } catch (error) {
    console.error("[orders] Failed to read trusted payment status:", error);

    return noStoreJson(
      {
        error: "PAYMENT_STATUS_UNAVAILABLE",
        message: "Unable to load payment status",
      },
      500
    );
  }
}
