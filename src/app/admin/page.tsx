import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/supabase";
import { ConfigError, isDryRun, siteUrl, supportEmail } from "@/lib/env";
import { shortDate } from "@/lib/time";
import { prettyPhone } from "@/lib/phone";
import { isVideoUrl } from "@/lib/cook";
import type { MessageRow } from "@/lib/types";
import AdminShell from "./admin-shell";
import SendIssue from "./send-issue";
import styles from "./admin.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tonight admin", robots: { index: false } };

function ago(iso: string): string {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

const GOOD = new Set(["delivered", "sent", "received", "read", "simulated", "by_twilio"]);
const BAD = new Set(["failed", "undelivered", "blocked"]);

export default async function AdminHome() {
  await requireAdmin();

  let supabase;
  try {
    supabase = db();
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err;
    return (
      <AdminShell>
        <h1 className={styles.h1}>Almost there</h1>
        <p className="error">{err.message}</p>
      </AdminShell>
    );
  }

  const activeReaders = supabase
    .from("readers")
    .select("id", { count: "exact", head: true })
    .not("opt_in_at", "is", null)
    .is("opted_out_at", null)
    .or("opt_in_source.is.null,opt_in_source.neq.simulator");

  const [dishes, active, optedOut, messages] = await Promise.all([
    supabase
      .from("dishes")
      .select("id, title, publish_date, total_minutes, hero_media_url, steps(count)")
      .order("publish_date", { ascending: false })
      .limit(60),
    activeReaders,
    supabase.from("readers").select("id", { count: "exact", head: true }).not("opted_out_at", "is", null),
    supabase
      .from("messages")
      .select("id, direction, phone, body, kind, status, error, created_at")
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  if (dishes.error) {
    return (
      <AdminShell>
        <h1 className={styles.h1}>Database not ready</h1>
        <p className="error">{dishes.error.message}</p>
        <p className={styles.lede}>Did you run the migration in the Supabase SQL editor? See SETUP.md, step 2.</p>
      </AdminShell>
    );
  }

  const dryRun = isDryRun();
  const defaultPhone = process.env.ADMIN_PHONE ?? "";

  return (
    <AdminShell>
      <div className={styles.grid}>
        <div className={styles.stat}>
          <span className={styles.statLabel}>Readers</span>
          <span className={styles.statValue}>{active.count ?? 0}</span>
          <span className="muted small">{optedOut.count ?? 0} opted out</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statLabel}>Texts</span>
          <span className={`${styles.statValue} ${dryRun ? styles.statWarn : styles.statOk}`}>
            {dryRun ? "Test mode" : "Live"}
          </span>
          <span className="muted small">{dryRun ? "Nothing is really sent" : "Sending through Twilio"}</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statLabel}>Scheduler</span>
          <span className={`${styles.statValue} ${process.env.CRON_SECRET ? styles.statOk : styles.statWarn}`}>
            {process.env.CRON_SECRET ? "Ready" : "No secret"}
          </span>
          <span className="muted small">{process.env.CRON_SECRET ? "Issues go out at 8am local" : "Set CRON_SECRET"}</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statLabel}>Site</span>
          <span className={styles.statValue} style={{ fontSize: 15, wordBreak: "break-all" }}>
            {siteUrl()}
          </span>
          <span className="muted small">{supportEmail() || "Set SUPPORT_EMAIL"}</span>
        </div>
      </div>

      <div className={styles.inline} style={{ marginTop: 32, justifyContent: "space-between" }}>
        <h1 className={styles.h1} style={{ margin: 0 }}>
          Dishes
        </h1>
        <Link className="btn btn-accent btn-small" href="/admin/dishes/new">
          New dish
        </Link>
      </div>

      {dishes.data.length === 0 ? (
        <p className={styles.empty} style={{ marginTop: 16 }}>
          No dishes yet. Add one, then send it to yourself.
        </p>
      ) : (
        <div>
          {dishes.data.map((d) => {
            const steps = (d.steps as unknown as Array<{ count: number }>)?.[0]?.count ?? 0;
            return (
              <div key={d.id} className={styles.row}>
                {d.hero_media_url && !isVideoUrl(d.hero_media_url) ? (
                  <img className={styles.thumb} src={d.hero_media_url} alt="" />
                ) : (
                  <div className={styles.thumb} />
                )}
                <div>
                  <Link className={styles.rowTitle} href={`/admin/dishes/${d.id}`}>
                    {d.title}
                  </Link>
                  <div className={styles.rowMeta}>
                    {shortDate(d.publish_date)} · {steps} steps{d.total_minutes ? ` · ${d.total_minutes} min` : ""}
                  </div>
                </div>
                <div className={styles.rowActions}>
                  <Link className="btn btn-ghost btn-small" href={`/admin/dishes/${d.id}`}>
                    Edit
                  </Link>
                  <Link className="btn btn-ghost btn-small" href={`/admin/dishes/${d.id}/preview`}>
                    Preview
                  </Link>
                  <SendIssue dishId={d.id} defaultPhone={defaultPhone} readerCount={active.count ?? 0} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <h2 className={styles.h2}>Message log</h2>
      <p className={styles.lede}>Every text in and out, newest first.</p>
      {messages.data?.length ? (
        <div className={styles.logWrap}>
          <table className={styles.log}>
            <thead>
              <tr>
                <th>When</th>
                <th></th>
                <th>Phone</th>
                <th>Text</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(messages.data as MessageRow[]).map((m) => (
                <tr key={m.id}>
                  <td className="muted">{ago(m.created_at)}</td>
                  <td title={m.direction}>{m.direction === "inbound" ? "←" : "→"}</td>
                  <td>{prettyPhone(m.phone)}</td>
                  <td>
                    <span className="muted small">{m.kind}</span>
                    <br />
                    {m.body}
                    {m.error ? (
                      <>
                        <br />
                        <span className="error small">{m.error}</span>
                      </>
                    ) : null}
                  </td>
                  <td>
                    <span
                      className={`${styles.status} ${BAD.has(m.status) ? styles.statusBad : GOOD.has(m.status) ? styles.statusGood : ""}`}
                    >
                      {m.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={styles.empty}>No messages yet.</p>
      )}
    </AdminShell>
  );
}
