"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";
import {
  isPaymentCheckoutUrl,
  mapPaymentStartError,
  parseTrustedPaymentStatus,
  type TrustedPaymentStatus,
} from "@/lib/payment-client";

type OrderConfirmationProps = {
  lang: Locale;
  orderId: string;
  labels: Dictionary["checkout"];
};

type OrderState =
  | { kind: "loading" }
  | { kind: "invalid" }
  | { kind: "access_denied" }
  | { kind: "unavailable" }
  | { kind: "ready"; status: TrustedPaymentStatus };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

export default function OrderConfirmation({
  lang,
  orderId,
  labels,
}: OrderConfirmationProps) {
  const hasValidOrderId = UUID_PATTERN.test(orderId);
  const [state, setState] = useState<OrderState>(() =>
    hasValidOrderId ? { kind: "loading" } : { kind: "invalid" }
  );
  const [refreshTick, setRefreshTick] = useState(0);
  const [paymentStarting, setPaymentStarting] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const paymentStartingRef = useRef(false);
  const requestSequenceRef = useRef(0);

  useEffect(() => {
    if (!hasValidOrderId) {
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const requestSequence = ++requestSequenceRef.current;

    async function refreshTrustedStatus() {
      try {
        const response = await fetch(
          `/api/orders/${encodeURIComponent(orderId)}/payment-status`,
          { cache: "no-store" }
        );

        if (cancelled || requestSequence !== requestSequenceRef.current) {
          return;
        }

        let body: unknown = null;

        try {
          body = await response.json();
        } catch {
          body = null;
        }

        if (response.status === 401 || response.status === 403) {
          setState({ kind: "access_denied" });
          return;
        }

        const status = response.ok ? parseTrustedPaymentStatus(body) : null;

        if (status) {
          setState({ kind: "ready", status });

          if (status.paymentPhase === "pending") {
            timer = setTimeout(refreshTrustedStatus, 3000);
          }

          return;
        }

        setState({ kind: "unavailable" });

        if (response.status >= 500 || response.status === 404) {
          timer = setTimeout(refreshTrustedStatus, 5000);
        }
      } catch {
        if (cancelled || requestSequence !== requestSequenceRef.current) {
          return;
        }

        setState({ kind: "unavailable" });
        timer = setTimeout(refreshTrustedStatus, 5000);
      }
    }

    void refreshTrustedStatus();

    return () => {
      cancelled = true;

      if (timer !== undefined) {
        clearTimeout(timer);
      }
    };
  }, [hasValidOrderId, orderId, refreshTick]);

  async function handleStartPayment() {
    if (
      state.kind !== "ready" ||
      state.status.paymentPhase === "confirmed" ||
      paymentStartingRef.current
    ) {
      return;
    }

    paymentStartingRef.current = true;
    setPaymentStarting(true);
    setPaymentError(null);

    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(orderId)}/payments`,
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

        if (errorCode === "ORDER_ACCESS_DENIED") {
          setState({ kind: "access_denied" });
          return;
        }

        if (
          errorCode === "ORDER_NOT_PAYABLE" ||
          errorCode === "ORDER_EXPIRED" ||
          errorCode === "PAYMENT_STATE_CONFLICT" ||
          errorCode === "PAYMENT_RECONCILIATION_REQUIRED" ||
          errorCode === "PAYMENT_PROVIDER_REJECTED" ||
          errorCode === "PAYMENT_PROVIDER_UNCERTAIN"
        ) {
          setRefreshTick((current) => current + 1);
        }

        return;
      }

      const redirectUrl = isRecord(body) ? body.redirectUrl : undefined;

      if (!isPaymentCheckoutUrl(redirectUrl)) {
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

  function handleRefresh() {
    if (!hasValidOrderId) {
      return;
    }

    setPaymentError(null);
    setRefreshTick((current) => current + 1);
  }

  const continueShoppingLink = (
    <Link
      href={localizedHref(lang, "/store")}
      className="inline-flex items-center justify-center rounded-full border border-cuk-navy/15 bg-white/50 px-6 py-3 text-sm font-bold text-cuk-navy transition hover:border-cuk-navy/30"
    >
      {labels.afterOrder.continueShopping}
    </Link>
  );

  if (state.kind === "invalid") {
    return (
      <section className="container pb-14 pt-8 md:pb-20 md:pt-10">
        <div className="mx-auto max-w-2xl rounded-[32px] border border-cuk-navy/10 bg-white/45 p-6 text-center shadow-sm md:p-10">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-cuk-sand text-cuk-navy">
            <Icon name="close" className="h-7 w-7" />
          </span>
          <h1 className="mt-5 text-3xl font-black text-cuk-navy md:text-4xl">
            {labels.afterOrder.title}
          </h1>
          <p
            role="alert"
            className="mt-4 rounded-2xl border border-cuk-red/25 bg-cuk-red/10 px-4 py-3 text-sm font-bold text-cuk-red"
          >
            {labels.return.invalidLink}
          </p>
          <div className="mt-7">{continueShoppingLink}</div>
        </div>
      </section>
    );
  }

  if (state.kind === "access_denied") {
    return (
      <section className="container pb-14 pt-8 md:pb-20 md:pt-10">
        <div className="mx-auto max-w-2xl rounded-[32px] border border-cuk-navy/10 bg-white/45 p-6 text-center shadow-sm md:p-10">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-cuk-sand text-cuk-navy">
            <Icon name="shield" className="h-7 w-7" />
          </span>
          <h1 className="mt-5 text-3xl font-black text-cuk-navy md:text-4xl">
            {labels.afterOrder.title}
          </h1>
          <p
            role="alert"
            className="mt-4 rounded-2xl border border-cuk-red/25 bg-cuk-red/10 px-4 py-3 text-sm font-bold text-cuk-red"
          >
            {labels.return.accessDenied}
          </p>
          <div className="mt-7">{continueShoppingLink}</div>
        </div>
      </section>
    );
  }

  if (state.kind === "unavailable") {
    return (
      <section className="container pb-14 pt-8 md:pb-20 md:pt-10">
        <div className="mx-auto max-w-2xl rounded-[32px] border border-cuk-navy/10 bg-white/45 p-6 text-center shadow-sm md:p-10">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-cuk-sand text-cuk-navy">
            <Icon name="clock" className="h-7 w-7" />
          </span>
          <h1 className="mt-5 text-3xl font-black text-cuk-navy md:text-4xl">
            {labels.afterOrder.title}
          </h1>
          <p
            role="alert"
            className="mt-4 rounded-2xl border border-cuk-red/25 bg-cuk-red/10 px-4 py-3 text-sm font-bold text-cuk-red"
          >
            {labels.return.unavailable}
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center justify-center rounded-full bg-cuk-orange px-6 py-3 text-sm font-bold text-white transition hover:bg-[#d96800]"
            >
              {labels.return.refresh}
            </button>
            {continueShoppingLink}
          </div>
        </div>
      </section>
    );
  }

  if (state.kind === "loading") {
    return (
      <section className="container pb-14 pt-8 md:pb-20 md:pt-10">
        <div className="mx-auto max-w-2xl rounded-[32px] border border-cuk-navy/10 bg-white/45 p-6 text-center shadow-sm md:p-10">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-cuk-sand text-cuk-navy">
            <Icon name="clock" className="h-7 w-7" />
          </span>
          <h1 className="mt-5 text-3xl font-black text-cuk-navy md:text-4xl">
            {labels.afterOrder.title}
          </h1>
          <p role="status" className="mt-3 text-sm leading-7 text-cuk-navy/65">
            {labels.return.loading}
          </p>
        </div>
      </section>
    );
  }

  const status = state.status;
  const isCash =
    status.paymentMethod === "cash_on_delivery" &&
    status.orderStatus === "pending_payment";
  const paymentState = isCash
    ? labels.afterOrder.cash
    : labels.afterOrder.states[status.paymentPhase];
  const isConfirmed = status.paymentPhase === "confirmed";
  const isFailed = status.paymentPhase === "failed";
  const isPending = status.paymentPhase === "pending";
  const statusIcon = isConfirmed || isCash ? "check" : isFailed ? "close" : "clock";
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
          {isCash
            ? labels.afterOrder.cash.intro
            : labels.afterOrder.description}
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
            {isCash
              ? labels.paymentMethod.title
              : labels.afterOrder.paymentStatusLabel}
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
              {status.orderNumber}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-cuk-navy/50">
              {labels.afterOrder.totalLabel}
            </dt>
            <dd className="mt-1 text-xl font-black text-cuk-navy">
              {formatMinorAmount(status.totalMinor, lang)}{" "}
              <span className="text-xs font-normal text-cuk-navy/60">
                {status.currency}
              </span>
            </dd>
          </div>
        </dl>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          {!isConfirmed && status.paymentMethod === "online" && (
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
          {continueShoppingLink}
        </div>
      </div>
    </section>
  );
}
