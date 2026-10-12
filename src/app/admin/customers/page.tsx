import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { ActionForm } from '@/components/action-form';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 25;
const roles = ['CUSTOMER', 'STAFF', 'ADMIN'] as const;
type CustomerRole = typeof roles[number];

const roleLabels: Record<CustomerRole, string> = {
  CUSTOMER: '일반 소비자',
  STAFF: '관리 직원',
  ADMIN: '최고관리자',
};

export default async function Page({ searchParams }: {
  searchParams: Promise<{ q?: string; role?: string; page?: string }>;
}) {
  const admin = await pageUser('ADMIN');
  const query = await searchParams;
  const search = query.q?.trim().slice(0, 100) ?? '';
  const role = roles.find(value => value === query.role);
  const page = Math.max(1, Math.min(10_000, Number.parseInt(query.page ?? '1', 10) || 1));
  const phoneSearch = search.replace(/\D/g, '');
  const where = {
    ...(role ? { role } : {}),
    ...(search ? {
      OR: [
        { name: { contains: search, mode: 'insensitive' as const } },
        { email: { contains: search, mode: 'insensitive' as const } },
        { accountId: { contains: search, mode: 'insensitive' as const } },
        ...(phoneSearch ? [{ phone: { contains: phoneSearch } }] : []),
      ],
    } : {}),
  };
  const [customers, count] = await Promise.all([
    db.user.findMany({
      where,
      select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true, _count: { select: { orders: true } } },
      orderBy: { createdAt: 'desc' },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    db.user.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const queryString = new URLSearchParams({
    ...(search ? { q: search } : {}),
    ...(role ? { role } : {}),
  }).toString();
  const pageHref = (nextPage: number) => `/admin/customers?${queryString ? `${queryString}&` : ''}page=${nextPage}`;

  return <>
    <h1>회원정보 관리</h1>
    <p className="muted">계정 권한은 최소한으로 부여하세요. 최고관리자는 항상 한 명 이상 유지됩니다.</p>
    <form className="admin-history-filter" method="get">
      <label>회원 검색<input name="q" type="search" maxLength={100} placeholder="이름, 아이디, 이메일, 휴대폰번호" defaultValue={search} /></label>
      <label>권한
        <select name="role" defaultValue={role ?? ''}>
          <option value="">전체 권한</option>
          {roles.map(value => <option key={value} value={value}>{roleLabels[value]}</option>)}
        </select>
      </label>
      <button type="submit">검색</button>
    </form>
    <p className="muted">검색 결과 {count.toLocaleString('ko-KR')}명</p>
    <div className="table-wrap"><table>
      <thead><tr><th>이름</th><th>이메일</th><th>휴대폰</th><th>권한</th><th>가입일</th><th>주문</th><th>권한 설정</th></tr></thead>
      <tbody>{customers.map(customer => <tr key={customer.id}>
        <td>{customer.name}</td>
        <td>{customer.email ?? '—'}</td>
        <td>{customer.phone ?? '—'}</td>
        <td>{roleLabels[customer.role]}</td>
        <td>{customer.createdAt.toLocaleDateString('ko-KR')}</td>
        <td>{customer._count.orders}</td>
        <td>{customer.id === admin.id
          ? <span className="muted">현재 계정</span>
          : <ActionForm endpoint="/api/admin/role" hidden={{ id: customer.id }} fields={[{ name: 'role', label: '계정 등급', value: customer.role, options: roles.map(value => ({ value, label: roleLabels[value] })) }]} label="등급 저장" />}
        </td>
      </tr>)}</tbody>
    </table></div>
    {!customers.length && <p className="admin-empty">조건에 맞는 회원이 없습니다.</p>}
    <div className="admin-history-pagination">
      {page > 1 && <a href={pageHref(page - 1)}>이전</a>}
      <span>{page} / {pages}</span>
      {page < pages && <a href={pageHref(page + 1)}>다음</a>}
    </div>
  </>;
}
