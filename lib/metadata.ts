import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";

type PageMetadata = {
  title: string;
  description: string;
  path: string;
};

/** Title, description and share-preview tags for one localized page. */
export function buildPageMetadata(
  lang: Locale,
  { title, description, path }: PageMetadata,
): Metadata {
  const image = {
    url: "/images/og-cover.jpg",
    width: 1200,
    height: 630,
    alt: getDictionary(lang).meta.title,
  };

  return {
    title,
    description,
    openGraph: {
      type: "website",
      siteName: "CUK!",
      locale: lang === "ar" ? "ar_EG" : "en_US",
      url: localizedHref(lang, path),
      title,
      description,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
