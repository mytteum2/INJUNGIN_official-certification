import Link from 'next/link';
import { pageUser } from '@/lib/page-user';
import { db } from '@/lib/db';
import { orderProfitability, ordersBetween } from '@/lib/accounting';
import { MonthCloseActions } from './month-close-actions';

export const dynamic = 'force-dynamic';

export default async function AccountingClosePage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  await pageUser('ADMIN');
  const [{ now }] = await db.$queryRaw<Array<{ now: Date }>>`SELECT CURRENT_TIMESTAMP AS now`;
  const requestedYear = Number((await searchParams).year);
  const currentYear = now.getUTCFullYear();
  const year = Number.isInteger(requestedYear) && requestedYear >= currentYear - 9 && requestedYear <= currentYear ? requestedYear : currentYear;
  const from = new Date(Date.UTC(year, 0, 1));
  const to = year === currentYear ? now : new Date(Date.UTC(year + 1, 0, 1) - 1);
  const orders = (await ordersBetween(from, to)).map(orderProfitability);
  const closes = await db.accountingPeriodClose.findMany({ where: { month: { startsWith: String(year) } }, include: { closedBy: { select: { name: true, accountId: true } } } });
  const byMonth = new Map(closes.map(item => [item.month, item]));
  const months = Array.from({ length: year === currentYear ? now.getUTCMonth() + 1 : 12 }, (_, month) => {
    const key = `${year}-${String(month + 1).padStart(2, '0')}`;
    const rows = orders.filter(row => row.order.createdAt.getUTCMonth() === month);
    const closed = byMonth.get(key);
    const complete = rows.every(row => row.costsComplete && row.actualShippingCost !== null && Boolean(row.order.payment && row.order.payment.actualFee !== null && row.order.payment.actualSettlementAmount !== null && row.order.payment.settlementStatus === 'SETTLED'));
    const status = closed?.status === 'CLOSED' ? 'CLOSED' as const : rows.length && complete ? 'IN_PROGRESS' as const : 'EXPECTED' as const;
    return { key, rows, closed, status, profit: rows.filter(row => row.margin !== null).reduce((sum, row) => sum + (row.margin ?? 0), 0) };
  });
  return <>
    <div className="admin-heading"><div><p className="eyebrow">ACCOUNTING CLOSE</p><h1>월 마감</h1><p className="muted">원가 snapshot, 실제 택배비, 실제 PG 수수료 및 정산액이 확인된 달만 마감할 수 있습니다.</p></div><Link className="button" href="/admin/accounting/monthly">월별 정산표</Link></div>
    <form className="admin-filter-form" method="get"><label>연도<select name="year" defaultValue={String(year)}>{Array.from({ length: 10 }, (_, index) => currentYear - index).map(optionYear => <option key={optionYear} value={optionYear}>{optionYear}년</option>)}</select></label><button>연도 조회</button></form>
    <p className="notice">현재 역할 체계에는 `ADMIN`만 최고관리자 권한으로 정의되어 있습니다. 마감 취소는 이 권한만 사용할 수 있습니다. 마감된 주문·비용·정산 보정은 API에서 차단됩니다.</p>
    <div className="table-wrap"><table><thead><tr><th>월</th><th>주문</th><th>기록된 주문이익</th><th>정산 상태</th><th>마감자 / 마감일</th><th>작업</th></tr></thead><tbody>
      {months.map(row => <tr key={row.key}><td><Link href={`/admin/accounting/monthly?month=${row.key}`}>{row.key}</Link></td><td>{row.rows.length}</td><td>{row.profit.toLocaleString('ko-KR')}원</td><td>{row.status === 'CLOSED' ? '확정' : row.status === 'IN_PROGRESS' ? '정산중' : '예상'}</td><td>{row.closed?.closedBy ? `${row.closed.closedBy.accountId ?? row.closed.closedBy.name} · ${row.closed.closedAt?.toLocaleDateString('ko-KR')}` : '—'}</td><td><MonthCloseActions month={row.key} status={row.status} /></td></tr>)}
    </tbody></table></div>
    <p className="muted">미완비 주문은 월 마감이 차단됩니다. 마감 취소는 수정 사유를 감사 이력에 남기며, 회계 수정 전표 기능은 별도 미구현입니다.</p>
  </>;
}
