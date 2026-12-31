type PolicySection = {
  title: string;
  paragraphs: string[];
  items: string[];
};

export default function PolicySections({
  sections,
}: {
  sections: PolicySection[];
}) {
  return (
    <div className="container pb-20 md:pb-24">
      <div className="divide-y divide-cuk-navy/10 border-t border-cuk-navy/10">
        {sections.map((section) => (
          <section
            key={section.title}
            className="grid gap-3 py-7 md:grid-cols-[0.8fr_2fr] md:gap-10 md:py-9"
          >
            <h2 className="text-lg font-bold leading-8 text-cuk-navy md:text-xl">
              {section.title}
            </h2>

            <div className="max-w-2xl text-sm leading-8 text-cuk-navy/75 md:text-base">
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}

              {section.items.length > 0 && (
                <ul className="space-y-2">
                  {section.items.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="mt-3 h-1.5 w-1.5 shrink-0 rounded-full bg-cuk-orange md:mt-3.5"
                      />
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
