"use client";
import Image from "next/image";
import Link from "next/link";
import { localizedHref, type Locale } from "@/lib/locale";
import type { Dictionary } from "@/lib/i18n";
import LanguageSwitcher from "./LanguageSwitcher";

type NavbarProps = {
  lang: Locale;
  dict: Dictionary["nav"];
};

export default function Navbar({ lang, dict }: NavbarProps) {
  const links = [
    { label: dict.home, href: "/" },
    { label: dict.products, href: "/store" },
    { label: dict.recipes, href: "/recipes" },
    { label: dict.about, href: "/about" },
    { label: dict.contact, href: "/contact" },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-[#00175F]/10 bg-[#FDF7E1]/95 backdrop-blur">
      <nav className="container flex min-h-[76px] items-center justify-between gap-5">
        <Link
          href={localizedHref(lang, "/")}
          className="text-3xl font-black italic tracking-tighter text-[#002789]"
        >
          <Image
            src={lang === "ar" ? "/images/logo-cuk-arabic.png" : "/images/logo-cuk.png"}
            alt="Hero"
            width={55}
            height={55}
          />        </Link>

        <div className="hidden items-center gap-8 md:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={localizedHref(lang, link.href)}
              className="text-sm font-bold transition hover:text-[#E2121D]"
            >
              {link.label}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <LanguageSwitcher locale={lang} label={dict.changeLanguage} />
          <Link
            href={localizedHref(lang, "/store")}
            className="rounded-full bg-[#F47800] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#d96800]"
          >
            {dict.orderNow}
          </Link>
          <button
            type="button"
            className="rounded-full border border-[#00175F]/15 px-3 py-2 text-xs font-bold md:hidden"
            aria-label={dict.menu}
            onClick={() => {
              document.getElementById("mobile-menu")?.classList.toggle("hidden");
            }}
          >
            ☰
          </button>
        </div>
      </nav>

      <div
        id="mobile-menu"
        className="container hidden border-t border-[#00175F]/10 py-4 md:hidden"
      >
        <div className="flex flex-col gap-4">
          {links.map((link) => (
            <Link
              key={link.href}
              href={localizedHref(lang, link.href)}
              className="text-sm font-bold"
            >
              {link.label}
            </Link>
          ))}
        </div>
      </div>
    </header>
  );
}
