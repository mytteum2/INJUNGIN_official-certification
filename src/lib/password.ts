import crypto from "node:crypto";

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 64);
  return `${salt.toString("hex")}:${h.toString("hex")}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [s, h] = stored.split(":");
  if (!s || !h) return false;
  const calc = crypto.scryptSync(pw, Buffer.from(s, "hex"), 64);
  const exp = Buffer.from(h, "hex");
  return exp.length === calc.length && crypto.timingSafeEqual(calc, exp);
}

export function identityHash(name: string, birth: string, phone: string): string {
  return crypto
    .createHash("sha256")
    .update(`${name.trim()}|${birth}|${phone.replace(/\D/g, "")}`)
    .digest("hex");
}
