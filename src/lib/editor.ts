// The shape the admin dish editor works with (form fields are strings).

import type { Dish, Ingredient, Step } from "./types";

export interface EditorStep {
  key: string;
  id?: string;
  title: string;
  body: string;
  minutes_before_dinner: string;
  timer_minutes: string;
  media_url: string;
  branch: "all" | "kids" | "adults";
}

export interface EditorIngredient {
  key: string;
  name: string;
  quantity: string;
  pantry: boolean;
}

export interface EditorDish {
  id?: string;
  title: string;
  dek: string;
  hero_media_url: string;
  publish_date: string;
  total_minutes: string;
  steps: EditorStep[];
  ingredients: EditorIngredient[];
}

const str = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

export function toEditorDish(dish: Dish, steps: Step[], ingredients: Ingredient[]): EditorDish {
  return {
    id: dish.id,
    title: dish.title,
    dek: dish.dek,
    hero_media_url: dish.hero_media_url ?? "",
    publish_date: dish.publish_date,
    total_minutes: str(dish.total_minutes),
    steps: [...steps]
      .sort((a, b) => a.position - b.position)
      .map((s) => ({
        key: s.id,
        id: s.id,
        title: s.title,
        body: s.body,
        minutes_before_dinner: str(s.minutes_before_dinner),
        timer_minutes: str(s.timer_minutes),
        media_url: s.media_url ?? "",
        branch: s.branch,
      })),
    ingredients: [...ingredients]
      .sort((a, b) => a.position - b.position)
      .map((i) => ({ key: i.id, name: i.name, quantity: i.quantity, pantry: i.pantry })),
  };
}

/** The next Monday–Friday (from tomorrow) as YYYY-MM-DD. */
export function nextWeekday(from: Date = new Date()): string {
  const d = new Date(from);
  do {
    d.setDate(d.getDate() + 1);
  } while (d.getDay() === 0 || d.getDay() === 6);
  return d.toISOString().slice(0, 10);
}
