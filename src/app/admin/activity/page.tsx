import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { BackButton } from '@/components/back-button';

export const dynamic = 'force-dynamic';
const PAGE_SIZE = 50;
const RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

function dateInput(date: Date) {
  return date.toISOString().slice(0, 10);
}

export default async function AdminActivityPage({ searchParams }: {
  searchParams: Promise<{ from?: string; to?: string; actor?: string; page?: string }>;
}) {
  await pageUser('ADMIN');
  const query = await searchParams;
  const [{ now }] = await db.$queryRaw<Array<{ now: Date }>>`SELECT CURRENT_TIMESTAMP AS now`;
  const retentionStart = new Date(now.getTime() - RETENTION_MS);
  const fromValue = query.from && /^\d{4}-\d{2}-\d{2}$/.test(query.from)
    ? new Date(`${query.from}T00:00:00.000Z`)
    : retentionStart;
  const toValue = query.to && /^\d{4}-\d{2}-\d{2}$/.test(query.to)
    ? new Date(`${query.to}T23:59:59.999Z`)
    : now;
  const from = fromValue < retentionStart ? retentionStart : fromValue;
  const to = toValue > now ? now : toValue;
  const actor = query.actor?.trim().slice(0, 100) ?? '';
  const page = Math.max(1, Math.min(10_000, Number.parseInt(query.page ?? '1', 10) || 1));
  const where = {
    createdAt: { gte: from, lte: to },
    ...(actor ? { OR: [
      { actor: { name: { contains: actor, mode: 'insensitive' as const } } },
      { actor: { accountId: { contains: actor, mode: 'insensitive' as const } } },
    ] } : {}),
  };
  const [entries, count] = await Promise.all([
    db.adminActivityLog.findMany({
      where,
      include: { actor: { select: { name: true, accountId: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    db.adminActivityLog.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const queryString = new URLSearchParams({ from: dateInput(from), to: dateInput(to), ...(actor ? { actor } : {}) }).toString();

  return <>
    <BackButton fallbackHref="/admin" />
    <div className="admin-heading"><div><p className="eyebrow">ADMIN ACTIVITY</p><h1>활동 내역</h1><p className="muted">관리자와 관리 직원이 처리한 추가·수정·삭제·승인 및 회계 작업을 확인합니다.</p></div></div>
    <p className="notice">최근 90일의 활동만 조회합니다. 비밀번호·인증번호·연락처 등 민감한 입력값은 활동 기록에 저장하지 않습니다.</p>
    <form className="admin-history-filter" method="get">
      <label>시작일<input type="date" name="from" defaultValue={dateInput(from)} /></label>
      <span>~</span>
      <label>종료일<input type="date" name="to" defaultValue={dateInput(to)} /></label>
      <label>작업자<input type="search" name="actor" defaultValue={actor} placeholder="이름 또는 아이디" maxLength={100} /></label>
      <button>조회</button>
    </form>
    <div className="table-wrap"><table>
      <thead><tr><th>일시</th><th>작업자</th><th>권한</th><th>활동</th><th>대상 유형</th><th>대상 ID</th><th>내용</th></tr></thead>
      <tbody>{entries.map(entry => <tr key={entry.id}>
        <td>{entry.createdAt.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</td>
        <td>{entry.actor.name}<small className="admin-date">{entry.actor.accountId ?? '아이디 미등록'}</small></td>
        <td>{entry.actor.role === 'ADMIN' ? '최고관리자' : entry.actor.role === 'STAFF' ? '관리 직원' : '회원'}</td>
        <td>{entry.action}</td>
        <td>{entry.entityType}</td>
        <td>{entry.entityId ?? '—'}</td>
        <td>{entry.summary}</td>
      </tr>)}</tbody>
    </table></div>
    {!entries.length && <p className="admin-empty">선택한 조건의 활동 내역이 없습니다.</p>}
    <div className="admin-history-pagination">
      {page > 1 && <a href={`/admin/activity?${queryString}&page=${page - 1}`}>이전</a>}
      <span>{page} / {pages} · 총 {count}건</span>
      {page < pages && <a href={`/admin/activity?${queryString}&page=${page + 1}`}>다음</a>}
    </div>
  </>;
}
