import Link from "next/link";
import { CONSENT_TEXT } from "@/lib/copy";
import { supportEmail } from "@/lib/env";
import SignupForm from "./signup-form";
import styles from "./home.module.css";

const DAY: Array<[string, string, React.ReactNode]> = [
  ["8:00 am", "Tonight's issue arrives", "A photo of the dish and a few lines about it."],
  ["Reply", "COOK, then a time", "Tell us when you want to eat, like 6:30."],
  [
    "Dinner",
    "Cook one step at a time",
    <>
      Each step has a 6-second video. <Link href="/cook/demo">See an example</Link>
    </>,
  ],
  ["Kids?", "One meal, two endings", "The last step splits into a kids version and an adults version."],
  ["After", "How did it go?", "Reply LOVED, FINE or NOT AGAIN. It shapes what we send next."],
];

export default function Home() {
  const email = supportEmail();
  return (
    <main className={styles.page}>
      <header className={styles.masthead}>
        <h1 className={styles.wordmark}>Tonight</h1>
        <p className={styles.tagline}>One dinner by text, every weekday.</p>
      </header>

      <p className={styles.lede}>
        Every weekday at 8am we text you one dish. Reply COOK and tell us what time you want to eat, and we send you the
        steps in order. You never have to open a recipe site.
      </p>

      <ol className={styles.day}>
        {DAY.map(([time, title, detail]) => (
          <li key={title}>
            <span className={styles.time}>{time}</span>
            <span className={styles.what}>
              <strong>{title}</strong>
              <span>{detail}</span>
            </span>
          </li>
        ))}
      </ol>

      <section className={styles.card} aria-labelledby="signup-title">
        <h2 id="signup-title" className={styles.cardTitle}>
          Sign up
        </h2>
        <SignupForm consentText={CONSENT_TEXT} />
      </section>

      <footer className={styles.footer}>
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
        {email ? <a href={`mailto:${email}`}>{email}</a> : null}
        <span>Text HELP for help, STOP to cancel.</span>
      </footer>
    </main>
  );
}
