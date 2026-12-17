import Link from "next/link";
import { register } from "../actions";
import PasswordInput from "@/components/PasswordInput";

export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; type?: string }> }) {
  const { e, type } = await searchParams;
  const role = type === "contractor" ? "contractor" : type === "user" ? "user" : null;
  if (!role) {
    return (
      <div style={{ maxWidth: 520, margin: "0 auto" }}>
        <h1>회원가입</h1>
        <Link href="/register?type=contractor" className="card" style={{ display: "block" }}>
          <strong>업체 회원</strong>
          <div className="muted">인테리어업자 · 전문 시공업자. 시공 이력/A/S 기록을 작성합니다.</div>
        </Link>
        <Link href="/register?type=user" className="card" style={{ display: "block" }}>
          <strong>일반 회원</strong>
          <div className="muted">시공 이력을 열람하고 댓글을 남깁니다.</div>
        </Link>
      </div>
    );
  }
  const contractor = role === "contractor";
  return (
    <form action={register} className="card" style={{ maxWidth: 420, margin: "0 auto" }}>
      <h1>{contractor ? "업체 회원 가입" : "일반 회원 가입"}</h1>
      <p className="muted">
        실명인증은 나중에 해도 되지만, {contractor ? "시공 기록 및 댓글 작성" : "댓글 작성"}에는 실명인증이 필요합니다.
      </p>
      {e && <div className="err">{e}</div>}
      <input type="hidden" name="role" value={role} />
      <label>이메일</label><input name="email" type="email" required autoComplete="email" />
      <label htmlFor="password">비밀번호 (8자 이상)</label><PasswordInput autoComplete="new-password" minLength={8} />
      {contractor && (
        <>
          <label>상호(업체명)</label><input name="company" required />
          <label>전문 분야 (예: 종합인테리어, 타일, 도배, 전기)</label><input name="trade" />
        </>
      )}
      <p className="inline"><button>가입하기</button><Link href="/register">유형 다시 선택</Link></p>
    </form>
  );
}
