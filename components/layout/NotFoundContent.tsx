"use client";

import { useParams } from "next/navigation";
import Button from "@/components/ui/Button";
import type { Dictionary } from "@/lib/i18n";
import {
  defaultLocale,
  hasLocale,
  localizedHref,
  type Locale,
} from "@/lib/locale";

type NotFoundContentProps = {
  dicts: Record<Locale, Dictionary["pages"]["notFound"]>;
};

// not-found.tsx receives no params, so the locale is read on the client.
export default function NotFoundContent({ dicts }: NotFoundContentProps) {
  const params = useParams<{ lang?: string }>();
  const lang =
    params.lang && hasLocale(params.lang) ? params.lang : defaultLocale;
  const dict = dicts[lang];

  return (
    <section className="container section-padding flex flex-col items-center text-center">
      <p
        aria-hidden="true"
        className="text-8xl font-bold leading-none text-cuk-orange md:text-9xl"
      >
        404
      </p>
      <h1 className="mt-6 text-3xl font-bold leading-tight text-cuk-navy md:text-[42px]">
        {dict.title}
      </h1>
      <p className="mt-4 max-w-md text-sm leading-8 text-cuk-navy/65 md:text-base">
        {dict.description}
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Button href={localizedHref(lang, "/store")} variant="orange">
          {dict.store}
        </Button>
        <Button href={localizedHref(lang, "/")} variant="secondary">
          {dict.home}
        </Button>
      </div>
    </section>
  );
}
