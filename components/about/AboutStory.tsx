import Image from "next/image";
import Eyebrow from "@/components/ui/Eyebrow";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/locale";

type AboutStoryProps = {
  lang: Locale;
  dict: Dictionary["pages"]["about"]["story"];
};

export default function AboutStory({ lang, dict }: AboutStoryProps) {
  const logoSrc =
    lang === "ar"
      ? "/images/logo-cuk-arabic.png"
      : "/images/logo-cuk.png";

  return (
    <section className="container pb-16 md:pb-20">
      <div className="grid gap-10 lg:grid-cols-[0.95fr_1.2fr] lg:gap-16">
        <div>
          <Eyebrow>{dict.eyebrow}</Eyebrow>
          <h2 className="mt-3 text-3xl font-bold leading-[1.35] text-cuk-navy md:text-[42px]">
            {dict.titleLine1}
            <br />
            {dict.titleLine2}
          </h2>
          <Image
            src={logoSrc}
            alt=""
            width={500}
            height={345}
            className="mt-5 h-auto w-40 md:w-48"
          />
        </div>

        <div className="columns-1 gap-10 md:columns-2">
          {dict.paragraphs.map((paragraph) => (
            <p
              key={paragraph}
              className="mb-5 break-inside-avoid text-sm leading-8 text-cuk-navy/70"
            >
              {paragraph}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}
