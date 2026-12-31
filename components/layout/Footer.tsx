
import Image from "next/image";
import Link from "next/link";

import { contact, socialLinks } from "@/data/contact";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";

type FooterProps = {
  lang: Locale;
  dict: Dictionary["footer"];
};

export default function Footer({ lang, dict }: FooterProps) {
  const linkClass =
    "text-sm text-white/70 transition hover:text-cuk-orange";

  return (
    <footer className="bg-cuk-navy text-cuk-cream">
      <div className="container grid gap-10 py-12 md:grid-cols-2 md:py-16 lg:grid-cols-[1.35fr_1fr_1fr_1fr_1fr] lg:gap-8">
        {/* Brand */}
        <div>
          <Link
            href={localizedHref(lang, "/")}
            className="inline-flex rounded-[22px] bg-cuk-cream px-5 py-3"
            aria-label="CUK!"
          >
            <Image
              src="/images/logo-cuk.png"
              alt="CUK!"
              width={220}
              height={122}
              className="h-auto w-40 md:w-44"
            />
          </Link>

          <p className="mt-5 max-w-xs text-sm leading-7 text-white/60">
            {dict.tagline}
          </p>
        </div>

        {/* Shop */}
        <div>
          <h3 className="mb-5 text-sm font-bold text-cuk-orange">
            {dict.shopTitle}
          </h3>

          <ul className="space-y-3">
            {dict.shopLinks.map((link) => (
              <li key={link.label}>
                <Link
                  href={localizedHref(lang, link.href)}
                  className={linkClass}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* Company */}
        <div>
          <h3 className="mb-5 text-sm font-bold text-cuk-orange">
            {dict.companyTitle}
          </h3>

          <ul className="space-y-3">
            {dict.companyLinks.map((link) => (
              <li key={link.label}>
                <Link
                  href={localizedHref(lang, link.href)}
                  className={linkClass}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* Contact */}
        <div>
          <h3 className="mb-5 text-sm font-bold text-cuk-orange">
            {dict.contactTitle}
          </h3>

          <ul className="space-y-3 text-sm text-white/70">
            <li>
              <a
                href={contact.phone.href}
                className="transition hover:text-cuk-orange"
                dir="ltr"
              >
                {contact.phone.label}
              </a>
            </li>

            <li>
              <a
                href={contact.email.href}
                className="transition hover:text-cuk-orange"
                dir="ltr"
              >
                {contact.email.label}
              </a>
            </li>

            <li>{dict.country}</li>
          </ul>
        </div>

        {/* Social */}
        <div>
          <h3 className="mb-5 text-sm font-bold text-cuk-orange">
            {dict.socialTitle}
          </h3>

          <div className="flex flex-wrap items-center gap-3">
            {socialLinks.map(({ label, href, icon: Icon }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                title={label}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/70 transition-all duration-300 hover:-translate-y-0.5 hover:border-cuk-orange hover:bg-cuk-orange hover:text-cuk-navy"
              >
                <Icon size={18} />
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-white/10">
        <div className="container flex flex-col gap-5 py-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {dict.payments.map((payment) => (
              <span
                key={payment}
                className="rounded-md border border-white/15 px-2.5 py-1.5 text-[10px] font-bold tracking-wide text-white/60"
              >
                {payment}
              </span>
            ))}
          </div>

          <nav
            aria-label={dict.policiesLabel}
            className="flex flex-wrap gap-x-5 gap-y-2"
          >
            {dict.policyLinks.map((link) => (
              <Link
                key={link.href}
                href={localizedHref(lang, link.href)}
                className="text-xs text-white/70 transition hover:text-cuk-orange"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <p className="text-xs text-white/55">{dict.rights}</p>
        </div>
      </div>
    </footer>
  );
}

