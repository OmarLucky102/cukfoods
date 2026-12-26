export const navLinks = [
  { label: "الرئيسية", href: "#home" },
  { label: "المتجر", href: "#products" },
  { label: "قصتنا", href: "#story" },
  { label: "وصفاتنا", href: "#recipes" },
  { label: "وصلنا فين", href: "#stores" },
];

export const marqueeItems = ["بانيه", "استربس", "استربس حار", "بانيه حار", "بساطة..طازج"];

export const heroTrust = [
  { icon: "leaf", label: "مكوّنات طبيعية 100%" },
  { icon: "shield", label: "جودة وسلامة غذائية" },
  { icon: "truck", label: "في السلاسل الكبرى" },
] as const;

export type Product = {
  id: string;
  name: string;
  meta: string;
  price: number;
  image: string;
  tone: "blue" | "red";
  hot?: boolean;
};

export const products: Product[] = [
  { id: "pane", name: "بانيه دجاج", meta: "مجمّد · 1000 جم", price: 245, image: "/products/pane.png", tone: "blue" },
  { id: "strips", name: "استربس دجاج", meta: "مجمّد · 1000 جم", price: 225, image: "/products/strips.png", tone: "blue" },
  { id: "pane-hot", name: "بانيه حار", meta: "مجمّد · 1000 جم", price: 265, image: "/products/pane-hot.png", tone: "red", hot: true },
  { id: "strips-hot", name: "استربس حار", meta: "مجمّد · 1000 جم", price: 245, image: "/products/strips-hot.png", tone: "red", hot: true },
];

export const features = [
  { icon: "leaf", title: "مكوّنات طبيعية", text: "منتجات دواجن ولحوم بمكوّنات طبيعية 100%. والطعم هو اللي بيتكلم." },
  { icon: "crunch", title: "مقرمش من برّه، طري من جوّه", text: "القرمشة اللي بتفضل معاك لحد آخر قضمة، والطراوة من جوّه من غير ما تطلع نافشة." },
  { icon: "clock", title: "جاهز في دقايق", text: "من الفريزر للفرن أو القلاية الهوائية، والنتيجة اللي بتستاهلها من غير خبرة." },
] as const;

export const stores = [
  { icon: "cart", name: "سوبر ماركت", note: "في قسم المجمدات" },
  { icon: "store", name: "هايبر ماركت", note: "في قسم المجمدات" },
];

export const footerColumns = [
  { title: "المتجر", links: ["بانيه", "استربس", "بانيه حار", "استربس حار"] },
  { title: "الشركة", links: ["قصتنا", "وصفاتنا", "وصلنا فين", "الأسئلة الشائعة"] },
  { title: "تواصل", links: ["0100 000 0000", "hello@cuk.eg", "مصر"] },
];

export const payments = ["INSTAPAY", "CASH", "MASTERCARD", "VISA"];
