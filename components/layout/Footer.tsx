import Link from "next/link";
import { localizedHref, type Locale } from "@/lib/locale";
import type { Dictionary } from "@/lib/i18n";

type FooterProps = {
  lang: Locale;
  dict: Dictionary["footer"];
};

export default function Footer({ lang, dict }: FooterProps) {
  return (
    <footer className="bg-[#00175F] text-[#FDF7E1]">
      <div className="container grid gap-10 py-14 md:grid-cols-3">
        <div>
          <Link
            href={localizedHref(lang, "/")}
            className="text-4xl font-black italic"
          >
            CUK<span className="text-[#F47800]">!</span>
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-7 text-white/60">
            {dict.tagline}
          </p>
        </div>

        <div>
          <h3 className="mb-5 font-black text-[#F47800]">{dict.quickLinks}</h3>
          <div className="grid grid-cols-2 gap-4">
            {dict.links.map((link) => (
              <Link
                key={link.href}
                href={localizedHref(lang, link.href)}
                className="text-sm text-white/70 transition hover:text-white"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>

        <div>
          <h3 className="mb-5 font-black text-[#F47800]">{dict.contact}</h3>
          <p className="text-sm leading-8 text-white/70">{dict.email}</p>
          <p className="text-sm leading-8 text-white/70">{dict.follow}</p>
        </div>
      </div>

      <div className="container flex flex-col justify-between gap-3 border-t border-white/15 py-5 text-xs text-white/50 sm:flex-row">
        <span>{dict.rights}</span>
        <span>{dict.slogan}</span>
      </div>
    </footer>
  );
}
