import { pageUser } from '@/lib/page-user';
import { BackButton } from '@/components/back-button';
import { ProfileForm } from '@/components/profile-form';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const user = await pageUser();
  return <>
    <BackButton fallbackHref="/mypage" />
    <h1>개인정보 확인 · 수정</h1>
    <section className="panel">
      <p>아이디: {user.accountId ?? 'SNS 계정'}</p>
      <p>이메일: {user.email ?? '등록되지 않음'}</p>
      <p>휴대폰: {user.phone ?? '등록되지 않음'}</p>
      <p className="muted">이메일과 휴대폰은 본인 인증 후 변경할 수 있습니다. 인증 변경 기능이 준비되기 전까지는 고객센터에 문의해 주세요.</p>
    </section>
    <ProfileForm name={user.name} />
  </>;
}
