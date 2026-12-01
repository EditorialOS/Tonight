import type { Metadata } from "next";
import Link from "next/link";
import { supportEmail } from "@/lib/env";
import styles from "../legal.module.css";

export const metadata: Metadata = { title: "Privacy · Tonight" };

// Carriers require the line about never sharing mobile numbers for marketing.
// It's a starting point, not legal advice. Have someone qualified review it.
export default function Privacy() {
  const email = supportEmail() || "[your support email]";
  return (
    <main className={styles.page}>
      <Link href="/" className={styles.back}>
        ← Tonight
      </Link>
      <h1>Privacy</h1>

      <h2>What we collect</h2>
      <ul>
        <li>Your mobile number, time zone, household size, and whether kids are at the table.</li>
        <li>When and how you agreed to receive texts.</li>
        <li>The texts you send us (like COOK, a dinner time, or a rating) and the texts we send you.</li>
      </ul>

      <h2>How we use it</h2>
      <p>
        Only to run Tonight: to send your daily dish at the right local time, pace your cooking texts, and learn which
        dishes people love.
      </p>

      <h2>Sharing</h2>
      <p>
        <strong>
          We do not sell, rent, or share your mobile number or text-messaging consent with third parties or affiliates for
          their marketing or promotional purposes.
        </strong>{" "}
        We use service providers to deliver texts (Twilio) and store data (Supabase, Vercel); they process it only on our
        behalf.
      </p>

      <h2>Your choices</h2>
      <p>
        Reply STOP to any text to stop messages. To have your data deleted, email {email}.
      </p>
    </main>
  );
}
