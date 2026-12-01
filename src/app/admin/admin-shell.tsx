import Link from "next/link";
import styles from "./admin.module.css";

export default function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.page}>
      <header className={styles.bar}>
        <Link href="/admin" className={styles.brand}>
          Tonight<em>admin</em>
        </Link>
        <Link href="/admin" className={styles.navLink}>
          Dishes
        </Link>
        <Link href="/admin/simulator" className={styles.navLink}>
          Simulator
        </Link>
        <Link href="/" className={styles.navLink}>
          Signup page
        </Link>
        <form action="/api/admin/logout" method="post">
          <button className={styles.linkButton}>Sign out</button>
        </form>
      </header>
      {children}
    </div>
  );
}
