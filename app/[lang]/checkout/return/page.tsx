import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Icon from "@/components/ui/Icon";
import PaymentReturnQuery from "@/components/checkout/PaymentReturnQuery";
import { getDictionary } from "@/lib/i18n";
import { hasLocale } from "@/lib/locale";

export async function generateMetadata({
  params,
}: PageProps<"/[lang]/checkout/return">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return {
    title: `${dict.checkout.return.title} | CUK!`,
    description: dict.checkout.return.description,
  };
}

function PaymentReturnFallback({
  labels,
}: {
  labels: ReturnType<typeof getDictionary>["checkout"];
}) {
  return (
    <section className="container pb-14 pt-8 md:pb-20 md:pt-10">
      <div className="mx-auto max-w-2xl rounded-[32px] border border-cuk-navy/10 bg-white/45 p-6 text-center shadow-sm md:p-10">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-cuk-sand text-cuk-navy">
          <Icon name="clock" className="h-7 w-7" />
        </span>
        <h1 className="mt-5 text-3xl font-black text-cuk-navy md:text-4xl">
          {labels.return.title}
        </h1>
        <p role="status" className="mt-3 text-sm leading-7 text-cuk-navy/65">
          {labels.return.loading}
        </p>
      </div>
    </section>
  );
}

export default async function PaymentReturnPage({
  params,
}: PageProps<"/[lang]/checkout/return">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = getDictionary(lang);

  return (
    <Suspense fallback={<PaymentReturnFallback labels={dict.checkout} />}>
      <PaymentReturnQuery lang={lang} labels={dict.checkout} />
    </Suspense>
  );
}
