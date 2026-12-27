import "server-only";

const MAX_INTEGRATION_IDS = 20;

export class PaymobConfigurationError extends Error {
  constructor(variableName: string, detail?: string) {
    super(
      detail
        ? `Invalid Paymob configuration for ${variableName}: ${detail}`
        : `Missing or invalid Paymob configuration: ${variableName}`
    );
    this.name = "PaymobConfigurationError";
  }
}

function readRequiredValue(name: string): string {
  const value = process.env[name];

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new PaymobConfigurationError(name);
  }

  if (value.includes("\r") || value.includes("\n")) {
    throw new PaymobConfigurationError(name, "must be a single line");
  }

  return value;
}

export function getPaymobSecretKey(): string {
  return readRequiredValue("PAYMOB_SECRET_KEY");
}

export function getPaymobPublicKey(): string {
  return readRequiredValue("PAYMOB_PUBLIC_KEY");
}

export function getPaymobHmacSecret(): string {
  return readRequiredValue("PAYMOB_HMAC_SECRET");
}

export function getPaymobIntegrationIds(): number[] {
  const raw = readRequiredValue("PAYMOB_INTEGRATION_IDS");
  const parts = raw
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (parts.length === 0 || parts.length > MAX_INTEGRATION_IDS) {
    throw new PaymobConfigurationError(
      "PAYMOB_INTEGRATION_IDS",
      `must contain between 1 and ${MAX_INTEGRATION_IDS} IDs`
    );
  }

  const seen = new Set<number>();
  const ids: number[] = [];

  for (const part of parts) {
    if (!/^\d+$/.test(part)) {
      throw new PaymobConfigurationError(
        "PAYMOB_INTEGRATION_IDS",
        "must be a comma-separated list of positive integers"
      );
    }

    const id = Number(part);

    if (!Number.isSafeInteger(id) || id < 1) {
      throw new PaymobConfigurationError(
        "PAYMOB_INTEGRATION_IDS",
        "must be a comma-separated list of positive integers"
      );
    }

    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }

  return ids;
}

export type PaymobIntentionConfig = {
  secretKey: string;
  publicKey: string;
  integrationIds: number[];
  appBaseUrl: string;
};

export function getPaymobIntentionConfig(): PaymobIntentionConfig {
  const secretKey = getPaymobSecretKey();
  const publicKey = getPaymobPublicKey();
  const integrationIds = getPaymobIntegrationIds();
  const rawBaseUrl = readRequiredValue("APP_BASE_URL").trim();
  let parsed: URL;

  try {
    parsed = new URL(rawBaseUrl);
  } catch {
    throw new PaymobConfigurationError("APP_BASE_URL", "must be a valid URL");
  }

  if (parsed.username || parsed.password) {
    throw new PaymobConfigurationError(
      "APP_BASE_URL",
      "must not include credentials"
    );
  }

  if (parsed.search || parsed.hash) {
    throw new PaymobConfigurationError(
      "APP_BASE_URL",
      "must not include a query string or fragment"
    );
  }

  if (parsed.pathname !== "/" && parsed.pathname !== "") {
    throw new PaymobConfigurationError(
      "APP_BASE_URL",
      "must not include a path"
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new PaymobConfigurationError(
      "APP_BASE_URL",
      "must use http or https"
    );
  }

  if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
    throw new PaymobConfigurationError(
      "APP_BASE_URL",
      "must use https in production"
    );
  }

  return {
    secretKey,
    publicKey,
    integrationIds,
    appBaseUrl: parsed.origin,
  };
}
