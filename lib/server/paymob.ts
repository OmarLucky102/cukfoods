import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import {
  getPaymobHmacSecret,
  getPaymobIntentionConfig,
  getPaymobPublicKey,
  PaymobConfigurationError,
  type PaymobIntentionConfig,
} from "@/lib/server/paymob-config";

export const PAYMOB_API_BASE_URL = "https://accept.paymob.com";
export const PAYMOB_CHECKOUT_BASE_URL = "https://eg.checkout.paymob.com/";
const INTENTION_TIMEOUT_MS = 15_000;
const MAX_PROVIDER_DETAIL_LENGTH = 180;
const PROVIDER_ERROR_STRING_KEYS = ["detail", "message", "error", "code"] as const;
const PROVIDER_FIELD_ERROR_KEYS = [
  "items",
  "billing_data",
  "payment_methods",
  "amount",
  "currency",
  "special_reference",
  "notification_url",
  "redirection_url",
  "expiration",
] as const;

export function isDefiniteProviderRejectionStatus(status: number): boolean {
  // All 4xx responses except request timeout (408) and rate limiting (429)
  // indicate the provider rejected the request before creating an intention.
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

function sanitizeProviderDetail(value: string): string | null {
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(
      /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
      "[redacted-email]"
    )
    .replace(/\+?\d[\d\s()-]{8,}\d/g, "[redacted-number]")
    .replace(
      /\b(token|secret|bearer|password|api[_-]?key|authorization)\b\s*[:=]?\s*\S+/gi,
      "$1=[redacted]"
    )
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[redacted]")
    .trim();

  if (cleaned.length === 0) {
    return null;
  }

  return cleaned.length > MAX_PROVIDER_DETAIL_LENGTH
    ? `${cleaned.slice(0, MAX_PROVIDER_DETAIL_LENGTH - 1)}…`
    : cleaned;
}

export function extractSanitizedProviderErrorDetail(
  body: unknown
): string | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return null;
  }

  const record = body as Record<string, unknown>;

  for (const key of PROVIDER_ERROR_STRING_KEYS) {
    const value = record[key];

    if (typeof value === "string") {
      const detail = sanitizeProviderDetail(value);

      if (detail) {
        return detail;
      }
    }
  }

  const fieldNames: string[] = [];

  for (const key of PROVIDER_FIELD_ERROR_KEYS) {
    const value = record[key];

    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      for (const field of Object.keys(value as Record<string, unknown>)) {
        if (/^[A-Za-z0-9_]{1,40}$/.test(field)) {
          fieldNames.push(`${key}.${field}`);
        }
      }
    } else if (Array.isArray(value) && fieldNames.length < 8) {
      fieldNames.push(key);
    }

    if (fieldNames.length >= 8) {
      break;
    }
  }

  if (fieldNames.length > 0) {
    return `invalid fields: ${fieldNames.slice(0, 8).join(", ")}`;
  }

  return null;
}

export class PaymobProviderError extends Error {
  readonly kind: "rejected" | "ambiguous";
  readonly statusCode: number | null;
  readonly providerDetail: string | null;

  constructor(
    kind: "rejected" | "ambiguous",
    statusCode: number | null,
    message: string,
    providerDetail: string | null = null
  ) {
    super(message);
    this.name = "PaymobProviderError";
    this.kind = kind;
    this.statusCode = statusCode;
    this.providerDetail = providerDetail;
  }
}

export type CreateIntentionInput = {
  amountMinor: number;
  currency: "EGP";
  merchantReference: string;
  paymentMethodIntegrationIds: number[];
  locale: "ar" | "en";
  orderId: string;
  customer: {
    name: string;
    phone: string;
    email: string | null;
  };
  address: {
    governorate: string;
    city: string;
    addressLine1: string;
    addressLine2: string | null;
    building: string | null;
    floor: string | null;
    apartment: string | null;
  };
  items: Array<{
    name: string;
    amountMinor: number;
    quantity: number;
  }>;
};

export type CreatedIntention = {
  intentionId: string;
  providerOrderId: string;
  clientSecret: string;
  integrationId: number | null;
  integrationIds: number[];
};

function truncateCodePoints(value: string, maxLength: number): string {
  const points = Array.from(value.trim());
  return points.slice(0, maxLength).join("");
}

function splitBillingName(fullName: string): {
  firstName: string;
  lastName: string;
} {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) {
    return { firstName: "CUK", lastName: "Customer" };
  }

  const firstName = truncateCodePoints(parts[0], 50) || "CUK";
  const lastName =
    truncateCodePoints(parts.slice(1).join(" "), 50) || firstName;

  return { firstName, lastName };
}

