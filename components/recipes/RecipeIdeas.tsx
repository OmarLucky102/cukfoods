import Image from "next/image";
import { recipeIdeas } from "@/data/recipes";
import Eyebrow from "@/components/ui/Eyebrow";
import type { Dictionary } from "@/lib/i18n";

type RecipeIdeasProps = {
  dict: Dictionary["pages"]["recipes"]["ideas"];
};

export default function RecipeIdeas({ dict }: RecipeIdeasProps) {
  return (
    <section className="container pb-16 md:pb-20">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Eyebrow>{dict.eyebrow}</Eyebrow>
          <h2 className="mt-3 text-3xl font-bold text-cuk-navy md:text-[42px]">
            {dict.title}
          </h2>
        </div>
        <p className="max-w-md text-sm leading-8 text-cuk-navy/65 lg:text-end">
          {dict.description}
        </p>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-3">
        {recipeIdeas.map((idea) => {
          const item = dict.items[idea.id];

          return (
            <article
              key={idea.id}
              className="overflow-hidden rounded-[26px] border border-cuk-navy/12 bg-cuk-cream"
            >
              <div className="relative aspect-[16/11] overflow-hidden">
                <Image
                  src={idea.image}
                  alt={item.title}
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="object-cover transition duration-700 hover:scale-[1.02]"
                />
              </div>
              <div className="px-6 pb-6 pt-5">
                <h3 className="text-xl font-bold text-cuk-navy">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-7 text-cuk-navy/60">
                  {item.description}
                </p>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
