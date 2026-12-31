import Image from "next/image";


export default function Marquee({ words }: { words: string[] }) {
  return (
    <div className="overflow-hidden bg-[#F47800] py-4 text-[#00175F]">
      <div className="marquee-track flex w-max items-center">
        {[...words, ...words, ...words, ...words].map((word, index) => (
          <span key={index} className="flex items-center pe-8 text-lg font-black">
            {word} <span className="mx-3 text-white">
              <Image src="/images/hero/PROFILE.png" alt="cuk logo" width={20} height={20} />
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
