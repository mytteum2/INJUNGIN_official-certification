import { BackButton } from '@/components/back-button';
import { pageUser } from '@/lib/page-user';

export const dynamic = 'force-dynamic';

export default async function BenefitsPage() {
  await pageUser();
  return <>
    <BackButton fallbackHref="/mypage" />
    <h1>쿠폰 · 이용권</h1>
    <p className="panel">사용 가능한 쿠폰과 이용권이 없습니다.</p>
    <p className="muted">쿠폰 발급 기능은 준비 중입니다.</p>
  </>;
}
