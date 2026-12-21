import type { ReactNode } from "react";

type SectionHeadingProps = {
  eyebrow: string;
  title: ReactNode;
  description?: string;
  align?: "right" | "center" | "start" | "end";
  variant?: "default" | "inverse";
};

const alignClasses = {
  right: "text-right",
  center: "text-center",
  start: "text-start",
  end: "text-end",
} as const;

export default function SectionHeading({
  eyebrow,
  title,
  description,
  align = "end",
  variant = "default",
}: SectionHeadingProps) {
  const isInverse = variant === "inverse";

  return (
    <div className={alignClasses[align]}>
      <span
        className={`mb-3 block text-xs text-start font-bold ${
          isInverse ? "text-[#D9A441]" : "text-[#E2121D]"
        }`}
      >
        — {eyebrow}
      </span>

      <h2
        className={`text-3xl font-black leading-tight md:text-4xl ${
          isInverse ? "text-white" : "text-[#00175F]"
        }`}
      >
        {title}
      </h2>

      {description && (
        <p
          className={`mt-4 text-sm leading-8 ${
            isInverse ? "text-white/70" : "text-[#00175F]/65"
          }`}
        >
          {description}
        </p>
      )}
    </div>
  );
}