function optionalBillingValue(
  value: string | null | undefined,
  fallback: string
): string {
  return value && value.trim().length > 0 ? value.trim() : fallback;
}

function buildItems(
  items: CreateIntentionInput["items"],
  totalMinor: number
): Array<{ name: string; amount: number; quantity: number }> | undefined {
  if (items.length === 0) {
    return undefined;
  }

  let sum = 0;
  const normalized = [];

  for (const item of items) {
    if (
      !Number.isInteger(item.amountMinor) ||
      item.amountMinor < 1 ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1
    ) {
      return undefined;
    }

    sum += item.amountMinor;
    normalized.push({
      name: truncateCodePoints(item.name || "CUK! item", 50) || "CUK! item",
      amount: item.amountMinor,
      quantity: item.quantity,
    });
  }

  if (sum !== totalMinor) {
    return undefined;
  }

  return normalized;
}

function readIdentifier(
  value: unknown,
  label: string,
  maxLength: number
): string {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    return String(value);
  }

  if (typeof value === "string") {
    const trimmed = value.trim();

    if (trimmed.length > 0 && trimmed.length <= maxLength) {
      return trimmed;
    }
  }

  throw new PaymobProviderError(
    "ambiguous",
    200,
    `Invalid ${label} in provider response`
  );
}

function parseCreatedIntention(body: unknown): CreatedIntention {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new PaymobProviderError(
      "ambiguous",
      200,
      "Provider returned an invalid intention response"
    );
  }

  const record = body as Record<string, unknown>;
  const intentionId = readIdentifier(record.id, "intention id", 100);
  const clientSecretValue = record.client_secret;

  if (typeof clientSecretValue !== "string") {
    throw new PaymobProviderError(
      "ambiguous",
      200,
      "Provider response is missing a client secret"
    );
  }

  const clientSecret = clientSecretValue.trim();

  if (clientSecret.length === 0 || clientSecret.length > 255) {
    throw new PaymobProviderError(
      "ambiguous",
      200,
      "Provider returned an invalid client secret"
    );
  }

  let providerOrderIdValue: unknown = record.intention_order_id;

  if (providerOrderIdValue === undefined || providerOrderIdValue === null) {
    const keys = record.payment_keys;

    if (Array.isArray(keys) && keys.length > 0) {
      const first = keys[0];

      if (
        typeof first === "object" &&
        first !== null &&
        !Array.isArray(first)
      ) {
        providerOrderIdValue = (first as Record<string, unknown>).order_id;
      }
    }
  }

  const providerOrderId = readIdentifier(
    providerOrderIdValue,
    "provider order id",
    100
  );

  const integrationIds: number[] = [];
  const addIntegrationId = (value: unknown) => {
    let integrationId: number | null = null;

    if (
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value > 0
    ) {
      integrationId = value;
    } else if (
      typeof value === "string" &&
      /^[1-9]\d*$/.test(value.trim()) &&
      Number.isSafeInteger(Number(value.trim())) &&
      Number(value.trim()) > 0
    ) {
      integrationId = Number(value.trim());
    }

    if (
      integrationId !== null &&
      !integrationIds.includes(integrationId)
    ) {
      integrationIds.push(integrationId);
    }
  };
  const paymentMethods = record.payment_methods;

  if (Array.isArray(paymentMethods)) {
    for (const method of paymentMethods) {
      if (
        typeof method === "object" &&
        method !== null &&
        !Array.isArray(method)
      ) {
        const methodRecord = method as Record<string, unknown>;
        addIntegrationId(methodRecord.integration_id ?? methodRecord.integration);
      } else {
        addIntegrationId(method);
      }
    }
  }

  if (integrationIds.length === 0 && Array.isArray(record.payment_keys)) {
    for (const paymentKey of record.payment_keys) {
      if (
        typeof paymentKey === "object" &&
        paymentKey !== null &&
        !Array.isArray(paymentKey)
      ) {
        addIntegrationId((paymentKey as Record<string, unknown>).integration);
      }
    }
  }

  return {
    intentionId,
    providerOrderId,
    clientSecret,
    integrationId: integrationIds.length === 1 ? integrationIds[0] : null,
    integrationIds,
  };
}

