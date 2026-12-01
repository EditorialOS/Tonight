import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CookView from "@/components/cook-view";
import { requireAdmin } from "@/lib/admin-auth";
import { buildCookData } from "@/lib/cook";
import { DISH_FIELDS } from "@/lib/dinners";
import { db } from "@/lib/supabase";
import type { Dish, Ingredient, Step } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Preview · Tonight admin", robots: { index: false } };

/** The cook page exactly as a reader sees it, with both endings shown. */
export default async function Preview({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = db();
  const [dish, steps, ingredients] = await Promise.all([
    supabase.from("dishes").select(DISH_FIELDS).eq("id", id).maybeSingle(),
    supabase.from("steps").select("*").eq("dish_id", id).order("position"),
    supabase.from("ingredients").select("*").eq("dish_id", id).order("position"),
  ]);
  if (!dish.data) notFound();

  const data = buildCookData({
    mode: "preview",
    dish: dish.data as Dish,
    steps: (steps.data ?? []) as Step[],
    ingredients: (ingredients.data ?? []) as Ingredient[],
    dinnerTime: null,
    timezone: null,
    hasKids: true,
    ratePhone: null,
  });
  return <CookView data={data} initialStep={0} />;
}
