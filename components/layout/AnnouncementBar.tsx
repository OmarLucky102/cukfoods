import type { Dictionary } from "@/lib/i18n";

export default function AnnouncementBar({
  dict,
}: {
  dict: Dictionary["announcement"];
}) {
  return (
    <div className="bg-cuk-navy px-4 py-1.5 text-center text-[10px] font-medium leading-5 tracking-wide text-white md:py-2.5 md:text-[11px]">
      {dict.text}
      <span className="hidden sm:inline"> • {dict.tagline}</span>
    </div>
  );
}
