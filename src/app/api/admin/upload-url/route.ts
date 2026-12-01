// Hands the admin page a one-time upload link, so big videos go straight
// from the browser to Supabase Storage (Vercel caps request bodies at ~4.5 MB).

import { randomUUID } from "node:crypto";
import { adminGuard } from "@/lib/admin-auth";
import { db, MEDIA_BUCKET } from "@/lib/supabase";
import { supabaseConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
};

export async function POST(req: Request) {
  const denied = await adminGuard();
  if (denied) return denied;

  const { contentType } = await req.json();
  const ext = EXT[String(contentType)];
  if (!ext) {
    return Response.json({ error: "Use a JPEG, PNG, WebP or GIF photo, or an MP4 / MOV video." }, { status: 400 });
  }

  const month = new Date().toISOString().slice(0, 7);
  const path = `dishes/${month}/${randomUUID()}.${ext}`;
  const storage = db().storage.from(MEDIA_BUCKET);

  const { data, error } = await storage.createSignedUploadUrl(path);
  if (error || !data) {
    return Response.json({ error: error?.message ?? "Couldn't create upload link" }, { status: 500 });
  }

  const { url, publishableKey } = supabaseConfig();
  return Response.json({
    path: data.path,
    token: data.token,
    publicUrl: storage.getPublicUrl(data.path).data.publicUrl,
    supabaseUrl: url,
    publishableKey,
  });
}
