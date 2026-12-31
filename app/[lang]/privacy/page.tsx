import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PolicySections from "@/components/help/PolicySections";
import PageHero from "@/components/ui/PageHero";
import { getDictionary } from "@/lib/i18n";
import { hasLocale } from "@/lib/locale";
import { buildPageMetadata } from "@/lib/metadata";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/privacy">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang).pages.privacy;

  return buildPageMetadata(lang, {
    title: `${dict.title} | CUK!`,
    description: dict.description,
    path: "/privacy",
  });
}

export default async function PrivacyPage({
  params,
}: PageProps<"/[lang]/privacy">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return (
    <>
      <PageHero
        lang={lang}
        dict={dict.pages.privacy}
        labels={{ ...dict.common, ...dict.nav }}
      />
      <PolicySections sections={dict.pages.privacy.sections} />
    </>
  );
}
