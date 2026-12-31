"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import Icon from "@/components/ui/Icon";
import type { Dictionary } from "@/lib/i18n";
import { localizedHref, type Locale } from "@/lib/locale";
import LanguageSwitcher from "./LanguageSwitcher";

type NavbarProps = {
  lang: Locale;
  dict: Dictionary["nav"];
};

export default function Navbar({ lang, dict }: NavbarProps) {
  const pathname = usePathname();
  const { totalItems, openCart } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);

  const links = [
    { label: dict.home, href: "/" },
    { label: dict.store, href: "/store" },
    { label: dict.about, href: "/about" },
    { label: dict.recipes, href: "/recipes" },
    { label: dict.whereToBuy, href: "/#where-to-buy" },
  ];

  function isActive(href: string) {
    const target = localizedHref(lang, href);
    if (href === "/") return pathname === target;
    if (href.includes("#")) return false;
    return pathname === target || pathname.startsWith(`${target}/`);
  }

  return (
    <header className="sticky top-0 z-50 border-b border-cuk-navy/10 bg-cuk-cream/95 backdrop-blur">
      <nav className="container flex h-16 items-center justify-between gap-3 md:h-[94px] md:gap-4">
        <Link
          href={localizedHref(lang, "/")}
          className="shrink-0"
          aria-label="CUK!"
        >
          <Image
            src="/images/logo-cuk.png"
            alt="CUK!"
            width={190}
            height={116}
            priority
            className="h-11 w-auto md:h-14"
          />
        </Link>

        <div className="hidden items-center gap-6 lg:flex xl:gap-8">
          {links.map((link) => (
            <Link
              key={link.href}
              href={localizedHref(lang, link.href)}
              className={`relative py-2 text-sm font-bold transition hover:text-cuk-red ${isActive(link.href) ? "text-cuk-red" : "text-cuk-navy"
                }`}
            >
              {link.label}
              {isActive(link.href) && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-1.5 h-0.5 rounded-full bg-cuk-red"
                />
              )}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <LanguageSwitcher locale={lang} label={dict.changeLanguage} />

          <button
            type="button"
            onClick={openCart}
            aria-label={`${dict.cart}: ${totalItems}`}
            className="relative flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-cuk-navy/15 bg-white/30 px-3 text-xs font-bold text-cuk-navy transition hover:border-cuk-orange md:h-11 md:gap-2 md:px-4"
          >
            <Icon name="cart" className="h-4 w-4" />
            <span>{dict.cart}</span>
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-cuk-red px-1 text-[10px] font-bold text-white">
              {totalItems}
            </span>
          </button>

          <Link
            href={localizedHref(lang, "/store")}
            className="hidden h-10 shrink-0 items-center whitespace-nowrap rounded-full bg-cuk-orange px-5 text-xs font-bold text-white transition hover:bg-[#d96800] sm:inline-flex md:h-11 md:text-sm"
          >
            {dict.orderNow}
          </Link>
          <Link
            href={localizedHref(lang, "/my-orders")}
            className="hidden h-11 shrink-0 items-center whitespace-nowrap rounded-full border border-cuk-navy/15 px-5 text-sm font-bold text-cuk-navy transition hover:border-cuk-orange hover:text-cuk-orange lg:inline-flex"
          >
            {dict.myOrders}
          </Link>

          <button
            type="button"
            aria-label={mobileOpen ? dict.closeMenu : dict.menu}
            aria-expanded={mobileOpen}
            aria-controls="mobile-menu"
            onClick={() => setMobileOpen((open) => !open)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-cuk-navy/15 text-cuk-navy lg:hidden"
          >
            <Icon name={mobileOpen ? "close" : "menu"} />
          </button>
        </div>
      </nav>

      <div
        id="mobile-menu"
        inert={!mobileOpen}
        className={`grid bg-cuk-cream transition-[grid-template-rows] duration-300 ease-glide lg:hidden ${
          mobileOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="container flex flex-col border-t border-cuk-navy/10 py-4">
            {[...links, { label: dict.myOrders, href: "/my-orders" }].map((link) => (
              <Link
                key={link.href}
                href={localizedHref(lang, link.href)}
                onClick={() => setMobileOpen(false)}
                className={`border-b border-cuk-navy/5 py-3 text-sm font-bold ${isActive(link.href) ? "text-cuk-red" : "text-cuk-navy"
                  }`}
              >
                {link.label}
              </Link>
            ))}
            <Link
              href={localizedHref(lang, "/store")}
              onClick={() => setMobileOpen(false)}
              className="mt-4 inline-flex items-center justify-center rounded-full bg-cuk-orange px-5 py-3 text-sm font-bold text-white"
            >
              {dict.orderNow}
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
