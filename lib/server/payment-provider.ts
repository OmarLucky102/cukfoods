import "server-only";

export type PaymentProvider = "paymob" | "kashier";

const KASHIER_ENV_KEYS = [
  "KASHIER_MERCHANT_ID",
  "KASHIER_PAYMENT_API_KEY",
  "KASHIER_SECRET_KEY",
  "KASHIER_MODE",
] as const;

export class PaymentProviderConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentProviderConfigurationError";
  }
}

/**
 * Selects the payment provider for new attempts. PAYMENT_PROVIDER is the
 * explicit switch. When it is unset, any present Kashier variable selects
 * Kashier (including partial configuration, so a broken Kashier setup never
 * silently falls back to Paymob); otherwise Paymob remains the default.
 */
export function getActivePaymentProvider(
  env: NodeJS.ProcessEnv = process.env
): PaymentProvider {
  const explicit = env.PAYMENT_PROVIDER;

  if (typeof explicit === "string" && explicit.trim().length > 0) {
    const normalized = explicit.trim().toLowerCase();

    if (normalized === "paymob" || normalized === "kashier") {
      return normalized;
    }

    throw new PaymentProviderConfigurationError(
      "PAYMENT_PROVIDER must be either paymob or kashier"
    );
  }

  const hasKashierConfiguration = KASHIER_ENV_KEYS.some((key) => {
    const value = env[key];
    return typeof value === "string" && value.trim().length > 0;
  });

  return hasKashierConfiguration ? "kashier" : "paymob";
}
