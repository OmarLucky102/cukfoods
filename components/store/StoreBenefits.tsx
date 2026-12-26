import Icon, { type IconName } from "@/components/ui/Icon";
import type { Dictionary } from "@/lib/i18n";

type StoreBenefitsProps = {
  dict: Dictionary["pages"]["store"];
};

export default function StoreBenefits({ dict }: StoreBenefitsProps) {
  return (
    <section className="container pb-20 pt-10 md:pt-14">
      <div className="grid gap-5 md:grid-cols-3">
        {dict.benefits.map((benefit) => (
          <article
            key={benefit.title}
            className="rounded-[26px] border border-cuk-navy/12 bg-cuk-sand/45 px-7 py-7"
          >
            <Icon
              name={benefit.icon as IconName}
              className="h-6 w-6 text-cuk-orange"
            />
            <h2 className="mt-4 text-lg font-bold text-cuk-navy">
              {benefit.title}
            </h2>
            <p className="mt-2 text-sm leading-7 text-cuk-navy/60">
              {benefit.description}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
