import Link from "next/link";

export default function Page() {
  return (
    <div className="card">
      <h1>비밀번호 찾기</h1>
      <p>비밀번호 재설정을 위한 본인 확인 및 발송 서비스가 아직 설정되지 않았습니다.</p>
      <p className="muted">서비스 연동 전에는 비밀번호를 재설정할 수 없습니다.</p>
      <Link href="/login">로그인으로 돌아가기</Link>
    </div>
  );
}
