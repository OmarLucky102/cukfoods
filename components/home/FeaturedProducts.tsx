import Image from "next/image";
import Link from "next/link";
import { products } from "@/data/products";
import SectionHeading from "@/components/ui/SectionHeading";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";

type FeaturedProductsProps = {
  lang: Locale;
  dict: Dictionary["home"]["featured"];
  products: Dictionary["products"];
};

export default function FeaturedProducts({
  lang,
  dict,
  products: productLabels,
}: FeaturedProductsProps) {
  return (
    <section className="container section-padding">
      <div className="mb-10 flex items-end justify-between gap-4">
        <SectionHeading eyebrow={dict.eyebrow} title={dict.title} />
        <Link
          href={localizedHref(lang, "/store")}
          className="text-xs font-bold underline underline-offset-4"
        >
          {dict.viewAll}
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-5">
        {products.slice(0, 4).map((product) => {
          const label = productLabels[product.id];

          return (
            <article
              key={product.id}
              className="group overflow-hidden rounded-2xl border border-[#00175F]/10 bg-white/30 transition duration-300 hover:-translate-y-1 hover:shadow-xl"
            >
              <Link href={localizedHref(lang, `/store/${product.id}`)}>
                <div className="relative aspect-square overflow-hidden bg-[#ffffff]">
                  <Image
                    src={product.image}
                    alt={label.name}
                    fill
                    className="object-contain p-3 transition duration-500 group-hover:scale-105"
                    sizes="(max-width: 768px) 50vw, 25vw"
                  />
                </div>

                <div className="p-4  bg-[#f8f0d8]">
                  <h3 className="font-black text-[#00175F]">{label.name}</h3>
                  <p className="mt-1 text-xs text-[#00175F]/50">
                    {label.meta}
                  </p>

                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-sm font-black">
                      {product.price}{" "}
                      <small className="font-normal">{dict.currency}</small>
                    </span>
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-full text-white ${product.accent === "orange"
                        ? "bg-[#F47800]"
                        : "bg-[#002789]"
                        }`}
                    >
                      +
                    </span>
                  </div>
                </div>
              </Link>
            </article>
          );
        })}
      </div>

      <p className="mt-5 text-xs text-[#00175F]/50">{dict.note}</p>
    </section>
  );
}
