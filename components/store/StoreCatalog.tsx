"use client";

import { useMemo, useState } from "react";
import Icon from "@/components/ui/Icon";
import { products, type ProductCategory } from "@/data/products";
import { formatPlural } from "@/lib/format";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/locale";
import ProductCard from "./ProductCard";

type StoreFilter = "all" | ProductCategory | "spicy";
type SortOption = "default" | "priceAsc" | "priceDesc";

const filterOrder: StoreFilter[] = [
  "all",
  "pane",
  "strips",
  "wings",
  "shish",
  "spicy",
];
const sortOptions: SortOption[] = ["default", "priceAsc", "priceDesc"];

type StoreCatalogProps = {
  lang: Locale;
  labels: Dictionary["pages"]["store"];
  productLabels: Dictionary["products"];
  currency: string;
};

export default function StoreCatalog({
  lang,
  labels,
  productLabels,
  currency,
}: StoreCatalogProps) {
  const [filter, setFilter] = useState<StoreFilter>("all");
  const [sort, setSort] = useState<SortOption>("default");

  const visibleProducts = useMemo(() => {
    const filtered = products.filter((product) => {
      if (filter === "all") return true;
      if (filter === "spicy") return product.hot;
      return product.category === filter;
    });

    if (sort === "default") return filtered;

    return [...filtered].sort((a, b) =>
      sort === "priceAsc" ? a.price - b.price : b.price - a.price,
    );
  }, [filter, sort]);

  return (
    <section className="container pb-12 md:pb-16">
      <div className="border-t border-cuk-navy/10 pt-5">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label={labels.filtersLabel}
            className="flex flex-wrap gap-2"
          >
            {filterOrder.map((item) => {
              const active = filter === item;

              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(item)}
                  className={`rounded-full border px-5 py-2.5 text-xs font-bold transition ${
                    active
                      ? "border-cuk-navy bg-cuk-navy text-white"
                      : "border-cuk-navy/15 text-cuk-navy hover:border-cuk-orange hover:text-cuk-orange"
                  }`}
                >
                  {labels.filters[item]}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <span className="text-xs text-cuk-navy/60">
              {formatPlural(lang, labels.counts, visibleProducts.length)}
            </span>
            <span aria-hidden="true" className="hidden h-5 w-px bg-cuk-navy/15 sm:block" />

            <label className="flex items-center gap-2 text-xs text-cuk-navy/60">
              <span>{labels.sortLabel}</span>
              <span className="relative inline-flex">
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value as SortOption)}
                  className="appearance-none rounded-full border border-cuk-navy/15 bg-transparent py-2.5 ps-5 pe-10 text-xs font-bold text-cuk-navy outline-none transition focus:border-cuk-orange"
                >
                  {sortOptions.map((option) => (
                    <option key={option} value={option}>
                      {labels.sort[option]}
                    </option>
                  ))}
                </select>
                <Icon
                  name="chevronDown"
                  className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cuk-navy"
                />
              </span>
            </label>
          </div>
        </div>

        <p className="mt-4 flex items-start gap-2 text-xs leading-6 text-cuk-navy/60">
          <span
            aria-hidden="true"
            className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-cuk-red"
          />
          {labels.note}
        </p>
      </div>

      {visibleProducts.length > 0 ? (
        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {visibleProducts.map((product) => (
            <ProductCard
              key={product.id}
              lang={lang}
              product={product}
              label={productLabels[product.id]}
              currency={currency}
              addLabel={labels.addToCart}
            />
          ))}
        </div>
      ) : (
        <p className="mt-10 rounded-2xl border border-cuk-navy/10 bg-cuk-sand p-8 text-center text-sm text-cuk-navy/65">
          {labels.empty}
        </p>
      )}
    </section>
  );
}
