"use client";

import type { Dictionary } from "@/lib/i18n";

type NewsletterProps = {
  dict: Dictionary["home"]["newsletter"];
};

export default function Newsletter({ dict }: NewsletterProps) {
  return (
    <section className="container pb-20">
      <div className="flex flex-col items-center justify-between gap-7 rounded-[28px] bg-[#E2121D] px-6 py-10 text-white md:flex-row md:px-12">
        <div>
          <h2 className="text-3xl font-black">{dict.title}</h2>
          <p className="mt-2 text-sm text-white/75">{dict.description}</p>
        </div>

        <form
          className="flex w-full max-w-md gap-2 rounded-full bg-[#FDF7E1] p-1.5"
          onSubmit={(event) => event.preventDefault()}
        >
          <input
            type="email"
            placeholder={dict.placeholder}
            aria-label={dict.placeholder}
            className="min-w-0 flex-1 bg-transparent px-4 text-sm text-[#00175F] outline-none placeholder:text-[#00175F]/45"
          />
          <button
            type="submit"
            className="rounded-full bg-[#00175F] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#002789]"
          >
            {dict.submit}
          </button>
        </form>
      </div>
    </section>
  );
}
