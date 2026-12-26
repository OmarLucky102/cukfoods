import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CheckoutForm from "@/components/checkout/CheckoutForm";
import { getDictionary } from "@/lib/i18n";
import { hasLocale } from "@/lib/locale";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/checkout">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return {
    title: `${dict.checkout.title} | CUK!`,
    description: dict.checkout.description,
  };
}

export default async function CheckoutPage({
  params,
}: PageProps<"/[lang]/checkout">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return (
    <CheckoutForm
      lang={lang}
      labels={dict.checkout}
      cartLabels={dict.cart}
      productLabels={dict.products}
    />
  );
}
