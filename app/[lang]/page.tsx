import { notFound } from "next/navigation";
import Hero from "@/components/home/Hero";
import Marquee from "@/components/home/Marquee";
import FeaturedProducts from "@/components/home/FeaturedProducts";
import Benefits from "@/components/home/Benefits";
import FoodStory from "@/components/home/FoodStory";
import WhereToBuy from "@/components/home/WhereToBuy";
import Newsletter from "@/components/home/Newsletter";
import { getDictionary } from "@/lib/i18n";
import { hasLocale } from "@/lib/locale";
import Banner from "@/components/home/Bannar";

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return (
    <>
      <Hero lang={lang} dict={dict.home.hero} />
      <Banner
        imageSrc="/images/food/home-crunch-band.png"
        locale={lang}
        dict={dict.home.banner}
      />
      <Marquee words={dict.home.marquee} />
      <FeaturedProducts
        lang={lang}
        dict={dict.home.featured}
        products={dict.products}
      />
      <Benefits dict={dict.home.benefits} />
      <FoodStory lang={lang} dict={dict.home.story} />
      <WhereToBuy lang={lang} dict={dict.home.whereToBuy} />
      <Newsletter dict={dict.home.newsletter} />
    </>
  );
}
