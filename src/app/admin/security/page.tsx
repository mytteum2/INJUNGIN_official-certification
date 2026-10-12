import { redirect } from 'next/navigation';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function AdminSecurityPage() {
  const user = await pageUser(true);
  if (user.role !== 'ADMIN') redirect('/admin');
  const operators = await db.user.findMany({
    where: { role: { in: ['ADMIN', 'STAFF'] } },
    select: { id: true, name: true, accountId: true, email: true, phone: true, phoneVerifiedAt: true, adminLoginOtpSkip: true },
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
  });

  return <>
    <h1>관리자 보안 로그인</h1>
    <p>최고관리자와 관리 직원은 비밀번호와 등록된 휴대폰 SMS 인증번호로 로그인합니다.</p>
    <p className="notice">운영 계정은 본인 확인된 휴대폰 번호가 필요합니다. 테스트 계정만 SMS 인증을 건너뛸 수 있으며, 실제 운영 계정에는 이 설정을 적용하지 마세요.</p>
    <section className="admin-card">
      <h2>관리자 · 관리 직원 인증 상태</h2>
      <div className="table-wrap"><table>
        <thead><tr><th>이름 / 아이디</th><th>권한</th><th>인증 휴대폰</th><th>로그인 보안</th></tr></thead>
        <tbody>{operators.map(operator => <tr key={operator.id}>
          <td>{operator.name}<small className="admin-date">{operator.accountId ?? operator.email ?? '계정 아이디 없음'}</small></td>
          <td>{operator.id === user.id ? '최고관리자(현재 계정)' : '운영 계정'}</td>
          <td>{operator.phone ? `${operator.phone.slice(0, 3)}-****-${operator.phone.slice(-4)}` : '미등록'} · {operator.phoneVerifiedAt ? '인증 완료' : '미인증'}</td>
          <td>{operator.adminLoginOtpSkip ? <strong className="notice">테스트용 SMS 인증 건너뛰기</strong> : operator.phoneVerifiedAt ? 'SMS 2단계 인증' : '휴대폰 등록 및 인증 필요'}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="muted">운영 직원을 등록하려면 회원가입 단계에서 휴대폰 인증을 완료한 회원에게 관리 직원 권한을 부여하세요. 로그인 내역은 최고관리자 전용 메뉴에서 최대 90일간 확인할 수 있습니다.</p>
    </section>
  </>;
}
