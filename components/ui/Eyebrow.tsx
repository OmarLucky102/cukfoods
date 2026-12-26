import type { ReactNode } from "react";

type EyebrowProps = {
  children: ReactNode;
  tone?: "red" | "orange";
  className?: string;
};

const tones = {
  red: "text-cuk-red",
  orange: "text-cuk-orange",
} as const;

export default function Eyebrow({
  children,
  tone = "red",
  className = "",
}: EyebrowProps) {
  return (
    <span
      className={`inline-flex items-center gap-2 text-xs font-bold ${tones[tone]} ${className}`}
    >
      <span aria-hidden="true" className="h-px w-5 bg-current" />
      {children}
    </span>
  );
}
