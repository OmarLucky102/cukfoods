export type ProductId =
  | "chicken-pane"
  | "spicy-pane"
  | "chicken-strips"
  | "spicy-strips"
  | "chicken-wings"
  | "spicy-wings"
  | "chicken-shish";

export type ProductCategory = "pane" | "strips" | "wings" | "shish";

export type Product = {
  id: ProductId;
  price: number;
  image: string;
  accent: "blue" | "orange";
  category: ProductCategory;
  hot: boolean;
};

export const products: Product[] = [
  // Pane
  {
    id: "chicken-pane",
    price: 245,
    image: "/images/products/pane.jpg",
    accent: "blue",
    category: "pane",
    hot: false,
  },
  {
    id: "spicy-pane",
    price: 265,
    image: "/images/products/hot-pane.png",
    accent: "orange",
    category: "pane",
    hot: true,
  },

  // Strips
  {
    id: "chicken-strips",
    price: 225,
    image: "/images/products/strips.png",
    accent: "blue",
    category: "strips",
    hot: false,
  },
  {
    id: "spicy-strips",
    price: 245,
    image: "/images/products/hot-strips.png",
    accent: "orange",
    category: "strips",
    hot: true,
  },

  // Wings
  {
    id: "chicken-wings",
    price: 225,
    image: "/images/products/wings.jpg",
    accent: "blue",
    category: "wings",
    hot: false,
  },
  {
    id: "spicy-wings",
    price: 245,
    image: "/images/products/hot-wings.jpg",
    accent: "orange",
    category: "wings",
    hot: true,
  },

  // Shish Tawook
  {
    id: "chicken-shish",
    price: 245,
    image: "/images/products/shish.jpg",
    accent: "blue",
    category: "shish",
    hot: false,
  },
];

export function getProduct(id: ProductId): Product {
  const product = products.find((item) => item.id === id);

  if (!product) {
    throw new Error(`Unknown product: ${id}`);
  }

  return product;
}
