import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/locale";
import SectionHeading from "@/components/ui/SectionHeading";

import Image from "next/image";

type CrunchBannerProps = {
  imageSrc: string;
  locale?: Locale;
  dict: Dictionary["home"]["banner"];
};

export default function Banner({
  imageSrc,
  locale = "ar",
  dict,
}: CrunchBannerProps) {
  const isArabic = locale === "ar";

  return (
    <section
      dir={isArabic ? "rtl" : "ltr"}
      className="relative isolate flex min-h-[23rem] items-center overflow-hidden bg-[#061D68] px-6 py-10 md:min-h-[23rem] md:px-12"
    >
      {/* Food image */}
      <div className="absolute inset-y-0 left-0 w-[70%]">
        <Image
          src={imageSrc}
          alt=""
          fill
          sizes="(max-width: 768px) 70vw, 60vw"
          className="object-cover object-center"
        />

        {/* Blue fade */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to right, transparent 0%, rgba(6,29,104,0.05) 40%, #061D68 100%)",
          }}
        />
      </div>

      {/* Content */}
      <div className="relative z-10 ml-auto max-w-[55%] text-white">
        <SectionHeading
          align="right"
          variant="inverse"
          eyebrow={dict.eyebrow}
          title={
            <>
              {dict.titleLine1}
              <br />
              {dict.titleLine2}
            </>
          }
        />
      </div>
    </section>
  );
}

