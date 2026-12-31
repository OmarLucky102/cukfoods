import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Newsletter from "@/components/home/Newsletter";
import RecipeIdeas from "@/components/recipes/RecipeIdeas";
import RecipeLibrary from "@/components/recipes/RecipeLibrary";
import RecipesHero from "@/components/recipes/RecipesHero";
import RecipeTipsBanner from "@/components/recipes/RecipeTipsBanner";
import { getDictionary } from "@/lib/i18n";
import { hasLocale } from "@/lib/locale";
import { buildPageMetadata } from "@/lib/metadata";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/recipes">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return buildPageMetadata(lang, {
    title: `${dict.pages.recipes.title} | CUK!`,
    description: dict.pages.recipes.description,
    path: "/recipes",
  });
}

export default async function RecipesPage({
  params,
}: PageProps<"/[lang]/recipes">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return (
    <>
      <RecipesHero
        lang={lang}
        dict={dict.pages.recipes}
        labels={{ ...dict.common, ...dict.nav }}
      />
      <RecipeLibrary
        lang={lang}
        labels={dict.pages.recipes}
        productLabels={dict.products}
      />
      <RecipeTipsBanner dict={dict.pages.recipes.tips} />
      <RecipeIdeas dict={dict.pages.recipes.ideas} />
      <Newsletter lang={lang} dict={dict.home.newsletter} />
    </>
  );
}
