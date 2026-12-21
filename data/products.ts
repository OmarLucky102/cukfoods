export type ProductId =
  | "chicken-pane"
  | "chicken-strips"
  | "spicy-pane"
  | "spicy-strips";

export type Product = {
  id: ProductId;
  price: number;
  image: string;
  accent: "blue" | "orange";
};

export const products: Product[] = [
  {
    id: "chicken-pane",
    price: 245,
    image: "/images/products/pack-bania.png",
    accent: "blue",
  },
  {
    id: "chicken-strips",
    price: 225,
    image: "/images/products/pack-strips.png",
    accent: "blue",
  },
  {
    id: "spicy-pane",
    price: 265,
    image: "/images/products/pack-bania-hot.png",
    accent: "orange",
  },
  {
    id: "spicy-strips",
    price: 245,
    image: "/images/products/pack-strips-hot.png",
    accent: "orange",
  },
];
