import Breadcrumbs from "@/components/ui/Breadcrumbs";
import Eyebrow from "@/components/ui/Eyebrow";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";

type PageHeroProps = {
  lang: Locale;
  dict: { title: string; eyebrow: string; description: string };
  labels: Dictionary["common"] & Dictionary["nav"];
};

export default function PageHero({ lang, dict, labels }: PageHeroProps) {
  return (
    <section className="container pb-8 pt-8 md:pb-10 md:pt-10">
      <Breadcrumbs
        label={labels.breadcrumbLabel}
        items={[
          { label: labels.home, href: localizedHref(lang, "/") },
          { label: dict.title },
        ]}
      />

      <div className="mt-8 md:mt-10">
        <Eyebrow>{dict.eyebrow}</Eyebrow>
        <h1 className="mt-3 text-4xl font-bold leading-tight text-cuk-navy md:text-6xl">
          {dict.title}
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-8 text-cuk-navy/65 md:text-base">
          {dict.description}
        </p>
      </div>
    </section>
  );
}
