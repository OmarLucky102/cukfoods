import Button from "@/components/ui/Button";
import Eyebrow from "@/components/ui/Eyebrow";
import Icon from "@/components/ui/Icon";
import RecipeCard from "@/components/recipes/RecipeCard";
import type { Product } from "@/data/products";
import { getRecipesForCategory } from "@/data/recipes";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";

type ProductRecipesProps = {
  lang: Locale;
  product: Product;
  dict: Dictionary["pages"]["productDetail"]["recipes"];
  recipeDict: Dictionary["pages"]["recipes"];
};

export default function ProductRecipes({
  lang,
  product,
  dict,
  recipeDict,
}: ProductRecipesProps) {
  const relatedRecipes = getRecipesForCategory(product.category);
  const recipesHref = localizedHref(lang, "/recipes");

  return (
    <section className="container pb-16 md:pb-20">
      <div className="border-t border-cuk-navy/10 pt-10 md:pt-12">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Eyebrow tone="orange">{dict.eyebrow}</Eyebrow>
            <h2 className="mt-3 text-3xl font-bold text-cuk-navy md:text-[42px]">
              {dict.title}
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-8 text-cuk-navy/65">
              {dict.description}
            </p>
          </div>

          {relatedRecipes.length > 0 && (
            <Button href={recipesHref} variant="secondary">
              {dict.allRecipes}
            </Button>
          )}
        </div>

        {relatedRecipes.length > 0 ? (
          <div className="mt-8 space-y-6">
            {relatedRecipes.map((recipe) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                item={recipeDict.items[recipe.id]}
                ingredientsTitle={recipeDict.ingredientsTitle}
                tipLabel={recipeDict.tipLabel}
              />
            ))}
          </div>
        ) : (
          <div className="mt-8 flex flex-col items-start gap-5 rounded-[30px] border border-dashed border-cuk-navy/20 bg-cuk-sand/60 p-7 sm:flex-row sm:items-center md:p-9">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-cuk-orange/10 text-cuk-orange">
              <Icon name="sparkle" className="h-7 w-7" />
            </span>
            <div className="flex-1">
              <h3 className="text-xl font-bold text-cuk-navy">
                {dict.emptyTitle}
              </h3>
              <p className="mt-2 max-w-2xl text-sm leading-7 text-cuk-navy/65">
                {dict.emptyDescription}
              </p>
            </div>
            <Button href={recipesHref} variant="orange">
              {dict.emptyCta}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
