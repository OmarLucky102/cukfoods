import Image from "next/image";
import Button from "@/components/ui/Button";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";

type FoodStoryProps = {
  lang: Locale;
  dict: Dictionary["home"]["story"];
};

export default function FoodStory({ lang, dict }: FoodStoryProps) {
  return (
    <section className="container section-padding grid items-center gap-10 md:grid-cols-2">
      <div className="relative aspect-[1.1] overflow-hidden rounded-[28px]">
        <Image
          src="/images/food/home-table-spread.png"
          alt={dict.imageAlt}
          fill
          className="object-cover"
          sizes="(max-width: 768px) 100vw, 50vw"
        />
      </div>

      <div>
        <span className="text-xs font-bold text-[#E2121D]">
          — {dict.eyebrow}
        </span>
        <h2 className="mt-4 text-3xl font-black leading-tight text-[#00175F] md:text-4xl">
          {dict.titleLine1}
          <br />
          {dict.titleLine2}
        </h2>
        <p className="mt-5 text-sm leading-8 text-[#00175F]/65">
          {dict.description}
        </p>
        <Button href={localizedHref(lang, "/recipes")} className="mt-6">
          {dict.cta}
        </Button>
      </div>
    </section>
  );
}
