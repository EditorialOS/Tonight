import type { Metadata } from "next";
import Link from "next/link";
import { supportEmail } from "@/lib/env";
import styles from "../legal.module.css";

export const metadata: Metadata = { title: "Terms · Tonight" };

// Carriers review this page when you register your texting campaign (A2P 10DLC).
// It's a starting point, not legal advice. Have someone qualified review it.
export default function Terms() {
  const email = supportEmail() || "[your support email]";
  return (
    <main className={styles.page}>
      <Link href="/" className={styles.back}>
        ← Tonight
      </Link>
      <h1>Terms</h1>

      <h2>Tonight text messages</h2>
      <ul>
        <li>
          <strong>Program:</strong> Tonight sends one dinner idea by text each weekday at 8am in your time zone. On days you
          reply COOK, we also send cooking reminders and a link to step-by-step instructions.
        </li>
        <li>
          <strong>How you join:</strong> by entering your mobile number on our signup page and ticking the consent box.
        </li>
        <li>
          <strong>Message frequency varies:</strong> about 1 message each weekday, and up to about 10 on days you cook.
        </li>
        <li>
          <strong>Message and data rates may apply.</strong>
        </li>
        <li>
          <strong>To stop:</strong> reply STOP at any time. You&rsquo;ll get one confirmation and no further messages. Reply
          START to rejoin.
        </li>
        <li>
          <strong>For help:</strong> reply HELP, or email {email}.
        </li>
        <li>Carriers are not liable for delayed or undelivered messages.</li>
        <li>Consent to receive texts is not a condition of any purchase.</li>
      </ul>

      <h2>Using Tonight</h2>
      <p>
        Recipes are for home cooking. Check ingredients for allergies, and use care with heat and knives. Cook pages are
        private links meant for you; please don&rsquo;t share them publicly.
      </p>

      <h2>Contact</h2>
      <p>{email}</p>
    </main>
  );
}
