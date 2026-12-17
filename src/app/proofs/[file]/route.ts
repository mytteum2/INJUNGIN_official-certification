import fs from "node:fs";
import path from "node:path";
import { currentUser } from "@/lib/auth";
import { PROOF_DIR } from "@/lib/db";
import { FILE_RE, MIME } from "@/lib/photos";

export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const user = await currentUser();
  if (user?.role !== "admin") return new Response("Forbidden", { status: 403 });
  const { file } = await ctx.params;
  const m = FILE_RE.exec(file);
  const p = path.join(PROOF_DIR, file);
  if (!m || !fs.existsSync(p)) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(fs.readFileSync(p)), {
    headers: { "Content-Type": MIME[m[1]], "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" },
  });
}
