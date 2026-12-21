import { notFound } from "next/navigation";
import SectionHeading from "@/components/ui/SectionHeading";
import Button from "@/components/ui/Button";
import { getDictionary } from "@/lib/i18n";
import { hasLocale, localizedHref } from "@/lib/locale";

export default async function RecipesPage({
  params,
}: PageProps<"/[lang]/recipes">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return (
    <section className="container section-padding">
      <SectionHeading
        eyebrow="CUK!"
        title={dict.pages.recipes.title}
        description={dict.pages.recipes.description}
      />
      <Button href={localizedHref(lang, "/")} className="mt-6">
        {dict.nav.home}
      </Button>
    </section>
  );
}
