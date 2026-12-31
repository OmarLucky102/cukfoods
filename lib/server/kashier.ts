import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import {
  KASHIER_CHECKOUT_BASE_URL,
  getKashierConfig,
  getKashierWebhookConfig,
  type KashierConfig,
} from "@/lib/server/kashier-config";

const SESSION_TIMEOUT_MS = 15_000;
const MAX_PROVIDER_DETAIL_LENGTH = 180;
const PROVIDER_ERROR_STRING_KEYS = ["detail", "message", "error", "code"] as const;
const SESSION_ID_PATTERN = /^[A-Za-z0-9._~-]{1,100}$/;
const CLIENT_SECRET_PATTERN = /^kcs_(?:test|live)_[A-Za-z0-9._~-]{1,220}$/;
const SIGNATURE_PATTERN = /^[0-9a-f]{64}$/i;

export function isDefiniteKashierRejectionStatus(status: number): boolean {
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

function readLocalizedErrorString(value: unknown): string | null {
  if (typeof value === "string") {
    return value;
  }

  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;

    if (typeof record.en === "string") {
      return record.en;
    }

    if (typeof record.ar === "string") {
      return record.ar;
    }
  }

  return null;
}

function extractFromErrorRecord(record: Record<string, unknown>): string | null {
  const candidateKeys = [
    ...PROVIDER_ERROR_STRING_KEYS,
    "more_info",
    "messages",
  ];

  for (const key of candidateKeys) {
    const value = readLocalizedErrorString(record[key]);

    if (typeof value === "string") {
      const detail = sanitizeProviderDetail(value);

      if (detail) {
        return detail;
      }
    }
  }

  const cause = record.cause;

  if (typeof cause === "string") {
    const detail = sanitizeProviderDetail(cause);

    if (detail) {
      return detail;
    }
  }

  return null;
}

export function extractSanitizedProviderErrorDetail(
  body: unknown
): string | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return null;
  }

  const record = body as Record<string, unknown>;
  const topLevel = extractFromErrorRecord(record);

  if (topLevel) {
    return topLevel;
  }

  const nestedError = record.error;

  if (
    typeof nestedError === "object" &&
    nestedError !== null &&
    !Array.isArray(nestedError)
  ) {
    return extractFromErrorRecord(nestedError as Record<string, unknown>);
  }

  const nestedMessages = record.messages;

  if (
    typeof nestedMessages === "object" &&
    nestedMessages !== null &&
    !Array.isArray(nestedMessages)
  ) {
    return extractFromErrorRecord(nestedMessages as Record<string, unknown>);
  }

  return null;
}

export class KashierProviderError extends Error {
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
    this.name = "KashierProviderError";
    this.kind = kind;
    this.statusCode = statusCode;
    this.providerDetail = providerDetail;
  }
}

export type CreateKashierSessionInput = {
  amountMinor: number;
  currency: "EGP";
  merchantReference: string;
  locale: "ar" | "en";
  orderId: string;
  customer: {
    name: string;
    phone: string;
    email: string | null;
  };
  items: Array<{
    name: string;
    amountMinor: number;
    quantity: number;
  }>;
};

export type CreatedKashierSession = {
  sessionId: string;
  clientSecret: string;
  sessionUrl: string;
};

export function formatKashierAmount(amountMinor: number): string {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 1) {
    throw new RangeError("Amount must be a positive integer in minor units");
  }

  const whole = Math.floor(amountMinor / 100);
  const fraction = String(amountMinor % 100).padStart(2, "0");

  return `${whole}.${fraction}`;
}

export function parseKashierAmountToMinor(value: unknown): number | null {
  let text: string;

  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) {
      return null;
    }

    text = String(value);
  } else if (typeof value === "string") {
    text = value.trim();
  } else {
    return null;
  }

  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(text)) {
    return null;
  }

  const [whole, fraction = ""] = text.split(".");
  const minor = Number(`${whole}${fraction.padEnd(2, "0")}`);

  if (!Number.isSafeInteger(minor) || minor < 0) {
    return null;
  }

  return minor;
}

