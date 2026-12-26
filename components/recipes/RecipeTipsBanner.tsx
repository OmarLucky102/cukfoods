import Eyebrow from "@/components/ui/Eyebrow";
import type { Dictionary } from "@/lib/i18n";

type RecipeTipsBannerProps = {
  dict: Dictionary["pages"]["recipes"]["tips"];
};

export default function RecipeTipsBanner({ dict }: RecipeTipsBannerProps) {
  return (
    <section className="container pb-16 md:pb-20">
      <div className="rounded-[32px] bg-cuk-navy px-6 py-10 text-cuk-cream md:px-12 md:py-12">
        <Eyebrow tone="orange">{dict.eyebrow}</Eyebrow>
        <h2 className="mt-3 max-w-3xl text-3xl font-bold leading-[1.4] md:text-[42px]">
          {dict.title}
        </h2>

        <div className="mt-9 grid gap-7 md:grid-cols-3 md:gap-10">
          {dict.items.map((item) => (
            <div key={item.title}>
              <h3 className="text-xl font-bold md:text-2xl">{item.title}</h3>
              <p className="mt-2 text-sm leading-7 text-white/65">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
