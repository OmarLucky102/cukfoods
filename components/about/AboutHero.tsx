import Image from "next/image";
import Button from "@/components/ui/Button";
import Eyebrow from "@/components/ui/Eyebrow";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";

type AboutHeroProps = {
  lang: Locale;
  dict: Dictionary["pages"]["about"];
};

export default function AboutHero({ lang, dict }: AboutHeroProps) {
  return (
    <section className="container pb-16 pt-8 md:pb-20 md:pt-10">
      <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
        <div>
          <Eyebrow>{dict.eyebrow}</Eyebrow>
          <h1 className="mt-4 text-4xl font-bold leading-[1.35] text-cuk-navy sm:text-5xl lg:text-[58px]">
            {dict.heroTitleLine1}
            <br />
            {dict.heroTitleLine2}
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-8 text-cuk-navy/65 md:text-base md:leading-9">
            {dict.description}
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Button
              href={localizedHref(lang, "/store")}
              variant="orange"
              size="lg"
            >
              {dict.primaryCta}
            </Button>
            <Button
              href={localizedHref(lang, "/#where-to-buy")}
              variant="secondary"
              size="lg"
            >
              {dict.secondaryCta}
            </Button>
          </div>
        </div>

        <div className="relative rounded-[32px] border-[10px] border-cuk-blue md:border-[12px]">
          <div className="relative aspect-[1.06] overflow-hidden rounded-[21px] bg-cuk-sand">
            <Image
              src="/images/about-kitchen-breading.png"
              alt={dict.imageAlt}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 45vw"
              className="object-cover"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
