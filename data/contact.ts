import type { IconType } from "react-icons";
import {
  FaFacebookF,
  FaInstagram,
  FaLinkedinIn,
  FaXTwitter,
} from "react-icons/fa6";

type SocialLink = {
  label: string;
  href: string;
  icon: IconType;
};

// Single source for the contact details shown in the footer and contact page.
export const contact = {
  // Placeholder phone: replace both values with the real number before launch.
  phone: { label: "0100 000 0000", href: "tel:01000000000" },
  email: { label: "support@cukfoods.com", href: "mailto:support@cukfoods.com" },
};

export const socialLinks: SocialLink[] = [
  {
    label: "Facebook",
    href: "https://www.facebook.com/cukfoods.eg/",
    icon: FaFacebookF,
  },
  { label: "X", href: "https://x.com/cukfoodseg", icon: FaXTwitter },
  {
    label: "Instagram",
    href: "https://www.instagram.com/cukfoods.eg/",
    icon: FaInstagram,
  },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/company/cuk-foods/",
    icon: FaLinkedinIn,
  },
];
