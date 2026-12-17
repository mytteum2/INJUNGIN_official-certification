import { currentUser } from "@/lib/auth";
import { savePhoto } from "@/lib/photos";

// 에디터 본문 이미지 업로드: 실명인증을 마친 업체 회원만 가능
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user || user.role !== "contractor" || !user.verified_at) {
    return Response.json({ error: "권한이 없습니다." }, { status: 403 });
  }
  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) return Response.json({ error: "파일이 없습니다." }, { status: 400 });
  const name = await savePhoto(file);
  if (!name) return Response.json({ error: "JPG/PNG/WebP 10MB 이하 이미지만 가능합니다." }, { status: 400 });
  return Response.json({ url: `/uploads/${name}` });
}
