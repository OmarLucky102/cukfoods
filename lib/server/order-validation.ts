
import "server-only";

import { products, type ProductId } from "@/data/products";
import { hasLocale, type Locale } from "@/lib/locale";
import { isPaymentMethod, type PaymentMethod } from "@/lib/payment-method";

const MAX_QUANTITY = 99;
const MAX_INT_UNSIGNED = 4_294_967_295;
const MAX_IDEMPOTENCY_KEY_LENGTH = 100;
const IDEMPOTENCY_KEY_PATTERN = new RegExp(
  `^[A-Za-z0-9._:-]{1,${MAX_IDEMPOTENCY_KEY_LENGTH}}$`
);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EGYPTIAN_PHONE_PATTERN = /^(?:\+20|0)1[0125]\d{8}$/;

export type ValidatedOrderItem = {
  id: ProductId;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
};

export type ValidatedOrder = {
  items: ValidatedOrderItem[];
  subtotalMinor: number;
  currency: "EGP";
};

export class OrderValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderValidationError";
  }
}

function isProductId(value: unknown): value is ProductId {
  return (
    typeof value === "string" &&
    products.some((product) => product.id === value)
  );
}

export function validateOrder(input: unknown): ValidatedOrder {
  if (typeof input !== "object" || input === null) {
    throw new OrderValidationError("Invalid order payload");
  }

  const payload = input as Record<string, unknown>;

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw new OrderValidationError("Cart must contain at least one item");
  }

  if (payload.items.length > products.length) {
    throw new OrderValidationError("Too many cart items");
  }

  const seen = new Set<ProductId>();
  const items: ValidatedOrderItem[] = [];
  let subtotalMinor = 0;

  for (const entry of payload.items) {
    if (typeof entry !== "object" || entry === null) {
      throw new OrderValidationError("Invalid cart item");
    }

    const item = entry as Record<string, unknown>;
    const { id, quantity } = item;

    if (!isProductId(id)) {
      throw new OrderValidationError("Unknown product");
    }

    if (seen.has(id)) {
      throw new OrderValidationError("Duplicate product in cart");
    }

    if (
      typeof quantity !== "number" ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_QUANTITY
    ) {
      throw new OrderValidationError("Invalid product quantity");
    }

    seen.add(id);

    const product = products.find((item) => item.id === id);

    if (!product) {
      throw new OrderValidationError("Unknown product");
    }

    const unitPriceMinor = product.price * 100;
    const lineTotalMinor = unitPriceMinor * quantity;

    if (
      !Number.isSafeInteger(lineTotalMinor) ||
      lineTotalMinor > MAX_INT_UNSIGNED
    ) {
      throw new OrderValidationError("Invalid item total");
    }

    subtotalMinor += lineTotalMinor;

    if (
      !Number.isSafeInteger(subtotalMinor) ||
      subtotalMinor > MAX_INT_UNSIGNED
    ) {
      throw new OrderValidationError("Order total is too large");
    }

    items.push({
      id,
      quantity,
      unitPriceMinor,
      lineTotalMinor,
    });
  }

  if (subtotalMinor <= 0) {
    throw new OrderValidationError("Invalid order total");
  }

  return {
    items,
    subtotalMinor,
    currency: "EGP",
  };
}

export type ValidatedCustomer = {
  name: string;
  phoneE164: string;
  email: string | null;
};

export type ValidatedAddress = {
  governorate: string;
  city: string;
  addressLine1: string;
  addressLine2: string | null;
  building: string | null;
  floor: string | null;
  apartment: string | null;
  landmark: string | null;
  deliveryNotes: string | null;
};

export type ValidatedCreateOrder = {
  customer: ValidatedCustomer;
  address: ValidatedAddress;
  locale: Locale;
  paymentMethod: PaymentMethod;
  order: ValidatedOrder;
  idempotencyKey: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRecord(
  record: Record<string, unknown>,
  field: string,
  label: string
): Record<string, unknown> {
  const value = record[field];

  if (!isRecord(value)) {
    throw new OrderValidationError(`${label} is required`);
  }

  return value;
}

function readRequiredString(
  record: Record<string, unknown>,
  field: string,
  label: string,
  maxLength: number
): string {
  const value = record[field];

  if (typeof value !== "string") {
    throw new OrderValidationError(`${label} is required`);
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    throw new OrderValidationError(`${label} is required`);
  }

  if (trimmed.length > maxLength) {
    throw new OrderValidationError(`${label} is too long`);
  }

  return trimmed;
}

function readOptionalString(
  record: Record<string, unknown>,
  field: string,
  label: string,
  maxLength: number
): string | null {
  const value = record[field];

  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== "string") {
    throw new OrderValidationError(`${label} must be a string`);
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return null;
  }

  if (trimmed.length > maxLength) {
    throw new OrderValidationError(`${label} is too long`);
  }

  return trimmed;
}

