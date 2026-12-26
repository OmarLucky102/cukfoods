import Eyebrow from "@/components/ui/Eyebrow";
import Icon, { type IconName } from "@/components/ui/Icon";
import type { Dictionary } from "@/lib/i18n";

type AboutPrinciplesProps = {
  dict: Dictionary["pages"]["about"]["principles"];
};

export default function AboutPrinciples({ dict }: AboutPrinciplesProps) {
  return (
    <section className="container pb-16 md:pb-20">
      <Eyebrow>{dict.eyebrow}</Eyebrow>
      <h2 className="mt-3 text-3xl font-bold text-cuk-navy md:text-[42px]">
        {dict.title}
      </h2>

      <div className="mt-9 grid gap-5 md:grid-cols-3">
        {dict.items.map((item) => (
          <article
            key={item.title}
            className="rounded-[26px] border border-cuk-navy/12 bg-cuk-sand/40 px-6 py-6 md:px-7 md:py-7"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-cuk-navy/12 bg-cuk-cream text-cuk-navy">
              <Icon name={item.icon as IconName} className="h-5 w-5" />
            </span>
            <h3 className="mt-6 text-2xl font-bold text-cuk-navy">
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
