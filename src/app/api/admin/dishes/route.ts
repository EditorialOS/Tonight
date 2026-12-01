import { adminGuard } from "@/lib/admin-auth";
import { db } from "@/lib/supabase";
import { DISH_FIELDS } from "@/lib/dinners";
import { toEditorDish } from "@/lib/editor";
import type { Dish, Ingredient, Step } from "@/lib/types";

export const dynamic = "force-dynamic";

interface StepInput {
  id?: string;
  title?: string;
  body?: string;
  minutes_before_dinner?: string | number | null;
  timer_minutes?: string | number | null;
  media_url?: string | null;
  branch?: string;
}

const intOrEmpty = (v: unknown) => {
  if (v === null || v === undefined || v === "") return "";
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? String(Math.round(n)) : "";
};

/** Save a dish with its steps and ingredients (create or update). */
export async function POST(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;

  const input = await req.json();
  const title = String(input.title ?? "").trim();
  const publishDate = String(input.publish_date ?? "");
  if (!title) return Response.json({ error: "Give the dish a title." }, { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(publishDate)) {
    return Response.json({ error: "Pick the date it goes out." }, { status: 400 });
  }

  const steps = (Array.isArray(input.steps) ? input.steps : []) as StepInput[];
  const cleanSteps = steps
    .filter((s) => String(s.title ?? "").trim() || String(s.body ?? "").trim())
    .map((s, i) => ({
      id: s.id || "",
      title: String(s.title ?? "").trim() || `Step ${i + 1}`,
      body: String(s.body ?? "").trim(),
      minutes_before_dinner: intOrEmpty(s.minutes_before_dinner),
      timer_minutes: intOrEmpty(s.timer_minutes) === "0" ? "" : intOrEmpty(s.timer_minutes),
      media_url: s.media_url || "",
      branch: ["all", "kids", "adults"].includes(String(s.branch)) ? s.branch : "all",
    }));

  const payload = {
    id: input.id || "",
    title,
    dek: String(input.dek ?? "").trim(),
    hero_media_url: input.hero_media_url || "",
    publish_date: publishDate,
    total_minutes: intOrEmpty(input.total_minutes) === "0" ? "" : intOrEmpty(input.total_minutes),
    steps: cleanSteps,
    ingredients: (Array.isArray(input.ingredients) ? input.ingredients : []).map(
      (i: { name?: string; quantity?: string; pantry?: boolean }) => ({
        name: String(i.name ?? "").trim(),
        quantity: String(i.quantity ?? "").trim(),
        pantry: Boolean(i.pantry),
      }),
    ),
  };

  const { data, error } = await db().rpc("save_dish", { payload });
  if (error) {
    if (error.code === "23505" && error.message.includes("publish_date")) {
      return Response.json({ error: "Another dish already goes out on that date." }, { status: 409 });
    }
    console.error("save_dish failed", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
  const id = data as string;
  const [saved, savedSteps, savedIngredients] = await Promise.all([
    db().from("dishes").select(DISH_FIELDS).eq("id", id).single(),
    db().from("steps").select("*").eq("dish_id", id).order("position"),
    db().from("ingredients").select("*").eq("dish_id", id).order("position"),
  ]);
  return Response.json({
    ok: true,
    id,
    dish: toEditorDish(
      saved.data as Dish,
      (savedSteps.data ?? []) as Step[],
      (savedIngredients.data ?? []) as Ingredient[],
    ),
  });
}

export async function DELETE(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return Response.json({ error: "Missing id" }, { status: 400 });
  const { error } = await db().from("dishes").delete().eq("id", id);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
