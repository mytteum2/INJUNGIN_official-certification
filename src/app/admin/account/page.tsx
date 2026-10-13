import { pageUser } from '@/lib/page-user';
import { ActionForm } from '@/components/action-form';

export const metadata = { title: '내 계정' };

export default async function Page() {
  const user = await pageUser(true);
  return <>
    <h1>내 계정</h1>
    <section className="admin-card">
      <h2>계정 정보</h2>
      <p>이름 {user.name} · {user.role === 'ADMIN' ? '최고관리자' : '관리 직원'}</p>
      {user.email && <p className="muted">{user.email}</p>}
    </section>
    <section className="admin-card">
      <h2>비밀번호 변경</h2>
      <ActionForm endpoint="/api/admin/change-password" label="비밀번호 변경" resetOnSuccess fields={[
        { name: 'currentPassword', label: '현재 비밀번호', type: 'password', autoComplete: 'current-password', maxLength: 128 },
        { name: 'newPassword', label: '새 비밀번호 (10자 이상, 72바이트 이내)', type: 'password', autoComplete: 'new-password', minLength: 10, maxLength: 72 },
        { name: 'confirmPassword', label: '새 비밀번호 확인', type: 'password', autoComplete: 'new-password', minLength: 10, maxLength: 72 },
      ]} />
    </section>
  </>;
}
