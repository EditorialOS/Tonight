import { adminGuard } from "@/lib/admin-auth";
import { sendIssueNow } from "@/lib/issue";
import { normalizeUsPhone } from "@/lib/phone";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Send a dish's issue now: to one opted-in phone (a test), or to every reader. */
export async function POST(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;

  const { dishId, phone, all } = await req.json();
  if (!dishId) return Response.json({ error: "Missing dish" }, { status: 400 });

  if (all === true) {
    return Response.json(await sendIssueNow(dishId, "all"));
  }

  const to = normalizeUsPhone(String(phone ?? ""));
  if (!to) return Response.json({ error: "Enter a US mobile number." }, { status: 400 });
  const result = await sendIssueNow(dishId, { phone: to });
  if (result.blocked) {
    return Response.json(
      { ...result, error: "That number hasn't opted in. Sign it up on the home page first." },
      { status: 400 },
    );
  }
  return Response.json(result);
}
