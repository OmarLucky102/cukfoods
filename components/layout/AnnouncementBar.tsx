export default function AnnouncementBar({ text }: { text: string }) {
  return (
    <div className="bg-cuk-navy px-4 py-2.5 text-center text-[10px] font-medium leading-5 tracking-wide text-white md:text-[11px]">
      {text}
    </div>
  );
}
