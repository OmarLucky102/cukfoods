"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import Icon from "@/components/ui/Icon";
import { getProduct } from "@/data/products";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";
import { useCart } from "./CartProvider";

type CartDrawerProps = {
  lang: Locale;
  labels: Dictionary["cart"];
  productLabels: Dictionary["products"];
};

export default function CartDrawer({
  lang,
  labels,
  productLabels,
}: CartDrawerProps) {
  const {
    items,
    totalPrice,
    isOpen,
    closeCart,
    setQuantity,
    removeItem,
  } = useCart();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus({ preventScroll: true });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeCart();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, closeCart]);

  return (
    <div
      inert={!isOpen}
      className={`fixed inset-0 z-[80] overflow-hidden ${
        isOpen ? "visible" : "invisible transition-[visibility] duration-400"
      }`}
    >
      <button
        type="button"
        aria-label={labels.close}
        className={`absolute inset-0 h-full w-full cursor-default bg-cuk-navy/45 transition-opacity duration-400 ${
          isOpen ? "opacity-100" : "opacity-0"
        }`}
        onClick={closeCart}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        className={`absolute inset-y-0 end-0 flex w-full max-w-md flex-col bg-cuk-cream shadow-2xl transition-transform duration-400 ease-glide ${
          isOpen ? "translate-x-0" : "translate-x-full rtl:-translate-x-full"
        }`}
      >
        <header className="flex items-center justify-between border-b border-cuk-navy/10 px-5 py-5 md:px-6">
          <h2 id="cart-title" className="text-xl font-bold text-cuk-navy">
            {labels.title}
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeCart}
            aria-label={labels.close}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-cuk-navy/15 text-cuk-navy transition hover:border-cuk-orange hover:text-cuk-orange"
          >
            <Icon name="close" />
          </button>
        </header>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-cuk-sand text-cuk-navy">
              <Icon name="cart" className="h-7 w-7" />
            </span>
            <p className="text-sm text-cuk-navy/65">{labels.empty}</p>
            <Link
              href={localizedHref(lang, "/store")}
              onClick={closeCart}
              className="rounded-full bg-cuk-navy px-6 py-3 text-sm font-bold text-white transition hover:bg-cuk-blue"
            >
              {labels.emptyCta}
            </Link>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-5 md:px-6">
              {items.map((item) => {
                const product = getProduct(item.id);
                const label = productLabels[item.id];

                return (
                  <article
                    key={item.id}
                    className="flex gap-4 rounded-2xl border border-cuk-navy/10 bg-white/35 p-3"
                  >
                    <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-cuk-sand">
                      <Image
                        src={product.image}
                        alt={label.name}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-cuk-navy">
                            {label.name}
                          </h3>
                          <p className="mt-0.5 text-xs text-cuk-navy/55">
                            {label.meta}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          aria-label={`${labels.remove}: ${label.name}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-cuk-navy/45 transition hover:bg-cuk-red/10 hover:text-cuk-red"
                        >
                          <Icon name="trash" className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-auto flex items-center justify-between gap-3 pt-3">
                        <div className="flex items-center rounded-full border border-cuk-navy/15 bg-cuk-cream">
                          <button
                            type="button"
                            onClick={() =>
                              setQuantity(item.id, item.quantity - 1)
                            }
                            aria-label={`${labels.decrease}: ${label.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-full text-cuk-navy transition hover:text-cuk-orange"
                          >
                            <Icon
                              name="minus"
                              className="h-3.5 w-3.5"
                              strokeWidth={2.2}
                            />
                          </button>
                          <span
                            aria-live="polite"
                            className="min-w-6 text-center text-xs font-bold text-cuk-navy"
                          >
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setQuantity(item.id, item.quantity + 1)
                            }
                            aria-label={`${labels.increase}: ${label.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-full text-cuk-navy transition hover:text-cuk-orange"
                          >
                            <Icon
                              name="plus"
                              className="h-3.5 w-3.5"
                              strokeWidth={2.2}
                            />
                          </button>
                        </div>

                        <span className="text-sm font-bold text-cuk-navy">
                          {product.price * item.quantity}{" "}
                          <span className="text-xs font-normal text-cuk-navy/60">
                            {labels.currency}
                          </span>
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <footer className="border-t border-cuk-navy/10 px-5 py-5 md:px-6">
              <div className="flex items-center justify-between gap-4">
                <span className="text-sm text-cuk-navy/65">
                  {labels.subtotal}
                </span>
                <span className="text-2xl font-bold text-cuk-navy">
                  {totalPrice}{" "}
                  <span className="text-sm font-normal text-cuk-navy/65">
                    {labels.currency}
                  </span>
                </span>
              </div>

              <Link
                href={localizedHref(lang, "/checkout")}
                onClick={closeCart}
                className="mt-4 flex w-full items-center justify-center rounded-full bg-cuk-orange px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#d96800]"
              >
                {labels.checkout}
              </Link>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
