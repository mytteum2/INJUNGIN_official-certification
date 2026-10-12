import Link from 'next/link';
import { LoginForm } from '@/components/auth-form';
import { SocialLoginButtons, type SocialProviderAvailability } from '@/components/social-login-buttons';
const socialProviders: SocialProviderAvailability = {
  naver: Boolean(process.env.NAVER_CLIENT_ID && process.env.NAVER_CLIENT_SECRET),
  kakao: Boolean(process.env.KAKAO_CLIENT_ID && process.env.KAKAO_CLIENT_SECRET),
  google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
};
export default async function Page({ searchParams }: { searchParams: Promise<{ registered?: string; error?: string; callbackUrl?: string }> }) {
  const { registered, error, callbackUrl: requestedCallbackUrl } = await searchParams;
  const callbackUrl = requestedCallbackUrl?.startsWith('/') &&
    !requestedCallbackUrl.startsWith('//') &&
    !requestedCallbackUrl.includes('\\')
    ? requestedCallbackUrl
    : '/mypage';
  return <>
    <h1>로그인</h1>
    <p>제주의 맛을 함께 나누세요.</p>
    {registered === '1' && <p className="notice" role="status">회원가입이 완료되었습니다. 아이디 또는 연락처와 비밀번호로 로그인해 주세요.</p>}
    {error === 'social-account-link' && <p className="notice" role="alert">이 이메일로 가입한 계정이 있습니다. 기존 로그인 방식으로 로그인해 주세요. 보안을 위해 이메일이 같다는 이유만으로 SNS 계정을 자동 연결하지 않습니다.</p>}
    {error === 'OAuthCallback' && <p className="notice" role="alert">SNS 로그인을 완료하지 못했습니다. 설정을 확인하거나 잠시 후 다시 시도해 주세요.</p>}
    {error === 'admin-password-required' && <p className="notice" role="alert">관리자·직원 계정은 비밀번호와 등록된 휴대폰 SMS 인증으로 로그인해 주세요.</p>}
    {process.env.DATABASE_URL && process.env.AUTH_SECRET
      ? <><LoginForm callbackUrl={callbackUrl} /><SocialLoginButtons available={socialProviders} callbackUrl={callbackUrl} /></>
      : <p className="notice">회원 기능은 DB와 인증 설정 후 이용할 수 있습니다.</p>}
    <Link href="/account-recovery">아이디 찾기 · 비밀번호 재설정 →</Link>
    <br />
    <Link href="/signup">처음이신가요? 회원가입 →</Link>
  </>;
}
