import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { UPLOAD_DIR } from "./db";
import { FILE_RE } from "./filenames";

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

function sniff(b: Buffer): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") return "webp";
  return null;
}

export const MIME: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
export { FILE_RE } from "./filenames";

// 이미지(JPEG/PNG/WebP)만 저장. 실패 시 null
export async function savePhoto(file: File, dir: string = UPLOAD_DIR): Promise<string | null> {
  if (!file || file.size === 0 || file.size > MAX_PHOTO_BYTES) return null;
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = sniff(buf);
  if (!ext) return null;
  const name = `${crypto.randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(dir, name), buf);
  return name;
}

export function removePhotoFile(name: string, dir: string = UPLOAD_DIR) {
  if (!FILE_RE.test(name)) return;
  fs.rmSync(path.join(dir, name), { force: true });
}
