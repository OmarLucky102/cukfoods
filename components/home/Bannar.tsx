"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type TouchEvent,
  type TransitionEvent,
} from "react";
import type { Dictionary } from "@/lib/i18n";
import { format } from "@/lib/format";

type BannerProps = {
  dict: Dictionary["home"]["banner"];
};

const COVER_SRCS = [
  "/images/covers/COVER 01 WEB.png",
  "/images/covers/COVER 02 WEB.png",
  "/images/covers/COVER 03 WEB.png",
  "/images/covers/COVER 04 WEB.png",
];

const SLIDE_DURATION = 700;
const AUTO_INTERVAL = 4500;

export default function Banner({ dict }: BannerProps) {
  const count = COVER_SRCS.length;
  const slides = COVER_SRCS.map((src, index) => ({
    src,
    alt: dict.slides[index]?.alt ?? `CUK! cover ${index + 1}`,
  }));
  // Clone the last and first covers so the loop slides seamlessly both ways.
  const loopSlides = [slides[count - 1], ...slides, slides[0]];

  const [position, setPosition] = useState(1);
  const [withTransition, setWithTransition] = useState(true);
  const [paused, setPaused] = useState(false);

  const positionRef = useRef(1);
  const animatingRef = useRef(false);
  const finishRef = useRef<() => void>(() => {});
  const timerRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const active = (position - 1 + count) % count;

  const animateTo = useCallback(
    (target: number) => {
      if (animatingRef.current || target === positionRef.current) return;

      animatingRef.current = true;

      const finish = () => {
        if (!animatingRef.current) return;
        animatingRef.current = false;

        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
          timerRef.current = null;
        }

        const current = positionRef.current;

        if (current === 0) {
          setWithTransition(false);
          positionRef.current = count;
          setPosition(count);
        } else if (current === count + 1) {
          setWithTransition(false);
          positionRef.current = 1;
          setPosition(1);
        }
      };

      finishRef.current = finish;
      setWithTransition(true);
      positionRef.current = target;
      setPosition(target);
      timerRef.current = window.setTimeout(finish, SLIDE_DURATION + 200);
    },
    [count],
  );

  const goNext = useCallback(
    () => animateTo(positionRef.current + 1),
    [animateTo],
  );

  const goPrev = useCallback(
    () => animateTo(positionRef.current - 1),
    [animateTo],
  );

  const goTo = useCallback(
    (realIndex: number) => {
      const normalized = ((realIndex % count) + count) % count;
      const current = positionRef.current;

      if (normalized === (current - 1 + count) % count) return;

      const candidates = [normalized + 1];
      if (normalized === 0) candidates.push(count + 1);
      if (normalized === count - 1) candidates.push(0);

      const target = candidates.reduce((best, candidate) =>
        Math.abs(candidate - current) < Math.abs(best - current)
          ? candidate
          : best,
      );

      animateTo(target);
    },
    [animateTo, count],
  );

  useEffect(() => {
    if (paused) return;

    const timer = window.setInterval(() => {
      animateTo(positionRef.current + 1);
    }, AUTO_INTERVAL);

    return () => window.clearInterval(timer);
  }, [paused, active, animateTo]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (withTransition) return;

    const frame = requestAnimationFrame(() => setWithTransition(true));
    return () => cancelAnimationFrame(frame);
  }, [withTransition]);

  const handleTransitionEnd = (event: TransitionEvent<HTMLDivElement>) => {
    if (
      event.target !== event.currentTarget ||
      event.propertyName !== "transform"
    ) {
      return;
    }

    finishRef.current();
  };

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    touchStartXRef.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;

    if (startX === null) return;

    const endX = event.changedTouches[0]?.clientX ?? startX;
    const delta = endX - startX;

    if (Math.abs(delta) < 40) return;

    if (delta < 0) {
      goNext();
    } else {
      goPrev();
    }
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label={dict.label}
      className="relative isolate overflow-hidden bg-[#061D68]"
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
        dir="ltr"
        className="relative touch-pan-y select-none overflow-hidden"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          onTransitionEnd={handleTransitionEnd}
          style={{ transform: `translateX(-${position * 100}%)` }}
          className={`flex ${
            withTransition
              ? "transition-transform duration-700 ease-[cubic-bezier(0.22,0.8,0.26,1)]"
              : ""
          }`}
        >
          {loopSlides.map((slide, index) => {
            const realIndex = (index - 1 + count) % count;
            const isActive = realIndex === active;

            return (
              <div
                key={`${index}-${slide.src}`}
                role="group"
                aria-roledescription="slide"
                aria-label={`${realIndex + 1} / ${count}`}
                aria-hidden={!isActive}
                className="relative aspect-[1874/432] w-full shrink-0"
              >
                <Image
                  src={slide.src}
                  alt={slide.alt}
                  fill
                  sizes="100vw"
                  className="object-cover object-center"
                  loading="eager"
                  fetchPriority={
                    realIndex === 0 && index === 1 ? "high" : "low"
                  }
                />
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={goPrev}
          aria-label={dict.previous}
          className="absolute start-3 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-[#061D68] shadow-md transition hover:scale-105 hover:bg-white sm:flex md:start-6 md:h-12 md:w-12"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5"
          >
            <path d="m14.5 5-7 7 7 7" />
          </svg>
        </button>

        <button
          type="button"
          onClick={goNext}
          aria-label={dict.next}
          className="absolute end-3 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-[#061D68] shadow-md transition hover:scale-105 hover:bg-white sm:flex md:end-6 md:h-12 md:w-12"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5"
          >
            <path d="m9.5 5 7 7-7 7" />
          </svg>
        </button>

        <div className="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#001043]/55 px-2.5 py-1.5 backdrop-blur-sm md:bottom-4 md:gap-2 md:px-3 md:py-2">
          {slides.map((slide, index) => {
            const isActive = active === index;

            return (
              <button
                key={slide.src}
                type="button"
                onClick={() => goTo(index)}
                aria-label={format(dict.goTo, { index: index + 1 })}
                aria-current={isActive ? "true" : undefined}
                className={`h-1.5 rounded-full transition-all duration-300 md:h-2 ${
                  isActive
                    ? "w-5 bg-[#F47800] md:w-7"
                    : "w-1.5 bg-white/60 hover:bg-white md:w-2"
                }`}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}
