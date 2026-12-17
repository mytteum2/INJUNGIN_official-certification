import { login } from "../actions";
import PasswordInput from "@/components/PasswordInput";
import Link from "next/link";

export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; changed?: string; withdrawn?: string; proof_pending?: string }> }) {
  const { e, changed, withdrawn, proof_pending } = await searchParams;
  return (
    <form action={login} className="card" style={{ maxWidth: 420, margin: "0 auto" }}>
      <h1>로그인</h1>
      {e && <div className="err">{e}</div>}
      {changed === "1" && <p className="note">비밀번호가 변경되었습니다. 다시 로그인해 주세요.</p>}
      {withdrawn === "1" && (proof_pending === "1"
        ? <p className="err">계정은 탈퇴 처리되었으나 일부 증빙 파일 삭제에 실패했습니다. 자동 재시도하며 관리자 확인이 필요합니다.</p>
        : <p className="note">회원 탈퇴가 완료되었습니다.</p>)}
      <label>이메일</label><input name="email" type="email" required autoComplete="email" />
      <label htmlFor="password">비밀번호</label><PasswordInput autoComplete="current-password" />
      <p><button>로그인</button></p>
      <Link href="/forgot-password">비밀번호 찾기</Link>
    </form>
  );
}