export function buildKashierReturnUrl(
  appBaseUrl: string,
  locale: "ar" | "en",
  orderId: string
): string {
  return new URL(
    `/${locale}/checkout/return/${encodeURIComponent(orderId)}`,
    appBaseUrl
  ).toString();
}

export function buildKashierServerWebhookUrl(appBaseUrl: string): string {
  return new URL("/api/webhooks/kashier", appBaseUrl).toString();
}

export function buildKashierCheckoutUrl(
  sessionId: string,
  clientSecret: string
): string | null {
  if (
    !SESSION_ID_PATTERN.test(sessionId) ||
    !CLIENT_SECRET_PATTERN.test(clientSecret)
  ) {
    return null;
  }

  return `${KASHIER_CHECKOUT_BASE_URL}/sessions/${sessionId}#${clientSecret}`;
}

function parseCreatedSession(body: unknown, config: KashierConfig): CreatedKashierSession {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new KashierProviderError(
      "ambiguous",
      200,
      "Provider returned an invalid payment session response"
    );
  }

  const record = body as Record<string, unknown>;

  if (record.status !== "CREATED") {
    throw new KashierProviderError(
      "ambiguous",
      200,
      "Provider did not confirm payment session creation"
    );
  }

  if (
    record.merchantId !== undefined &&
    record.merchantId !== null &&
    record.merchantId !== config.merchantId
  ) {
    throw new KashierProviderError(
      "ambiguous",
      200,
      "Provider returned a different merchant id"
    );
  }

  const sessionIdValue = record.sessionId;
  const clientSecretValue = record.clientSecret;
  const sessionUrlValue = record.sessionUrl;

  if (
    typeof sessionIdValue !== "string" ||
    !SESSION_ID_PATTERN.test(sessionIdValue)
  ) {
    throw new KashierProviderError(
      "ambiguous",
      200,
      "Provider returned an invalid session id"
    );
  }

  if (
    typeof clientSecretValue !== "string" ||
    !CLIENT_SECRET_PATTERN.test(clientSecretValue)
  ) {
    throw new KashierProviderError(
      "ambiguous",
      200,
      "Provider returned an invalid client secret"
    );
  }

  const expectedClientSecretPrefix = `kcs_${config.mode}_`;

  if (!clientSecretValue.startsWith(expectedClientSecretPrefix)) {
    throw new KashierProviderError(
      "ambiguous",
      200,
      "Provider session does not match the configured Kashier mode"
    );
  }

  const expectedSessionUrl = `${KASHIER_CHECKOUT_BASE_URL}/sessions/${sessionIdValue}#${clientSecretValue}`;

  if (
    typeof sessionUrlValue !== "string" ||
    sessionUrlValue !== expectedSessionUrl
  ) {
    throw new KashierProviderError(
      "ambiguous",
      200,
      "Provider returned an invalid checkout URL"
    );
  }

  return {
    sessionId: sessionIdValue,
    clientSecret: clientSecretValue,
    sessionUrl: sessionUrlValue,
  };
}

