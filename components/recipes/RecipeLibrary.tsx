"use client";

import { useMemo, useState } from "react";
import Icon from "@/components/ui/Icon";
import {
  recipes,
  recipeFilters,
  type RecipeFilter,
} from "@/data/recipes";
import { formatPlural } from "@/lib/format";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";
import RecipeCard from "./RecipeCard";

type RecipeLibraryProps = {
  lang: Locale;
  labels: Dictionary["pages"]["recipes"];
  productLabels: Dictionary["products"];
};

export default function RecipeLibrary({
  lang,
  labels,
  productLabels,
}: RecipeLibraryProps) {
  const [filter, setFilter] = useState<RecipeFilter>("all");

  const visibleRecipes = useMemo(
    () =>
      recipes.filter(
        (recipe) => filter === "all" || recipe.tags.includes(filter),
      ),
    [filter],
  );

  return (
    <section className="container pb-14 md:pb-16">
      <div className="border-t border-cuk-navy/10 pt-5">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label={labels.filtersLabel}
            className="flex flex-wrap gap-2"
          >
            {recipeFilters.map((item) => {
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

          <span className="text-xs text-cuk-navy/60">
            {formatPlural(lang, labels.counts, visibleRecipes.length)}
          </span>
        </div>

        <p className="mt-4 flex items-start gap-2 text-xs leading-6 text-cuk-navy/60">
          <Icon
            name="sparkle"
            className="mt-1 h-4 w-4 shrink-0 text-cuk-orange"
          />
          {labels.note}
        </p>
      </div>

      <div className="mt-7 space-y-6">
        {visibleRecipes.map((recipe) => (
          <RecipeCard
            key={recipe.id}
            recipe={recipe}
            item={labels.items[recipe.id]}
            productName={productLabels[recipe.productId].name}
            productHref={localizedHref(lang, `/store/${recipe.productId}`)}
            dict={labels}
          />
        ))}
      </div>
    </section>
  );
}
