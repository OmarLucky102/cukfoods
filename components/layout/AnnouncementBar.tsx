export default function AnnouncementBar({ text }: { text: string }) {
  return (
    <div className="bg-[#00175F] px-4 py-2 text-center text-[10px] text-white">
      {text}
    </div>
  );
}
