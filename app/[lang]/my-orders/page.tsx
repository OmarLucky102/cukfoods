import type { Metadata } from "next";
import { notFound } from "next/navigation";
import MyOrders from "@/components/orders/MyOrders";
import { getDictionary } from "@/lib/i18n";
import { hasLocale } from "@/lib/locale";
import { buildPageMetadata } from "@/lib/metadata";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/my-orders">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang).myOrders;

  return buildPageMetadata(lang, {
    title: `${dict.title} | CUK!`,
    description: dict.subtitle,
    path: "/my-orders",
  });
}

export default async function MyOrdersPage({
  params,
}: PageProps<"/[lang]/my-orders">) {
  const { lang } = await params;

  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return <MyOrders lang={lang} dict={dict.myOrders} />;
}
