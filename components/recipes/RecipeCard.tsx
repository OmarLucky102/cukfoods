import Image from "next/image";
import Link from "next/link";
import type { RecipeId, RecipeMeta } from "@/data/recipes";
import type { Dictionary } from "@/lib/i18n";

type RecipeCardProps = {
  recipe: RecipeMeta;
  item: Dictionary["pages"]["recipes"]["items"][RecipeId];
  productName: string;
  /** Set where the card is shown away from its product page. */
  productHref?: string;
  dict: Pick<
    Dictionary["pages"]["recipes"],
    "ingredientsTitle" | "tipLabel" | "labels"
  >;
};

export default function RecipeCard({
  recipe,
  item,
  productName,
  productHref,
  dict,
}: RecipeCardProps) {
  const { ingredientsTitle, tipLabel, labels } = dict;
  const methods = [
    { label: labels.bestMethod, value: item.bestMethod },
    { label: labels.alternative, value: item.alternative },
  ];
  const notes = [
    { label: labels.serveWith, value: item.serveWith },
    ...("heat" in item ? [{ label: labels.heat, value: item.heat }] : []),
    ...("tip" in item ? [{ label: tipLabel, value: item.tip }] : []),
  ];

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
              {productName}
            </span>
            <span className="rounded-full border border-cuk-navy/15 px-4 py-2 text-xs font-bold text-cuk-navy">
              {labels.prepTime}: {item.prepTime}
            </span>
            <span className="rounded-full border border-cuk-navy/15 px-4 py-2 text-xs font-bold text-cuk-navy">
              {labels.cookTime}: {item.cookTime}
            </span>
          </div>

          <h2 className="mt-5 text-3xl font-bold leading-[1.35] text-cuk-navy md:text-[40px]">
            {item.title}
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-8 text-cuk-navy/65 md:text-[15px]">
            {item.description}
          </p>

          <dl className="mt-6 grid gap-3 sm:grid-cols-2">
            {methods.map((method) => (
              <div
                key={method.label}
                className="rounded-2xl border border-cuk-navy/10 bg-cuk-cream px-4 py-3"
              >
                <dt className="text-xs font-bold text-cuk-navy/60">
                  {method.label}
                </dt>
                <dd className="mt-1 text-sm font-bold leading-6 text-cuk-navy">
                  {method.value}
                </dd>
              </div>
            ))}
          </dl>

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
        <ol className="grid list-none gap-5 sm:grid-cols-2 lg:grid-cols-3">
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

      <div className="mt-7 flex flex-col items-start gap-5 border-t border-cuk-navy/10 pt-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-3xl space-y-2">
          {notes.map((note) => (
            <p
              key={note.label}
              className="text-xs leading-6 text-cuk-navy/70 md:text-[13px]"
            >
              <strong className="font-bold text-cuk-navy">{note.label}:</strong>{" "}
              {note.value}
            </p>
          ))}
        </div>
        {productHref && (
          <Link
            href={productHref}
            className="shrink-0 rounded-full bg-cuk-orange px-6 py-3 text-sm font-bold text-white transition hover:bg-[#d96800]"
          >
            {labels.viewProduct}
          </Link>
        )}
      </div>
    </article>
  );
}
