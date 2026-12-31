import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ContactDetails from "@/components/help/ContactDetails";
import HelpCta from "@/components/help/HelpCta";
import Button from "@/components/ui/Button";
import PageHero from "@/components/ui/PageHero";
import { getDictionary } from "@/lib/i18n";
import { hasLocale, localizedHref } from "@/lib/locale";
import { buildPageMetadata } from "@/lib/metadata";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/contact">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang).pages.contact;

  return buildPageMetadata(lang, {
    title: `${dict.title} | CUK!`,
    description: dict.description,
    path: "/contact",
  });
}

export default async function ContactPage({
  params,
}: PageProps<"/[lang]/contact">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return (
    <>
      <PageHero
        lang={lang}
        dict={dict.pages.contact}
        labels={{ ...dict.common, ...dict.nav }}
      />
      <ContactDetails dict={dict.pages.contact} />
      <HelpCta
        title={dict.pages.contact.helpTitle}
        description={dict.pages.contact.helpDescription}
      >
        <Button href={localizedHref(lang, "/faq")} variant="orange">
          {dict.pages.contact.helpCta}
        </Button>
        <Button href={localizedHref(lang, "/my-orders")} variant="outlineLight">
          {dict.pages.contact.orderCta}
        </Button>
      </HelpCta>
    </>
  );
}
