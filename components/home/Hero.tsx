import FoodFlipCard from "@/components/home/FoodFlipCard";
import Button from "@/components/ui/Button";
import { heroFoods } from "@/data/heroFoods";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";

type HeroProps = {
  lang: Locale;
  dict: Dictionary["home"]["hero"];
};

export default function Hero({ lang, dict }: HeroProps) {
  const foods = heroFoods.map((food) => ({
    ...food,
    name: dict.foods[food.id],
  }));

  return (
    <section className="container grid items-center gap-12 py-12 md:grid-cols-2 md:py-16">
      <FoodFlipCard
        foods={foods}
        priceUnit={dict.priceUnit}
        imageAlt={dict.imageAlt}
        labels={{
          nextProduct: dict.nextProduct,
          showFood: dict.showFood,
        }}
      />

      <div className="order-1 text-center md:order-1 md:text-start">
        <span className="mb-5 block text-sm font-bold font-rakkas text-[#E2121D]">
          {dict.badge}
        </span>

        <h1 className="text-5xl font-black font-rakkas! leading-[1.35] text-[#00175F] md:text-5xl lg:text-[3.6rem]">
          {dict.titleLine1}
          <br />
          <span className="text-[#E2121D]">{dict.titleLine2}</span>
        </h1>

        <p className="mx-auto mt-5 max-w-lg text-sm leading-8 text-[#00175F]/65 md:mx-0">
          {dict.description}
        </p>

        <div className="mt-7 flex flex-wrap justify-around gap-3">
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
