import { notFound } from "next/navigation";
import MyOrders from "@/components/orders/MyOrders";
import { getDictionary } from "@/lib/i18n";
import { hasLocale } from "@/lib/locale";

export default async function MyOrdersPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;

  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return <MyOrders lang={lang} dict={dict.myOrders} />;
}
