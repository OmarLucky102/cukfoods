"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type TransitionEvent,
} from "react";

export type FlipFood = {
  id: string;
  name: string;
  image: string;
  price: number;
};

type FoodFlipCardProps = {
  foods: FlipFood[];
  priceUnit: string;
  imageAlt: string;
  labels: {
    nextProduct: string;
    showFood: string;
  };
};

const FLIP_DURATION = 1100;
const AUTO_INTERVAL = 5500;

export default function FoodFlipCard({
  foods,
  priceUnit,
  imageAlt,
  labels,
}: FoodFlipCardProps) {
  const count = foods.length;
  const [rotation, setRotation] = useState(0);
  const [faceFoods, setFaceFoods] = useState<[number, number]>(() => [
    0,
    count > 1 ? 1 : 0,
  ]);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  const flipsRef = useRef(0);
  const activeRef = useRef(0);
  const animatingRef = useRef(false);
  const finishRef = useRef<() => void>(() => {});
  const flipTimerRef = useRef<number | null>(null);

  const flipTo = useCallback(
    (target: number) => {
      if (count < 2) return;

      const next = ((target % count) + count) % count;
      if (animatingRef.current || next === activeRef.current) return;

      animatingRef.current = true;
      activeRef.current = next;

      // The face currently facing away loads the next food while it's hidden,
      // then the card keeps rotating in the same direction to bring it in.
      const hiddenFace = flipsRef.current % 2 === 0 ? 1 : 0;
      flipsRef.current += 1;

      setFaceFoods((prev) => {
        const updated: [number, number] = [prev[0], prev[1]];
        updated[hiddenFace] = next;
        return updated;
      });
      setActive(next);
      setRotation(-180 * flipsRef.current);

      const finish = () => {
        if (!animatingRef.current) return;
        animatingRef.current = false;

        if (flipTimerRef.current !== null) {
          window.clearTimeout(flipTimerRef.current);
          flipTimerRef.current = null;
        }
      };

      finishRef.current = finish;
      flipTimerRef.current = window.setTimeout(finish, FLIP_DURATION + 200);
    },
    [count],
  );

  useEffect(() => {
    if (paused || count < 2) return;

    const timer = window.setInterval(() => {
      flipTo(activeRef.current + 1);
    }, AUTO_INTERVAL);

    return () => window.clearInterval(timer);
  }, [paused, count, active, flipTo]);

  useEffect(() => {
    return () => {
      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current);
      }
    };
  }, []);

  const showNext = () => flipTo(activeRef.current + 1);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      showNext();
    }
  };

  const handleTransitionEnd = (event: TransitionEvent<HTMLDivElement>) => {
    if (
      event.target !== event.currentTarget ||
      event.propertyName !== "transform"
    ) {
      return;
    }

    finishRef.current();
  };

  const visibleFace = Math.round(Math.abs(rotation) / 180) % 2;
  const faces = [
    { index: faceFoods[0], backFace: false },
    { index: faceFoods[1], backFace: true },
  ];

  return (
    <div
      className="relative order-2 md:order-2"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={labels.nextProduct}
        onClick={showNext}
        onKeyDown={handleKeyDown}
        className="flip-scene group relative mx-auto w-full cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-[#E2121D]"
      >
        <div
          onTransitionEnd={handleTransitionEnd}
          style={{ transform: `rotateY(${rotation}deg)` }}
          className="flip-card relative aspect-[1.05] w-full"
        >
          {faces.map(({ index, backFace }) => {
            const food = foods[index] ?? foods[0];

            return (
              <div
                key={backFace ? "back" : "front"}
                aria-hidden={visibleFace !== (backFace ? 1 : 0)}
                className={`flip-face absolute inset-0 ${
                  backFace ? "flip-face-back" : ""
                }`}
              >
                <div className="relative h-full w-full overflow-hidden rounded-[32px] border-[10px] border-[#002789] bg-white shadow-[0_24px_60px_rgba(0,23,95,0.12)]">
                  <Image
                    key={food.id}
                    src={food.image}
                    alt={`${food.name} — ${imageAlt}`}
                    fill
                    sizes="(max-width: 768px) 100vw, 50vw"
                    className="object-cover transition duration-700 group-hover:scale-[1.02]"
                    loading="eager"
                    fetchPriority={
                      !backFace && index === 0 ? "high" : undefined
                    }
                  />
                </div>

                <div className="absolute -bottom-4 start-4 flex items-center gap-3 rounded-2xl bg-white px-5 py-3 shadow-lg">
                  <span className="text-sm font-black text-[#E2121D]">
                    {food.price}
                  </span>
                  <div>
                    <p className="font-bold text-[#00175F]">{food.name}</p>
                    <span className="text-xs text-[#00175F]/60">
                      {priceUnit}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-10 flex items-center justify-center gap-2">
        {foods.map((food, index) => {
          const isActive = active === index;

          return (
            <button
              key={food.id}
              type="button"
              onClick={() => flipTo(index)}
              aria-label={labels.showFood.replace("{name}", food.name)}
              aria-pressed={isActive}
              className={`h-2.5 rounded-full transition-all duration-500 ${
                isActive
                  ? "w-7 bg-[#E2121D]"
                  : "w-2.5 bg-[#002789]/20 hover:bg-[#002789]/45"
              }`}
            />
          );
        })}
      </div>

      <p className="sr-only" aria-live="polite">
        {foods[active]?.name} — {foods[active]?.price} {priceUnit}
      </p>
    </div>
  );
}
