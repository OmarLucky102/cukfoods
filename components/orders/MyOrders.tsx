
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
const paymentLabels = {
  paid: "تم الدفع",
  pending: "في انتظار الدفع",
  failed: "فشل الدفع",
};

const paymentStyles = {
  paid: "bg-[#e6efe4] text-[#496348]",
  pending: "bg-[#f8efd9] text-[#92702f]",
  failed: "bg-[#f5e5e1] text-[#a34e3f]",
};

function formatPrice(amount: number) {
  return `${amount.toLocaleString("en-US")} EGP`;
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("ar-EG", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(date));
}

export default function MyOrders() {
  const [phone, setPhone] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const normalizedPhone = phone.replace(/\s+/g, "").trim();

    if (!normalizedPhone) {
      setError("من فضلك أدخل رقم الموبايل.");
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
        body: JSON.stringify({
          phone: normalizedPhone,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to fetch orders");
      }

      setOrders(data.orders);
      setSearched(true);
    } catch {
      setError("حصلت مشكلة أثناء البحث. حاول مرة تانية.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main dir="rtl" className="min-h-screen  text-[#292820]">
      <div className="mx-auto max-w-5xl px-5 py-14 md:px-8 md:py-20">

        {/* Header */}
        <header className="mb-12 text-center">
          <span className="mb-4 inline-block text-xs font-semibold tracking-[0.2em] text-[#77756d]">
            CUK! — YOUR ORDERS
          </span>

          <h1 className="mb-4 text-4xl font-bold tracking-tight md:text-5xl">
            طلباتك كلها، <span className="text-[#d96800]">في مكان واحد.</span>
          </h1>

          <p className="mx-auto max-w-md text-sm leading-7 text-[#77756d] md:text-base">
            أدخل رقم الموبايل اللي استخدمته وقت الطلب
            علشان تقدر تراجع طلباتك وتتابع حالتها.
          </p>
        </header>

        {/* Search */}
        <section className="mx-auto mb-14 max-w-xl rounded-2xl border border-[#eae5d9] bg-white p-6 shadow-[0_8px_35px_rgba(50,40,20,0.04)] md:p-8">
          <form onSubmit={handleSearch}>
            <label
              htmlFor="phone"
              className="mb-3 block text-sm font-semibold"
            >
              رقم الموبايل
            </label>

            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="01XXXXXXXXX"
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
                {loading ? "جاري البحث..." : "عرض طلباتي"}
              </button>
            </div>

            {error && (
              <p role="alert" className="mt-3 text-sm text-[#b34e40]">
                {error}
              </p>
            )}
          </form>
        </section>

        {/* Results */}
        {searched && (
          <section>
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold">طلباتك السابقة</h2>
              <span className="text-sm text-[#858176]">
                {orders.length} طلب
              </span>
            </div>

            {orders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#ded8cb] bg-white px-6 py-16 text-center">
                <h3 className="mb-2 text-lg font-semibold">
                  مفيش طلبات لحد دلوقتي
                </h3>
                <p className="text-sm text-[#858176]">
                  اتأكد من رقم الموبايل وحاول تاني.
                </p>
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
                          رقم الطلب
                        </p>
                        <h3 className="text-base font-bold" dir="ltr">
                          {order.orderNumber}
                        </h3>
                        <p className="mt-2 text-xs text-[#858176]">
                          {formatDate(order.createdAt)}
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
                        تفاصيل الطلب
                      </p>

                      {order.items.map((item, index) => (
                        <div
                          key={`${order.id}-${index}`}
                          className="flex items-center justify-between gap-4 text-sm"
                        >
                          <span className="text-[#555349]">
                            {item.name}
                            <span className="mr-2 text-[#99958a]">
                              × {item.quantity}
                            </span>
                          </span>

                          <span className="shrink-0 font-medium" dir="ltr">
                            {formatPrice(item.price * item.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between border-t border-[#f0ede6] bg-[#faf9f6] px-5 py-4 md:px-7">
                      <span className="text-sm font-semibold">
                        إجمالي الطلب
                      </span>
                      <span className="text-lg font-bold" dir="ltr">
                        {formatPrice(order.total)}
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

