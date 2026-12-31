import Link from "next/link";
import Icon from "@/components/ui/Icon";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";

type FaqListProps = {
  lang: Locale;
  dict: Dictionary["pages"]["faq"];
};

export default function FaqList({ lang, dict }: FaqListProps) {
  return (
    <section className="container pb-12 md:pb-16">
      <div className="grid gap-3">
        {dict.items.map((item) => (
          <details
            key={item.id}
            className="faq-item group rounded-2xl border border-cuk-navy/10 bg-cuk-sand transition open:border-cuk-orange/60 hover:border-cuk-orange"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-5 text-sm font-bold leading-7 text-cuk-navy md:px-7 md:text-base [&::-webkit-details-marker]:hidden">
              {item.question}
              <Icon
                name="chevronDown"
                className="h-5 w-5 shrink-0 text-cuk-orange transition-transform duration-300 group-open:rotate-180"
              />
            </summary>

            <div className="max-w-3xl px-5 pb-6 text-sm leading-8 text-cuk-navy/75 md:px-7">
              <p>{item.answer}</p>
              {item.id === "returns" && (
                <Link
                  href={localizedHref(lang, "/returns")}
                  className="mt-2 inline-block font-bold text-cuk-blue underline underline-offset-4 transition hover:text-cuk-red"
                >
                  {dict.returnsLink}
                </Link>
              )}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
