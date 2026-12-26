import Link from "next/link";
import SectionHeading from "@/components/ui/SectionHeading";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";

type WhereToBuyProps = {
  lang: Locale;
  dict: Dictionary["home"]["whereToBuy"];
};

export default function WhereToBuy({ lang, dict }: WhereToBuyProps) {
  const hrefs = ["/contact", "/contact"];

  return (
    <section id="where-to-buy" className="container scroll-mt-28 pb-20">
      <div className="rounded-[28px] border border-[#00175F]/10 bg-[#f8f0d8] px-6 py-10 md:px-12 md:py-14">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <SectionHeading
              eyebrow={dict.eyebrow}
              title={dict.title}
              description={dict.description}
            />
          </div>

          <Link
            href={localizedHref(lang, "/store")}
            className="shrink-0 rounded-full bg-[#002789] px-6 py-3 text-center text-sm font-bold text-white transition hover:bg-[#00175F]"
          >
            {dict.cta}
          </Link>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {dict.retailers.map((retailer, index) => (
            <Link
              key={retailer.name}
              href={localizedHref(lang, hrefs[index] ?? "/contact")}
              className="flex items-center justify-between rounded-2xl border border-[#00175F]/10 bg-[#FDF7E1] p-5 transition hover:border-[#F47800]"
            >
              <div>
                <h3 className="font-black">{retailer.name}</h3>
                <p className="mt-1 text-xs text-[#00175F]/50">
                  {retailer.label}
                </p>
              </div>
              <span className="text-xl text-[#F47800]">
                {index === 0 ? "⌂" : "▦"}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
