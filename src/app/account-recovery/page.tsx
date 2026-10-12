import Link from 'next/link';
import { RecoveryForm } from '@/components/recovery-form';

export default function AccountRecoveryPage() {
  return (
    <>
      <h1>계정 찾기</h1>
      <p>가입 시 인증한 이메일 또는 휴대폰으로 본인 확인을 진행합니다.</p>
      {process.env.DATABASE_URL && process.env.AUTH_SECRET
        ? <RecoveryForm />
        : <p className="notice">계정 복구에는 DB와 인증 설정이 필요합니다.</p>}
      <Link href="/login">로그인으로 돌아가기 →</Link>
    </>
  );
}
