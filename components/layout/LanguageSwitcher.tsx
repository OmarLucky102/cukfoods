"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { locales, type Locale } from "@/lib/locale";

type LanguageSwitcherProps = {
  locale: Locale;
  label: string;
};

export default function LanguageSwitcher({
  locale,
  label,
}: LanguageSwitcherProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const nextLocale = locales.find((item) => item !== locale) ?? "ar";
  const targetLabel = nextLocale === "ar" ? "العربية" : "English";

  function handleSwitch() {
    document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; samesite=lax`;

    const segments = pathname.split("/");
    segments[1] = nextLocale;
    const nextPath = segments.join("/") || `/${nextLocale}`;

    startTransition(() => {
      router.replace(nextPath);
    });
  }

  return (
    <button
      type="button"
      onClick={handleSwitch}
      disabled={isPending}
      aria-label={label}
      title={label}
      className="flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-cuk-navy/15 px-2.5 text-xs font-bold text-cuk-navy transition hover:border-cuk-orange hover:text-cuk-orange disabled:opacity-60 md:h-11 md:px-3"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        className="h-4 w-4"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18" />
        <path d="M12 3a14 14 0 0 1 0 18" />
        <path d="M12 3a14 14 0 0 0 0 18" />
      </svg>
      {/* The label is in the other language, so it needs that language's font. */}
      <span
        lang={nextLocale}
        className={`hidden sm:inline lg:hidden xl:inline ${nextLocale === "ar" ? "font-arabic" : "font-latin"}`}
      >
        {targetLabel}
      </span>
    </button>
  );
}
