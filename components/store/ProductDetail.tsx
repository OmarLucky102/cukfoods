import Image from "next/image";
import Link from "next/link";
import Breadcrumbs from "@/components/ui/Breadcrumbs";
import ProductActions from "@/components/store/ProductActions";
import type { Product, ProductId } from "@/data/products";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";

type ProductDetailProps = {
  lang: Locale;
  product: Product;
  productLabel: Dictionary["products"][ProductId];
  dict: Dictionary["pages"]["productDetail"];
  storeDict: Dictionary["pages"]["store"];
  labels: Dictionary["common"] & Dictionary["nav"];
  currency: string;
};

export default function ProductDetail({
  lang,
  product,
  productLabel,
  dict,
  storeDict,
  labels,
  currency,
}: ProductDetailProps) {
  const categoryLabel = storeDict.filters[product.category];
  const flavourLabel = product.hot
    ? dict.details.spicy
    : dict.details.classic;
  const details = [
    { label: dict.details.category, value: categoryLabel },
    { label: dict.details.storage, value: dict.details.storageValue },
    { label: dict.details.cooking, value: dict.details.cookingValue },
    { label: dict.details.flavour, value: flavourLabel },
  ];

  return (
    <section className="container pb-12 pt-8 md:pb-16 md:pt-10">
      <Breadcrumbs
        label={labels.breadcrumbLabel}
        items={[
          { label: labels.home, href: localizedHref(lang, "/") },
          { label: labels.store, href: localizedHref(lang, "/store") },
          { label: productLabel.name },
        ]}
      />

      <div className="mt-8 flex flex-wrap  items-center gap-8 md:mt-10 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:gap-12">
        <div className="relative overflow-hidden rounded-[34px] border border-cuk-navy/10 bg-cuk-sand p-4 md:p-6 flex-1">
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -end-16 -top-16 h-48 w-48 rounded-full blur-3xl ${product.hot ? "bg-cuk-orange/20" : "bg-cuk-blue/12"
              }`}
          />

          <div className="relative overflow-hidden rounded-[26px] bg-white">
            <div className="relative aspect-square">
              <Image
                src={product.image}
                alt={productLabel.name}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
                loading="eager"
                fetchPriority="high"
              />
            </div>

            <span
              className={`absolute start-4 top-4 rounded-full px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-white shadow-sm ${product.hot ? "bg-cuk-orange" : "bg-cuk-blue"
                }`}
            >
              {product.hot ? dict.badges.spicy : dict.badges.classic}
            </span>
            <span className="absolute bottom-4 end-4 rounded-full bg-white/90 px-3.5 py-2 text-[11px] font-bold text-cuk-navy shadow-sm backdrop-blur">
              {dict.badges.frozen}
            </span>
          </div>
        </div>

        <div className="flex flex-col flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-cuk-navy px-4 py-2 text-xs font-bold text-white">
              {categoryLabel}
            </span>
            <span className="rounded-full border border-cuk-navy/15 px-4 py-2 text-xs font-bold text-cuk-navy">
              {productLabel.meta}
            </span>
          </div>

          <h1 className="mt-5 text-4xl font-black leading-[1.2] text-cuk-navy md:text-5xl lg:text-[54px]">
            {productLabel.name}
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-8 text-cuk-navy/65 md:text-base md:leading-9">
            {dict.descriptions[product.id]}
          </p>

          <div className="mt-7 flex flex-col gap-4 rounded-[28px] border border-cuk-navy/10 bg-cuk-sand/70 p-5 sm:flex-row sm:items-center sm:justify-between md:p-6">
            <div>
              <span className="block text-[11px] font-bold uppercase tracking-[0.16em] text-cuk-navy/45">
                {dict.price}
              </span>
              <p className="mt-1 flex items-baseline gap-2 text-4xl font-black text-cuk-navy">
                {product.price}
                <span className="text-sm font-bold text-cuk-navy/55">
                  {currency}
                </span>
              </p>
            </div>

            <ProductActions
              productId={product.id}
              addLabel={dict.addToCart}
              inCartLabel={dict.inCart}
            />
          </div>

          <div className="mt-7">
            <h2 className="text-sm font-bold text-cuk-navy">
              {dict.detailsTitle}
            </h2>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2">
              {details.map((detail) => (
                <div
                  key={detail.label}
                  className="rounded-2xl border border-cuk-navy/10 bg-white/35 px-4 py-3.5"
                >
                  <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-cuk-navy/45">
                    {detail.label}
                  </dt>
                  <dd className="mt-1 text-sm font-bold text-cuk-navy">
                    {detail.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <Link
            href={localizedHref(lang, "/store")}
            className="mt-7 inline-flex w-fit text-sm font-bold text-cuk-navy underline decoration-cuk-orange decoration-2 underline-offset-4 transition hover:text-cuk-orange"
          >
            {dict.backToStore}
          </Link>
        </div>
      </div>
    </section>
  );
}
