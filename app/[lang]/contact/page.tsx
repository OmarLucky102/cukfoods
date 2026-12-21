import { notFound } from "next/navigation";
import SectionHeading from "@/components/ui/SectionHeading";
import Button from "@/components/ui/Button";
import { getDictionary } from "@/lib/i18n";
import { hasLocale, localizedHref } from "@/lib/locale";

export default async function ContactPage({
  params,
}: PageProps<"/[lang]/contact">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return (
    <section className="container section-padding">
      <SectionHeading
        eyebrow="CUK!"
        title={dict.pages.contact.title}
        description={dict.pages.contact.description}
      />
      <Button href={localizedHref(lang, "/")} className="mt-6">
        {dict.nav.home}
      </Button>
    </section>
  );
}
