"use client";

import Image from "next/image";
import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import Icon from "@/components/ui/Icon";
import type { Product, ProductId } from "@/data/products";
import type { Dictionary } from "@/lib/i18n";
import { format } from "@/lib/format";
import { localizedHref, type Locale } from "@/lib/locale";

type ProductCardProps = {
  lang: Locale;
  product: Product;
  label: Dictionary["products"][ProductId];
  currency: string;
  addLabel: string;
};

export default function ProductCard({
  lang,
  product,
  label,
  currency,
  addLabel,
}: ProductCardProps) {
  const { items, addItem } = useCart();
  const quantity = items.find((item) => item.id === product.id)?.quantity ?? 0;
  const productHref = localizedHref(lang, `/store/${product.id}`);

  return (
    <article className="group flex flex-col rounded-[26px] border border-cuk-navy/12 bg-cuk-cream transition duration-400 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_rgba(0,23,95,0.08)]">
      <Link
        href={productHref}
        className="relative block aspect-[4/5] overflow-hidden rounded-[20px] bg-cuk-sand"
      >
        <Image
          src={product.image}
          alt={label.name}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
          className="object-cover transition duration-700 group-hover:scale-[1.02]"
        />
      </Link>

      <div className="flex flex-1 flex-col px-2 pb-3 pt-5 md:px-3">
        <h3 className="text-xl font-bold text-cuk-navy md:text-2xl">
          <Link
            href={productHref}
            className="transition hover:text-cuk-orange"
          >
            {label.name}
          </Link>
        </h3>
        <p className="mt-1.5 text-xs text-cuk-navy/55">{label.meta}</p>

        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between gap-3 border-t border-cuk-navy/10 pt-4">
            <span className="flex items-baseline gap-1.5 text-2xl font-bold text-cuk-navy">
              {product.price}
              <span className="text-xs font-normal text-cuk-navy/60">
                {currency}
              </span>
            </span>

            <button
              type="button"
              onClick={() => addItem(product.id)}
              aria-label={format(addLabel, { name: label.name })}
              className={`relative flex h-11 w-11 hover:cursor-pointer items-center justify-center rounded-full text-white transition ${product.accent === "orange"
                ? "bg-cuk-orange hover:bg-[#d96800]"
                : "bg-cuk-blue hover:bg-cuk-navy"
                }`}
            >
              <Icon name="plus" className="h-5 w-5" strokeWidth={2.2} />
              {quantity > 0 && (
                <span className="absolute -end-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-cuk-cream bg-cuk-red px-1 text-[10px] font-bold text-white">
                  {quantity}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
