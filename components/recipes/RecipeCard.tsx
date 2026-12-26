import Image from "next/image";
import Icon from "@/components/ui/Icon";
import type { RecipeId, RecipeMeta } from "@/data/recipes";
import type { Dictionary } from "@/lib/i18n";

type RecipeCardProps = {
  recipe: RecipeMeta;
  item: Dictionary["pages"]["recipes"]["items"][RecipeId];
  ingredientsTitle: string;
  tipLabel: string;
};

export default function RecipeCard({
  recipe,
  item,
  ingredientsTitle,
  tipLabel,
}: RecipeCardProps) {
  return (
    <article className="rounded-[30px] border border-cuk-navy/12 bg-cuk-sand p-5 md:p-8">
      <div className="grid gap-7 lg:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.55fr)] lg:gap-9">
        <div className="relative min-h-[320px] overflow-hidden rounded-[22px] sm:aspect-[4/3] lg:aspect-auto lg:min-h-[500px]">
          <Image
            src={recipe.image}
            alt={item.title}
            fill
            sizes="(max-width: 1024px) 100vw, 34vw"
            className="object-cover"
          />
        </div>

        <div className="flex flex-col">
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full bg-cuk-navy px-4 py-2 text-xs font-bold text-white">
              {item.product}
            </span>
            <span className="rounded-full border border-cuk-navy/15 px-4 py-2 text-xs font-bold text-cuk-navy">
              {item.method}
            </span>
            <span className="rounded-full border border-cuk-navy/15 px-4 py-2 text-xs font-bold text-cuk-navy">
              {item.servings}
            </span>
          </div>

          <h2 className="mt-5 text-3xl font-bold leading-[1.35] text-cuk-navy md:text-[40px]">
            {item.title}
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-8 text-cuk-navy/65 md:text-[15px]">
            {item.description}
          </p>

          <div className="mt-7 h-px bg-cuk-navy/10" />

          <h3 className="mt-6 text-sm font-bold text-cuk-orange">
            {ingredientsTitle}
          </h3>
          <ul className="mt-4 columns-1 gap-x-10 sm:columns-2">
            {item.ingredients.map((ingredient) => (
              <li
                key={ingredient}
                className="mb-2.5 flex break-inside-avoid items-start gap-2.5 text-sm leading-6 text-cuk-navy/75"
              >
                <span
                  aria-hidden="true"
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-cuk-orange"
                />
                <span>{ingredient}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-8 border-t border-cuk-navy/10 pt-7">
        <ol className="grid list-none gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {item.steps.map((step, index) => (
            <li key={step}>
              <span className="block text-xs font-bold text-cuk-red">
                {String(index + 1).padStart(2, "0")}
              </span>
              <p className="mt-2 text-xs leading-6 text-cuk-navy/70 md:text-[13px]">
                {step}
              </p>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-7 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
        <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-cuk-navy/10 bg-cuk-cream px-4 py-2 text-xs font-bold text-cuk-navy">
          <Icon name="sparkle" className="h-4 w-4" />
          {item.tipBadge}
        </span>
        <p className="text-xs leading-6 text-cuk-navy/70">
          <strong className="font-bold text-cuk-navy">{tipLabel}:</strong>{" "}
          {item.tip}
        </p>
      </div>
    </article>
  );
}
