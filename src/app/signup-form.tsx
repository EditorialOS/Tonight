"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./home.module.css";

const ZONES: Array<[string, string]> = [
  ["America/New_York", "Eastern"],
  ["America/Chicago", "Central"],
  ["America/Denver", "Mountain"],
  ["America/Phoenix", "Arizona"],
  ["America/Los_Angeles", "Pacific"],
  ["America/Anchorage", "Alaska"],
  ["Pacific/Honolulu", "Hawaii"],
];

type State =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "done"; simulated: boolean; needsStart: boolean }
  | { kind: "error"; message: string };

export default function SignupForm({ consentText }: { consentText: string }) {
  const [timezone, setTimezone] = useState("America/Los_Angeles");
  const [detected, setDetected] = useState<string | null>(null);
  const [hasKids, setHasKids] = useState<boolean | null>(null);
  const [state, setState] = useState<State>({ kind: "idle" });

  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) {
        setDetected(tz);
        setTimezone(tz);
      }
    } catch {
      // keep the default
    }
  }, []);

  const zones = detected && !ZONES.some(([id]) => id === detected) ? [[detected, detected.replace(/_/g, " ")] as [string, string], ...ZONES] : ZONES;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (hasKids === null) {
      setState({ kind: "error", message: "Let us know whether kids are at the table." });
      return;
    }
    setState({ kind: "sending" });
    try {
      const res = await fetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: form.get("phone"),
          timezone,
          household: Number(form.get("household")),
          has_kids: hasKids,
          consent: form.get("consent") === "on",
          company: form.get("company"), // honeypot: real people leave this empty
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong. Try again?");
      setState({ kind: "done", simulated: Boolean(data.simulated), needsStart: Boolean(data.needsStart) });
    } catch (err) {
      setState({ kind: "error", message: (err as Error).message });
    }
  }

  if (state.kind === "done") {
    return (
      <div className={styles.done} role="status">
        <p className={styles.doneTitle}>You&rsquo;re signed up.</p>
        {state.needsStart ? (
          <p>
            You texted STOP to us before, so your phone carrier is holding our texts. Text{" "}
            <strong>START</strong> to our number to let them through.
          </p>
        ) : (
          <p>We just sent you a text. Dishes arrive at 8am, Monday to Friday.</p>
        )}
        {state.simulated ? (
          <p className="muted small">Test mode: no real text was sent. It&rsquo;s in the admin message log.</p>
        ) : null}
      </div>
    );
  }

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <label className="field">
        <span>Mobile number</span>
        <input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(415) 555-0123" required />
        <small>US numbers only, for now.</small>
      </label>

      <label className="field">
        <span>Time zone</span>
        <select name="timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
          {zones.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>How many people do you usually cook for?</span>
        <select name="household" defaultValue="2">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={n}>
              {n === 6 ? "6 or more" : n}
            </option>
          ))}
        </select>
      </label>

      <fieldset className={styles.choice}>
        <legend>Kids at the table?</legend>
        <div className={styles.segmented}>
          <button type="button" aria-pressed={hasKids === true} onClick={() => setHasKids(true)}>
            Yes
          </button>
          <button type="button" aria-pressed={hasKids === false} onClick={() => setHasKids(false)}>
            No
          </button>
        </div>
        <small className="muted">If yes, the last step includes a kids version.</small>
      </fieldset>

      {/* Honeypot. Hidden from people; bots fill it in. */}
      <input type="text" name="company" tabIndex={-1} autoComplete="off" className={styles.honeypot} aria-hidden="true" />

      <label className={styles.consent}>
        <input type="checkbox" name="consent" required />
        <span>
          {consentText} <Link href="/terms">Terms</Link> · <Link href="/privacy">Privacy</Link>
        </span>
      </label>

      {state.kind === "error" ? (
        <p className="error" role="alert">
          {state.message}
        </p>
      ) : null}

      <button className="btn btn-accent btn-block" type="submit" disabled={state.kind === "sending"}>
        {state.kind === "sending" ? "Signing you up…" : "Sign up"}
      </button>
    </form>
  );
}
