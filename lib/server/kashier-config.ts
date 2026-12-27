import "server-only";

export type KashierMode = "test" | "live";

export const KASHIER_TEST_API_BASE_URL = "https://test-api.kashier.io";
export const KASHIER_LIVE_API_BASE_URL = "https://api.kashier.io";
export const KASHIER_CHECKOUT_BASE_URL = "https://payments.kashier.io";

export class KashierConfigurationError extends Error {
  constructor(variableName: string, detail?: string) {
    super(
      detail
        ? `Invalid Kashier configuration for ${variableName}: ${detail}`
        : `Missing or invalid Kashier configuration: ${variableName}`
    );
    this.name = "KashierConfigurationError";
  }
}

function readRequiredValue(name: string): string {
  const value = process.env[name];

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new KashierConfigurationError(name);
  }

  if (value.includes("\r") || value.includes("\n")) {
    throw new KashierConfigurationError(name, "must be a single line");
  }

  return value;
}

function assertNoModePrefixMismatch(
  variableName: string,
  value: string,
  mode: KashierMode
): void {
  const expectedPrefix = mode === "test" ? "ksk_test_" : "ksk_live_";
  const oppositePrefix = mode === "test" ? "ksk_live_" : "ksk_test_";

  if (value.startsWith(oppositePrefix)) {
    throw new KashierConfigurationError(
      variableName,
      `does not match KASHIER_MODE=${mode}`
    );
  }

  if (value.startsWith("ksk_") && !value.startsWith(expectedPrefix)) {
    throw new KashierConfigurationError(
      variableName,
      "must be a test or live Kashier key"
    );
  }
}

export type KashierModeConfig = {
  merchantId: string;
  paymentApiKey: string;
  secretKey: string;
  mode: KashierMode;
  apiBaseUrl: string;
};

export type KashierConfig = KashierModeConfig & {
  appBaseUrl: string;
  checkoutBaseUrl: string;
};

function readKashierMode(): KashierMode {
  const rawMode = readRequiredValue("KASHIER_MODE").trim().toLowerCase();

  if (rawMode !== "test" && rawMode !== "live") {
    throw new KashierConfigurationError(
      "KASHIER_MODE",
      "must be either test or live"
    );
  }

  return rawMode;
}

function readMerchantId(): string {
  const merchantId = readRequiredValue("KASHIER_MERCHANT_ID").trim();

  if (
    merchantId.length === 0 ||
    merchantId.length > 100 ||
    /\s/.test(merchantId)
  ) {
    throw new KashierConfigurationError(
      "KASHIER_MERCHANT_ID",
      "must be between 1 and 100 characters without whitespace"
    );
  }

  return merchantId;
}

function readPaymentApiKey(mode: KashierMode): string {
  const paymentApiKey = readRequiredValue("KASHIER_PAYMENT_API_KEY");
  assertNoModePrefixMismatch("KASHIER_PAYMENT_API_KEY", paymentApiKey, mode);
  return paymentApiKey;
}

function getKashierModeConfig(): KashierModeConfig {
  const mode = readKashierMode();
  const merchantId = readMerchantId();
  const paymentApiKey = readPaymentApiKey(mode);
  const secretKey = readRequiredValue("KASHIER_SECRET_KEY");

  assertNoModePrefixMismatch("KASHIER_SECRET_KEY", secretKey, mode);

  return {
    merchantId,
    paymentApiKey,
    secretKey,
    mode,
    apiBaseUrl:
      mode === "test" ? KASHIER_TEST_API_BASE_URL : KASHIER_LIVE_API_BASE_URL,
  };
}

function readAppBaseUrl(): string {
  const rawBaseUrl = readRequiredValue("APP_BASE_URL").trim();
  let parsed: URL;

  try {
    parsed = new URL(rawBaseUrl);
  } catch {
    throw new KashierConfigurationError("APP_BASE_URL", "must be a valid URL");
  }

  if (parsed.username || parsed.password) {
    throw new KashierConfigurationError(
      "APP_BASE_URL",
      "must not include credentials"
    );
  }

  if (parsed.search || parsed.hash) {
    throw new KashierConfigurationError(
      "APP_BASE_URL",
      "must not include a query string or fragment"
    );
  }

  if (parsed.pathname !== "/" && parsed.pathname !== "") {
    throw new KashierConfigurationError(
      "APP_BASE_URL",
      "must not include a path"
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new KashierConfigurationError(
      "APP_BASE_URL",
      "must use http or https"
    );
  }

  if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
    throw new KashierConfigurationError(
      "APP_BASE_URL",
      "must use https in production"
    );
  }

  return parsed.origin;
}

export function getKashierWebhookConfig(): Pick<
  KashierModeConfig,
  "merchantId" | "paymentApiKey" | "mode" | "apiBaseUrl"
> {
  const mode = readKashierMode();

  return {
    merchantId: readMerchantId(),
    paymentApiKey: readPaymentApiKey(mode),
    mode,
    apiBaseUrl:
      mode === "test" ? KASHIER_TEST_API_BASE_URL : KASHIER_LIVE_API_BASE_URL,
  };
}

export function getKashierConfig(): KashierConfig {
  const modeConfig = getKashierModeConfig();

  return {
    ...modeConfig,
    appBaseUrl: readAppBaseUrl(),
    checkoutBaseUrl: KASHIER_CHECKOUT_BASE_URL,
  };
}
