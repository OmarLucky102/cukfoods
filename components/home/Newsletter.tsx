"use client";

import { useId, useState, type FormEvent } from "react";
import type { Dictionary } from "@/lib/i18n";

type NewsletterProps = {
  dict: Dictionary["home"]["newsletter"];
};

type FormStatus = "idle" | "error" | "success";

export default function Newsletter({ dict }: NewsletterProps) {
  const inputId = useId();
  const [status, setStatus] = useState<FormStatus>("idle");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const isValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    if (!isValid) {
      setStatus("error");
      return;
    }

    setStatus("success");
    form.reset();
  }

  return (
    <section className="container pb-20">
      <div className="flex flex-col items-start justify-between gap-8 rounded-[32px] bg-cuk-red px-6 py-10 text-white md:flex-row md:items-center md:px-12 md:py-14">
        <div className="max-w-xl">
          <h2 className="text-3xl font-bold leading-tight md:text-[42px]">
            {dict.title}
          </h2>
          <p className="mt-3 text-sm leading-7 text-white/85">
            {dict.description}
          </p>
        </div>

        <div className="w-full max-w-xl">
          <form
            className="flex flex-col gap-3 sm:flex-row"
            noValidate
            onSubmit={handleSubmit}
          >
            <label htmlFor={inputId} className="sr-only">
              {dict.placeholder}
            </label>
            <input
              id={inputId}
              name="email"
              type="email"
              autoComplete="email"
              placeholder={dict.placeholder}
              aria-invalid={status === "error"}
              className="h-14 min-w-0 flex-1 rounded-full bg-cuk-cream px-6 text-sm text-cuk-navy outline-none ring-white/70 transition placeholder:text-cuk-navy/45 focus:ring-2"
            />
            <button
              type="submit"
              className="h-14 shrink-0 rounded-full bg-cuk-navy px-8 text-sm font-bold text-white transition hover:bg-cuk-blue"
            >
              {dict.submit}
            </button>
          </form>
          <p
            aria-live="polite"
            className={`mt-3 min-h-5 ps-5 text-xs ${
              status === "error" ? "text-[#FFE08A]" : "text-white/85"
            }`}
          >
            {status === "success" && dict.success}
            {status === "error" && dict.error}
          </p>
        </div>
      </div>
    </section>
  );
}
