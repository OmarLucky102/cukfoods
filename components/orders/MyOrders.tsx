"use client";

import { useId, useState, type FormEvent } from "react";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/locale";

type PaymentStatus =
  | "paid"
  | "pending"
  | "cash_on_delivery"
  | "failed"
  | "refunded";

type Order = {
  orderNumber: string;
  createdAt: string;
  totalMinor: number;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: string;
  items: { name: string; quantity: number; lineTotalMinor: number }[];
};

type MyOrdersProps = {
  lang: Locale;
  dict: Dictionary["myOrders"];
};

const paymentStyles: Record<PaymentStatus, string> = {
  paid: "bg-cuk-blue/10 text-cuk-blue",
  pending: "bg-cuk-orange/15 text-cuk-navy",
  cash_on_delivery: "bg-cuk-navy/10 text-cuk-navy",
  failed: "bg-cuk-red/10 text-cuk-red",
  refunded: "bg-cuk-navy/10 text-cuk-navy",
};

const fulfillmentStatuses = [
  "new",
  "confirmed",
  "preparing",
  "out_for_delivery",
  "delivered",
  "cancelled",
] as const;

const inputClass =
  "mt-2 h-12 w-full rounded-2xl border border-cuk-navy/15 bg-cuk-cream px-4 text-start text-sm text-cuk-navy outline-none transition placeholder:text-cuk-navy/40 focus:border-cuk-orange";

function formatPrice(minor: number, lang: Locale, currency: string) {
  return `${(minor / 100).toLocaleString(lang === "ar" ? "ar-EG" : "en-US")} ${currency}`;
}

function formatDate(date: string, lang: Locale) {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", {
    dateStyle: "long",
  }).format(new Date(date));
}

export default function MyOrders({ lang, dict }: MyOrdersProps) {
  const fieldPrefix = useId();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const errorMessages: Record<string, string> = {
    INVALID_ORDER_NUMBER: dict.invalidOrderNumber,
    INVALID_PHONE: dict.invalidPhone,
    ORDER_NOT_FOUND: dict.empty,
  };

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);

    setLoading(true);
    setError("");
    setOrder(null);

    try {
      const response = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: form.get("orderNumber"),
          phone: form.get("phone"),
        }),
      });
      const data = await response.json();

      if (response.ok) {
        setOrder(data.order);
      } else {
        setError(errorMessages[data.error] ?? dict.searchError);
      }
    } catch {
      setError(dict.searchError);
    } finally {
      setLoading(false);
    }
  }

  const fulfillment = fulfillmentStatuses.find(
    (status) => status === order?.fulfillmentStatus,
  );

  return (
    <section className="container section-padding">
      <div className="mx-auto max-w-2xl">
        <header className="text-center">
          <h1 className="text-4xl font-bold leading-tight text-cuk-navy md:text-6xl">
            {dict.title}
          </h1>
          <p className="mx-auto mt-4 max-w-md text-sm leading-8 text-cuk-navy/65 md:text-base">
            {dict.subtitle}
          </p>
        </header>

        <form
          onSubmit={handleSearch}
          className="mt-9 rounded-[28px] border border-cuk-navy/10 bg-cuk-sand p-6 md:p-8"
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${fieldPrefix}-order-number`}
                className="text-xs font-bold text-cuk-navy"
              >
                {dict.orderNumberLabel}
              </label>
              <input
                id={`${fieldPrefix}-order-number`}
                name="orderNumber"
                required
                dir="ltr"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="CUK-20260101-XXXXXXXXXX"
                aria-describedby={`${fieldPrefix}-hint`}
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor={`${fieldPrefix}-phone`}
                className="text-xs font-bold text-cuk-navy"
              >
                {dict.phoneLabel}
              </label>
              <input
                id={`${fieldPrefix}-phone`}
                name="phone"
                type="tel"
                required
                dir="ltr"
                autoComplete="tel"
                placeholder={dict.phonePlaceholder}
                className={inputClass}
              />
            </div>
          </div>

          <p
            id={`${fieldPrefix}-hint`}
            className="mt-3 text-xs leading-6 text-cuk-navy/60"
          >
            {dict.orderNumberHint}
          </p>

          <button
            type="submit"
            disabled={loading}
            className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-cuk-orange px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#d96800] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {loading ? dict.searching : dict.search}
          </button>

          {error && (
            <p role="alert" className="mt-4 text-sm leading-7 text-cuk-red">
              {error}
            </p>
          )}
        </form>

        {order && (
          <article className="mt-6 overflow-hidden rounded-[28px] border border-cuk-navy/10 bg-cuk-sand text-cuk-navy">
            <div className="flex flex-col gap-4 border-b border-cuk-navy/10 p-6 sm:flex-row sm:items-center sm:justify-between md:px-8">
              <div>
                <h2 className="text-base font-bold">
                  <bdi dir="ltr">{order.orderNumber}</bdi>
                </h2>
                <p className="mt-1 text-xs leading-6 text-cuk-navy/60">
                  {formatDate(order.createdAt, lang)}
                </p>
                <p className="text-xs leading-6 text-cuk-navy/60">
                  {dict.orderStatus}: {dict[fulfillment ?? "unknown"]}
                </p>
              </div>

              <span
                className={`w-fit rounded-full px-3 py-1.5 text-xs font-bold ${paymentStyles[order.paymentStatus]}`}
              >
                {dict[order.paymentStatus]}
              </span>
            </div>

            <ul className="space-y-3 p-6 md:px-8">
              {order.items.map((item, index) => (
                <li
                  key={index}
                  className="flex items-center justify-between gap-4 text-sm"
                >
                  <span>
                    {item.name}{" "}
                    <span className="text-cuk-navy/60">× {item.quantity}</span>
                  </span>
                  <span className="shrink-0 font-bold">
                    {formatPrice(item.lineTotalMinor, lang, dict.currency)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between border-t border-cuk-navy/10 px-6 py-5 md:px-8">
              <span className="text-sm font-bold">{dict.total}</span>
              <span className="text-lg font-bold">
                {formatPrice(order.totalMinor, lang, dict.currency)}
              </span>
            </div>
          </article>
        )}
      </div>
    </section>
  );
}
