import Link from 'next/link';
import { SignupForm } from '@/components/signup-form';
import { SocialLoginButtons, type SocialProviderAvailability } from '@/components/social-login-buttons';

const socialProviders: SocialProviderAvailability = {
  naver: Boolean(process.env.NAVER_CLIENT_ID && process.env.NAVER_CLIENT_SECRET),
  kakao: Boolean(process.env.KAKAO_CLIENT_ID && process.env.KAKAO_CLIENT_SECRET),
  google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
};

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <>
      <h1>회원가입</h1>
      <p>가입할 아이디와 이메일 또는 휴대폰을 인증해 주세요.</p>
      {error === 'social-consent-required' && <p className="notice" role="alert">SNS로 가입하려면 필수 약관에 동의해 주세요.</p>}
      {error === 'social-account-link' && <p className="notice" role="alert">이미 가입된 이메일입니다. 기존 계정으로 로그인해 주세요.</p>}
      {process.env.DATABASE_URL && process.env.AUTH_SECRET
        ? <><SignupForm /><SocialLoginButtons available={socialProviders} mode="signup" /></>
        : <p className="notice">회원가입에는 DB와 인증 설정이 필요합니다.</p>}
      <p className="muted">약관 및 개인정보 처리방침은 현재 판매자·법률 검토 전 초안입니다.</p>
      <Link href="/login">이미 계정이 있으신가요? 로그인 →</Link>
    </>
  );
}
