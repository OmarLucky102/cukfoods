
"use client";

import { useState, type FormEvent } from "react";

export type OrderItem = {
  name: string;
  quantity: number;
  price: number;
};

export type Order = {
  id: string;
  orderNumber: string;
  createdAt: string;
  total: number;
  paymentStatus: "paid" | "pending" | "failed" | "refunded";
  orderStatus: string;
  items: OrderItem[];
};

type MyOrdersProps = {
  lang: string;
  dict: {
    title: string;
    subtitle: string;
    phoneLabel: string;
    phonePlaceholder: string;
    search: string;
    searching: string;
    searchError: string;
    invalidPhone: string;
    empty: string;
    order: string;
    orderDate: string;
    total: string;
    items: string;
    quantity: string;
    paymentStatus: string;
    orderStatus: string;
    paymentMethod: string;
    paid: string;
    pending: string;
    failed: string;
    refunded: string;
    new: string;
    confirmed: string;
    preparing: string;
    out_for_delivery: string;
    delivered: string;
    cancelled: string;
    unknown: string;
    currency: string;
  };
};

const paymentStyles = {
  paid: "bg-[#e6efe4] text-[#496348]",
  pending: "bg-[#f8efd9] text-[#92702f]",
  failed: "bg-[#f5e5e1] text-[#a34e3f]",
  refunded: "bg-purple-100 text-purple-700",
};

function formatPrice(amount: number, lang: string, currency: string) {
  return `${amount.toLocaleString(lang === "ar" ? "ar-EG" : "en-US")} ${currency}`;
}

function formatDate(date: string, lang: string) {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(date));
}

export default function MyOrders({ lang, dict }: MyOrdersProps) {
  const isArabic = lang === "ar";
  const [phone, setPhone] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");

  const paymentLabels = {
    paid: dict.paid,
    pending: dict.pending,
    failed: dict.failed,
    refunded: dict.refunded,
  };

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const normalizedPhone = phone.replace(/\s+/g, "").trim();

    if (!normalizedPhone) {
      setError(dict.invalidPhone);
      return;
    }

    setLoading(true);
    setError("");
    setSearched(false);

    try {
      const response = await fetch("/api/orders/by-phone", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ phone: normalizedPhone }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to fetch orders");
      }

      setOrders(data.orders);
      setSearched(true);
    } catch {
      setError(dict.searchError);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      dir={isArabic ? "rtl" : "ltr"}
      className="min-h-screen text-[#292820]"
    >
      <div className="mx-auto max-w-5xl px-5 py-14 md:px-8 md:py-20">
        <header className="mb-12 text-center">
          <span className="mb-4 inline-block text-xs font-semibold tracking-[0.2em] text-[#77756d]">
            CUK! — {dict.title}
          </span>

          <h1 className="mb-4 text-4xl font-bold tracking-tight md:text-5xl">
            {dict.title}
          </h1>

          <p className="mx-auto max-w-md text-sm leading-7 text-[#77756d] md:text-base">
            {dict.subtitle}
          </p>
        </header>

        <section className="mx-auto mb-14 max-w-xl rounded-2xl border border-[#eae5d9] bg-white p-6 shadow-[0_8px_35px_rgba(50,40,20,0.04)] md:p-8">
          <form onSubmit={handleSearch}>
            <label
              htmlFor="phone"
              className="mb-3 block text-sm font-semibold"
            >
              {dict.phoneLabel}
            </label>

            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder={dict.phonePlaceholder}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-[#e8e3d8] bg-[#faf9f6] px-4 py-3.5 text-left text-sm outline-none transition placeholder:text-[#aaa69b] focus:border-[#a8794e] focus:ring-2 focus:ring-[#a8794e]/10"
                dir="ltr"
              />

              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-[#d96800] px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-[#494638] disabled:cursor-not-allowed disabled:opacity-60 hover:cursor-pointer"
              >
                {loading ? dict.searching : dict.search}
              </button>
            </div>

            {error && (
              <p role="alert" className="mt-3 text-sm text-[#b34e40]">
                {error}
              </p>
            )}
          </form>
        </section>

        {searched && (
          <section>
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold">{dict.title}</h2>
              <span className="text-sm text-[#858176]">
                {orders.length} {dict.order}
              </span>
            </div>

            {orders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#ded8cb] bg-white px-6 py-16 text-center">
                <h3 className="mb-2 text-lg font-semibold">{dict.empty}</h3>
              </div>
            ) : (
              <div className="space-y-5">
                {orders.map((order) => (
                  <article
                    key={order.id}
                    className="overflow-hidden rounded-2xl border border-[#eae5d9] bg-white"
                  >
                    <div className="flex flex-col gap-4 border-b border-[#f0ede6] p-5 sm:flex-row sm:items-center sm:justify-between md:px-7">
                      <div>
                        <p className="mb-1 text-xs text-[#858176]">
                          {dict.order}
                        </p>
                        <h3 className="text-base font-bold" dir="ltr">
                          {order.orderNumber}
                        </h3>
                        <p className="mt-2 text-xs text-[#858176]">
                          {formatDate(order.createdAt, lang)}
                        </p>
                      </div>

                      <span
                        className={`w-fit rounded-full px-3 py-1.5 text-xs font-semibold ${paymentStyles[order.paymentStatus]}`}
                      >
                        {paymentLabels[order.paymentStatus]}
                      </span>
                    </div>

                    <div className="space-y-3 p-5 md:px-7">
                      <p className="mb-4 text-xs font-semibold text-[#858176]">
                        {dict.items}
                      </p>

                      {order.items.map((item, index) => (
                        <div
                          key={`${order.id}-${index}`}
                          className="flex items-center justify-between gap-4 text-sm"
                        >
                          <span className="text-[#555349]">
                            {item.name}
                            <span className="mx-2 text-[#99958a]">
                              × {item.quantity}
                            </span>
                          </span>

                          <span className="shrink-0 font-medium" dir="ltr">
                            {formatPrice(
                              item.price * item.quantity,
                              lang,
                              dict.currency
                            )}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between border-t border-[#f0ede6] bg-[#faf9f6] px-5 py-4 md:px-7">
                      <span className="text-sm font-semibold">
                        {dict.total}
                      </span>
                      <span className="text-lg font-bold" dir="ltr">
                        {formatPrice(order.total, lang, dict.currency)}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

