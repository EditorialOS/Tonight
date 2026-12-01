import { ADMIN_COOKIE, checkPassword, newSessionValue } from "@/lib/admin-auth";

export async function POST(req: Request) {
  const form = await req.formData();
  const password = String(form.get("password") ?? "");
  const url = new URL(req.url);

  if (!process.env.ADMIN_PASSWORD) {
    return Response.redirect(new URL("/admin/login?error=unset", url), 303);
  }
  if (!checkPassword(password)) {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return Response.redirect(new URL("/admin/login?error=wrong", url), 303);
  }

  const res = new Response(null, { status: 303, headers: { Location: "/admin" } });
  const secure = url.protocol === "https:" ? "; Secure" : "";
  res.headers.append(
    "Set-Cookie",
    `${ADMIN_COOKIE}=${newSessionValue()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${secure}`,
  );
  return res;
}
