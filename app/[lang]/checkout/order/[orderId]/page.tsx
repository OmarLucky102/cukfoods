import type { Metadata } from "next";
import { notFound } from "next/navigation";
import OrderConfirmation from "@/components/checkout/OrderConfirmation";
import { getDictionary } from "@/lib/i18n";
import { hasLocale } from "@/lib/locale";

// This route is per-order with a runtime UUID param, and the shared layout's
// Navbar reads usePathname(). Allow the route to render per request instead of
// requiring an instant static shell for an unknown order id.
export const instant = false;

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/checkout/order/[orderId]">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return {
    title: `${dict.checkout.afterOrder.title} | CUK!`,
    description: dict.checkout.afterOrder.description,
  };
}

export default async function OrderPage({
  params,
}: PageProps<"/[lang]/checkout/order/[orderId]">) {
  const { lang, orderId } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return (
    <OrderConfirmation
      lang={lang}
      orderId={orderId}
      labels={dict.checkout}
    />
  );
}
