import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PolicySections from "@/components/help/PolicySections";
import PageHero from "@/components/ui/PageHero";
import { getDictionary } from "@/lib/i18n";
import { hasLocale } from "@/lib/locale";
import { buildPageMetadata } from "@/lib/metadata";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/returns">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang).pages.returns;

  return buildPageMetadata(lang, {
    title: `${dict.title} | CUK!`,
    description: dict.description,
    path: "/returns",
  });
}

export default async function ReturnsPage({
  params,
}: PageProps<"/[lang]/returns">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return (
    <>
      <PageHero
        lang={lang}
        dict={dict.pages.returns}
        labels={{ ...dict.common, ...dict.nav }}
      />
      <PolicySections sections={dict.pages.returns.sections} />
    </>
  );
}
