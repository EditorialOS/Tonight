"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import type { EditorDish, EditorIngredient, EditorStep } from "@/lib/editor";
import styles from "./editor.module.css";

let keySeq = 0;
export const newKey = () => `k${Date.now().toString(36)}${(keySeq++).toString(36)}`;

const blankStep = (): EditorStep => ({
  key: newKey(),
  title: "",
  body: "",
  minutes_before_dinner: "",
  timer_minutes: "",
  media_url: "",
  branch: "all",
});
const blankIngredient = (): EditorIngredient => ({ key: newKey(), name: "", quantity: "", pantry: false });

const isVideo = (url: string) => /\.(mp4|mov|webm|m4v)(\?|$)/i.test(url);
const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

/** Shrink photos before upload: 1600px on the long side, JPEG. Keeps texts and pages fast. */
async function shrinkImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file; // e.g. a format this browser can't decode; upload as is
  }
}

async function upload(file: File): Promise<string> {
  const body = await shrinkImage(file);
  const contentType = body.type || file.type;
  const res = await fetch("/api/admin/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contentType }),
  });
  const info = await res.json();
  if (!res.ok) throw new Error(info.error || "Upload failed");
  if (!info.publishableKey) throw new Error("Set SUPABASE_PUBLISHABLE_KEY to enable uploads (see SETUP.md).");

  const supabase = createClient(info.supabaseUrl, info.publishableKey, { auth: { persistSession: false } });
  const { error } = await supabase.storage.from("media").uploadToSignedUrl(info.path, info.token, body, { contentType });
  if (error) throw new Error(error.message);
  return info.publicUrl as string;
}

