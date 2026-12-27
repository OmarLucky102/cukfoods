import { NextResponse, type NextRequest } from "next/server";

import {
  KashierConfigurationError,
  getKashierConfig,
  type KashierConfig,
} from "@/lib/server/kashier-config";
import {
  KashierProviderError,
  buildKashierCheckoutUrl,
  createKashierPaymentSession,
} from "@/lib/server/kashier";
import {
  ORDER_ACCESS_COOKIE_NAME,
  verifyOrderAccessCookie,
} from "@/lib/server/order-access";
import {
  PaymentProviderConfigurationError,
  getActivePaymentProvider,
  type PaymentProvider,
} from "@/lib/server/payment-provider";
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
  type PaymentInitiationContext,
} from "@/lib/server/payments";
import type { PaymobIntentionConfig } from "@/lib/server/paymob-config";

type PaymentRuntime =
  | { provider: "paymob"; config: PaymobIntentionConfig }
  | { provider: "kashier"; config: KashierConfig };

function noStoreJson(body: unknown, status: number): NextResponse {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function paymentsNotConfiguredResponse(): NextResponse {
  return noStoreJson(
    {
      error: "PAYMENTS_NOT_CONFIGURED",
      message: "Payments are not available right now",
    },
    503
  );
}

function paymentProviderUncertainResponse(): NextResponse {
  return noStoreJson(
    {
      error: "PAYMENT_PROVIDER_UNCERTAIN",
      message:
        "Payment initiation could not be confirmed. Check the payment status before trying again.",
    },
    503
  );
}

function getActiveProviderOrNull(): PaymentProvider | null {
  try {
    return getActivePaymentProvider();
  } catch (error) {
    if (error instanceof PaymentProviderConfigurationError) {
      console.warn("[payments] Payment provider configuration is invalid");
      return null;
    }

    throw error;
  }
}

function getPaymobConfigOrNull(): PaymobIntentionConfig | null {
  try {
    return getPaymobIntentionConfig();
  } catch (error) {
    if (error instanceof PaymobConfigurationError) {
      console.warn("[payments] Paymob payment configuration is incomplete");
      return null;
    }

    throw error;
  }
}

function getKashierConfigOrNull(): KashierConfig | null {
  try {
    return getKashierConfig();
  } catch (error) {
    if (error instanceof KashierConfigurationError) {
      console.warn("[payments] Kashier payment configuration is incomplete");
      return null;
    }

    throw error;
  }
}

function storedKashierCheckoutUrl(
  attempt: PaymentAttempt,
  config: KashierConfig
): string | null {
  if (
    attempt.provider !== "kashier" ||
    attempt.providerIntentionId === null ||
    attempt.providerClientSecret === null
  ) {
    return null;
  }

  if (!attempt.providerClientSecret.startsWith(`kcs_${config.mode}_`)) {
    return null;
  }

  return buildKashierCheckoutUrl(
    attempt.providerIntentionId,
    attempt.providerClientSecret
  );
}

function storedCheckoutUrl(
  attempt: PaymentAttempt,
  runtime: PaymentRuntime
): string | null {
  if (
    attempt.provider !== runtime.provider ||
    attempt.providerIntentionId === null ||
    attempt.providerClientSecret === null
  ) {
    return null;
  }

  if (runtime.provider === "paymob") {
    return buildPaymobCheckoutUrlForConfig(
      attempt.providerClientSecret,
      runtime.config
    );
  }

  return storedKashierCheckoutUrl(attempt, runtime.config);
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

async function startPaymobCheckout(
  attempt: PaymentAttempt,
  initiationContext: PaymentInitiationContext,
  orderId: string,
  config: PaymobIntentionConfig
): Promise<NextResponse> {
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

    const acceptedIntegrationIds = intention.integrationIds.filter((id) =>
      config.integrationIds.includes(id)
    );

    if (acceptedIntegrationIds.length < config.integrationIds.length) {
      console.warn(
        `[payments] Paymob accepted ${acceptedIntegrationIds.length} of ${config.integrationIds.length} configured payment methods`
      );
    }

    if (
      intention.integrationIds.length > 0 &&
      acceptedIntegrationIds.length === 0
    ) {
      console.warn(
        "[payments] Paymob intention did not include a configured payment method"
      );
    }

    let recorded: PaymentAttempt;

    try {
      recorded = await recordPaymentIntention({
        paymentId: attempt.paymentId,
        providerIntentionId: intention.intentionId,
        providerOrderId: intention.providerOrderId,
        providerClientSecret: intention.clientSecret,
        integrationId:
          acceptedIntegrationIds.length === 1
            ? acceptedIntegrationIds[0]
            : null,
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

      return paymentProviderUncertainResponse();
    }

    const redirectUrl = storedCheckoutUrl(recorded, {
      provider: "paymob",
      config,
    });

    if (!redirectUrl) {
      return paymentProviderUncertainResponse();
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
            failureMessage: error.providerDetail
              ? `Payment provider rejected the intention request: ${error.providerDetail}`
              : "Payment provider rejected the intention request",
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
          `[payments] Paymob rejected the intention request (status ${error.statusCode ?? "unknown"}, detail: ${error.providerDetail ?? "none"})`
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
        `[payments] Paymob intention request had an uncertain outcome (status ${error.statusCode ?? "none"}, detail: ${error.providerDetail ?? "none"})`
      );

      return paymentProviderUncertainResponse();
    }

    console.error("[payments] Payment initiation stopped after provider claim");

    return paymentProviderUncertainResponse();
  }
}

async function startKashierCheckout(
  attempt: PaymentAttempt,
  initiationContext: PaymentInitiationContext,
  orderId: string,
  config: KashierConfig
): Promise<NextResponse> {
  try {
    const { session } = await createKashierPaymentSession(
      {
        amountMinor: attempt.amountMinor,
        currency: attempt.currency,
        merchantReference: attempt.merchantReference,
        locale: initiationContext.locale,
        orderId,
        customer: {
          name: initiationContext.customerName,
          phone: initiationContext.phoneE164,
          email: initiationContext.email,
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
        providerIntentionId: session.sessionId,
        providerOrderId: null,
        providerClientSecret: session.clientSecret,
        integrationId: null,
        method: "hosted_checkout",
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
        "[payments] Provider session could not be recorded:",
        error instanceof PaymentRepositoryError ? error.code : "UNKNOWN"
      );

      return paymentProviderUncertainResponse();
    }

    const redirectUrl = storedCheckoutUrl(recorded, {
      provider: "kashier",
      config,
    });

    if (!redirectUrl || redirectUrl !== session.sessionUrl) {
      return paymentProviderUncertainResponse();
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
    if (error instanceof KashierProviderError) {
      if (error.kind === "rejected") {
        const statusCode = error.statusCode ?? 0;

        try {
          await failPaymentAttempt({
            paymentId: attempt.paymentId,
            failureCode: `KASHIER_REJECTED_${statusCode || "UNKNOWN"}`,
            failureMessage: error.providerDetail
              ? `Payment provider rejected the session request: ${error.providerDetail}`
              : "Payment provider rejected the session request",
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
          `[payments] Kashier rejected the session request (status ${error.statusCode ?? "unknown"}, detail: ${error.providerDetail ?? "none"})`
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
        `[payments] Kashier session request had an uncertain outcome (status ${error.statusCode ?? "none"}, detail: ${error.providerDetail ?? "none"})`
      );

      return paymentProviderUncertainResponse();
    }

    console.error("[payments] Payment initiation stopped after provider claim");

    return paymentProviderUncertainResponse();
  }
}

export async function POST(
  request: NextRequest,
  context: RouteContext<"/api/orders/[orderId]/payments">
) {
  const { orderId } = await context.params;

  try {
    const accessCookie = request.cookies.get(ORDER_ACCESS_COOKIE_NAME)?.value;

    if (!verifyOrderAccessCookie(accessCookie, orderId)) {
      return noStoreJson(
        {
          error: "ORDER_ACCESS_DENIED",
          message: "Order access could not be verified",
        },
        401
      );
    }

    const activeProvider = getActiveProviderOrNull();

    if (!activeProvider) {
      return paymentsNotConfiguredResponse();
    }

    let paymobConfig: PaymobIntentionConfig | null = null;
    let kashierConfig: KashierConfig | null = null;

    if (activeProvider === "paymob") {
      paymobConfig = getPaymobConfigOrNull();

      if (!paymobConfig) {
        return paymentsNotConfiguredResponse();
      }
    } else {
      kashierConfig = getKashierConfigOrNull();

      if (!kashierConfig) {
        return paymentsNotConfiguredResponse();
      }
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
      const allocation = await allocatePaymentAttempt(orderId, activeProvider);
      attempt = allocation.attempt;
    } catch (error) {
      const response = repositoryErrorResponse(error);

      if (response) {
        return response;
      }

      throw error;
    }

    let runtime: PaymentRuntime;

    if (attempt.provider === "paymob") {
      if (!paymobConfig) {
        paymobConfig = getPaymobConfigOrNull();
      }

      if (!paymobConfig) {
        return paymentsNotConfiguredResponse();
      }

      runtime = { provider: "paymob", config: paymobConfig };
    } else if (attempt.provider === "kashier") {
      if (!kashierConfig) {
        kashierConfig = getKashierConfigOrNull();
      }

      if (!kashierConfig) {
        return paymentsNotConfiguredResponse();
      }

      runtime = { provider: "kashier", config: kashierConfig };
    } else {
      throw new Error("Unsupported payment provider on payment attempt");
    }

    const existingRedirect = storedCheckoutUrl(attempt, runtime);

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
      const racedRedirect = storedCheckoutUrl(attempt, runtime);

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

    if (runtime.provider === "paymob") {
      return startPaymobCheckout(
        attempt,
        initiationContext,
        orderId,
        runtime.config
      );
    }

    return startKashierCheckout(
      attempt,
      initiationContext,
      orderId,
      runtime.config
    );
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
