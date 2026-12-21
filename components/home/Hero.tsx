import Image from "next/image";
import Button from "@/components/ui/Button";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";

type HeroProps = {
  lang: Locale;
  dict: Dictionary["home"]["hero"];
};

export default function Hero({ lang, dict }: HeroProps) {
  return (
    <section className="container grid items-center gap-12 py-12 md:grid-cols-2 md:py-16" >
      <div className="relative order-2 md:order-2">
        <div className="relative aspect-[1.05] overflow-hidden rounded-[32px] border-[10px] border-[#002789] bg-[#f2e8c8]">
          <Image
            src="/images/hero/hero-chicken.png"
            alt={dict.imageAlt}
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 50vw"
          />
        </div>

        <div className="absolute -bottom-4 start-4 flex items-center gap-3 rounded-2xl bg-white px-5 py-3 shadow-lg">
          <span className="text-sm font-black text-[#E2121D]">
            {dict.price}
          </span>
          <div>
            <h1 className="font-bold">{dict.productName}</h1>
            <span className="text-xs">{dict.priceUnit}</span>
          </div>
        </div>
      </div>

      <div className="order-1 text-center md:order-1 md:text-start">
        <span className="mb-5 block text-sm font-bold font-rakkas text-[#E2121D]">
          {dict.badge}
        </span>

        <h1 className={`text-5xl font-black font-rakkas! leading-[1.35] text-[#00175F] md:text-5xl lg:text-[3.6rem]`}>
          {dict.titleLine1}
          <br />
          <span className="text-[#E2121D]">{dict.titleLine2}</span>
        </h1>

        <p className="mx-auto mt-5 max-w-lg text-sm leading-8 text-[#00175F]/65 md:mx-0">
          {dict.description}
        </p>

        <div className="mt-7 flex flex-wrap justify-around gap-3 ">
          <Button href={localizedHref(lang, "/store")} variant="orange">
            {dict.primaryCta}
          </Button>
          <Button href={localizedHref(lang, "/recipes")} variant="secondary">
            {dict.secondaryCta}
          </Button>
        </div>

        <div className="mt-8 flex flex-wrap justify-center gap-5 text-xs font-bold text-[#00175F]/70 md:justify-start">
          {dict.trust.map((item) => (
            <span key={item}>{item}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
