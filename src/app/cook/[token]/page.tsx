import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CookView from "@/components/cook-view";
import { buildCookData } from "@/lib/cook";
import { demoDish, demoIngredients, demoSteps } from "@/lib/demo";
import { db } from "@/lib/supabase";
import { publicPhoneNumber } from "@/lib/env";
import { DISH_FIELDS } from "@/lib/dinners";
import type { Dish, Ingredient, Step } from "@/lib/types";

export const dynamic = "force-dynamic";

// Cook pages are personal links. Keep them out of search engines.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function CookPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ step?: string }>;
}) {
  const { token } = await params;
  const { step } = await searchParams;
  const initialStep = Math.max(0, Number.parseInt(step ?? "0", 10) || 0);

  if (token === "demo") {
    const data = buildCookData({
      mode: "demo",
      dish: demoDish,
      steps: demoSteps,
      ingredients: demoIngredients,
      dinnerTime: null,
      timezone: null,
      hasKids: true,
      ratePhone: null,
    });
    return <CookView data={data} initialStep={initialStep} />;
  }

  if (!/^[A-Za-z0-9_-]{8,40}$/.test(token)) notFound();

  const supabase = db();
  const { data: dinner } = await supabase
    .from("reader_dinners")
    .select(`dinner_time, dish:dishes(${DISH_FIELDS}), reader:readers(timezone, has_kids)`)
    .eq("token", token)
    .maybeSingle();
  if (!dinner) notFound();

  const dish = dinner.dish as unknown as Dish;
  const reader = dinner.reader as unknown as { timezone: string; has_kids: boolean };

  const [steps, ingredients] = await Promise.all([
    supabase.from("steps").select("*").eq("dish_id", dish.id).order("position"),
    supabase.from("ingredients").select("*").eq("dish_id", dish.id).order("position"),
  ]);

  const data = buildCookData({
    mode: "reader",
    dish,
    steps: (steps.data ?? []) as Step[],
    ingredients: (ingredients.data ?? []) as Ingredient[],
    dinnerTime: dinner.dinner_time,
    timezone: reader.timezone,
    hasKids: reader.has_kids,
    ratePhone: publicPhoneNumber() || null,
  });

  return <CookView data={data} initialStep={initialStep} />;
}
