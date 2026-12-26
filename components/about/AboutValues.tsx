import Icon, { type IconName } from "@/components/ui/Icon";
import type { Dictionary } from "@/lib/i18n";

type AboutValuesProps = {
  dict: Dictionary["pages"]["about"];
};

export default function AboutValues({ dict }: AboutValuesProps) {
  return (
    <section className="container pb-16 md:pb-20">
      <div className="grid gap-8 rounded-[32px] bg-cuk-navy px-6 py-10 text-cuk-cream sm:grid-cols-2 md:px-10 md:py-12 lg:grid-cols-4">
        {dict.values.map((value) => (
          <div
            key={value.title}
            className="flex flex-col items-center text-center"
          >
            <Icon
              name={value.icon as IconName}
              className="h-7 w-7 text-cuk-orange"
            />
            <h2 className="mt-4 text-xl font-bold">{value.title}</h2>
            <p className="mt-2 max-w-[220px] text-xs leading-6 text-white/60">
              {value.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
