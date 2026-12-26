import Link from "next/link";

type ButtonProps = {
  children: React.ReactNode;
  href: string;
  variant?: "primary" | "secondary" | "orange" | "outlineLight";
  size?: "md" | "lg";
  className?: string;
};

export default function Button({
  children,
  href,
  variant = "primary",
  size = "md",
  className = "",
}: ButtonProps) {
  const variants = {
    primary: "bg-[#00175F] text-white hover:bg-[#002789]",
    secondary:
      "border border-[#002789]/35 text-[#002789] hover:border-[#002789] hover:bg-[#002789] hover:text-white",
    orange: "bg-[#F47800] text-white hover:bg-[#d96800]",
    outlineLight:
      "border border-white/35 text-white hover:border-white hover:bg-white hover:text-[#00175F]",
  };

  const sizes = {
    md: "px-6 py-3 text-sm",
    lg: "px-7 py-3.5 text-sm md:text-base",
  };

  return (
    <Link
      href={href}
      className={`inline-flex items-center justify-center rounded-full font-bold transition duration-300 ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </Link>
  );
}
