import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { verifyIdentity } from "../actions";

export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const user = await requireUser();
  if (user.verified_at) redirect("/");
  const { e } = await searchParams;
  const mock = process.env.NODE_ENV !== "production" || process.env.ALLOW_MOCK_IDENTITY === "1";
  return (
    <form action={verifyIdentity} className="card" style={{ maxWidth: 420, margin: "0 auto" }}>
      <h1>실명인증</h1>
      {mock && (
        <div className="note">
          개발용 모의 인증입니다. 실제 서비스에서는 본인인증 업체(PASS, PortOne 등)의 서버 검증 결과로 교체해야 합니다.
        </div>
      )}
      {e && <div className="err">{e}</div>}
      <label>실명</label><input name="name" required />
      <label>생년월일</label><input name="birth" type="date" required />
      <label>휴대폰 번호</label><input name="phone" inputMode="tel" required />
      <p className="inline"><button>인증 완료</button><a href="/">나중에 하기</a></p>
      <p className="muted">실명인증 전에는 기록을 열람만 할 수 있고, 시공 기록 작성과 댓글 작성은 인증 후 가능합니다.</p>
    </form>
  );
}
