import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/supabase";
import { DISH_FIELDS } from "@/lib/dinners";
import { nextWeekday, toEditorDish, type EditorDish } from "@/lib/editor";
import type { Dish, Ingredient, Step } from "@/lib/types";
import AdminShell from "../../admin-shell";
import DishEditor, { newKey } from "./dish-editor";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit dish · Tonight admin", robots: { index: false } };

export default async function DishPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;

  let initial: EditorDish;
  if (id === "new") {
    initial = {
      title: "",
      dek: "",
      hero_media_url: "",
      publish_date: nextWeekday(),
      total_minutes: "",
      steps: [1, 2, 3].map(() => ({
        key: newKey(),
        title: "",
        body: "",
        minutes_before_dinner: "",
        timer_minutes: "",
        media_url: "",
        branch: "all" as const,
      })),
      ingredients: [],
    };
  } else {
    if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
    const supabase = db();
    const [dish, steps, ingredients] = await Promise.all([
      supabase.from("dishes").select(DISH_FIELDS).eq("id", id).maybeSingle(),
      supabase.from("steps").select("*").eq("dish_id", id).order("position"),
      supabase.from("ingredients").select("*").eq("dish_id", id).order("position"),
    ]);
    if (!dish.data) notFound();
    initial = toEditorDish(dish.data as Dish, (steps.data ?? []) as Step[], (ingredients.data ?? []) as Ingredient[]);
  }

  return (
    <AdminShell>
      <DishEditor key={id} initial={initial} />
    </AdminShell>
  );
}
