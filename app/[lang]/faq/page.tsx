import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FaqList from "@/components/help/FaqList";
import HelpCta from "@/components/help/HelpCta";
import Button from "@/components/ui/Button";
import PageHero from "@/components/ui/PageHero";
import { getDictionary } from "@/lib/i18n";
import { hasLocale, localizedHref } from "@/lib/locale";
import { buildPageMetadata } from "@/lib/metadata";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/faq">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang).pages.faq;

  return buildPageMetadata(lang, {
    title: `${dict.title} | CUK!`,
    description: dict.description,
    path: "/faq",
  });
}

export default async function FaqPage({
  params,
}: PageProps<"/[lang]/faq">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return (
    <>
      <PageHero
        lang={lang}
        dict={dict.pages.faq}
        labels={{ ...dict.common, ...dict.nav }}
      />
      <FaqList lang={lang} dict={dict.pages.faq} />
      <HelpCta
        title={dict.pages.faq.contactTitle}
        description={dict.pages.faq.contactDescription}
      >
        <Button href={localizedHref(lang, "/contact")} variant="orange">
          {dict.pages.faq.contactCta}
        </Button>
      </HelpCta>
    </>
  );
}
