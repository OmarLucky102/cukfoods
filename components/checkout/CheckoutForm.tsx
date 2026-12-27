"use client";

import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useCart } from "@/components/cart/CartProvider";
import Icon from "@/components/ui/Icon";
import { getProduct } from "@/data/products";
import { format } from "@/lib/format";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";
import {
  isPaymentPhase,
  isPaymobCheckoutUrl,
  mapPaymentStartError,
  parseTrustedPaymentStatus,
  type CheckoutPaymentPhase,
} from "@/lib/payment-client";

type CheckoutFormProps = {
  lang: Locale;
  labels: Dictionary["checkout"];
  cartLabels: Dictionary["cart"];
  productLabels: Dictionary["products"];
};

type FormValues = {
  name: string;
  phone: string;
  email: string;
  governorate: string;
  city: string;
  addressLine1: string;
};

type FormField = keyof FormValues;

type FieldErrors = Partial<Record<FormField, string>>;

type OrderConfirmation = {
  orderId: string;
  orderNumber: string;
  totalMinor: number;
  currency: string;
  paymentPhase: CheckoutPaymentPhase;
};

const EGYPTIAN_PHONE_PATTERN = /^(?:\+20|0)1[0125]\d{8}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function compactPhone(value: string): string {
  return value.trim().replace(/[\s-]/g, "");
}

function validateForm(
  values: FormValues,
  labels: Dictionary["checkout"]
): FieldErrors {
  const errors: FieldErrors = {};
  const name = values.name.trim();
  const phone = compactPhone(values.phone);
  const email = values.email.trim();
  const governorate = values.governorate.trim();
  const city = values.city.trim();
  const addressLine1 = values.addressLine1.trim();

  if (name.length === 0) {
    errors.name = labels.errors.nameRequired;
  } else if (name.length < 2 || name.length > 160) {
    errors.name = labels.errors.nameInvalid;
  }

  if (phone.length === 0) {
    errors.phone = labels.errors.phoneRequired;
  } else if (!EGYPTIAN_PHONE_PATTERN.test(phone)) {
    errors.phone = labels.errors.phoneInvalid;
  }

  if (
    email.length > 0 &&
    (email.length > 254 || !EMAIL_PATTERN.test(email))
  ) {
    errors.email = labels.errors.emailInvalid;
  }

  if (governorate.length === 0) {
    errors.governorate = labels.errors.governorateRequired;
  } else if (governorate.length > 100) {
    errors.governorate = labels.errors.governorateTooLong;
  }

  if (city.length === 0) {
    errors.city = labels.errors.cityRequired;
  } else if (city.length > 100) {
    errors.city = labels.errors.cityTooLong;
  }

  if (addressLine1.length === 0) {
    errors.addressLine1 = labels.errors.addressLine1Required;
  } else if (addressLine1.length > 255) {
    errors.addressLine1 = labels.errors.addressLine1TooLong;
  }

  return errors;
}

function mapApiError(
  message: string | undefined,
  labels: Dictionary["checkout"]
): string {
  switch (message) {
    case "Cart must contain at least one item":
      return labels.errors.cartEmpty;
    case "Duplicate product in cart":
      return labels.errors.duplicateCartItems;
    case "Unknown product":
      return labels.errors.unknownProduct;
    case "Invalid cart item":
    case "Invalid product quantity":
    case "Too many cart items":
      return labels.errors.invalidCartItem;
    case "Customer name is required":
    case "Customer name must be at least 2 characters":
      return labels.errors.nameRequired;
    case "Customer name is too long":
      return labels.errors.nameInvalid;
    case "Phone number is required":
      return labels.errors.phoneRequired;
    case "Enter a valid Egyptian mobile number":
      return labels.errors.phoneInvalid;
    case "Enter a valid email address":
    case "Email address is too long":
      return labels.errors.emailInvalid;
    case "Governorate is required":
      return labels.errors.governorateRequired;
    case "Governorate is too long":
      return labels.errors.governorateTooLong;
    case "City is required":
      return labels.errors.cityRequired;
    case "City is too long":
      return labels.errors.cityTooLong;
    case "Address is required":
      return labels.errors.addressLine1Required;
    case "Address is too long":
      return labels.errors.addressLine1TooLong;
    case "Invalid order payload":
    case "Invalid order total":
    case "Invalid item total":
    case "Order total is too large":
      return labels.errors.validationFailed;
    default:
      return labels.errors.requestFailed;
  }
}

