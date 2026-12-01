"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CookData, CookStep } from "@/lib/cook";
import { isVideoUrl } from "@/lib/cook";
import styles from "./cook.module.css";

interface Timer {
  stepIndex: number;
  endsAt: number;
}

const BRANCH_LABEL = { kids: "Kids", adults: "Adults", all: null } as const;

function mmss(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** "6:30pm" → "6:30 pm", the way the storyboard writes times. */
const spaced = (label: string | null) => (label ? label.replace(/(am|pm)$/, " $1") : null);
const two = (n: number) => String(n).padStart(2, "0");

/** Muted, looping, inline video. iOS only autoplays when muted is set on the element itself. */
function LoopVideo({ src, className }: { src: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = true;
    v.defaultMuted = true;
    v.play().catch(() => {});
  }, [src]);
  return (
    <video
      ref={ref}
      key={src}
      className={className}
      src={src}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      disablePictureInPicture
      aria-hidden="true"
    />
  );
}

function Media({
  url,
  alt,
  empty,
  badge,
  tag,
}: {
  url: string | null;
  alt: string;
  empty: string;
  badge?: string | null;
  tag?: string | null;
}) {
  return (
    <figure className={styles.media}>
      {!url ? (
        <div className={styles.placeholder}>{empty}</div>
      ) : isVideoUrl(url) ? (
        <LoopVideo src={url} className={styles.mediaEl} />
      ) : (
        <img src={url} alt={alt} className={styles.mediaEl} />
      )}
      {badge ? <span className={styles.badge}>{badge}</span> : null}
      {tag ? <span className={styles.tag}>{tag}</span> : null}
      {url && isVideoUrl(url) ? <span className={styles.loop}>6-sec loop</span> : null}
    </figure>
  );
}

function beep(ctx: AudioContext | null) {
  if (!ctx) return;
  try {
    const start = ctx.currentTime;
    for (let n = 0; n < 3; n++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, start + n * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.3, start + n * 0.35 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + n * 0.35 + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start + n * 0.35);
      osc.stop(start + n * 0.35 + 0.3);
    }
  } catch {
    // sound is a nice-to-have
  }
}

