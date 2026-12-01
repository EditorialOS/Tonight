"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./simulator.module.css";

interface SimReader {
  id: string;
  phone: string;
  timezone: string;
  has_kids: boolean;
  opt_in_source: string | null;
  opted_out_at: string | null;
}
interface SimDish {
  id: string;
  title: string;
  publish_date: string;
}
interface Msg {
  id: string;
  direction: "inbound" | "outbound";
  body: string;
  media_url: string | null;
  kind: string;
  status: string;
  created_at: string;
}

const QUICK = ["COOK", "6:30", "COOK 7pm", "LOVED", "FINE", "NOT AGAIN", "HELP", "STOP", "START"];

const isVideo = (url: string) => /\.(mp4|mov|webm|m4v)(\?|$)/i.test(url);

function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/\S+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noreferrer">
            {p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export default function Simulator() {
  const [readers, setReaders] = useState<SimReader[]>([]);
  const [dishes, setDishes] = useState<SimDish[]>([]);
  const [dryRun, setDryRun] = useState(true);
  const [phone, setPhone] = useState("");
  const [dishId, setDishId] = useState("");
  const [thread, setThread] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newKids, setNewKids] = useState(true);
  const end = useRef<HTMLDivElement>(null);

  const call = useCallback(async (payload: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      if (data.thread) setThread(data.thread);
      return data;
    } catch (err) {
      setError((err as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    fetch("/api/admin/simulate")
      .then((r) => r.json())
      .then((data) => {
        setReaders(data.readers ?? []);
        setDishes(data.dishes ?? []);
        setDryRun(Boolean(data.dryRun));
        if (data.readers?.[0]) setPhone(data.readers[0].phone);
      })
      .catch(() => setError("Couldn't load readers. Is the database set up?"));
  }, []);

  useEffect(() => {
    if (phone) call({ action: "thread", phone });
  }, [phone, call]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [thread]);

  async function createReader() {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const data = await call({ action: "create_reader", timezone: tz, has_kids: newKids });
    if (data?.reader) {
      setReaders((r) => [data.reader, ...r]);
      setPhone(data.reader.phone);
    }
  }

  async function send(body: string) {
    if (!body.trim() || !phone) return;
    setText("");
    await call({ action: "text", phone, body });
  }

  const current = readers.find((r) => r.phone === phone);

  return (
    <div className={styles.wrap}>
      <div className={styles.side}>
        <h1 className={styles.h1}>Text simulator</h1>
        <p className="muted small">
          Runs the real logic. Replies are logged as <em>simulated</em> and never sent, even when Twilio is live.
          {dryRun ? " Texts are in test mode site-wide right now." : ""}
        </p>

        <label className="field">
          <span>Reader</span>
          <select value={phone} onChange={(e) => setPhone(e.target.value)}>
            {readers.length === 0 ? <option value="">No readers yet</option> : null}
            {readers.map((r) => (
              <option key={r.id} value={r.phone}>
                {r.opt_in_source === "simulator" ? "Test reader " : ""}
                {r.phone} · {r.timezone.split("/").pop()?.replace(/_/g, " ")}
                {r.has_kids ? " · kids" : ""}
                {r.opted_out_at ? " · STOPPED" : ""}
              </option>
            ))}
          </select>
        </label>

        <div className={styles.inline}>
          <button className="btn btn-ghost btn-small" onClick={createReader} disabled={busy}>
            + Test reader
          </button>
          <label className={styles.check}>
            <input type="checkbox" checked={newKids} onChange={(e) => setNewKids(e.target.checked)} /> with kids
          </label>
        </div>

        <label className="field">
          <span>Issue</span>
          <select value={dishId} onChange={(e) => setDishId(e.target.value)}>
            <option value="">Today&rsquo;s dish for this reader</option>
            {dishes.map((d) => (
              <option key={d.id} value={d.id}>
                {d.publish_date} · {d.title}
              </option>
            ))}
          </select>
        </label>
        <button className="btn btn-small" disabled={busy || !phone} onClick={() => call({ action: "issue", phone, dishId })}>
          Send the 8am issue
        </button>

        {current?.opt_in_source === "simulator" ? (
          <button className="btn btn-ghost btn-small" disabled={busy} onClick={() => call({ action: "reset", phone })}>
            Reset this reader
          </button>
        ) : null}

        {error ? <p className="error">{error}</p> : null}
      </div>

      <div className={styles.phone}>
        <div className={styles.screen}>
          {thread.length === 0 ? (
            <p className={styles.empty}>Send the 8am issue, then reply COOK.</p>
          ) : (
            thread.map((m) => (
              <div key={m.id} className={m.direction === "inbound" ? styles.me : styles.them}>
                {m.media_url ? (
                  isVideo(m.media_url) ? (
                    <video className={styles.mms} src={m.media_url} muted autoPlay loop playsInline />
                  ) : (
                    <img className={styles.mms} src={m.media_url} alt="" />
                  )
                ) : null}
                <div className={styles.bubble}>
                  <Linkified text={m.body} />
                </div>
                {m.kind === "twilio_auto" ? <span className={styles.meta}>sent by Twilio</span> : null}
                {m.status === "blocked" ? <span className={styles.meta}>blocked: no opt-in</span> : null}
              </div>
            ))
          )}
          <div ref={end} />
        </div>
        <div className={styles.quick}>
          {QUICK.map((q) => (
            <button key={q} className={styles.chip} onClick={() => send(q)} disabled={busy || !phone}>
              {q}
            </button>
          ))}
        </div>
        <form
          className={styles.compose}
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
        >
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Text message" disabled={!phone} />
          <button className="btn btn-small" disabled={busy || !text.trim() || !phone}>
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