export async function createPaymobIntention(
  input: CreateIntentionInput,
  providedConfig?: PaymobIntentionConfig
): Promise<{ intention: CreatedIntention; config: PaymobIntentionConfig }> {
  const config = providedConfig ?? getPaymobIntentionConfig();
  const billingName = splitBillingName(input.customer.name);
  const items = buildItems(input.items, input.amountMinor);
  const returnUrl = new URL(
    `/${input.locale}/checkout/return/${encodeURIComponent(input.orderId)}`,
    config.appBaseUrl
  );

  const notificationUrl = new URL(
    "/api/webhooks/paymob",
    config.appBaseUrl
  ).toString();
  const payload: Record<string, unknown> = {
    amount: input.amountMinor,
    currency: input.currency,
    payment_methods: input.paymentMethodIntegrationIds,
    billing_data: {
      first_name: billingName.firstName,
      last_name: billingName.lastName,
      email: input.customer.email ?? "no-reply@cuk.eg",
      phone_number: input.customer.phone,
      street: optionalBillingValue(input.address.addressLine1, "NA"),
      building: optionalBillingValue(input.address.building, "NA"),
      floor: optionalBillingValue(input.address.floor, "NA"),
      apartment: optionalBillingValue(input.address.apartment, "NA"),
      city: optionalBillingValue(input.address.city, "NA"),
      state: optionalBillingValue(input.address.governorate, "NA"),
      country: "EG",
      postal_code: "NA",
    },
    special_reference: input.merchantReference,
    expiration: 3600,
    notification_url: notificationUrl,
    redirection_url: returnUrl.toString(),
  };

  if (items) {
    payload.items = items;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), INTENTION_TIMEOUT_MS);
  let response: Response;

  try {
    response = await fetch(`${PAYMOB_API_BASE_URL}/v1/intention/`, {
      method: "POST",
      headers: {
        Authorization: `Token ${config.secretKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    throw new PaymobProviderError(
      "ambiguous",
      null,
      "Payment provider request did not return a definitive response"
    );
  } finally {
    clearTimeout(timeout);
  }

  let body: unknown = null;

  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const providerDetail = extractSanitizedProviderErrorDetail(body);

    if (isDefiniteProviderRejectionStatus(response.status)) {
      throw new PaymobProviderError(
        "rejected",
        response.status,
        "Payment provider rejected the intention request",
        providerDetail
      );
    }

    throw new PaymobProviderError(
      "ambiguous",
      response.status,
      "Payment provider returned an uncertain response",
      providerDetail
    );
  }

  const intention = parseCreatedIntention(body);

  return { intention, config };
}

export function buildPaymobCheckoutUrl(
  clientSecret: string,
  publicKey?: string
): string {
  const key = publicKey ?? getPaymobPublicKey();
  const url = new URL(PAYMOB_CHECKOUT_BASE_URL);
  url.searchParams.set("publicKey", key);
  url.searchParams.set("clientSecret", clientSecret);

  return url.toString();
}

export function buildPaymobCheckoutUrlForConfig(
  clientSecret: string,
  config: Pick<PaymobIntentionConfig, "publicKey">
): string {
  return buildPaymobCheckoutUrl(clientSecret, config.publicKey);
}

const TRANSACTION_HMAC_FIELDS = [
  ["amount_cents"],
  ["created_at"],
  ["currency"],
  ["error_occured"],
  ["has_parent_transaction"],
  ["id"],
  ["integration_id"],
  ["is_3d_secure"],
  ["is_auth"],
  ["is_capture"],
  ["is_refunded"],
  ["is_standalone_payment"],
  ["is_voided"],
  ["order", "id"],
  ["owner"],
  ["pending"],
  ["source_data", "pan"],
  ["source_data", "sub_type"],
  ["source_data", "type"],
  ["success"],
] as const;

function readHmacField(
  record: Record<string, unknown>,
  path: readonly string[]
): unknown {
  let current: unknown = record;

  for (const segment of path) {
    if (
      typeof current !== "object" ||
      current === null ||
      Array.isArray(current)
    ) {
      return undefined;
    }

    current = (current as Record<string, unknown>)[segment];
  }

  return current;
}

function serializeHmacValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }

  if (typeof value === "string") {
    return value;
  }

  return "";
}

export function createPaymobTransactionHmacString(
  transaction: Record<string, unknown>
): string {
  return TRANSACTION_HMAC_FIELDS.map((path) =>
    serializeHmacValue(readHmacField(transaction, path))
  ).join("");
}

export function verifyPaymobTransactionHmac(
  transaction: Record<string, unknown>,
  providedHmac: string | null | undefined,
  hmacSecret?: string
): boolean {
  if (
    typeof providedHmac !== "string" ||
    !/^[0-9a-f]{128}$/i.test(providedHmac)
  ) {
    return false;
  }

  const secret = hmacSecret ?? getPaymobHmacSecret();
  const expected = createHmac("sha512", secret)
    .update(createPaymobTransactionHmacString(transaction), "utf8")
    .digest("hex");
  const providedBuffer = Buffer.from(providedHmac.toLowerCase(), "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");

  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(providedBuffer, expectedBuffer);
}

export { PaymobConfigurationError };
