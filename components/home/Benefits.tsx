import type { Dictionary } from "@/lib/i18n";

type BenefitsProps = {
  dict: Dictionary["home"]["benefits"];
};

export default function Benefits({ dict }: BenefitsProps) {
  return (
    <section className="container">
      <div className="rounded-[30px] bg-[#002789] px-7 py-12 text-[#FDF7E1] md:px-14 md:py-16">
        <div className="mb-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <span className="text-xs font-bold text-[#F47800]">
              — {dict.eyebrow}
            </span>
            <h2 className="mt-3 text-3xl font-black md:text-4xl">
              {dict.title}
            </h2>
          </div>
          <p className="max-w-md text-sm leading-8 text-white/70">
            {dict.description}
          </p>
        </div>

        <div className="grid gap-8 md:grid-cols-3">
          {dict.items.map((benefit) => (
            <div key={benefit.title}>
              <span className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 text-xl text-[#F47800]">
                {benefit.icon}
              </span>
              <h3 className="mb-2 font-black">{benefit.title}</h3>
              <p className="text-sm leading-7 text-white/65">
                {benefit.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
