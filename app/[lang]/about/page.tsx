import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AboutBanner from "@/components/about/AboutBanner";
import AboutCta from "@/components/about/AboutCta";
import AboutFacts from "@/components/about/AboutFacts";
import AboutHero from "@/components/about/AboutHero";
import AboutPrinciples from "@/components/about/AboutPrinciples";
import AboutQuality from "@/components/about/AboutQuality";
import AboutStory from "@/components/about/AboutStory";
import AboutValues from "@/components/about/AboutValues";
import { getDictionary } from "@/lib/i18n";
import { hasLocale } from "@/lib/locale";
import { buildPageMetadata } from "@/lib/metadata";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/about">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return buildPageMetadata(lang, {
    title: `${dict.pages.about.title} | CUK!`,
    description: dict.pages.about.description,
    path: "/about",
  });
}

export default async function AboutPage({
  params,
}: PageProps<"/[lang]/about">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return (
    <>
      <AboutHero lang={lang} dict={dict.pages.about} />
      <AboutValues dict={dict.pages.about} />
      <AboutStory lang={lang} dict={dict.pages.about.story} />
      <AboutFacts dict={dict.pages.about.facts} />
      <AboutQuality dict={dict.pages.about.quality} />
      <AboutPrinciples dict={dict.pages.about.principles} />
      <AboutBanner lang={lang} dict={dict.pages.about.banner} />
      <AboutCta lang={lang} dict={dict.pages.about.cta} />
    </>
  );
}
