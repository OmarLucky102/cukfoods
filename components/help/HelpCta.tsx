import type { ReactNode } from "react";

type HelpCtaProps = {
  title: string;
  description: string;
  children: ReactNode;
};

export default function HelpCta({
  title,
  description,
  children,
}: HelpCtaProps) {
  return (
    <section className="container pb-20 md:pb-24">
      <div className="flex flex-col items-start justify-between gap-7 rounded-[32px] bg-cuk-navy px-6 py-10 text-white md:flex-row md:items-center md:px-12">
        <div className="max-w-xl">
          <h2 className="text-2xl font-bold leading-tight md:text-3xl">
            {title}
          </h2>
          <p className="mt-3 text-sm leading-7 text-white/75">{description}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3">{children}</div>
      </div>
    </section>
  );
}
