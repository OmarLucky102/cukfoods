import type { ProductCategory, ProductId } from "@/data/products";

export type RecipeId =
  | "lemon-butter-pane"
  | "nashville-hot-honey-pane"
  | "honey-mustard-strips-wrap"
  | "buffalo-strips"
  | "honey-soy-garlic-wings"
  | "baladi-chilli-cumin-wings"
  | "oven-tray-shawarma-shish";

export type RecipeTag = ProductCategory | "air-fryer" | "oven";

export type RecipeFilter = "all" | RecipeTag;

export type RecipeMeta = {
  id: RecipeId;
  image: string;
  tags: RecipeTag[];
};

export const recipeFilters: RecipeFilter[] = [
  "all",
  "pane",
  "strips",
  "wings",
  "shish",
  "air-fryer",
  "oven",
];

// One recipe per product, so a new product cannot be added without one.
const recipeByProduct: Record<ProductId, RecipeMeta> = {
  "chicken-pane": {
    id: "lemon-butter-pane",
    image: "/images/food/pane.png",
    tags: ["pane", "air-fryer", "oven"],
  },
  "spicy-pane": {
    id: "nashville-hot-honey-pane",
    image: "/images/food/hot-pane.png",
    tags: ["pane", "air-fryer"],
  },
  "chicken-strips": {
    id: "honey-mustard-strips-wrap",
    image: "/images/food/strips.png",
    tags: ["strips", "air-fryer", "oven"],
  },
  "spicy-strips": {
    id: "buffalo-strips",
    image: "/images/food/hot-strips.png",
    tags: ["strips", "air-fryer"],
  },
  "chicken-wings": {
    id: "honey-soy-garlic-wings",
    image: "/images/food/wings.png",
    tags: ["wings", "air-fryer", "oven"],
  },
  "spicy-wings": {
    id: "baladi-chilli-cumin-wings",
    image: "/images/food/hot-wings.png",
    tags: ["wings", "air-fryer", "oven"],
  },
  "chicken-shish": {
    id: "oven-tray-shawarma-shish",
    image: "/images/food/shish.png",
    tags: ["shish", "air-fryer", "oven"],
  },
};

export const recipes = (Object.keys(recipeByProduct) as ProductId[]).map(
  (productId) => ({ productId, ...recipeByProduct[productId] }),
);

export function getRecipeForProduct(productId: ProductId): RecipeMeta {
  return recipeByProduct[productId];
}

export type RecipeIdeaId =
  | "herb-lemon-pane"
  | "cheese-tray"
  | "strips-ketchup";

export type RecipeIdea = {
  id: RecipeIdeaId;
  image: string;
};

export const recipeIdeas: RecipeIdea[] = [
  {
    id: "herb-lemon-pane",
    image: "/images/food/pane.png",
  },
  {
    id: "cheese-tray",
    image: "/images/food/pane.png",
  },
  {
    id: "strips-ketchup",
    image: "/images/food/strips.png",
  },
];