function MediaField({
  value,
  onChange,
  label,
  hint,
}: {
  value: string;
  onChange: (url: string) => void;
  label: string;
  hint: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<{ busy: boolean; error?: string; warn?: string }>({ busy: false });

  async function pick(file: File | undefined) {
    if (!file) return;
    const warn =
      file.type.startsWith("video/") && file.size > 8 * 1024 * 1024
        ? `That clip is ${(file.size / 1024 / 1024).toFixed(0)} MB. Under 4 MB loads faster on phones.`
        : file.type === "video/quicktime"
          ? "MOV works on iPhone; MP4 is safer for Android."
          : undefined;
    setState({ busy: true, warn });
    try {
      onChange(await upload(file));
      setState({ busy: false, warn });
    } catch (err) {
      setState({ busy: false, error: (err as Error).message });
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className={styles.media}>
      <span className={styles.label}>{label}</span>
      <div className={styles.mediaRow}>
        <div className={styles.mediaPreview}>
          {value ? (
            isVideo(value) ? (
              <video src={value} muted loop autoPlay playsInline />
            ) : (
              <img src={value} alt="" />
            )
          ) : (
            <span className="muted small">None</span>
          )}
        </div>
        <div className={styles.mediaButtons}>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime"
            hidden
            onChange={(e) => pick(e.target.files?.[0])}
          />
          <button type="button" className="btn btn-ghost btn-small" disabled={state.busy} onClick={() => input.current?.click()}>
            {state.busy ? "Uploading…" : value ? "Replace" : "Upload"}
          </button>
          {value ? (
            <button type="button" className="btn btn-ghost btn-small" onClick={() => onChange("")}>
              Remove
            </button>
          ) : null}
          <small className="muted">{hint}</small>
        </div>
      </div>
      {state.warn ? <small style={{ color: "var(--warn)" }}>{state.warn}</small> : null}
      {state.error ? <small className="error">{state.error}</small> : null}
    </div>
  );
}

export default function DishEditor({ initial }: { initial: EditorDish }) {
  const router = useRouter();
  const [dish, setDish] = useState<EditorDish>(initial);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const set = <K extends keyof EditorDish>(k: K, v: EditorDish[K]) => setDish((d) => ({ ...d, [k]: v }));
  const setStep = (key: string, patch: Partial<EditorStep>) =>
    setDish((d) => ({ ...d, steps: d.steps.map((s) => (s.key === key ? { ...s, ...patch } : s)) }));
  const moveStep = (from: number, to: number) =>
    setDish((d) => {
      if (to < 0 || to >= d.steps.length) return d;
      const steps = [...d.steps];
      const [s] = steps.splice(from, 1);
      steps.splice(to, 0, s);
      return { ...d, steps };
    });
  const setIng = (key: string, patch: Partial<EditorIngredient>) =>
    setDish((d) => ({ ...d, ingredients: d.ingredients.map((i) => (i.key === key ? { ...i, ...patch } : i)) }));

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/dishes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dish),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      // Take the saved version back, so new steps get their ids and the next save updates them.
      setDish(data.dish as EditorDish);
      setMessage({ ok: true, text: "Saved." });
      if (!dish.id) window.history.replaceState(null, "", `/admin/dishes/${data.dish.id}`);
    } catch (err) {
      setMessage({ ok: false, text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!dish.id || !window.confirm(`Delete "${dish.title}"? Readers' cook links for it will stop working.`)) return;
    const res = await fetch(`/api/admin/dishes?id=${dish.id}`, { method: "DELETE" });
    if (res.ok) router.push("/admin");
    else setMessage({ ok: false, text: "Couldn't delete." });
  }

  const dekWords = words(dish.dek);

  return (
    <div className={styles.editor}>
      <div className={styles.head}>
        <Link href="/admin" className="muted small">
          ← All dishes
        </Link>
        <h1 className={styles.h1}>{dish.id ? "Edit dish" : "New dish"}</h1>
      </div>

      <section className={styles.section}>
        <label className="field">
          <span>Title</span>
          <input type="text" value={dish.title} onChange={(e) => set("title", e.target.value)} placeholder="Crispy gnocchi, burst tomatoes" />
        </label>
        <label className="field">
          <span>
            The pitch{" "}
            <em className={dekWords > 50 ? styles.over : "muted"} style={{ fontStyle: "normal", fontWeight: 400 }}>
              · {dekWords} words (aim for ~40)
            </em>
          </span>
          <textarea value={dish.dek} onChange={(e) => set("dek", e.target.value)} rows={4} />
          <small>Goes in the 8am text under the title.</small>
        </label>
        <div className={styles.two}>
          <label className="field">
            <span>Goes out on</span>
            <input type="date" value={dish.publish_date} onChange={(e) => set("publish_date", e.target.value)} />
          </label>
          <label className="field">
            <span>Total time (min)</span>
            <input type="number" inputMode="numeric" min={1} value={dish.total_minutes} onChange={(e) => set("total_minutes", e.target.value)} />
          </label>
        </div>
        <MediaField
          label="Hero photo"
          value={dish.hero_media_url}
          onChange={(url) => set("hero_media_url", url)}
          hint="Sent with the 8am text. Photos are shrunk automatically."
        />
      </section>

      <section className={styles.section}>
        <h2 className={styles.h2}>Ingredients</h2>
        <div className={styles.ingHead}>
          <span>Amount</span>
          <span>Ingredient</span>
          <span>Pantry</span>
          <span />
        </div>
        {dish.ingredients.map((i) => (
          <div key={i.key} className={styles.ing}>
            <input type="text" value={i.quantity} onChange={(e) => setIng(i.key, { quantity: e.target.value })} placeholder="2 pints" />
            <input type="text" value={i.name} onChange={(e) => setIng(i.key, { name: e.target.value })} placeholder="cherry tomatoes" />
            <input type="checkbox" checked={i.pantry} onChange={(e) => setIng(i.key, { pantry: e.target.checked })} aria-label="Pantry item" />
            <button
              type="button"
              className={styles.x}
              aria-label="Remove ingredient"
              onClick={() => set("ingredients", dish.ingredients.filter((x) => x.key !== i.key))}
            >
              ×
            </button>
          </div>
        ))}
        <button type="button" className="btn btn-ghost btn-small" onClick={() => set("ingredients", [...dish.ingredients, blankIngredient()])}>
          + Ingredient
        </button>
        <small className="muted">Pantry = most people already have it (oil, salt, garlic). Shown separately.</small>
      </section>

      <section className={styles.section}>
        <h2 className={styles.h2}>Steps</h2>
        <p className="muted small" style={{ margin: 0 }}>
          One action per step, each with a 6-second clip of what &ldquo;done&rdquo; looks like. Put the kids and grown-ups endings last.
        </p>
        {dish.steps.map((s, n) => (
          <div key={s.key} className={styles.step}>
            <div className={styles.stepHead}>
              <strong>Step {n + 1}</strong>
              <div className={styles.stepTools}>
                <button type="button" className={styles.x} onClick={() => moveStep(n, n - 1)} disabled={n === 0} aria-label="Move up">
                  ↑
                </button>
                <button type="button" className={styles.x} onClick={() => moveStep(n, n + 1)} disabled={n === dish.steps.length - 1} aria-label="Move down">
                  ↓
                </button>
                <button
                  type="button"
                  className={styles.x}
                  aria-label="Remove step"
                  onClick={() => set("steps", dish.steps.filter((x) => x.key !== s.key))}
                >
                  ×
                </button>
              </div>
            </div>
            <label className="field">
              <span>Title</span>
              <input type="text" value={s.title} onChange={(e) => setStep(s.key, { title: e.target.value })} placeholder="Crisp the gnocchi" />
            </label>
            <label className="field">
              <span>What to do</span>
              <textarea value={s.body} onChange={(e) => setStep(s.key, { body: e.target.value })} rows={3} />
            </label>
            <div className={styles.three}>
              <label className="field">
                <span>Min before dinner</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={s.minutes_before_dinner}
                  onChange={(e) => setStep(s.key, { minutes_before_dinner: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Timer (min)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={s.timer_minutes}
                  onChange={(e) => setStep(s.key, { timer_minutes: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Who it&rsquo;s for</span>
                <select value={s.branch} onChange={(e) => setStep(s.key, { branch: e.target.value as EditorStep["branch"] })}>
                  <option value="all">Everyone</option>
                  <option value="kids">Kids ending</option>
                  <option value="adults">Grown-ups ending</option>
                </select>
              </label>
            </div>
            <MediaField
              label="Step clip"
              value={s.media_url}
              onChange={(url) => setStep(s.key, { media_url: url })}
              hint="6-second MP4, shot overhead. Loops silently."
            />
          </div>
        ))}
        <button type="button" className="btn btn-ghost btn-small" onClick={() => set("steps", [...dish.steps, blankStep()])}>
          + Step
        </button>
      </section>

      <div className={styles.saveBar}>
        {message ? <span className={message.ok ? "notice" : "error"}>{message.text}</span> : <span />}
        <div className={styles.saveButtons}>
          {dish.id ? (
            <>
              <button type="button" className="btn btn-ghost btn-small" onClick={remove}>
                Delete
              </button>
              <Link className="btn btn-ghost btn-small" href={`/admin/dishes/${dish.id}/preview`} target="_blank">
                Preview
              </Link>
            </>
          ) : null}
          <button type="button" className="btn btn-accent" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save dish"}
          </button>
        </div>
      </div>
    </div>
  );
}