export function normalizeEgyptianPhone(value: unknown): string {
  if (typeof value !== "string") {
    throw new OrderValidationError("Phone number is required");
  }

  const compact = value.trim().replace(/[\s-]/g, "");

  if (!EGYPTIAN_PHONE_PATTERN.test(compact)) {
    throw new OrderValidationError("Enter a valid Egyptian mobile number");
  }

  return compact.startsWith("+20") ? compact : `+20${compact.slice(1)}`;
}

function readIdempotencyKey(
  value: unknown,
  headerValue: string | null | undefined
): string | null {
  let bodyKey: string | null = null;

  if (value !== undefined && value !== null) {
    if (typeof value !== "string") {
      throw new OrderValidationError("Idempotency key must be a string");
    }

    const trimmed = value.trim();
    bodyKey = trimmed.length > 0 ? trimmed : null;
  }

  const headerKey =
    typeof headerValue === "string" && headerValue.trim().length > 0
      ? headerValue.trim()
      : null;

  if (bodyKey && headerKey && bodyKey !== headerKey) {
    throw new OrderValidationError(
      "Idempotency key in body does not match Idempotency-Key header"
    );
  }

  const key = headerKey ?? bodyKey;

  if (key !== null && !IDEMPOTENCY_KEY_PATTERN.test(key)) {
    throw new OrderValidationError("Invalid idempotency key");
  }

  return key;
}

export function validateCreateOrderRequest(
  input: unknown,
  headerIdempotencyKey?: string | null
): ValidatedCreateOrder {
  if (!isRecord(input)) {
    throw new OrderValidationError("Invalid order payload");
  }

  const customerInput = readRecord(input, "customer", "Customer details");
  const addressInput = readRecord(input, "address", "Delivery address");

  const locale = input.locale;

  if (typeof locale !== "string" || !hasLocale(locale)) {
    throw new OrderValidationError("Locale must be either 'ar' or 'en'");
  }

  const paymentMethod = input.paymentMethod;

  if (!isPaymentMethod(paymentMethod)) {
    throw new OrderValidationError("Choose a payment method");
  }

  const name = readRequiredString(
    customerInput,
    "name",
    "Customer name",
    160
  );

  if (name.length < 2) {
    throw new OrderValidationError(
      "Customer name must be at least 2 characters"
    );
  }

  const phoneE164 = normalizeEgyptianPhone(customerInput.phone);
  const email = readOptionalString(
    customerInput,
    "email",
    "Email address",
    254
  );

  if (email !== null && !EMAIL_PATTERN.test(email)) {
    throw new OrderValidationError("Enter a valid email address");
  }

  const address: ValidatedAddress = {
    governorate: readRequiredString(
      addressInput,
      "governorate",
      "Governorate",
      100
    ),
    city: readRequiredString(addressInput, "city", "City", 100),
    addressLine1: readRequiredString(
      addressInput,
      "addressLine1",
      "Address",
      255
    ),
    addressLine2: readOptionalString(
      addressInput,
      "addressLine2",
      "Address line 2",
      255
    ),
    building: readOptionalString(addressInput, "building", "Building", 50),
    floor: readOptionalString(addressInput, "floor", "Floor", 20),
    apartment: readOptionalString(addressInput, "apartment", "Apartment", 30),
    landmark: readOptionalString(addressInput, "landmark", "Landmark", 255),
    deliveryNotes: readOptionalString(
      addressInput,
      "deliveryNotes",
      "Delivery notes",
      500
    ),
  };

  return {
    customer: {
      name,
      phoneE164,
      email,
    },
    address,
    locale,
    paymentMethod,
    order: validateOrder(input),
    idempotencyKey: readIdempotencyKey(
      input.idempotencyKey,
      headerIdempotencyKey
    ),
  };
}

