import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { BackButton } from '@/components/back-button';

export const dynamic = 'force-dynamic';
const PAGE_SIZE = 25;
const RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

function dateInput(date: Date) {
  return date.toISOString().slice(0, 10);
}

export default async function AdminLoginHistoryPage({ searchParams }: {
  searchParams: Promise<{ from?: string; to?: string; page?: string }>;
}) {
  await pageUser('ADMIN');
  const query = await searchParams;
  const [{ now }] = await db.$queryRaw<Array<{ now: Date }>>`SELECT CURRENT_TIMESTAMP AS now`;
  const retentionStart = new Date(now.getTime() - RETENTION_MS);
  const fromDate = query.from && /^\d{4}-\d{2}-\d{2}$/.test(query.from)
    ? new Date(`${query.from}T00:00:00.000Z`)
    : retentionStart;
  const toDate = query.to && /^\d{4}-\d{2}-\d{2}$/.test(query.to)
    ? new Date(`${query.to}T23:59:59.999Z`)
    : new Date();
  const from = fromDate < retentionStart ? retentionStart : fromDate;
  const to = toDate > now ? now : toDate;
  const page = Math.max(1, Math.min(10_000, Number.parseInt(query.page ?? '1', 10) || 1));
  const where = { createdAt: { gte: from, lte: to } };
  const [entries, count] = await Promise.all([
    db.adminLoginHistory.findMany({
      where,
      include: { user: { select: { name: true, accountId: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    db.adminLoginHistory.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const queryString = `from=${dateInput(from)}&to=${dateInput(to)}`;

  return <>
    <BackButton fallbackHref="/admin" />
    <h1>관리자 로그인 내역</h1>
    <p className="muted">로그인 내역은 최대 90일간 보관합니다.</p>
    <form className="admin-history-filter" method="get">
      <label>시작일<input type="date" name="from" defaultValue={dateInput(from)} /></label>
      <span>~</span>
      <label>종료일<input type="date" name="to" defaultValue={dateInput(to)} /></label>
      <button>조회</button>
    </form>
    <div className="table-wrap"><table>
      <thead><tr><th>로그인 일시</th><th>계정</th><th>권한</th><th>로그인 IP</th><th>로그인 환경</th></tr></thead>
      <tbody>{entries.map(entry => <tr key={entry.id}>
        <td>{entry.createdAt.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</td>
        <td>{entry.user.name}<small className="admin-date">{entry.user.accountId ?? '아이디 미등록'}</small></td>
        <td>{entry.user.role === 'ADMIN' ? '최고관리자' : '관리 직원'}</td>
        <td>{entry.ip ?? '확인 불가'}</td>
        <td>{entry.environment}</td>
      </tr>)}</tbody>
    </table></div>
    {!entries.length && <p className="admin-empty">선택한 기간에 로그인 내역이 없습니다.</p>}
    <div className="admin-history-pagination">
      {page > 1 && <a href={`/admin/login-history?${queryString}&page=${page - 1}`}>이전</a>}
      <span>{page} / {pages}</span>
      {page < pages && <a href={`/admin/login-history?${queryString}&page=${page + 1}`}>다음</a>}
    </div>
  </>;
}
