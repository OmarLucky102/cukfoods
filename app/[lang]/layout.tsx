import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "../globals.css";
import AnnouncementBar from "@/components/layout/AnnouncementBar";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import CartDrawer from "@/components/cart/CartDrawer";
import { CartProvider } from "@/components/cart/CartProvider";
import { getDictionary } from "@/lib/i18n";
import { getDirection, hasLocale, locales } from "@/lib/locale";
import { buildPageMetadata } from "@/lib/metadata";
import { nohemi, alexandria, rakkas } from "../fonts";

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);
  const appBaseUrl = process.env.APP_BASE_URL?.trim();

  return {
    // Share previews need absolute image URLs. When unset, Next.js falls back
    // to the hosting platform's own URL.
    ...(appBaseUrl && { metadataBase: new URL(appBaseUrl) }),
    ...buildPageMetadata(lang, {
      title: dict.meta.title,
      description: dict.meta.description,
      path: "/",
    }),
  };
}

export default async function RootLayout({
  children,
  params,
}: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return (
    <html
      lang={lang}
      dir={getDirection(lang)}
      data-scroll-behavior="smooth"
      className={`${nohemi.variable} ${alexandria.variable} ${rakkas.variable}`}
    >
      <body>
        <CartProvider>
          <AnnouncementBar dict={dict.announcement} />
          <Navbar lang={lang} dict={dict.nav} />
          <main>{children}</main>
          <Footer lang={lang} dict={dict.footer} />
          <CartDrawer
            lang={lang}
            labels={dict.cart}
            productLabels={dict.products}
          />
        </CartProvider>
      </body>
    </html>
  );
}
