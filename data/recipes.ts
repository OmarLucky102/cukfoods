import type { ProductCategory } from "@/data/products";

export type RecipeId =
  | "air-fryer-pane"
  | "honey-mustard-strips"
  | "cool-slaw-sandwich"
  | "buffalo-pane";

export type RecipeTag = "pane" | "strips" | "air-fryer" | "oven" | "sandwich";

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
  "air-fryer",
  "oven",
  "sandwich",
];

export const recipes: RecipeMeta[] = [
  {
    id: "air-fryer-pane",
    image: "/images/food/pane.png",
    tags: ["pane", "air-fryer"],
  },
  {
    id: "honey-mustard-strips",
    image: "/images/food/strips.png",
    tags: ["strips", "oven"],
  },
  {
    id: "cool-slaw-sandwich",
    image: "/images/food/strips.png",
    tags: ["strips", "sandwich"],
  },
  {
    id: "buffalo-pane",
    image: "/images/food/hot-pane.png",
    tags: ["pane", "air-fryer", "oven"],
  },
];

export function getRecipesForCategory(
  category: ProductCategory,
): RecipeMeta[] {
  if (category !== "pane" && category !== "strips") return [];

  return recipes.filter((recipe) => recipe.tags.includes(category));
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
