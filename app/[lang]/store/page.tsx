import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CartSummaryBar from "@/components/store/CartSummaryBar";
import StoreBenefits from "@/components/store/StoreBenefits";
import StoreCatalog from "@/components/store/StoreCatalog";
import StoreHero from "@/components/store/StoreHero";
import { getDictionary } from "@/lib/i18n";
import { hasLocale } from "@/lib/locale";
import { buildPageMetadata } from "@/lib/metadata";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/store">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return buildPageMetadata(lang, {
    title: `${dict.pages.store.title} | CUK!`,
    description: dict.pages.store.description,
    path: "/store",
  });
}

export default async function StorePage({
  params,
}: PageProps<"/[lang]/store">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return (
    <>
      <StoreHero
        lang={lang}
        dict={dict.pages.store}
        labels={{ ...dict.common, ...dict.nav }}
      />
      <StoreCatalog
        lang={lang}
        labels={dict.pages.store}
        productLabels={dict.products}
        currency={dict.cart.currency}
      />
      <CartSummaryBar lang={lang} labels={dict.cart} />
      <StoreBenefits dict={dict.pages.store} />
    </>
  );
}
