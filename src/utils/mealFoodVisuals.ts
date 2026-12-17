import type { ComponentProps } from "react";
import type { Ionicons } from "@expo/vector-icons";

export type MealAlternativeOption = {
  foodName: string;
  quantity: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};

type IoniconName = ComponentProps<typeof Ionicons>["name"];

/** Maps a meal slot name to a clean Ionicon already used across PulseFit. */
export function mealSlotIcon(mealType: string): IoniconName {
  const lower = mealType.trim().toLowerCase();
  if (lower.includes("breakfast")) return "sunny-outline";
  if (lower.includes("pre")) return "flash-outline";
  if (lower.includes("post")) return "barbell-outline";
  if (lower.includes("lunch")) return "restaurant-outline";
  if (lower.includes("dinner")) return "moon-outline";
  if (lower.includes("snack")) return "nutrition-outline";
  return "restaurant-outline";
}

/** Extracts a concise ingredient keyword so FoodIcon renders an accurate SVG/emoji without text overflow. */
export function coreFoodIconName(foodName: string): string {
  const lower = foodName.trim().toLowerCase();
  const rules: Array<[RegExp, string]> = [
    [/banana/, "Banana"],
    [/apple/, "Apple"],
    [/avocado/, "Avocado"],
    [/orange/, "Orange"],
    [/kiwi/, "Kiwi"],
    [/mango/, "Mango"],
    [/pineapple/, "Pineapple"],
    [/pomegranate/, "Pomegranate"],
    [/sweet potato/, "Sweet Potato"],
    [/broccoli/, "Broccoli"],
    [/egg|omelette|frittata|bhurji/, "Egg"],
    [/salmon/, "Salmon"],
    [/fish/, "Fish"],
    [/chicken/, "Chicken Breast"],
    [/turkey/, "Turkey"],
    [/paneer|cottage/, "Paneer"],
    [/tofu|soya/, "Tofu"],
    [/yogurt|curd|buttermilk|raita/, "Greek Yogurt"],
    [/oat|porridge|pancake|muesli/, "Oatmeal"],
    [/whey|shake|smoothie|protein/, "Whey Protein"],
    [/quinoa/, "Quinoa"],
    [/rice|pulao|poha|khichdi/, "Brown Rice"],
    [/pasta/, "Pasta"],
    [/roti|wrap|phulka|toast|bread|sandwich|chilla|cheela/, "Roti"],
    [/almond/, "Almonds"],
    [/walnut|nut|peanut/, "Walnuts"],
    [/chickpea|chana|dal|lentil|moong|sprout|bean/, "Lentils"],
    [/berry|berries|blueberry/, "Blueberry"],
    [/date/, "Dates"],
    [/coconut/, "Coconut"],
    [/beetroot/, "Beetroot"],
    [/cucumber|salad|greens|spinach/, "Leafy Greens"],
  ];
  for (const [pattern, keyword] of rules) {
    if (pattern.test(lower)) return keyword;
  }
  return foodName.trim().split(/[\s,&/]+/)[0] || "Meal";
}

const FALLBACK_SWAPS_BY_SLOT: Record<string, Array<{ foodName: string; quantity: string }>> = {
  breakfast: [
    { foodName: "Poha with Sprouts & Boiled Eggs", quantity: "1 plate" },
    { foodName: "Paneer Besan Cheela & Curd", quantity: "2 cheelas" },
    { foodName: "Greek Yogurt Parfait with Oats & Berries", quantity: "1 bowl" },
  ],
  "pre-workout": [
    { foodName: "Whole-Wheat Toast & Peanut Butter", quantity: "1 slice" },
    { foodName: "Dates & Roasted Almonds with Black Coffee", quantity: "4 dates + 8 almonds" },
    { foodName: "Apple Slices with Peanut Butter", quantity: "1 apple + 1 tbsp" },
  ],
  lunch: [
    { foodName: "Grilled Paneer, Brown Rice & Dal", quantity: "1 bowl" },
    { foodName: "Chicken Breast, 2 Rotis & Salad", quantity: "1 plate" },
    { foodName: "Rajma Chawal & Cucumber Raita", quantity: "1 bowl" },
  ],
  "post-workout": [
    { foodName: "Whey Protein Shake & Apple", quantity: "1 shake" },
    { foodName: "Egg White Bhurji & Multigrain Toast", quantity: "1 plate" },
    { foodName: "Greek Yogurt & Roasted Almonds", quantity: "1 bowl" },
  ],
  snack: [
    { foodName: "Sprouted Moong Chaat & Buttermilk", quantity: "1 bowl" },
    { foodName: "Greek Yogurt, Apple & Walnuts", quantity: "1 bowl" },
    { foodName: "Roasted Chana & Orange", quantity: "1 bowl" },
  ],
  dinner: [
    { foodName: "Tofu Stir-Fry, Quinoa & Greens", quantity: "1 bowl" },
    { foodName: "Grilled Fish, Sweet Potato & Broccoli", quantity: "1 plate" },
    { foodName: "Dal Tadka, 2 Phulkas & Paneer Bhurji", quantity: "1 plate" },
  ],
};

/** Returns calorie-matched alternatives from backend payload, or smart same-kcal slot fallbacks. */
export function resolveMealAlternatives(
  rawItem: Record<string, unknown>,
  primaryName: string,
  mealType: string,
  calories: number,
  proteinG: number,
  carbsG: number,
  fatG: number,
): MealAlternativeOption[] {
  const fromApi = Array.isArray(rawItem.alternatives) ? rawItem.alternatives : [];
  const parsed: MealAlternativeOption[] = [];

  for (const entry of fromApi) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const foodName = String(rec.food_name ?? rec.name ?? "").trim();
    if (!foodName || foodName.toLowerCase() === primaryName.toLowerCase()) continue;
    parsed.push({
      foodName,
      quantity: String(rec.quantity ?? "1 serving").trim(),
      calories: Math.max(0, Math.round(Number(rec.calories ?? calories) || calories)),
      proteinG: Math.max(0, Math.round(Number(rec.protein_g ?? proteinG) || proteinG)),
      carbsG: Math.max(0, Math.round(Number(rec.carbs_g ?? carbsG) || carbsG)),
      fatG: Math.max(0, Math.round(Number(rec.fat_g ?? fatG) || fatG)),
    });
  }

  if (parsed.length > 0) return parsed.slice(0, 2);

  const slotKey = mealType.trim().toLowerCase();
  const pool =
    FALLBACK_SWAPS_BY_SLOT[slotKey] ??
    (slotKey.includes("pre")
      ? FALLBACK_SWAPS_BY_SLOT["pre-workout"]
      : slotKey.includes("post")
        ? FALLBACK_SWAPS_BY_SLOT["post-workout"]
        : FALLBACK_SWAPS_BY_SLOT.lunch);

  return pool
    .filter((alt) => alt.foodName.toLowerCase() !== primaryName.toLowerCase())
    .slice(0, 2)
    .map((alt) => ({
      foodName: alt.foodName,
      quantity: alt.quantity,
      calories,
      proteinG,
      carbsG,
      fatG,
    }));
}
