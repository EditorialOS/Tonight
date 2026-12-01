import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin-auth";
import AdminShell from "../admin-shell";
import Simulator from "./simulator";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Simulator · Tonight admin", robots: { index: false } };

export default async function SimulatorPage() {
  await requireAdmin();
  return (
    <AdminShell>
      <Simulator />
    </AdminShell>
  );
}
