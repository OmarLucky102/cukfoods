import { NextResponse, type NextRequest } from "next/server";

import {
  ORDER_ACCESS_COOKIE_NAME,
  verifyOrderAccessToken,
} from "@/lib/server/order-access";
import {
  PaymobConfigurationError,
  getPaymobIntentionConfig,
} from "@/lib/server/paymob-config";
import {
  PaymobProviderError,
  buildPaymobCheckoutUrlForConfig,
  createPaymobIntention,
} from "@/lib/server/paymob";
import {
  PaymentRepositoryError,
  allocatePaymentAttempt,
  claimPaymentAttemptForIntention,
  failPaymentAttempt,
  getPaymentInitiationContext,
  recordPaymentIntention,
  type PaymentAttempt,
} from "@/lib/server/payments";
import type { PaymobIntentionConfig } from "@/lib/server/paymob-config";

function noStoreJson(body: unknown, status: number): NextResponse {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function storedCheckoutUrl(
  attempt: PaymentAttempt,
  config: PaymobIntentionConfig
): string | null {
  if (
    attempt.providerIntentionId === null ||
    attempt.providerClientSecret === null
  ) {
    return null;
  }

  return buildPaymobCheckoutUrlForConfig(
    attempt.providerClientSecret,
    config
  );
}

function repositoryErrorResponse(error: unknown): NextResponse | null {
  if (!(error instanceof PaymentRepositoryError)) {
    return null;
  }

  switch (error.code) {
    case "INVALID_PAYMENT_INPUT":
      return noStoreJson(
        {
          error: "INVALID_PAYMENT_INPUT",
          message: "Invalid payment request",
        },
        400
      );
    case "ORDER_NOT_FOUND":
      return noStoreJson(
        { error: "ORDER_NOT_FOUND", message: "Order not found" },
        404
      );
    case "ORDER_NOT_PAYABLE":
      return noStoreJson(
        {
          error: "ORDER_NOT_PAYABLE",
          message: "Order is not awaiting payment",
        },
        409
      );
    case "ORDER_EXPIRED":
      return noStoreJson(
        { error: "ORDER_EXPIRED", message: "Order has expired" },
        409
      );
    case "PAYMENT_NOT_ACTIVE":
    case "PAYMENT_STATE_CONFLICT":
      return noStoreJson(
        {
          error: "PAYMENT_STATE_CONFLICT",
          message: "Payment state changed. Refresh the payment status.",
        },
        409
      );
    case "ATTEMPT_LIMIT_REACHED":
      return noStoreJson(
        {
          error: "PAYMENT_STATE_CONFLICT",
          message: "No more payment attempts are available for this order",
        },
        409
      );
    case "PAYMENT_NOT_FOUND":
    case "PAYMENT_PROVIDER_ID_CONFLICT":
      return noStoreJson(
        {
          error: "PAYMENT_INITIATION_FAILED",
          message: "Unable to start payment",
        },
        503
      );
  }
}

export async function POST(
  request: NextRequest,
  context: RouteContext<"/api/orders/[orderId]/payments">
) {
  const { orderId } = await context.params;

  try {
    const accessToken = request.cookies.get(ORDER_ACCESS_COOKIE_NAME)?.value;

    if (!verifyOrderAccessToken(accessToken, orderId)) {
      return noStoreJson(
        {
          error: "ORDER_ACCESS_DENIED",
          message: "Order access could not be verified",
        },
        401
      );
    }

    let config: PaymobIntentionConfig;

    try {
      config = getPaymobIntentionConfig();
    } catch (error) {
      if (error instanceof PaymobConfigurationError) {
        console.warn("[payments] Paymob payment configuration is incomplete");
        return noStoreJson(
          {
            error: "PAYMENTS_NOT_CONFIGURED",
            message: "Payments are not available right now",
          },
          503
        );
      }

      throw error;
    }

    const initiationContext = await getPaymentInitiationContext(orderId);

    if (!initiationContext) {
      return noStoreJson(
        { error: "ORDER_NOT_FOUND", message: "Order not found" },
        404
      );
    }

    let attempt: PaymentAttempt;

    try {
      const allocation = await allocatePaymentAttempt(orderId);
      attempt = allocation.attempt;
    } catch (error) {
      const response = repositoryErrorResponse(error);

      if (response) {
        return response;
      }

      throw error;
    }

    const existingRedirect = storedCheckoutUrl(attempt, config);

    if (existingRedirect) {
      return noStoreJson(
        {
          orderId,
          paymentPhase: "pending",
          redirectUrl: existingRedirect,
        },
        200
      );
    }

    let claim;

    try {
      claim = await claimPaymentAttemptForIntention(attempt.paymentId);
    } catch (error) {
      const response = repositoryErrorResponse(error);

      if (response) {
        return response;
      }

      throw error;
    }

    attempt = claim.attempt;

    if (!claim.claimed) {
      const racedRedirect = storedCheckoutUrl(attempt, config);

      if (racedRedirect) {
        return noStoreJson(
          {
            orderId,
            paymentPhase: "pending",
            redirectUrl: racedRedirect,
          },
          200
        );
      }

      const claimedAt = attempt.updatedAt.getTime();
      const isStaleClaim =
        Number.isFinite(claimedAt) && Date.now() - claimedAt > 30_000;

      if (isStaleClaim) {
        return noStoreJson(
          {
            error: "PAYMENT_RECONCILIATION_REQUIRED",
            message:
              "Payment initiation was not confirmed. Check the payment status before trying again.",
          },
          409
        );
      }

      return noStoreJson(
        {
          error: "PAYMENT_INITIATION_IN_PROGRESS",
          message: "Payment is already being prepared. Try again shortly.",
        },
        409
      );
    }

    try {
      const { intention } = await createPaymobIntention(
        {
          amountMinor: attempt.amountMinor,
          currency: attempt.currency,
          merchantReference: attempt.merchantReference,
          paymentMethodIntegrationIds: config.integrationIds,
          locale: initiationContext.locale,
          orderId,
          customer: {
            name: initiationContext.customerName,
            phone: initiationContext.phoneE164,
            email: initiationContext.email,
          },
          address: {
            governorate: initiationContext.governorate,
            city: initiationContext.city,
            addressLine1: initiationContext.addressLine1,
            addressLine2: initiationContext.addressLine2,
            building: initiationContext.building,
            floor: initiationContext.floor,
            apartment: initiationContext.apartment,
          },
          items: initiationContext.items.map((item) => ({
            name: item.productName,
            amountMinor: item.lineTotalMinor,
            quantity: item.quantity,
          })),
        },
        config
      );

      let recorded: PaymentAttempt;

      try {
        recorded = await recordPaymentIntention({
          paymentId: attempt.paymentId,
          providerIntentionId: intention.intentionId,
          providerOrderId: intention.providerOrderId,
          providerClientSecret: intention.clientSecret,
          integrationId:
            intention.integrationId ??
            (config.integrationIds.length === 1
              ? config.integrationIds[0]
              : null),
          method: "unified_checkout",
        });
      } catch (error) {
        if (
          error instanceof PaymentRepositoryError &&
          error.code === "PAYMENT_NOT_ACTIVE"
        ) {
          return noStoreJson(
            {
              error: "ORDER_NOT_PAYABLE",
              message: "Payment state changed. Refresh the payment status.",
            },
            409
          );
        }

        console.error(
          "[payments] Provider intention could not be recorded:",
          error instanceof PaymentRepositoryError ? error.code : "UNKNOWN"
        );

        return noStoreJson(
          {
            error: "PAYMENT_PROVIDER_UNCERTAIN",
            message:
              "Payment initiation could not be confirmed. Check the payment status before trying again.",
          },
          503
        );
      }

      const redirectUrl = storedCheckoutUrl(recorded, config);

      if (!redirectUrl) {
        return noStoreJson(
          {
            error: "PAYMENT_PROVIDER_UNCERTAIN",
            message:
              "Payment initiation could not be confirmed. Check the payment status before trying again.",
          },
          503
        );
      }

      return noStoreJson(
        {
          orderId,
          paymentPhase: "pending",
          redirectUrl,
        },
        200
      );
    } catch (error) {
      if (error instanceof PaymobProviderError) {
        if (error.kind === "rejected") {
          const statusCode = error.statusCode ?? 0;

          try {
            await failPaymentAttempt({
              paymentId: attempt.paymentId,
              failureCode: `PAYMOB_REJECTED_${statusCode || "UNKNOWN"}`,
              failureMessage:
                "Payment provider rejected the intention request",
            });
          } catch (failureError) {
            console.error(
              "[payments] Rejected attempt could not be closed:",
              failureError instanceof PaymentRepositoryError
                ? failureError.code
                : "UNKNOWN"
            );
          }

          console.error(
            `[payments] Paymob rejected the intention request (status ${error.statusCode ?? "unknown"})`
          );

          return noStoreJson(
            {
              error: "PAYMENT_PROVIDER_REJECTED",
              message: "Payment provider rejected the payment request",
            },
            502
          );
        }

        console.error(
          `[payments] Paymob intention request had an uncertain outcome (status ${error.statusCode ?? "none"})`
        );

        return noStoreJson(
          {
            error: "PAYMENT_PROVIDER_UNCERTAIN",
            message:
              "Payment initiation could not be confirmed. Check the payment status before trying again.",
          },
          503
        );
      }

      console.error("[payments] Payment initiation stopped after provider claim");

      return noStoreJson(
        {
          error: "PAYMENT_PROVIDER_UNCERTAIN",
          message:
            "Payment initiation could not be confirmed. Check the payment status before trying again.",
        },
        503
      );
    }
  } catch (error) {
    const response = repositoryErrorResponse(error);

    if (response) {
      return response;
    }

    console.error("[payments] Unexpected payment initiation failure:", error);

    return noStoreJson(
      {
        error: "PAYMENT_INITIATION_FAILED",
        message: "Unable to start payment. Please try again.",
      },
      500
    );
  }
}
