import type { ReactNode } from "react";

export type IconName =
  | "cart"
  | "plus"
  | "minus"
  | "close"
  | "trash"
  | "check"
  | "shield"
  | "clock"
  | "leaf"
  | "heart"
  | "search"
  | "star"
  | "sparkle"
  | "sliders"
  | "menu"
  | "phone"
  | "mail"
  | "chevronDown";

type IconProps = {
  name: IconName;
  className?: string;
  strokeWidth?: number;
};

function getIcon(name: IconName): ReactNode {
  switch (name) {
    case "cart":
      return (
        <>
          <path d="M5 8h14l1.2 11.2a1 1 0 0 1-1 1.1H4.8a1 1 0 0 1-1-1.1L5 8Z" />
          <path d="M9 9V6.5a3 3 0 0 1 6 0V9" />
        </>
      );
    case "plus":
      return (
        <>
          <path d="M12 5v14" />
          <path d="M5 12h14" />
        </>
      );
    case "minus":
      return <path d="M5 12h14" />;
    case "menu":
      return (
        <>
          <path d="M4 7h16" />
          <path d="M4 12h16" />
          <path d="M4 17h16" />
        </>
      );
    case "close":
      return (
        <>
          <path d="M6 6l12 12" />
          <path d="M18 6 6 18" />
        </>
      );
    case "trash":
      return (
        <>
          <path d="M4 7h16" />
          <path d="M9 7V4h6v3" />
          <path d="M6 7l1 13h10l1-13" />
          <path d="M10 11v5" />
          <path d="M14 11v5" />
        </>
      );
    case "check":
      return <path d="m5 12.5 4.2 4.2L19 7" />;
    case "shield":
      return (
        <>
          <path d="M12 3 5 6v5.5c0 4.3 2.9 7.8 7 9.5 4.1-1.7 7-5.2 7-9.5V6l-7-3Z" />
          <path d="m9 12 2.2 2.2L15.5 10" />
        </>
      );
    case "clock":
      return (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 1.8" />
        </>
      );
    case "leaf":
      return (
        <>
          <path d="M20 4C11 4 5 8.2 5 14.5c0 2 .7 3.6 1.8 5 1.3-4.7 4.3-7.7 8.7-9.2-3.8 2-6.4 5-7.5 9.2 4.4 1 12 .4 12-15.5Z" />
        </>
      );
    case "heart":
      return (
        <path d="M12 20s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20Z" />
      );
    case "search":
      return (
        <>
          <circle cx="11" cy="11" r="6.2" />
          <path d="m20 20-4.3-4.3" />
        </>
      );
    case "star":
      return (
        <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />
      );
    case "sparkle":
      return (
        <path d="M12 2.5 14.2 10 21.5 12l-7.3 2L12 21.5 9.8 14 2.5 12 9.8 10 12 2.5Z" />
      );
    case "sliders":
      return (
        <>
          <path d="M4 7h7" />
          <path d="M15 7h5" />
          <circle cx="13" cy="7" r="2" />
          <path d="M4 17h5" />
          <path d="M13 17h7" />
          <circle cx="11" cy="17" r="2" />
        </>
      );
    case "phone":
      return (
        <path d="M6.5 3.5h3l1.5 4-2 1.5a12 12 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2Z" />
      );
    case "mail":
      return (
        <>
          <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
          <path d="m4 7 8 6 8-6" />
        </>
      );
    case "chevronDown":
      return <path d="m6 9 6 6 6-6" />;
    default:
      return null;
  }
}

export default function Icon({
  name,
  className = "h-5 w-5",
  strokeWidth = 1.8,
}: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {getIcon(name)}
    </svg>
  );
}
