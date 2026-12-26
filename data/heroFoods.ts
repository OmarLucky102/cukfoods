export type HeroFoodId =
  | "pane"
  | "strips"
  | "hot-pane"
  | "hot-strips"
  | "wings"
  | "hot-wings"
  | "shish";

export type HeroFood = {
  id: HeroFoodId;
  image: string;
  price: number;
  hot: boolean;
};

export const heroFoods: HeroFood[] = [
  { id: "pane", image: "/images/food/pane.png", price: 245, hot: false },
  { id: "strips", image: "/images/food/strips.png", price: 225, hot: false },
  { id: "hot-pane", image: "/images/food/hot-pane.png", price: 265, hot: true },
  {
    id: "hot-strips",
    image: "/images/food/hot-strips.png",
    price: 245,
    hot: true,
  },
  { id: "wings", image: "/images/food/wings.png", price: 235, hot: false },
  {
    id: "hot-wings",
    image: "/images/food/hot-wings.png",
    price: 255,
    hot: true,
  },
  { id: "shish", image: "/images/food/shish.png", price: 275, hot: false },
];