export async function createKashierPaymentSession(
  input: CreateKashierSessionInput,
  providedConfig?: KashierConfig
): Promise<{ session: CreatedKashierSession; config: KashierConfig }> {
  const config = providedConfig ?? getKashierConfig();

  if (input.currency !== "EGP") {
    throw new KashierProviderError(
      "rejected",
      400,
      "Unsupported payment currency"
    );
  }

  const returnUrl = buildKashierReturnUrl(
    config.appBaseUrl,
    input.locale,
    input.orderId
  );
  const serverWebhookUrl = buildKashierServerWebhookUrl(config.appBaseUrl);
  const expireAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const payload = {
    merchantId: config.merchantId,
    order: input.merchantReference,
    amount: formatKashierAmount(input.amountMinor),
    currency: input.currency,
    expireAt,
    maxFailureAttempts: 3,
    paymentType: "credit",
    type: "one-time",
    display: input.locale,
    allowedMethods: "card,wallet",
    defaultMethod: "card",
    merchantRedirect: returnUrl,
    failureRedirect: false,
    description: "CUK! order payment",
    customer: {
      email: input.customer.email ?? "no-reply@cuk.eg",
      reference: input.orderId,
    },
    metaData: {
      merchantId: config.merchantId,
      paymentReference: input.merchantReference,
    },
    serverWebhook: serverWebhookUrl,
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SESSION_TIMEOUT_MS);
  let response: Response;

  try {
    response = await fetch(`${config.apiBaseUrl}/v3/payment/sessions`, {
      method: "POST",
      headers: {
        Authorization: config.secretKey,
        "api-key": config.paymentApiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    throw new KashierProviderError(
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

    if (isDefiniteKashierRejectionStatus(response.status)) {
      throw new KashierProviderError(
        "rejected",
        response.status,
        "Payment provider rejected the session request",
        providerDetail
      );
    }

    throw new KashierProviderError(
      "ambiguous",
      response.status,
      "Payment provider returned an uncertain response",
      providerDetail
    );
  }

  const session = parseCreatedSession(body, config);

  return { session, config };
}

function rfc3986Encode(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function signatureValueToString(value: unknown): string | null {
  if (typeof value === "string") {
    return value;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : null;
  }

  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }

  return null;
}

export function createKashierWebhookSignaturePayload(
  data: Record<string, unknown>
): string | null {
  const rawKeys = data.signatureKeys;

  if (!Array.isArray(rawKeys) || rawKeys.length === 0) {
    return null;
  }

  const keys: string[] = [];

  for (const key of rawKeys) {
    if (typeof key !== "string" || key.length === 0 || key.length > 100) {
      return null;
    }

    keys.push(key);
  }

  keys.sort();

  const pairs: string[] = [];

  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(data, key)) {
      return null;
    }

    const value = signatureValueToString(data[key]);

    if (value === null) {
      return null;
    }

    pairs.push(`${key}=${rfc3986Encode(value)}`);
  }

  return pairs.join("&");
}

export function verifyKashierWebhookSignature(
  data: Record<string, unknown>,
  providedSignature: string | null | undefined,
  paymentApiKey?: string
): boolean {
  if (
    typeof providedSignature !== "string" ||
    !SIGNATURE_PATTERN.test(providedSignature)
  ) {
    return false;
  }

  const payload = createKashierWebhookSignaturePayload(data);

  if (payload === null) {
    return false;
  }

  const secret = paymentApiKey ?? getKashierWebhookPaymentApiKey();
  const expected = createHmac("sha256", secret)
    .update(payload, "utf8")
    .digest("hex");
  const providedBuffer = Buffer.from(providedSignature.toLowerCase(), "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");

  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(providedBuffer, expectedBuffer);
}

function getKashierWebhookPaymentApiKey(): string {
  return getKashierWebhookConfig().paymentApiKey;
}

async function getFromKashier(
  path: string,
  config: KashierConfig
): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SESSION_TIMEOUT_MS);
  let response: Response;

  try {
    response = await fetch(`${config.apiBaseUrl}${path}`, {
      method: "GET",
      headers: {
        Authorization: config.secretKey,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    throw new KashierProviderError(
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

    if (isDefiniteKashierRejectionStatus(response.status)) {
      throw new KashierProviderError(
        "rejected",
        response.status,
        "Payment provider rejected the lookup",
        providerDetail
      );
    }

    throw new KashierProviderError(
      "ambiguous",
      response.status,
      "Payment provider returned an uncertain response",
      providerDetail
    );
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new KashierProviderError(
      "ambiguous",
      200,
      "Provider returned an invalid lookup response"
    );
  }

  return body;
}

export async function getKashierSessionPayment(
  sessionId: string,
  providedConfig?: KashierConfig
): Promise<unknown> {
  if (!SESSION_ID_PATTERN.test(sessionId)) {
    throw new KashierProviderError(
      "rejected",
      400,
      "Invalid Kashier session id"
    );
  }

  return getFromKashier(
    `/v3/payment/sessions/${encodeURIComponent(sessionId)}/payment`,
    providedConfig ?? getKashierConfig()
  );
}

/** Finds orders whose merchant reference contains the given text. */
export async function searchKashierOrders(
  merchantReference: string,
  config: KashierConfig
): Promise<unknown> {
  return getFromKashier(
    `/v3/payment/orders?search=${encodeURIComponent(merchantReference)}`,
    config
  );
}

