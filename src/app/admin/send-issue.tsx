"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** "Send…" on a dish row: a test to one phone, or the real thing to everyone. */
export default function SendIssue({
  dishId,
  defaultPhone,
  readerCount,
}: {
  dishId: string;
  defaultPhone: string;
  readerCount: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(defaultPhone);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function send(all: boolean) {
    if (all && !window.confirm(`Send this issue to all ${readerCount} readers now? Each reader gets it once.`)) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/admin/send-issue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dishId, phone, all }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Send failed");
      const parts = [
        data.sent && `${data.sent} sent`,
        data.simulated && `${data.simulated} simulated`,
        data.duplicate && `${data.duplicate} already had it`,
        data.blocked && `${data.blocked} blocked`,
        data.failed && `${data.failed} failed`,
      ].filter(Boolean);
      setNote({ ok: !data.failed, text: parts.join(", ") || "Nothing to send" });
      router.refresh();
    } catch (err) {
      setNote({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button className="btn btn-ghost btn-small" onClick={() => setOpen(true)}>
        Send…
      </button>
    );
  }

  return (
    <div style={{ display: "grid", gap: 8, width: "100%", maxWidth: 360 }}>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Your phone"
          style={{ minHeight: 36, padding: "6px 10px", fontSize: 15 }}
        />
        <button className="btn btn-small" disabled={busy || !phone} onClick={() => send(false)}>
          Test
        </button>
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
        <button className="btn btn-accent btn-small" disabled={busy || readerCount === 0} onClick={() => send(true)}>
          Send to all {readerCount}
        </button>
        <button className="btn btn-ghost btn-small" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>
      {note ? <p className={note.ok ? "notice" : "error"} style={{ margin: 0, fontSize: 14 }}>{note.text}</p> : null}
    </div>
  );
}
