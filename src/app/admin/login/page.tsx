import type { Metadata } from "next";
import styles from "../admin.module.css";

export const metadata: Metadata = { title: "Tonight admin", robots: { index: false } };

const ERRORS: Record<string, string> = {
  wrong: "That password isn't right.",
  unset: "Set ADMIN_PASSWORD in your environment variables first (see SETUP.md).",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className={styles.login}>
      <h1 className={styles.h1}>Tonight admin</h1>
      <form action="/api/admin/login" method="post" style={{ display: "grid", gap: 14 }}>
        <label className="field">
          <span>Password</span>
          <input name="password" type="password" autoComplete="current-password" autoFocus required />
        </label>
        {error && ERRORS[error] ? <p className="error">{ERRORS[error]}</p> : null}
        <button className="btn btn-block">Sign in</button>
      </form>
    </main>
  );
}