export default function CookView({ data, initialStep }: { data: CookData; initialStep: number }) {
  const total = data.steps.length;
  const doneIndex = total + 1;
  const [index, setIndex] = useState(Math.min(initialStep, doneIndex));
  const [timer, setTimer] = useState<Timer | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [alarmed, setAlarmed] = useState(false);
  const audio = useRef<AudioContext | null>(null);

  const go = useCallback((n: number) => setIndex(Math.max(0, Math.min(doneIndex, n))), [doneIndex]);

  // Keep the URL in step, so a refresh (or a step text link) lands in the right place.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (index === 0) url.searchParams.delete("step");
    else url.searchParams.set("step", String(index));
    window.history.replaceState(null, "", url);
    window.scrollTo({ top: 0 });
  }, [index]);

  // Arrow keys on a laptop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(index + 1);
      if (e.key === "ArrowLeft") go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, go]);

  // Keep the screen awake while cooking.
  useEffect(() => {
    type WakeLock = { release: () => Promise<void> };
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<WakeLock> } };
    let lock: WakeLock | null = null;
    const acquire = () => {
      if (document.visibilityState === "visible" && nav.wakeLock) {
        nav.wakeLock.request("screen").then((l) => (lock = l)).catch(() => {});
      }
    };
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      document.removeEventListener("visibilitychange", acquire);
      lock?.release().catch(() => {});
    };
  }, []);

  // Timer tick.
  useEffect(() => {
    if (!timer) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [timer]);

  const remaining = timer ? timer.endsAt - now : 0;
  const timerDone = Boolean(timer) && remaining <= 0;

  useEffect(() => {
    if (timerDone && !alarmed) {
      setAlarmed(true);
      beep(audio.current);
      navigator.vibrate?.([300, 150, 300, 150, 300]);
    }
  }, [timerDone, alarmed]);

  function startTimer(stepIndex: number, minutes: number) {
    if (!audio.current) {
      try {
        const Ctx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audio.current = new Ctx(); // created on a tap, so the browser allows sound later
      } catch {
        audio.current = null;
      }
    }
    audio.current?.resume().catch(() => {});
    setAlarmed(false);
    setNow(Date.now());
    setTimer({ stepIndex, endsAt: Date.now() + minutes * 60_000 });
  }

  const step: CookStep | null = index >= 1 && index <= total ? data.steps[index - 1] : null;
  const prevStep = index >= 2 ? data.steps[index - 2] : null;
  const isSplit = step && step.branch !== "all" && (!prevStep || prevStep.branch === "all");
  const nextMedia = index < total ? data.steps[index]?.mediaUrl : null;
  const nextLabel = index === 0 ? "Start cooking" : index === total ? "Finish" : "Next";
  const dinner = spaced(data.dinnerLabel);

  return (
    <div className={styles.shell}>
      <header className={styles.top}>
        <span className={styles.brand}>Tonight</span>
        {data.mode !== "reader" ? <span className={styles.mode}>{data.mode === "demo" ? "Example" : "Preview"}</span> : null}
        {timer && timer.stepIndex !== index ? (
          <button className={timerDone ? `${styles.chip} ${styles.chipDone}` : styles.chip} onClick={() => go(timer.stepIndex)}>
            Step {timer.stepIndex} · {timerDone ? "time’s up" : mmss(remaining)}
          </button>
        ) : (
          <span className={styles.count}>{step ? `${two(index)} / ${two(total)}` : index === 0 ? `${total} steps` : "Done"}</span>
        )}
        <div className={styles.progress} aria-hidden="true">
          {data.steps.map((s, n) => (
            <span key={s.id} className={n < index ? styles.segOn : styles.seg} />
          ))}
        </div>
      </header>

      <main className={styles.main}>
        {index === 0 ? (
          <section className={styles.section}>
            <Media url={data.heroUrl} alt={data.title} empty="Photo of the dish" badge={dinner ? `Dinner ${dinner}` : null} />
            <div className={styles.text}>
              <p className="kicker">{data.weekday}</p>
              <h1 className={styles.title}>{data.title}</h1>
              <p className={styles.dek}>{data.dek}</p>
              <p className={styles.meta}>
                {[data.totalMinutes ? `${data.totalMinutes} min` : null, dinner ? `dinner at ${dinner}` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {data.ingredients.length ? (
                <div className={styles.lists}>
                  <IngredientList title="Shopping list" items={data.ingredients.filter((i) => !i.pantry)} />
                  <IngredientList title="From the pantry" items={data.ingredients.filter((i) => i.pantry)} />
                </div>
              ) : null}
            </div>
          </section>
        ) : step ? (
          <section key={step.id} className={styles.section}>
            <Media
              url={step.mediaUrl}
              alt=""
              empty={`Video for step ${index}`}
              badge={[two(index), spaced(step.atLabel)].filter(Boolean).join(" · ")}
              tag={BRANCH_LABEL[step.branch]}
            />
            <div className={styles.text}>
              {isSplit ? <p className={styles.split}>One meal, two endings. The steps below are for kids, then adults.</p> : null}
              {!step.atLabel && step.beforeLabel ? <p className="kicker">{step.beforeLabel}</p> : null}
              <h1 className={styles.stepTitle}>{step.title}</h1>
              {step.body ? <p className={styles.stepBody}>{step.body}</p> : null}

              {step.timerMinutes ? (
                timer && timer.stepIndex === index ? (
                  <div className={timerDone ? `${styles.timer} ${styles.timerDone}` : styles.timer} role="timer" aria-live="polite">
                    <span className={styles.timerTime}>{timerDone ? "Time’s up" : mmss(remaining)}</span>
                    <button className="btn btn-ghost btn-small" onClick={() => setTimer(null)}>
                      {timerDone ? "Dismiss" : "Cancel"}
                    </button>
                  </div>
                ) : (
                  <button className={`btn btn-ghost ${styles.timerStart}`} onClick={() => startTimer(index, step.timerMinutes!)}>
                    Timer <span className="mono">{step.timerMinutes}:00</span>
                  </button>
                )
              ) : null}
            </div>
          </section>
        ) : (
          <section className={`${styles.section} ${styles.doneScreen}`}>
            <p className="kicker">{dinner ? `Dinner at ${dinner}` : "Dinner"}</p>
            <h1 className={styles.title}>How did it go?</h1>
            <p className={styles.dek}>Text us one word. It helps us pick what to send next.</p>
            <div className={styles.rate}>
              {(
                [
                  ["LOVED", "Loved it"],
                  ["FINE", "Fine"],
                  ["NOT AGAIN", "Not again"],
                ] as const
              ).map(([word, label]) =>
                data.ratePhone ? (
                  <a key={word} className="btn btn-ghost" href={`sms:${data.ratePhone}?&body=${encodeURIComponent(word)}`}>
                    {label}
                  </a>
                ) : (
                  <span key={word} className={`btn btn-ghost ${styles.rateStatic}`}>
                    {label}
                  </span>
                ),
              )}
            </div>
            {data.mode === "demo" ? (
              <a className="btn" href="/">
                Get Tonight by text
              </a>
            ) : null}
          </section>
        )}
      </main>

      {nextMedia && isVideoUrl(nextMedia) ? (
        <video className={styles.preload} src={nextMedia} preload="auto" muted playsInline aria-hidden="true" />
      ) : null}

      <nav className={styles.nav}>
        {index > 0 ? (
          <button className="btn btn-ghost" onClick={() => go(index - 1)} aria-label="Previous step">
            Back
          </button>
        ) : null}
        {index < doneIndex ? (
          <button className="btn" onClick={() => go(index + 1)}>
            {nextLabel}
          </button>
        ) : null}
      </nav>
    </div>
  );
}

function IngredientList({ title, items }: { title: string; items: CookData["ingredients"] }) {
  if (!items.length) return null;
  return (
    <div>
      <h2 className={styles.listTitle}>{title}</h2>
      <ul className={styles.list}>
        {items.map((i, n) => (
          <li key={n}>
            <span>{i.name}</span>
            {i.quantity ? <span className={styles.qty}>{i.quantity}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
