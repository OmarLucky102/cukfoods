export default function Marquee({ words }: { words: string[] }) {
  return (
    <div className="overflow-hidden bg-[#F47800] py-4 text-[#00175F]">
      <div className="flex min-w-max animate-[marquee_25s_linear_infinite] items-center gap-8">
        {[...words, ...words, ...words].map((word, index) => (
          <span key={index} className="text-lg font-black">
            {word} <span className="mx-3 text-white">✦</span>
          </span>
        ))}
      </div>
    </div>
  );
}
