import Eyebrow from "@/components/ui/Eyebrow";
import type { Dictionary } from "@/lib/i18n";

type AboutFactsProps = {
  dict: Dictionary["pages"]["about"]["facts"];
};

export default function AboutFacts({ dict }: AboutFactsProps) {
  return (
    <section className="container pb-16 md:pb-20">
      <Eyebrow>{dict.eyebrow}</Eyebrow>
      <h2 className="mt-3 text-3xl font-bold text-cuk-navy md:text-[42px]">
        {dict.title}
      </h2>

      <div className="mt-10 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {dict.items.map((item, index) => (
          <article
            key={item.title}
            className="border-t-2 border-cuk-navy pt-5"
          >
            <span className="text-xs font-bold text-cuk-red">
              {String(index + 1).padStart(2, "0")}
            </span>
            <h3 className="mt-3 text-xl font-bold text-cuk-navy">
              {item.title}
            </h3>
            <p className="mt-2 text-sm leading-7 text-cuk-navy/65">
              {item.description}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