function formatMinorAmount(totalMinor: number, locale: Locale): string {
  const hasFraction = totalMinor % 100 !== 0;

  return new Intl.NumberFormat(
    locale === "ar" ? "ar-EG-u-nu-latn" : "en-US",
    {
      minimumFractionDigits: hasFraction ? 2 : 0,
      maximumFractionDigits: 2,
    }
  ).format(totalMinor / 100);
}

export default function CheckoutForm({
  lang,
  labels,
  cartLabels,
  productLabels,
}: CheckoutFormProps) {
  const { items, totalPrice } = useCart();
  const [values, setValues] = useState<FormValues>({
    name: "",
    phone: "",
    email: "",
    governorate: "",
    city: "",
    addressLine1: "",
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [order, setOrder] = useState<OrderConfirmation | null>(null);
  const [paymentStarting, setPaymentStarting] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [statusRefreshTick, setStatusRefreshTick] = useState(0);
  const submittingRef = useRef(false);
  const paymentStartingRef = useRef(false);
  const idempotencyRef = useRef<{
    key: string;
    fingerprint: string;
  } | null>(null);
  const fieldPrefix = useId();
  const activeOrderId = order?.orderId ?? null;

  useEffect(() => {
    if (activeOrderId === null) {
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function refreshTrustedStatus() {
      try {
        const response = await fetch(
          `/api/orders/${encodeURIComponent(activeOrderId as string)}/payment-status`,
          { cache: "no-store" }
        );

        if (cancelled) {
          return;
        }

        let body: unknown = null;

        try {
          body = await response.json();
        } catch {
          body = null;
        }

        const status = response.ok ? parseTrustedPaymentStatus(body) : null;

        if (status) {
          setOrder((current) =>
            current && current.orderId === activeOrderId
              ? {
                  ...current,
                  orderNumber: status.orderNumber,
                  totalMinor: status.totalMinor,
                  currency: status.currency,
                  paymentPhase: status.paymentPhase,
                }
              : current
          );

          if (status.paymentPhase === "pending") {
            timer = setTimeout(refreshTrustedStatus, 3000);
          }

          return;
        }

        if (response.status === 401) {
          setPaymentError(labels.payment.errors.accessDenied);
          return;
        }

        if (response.status >= 500 || response.status === 404) {
          timer = setTimeout(refreshTrustedStatus, 5000);
        }
      } catch {
        if (!cancelled) {
          timer = setTimeout(refreshTrustedStatus, 5000);
        }
      }
    }

    void refreshTrustedStatus();

    return () => {
      cancelled = true;

      if (timer !== undefined) {
        clearTimeout(timer);
      }
    };
  }, [
    activeOrderId,
    labels.payment.errors.accessDenied,
    statusRefreshTick,
  ]);

  async function handleStartPayment() {
    if (!order || paymentStartingRef.current) {
      return;
    }

    paymentStartingRef.current = true;
    setPaymentStarting(true);
    setPaymentError(null);

    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(order.orderId)}/payments`,
        { method: "POST", cache: "no-store" }
      );

      let body: unknown = null;

      try {
        body = await response.json();
      } catch {
        body = null;
      }

      if (!response.ok) {
        const errorCode =
          isRecord(body) && typeof body.error === "string"
            ? body.error
            : undefined;
        const errorKey = mapPaymentStartError(errorCode);

        setPaymentError(labels.payment.errors[errorKey]);

        if (
          errorCode === "ORDER_NOT_PAYABLE" ||
          errorCode === "ORDER_EXPIRED" ||
          errorCode === "PAYMENT_STATE_CONFLICT" ||
          errorCode === "PAYMENT_RECONCILIATION_REQUIRED"
        ) {
          setStatusRefreshTick((current) => current + 1);
        }

        return;
      }

      const redirectUrl = isRecord(body) ? body.redirectUrl : undefined;

      if (!isPaymobCheckoutUrl(redirectUrl)) {
        setPaymentError(labels.payment.errors.requestFailed);
        return;
      }

      window.location.assign(redirectUrl);
    } catch {
      setPaymentError(labels.payment.errors.requestFailed);
    } finally {
      paymentStartingRef.current = false;
      setPaymentStarting(false);
    }
  }

  function handleChange(field: FormField) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value;

      setValues((current) => ({ ...current, [field]: value }));
      setFieldErrors((current) => {
        if (!current[field]) return current;

        const next = { ...current };
        delete next[field];
        return next;
      });

      if (submitError !== null) {
        setSubmitError(null);
      }
    };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submittingRef.current) return;

    if (items.length === 0) {
      setSubmitError(labels.errors.cartEmpty);
      return;
    }

    const nextErrors = validateForm(values, labels);
    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setSubmitError(labels.errors.validationFailed);
      return;
    }

    const trimmedEmail = values.email.trim();
    const payload = {
      customer: {
        name: values.name.trim(),
        phone: compactPhone(values.phone),
        ...(trimmedEmail.length > 0 ? { email: trimmedEmail } : {}),
      },
      address: {
        governorate: values.governorate.trim(),
        city: values.city.trim(),
        addressLine1: values.addressLine1.trim(),
      },
      locale: lang,
      items: items.map((item) => ({
        id: item.id,
        quantity: item.quantity,
      })),
    };
    const fingerprint = JSON.stringify(payload);

    if (
      !idempotencyRef.current ||
      idempotencyRef.current.fingerprint !== fingerprint
    ) {
      idempotencyRef.current = {
        key: crypto.randomUUID(),
        fingerprint,
      };
    }

    const idempotencyKey = idempotencyRef.current.key;

    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: fingerprint,
      });

      let body: unknown = null;

      try {
        body = await response.json();
      } catch {
        body = null;
      }

      if (!response.ok) {
        if (
          response.status === 400 &&
          isRecord(body) &&
          typeof body.message === "string"
        ) {
          setSubmitError(mapApiError(body.message, labels));
        } else {
          setSubmitError(labels.errors.requestFailed);
        }
        return;
      }

      if (
        !isRecord(body) ||
        typeof body.orderId !== "string" ||
        typeof body.orderNumber !== "string" ||
        typeof body.totalMinor !== "number" ||
        !Number.isFinite(body.totalMinor) ||
        typeof body.currency !== "string" ||
        (body.paymentPhase !== undefined &&
          !isPaymentPhase(body.paymentPhase))
      ) {
        setSubmitError(labels.errors.requestFailed);
        return;
      }

      idempotencyRef.current = null;
      setFieldErrors({});
      setSubmitError(null);
      setOrder({
        orderId: body.orderId,
        orderNumber: body.orderNumber,
        totalMinor: body.totalMinor,
        currency: body.currency,
        paymentPhase: isPaymentPhase(body.paymentPhase)
          ? body.paymentPhase
          : "not_started",
      });
    } catch {
      setSubmitError(labels.errors.requestFailed);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  if (order) {
    const paymentState = labels.afterOrder.states[order.paymentPhase];
    const isConfirmed = order.paymentPhase === "confirmed";
    const isFailed = order.paymentPhase === "failed";
    const isPending = order.paymentPhase === "pending";
    const statusIcon = isConfirmed ? "check" : isFailed ? "close" : "clock";
    const paymentActionLabel = isFailed
      ? labels.payment.retryPayment
      : isPending
        ? labels.payment.continuePayment
        : labels.payment.payNow;

    return (
      <section className="container pb-14 pt-8 md:pb-20 md:pt-10">
        <div className="mx-auto max-w-2xl rounded-[32px] border border-cuk-navy/10 bg-white/45 p-6 text-center shadow-sm md:p-10">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-cuk-sand text-cuk-navy">
            <Icon name={statusIcon} className="h-7 w-7" />
          </span>
          <h1 className="mt-5 text-3xl font-black text-cuk-navy md:text-4xl">
            {labels.afterOrder.title}
          </h1>
          <p className="mt-3 text-sm leading-7 text-cuk-navy/65">
            {labels.afterOrder.description}
          </p>

          <div
            role="status"
            className={`mt-8 rounded-[24px] border p-5 ${
              isFailed
                ? "border-cuk-red/25 bg-cuk-red/5"
                : "border-cuk-navy/10 bg-cuk-sand"
            }`}
          >
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-cuk-navy/50">
              {labels.afterOrder.paymentStatusLabel}
            </p>
            <p
              className={`mt-2 text-lg font-black ${
                isFailed ? "text-cuk-red" : "text-cuk-navy"
              }`}
            >
              {paymentState.title}
            </p>
            <p className="mt-1.5 text-sm leading-7 text-cuk-navy/65">
              {paymentState.description}
            </p>
            {isPending && (
              <p className="mt-2 text-xs font-bold text-cuk-navy/50">
                {labels.payment.checkingStatus}
              </p>
            )}
          </div>

          {paymentError && (
            <p
              role="alert"
              aria-live="assertive"
              className="mt-4 rounded-2xl border border-cuk-red/25 bg-cuk-red/10 px-4 py-3 text-sm font-bold text-cuk-red"
            >
              {paymentError}
            </p>
          )}

          <dl className="mt-4 grid gap-3 rounded-[24px] border border-cuk-navy/10 bg-cuk-sand p-5 text-start sm:grid-cols-2">
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-cuk-navy/50">
                {labels.afterOrder.orderNumberLabel}
              </dt>
              <dd
                dir="ltr"
                className="mt-1 break-all text-sm font-black text-cuk-navy"
              >
                {order.orderNumber}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-cuk-navy/50">
                {labels.afterOrder.totalLabel}
              </dt>
              <dd className="mt-1 text-xl font-black text-cuk-navy">
                {formatMinorAmount(order.totalMinor, lang)}{" "}
                <span className="text-xs font-normal text-cuk-navy/60">
                  {order.currency}
                </span>
              </dd>
            </div>
          </dl>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            {!isConfirmed && (
              <button
                type="button"
                onClick={handleStartPayment}
                disabled={paymentStarting}
                className="inline-flex items-center justify-center rounded-full bg-cuk-orange px-6 py-3 text-sm font-bold text-white transition hover:bg-[#d96800] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {paymentStarting
                  ? labels.payment.starting
                  : paymentActionLabel}
              </button>
            )}
            <Link
              href={localizedHref(lang, "/store")}
              className={`inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-bold transition ${
                isConfirmed
                  ? "bg-cuk-orange text-white hover:bg-[#d96800]"
                  : "border border-cuk-navy/15 bg-white/50 text-cuk-navy hover:border-cuk-navy/30"
              }`}
            >
              {labels.afterOrder.continueShopping}
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section className="container pb-14 pt-8 md:pb-20 md:pt-10">
        <div className="mx-auto flex max-w-2xl flex-col items-center justify-center rounded-[32px] border border-cuk-navy/10 bg-white/35 px-6 py-12 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-cuk-sand text-cuk-navy">
            <Icon name="cart" className="h-7 w-7" />
          </span>
          <h1 className="mt-5 text-3xl font-black text-cuk-navy">
            {labels.empty.title}
          </h1>
          <p className="mt-3 text-sm leading-7 text-cuk-navy/65">
            {labels.empty.description}
          </p>
          <Link
            href={localizedHref(lang, "/store")}
            className="mt-7 inline-flex items-center justify-center rounded-full bg-cuk-navy px-6 py-3 text-sm font-bold text-white transition hover:bg-cuk-blue"
          >
            {labels.empty.cta}
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="container pb-14 pt-8 md:pb-20 md:pt-10">
      <div className="max-w-2xl">
        <h1 className="text-4xl font-black leading-[1.2] text-cuk-navy md:text-5xl">
          {labels.title}
        </h1>
        <p className="mt-4 text-sm leading-8 text-cuk-navy/65 md:text-base">
          {labels.description}
        </p>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <form
          noValidate
          onSubmit={handleSubmit}
          className="rounded-[30px] border border-cuk-navy/10 bg-white/35 p-5 md:p-7"
        >
          <section aria-labelledby={`${fieldPrefix}-customer-title`}>
            <h2
              id={`${fieldPrefix}-customer-title`}
              className="text-lg font-black text-cuk-navy"
            >
              {labels.customerSectionTitle}
            </h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor={`${fieldPrefix}-name`}
                  className="text-xs font-bold text-cuk-navy"
                >
                  {labels.fields.name.label}
                </label>
                <input
                  id={`${fieldPrefix}-name`}
                  name="name"
                  type="text"
                  autoComplete="name"
                  maxLength={160}
                  required
                  value={values.name}
                  onChange={handleChange("name")}
                  placeholder={labels.fields.name.placeholder}
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={
                    fieldErrors.name ? `${fieldPrefix}-name-error` : undefined
                  }
                  className={`mt-2 h-12 w-full rounded-2xl border bg-cuk-cream px-4 text-sm text-cuk-navy outline-none transition placeholder:text-cuk-navy/40 focus:border-cuk-orange ${
                    fieldErrors.name ? "border-cuk-red" : "border-cuk-navy/15"
                  }`}
                />
                {fieldErrors.name && (
                  <p
                    id={`${fieldPrefix}-name-error`}
                    className="mt-1.5 text-xs text-cuk-red"
                  >
                    {fieldErrors.name}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor={`${fieldPrefix}-phone`}
                  className="text-xs font-bold text-cuk-navy"
                >
                  {labels.fields.phone.label}
                </label>
                <input
                  id={`${fieldPrefix}-phone`}
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  dir="ltr"
                  maxLength={20}
                  required
                  value={values.phone}
                  onChange={handleChange("phone")}
                  placeholder={labels.fields.phone.placeholder}
                  aria-invalid={Boolean(fieldErrors.phone)}
                  aria-describedby={
                    fieldErrors.phone
                      ? `${fieldPrefix}-phone-error`
                      : undefined
                  }
                  className={`mt-2 h-12 w-full rounded-2xl border bg-cuk-cream px-4 text-start text-sm text-cuk-navy outline-none transition placeholder:text-cuk-navy/40 focus:border-cuk-orange ${
                    fieldErrors.phone ? "border-cuk-red" : "border-cuk-navy/15"
                  }`}
                />
                {fieldErrors.phone && (
                  <p
                    id={`${fieldPrefix}-phone-error`}
                    className="mt-1.5 text-xs text-cuk-red"
                  >
                    {fieldErrors.phone}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor={`${fieldPrefix}-email`}
                  className="text-xs font-bold text-cuk-navy"
                >
                  {labels.fields.email.label}
                </label>
                <input
                  id={`${fieldPrefix}-email`}
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  dir="ltr"
                  maxLength={254}
                  value={values.email}
                  onChange={handleChange("email")}
                  placeholder={labels.fields.email.placeholder}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={
                    fieldErrors.email
                      ? `${fieldPrefix}-email-error`
                      : undefined
                  }
                  className={`mt-2 h-12 w-full rounded-2xl border bg-cuk-cream px-4 text-start text-sm text-cuk-navy outline-none transition placeholder:text-cuk-navy/40 focus:border-cuk-orange ${
                    fieldErrors.email ? "border-cuk-red" : "border-cuk-navy/15"
                  }`}
                />
                {fieldErrors.email && (
                  <p
                    id={`${fieldPrefix}-email-error`}
                    className="mt-1.5 text-xs text-cuk-red"
                  >
                    {fieldErrors.email}
                  </p>
                )}
              </div>
            </div>
          </section>

          <section
            aria-labelledby={`${fieldPrefix}-address-title`}
            className="mt-7 border-t border-cuk-navy/10 pt-6"
          >
            <h2
              id={`${fieldPrefix}-address-title`}
              className="text-lg font-black text-cuk-navy"
            >
              {labels.addressSectionTitle}
            </h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={`${fieldPrefix}-governorate`}
                  className="text-xs font-bold text-cuk-navy"
                >
                  {labels.fields.governorate.label}
                </label>
                <input
                  id={`${fieldPrefix}-governorate`}
                  name="governorate"
                  type="text"
                  autoComplete="address-level1"
                  maxLength={100}
                  required
                  value={values.governorate}
                  onChange={handleChange("governorate")}
                  placeholder={labels.fields.governorate.placeholder}
                  aria-invalid={Boolean(fieldErrors.governorate)}
                  aria-describedby={
                    fieldErrors.governorate
                      ? `${fieldPrefix}-governorate-error`
                      : undefined
                  }
                  className={`mt-2 h-12 w-full rounded-2xl border bg-cuk-cream px-4 text-sm text-cuk-navy outline-none transition placeholder:text-cuk-navy/40 focus:border-cuk-orange ${
                    fieldErrors.governorate
                      ? "border-cuk-red"
                      : "border-cuk-navy/15"
                  }`}
                />
                {fieldErrors.governorate && (
                  <p
                    id={`${fieldPrefix}-governorate-error`}
                    className="mt-1.5 text-xs text-cuk-red"
                  >
                    {fieldErrors.governorate}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor={`${fieldPrefix}-city`}
                  className="text-xs font-bold text-cuk-navy"
                >
                  {labels.fields.city.label}
                </label>
                <input
                  id={`${fieldPrefix}-city`}
                  name="city"
                  type="text"
                  autoComplete="address-level2"
                  maxLength={100}
                  required
                  value={values.city}
                  onChange={handleChange("city")}
                  placeholder={labels.fields.city.placeholder}
                  aria-invalid={Boolean(fieldErrors.city)}
                  aria-describedby={
                    fieldErrors.city ? `${fieldPrefix}-city-error` : undefined
                  }
                  className={`mt-2 h-12 w-full rounded-2xl border bg-cuk-cream px-4 text-sm text-cuk-navy outline-none transition placeholder:text-cuk-navy/40 focus:border-cuk-orange ${
                    fieldErrors.city ? "border-cuk-red" : "border-cuk-navy/15"
                  }`}
                />
                {fieldErrors.city && (
                  <p
                    id={`${fieldPrefix}-city-error`}
                    className="mt-1.5 text-xs text-cuk-red"
                  >
                    {fieldErrors.city}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor={`${fieldPrefix}-address-line1`}
                  className="text-xs font-bold text-cuk-navy"
                >
                  {labels.fields.addressLine1.label}
                </label>
                <input
                  id={`${fieldPrefix}-address-line1`}
                  name="addressLine1"
                  type="text"
                  autoComplete="address-line1"
                  maxLength={255}
                  required
                  value={values.addressLine1}
                  onChange={handleChange("addressLine1")}
                  placeholder={labels.fields.addressLine1.placeholder}
                  aria-invalid={Boolean(fieldErrors.addressLine1)}
                  aria-describedby={
                    fieldErrors.addressLine1
                      ? `${fieldPrefix}-address-line1-error`
                      : undefined
                  }
                  className={`mt-2 h-12 w-full rounded-2xl border bg-cuk-cream px-4 text-sm text-cuk-navy outline-none transition placeholder:text-cuk-navy/40 focus:border-cuk-orange ${
                    fieldErrors.addressLine1
                      ? "border-cuk-red"
                      : "border-cuk-navy/15"
                  }`}
                />
                {fieldErrors.addressLine1 && (
                  <p
                    id={`${fieldPrefix}-address-line1-error`}
                    className="mt-1.5 text-xs text-cuk-red"
                  >
                    {fieldErrors.addressLine1}
                  </p>
                )}
              </div>
            </div>
          </section>

          {submitError && (
            <p
              role="alert"
              aria-live="assertive"
              className="mt-6 rounded-2xl border border-cuk-red/25 bg-cuk-red/10 px-4 py-3 text-sm font-bold text-cuk-red"
            >
              {submitError}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-6 inline-flex w-full items-center justify-center rounded-full bg-cuk-orange px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#d96800] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {isSubmitting ? labels.submitting : labels.submit}
          </button>
        </form>

        <aside className="rounded-[30px] border border-cuk-navy/10 bg-cuk-sand/70 p-5 md:p-6">
          <h2 className="text-lg font-black text-cuk-navy">
            {labels.summaryTitle}
          </h2>

          <ul className="mt-4 space-y-3">
            {items.map((item) => {
              const product = getProduct(item.id);
              const label = productLabels[item.id];

              return (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 border-b border-cuk-navy/10 pb-3 text-sm last:border-b-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-cuk-navy">{label.name}</p>
                    <p className="mt-0.5 text-xs text-cuk-navy/55">
                      {format(labels.summary.quantity, {
                        quantity: item.quantity,
                      })}
                    </p>
                  </div>
                  <p className="shrink-0 font-bold text-cuk-navy">
                    {product.price * item.quantity}{" "}
                    <span className="text-xs font-normal text-cuk-navy/60">
                      {cartLabels.currency}
                    </span>
                  </p>
                </li>
              );
            })}
          </ul>

          <div className="mt-4 flex items-center justify-between gap-4 border-t border-cuk-navy/10 pt-4">
            <span className="text-sm text-cuk-navy/65">
              {labels.summary.total}
            </span>
            <span className="text-2xl font-black text-cuk-navy">
              {totalPrice}{" "}
              <span className="text-sm font-normal text-cuk-navy/65">
                {cartLabels.currency}
              </span>
            </span>
          </div>
        </aside>
      </div>
    </section>
  );
}
