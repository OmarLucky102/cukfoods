import Image from "next/image";
import Eyebrow from "@/components/ui/Eyebrow";
import Icon from "@/components/ui/Icon";
import type { Dictionary } from "@/lib/i18n";

type AboutQualityProps = {
  dict: Dictionary["pages"]["about"]["quality"];
};

export default function AboutQuality({ dict }: AboutQualityProps) {
  return (
    <section className="container pb-16 md:pb-20">
      <div className="grid items-center gap-9 rounded-[32px] bg-cuk-navy px-6 py-8 text-cuk-cream md:px-10 md:py-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-14">
        <div>
          <Eyebrow tone="orange">{dict.eyebrow}</Eyebrow>
          <h2 className="mt-3 text-3xl font-bold leading-[1.4] md:text-[42px]">
            {dict.titleLine1}
            <br />
            {dict.titleLine2}
          </h2>

          <ul className="mt-6 space-y-3">
            {dict.items.map((item) => (
              <li key={item} className="flex items-start gap-3">
                <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cuk-orange text-white">
                  <Icon name="check" className="h-3 w-3" strokeWidth={2.4} />
                </span>
                <span className="text-sm leading-7 text-white/85 md:text-[15px]">
                  {item}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative aspect-[1.05] overflow-hidden rounded-[24px] bg-cuk-sand">
          <Image
            src="/images/food/recipe-family-tray.png"
            alt={dict.imageAlt}
            fill
            sizes="(max-width: 1024px) 100vw, 40vw"
            className="object-cover"
          />
        </div>
      </div>
    </section>
  );
}
