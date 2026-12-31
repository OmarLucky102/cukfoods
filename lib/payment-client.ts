import { isPaymentMethod, type PaymentMethod } from "@/lib/payment-method";

const PAYMENT_PHASES = [
  "not_started",
  "pending",
  "confirmed",
  "failed",
] as const;

export type CheckoutPaymentPhase = (typeof PAYMENT_PHASES)[number];

const ORDER_STATUSES = [
  "pending_payment",
  "paid",
  "cancelled",
  "expired",
  "refunded",
] as const;

export type TrustedOrderStatus = (typeof ORDER_STATUSES)[number];

export type TrustedPaymentStatus = {
  orderNumber: string;
  orderStatus: TrustedOrderStatus;
  totalMinor: number;
  currency: "EGP";
  paymentMethod: PaymentMethod;
  paymentPhase: CheckoutPaymentPhase;
};

export type PaymentErrorKey =
  | "notConfigured"
  | "inProgress"
  | "rejected"
  | "uncertain"
  | "reconciliation"
  | "notPayable"
  | "expired"
  | "stateChanged"
  | "accessDenied"
  | "requestFailed";

export function isPaymentPhase(value: unknown): value is CheckoutPaymentPhase {
  return (
    typeof value === "string" &&
    (PAYMENT_PHASES as readonly string[]).includes(value)
  );
}

export function readReturnOrderId(query: {
  get(name: string): string | null;
}): string {
  const orderId = query.get("orderId");
  return typeof orderId === "string" ? orderId.trim() : "";
}

function isOrderStatus(value: unknown): value is TrustedOrderStatus {
  return (
    typeof value === "string" &&
    (ORDER_STATUSES as readonly string[]).includes(value)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseTrustedPaymentStatus(
  value: unknown
): TrustedPaymentStatus | null {
  if (!isRecord(value)) {
    return null;
  }

  if (
    typeof value.orderNumber !== "string" ||
    !isOrderStatus(value.orderStatus) ||
    typeof value.totalMinor !== "number" ||
    !Number.isInteger(value.totalMinor) ||
    value.totalMinor < 1 ||
    value.currency !== "EGP" ||
    !isPaymentMethod(value.paymentMethod) ||
    !isPaymentPhase(value.paymentPhase)
  ) {
    return null;
  }

  return {
    orderNumber: value.orderNumber,
    orderStatus: value.orderStatus,
    totalMinor: value.totalMinor,
    currency: value.currency,
    paymentMethod: value.paymentMethod,
    paymentPhase: value.paymentPhase,
  };
}

export function isPaymobCheckoutUrl(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      url.hostname === "eg.checkout.paymob.com" &&
      url.pathname === "/" &&
      Boolean(url.searchParams.get("publicKey")) &&
      Boolean(url.searchParams.get("clientSecret"))
    );
  } catch {
    return false;
  }
}

export function isKashierCheckoutUrl(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  try {
    const url = new URL(value);
    const sessionId = url.pathname.startsWith("/sessions/")
      ? url.pathname.slice("/sessions/".length)
      : "";

    return (
      url.protocol === "https:" &&
      url.hostname === "payments.kashier.io" &&
      url.port === "" &&
      url.search === "" &&
      /^[A-Za-z0-9._~-]{1,100}$/.test(sessionId) &&
      !sessionId.includes("/") &&
      /^kcs_(?:test|live)_[A-Za-z0-9._~-]{1,220}$/.test(
        url.hash.startsWith("#") ? url.hash.slice(1) : ""
      )
    );
  } catch {
    return false;
  }
}

export function isPaymentCheckoutUrl(value: unknown): value is string {
  return isPaymobCheckoutUrl(value) || isKashierCheckoutUrl(value);
}

export function mapPaymentStartError(errorCode: unknown): PaymentErrorKey {
  switch (errorCode) {
    case "PAYMENTS_NOT_CONFIGURED":
      return "notConfigured";
    case "PAYMENT_INITIATION_IN_PROGRESS":
      return "inProgress";
    case "PAYMENT_PROVIDER_REJECTED":
      return "rejected";
    case "PAYMENT_PROVIDER_UNCERTAIN":
      return "uncertain";
    case "PAYMENT_RECONCILIATION_REQUIRED":
      return "reconciliation";
    case "ORDER_NOT_PAYABLE":
      return "notPayable";
    case "ORDER_EXPIRED":
      return "expired";
    case "PAYMENT_STATE_CONFLICT":
      return "stateChanged";
    case "ORDER_ACCESS_DENIED":
      return "accessDenied";
    default:
      return "requestFailed";
  }
}
