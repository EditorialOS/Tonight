import { ADMIN_COOKIE } from "@/lib/admin-auth";

export async function POST() {
  const res = new Response(null, { status: 303, headers: { Location: "/admin/login" } });
  res.headers.append("Set-Cookie", `${ADMIN_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return res;
}
