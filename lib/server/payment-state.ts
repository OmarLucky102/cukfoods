import "server-only";

export const PAYMENT_STATUSES = [
  "initiated",
  "pending",
  "succeeded",
  "failed",
  "expired",
  "cancelled",
  "refunded",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_RESULT_STATUSES = [
  "succeeded",
  "failed",
  "expired",
  "cancelled",
  "refunded",
] as const;
export type PaymentResultStatus = (typeof PAYMENT_RESULT_STATUSES)[number];

export type PaymentPhase = "not_started" | "pending" | "confirmed" | "failed";

export type OrderStatus =
  | "pending_payment"
  | "paid"
  | "cancelled"
  | "expired"
  | "refunded";

export const ACTIVE_PAYMENT_STATUSES = [
  "initiated",
  "pending",
] as const satisfies readonly PaymentStatus[];

const PAYMENT_TRANSITIONS: Record<
  PaymentStatus,
  readonly PaymentStatus[]
> = {
  initiated: ["pending", "succeeded", "failed", "expired", "cancelled"],
  pending: ["succeeded", "failed", "expired", "cancelled"],
  succeeded: ["refunded"],
  failed: [],
  expired: [],
  cancelled: [],
  refunded: [],
};

export function canTransitionPayment(
  from: PaymentStatus,
  to: PaymentStatus
): boolean {
  return PAYMENT_TRANSITIONS[from].includes(to);
}

export function isActivePaymentStatus(status: PaymentStatus): boolean {
  return (
    ACTIVE_PAYMENT_STATUSES as readonly PaymentStatus[]
  ).includes(status);
}

export function isPaymentResultStatus(
  value: unknown
): value is PaymentResultStatus {
  return (
    typeof value === "string" &&
    (PAYMENT_RESULT_STATUSES as readonly string[]).includes(value)
  );
}
