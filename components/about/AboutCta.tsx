import Button from "@/components/ui/Button";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";

type AboutCtaProps = {
  lang: Locale;
  dict: Dictionary["pages"]["about"]["cta"];
};

export default function AboutCta({ lang, dict }: AboutCtaProps) {
  return (
    <section className="container pb-20 md:pb-24">
      <div className="flex flex-col items-start justify-between gap-8 rounded-[32px] bg-cuk-orange px-6 py-10 md:flex-row md:items-center md:px-12 md:py-14">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-bold leading-tight text-cuk-navy md:text-[42px]">
            {dict.title}
          </h2>
          <p className="mt-3 text-sm leading-8 text-cuk-navy/80 md:text-base">
            {dict.description}
          </p>
        </div>

        <Button
          href={localizedHref(lang, "/store")}
          variant="primary"
          size="lg"
          className="shrink-0"
        >
          {dict.button}
        </Button>
      </div>
    </section>
  );
}
