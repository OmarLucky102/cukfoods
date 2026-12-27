import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

export const ORDER_ACCESS_COOKIE_NAME = "cuk_order_access";
export const ORDER_ACCESS_TTL_SECONDS = 24 * 60 * 60;

const TOKEN_VERSION = "v1";
const MIN_SECRET_BYTES = 32;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getSigningSecret(): Buffer {
  const secret = process.env.ORDER_ACCESS_TOKEN_SECRET;

  if (secret === undefined || Buffer.byteLength(secret, "utf8") < MIN_SECRET_BYTES) {
    throw new Error(
      "ORDER_ACCESS_TOKEN_SECRET must be set to at least 32 bytes"
    );
  }

  return Buffer.from(secret, "utf8");
}

function sign(unsignedToken: string, secret: Buffer): string {
  return createHmac("sha256", secret)
    .update(unsignedToken)
    .digest("base64url");
}

export function createOrderAccessToken(
  orderId: string,
  nowMs: number = Date.now()
): string {
  if (!UUID_PATTERN.test(orderId)) {
    throw new Error("Cannot create an access token for an invalid order id");
  }

  const payload = Buffer.from(
    JSON.stringify({
      sub: orderId,
      exp: Math.floor(nowMs / 1000) + ORDER_ACCESS_TTL_SECONDS,
    }),
    "utf8"
  ).toString("base64url");
  const unsignedToken = `${TOKEN_VERSION}.${payload}`;

  return `${unsignedToken}.${sign(unsignedToken, getSigningSecret())}`;
}

export function verifyOrderAccessToken(
  token: string | undefined,
  expectedOrderId: string,
  nowMs: number = Date.now()
): boolean {
  if (!token || !UUID_PATTERN.test(expectedOrderId)) {
    return false;
  }

  const parts = token.split(".");

  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) {
    return false;
  }

  const [, payload, providedSignature] = parts;

  if (!payload || !providedSignature) {
    return false;
  }

  const expectedSignature = sign(
    `${TOKEN_VERSION}.${payload}`,
    getSigningSecret()
  );
  const provided = Buffer.from(providedSignature, "utf8");
  const expected = Buffer.from(expectedSignature, "utf8");

  if (
    provided.length !== expected.length ||
    !timingSafeEqual(provided, expected)
  ) {
    return false;
  }

  try {
    const decoded: unknown = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    );

    if (typeof decoded !== "object" || decoded === null) {
      return false;
    }

    const claims = decoded as { sub?: unknown; exp?: unknown };

    return (
      claims.sub === expectedOrderId &&
      typeof claims.exp === "number" &&
      Number.isInteger(claims.exp) &&
      claims.exp > Math.floor(nowMs / 1000)
    );
  } catch {
    return false;
  }
}
