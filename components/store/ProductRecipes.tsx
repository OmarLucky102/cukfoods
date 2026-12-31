import Button from "@/components/ui/Button";
import Eyebrow from "@/components/ui/Eyebrow";
import RecipeCard from "@/components/recipes/RecipeCard";
import type { Product } from "@/data/products";
import { getRecipeForProduct } from "@/data/recipes";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";

type ProductRecipesProps = {
  lang: Locale;
  product: Product;
  productName: string;
  dict: Dictionary["pages"]["productDetail"]["recipes"];
  recipeDict: Dictionary["pages"]["recipes"];
};

export default function ProductRecipes({
  lang,
  product,
  productName,
  dict,
  recipeDict,
}: ProductRecipesProps) {
  const recipe = getRecipeForProduct(product.id);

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

          <Button href={localizedHref(lang, "/recipes")} variant="secondary">
            {dict.allRecipes}
          </Button>
        </div>

        <div className="mt-8">
          <RecipeCard
            recipe={recipe}
            item={recipeDict.items[recipe.id]}
            productName={productName}
            dict={recipeDict}
          />
        </div>
      </div>
    </section>
  );
}
