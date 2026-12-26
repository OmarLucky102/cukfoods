"use client";

import Image from "next/image";
import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import { getProduct } from "@/data/products";
import { formatPlural } from "@/lib/format";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";

type CartSummaryBarProps = {
  lang: Locale;
  labels: Dictionary["cart"];
};

export default function CartSummaryBar({ lang, labels }: CartSummaryBarProps) {
  const { items, totalItems, totalPrice, openCart } = useCart();

  if (items.length === 0) return null;

  return (
    <section className="container mt-7">
      <div className="flex flex-col gap-4 rounded-[30px] bg-cuk-navy px-4 py-4 text-white sm:flex-row sm:items-center sm:justify-between sm:rounded-full sm:px-5 sm:py-3">
        <button
          type="button"
          onClick={openCart}
          className="flex items-center gap-3 text-start"
        >
          <span className="flex items-center">
            {items.slice(0, 3).map((item) => {
              const product = getProduct(item.id);

              return (
                <span
                  key={item.id}
                  aria-hidden="true"
                  className="relative -ms-2 block h-10 w-10 overflow-hidden rounded-full border-2 border-cuk-navy bg-cuk-cream first:ms-0"
                >
                  <Image
                    src={product.image}
                    alt=""
                    fill
                    sizes="40px"
                    className="object-cover"
                  />
                </span>
              );
            })}
          </span>
          <span className="text-sm font-bold">
            {formatPlural(lang, labels.counts, totalItems)}
          </span>
        </button>

        <div className="flex items-center justify-between gap-5">
          <span className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-cuk-orange">
              {totalPrice}
            </span>
            <span className="text-xs text-white/70">{labels.currency}</span>
          </span>

          <Link
            href={localizedHref(lang, "/checkout")}
            className="rounded-full bg-cuk-orange px-6 py-3 text-sm font-bold text-white transition hover:bg-[#d96800]"
          >
            {labels.checkout}
          </Link>
        </div>
      </div>
    </section>
  );
}
