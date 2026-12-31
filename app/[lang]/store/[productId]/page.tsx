import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CartSummaryBar from "@/components/store/CartSummaryBar";
import ProductDetail from "@/components/store/ProductDetail";
import ProductRecipes from "@/components/store/ProductRecipes";
import StoreBenefits from "@/components/store/StoreBenefits";
import { products } from "@/data/products";
import { getDictionary } from "@/lib/i18n";
import { hasLocale } from "@/lib/locale";
import { buildPageMetadata } from "@/lib/metadata";

export function generateStaticParams() {
  return products.map((product) => ({ productId: product.id }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/store/[productId]">): Promise<Metadata> {
  const { lang, productId } = await params;
  if (!hasLocale(lang)) notFound();

  const product = products.find((item) => item.id === productId);
  if (!product) notFound();

  const dict = getDictionary(lang);
  const label = dict.products[product.id];

  return buildPageMetadata(lang, {
    title: `${label.name} | CUK!`,
    description: dict.pages.productDetail.descriptions[product.id],
    path: `/store/${product.id}`,
  });
}

export default async function ProductPage({
  params,
}: PageProps<"/[lang]/store/[productId]">) {
  const { lang, productId } = await params;
  if (!hasLocale(lang)) notFound();

  const product = products.find((item) => item.id === productId);
  if (!product) notFound();

  const dict = getDictionary(lang);

  return (
    <>
      <ProductDetail
        lang={lang}
        product={product}
        productLabel={dict.products[product.id]}
        dict={dict.pages.productDetail}
        storeDict={dict.pages.store}
        labels={{ ...dict.common, ...dict.nav }}
        currency={dict.cart.currency}
      />
      <CartSummaryBar lang={lang} labels={dict.cart} />
      <ProductRecipes
        lang={lang}
        product={product}
        productName={dict.products[product.id].name}
        dict={dict.pages.productDetail.recipes}
        recipeDict={dict.pages.recipes}
      />
      <StoreBenefits dict={dict.pages.store} />
    </>
  );
}
