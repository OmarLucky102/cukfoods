import Link from "next/link";

type ButtonProps = {
  children: React.ReactNode;
  href: string;
  variant?: "primary" | "secondary" | "orange";
  className?: string;
};

export default function Button({
  children,
  href,
  variant = "primary",
  className = "",
}: ButtonProps) {
  const variants = {
    primary: "bg-[#00175F] text-white hover:bg-[#002789]",
    secondary: "border border-[#002789] text-[#002789] hover:bg-[#002789] hover:text-white",
    orange: "bg-[#F47800] text-white hover:bg-[#d96800]",
  };

  return (
    <Link
      href={href}
      className={`inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-bold transition duration-300 ${variants[variant]} ${className}`}
    >
      {children}
    </Link>
  );
}
