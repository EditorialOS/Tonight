// A sample dish for /cook/demo, so the cook page can be seen (and shown to
// people) before any real dish has been shot. No database needed.

import type { Dish, Ingredient, Step } from "./types";

const dishId = "demo";

export const demoDish: Dish = {
  id: dishId,
  title: "Crispy gnocchi, fennel, lemon",
  dek:
    "The pan does the work. Shelf-stable gnocchi go straight into a hot skillet, no boiling, " +
    "until they turn deep gold. Sliced fennel softens in the same pan, then lemon and parmesan " +
    "pull it together. 35 minutes, one skillet.",
  hero_media_url: null,
  publish_date: "2026-12-01",
  total_minutes: 35,
};

const step = (
  position: number,
  title: string,
  body: string,
  minutes_before_dinner: number | null,
  extra: Partial<Step> = {},
): Step => ({
  id: `demo-${position}`,
  dish_id: dishId,
  position,
  title,
  body,
  minutes_before_dinner,
  timer_minutes: null,
  media_url: null,
  branch: "all",
  ...extra,
});

export const demoSteps: Step[] = [
  step(0, "Heat the pan", "Large skillet, medium-high, 2 tablespoons olive oil. Give it two full minutes.", 35, {
    timer_minutes: 2,
  }),
  step(1, "Crisp the gnocchi", "Add the gnocchi in one layer, straight from the bag. It lets go when it's ready. Don't pull.", 33, {
    timer_minutes: 7,
  }),
  step(2, "Add the fennel", "Push the gnocchi to the sides. Sliced fennel and smashed garlic go in the middle with a pinch of salt.", 25, {
    timer_minutes: 6,
  }),
  step(3, "Bring it together", "Off the heat: a knob of butter, the zest and juice of one lemon, and the parmesan. Toss.", 12),
  step(4, "Kids: plain and buttery", "Scoop their portion now. Extra butter and cheese, no fronds, no chili.", 5, {
    branch: "kids",
  }),
  step(5, "Adults: lemon and chili", "Chili flakes, the fennel fronds, more lemon. Taste, then salt.", 0, {
    branch: "adults",
  }),
];

const ing = (position: number, quantity: string, name: string, pantry = false): Ingredient => ({
  id: `demo-i${position}`,
  dish_id: dishId,
  position,
  name,
  quantity,
  pantry,
});

export const demoIngredients: Ingredient[] = [
  ing(0, "2 packs (1 lb each)", "shelf-stable potato gnocchi"),
  ing(1, "2 bulbs", "fennel"),
  ing(2, "2", "lemons"),
  ing(3, "2 oz", "parmesan"),
  ing(4, "", "olive oil", true),
  ing(5, "3 cloves", "garlic", true),
  ing(6, "2 tbsp", "butter", true),
  ing(7, "", "chili flakes", true),
];
