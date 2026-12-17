import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { get, run } from "./db";

const COOKIE = "iw_session";
const TTL_MS = 1000 * 60 * 60 * 24 * 14;

export { hashPassword, verifyPassword, identityHash } from "./password";

export type Role = "admin" | "contractor" | "user";

export type User = {
  id: number;
  email: string;
  role: Role;
  real_name: string | null;
  company: string;
  trade: string;
  verified_at: string | null;
};

const sha = (v: string) => crypto.createHash("sha256").update(v).digest("hex");

export async function createSession(userId: number) {
  const token = crypto.randomBytes(32).toString("hex");
  const expires = Date.now() + TTL_MS;
  run("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)", sha(token), userId, expires);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "0",
    path: "/",
    expires: new Date(expires),
  });
}

export async function destroySession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) run("DELETE FROM sessions WHERE token_hash = ?", sha(t));
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  return (
    get<User>(
      `SELECT u.id, u.email, u.role, u.real_name, u.company, u.trade, u.verified_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
      sha(t),
      Date.now(),
    ) ?? null
  );
}

export async function requireUser(): Promise<User> {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}

// 실명인증을 마친 계정만 글/댓글 작성 가능
export async function requireVerified(): Promise<User> {
  const u = await requireUser();
  if (!u.verified_at) redirect("/verify");
  return u;
}

// 시공 기록 작성은 실명인증을 마친 업체 회원만 가능
export async function requireContractor(): Promise<User> {
  const u = await requireVerified();
  if (u.role !== "contractor") redirect("/");
  return u;
}

export async function requireAdmin(): Promise<User> {
  const u = await currentUser();
  if (!u || u.role !== "admin") redirect("/");
  return u;
}
