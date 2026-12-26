import Image from "next/image";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/locale";

type AboutBannerProps = {
  lang: Locale;
  dict: Dictionary["pages"]["about"]["banner"];
};

export default function AboutBanner({ lang, dict }: AboutBannerProps) {
  const logoSrc =
    lang === "ar"
      ? "/images/logo-cuk-arabic.png"
      : "/images/logo-cuk.png";

  return (
    <section className="container pb-16 md:pb-20">
      <div className="relative h-[260px] overflow-hidden rounded-[30px] sm:h-[320px] lg:h-[380px]">
        <Image
          src="/images/food/home-table-spread.png"
          alt={dict.imageAlt}
          fill
          sizes="(max-width: 1200px) 100vw, 1200px"
          className="object-cover"
        />

        <div className="absolute bottom-5 start-5 flex w-36 items-center justify-center rounded-[22px] bg-cuk-cream p-4 shadow-lg sm:w-44 md:bottom-7 md:start-7 md:w-52">
          <Image
            src={logoSrc}
            alt={dict.logoAlt}
            width={220}
            height={150}
            className="h-auto w-full"
          />
        </div>
      </div>
    </section>
  );
}
